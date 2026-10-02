using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using CstpScan.Cad.Json;
using Autodesk.AutoCAD.ApplicationServices;
using Autodesk.AutoCAD.DatabaseServices;
using Autodesk.AutoCAD.EditorInput;
using Autodesk.AutoCAD.Geometry;
using Autodesk.AutoCAD.Runtime;
using AcApp = Autodesk.AutoCAD.ApplicationServices.Application;

[assembly: ExtensionApplication(typeof(CstpScan.Cad.Plugin))]
[assembly: CommandClass(typeof(CstpScan.Cad.Commands))]

namespace CstpScan.Cad
{
    public class Plugin : IExtensionApplication
    {
        public void Initialize()
        {
            var ed = AcApp.DocumentManager.MdiActiveDocument?.Editor;
            ed?.WriteMessage("\nCSTP-SCAN curb tracing loaded: CURBSOURCE, CURBTRACE, CURBAUTO, CURBSET, CURBSTATUS.\n");
        }

        public void Terminate() => EngineClient.Instance.Dispose();
    }

    public class Commands
    {
        private static Document Doc => AcApp.DocumentManager.MdiActiveDocument;
        private static Editor Ed => Doc.Editor;

        // ------------------------------------------------------------- CURBSOURCE

        /// <summary>Choose the point cloud file (LAS/LAZ/...) that the drawing's curbs are traced from.</summary>
        [CommandMethod("CSTP", "CURBSOURCE", CommandFlags.Modal)]
        public void CurbSource()
        {
            var (oldPath, oldClasses) = DrawingSource.Get(Doc.Database);
            if (PickSource(oldPath, oldClasses) != null)
                LoadSource(Settings.Load());
        }

        private string PickSource(string current, int[] currentClasses)
        {
            var opts = new PromptOpenFileOptions("Select the point cloud file to trace curbs from")
            {
                Filter = "Point clouds (*.las;*.laz;*.ply;*.xyz;*.txt;*.csv;*.pts)|*.las;*.laz;*.ply;*.xyz;*.txt;*.csv;*.pts|All files (*.*)|*.*",
                InitialFileName = current ?? "",
            };
            var res = Ed.GetFileNameForOpen(opts);
            if (res.Status != PromptStatus.OK) return null;
            string path = res.StringResult;

            int[] classes = new int[0];
            if (path.EndsWith(".las", StringComparison.OrdinalIgnoreCase) ||
                path.EndsWith(".laz", StringComparison.OrdinalIgnoreCase))
            {
                string def = DrawingSource.FormatClasses(currentClasses);
                var cr = Ed.GetString(new PromptStringOptions(
                    "\nLAS classes to use, e.g. 2 = ground, 2,11 = ground+road (Enter = all points)" +
                    (def.Length > 0 ? $" <{def}>" : "") + ": ") { AllowSpaces = false });
                if (cr.Status != PromptStatus.OK) return null;
                string text = cr.StringResult.Length == 0 ? def : cr.StringResult;
                try { classes = DrawingSource.ParseClasses(text); }
                catch (FormatException) { Ed.WriteMessage("\nInvalid class list - using all points."); }
            }
            DrawingSource.Set(Doc.Database, path, classes);
            return path;
        }

        /// <summary>Makes sure the engine runs and has this drawing's point cloud loaded.</summary>
        private bool LoadSource(Settings s)
        {
            var (path, classes) = DrawingSource.Get(Doc.Database);
            if (path == null)
            {
                Ed.WriteMessage("\nNo point cloud chosen for this drawing yet.");
                path = PickSource(null, null);
                if (path == null) return false;
                (path, classes) = DrawingSource.Get(Doc.Database);
            }
            if (!File.Exists(path))
            {
                Ed.WriteMessage($"\nPoint cloud file not found: {path}\nRun CURBSOURCE to choose it again.");
                return false;
            }
            string key = path + "|" + DrawingSource.FormatClasses(classes);
            if (EngineClient.Instance.IsRunning && EngineClient.Instance.LoadedKey == key) return true;

            Ed.WriteMessage($"\nLoading {Path.GetFileName(path)} (only needed once per session)...");
            Ed.UpdateScreen();
            var resp = EngineClient.Instance.EnsureLoaded(s, path, classes);
            var b = ((JsonArray)resp["bounds"]).Select(v => v.GetValue<double>() ).ToArray();
            Ed.WriteMessage($"\n{resp["points"].GetValue<long>():N0} points loaded. Extents X {b[0] + s.OffsetX:0.00}..{b[2] + s.OffsetX:0.00}, " +
                            $"Y {b[1] + s.OffsetY:0.00}..{b[3] + s.OffsetY:0.00}");
            if (s.OffsetX != 0 || s.OffsetY != 0 || s.OffsetZ != 0)
                Ed.WriteMessage($" (drawing offset {s.OffsetX}, {s.OffsetY}, {s.OffsetZ} applied)");
            return true;
        }

        // -------------------------------------------------------------- CURBTRACE

        /// <summary>
        /// Pick one point on a curb (traced both ways until the curb ends) or several
        /// points along one curb (traced through them in order), then Enter.
        /// Repeats for the next curb until Enter on an empty pick.
        /// </summary>
        [CommandMethod("CSTP", "CURBTRACE", CommandFlags.Modal)]
        public void CurbTrace()
        {
            var s = Settings.Load();
            if (!Run(() => LoadSource(s))) return;

            int total = 0;
            while (true)
            {
                var seeds = PickSeeds(total == 0);
                if (seeds == null || seeds.Count == 0) break;

                Ed.WriteMessage("\nTracing...");
                Ed.UpdateScreen();
                JsonObject resp = null;
                if (!Run(() =>
                    {
                        var req = new JsonObject
                        {
                            ["cmd"] = "trace",
                            ["guided"] = seeds.Count > 1,
                            ["seeds"] = new JsonArray(seeds.Select(p => (JsonNode)new JsonArray(p.X - s.OffsetX, p.Y - s.OffsetY)).ToArray()),
                            ["params"] = s.EngineParams(),
                        };
                        resp = EngineClient.Instance.Request(req, TimeSpan.FromMinutes(10));
                        return true;
                    })) break;

                var curbs = Curb.FromResponse(resp, s);
                if (curbs.Count == 0)
                {
                    Ed.WriteMessage("\nNo curb found there. Pick right on the curb edge, or check the heights in CURBSET " +
                                    $"(currently {s.MinHeight * 100:0}-{s.MaxHeight * 100:0} cm).");
                    continue;
                }
                CadOutput.Draw(Doc.Database, curbs, s, out var note);
                foreach (var c in curbs)
                    Ed.WriteMessage($"\nCurb traced: {c.Length:0.00} m, average height {c.MeanHeight * 100:0.0} cm" +
                                    (c.Closed ? ", closed loop" : "") + ".");
                if (note != null) Ed.WriteMessage("\n" + note);
                total += curbs.Count;
                Ed.Regen();
            }
            if (total > 0) Ed.WriteMessage($"\n{total} curb(s) traced. Use U to undo.");
        }

        /// <summary>Collects seed points (WCS). Draws a temporary cross at each pick.</summary>
        private List<Point3d> PickSeeds(bool first)
        {
            var seeds = new List<Point3d>();
            var ucs = Ed.CurrentUserCoordinateSystem;
            while (true)
            {
                PromptPointOptions o;
                if (seeds.Count == 0)
                {
                    o = new PromptPointOptions(first
                        ? "\nPick a point on the curb (Enter to exit): "
                        : "\nPick a point on the next curb (Enter to finish): ");
                }
                else
                {
                    o = new PromptPointOptions("\nNext point along the same curb, or Enter to trace: ")
                    {
                        UseBasePoint = true,
                        BasePoint = seeds[seeds.Count - 1].TransformBy(ucs.Inverse()),
                        UseDashedLine = true,
                    };
                }
                o.AllowNone = true;
                var r = Ed.GetPoint(o);
                if (r.Status == PromptStatus.None) return seeds;
                if (r.Status != PromptStatus.OK) return null;
                var wcs = r.Value.TransformBy(ucs);
                seeds.Add(wcs);
                DrawCross(r.Value);
            }
        }

        private void DrawCross(Point3d ucsPt)
        {
            // size relative to the current view so the marker is visible at any zoom
            double h = (double)AcApp.GetSystemVariable("VIEWSIZE") / 80.0;
            Ed.DrawVector(ucsPt + new Vector3d(-h, -h, 0), ucsPt + new Vector3d(h, h, 0), 2, true);
            Ed.DrawVector(ucsPt + new Vector3d(-h, h, 0), ucsPt + new Vector3d(h, -h, 0), 2, true);
        }

        // --------------------------------------------------------------- CURBAUTO

        /// <summary>Finds and traces every curb inside a window.</summary>
        [CommandMethod("CSTP", "CURBAUTO", CommandFlags.Modal)]
        public void CurbAuto()
        {
            var s = Settings.Load();
            if (!Run(() => LoadSource(s))) return;

            var p1 = Ed.GetPoint("\nFirst corner of the area to search: ");
            if (p1.Status != PromptStatus.OK) return;
            var p2 = Ed.GetCorner("\nOpposite corner: ", p1.Value);
            if (p2.Status != PromptStatus.OK) return;
            var ucs = Ed.CurrentUserCoordinateSystem;
            // the window is drawn in the UCS; use its WCS bounding box
            var corners = new[]
            {
                p1.Value, p2.Value,
                new Point3d(p1.Value.X, p2.Value.Y, 0), new Point3d(p2.Value.X, p1.Value.Y, 0),
            }.Select(p => p.TransformBy(ucs)).ToArray();
            double x0 = corners.Min(p => p.X) - s.OffsetX, x1 = corners.Max(p => p.X) - s.OffsetX;
            double y0 = corners.Min(p => p.Y) - s.OffsetY, y1 = corners.Max(p => p.Y) - s.OffsetY;

            Ed.WriteMessage("\nSearching for curbs...");
            Ed.UpdateScreen();
            JsonObject resp = null;
            if (!Run(() =>
                {
                    resp = EngineClient.Instance.Request(new JsonObject
                    {
                        ["cmd"] = "auto",
                        ["bbox"] = new JsonArray(x0, y0, x1, y1),
                        ["params"] = s.EngineParams(),
                    }, TimeSpan.FromMinutes(30));
                    return true;
                })) return;

            var curbs = Curb.FromResponse(resp, s);
            if (curbs.Count == 0)
            {
                Ed.WriteMessage("\nNo curbs found in that area.");
                return;
            }
            CadOutput.Draw(Doc.Database, curbs, s, out var note);
            Ed.WriteMessage($"\n{curbs.Count} curb(s) found, total {curbs.Sum(c => c.Length):0.0} m. Use U to undo.");
            if (note != null) Ed.WriteMessage("\n" + note);
            Ed.Regen();
        }

        // ---------------------------------------------------------------- CURBSET

        [CommandMethod("CSTP", "CURBSET", CommandFlags.Modal)]
        public void CurbSet()
        {
            var s = Settings.Load();
            while (true)
            {
                string lines = string.Join("+", CadOutput.EnabledLayers(s).Select(l => l.Replace("CURB_", "")));
                Ed.WriteMessage(
                    $"\nCurb height {s.MinHeight * 100:0}-{s.MaxHeight * 100:0} cm | search width {s.SearchWidth} m | " +
                    $"step {s.Step} m | bridge gaps up to {s.MaxGap} steps\nDraw: {lines} as {s.Output} | " +
                    $"offset {s.OffsetX}, {s.OffsetY}, {s.OffsetZ} | engine: {(s.EnginePath.Length > 0 ? s.EnginePath : "auto")}");
                var ko = new PromptKeywordOptions(
                    "\nChange [MINheight/MAXheight/Width/STep/Gap/Lines/Output/OFfset/Engine/eXit] <eXit>: ",
                    "MINheight MAXheight Width STep Gap Lines Output OFfset Engine eXit") { AllowNone = true };
                var kr = Ed.GetKeywords(ko);
                if (kr.Status != PromptStatus.OK || kr.StringResult == null || kr.StringResult == "eXit") break;

                switch (kr.StringResult)
                {
                    case "MINheight": s.MinHeight = AskDouble("Minimum curb height (m)", s.MinHeight); break;
                    case "MAXheight": s.MaxHeight = AskDouble("Maximum curb height (m)", s.MaxHeight); break;
                    case "Width": s.SearchWidth = AskDouble("Search width across the curb (m)", s.SearchWidth); break;
                    case "STep": s.Step = AskDouble("Step along the curb (m)", s.Step); break;
                    case "Gap": s.MaxGap = (int)AskDouble("Missed steps to bridge (occlusions)", s.MaxGap); break;
                    case "Lines":
                        s.DrawTop = AskYes("Draw top of curb", s.DrawTop);
                        s.DrawFlowline = AskYes("Draw flowline", s.DrawFlowline);
                        s.DrawFace = AskYes("Draw curb face line", s.DrawFace);
                        break;
                    case "Output":
                        var or = Ed.GetKeywords(new PromptKeywordOptions(
                            $"\nCreate [3dpoly/Featureline (Civil 3D)] <{s.Output}>: ", "3dpoly Featureline") { AllowNone = true });
                        if (or.Status == PromptStatus.OK && or.StringResult != null)
                            s.Output = or.StringResult == "Featureline" ? "FEATURELINE" : "3DPOLY";
                        break;
                    case "OFfset":
                        Ed.WriteMessage("\nDrawing coordinates = point cloud coordinates + offset.");
                        s.OffsetX = AskDouble("Offset X", s.OffsetX);
                        s.OffsetY = AskDouble("Offset Y", s.OffsetY);
                        s.OffsetZ = AskDouble("Offset Z", s.OffsetZ);
                        break;
                    case "Engine":
                        var er = Ed.GetString(new PromptStringOptions(
                            "\nPath to cstp-engine.exe or python.exe (. = automatic): ") { AllowSpaces = true });
                        if (er.Status == PromptStatus.OK && er.StringResult.Length > 0)
                        {
                            s.EnginePath = er.StringResult.Trim().Trim('"') == "." ? "" : er.StringResult.Trim().Trim('"');
                            EngineClient.Instance.Stop(); // restart with the new engine on next use
                        }
                        break;
                }
                if (s.MinHeight >= s.MaxHeight)
                    Ed.WriteMessage("\nWarning: minimum height must be below maximum height.");
                s.Save();
            }
        }

        private double AskDouble(string what, double current)
        {
            var r = Ed.GetDouble(new PromptDoubleOptions($"\n{what} <{current}>: ") { AllowNone = true, DefaultValue = current, UseDefaultValue = true });
            return r.Status == PromptStatus.OK ? r.Value : current;
        }

        private bool AskYes(string what, bool current)
        {
            var r = Ed.GetKeywords(new PromptKeywordOptions($"\n{what}? [Yes/No] <{(current ? "Yes" : "No")}>: ", "Yes No") { AllowNone = true });
            return r.Status == PromptStatus.OK && r.StringResult != null ? r.StringResult == "Yes" : current;
        }

        // ------------------------------------------------------------- CURBSTATUS

        [CommandMethod("CSTP", "CURBSTATUS", CommandFlags.Modal)]
        public void CurbStatus()
        {
            var (path, classes) = DrawingSource.Get(Doc.Database);
            var eng = EngineClient.Instance;
            Ed.WriteMessage($"\nPoint cloud for this drawing: {path ?? "(none - run CURBSOURCE)"}" +
                            (classes != null && classes.Length > 0 ? $" [classes {DrawingSource.FormatClasses(classes)}]" : ""));
            Ed.WriteMessage($"\nEngine: {(eng.IsRunning ? "running (" + eng.StartedWith + ")" : "not running")}");
            if (eng.IsRunning)
                Ed.WriteMessage($"\nLoaded: {eng.LoadedKey ?? "nothing"}");
            var log = eng.RecentLog;
            if (log.Length > 0) Ed.WriteMessage("\nEngine log:\n" + log);
        }

        // ---------------------------------------------------------------- helpers

        /// <summary>Runs an action, reporting failures on the command line instead of crashing.</summary>
        private bool Run(Func<bool> action)
        {
            try
            {
                return action();
            }
            catch (System.Exception e)
            {
                Ed.WriteMessage("\nCSTP-SCAN: " + e.Message);
                return false;
            }
        }
    }
}
