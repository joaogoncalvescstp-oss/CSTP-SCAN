using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Windows.Media.Imaging;
using Autodesk.AutoCAD.ApplicationServices;
using Autodesk.AutoCAD.DatabaseServices;
using Autodesk.AutoCAD.EditorInput;
using Autodesk.AutoCAD.Geometry;
using Autodesk.AutoCAD.Runtime;
using Autodesk.Windows;
using Acad = Autodesk.AutoCAD.ApplicationServices.Application;

[assembly: ExtensionApplication(typeof(CstpScan.Plugin))]
[assembly: CommandClass(typeof(CstpScan.Commands))]

namespace CstpScan
{
    public class Commands
    {
        /// <summary>The files of the scan that is open.</summary>
        public static string[] Files;
        static string lineCode = "RWLK", pointCode = "MISC";
        static Point3d World(Editor ed, Point3d p) { return p.TransformBy(ed.CurrentUserCoordinateSystem); }
        static void Do(Action<Document, Editor> f)
        {
            var d = Acad.DocumentManager.MdiActiveDocument; if (d == null) return;
            try { f(d, d.Editor); }
            catch (OperationCanceledException) { Work.Over("Stopped. The drawing was not changed.", false, true); Link.Say(d, "Stopped. The drawing was not changed."); }
            catch (System.Exception x) { Work.Over(x.Message, true); Link.Say(d, x.Message); }
        }

        // ---------- the scan ----------
        [CommandMethod("CSTPSCAN")] public void Scan() { Open(); }
        [CommandMethod("CSTPOPEN")]
        public void Open()
        {
            Do((d, ed) =>
            {
                using (var f = new System.Windows.Forms.OpenFileDialog { Title = "Open point cloud", Multiselect = true, Filter = "Point clouds|*.las;*.laz;*.e57;*.ply;*.pcd;*.ptx;*.pts;*.xyz;*.xyzrgb;*.xyzi;*.txt;*.csv;*.asc;*.neu;*.zip;*.gz|All files|*.*" })
                {
                    if (f.ShowDialog() != System.Windows.Forms.DialogResult.OK) return; var L = f.FileNames;
                    Link.Ask(d, new Req { act = "open", files = L }, a => { if (a.what == "cloud") Files = L; Opened(d, a); }); ed.WriteMessage("\nOpening the scan. You can keep working.\n");
                }
            });
        }
        static void Opened(Document d, Answer a)
        {
            if (a.what == "cloud")
            {
                Cloud.Load(d, Link.PathOf(a.f2)); double ratio; using (var v = d.Editor.GetCurrentView()) ratio = v.Width / v.Height; var b = a.box;
                Draw.Zoom(d, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2, Math.Max(b[3] - b[1], (b[2] - b[0]) / ratio) * .53); d.Editor.UpdateScreen();
            }
            Link.Say(d, a.text); Link.Say(d, a.warn); if (a.what == "cloud") Link.Say(d, Draw.Units(d.Database));
        }

        [CommandMethod("CSTPAREA")]
        public void Area()
        {
            Do((d, ed) =>
            {
                var o = new PromptPointOptions("\nFirst corner of the part to use [Polygon/Whole scan]: ", "Polygon Whole") { AllowNone = false }; var r = ed.GetPoint(o); double[][] clip = null;
                if (r.Status == PromptStatus.OK)
                {
                    var c = ed.GetCorner("\nOpposite corner: ", r.Value); if (c.Status != PromptStatus.OK) return; Point3d p = r.Value, q = c.Value;
                    clip = new[] { p, new Point3d(q.X, p.Y, 0), q, new Point3d(p.X, q.Y, 0) }.Select(v => World(ed, v)).Select(v => new[] { v.X, v.Y }).ToArray();
                }
                else if (r.Status == PromptStatus.Keyword && r.StringResult == "Polygon")
                {
                    var L = new List<Point3d>(); using (var show = new Preview())
                        while (true)
                        {
                            var n = new PromptPointOptions(L.Count < 3 ? "\nNext corner: " : "\nNext corner, or Enter to close: ") { AllowNone = true }; if (L.Count > 0) { n.BasePoint = L[L.Count - 1]; n.UseBasePoint = true; }
                            var c = ed.GetPoint(n); if (c.Status == PromptStatus.None) break; if (c.Status != PromptStatus.OK) return; L.Add(c.Value); show.Set(new[] { L.Select(v => World(ed, v)).SelectMany(v => new[] { v.X, v.Y, v.Z }).ToArray() });
                        }
                    if (L.Count < 3) return; clip = L.Select(v => World(ed, v)).Select(v => new[] { v.X, v.Y }).ToArray();
                }
                else if (r.Status != PromptStatus.Keyword) return;
                Link.Ask(d, new Req { act = "area", clip = clip }, a => Opened(d, a));
            });
        }
        [CommandMethod("CSTPCLOUD")] public void Show() { Do((d, ed) => Link.Say(d, Cloud.Toggle(d))); }
        [CommandMethod("CSTPSETTINGS")] public void Set() { Do((d, ed) => { using (var f = Settings.Dialog()) Acad.ShowModalDialog(f); }); }

        // ---------- finding and drawing ----------
        [CommandMethod("CSTPTOPO")] public void Topo() { Do((d, ed) => Find(d, "", null)); }
        [CommandMethod("CSTPFIND")] public void FindOne() { Do((d, ed) => { var k = Kind(ed, "\nWhat to look for"); if (k != null) Find(d, k[1], null); }); }
        // every point in the file, for one category or for everything
        [CommandMethod("CSTPFINE")] public void Fine() { Do((d, ed) => { var k = Kind(ed, "\nUltra fine: what to look for"); if (k != null) Find(d, k[1], "fine"); }); }
        static string[] Kind(Editor ed, string ask)
        {
            var o = new PromptKeywordOptions(ask) { AllowNone = true }; foreach (var k in Ribbon.Kinds) o.Keywords.Add(k[0]); o.Keywords.Default = Ribbon.Kinds[0][0];
            var r = ed.GetKeywords(o); if (r.Status != PromptStatus.OK && r.Status != PromptStatus.None) return null; return Ribbon.Kinds.FirstOrDefault(k => k[0] == r.StringResult) ?? Ribbon.Kinds[0];
        }
        static void Find(Document d, string cat, string q) { Link.Ask(d, new Req { act = "topo", cat = cat, q = q }, a => { Put(d, a.draw, true); Link.Say(d, a.text); }); d.Editor.WriteMessage("\nSearching the scan. You can keep working; it is drawn when it is done.\n"); }

        /// <summary>Puts the items into the drawing: only what changed is drawn or taken out.</summary>
        static void Put(Document d, Msg q, bool tell = false)
        {
            Link.Set = q.set; Work.Begin("Drawing in CAD"); var r = Draw.Apply(d, q); var t = r.added.ToString("N0") + " drawn, " + r.removed.ToString("N0") + " taken out, " + r.kept.ToString("N0") + " already there."; Work.Over(t);
            if (tell) { Link.Say(d, t); if (r.hs.Length > 0) Link.Say(d, r.hs.Length.ToString("N0") + " you erased stay out. CSTPRESTORE brings them back."); Link.Say(d, r.warn); }
            if (r.plain > 0) Link.Say(d, r.plain.ToString("N0") + " lines could not become feature lines and are 3D polylines. Civil 3D said: " + r.why);
        }
        [CommandMethod("CSTPDRAW")] public void DrawAll() { Do((d, ed) => Put(d, Link.Now(d, new Req { act = "draw" }, true, 60000).draw, true)); }
        [CommandMethod("CSTPRESTORE")] public void Restore() { Do((d, ed) => Put(d, Link.Now(d, new Req { act = "draw", again = true }, true, 60000).draw, true)); }
        [CommandMethod("CSTPSURFACE")]
        public void Surface()
        {
            Do((d, ed) =>
            {
                if (!Civil.Here(d.Database)) { Link.Say(d, "Surfaces need Civil 3D."); return; }
                var q = Link.Now(d, new Req { act = "surface" }, true, 60000).draw; Work.Begin("Making the surface"); var r = Civil.Surface(d, q); Work.Over("Surface \"" + r.name + "\" made.");
                Link.Say(d, "Surface \"" + r.name + "\": " + r.added.ToString("N0") + " shots, " + r.kept.ToString("N0") + " breaklines" + (r.removed > 0 ? ", " + r.removed.ToString("N0") + " breaklines not accepted" : "") + "."); Link.Say(d, r.warn);
            });
        }

        // ---------- tools ----------
        [CommandMethod("CSTPCURB")]
        public void Curb()
        {
            Do((d, ed) =>
            {
                while (true)
                {
                    var P = new List<double[]>(); var found = false; using (var show = new Preview())
                    {
                        while (true)
                        {
                            var o = new PromptPointOptions(!found ? "\nClick on a curb or wall, or Enter when done: " : "\nEnter to keep it, or click again where it should run [Undo]: ") { AllowNone = true }; if (found) o.Keywords.Add("Undo"); o.AppendKeywordsToMessage = false;
                            var r = ed.GetPoint(o); if (r.Status == PromptStatus.Cancel || r.Status == PromptStatus.Error) return; if (r.Status == PromptStatus.None) break;
                            if (r.Status == PromptStatus.Keyword) { P.RemoveAt(P.Count - 1); if (P.Count == 0) { found = false; show.Set(null); continue; } }
                            else { var p = World(ed, r.Value); P.Add(new[] { p.X, p.Y }); }
                            try { var a = Link.Now(d, new Req { act = "trace", pts = P.ToArray(), r = 16 * Pixel() }, false, 900000); show.Set(a.lines); found = true; ed.WriteMessage("\n" + a.text); }
                            catch (InvalidOperationException x) { ed.WriteMessage("\n" + x.Message); if (P.Count > 0) P.RemoveAt(P.Count - 1); }
                        }
                    }
                    if (!found) return; Put(d, Link.Now(d, new Req { act = "keep" }, true).draw);
                }
            });
        }
        // ft on the ground for one pixel of the screen
        static double Pixel() { return Convert.ToDouble(Acad.GetSystemVariable("VIEWSIZE")) / ((Point2d)Acad.GetSystemVariable("SCREENSIZE")).Y; }

        static bool Code(Document d, bool line, ref string code)
        {
            while (true)
            {
                var o = new PromptStringOptions(line ? "\nLine code: " : "\nPoint code: ") { AllowSpaces = false, DefaultValue = code, UseDefaultValue = true }; var r = d.Editor.GetString(o); if (r.Status != PromptStatus.OK) return false;
                try { var a = Link.Now(d, new Req { act = "code", code = r.StringResult, line = line }); code = a.name; d.Editor.WriteMessage("\n" + a.name + ": " + a.text); return true; } catch (InvalidOperationException x) { d.Editor.WriteMessage("\n" + x.Message); }
            }
        }

        [CommandMethod("CSTPLINE")]
        public void Line()
        {
            Do((d, ed) =>
            {
                if (!Code(d, true, ref lineCode)) return;
                while (true)
                {
                    var V = new List<double[]>(); var T = new List<string>(); var closed = false; using (var show = new Preview())
                        while (!closed)
                        {
                            var o = V.Count == 0 ? new PromptPointOptions("\nFirst shot of " + lineCode + ", or Enter when done [Code]: ", "Code") : new PromptPointOptions(Shots.Open(T) ? "\nNext shot on the curve, or Enter to end the line [cuRve ends here/cLose/Undo]: " : "\nNext shot, or Enter to end the line [cuRve starts here/cLose/Undo]: ", "cuRve cLose Undo");
                            o.AllowNone = true; if (V.Count > 0) { var l = V[V.Count - 1]; o.BasePoint = new Point3d(l[0], l[1], l[2]).TransformBy(ed.CurrentUserCoordinateSystem.Inverse()); o.UseBasePoint = true; o.UseDashedLine = true; }
                            var r = ed.GetPoint(o); if (r.Status == PromptStatus.None) break; if (r.Status != PromptStatus.OK && r.Status != PromptStatus.Keyword) return;
                            if (r.Status == PromptStatus.Keyword)
                            {
                                if (r.StringResult == "Code") { if (!Code(d, true, ref lineCode)) return; }
                                else if (r.StringResult == "cuRve") Shots.Curve(T);
                                else if (r.StringResult == "Undo") { V.RemoveAt(V.Count - 1); T.RemoveAt(T.Count - 1); }
                                else if (V.Count > 2) closed = true; else ed.WriteMessage("\nA closed line needs three shots.");
                            }
                            else
                            {
                                var p = World(ed, r.Value);
                                try { var z = Link.Now(d, new Req { act = "z", x = p.X, y = p.Y, z = p.Z }).z; V.Add(new[] { p.X, p.Y, z }); T.Add(""); ed.WriteMessage("\nElevation " + z.ToString("F2")); } catch (InvalidOperationException x) { ed.WriteMessage("\n" + x.Message); }
                            }
                            show.Set(new[] { V.SelectMany(v => v).ToArray() }, 4);
                        }
                    if (V.Count == 0) return; if (V.Count < 2) continue; Shots.End(T);
                    Put(d, Link.Now(d, new Req { act = "line", code = lineCode, v = V.SelectMany(v => v).ToArray(), tags = T.ToArray(), closed = closed }, true).draw);
                }
            });
        }

        [CommandMethod("CSTPPOINT")]
        public void Point()
        {
            Do((d, ed) =>
            {
                if (!Code(d, false, ref pointCode)) return;
                while (true)
                {
                    var r = ed.GetPoint(new PromptPointOptions("\nPlace " + pointCode + ", or Enter when done [Code]: ", "Code") { AllowNone = true });
                    if (r.Status == PromptStatus.Keyword) { if (!Code(d, false, ref pointCode)) return; continue; } if (r.Status != PromptStatus.OK) return; var p = World(ed, r.Value);
                    try { Put(d, Link.Now(d, new Req { act = "point", code = pointCode, x = p.X, y = p.Y, z = p.Z }, true).draw); } catch (InvalidOperationException x) { ed.WriteMessage("\n" + x.Message); }
                }
            });
        }

        [CommandMethod("CSTPMEASURE")]
        public void Measure()
        {
            Do((d, ed) =>
            {
                double[] from = null; double sum = 0;
                while (true)
                {
                    var o = new PromptPointOptions(from == null ? "\nMeasure from: " : "\nTo, or Enter when done: ") { AllowNone = true }; if (from != null) { o.BasePoint = new Point3d(from[0], from[1], 0).TransformBy(ed.CurrentUserCoordinateSystem.Inverse()); o.UseBasePoint = true; o.UseDashedLine = true; }
                    var r = ed.GetPoint(o); if (r.Status != PromptStatus.OK) return; var p = World(ed, r.Value); double z;
                    try { z = Link.Now(d, new Req { act = "z", x = p.X, y = p.Y, z = p.Z }).z; } catch (InvalidOperationException x) { ed.WriteMessage("\n" + x.Message); continue; }
                    var to = new[] { p.X, p.Y, z }; if (from == null) ed.WriteMessage("\nElevation " + z.ToString("F2")); else { sum += Shots.Far(from, to); ed.WriteMessage("\n" + Shots.Inverse(from, to, sum)); } from = to;
                }
            });
        }

        // ---------- checking ----------
        [CommandMethod("CSTPREVIEW")]
        public void Review()
        {
            Do((d, ed) =>
            {
                var w = new PromptKeywordOptions("\nWhat to go through") { AllowNone = true }; foreach (var k in new[] { "All", "Points", "Lines", "Shots" }) w.Keywords.Add(k); w.Keywords.Default = "All"; var s = ed.GetKeywords(w); if (s.Status != PromptStatus.OK && s.Status != PromptStatus.None) return;
                var L = Link.Now(d, new Req { act = "review", kind = (s.StringResult ?? "All").ToLowerInvariant() }, true, 60000).items; if (L.Length == 0) { ed.WriteMessage("\nNothing left to check."); return; }
                Action<Check, string> mark = (c, k) => { var a = Link.Now(d, new Req { act = "mark", item = c.id, k = k }); if (k != "keep") Put(d, Link.Now(d, new Req { act = "draw" }, true, 60000).draw); c.code = a.text; };
                var did = new string[L.Length]; ed.WriteMessage("\n" + L.Length + " items, the least certain first.");
                for (var i = 0; i < L.Length;)
                {
                    var c = L[i]; Draw.Zoom(d, c.x, c.y, c.r); var ids = Draw.Named(d, Link.Set, c.hs); Glow(d, ids, true); PromptResult r;
                    try
                    {
                        ed.WriteMessage("\n" + (i + 1) + " of " + L.Length + ": " + c.code + ", " + c.name + ", " + c.q + "% sure." + (string.IsNullOrEmpty(c.why) ? "" : " Check: " + c.why));
                        var o = new PromptKeywordOptions("\nIs it right") { AllowNone = true }; foreach (var k in new[] { "Keep", "Change", "Delete", "Next", "Back", "eXit" }) o.Keywords.Add(k); o.Keywords.Default = "Keep"; r = ed.GetKeywords(o);
                    }
                    finally { Glow(d, ids, false); }
                    if (r.Status != PromptStatus.OK && r.Status != PromptStatus.None || r.StringResult == "eXit") return;
                    if (r.StringResult == "Next") { i++; continue; }
                    if (r.StringResult == "Back") { if (i > 0) i--; if (did[i] != null) { mark(L[i], "back"); did[i] = null; } continue; }
                    var to = r.StringResult == "Delete" ? "drop" : "keep";
                    if (r.StringResult == "Change")
                    {
                        var g = ed.GetString("\nNew code (likely: " + string.Join(", ", c.alt) + "): "); if (g.Status != PromptStatus.OK || g.StringResult.Trim() == "") continue; to = g.StringResult.Trim().ToUpperInvariant();
                    }
                    try { mark(c, to); did[i++] = to; } catch (InvalidOperationException x) { ed.WriteMessage("\n" + x.Message); }
                }
                ed.WriteMessage("\nAll checked.");
            });
        }
        static void Glow(Document d, ObjectId[] ids, bool on)
        {
            using (var tr = d.TransactionManager.StartOpenCloseTransaction()) { foreach (var id in ids) if (!id.IsErased) { var e = tr.GetObject(id, OpenMode.ForRead) as Entity; if (e != null) { if (on) e.Highlight(); else e.Unhighlight(); } } tr.Commit(); }
        }

        // ---------- files ----------
        [CommandMethod("CSTPCSV")] public void Csv() { Save("csv", "Points as PNEZD|*.csv", ".csv"); }
        [CommandMethod("CSTPXML")] public void Xml() { Save("xml", "LandXML|*.xml", ".xml"); }
        static void Save(string kind, string filter, string ext)
        {
            Do((d, ed) =>
            {
                using (var f = new System.Windows.Forms.SaveFileDialog { Filter = filter, DefaultExt = ext, FileName = (Link.Set == "" ? "topo" : Link.Set) + ext })
                    if (f.ShowDialog() == System.Windows.Forms.DialogResult.OK) Link.Say(d, Link.Now(d, new Req { act = "save", kind = kind, path = f.FileName }, true, 120000).text);
            });
        }

        // ---------- the old panel, only for the scanner's photos ----------
        [CommandMethod("CSTPPANEL")] public void OldPanel() { Panel.Show(); }
        [CommandMethod("CSTPPHOTO")]
        public void Photo()
        {
            Do((d, ed) =>
            {
                if (Files == null) { Link.Say(d, "Open a scan first, with CSTPOPEN."); return; }
                var r = ed.GetPoint("\nShow the scanner photo nearest to: "); if (r.Status != PromptStatus.OK) return; var p = World(ed, r.Value);
                if (!Panel.Photo(p.X, p.Y, p.Z)) Link.Say(d, "The photo viewer is reading the scan. Run CSTPPHOTO again when it is done.");
            });
        }

        // clicks in the drawing go to the tool that is on in the panel, until Enter
        [CommandMethod("CSTPPICK", CommandFlags.NoHistory)]
        public void Pick()
        {
            var what = Panel.What; if (string.IsNullOrEmpty(what)) return;
            var ed = Acad.DocumentManager.MdiActiveDocument.Editor; var line = what == "line"; Point3d? last = null;
            while (true)
            {
                var o = line ? new PromptPointOptions("\nNext shot, or Enter to end the line [Code/cuRve/cLose/Undo]: ", "Code cuRve cLose Undo") : what == "pt" ? new PromptPointOptions("\nPlace the point, or Enter when done [Code]: ", "Code")
                    : new PromptPointOptions(what == "trace" ? "\nClick on the curb, or Enter to keep it: " : "\nMeasure point, or Enter when done: ");
                o.AllowNone = true; if (last.HasValue && (line || what == "inv")) { o.BasePoint = last.Value; o.UseBasePoint = true; o.UseDashedLine = true; }
                var r = ed.GetPoint(o);
                if (r.Status == PromptStatus.Keyword)
                {
                    var k = (r.StringResult ?? "").ToLowerInvariant(); var t = "";
                    if (k == "code") { var s = ed.GetString(line ? "\nLine code: " : "\nPoint code: "); if (s.Status != PromptStatus.OK || s.StringResult.Trim() == "") continue; t = s.StringResult.Trim().ToUpperInvariant(); }
                    if (k == "undo" || k == "close") last = null;      // the rubber band starts again at the next click
                    Panel.Post(new Reply { m = "picked", what = what, name = k, text = t }); continue;
                }
                if (r.Status != PromptStatus.OK) { Panel.Post(new Reply { m = "picked", what = what, end = true, name = r.Status == PromptStatus.None ? "enter" : "cancel" }); return; }
                last = r.Value; var p = r.Value.TransformBy(ed.CurrentUserCoordinateSystem); Panel.Post(new Reply { m = "picked", what = what, x = p.X, y = p.Y, z = p.Z });
            }
        }
    }

    public class Plugin : IExtensionApplication
    {
        const string Tab = "CSTPSCAN_TAB";
        static readonly Dictionary<Button, RibbonButton> made = new Dictionary<Button, RibbonButton>();

        public void Initialize()
        {
            Acad.Idle += Build;
            Acad.SystemVariableChanged += (s, e) =>
            {
                if (e.Name == "COLORTHEME") Paint();
                else if (e.Name == "WSCURRENT") { Acad.Idle -= Build; Acad.Idle += Build; }      // another workspace brings its own ribbon
            };
        }
        public void Terminate() { }

        static void Build(object s, EventArgs e)
        {
            var rb = ComponentManager.Ribbon; if (rb == null) return; Acad.Idle -= Build; if (rb.FindTab(Tab) != null) return;
            try
            {
                made.Clear(); var tab = new RibbonTab { Title = "CSTP Scan", Id = Tab };
                foreach (var g in Ribbon.Groups)
                {
                    var src = new RibbonPanelSource { Title = g }; var small = new RibbonRowPanel();
                    foreach (var b in Ribbon.Buttons.Where(b => b.Group == g))
                    {
                        var menu = b.Menu; var r = menu ? new RibbonSplitButton { IsSplit = true, IsSynchronizedWithCurrentItem = false } : new RibbonButton(); made[b] = r;
                        r.Id = b.Command; r.Text = b.Text; r.ShowText = true; r.ShowImage = true; r.CommandParameter = b.Command; r.CommandHandler = new Run();
                        r.Size = b.Big ? RibbonItemSize.Large : RibbonItemSize.Standard; r.Orientation = b.Big ? System.Windows.Controls.Orientation.Vertical : System.Windows.Controls.Orientation.Horizontal;
                        r.ToolTip = new RibbonToolTip { Title = b.Text, Content = b.Tip, Command = b.Command, IsHelpEnabled = false };
                        if (menu) foreach (var k in Ribbon.Kinds) ((RibbonSplitButton)r).Items.Add(new RibbonButton { Id = b.Command + "_" + k[0], Text = k[2], ShowText = true, ShowImage = false, CommandParameter = b.Command + " " + k[0], CommandHandler = new Run() });
                        if (b.Big) src.Items.Add(r); else { if (small.Items.Count > 0) small.Items.Add(new RibbonRowBreak()); small.Items.Add(r); }
                    }
                    if (small.Items.Count > 0) src.Items.Add(small);
                    tab.Panels.Add(new RibbonPanel { Source = src });
                }
                Paint(); rb.Tabs.Add(tab);
            }
            catch (System.Exception) { }      // the commands work without it
        }

        // light icons on the dark theme, dark ones on the light theme
        static void Paint()
        {
            var theme = "dark"; try { if (Convert.ToInt32(Acad.GetSystemVariable("COLORTHEME")) == 1) theme = "light"; } catch (System.Exception) { }
            foreach (var b in made) { b.Value.Image = Icon(b.Key.Icon, 16, theme); b.Value.LargeImage = Icon(b.Key.Icon, 32, theme); }
        }

        static BitmapImage Icon(string name, int px, string theme)
        {
            using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("icons." + name + "_" + px + "_" + theme + ".png"))
            {
                if (s == null) return null; var i = new BitmapImage(); i.BeginInit(); i.CacheOption = BitmapCacheOption.OnLoad; i.StreamSource = s; i.EndInit(); i.Freeze(); return i;
            }
        }

        class Run : System.Windows.Input.ICommand
        {
            public event EventHandler CanExecuteChanged { add { } remove { } }
            public bool CanExecute(object p) { return true; }
            public void Execute(object p)
            {
                var b = p as RibbonButton; var d = Acad.DocumentManager.MdiActiveDocument; if (b == null) return;
                if (d == null) return;
                // like the ribbon's own buttons: what was running stops first
                d.SendStringToExecute("\x03\x03" + (string)b.CommandParameter + " ", true, false, false);
            }
        }
    }
}
