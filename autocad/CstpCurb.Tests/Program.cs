using System;
using System.IO;
using System.Linq;
using CstpScan.Cad;
using CstpScan.Cad.Json;

static class Program
{
    static int failures;

    static void Check(bool cond, string what)
    {
        Console.WriteLine((cond ? "PASS " : "FAIL ") + what);
        if (!cond) failures++;
    }

    static int Main(string[] args)
    {
        string cloud = args[0];       // .npy synthetic street (see run_tests.sh)
        string python = args[1];      // python executable with cstp_scan importable
        double seedX = double.Parse(args[2], System.Globalization.CultureInfo.InvariantCulture);
        double seedY = double.Parse(args[3], System.Globalization.CultureInfo.InvariantCulture);

        // --- MiniJson
        var o = JsonNode.Parse("{\"a\": [1, 2.5e1, -3], \"s\": \"x\\\"y\\u00e9\\n\", \"t\": true, \"n\": null, \"o\": {}}") as JsonObject;
        Check(o["a"][1].GetValue<double>() == 25 && o["a"][2].GetValue<int>() == -3, "json numbers");
        Check(o["s"].GetValue<string>() == "x\"yé\n", "json string escapes");
        Check(o["t"].GetValue<bool>() && o["n"] == null && o["o"] is JsonObject, "json literals/objects");
        var back = JsonNode.Parse(o.ToJsonString()) as JsonObject;
        Check(back.ToJsonString() == o.ToJsonString(), "json round trip");
        var built = new JsonObject { ["cmd"] = "trace", ["seeds"] = new JsonArray(new JsonArray(512345.125, 4123456.5)), ["guided"] = false };
        Check(built.ToJsonString() == "{\"cmd\":\"trace\",\"seeds\":[[512345.125,4123456.5]],\"guided\":false}", "json writer");

        // --- Settings persistence
        var s = new Settings { MinHeight = 0.08, DrawFace = true, Output = "FEATURELINE", OffsetX = -500000, EnginePath = python };
        s.Save();
        var s2 = Settings.Load();
        Check(s2.MinHeight == 0.08 && s2.DrawFace && s2.Output == "FEATURELINE" && s2.OffsetX == -500000 && s2.EnginePath == python,
              "settings save/load");
        var p = s2.EngineParams();
        Check(p["min_height"].GetValue<double>() == 0.08 && p["max_gap"].GetValue<int>() == 6, "engine params");

        // --- Engine bridge against the real Python engine
        var eng = EngineClient.Instance;
        try
        {
            var load = eng.EnsureLoaded(s2, cloud, null);
            Check(eng.IsRunning && load["points"].GetValue<long>() > 100000, "engine starts and loads cloud");
            var resp = eng.Request(new JsonObject
            {
                ["cmd"] = "trace",
                ["seeds"] = new JsonArray(new JsonArray(seedX, seedY)),
                ["params"] = s2.EngineParams(),
            }, TimeSpan.FromMinutes(2));
            var curbs = (JsonArray)resp["curbs"];
            Check(curbs.Count == 1 && curbs[0]["length"].GetValue<double>() > 38, "trace returns the whole curb");
            var top = (JsonArray)curbs[0]["lines"]["CURB_TOP"];
            Check(top.Count >= 2 && ((JsonArray)top[0]).Count == 3, "trace returns 3D top-of-curb line");

            var auto = eng.Request(new JsonObject { ["cmd"] = "auto", ["bbox"] = new JsonArray(0, -8, 40, 10) }, TimeSpan.FromMinutes(5));
            Check(((JsonArray)auto["curbs"]).Count == 2, "auto finds both curbs");

            try
            {
                eng.Request(new JsonObject { ["cmd"] = "trace", ["seeds"] = new JsonArray(new JsonArray(1, 1)),
                                             ["params"] = new JsonObject { ["nope"] = 1 } }, TimeSpan.FromMinutes(1));
                Check(false, "engine error is reported");
            }
            catch (InvalidOperationException e)
            {
                Check(e.Message.Contains("nope"), "engine error is reported");
            }
            Check(eng.IsRunning, "engine keeps running after an error");
        }
        catch (Exception e)
        {
            Check(false, "engine: " + e);
        }
        finally
        {
            eng.Stop();
        }
        Check(!eng.IsRunning, "engine stops");

        // --- a bad engine path gives a helpful error
        try
        {
            EngineClient.Instance.EnsureStarted(new Settings { EnginePath = "/nonexistent/cstp-engine" });
            Check(false, "bad engine path reported");
        }
        catch (InvalidOperationException e)
        {
            Check(e.Message.Contains("Could not start"), "bad engine path reported");
        }

        Console.WriteLine(failures == 0 ? "ALL PASSED" : $"{failures} FAILED");
        return failures == 0 ? 0 : 1;
    }
}
