using System;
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
        [CommandMethod("CSTPSCAN")] public void Open() { Panel.Show(); }
        [CommandMethod("CSTPREVIEW")] public void Review() { Panel.Show(); Panel.Post(new Reply { m = "cmd", name = "review" }); }

        [CommandMethod("CSTPPHOTO")]
        public void Photo()
        {
            var ed = Acad.DocumentManager.MdiActiveDocument.Editor; var r = ed.GetPoint("\nShow the scanner photo nearest to: "); if (r.Status != PromptStatus.OK) return;
            var p = r.Value.TransformBy(ed.CurrentUserCoordinateSystem); Panel.Show(); Panel.Post(new Reply { m = "cmd", name = "photo", x = p.X, y = p.Y, z = p.Z });
        }

        // clicks in the drawing go to the tool that is on in the panel, until Enter
        [CommandMethod("CSTPPICK", CommandFlags.NoHistory)]
        public void Pick()
        {
            var ed = Acad.DocumentManager.MdiActiveDocument.Editor; var what = Panel.What ?? "sel"; var many = what != "sel";
            for (Autodesk.AutoCAD.Geometry.Point3d? last = null; ;)
            {
                var o = new PromptPointOptions(what == "line" ? "\nNext shot, or Enter to end the line: " : what == "trace" ? "\nClick the curb, or Enter when done: " : what == "pt" ? "\nPlace the point, or Enter when done: " : what == "inv" ? "\nMeasure point, or Enter when done: " : "\nShow this place in the panel: ") { AllowNone = true };
                if (last.HasValue && (what == "line" || what == "inv")) { o.BasePoint = last.Value; o.UseBasePoint = true; o.UseDashedLine = true; }
                var r = ed.GetPoint(o); if (r.Status != PromptStatus.OK) { Panel.Post(new Reply { m = "picked", what = what, end = true, name = r.Status == PromptStatus.None ? "enter" : "cancel" }); return; }
                last = r.Value; var p = r.Value.TransformBy(ed.CurrentUserCoordinateSystem); Panel.Post(new Reply { m = "picked", what = what, x = p.X, y = p.Y, z = p.Z }); if (!many) return;
            }
        }
    }

    public class Plugin : IExtensionApplication
    {
        public void Initialize() { Acad.Idle += Ribbon; }
        public void Terminate() { }

        // a CSTP Scan tab with one button for each command, once the ribbon is there
        static void Ribbon(object s, EventArgs e)
        {
            try
            {
                var rb = ComponentManager.Ribbon; if (rb == null) return; Acad.Idle -= Ribbon; if (rb.FindTab("CSTPSCAN_TAB") != null) return;
                var src = new RibbonPanelSource { Title = "Point cloud to topo" };
                foreach (var b in new[] { new[] { "Open panel", "CSTPSCAN" }, new[] { "Review codes", "CSTPREVIEW" }, new[] { "Photo here", "CSTPPHOTO" } }) src.Items.Add(new RibbonButton { Text = b[0], ShowText = true, CommandParameter = b[1] + " ", CommandHandler = new Run(), Size = RibbonItemSize.Standard });
                var tab = new RibbonTab { Title = "CSTP Scan", Id = "CSTPSCAN_TAB" }; tab.Panels.Add(new RibbonPanel { Source = src }); rb.Tabs.Add(tab);
            }
            catch (System.Exception) { Acad.Idle -= Ribbon; }      // the commands work without it
        }

        class Run : System.Windows.Input.ICommand
        {
            public event EventHandler CanExecuteChanged { add { } remove { } }
            public bool CanExecute(object p) { return true; }
            public void Execute(object p) { var b = p as RibbonButton; var d = Acad.DocumentManager.MdiActiveDocument; if (b != null && d != null) d.SendStringToExecute((string)b.CommandParameter, true, false, false); }
        }
    }
}
