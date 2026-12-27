// The engine: a 64-bit program beside AutoCAD that reads and searches the scan with the computer's memory and all its cores.
// This starts it, passes lines both ways and ends it. No Autodesk types here, so it can be tested anywhere.
using System;
using System.Collections.Concurrent;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Threading;

namespace CstpScan
{
    public sealed class Engine
    {
        readonly string exe, script; readonly Action<string> said; readonly object gate = new object();
        Process p; BlockingCollection<string> todo; string up; bool over;
        /// <summary>Where it leaves its long answers.</summary>
        public readonly string Folder;

        /// <param name="home">the folder with node.exe and host.js</param>
        /// <param name="said">gets each line the engine says, on another thread</param>
        public Engine(string home, string folder, Action<string> said, string program = null)
        {
            exe = program ?? Path.Combine(home, "node.exe"); script = Path.Combine(home, "host.js"); Folder = folder; this.said = said;
            try { Directory.CreateDirectory(folder); } catch (Exception) { }
        }
        public bool Here { get { return File.Exists(exe) && File.Exists(script) && Directory.Exists(Folder); } }

        /// <summary>The page is up: start the engine, or tell the page again that it runs.</summary>
        public void Hello() { string u; lock (gate) u = p != null ? up : null; if (u != null) said(u); else Run(); }

        /// <summary>Passes a request on. An engine that ended is started again first.</summary>
        public void Send(string line)
        {
            if (string.IsNullOrEmpty(line)) return; Run();
            // the queue keeps AutoCAD from waiting on a full pipe
            lock (gate) if (todo != null) todo.Add(line.Replace("\r", "").Replace("\n", " "));
        }

        void Run()
        {
            Exception bad = null;
            lock (gate)
            {
                if (p != null || over) return;
                try
                {
                    var i = new ProcessStartInfo(exe, "\"" + script + "\" \"" + Folder + "\"") { UseShellExecute = false, CreateNoWindow = true, RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true, StandardOutputEncoding = new UTF8Encoding(false), StandardErrorEncoding = Encoding.UTF8, WorkingDirectory = Path.GetDirectoryName(script) };
                    i.EnvironmentVariables.Remove("NODE_OPTIONS");      // meant for other programs
                    var q = Process.Start(i); var box = new BlockingCollection<string>(); p = q; todo = box; up = null; var err = new StringBuilder();
                    q.ErrorDataReceived += (s, e) => { if (e.Data != null) lock (err) { if (err.Length < 2000) err.AppendLine(e.Data); } }; q.BeginErrorReadLine();
                    new Thread(() => Write(q, box)) { IsBackground = true, Name = "CSTP engine in" }.Start(); new Thread(() => Read(q, box, err)) { IsBackground = true, Name = "CSTP engine out" }.Start();
                }
                catch (Exception x) { bad = x; p = null; todo = null; }
            }
            if (bad != null) said(Gone(bad.Message));
        }

        static void Write(Process q, BlockingCollection<string> box)
        {
            try { var o = q.StandardInput.BaseStream; foreach (var l in box.GetConsumingEnumerable()) { var b = Encoding.UTF8.GetBytes(l + "\n"); o.Write(b, 0, b.Length); o.Flush(); } o.Close(); } catch (Exception) { }      // it ended; Read says so
        }

        void Read(Process q, BlockingCollection<string> box, StringBuilder err)
        {
            try { string l; while ((l = q.StandardOutput.ReadLine()) != null) { if (l.StartsWith("{\"m\":\"up\"")) lock (gate) up = l; said(l); } } catch (Exception) { }
            bool told; lock (gate) { told = over; if (p == q) { p = null; todo = null; up = null; } box.CompleteAdding(); }
            if (told) return; string e; lock (err) e = err.ToString().Trim(); said(Gone(e.Length > 300 ? e.Substring(0, 300) : e));
        }

        static string Gone(string why) { return Json.Write(new Lost { m = "gone", t = why }); }
        [System.Runtime.Serialization.DataContract] public class Lost { [System.Runtime.Serialization.DataMember] public string m, t; }

        /// <summary>AutoCAD is closing.</summary>
        public void Stop()
        {
            Process q; lock (gate) { over = true; q = p; if (todo != null) todo.CompleteAdding(); }
            if (q == null) return; try { if (!q.WaitForExit(1500)) q.Kill(); } catch (Exception) { }
        }
    }
}
