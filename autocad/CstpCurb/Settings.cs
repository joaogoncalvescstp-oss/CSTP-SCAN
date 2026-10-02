using System;
using System.Globalization;
using System.IO;
using System.Linq;
using CstpScan.Cad.Json;

namespace CstpScan.Cad
{
    /// <summary>Per-user settings, stored in %APPDATA%\CSTP-SCAN\curb-settings.json.</summary>
    public class Settings
    {
        // tracing
        public double MinHeight { get; set; } = 0.05;
        public double MaxHeight { get; set; } = 0.35;
        public double SearchWidth { get; set; } = 2.0;
        public double Step { get; set; } = 0.5;
        public int MaxGap { get; set; } = 6;
        public double Simplify { get; set; } = 0.02;

        // output
        public bool DrawTop { get; set; } = true;
        public bool DrawFlowline { get; set; } = true;
        public bool DrawFace { get; set; } = false;
        /// <summary>"3DPOLY" or "FEATURELINE" (Civil 3D only).</summary>
        public string Output { get; set; } = "3DPOLY";

        /// <summary>Drawing coordinates = point cloud file coordinates + offset.</summary>
        public double OffsetX { get; set; }
        public double OffsetY { get; set; }
        public double OffsetZ { get; set; }

        /// <summary>Optional: path to cstp-engine.exe or python.exe.</summary>
        public string EnginePath { get; set; } = "";

        private static string FilePath
        {
            get
            {
                string dir = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
                if (string.IsNullOrEmpty(dir)) // not expected on Windows; avoid writing next to the caller
                    dir = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
                return Path.Combine(dir, "CSTP-SCAN", "curb-settings.json");
            }
        }

        public static Settings Load()
        {
            var s = new Settings();
            try
            {
                if (File.Exists(FilePath) && JsonNode.Parse(File.ReadAllText(FilePath)) is JsonObject o)
                {
                    foreach (var prop in typeof(Settings).GetProperties())
                    {
                        var v = o[prop.Name];
                        if (v != null && prop.CanWrite)
                            prop.SetValue(s, Convert.ChangeType(v.GetValue<object>(), prop.PropertyType, CultureInfo.InvariantCulture));
                    }
                }
            }
            catch { /* corrupt file: fall back to defaults */ }
            return s;
        }

        public void Save()
        {
            var o = new JsonObject();
            foreach (var prop in typeof(Settings).GetProperties())
            {
                object v = prop.GetValue(this);
                o[prop.Name] = v switch
                {
                    double d => d,
                    int i => i,
                    bool b => b,
                    string str => str,
                    _ => null,
                };
            }
            Directory.CreateDirectory(Path.GetDirectoryName(FilePath));
            File.WriteAllText(FilePath, o.ToJsonString());
        }

        /// <summary>Tracing parameters in the engine's naming.</summary>
        public JsonObject EngineParams() => new JsonObject
        {
            ["min_height"] = MinHeight,
            ["max_height"] = MaxHeight,
            ["search_width"] = SearchWidth,
            ["step"] = Step,
            ["max_gap"] = MaxGap,
            ["simplify_tolerance"] = Simplify,
        };
    }
}
