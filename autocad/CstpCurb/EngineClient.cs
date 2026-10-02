using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Text;
using CstpScan.Cad.Json;
using System.Threading.Tasks;

namespace CstpScan.Cad
{
    /// <summary>
    /// Runs the CSTP-SCAN tracing engine (Python, "cstp-scan serve") as a child
    /// process and talks to it with one JSON object per line. The engine keeps
    /// the point cloud loaded, so only the first trace after loading is slow.
    /// </summary>
    public sealed class EngineClient : IDisposable
    {
        public static readonly EngineClient Instance = new EngineClient();

        private Process _proc;
        private StreamWriter _stdin;
        private StreamReader _stdout;
        private readonly Queue<string> _log = new Queue<string>();
        private int _nextId = 1;

        public string LoadedKey { get; private set; }
        public string StartedWith { get; private set; }

        public bool IsRunning => _proc != null && !_proc.HasExited;

        /// <summary>Last lines the engine wrote to stderr (for CURBSTATUS / error messages).</summary>
        public string RecentLog
        {
            get { lock (_log) return string.Join(Environment.NewLine, _log); }
        }

        // ------------------------------------------------------------------ start

        private static string PluginDir =>
            Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location) ?? ".";

        /// <summary>Folder holding the bundled "cstp_scan" Python package, if present.</summary>
        private static string BundledPythonDir()
        {
            foreach (var d in new[] { Path.Combine(PluginDir, "python"), Path.Combine(PluginDir, "..", "engine", "python") })
            {
                if (Directory.Exists(Path.Combine(d, "cstp_scan"))) return Path.GetFullPath(d);
            }
            return null;
        }

        /// <summary>Candidate ways to launch the engine, in order of preference.</summary>
        private static IEnumerable<(string exe, string args)> Candidates(Settings s)
        {
            if (!string.IsNullOrWhiteSpace(s.EnginePath))
            {
                string name = Path.GetFileNameWithoutExtension(s.EnginePath).ToLowerInvariant();
                bool isPython = name == "py" || name.StartsWith("python");
                yield return (s.EnginePath, isPython ? "-m cstp_scan serve" : "serve");
                yield break;
            }
            // packaged engine (PyInstaller) shipped next to the plugin DLL or one folder up
            string dir = PluginDir;
            foreach (var p in new[]
                     {
                         Path.Combine(dir, "cstp-engine.exe"),
                         Path.Combine(dir, "engine", "cstp-engine.exe"),
                         Path.Combine(dir, "..", "engine", "cstp-engine.exe"),
                     })
            {
                if (File.Exists(p)) yield return (Path.GetFullPath(p), "serve");
            }
            // a Python with the cstp-scan package installed (pip install cstp-scan / pip install -e .)
            yield return ("py", "-3 -m cstp_scan serve");
            yield return ("python", "-m cstp_scan serve");
        }

        public void EnsureStarted(Settings s)
        {
            if (IsRunning) return;
            var errors = new List<string>();
            foreach (var (exe, args) in Candidates(s))
            {
                try
                {
                    Start(exe, args);
                    var pong = Request(new JsonObject { ["cmd"] = "ping" }, TimeSpan.FromSeconds(60));
                    if (pong["ok"]?.GetValue<bool>() == true)
                    {
                        StartedWith = exe + " " + args;
                        return;
                    }
                    errors.Add($"{exe}: unexpected reply");
                }
                catch (Exception e)
                {
                    errors.Add($"{exe} {args}: {e.Message}");
                }
                Stop();
            }
            string all = string.Join(Environment.NewLine, errors);
            string hint = all.Contains("No module named")
                ? "Python is installed but the engine's libraries are missing. Open a command prompt and run:" +
                  Environment.NewLine + "    py -m pip install numpy scipy \"laspy[lazrs]\""
                : "Install Python 3 (python.org, tick \"Add to PATH\") and run: py -m pip install numpy scipy \"laspy[lazrs]\"" +
                  Environment.NewLine + "or point CURBSET > Engine to cstp-engine.exe / python.exe.";
            throw new InvalidOperationException(
                "Could not start the CSTP-SCAN engine. " + hint + Environment.NewLine + "Details:" +
                Environment.NewLine + "  " + string.Join(Environment.NewLine + "  ", errors));
        }

        private void Start(string exe, string args)
        {
            var psi = new ProcessStartInfo(exe, args)
            {
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardInput = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                StandardOutputEncoding = Encoding.UTF8,
                StandardErrorEncoding = Encoding.UTF8,
            };
            psi.EnvironmentVariables["PYTHONUNBUFFERED"] = "1";
            psi.EnvironmentVariables["PYTHONIOENCODING"] = "utf-8";
            // the bundle ships the engine's Python source; make it importable
            string bundled = BundledPythonDir();
            if (bundled != null)
            {
                string old = psi.EnvironmentVariables.ContainsKey("PYTHONPATH") ? psi.EnvironmentVariables["PYTHONPATH"] : null;
                psi.EnvironmentVariables["PYTHONPATH"] = string.IsNullOrEmpty(old) ? bundled : bundled + Path.PathSeparator + old;
            }

            _proc = new Process { StartInfo = psi, EnableRaisingEvents = true };
            _proc.ErrorDataReceived += (_, e) =>
            {
                if (e.Data == null) return;
                lock (_log)
                {
                    _log.Enqueue(e.Data);
                    while (_log.Count > 30) _log.Dequeue();
                }
            };
            _proc.Start();
            _proc.BeginErrorReadLine();
            _stdin = new StreamWriter(_proc.StandardInput.BaseStream, new UTF8Encoding(false)) { AutoFlush = true };
            _stdout = _proc.StandardOutput;
            LoadedKey = null;
        }

        // --------------------------------------------------------------- requests

        public JsonObject Request(JsonObject req, TimeSpan timeout)
        {
            if (!IsRunning) throw new InvalidOperationException("engine is not running");
            int id = _nextId++;
            req["id"] = id;
            _stdin.WriteLine(req.ToJsonString());

            var deadline = DateTime.UtcNow + timeout;
            while (true)
            {
                var remaining = deadline - DateTime.UtcNow;
                if (remaining <= TimeSpan.Zero) throw Timeout();
                var read = Task.Run(() => _stdout.ReadLine());
                if (!read.Wait(remaining))
                {
                    // the engine is stuck: kill it so the next command starts clean
                    Stop();
                    throw Timeout();
                }
                string line = read.Result;
                if (line == null)
                    throw new InvalidOperationException("the engine stopped unexpectedly." + LogTail());
                line = line.Trim();
                if (!line.StartsWith("{")) continue; // stray output (warnings etc.)
                var resp = JsonNode.Parse(line) as JsonObject;
                if (resp == null || resp["id"]?.GetValue<int>() != id) continue;
                if (resp["ok"]?.GetValue<bool>() != true)
                    throw new InvalidOperationException(resp["error"]?.GetValue<string>() ?? "engine error");
                return resp;
            }

            Exception Timeout() => new TimeoutException(
                $"the engine did not answer within {timeout.TotalMinutes:0.#} min." + LogTail());
        }

        private string LogTail()
        {
            var log = RecentLog;
            return string.IsNullOrEmpty(log) ? "" : Environment.NewLine + "Engine log:" + Environment.NewLine + log;
        }

        /// <summary>Load (once) the point cloud; returns the load response (points, bounds).</summary>
        public JsonObject EnsureLoaded(Settings s, string path, int[] classes)
        {
            EnsureStarted(s);
            string key = path + "|" + string.Join(",", classes ?? new int[0]);
            var req = new JsonObject { ["cmd"] = "load", ["path"] = path };
            if (classes != null && classes.Length > 0)
                req["classes"] = new JsonArray(classes.Select(c => (JsonNode)c).ToArray());
            var resp = Request(req, TimeSpan.FromMinutes(30));
            LoadedKey = key;
            return resp;
        }

        public void Stop()
        {
            try
            {
                if (IsRunning)
                {
                    try { _stdin.WriteLine("{\"cmd\":\"quit\"}"); } catch { /* ignore */ }
                    if (!_proc.WaitForExit(2000)) _proc.Kill();
                }
            }
            catch { /* already gone */ }
            _proc?.Dispose();
            _proc = null;
            LoadedKey = null;
            StartedWith = null;
        }

        public void Dispose() => Stop();
    }
}
