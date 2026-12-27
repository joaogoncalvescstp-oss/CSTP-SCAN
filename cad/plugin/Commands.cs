using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Windows.Media.Imaging;
using Autodesk.AutoCAD.EditorInput;
using Autodesk.AutoCAD.Runtime;
using Autodesk.Windows;
using Acad = Autodesk.AutoCAD.ApplicationServices.Application;

[assembly: ExtensionApplication(typeof(CstpScan.Plugin))]
[assembly: CommandClass(typeof(CstpScan.Commands))]

namespace CstpScan
{
    public class Commands
    {
        [CommandMethod("CSTPSCAN")] public void Scan() { Panel.Show(); }
        [CommandMethod("CSTPOPEN")] public void Open() { Panel.Do("open"); }
        [CommandMethod("CSTPTOPO")] public void Topo() { Panel.Do("topo"); }
        [CommandMethod("CSTPDRAW")] public void DrawAll() { Panel.Do("draw"); }
        [CommandMethod("CSTPLIVE")] public void Live() { Panel.Do("live"); }
        [CommandMethod("CSTPSURFACE")] public void Surface() { Panel.Do("surface"); }
        [CommandMethod("CSTPRESTORE")] public void Restore() { Panel.Do("restore"); }
        [CommandMethod("CSTPCURB")] public void Curb() { Panel.Do("trace"); }
        [CommandMethod("CSTPLINE")] public void Line() { Panel.Do("line"); }
        [CommandMethod("CSTPPOINT")] public void Point() { Panel.Do("pt"); }
        [CommandMethod("CSTPMEASURE")] public void Measure() { Panel.Do("inv"); }
        [CommandMethod("CSTPREVIEW")] public void Review() { Panel.Do("review"); }
        [CommandMethod("CSTPCSV")] public void Csv() { Panel.Do("csv"); }
        [CommandMethod("CSTPXML")] public void Xml() { Panel.Do("xml"); }

        // every point in the file, for one category or for everything
        [CommandMethod("CSTPFINE")]
        public void Fine()
        {
            var o = new PromptKeywordOptions("\nUltra fine: what to look for") { AllowNone = true }; foreach (var k in Ribbon.Kinds) o.Keywords.Add(k[0]); o.Keywords.Default = Ribbon.Kinds[0][0];
            var r = Acad.DocumentManager.MdiActiveDocument.Editor.GetKeywords(o); if (r.Status != PromptStatus.OK && r.Status != PromptStatus.None) return;
            var kind = Ribbon.Kinds.FirstOrDefault(k => k[0] == r.StringResult) ?? Ribbon.Kinds[0]; Panel.Do("fine", 0, 0, 0, kind[1]);
        }

        [CommandMethod("CSTPPHOTO")]
        public void Photo()
        {
            var ed = Acad.DocumentManager.MdiActiveDocument.Editor; var r = ed.GetPoint("\nShow the scanner photo nearest to: "); if (r.Status != PromptStatus.OK) return;
            var p = r.Value.TransformBy(ed.CurrentUserCoordinateSystem); Panel.Do("photo", p.X, p.Y, p.Z);
        }

        // clicks in the drawing go to the tool that is on in the panel, until Enter
        [CommandMethod("CSTPPICK", CommandFlags.NoHistory)]
        public void Pick()
        {
            var what = Panel.What; if (string.IsNullOrEmpty(what)) return;
            var ed = Acad.DocumentManager.MdiActiveDocument.Editor; var line = what == "line"; Autodesk.AutoCAD.Geometry.Point3d? last = null;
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

        /// <summary>Shows on the ribbon whether the drawing is kept up to date.</summary>
        public static void Live(bool on) { foreach (var b in made) { var t = b.Value as RibbonToggleButton; if (t != null) t.IsChecked = on; } }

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
                        var menu = b.Command == "CSTPFINE"; var r = b.Toggle ? new RibbonToggleButton() : menu ? new RibbonSplitButton { IsSplit = true, IsSynchronizedWithCurrentItem = false } : new RibbonButton(); made[b] = r;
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
                if (d == null) { Panel.Show(); return; }
                // like the ribbon's own buttons: what was running stops first
                d.SendStringToExecute("\x03\x03" + (string)b.CommandParameter + " ", true, false, false);
            }
        }
    }
}
