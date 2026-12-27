// The docked panel: the CSTP Scan page in a palette, and the talk between it and the drawing.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Windows.Forms;
using Autodesk.AutoCAD.ApplicationServices;
using Autodesk.AutoCAD.DatabaseServices;
using Autodesk.AutoCAD.EditorInput;
using Autodesk.AutoCAD.Geometry;
using Autodesk.AutoCAD.Windows;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Acad = Autodesk.AutoCAD.ApplicationServices.Application;

namespace CstpScan
{
    public static class Panel
    {
        const string Site = "cstp-scan.local", Files = "cstp-engine.example";
        static Engine engine;
        static PaletteSet set; static WebView2 web; static bool ready, mine; static readonly List<Reply> later = new List<Reply>();
        public static string What;

        public static void Show()
        {
            if (set == null)
            {
                set = new PaletteSet("CSTP Scan", new Guid("7D0B7C1E-2C55-4E0B-9A61-5C5D3A0E6B11")) { Style = PaletteSetStyles.ShowCloseButton | PaletteSetStyles.ShowAutoHideButton | PaletteSetStyles.ShowPropertiesMenu, MinimumSize = new Size(420, 500), DockEnabled = DockSides.Left | DockSides.Right, KeepFocus = true };
                var host = new UserControl { Dock = DockStyle.Fill, BackColor = Color.FromArgb(16, 26, 41) }; web = new WebView2 { Dock = DockStyle.Fill }; host.Controls.Add(web); set.Add("CSTP Scan", host); set.Size = new Size(560, 900);
                Acad.DocumentManager.DocumentActivated += (s, e) => { Watch(e.Document); Hello(); };
                foreach (Document d in Acad.DocumentManager) Watch(d);
                Start(host);
            }
            set.Visible = true;
        }

        static async void Start(Control host)
        {
            try
            {
                var dir = Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location);
                try { CoreWebView2Environment.SetLoaderDllFolderPath(dir); } catch (Exception) { }      // already loaded by AutoCAD itself
                var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "CSTP Scan"));
                await web.EnsureCoreWebView2Async(env);
                web.CoreWebView2.SetVirtualHostNameToFolderMapping(Site, Path.GetFullPath(Path.Combine(dir, "..", "app")), CoreWebView2HostResourceAccessKind.Allow);
                web.CoreWebView2.WebMessageReceived += (s, e) => { if (e.Source.StartsWith("https://" + Site + "/")) Got(e.WebMessageAsJson); };
                // scans are read and searched by the engine, a program of its own; its long answers are files the page may read
                engine = new Engine(Path.GetFullPath(Path.Combine(dir, "..", "engine")), Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "CSTP Scan", "engine"), Said);
                if (engine.Here)
                {
                    web.CoreWebView2.SetVirtualHostNameToFolderMapping(Files, engine.Folder, CoreWebView2HostResourceAccessKind.Allow);
                    await web.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync("window.CSTP_ENGINE=true;");
                    Acad.QuitWillStart += (s, e) => engine.Stop();
                }
                // the panel only ever shows its own page
                web.CoreWebView2.NavigationStarting += (s, e) => { if (!e.Uri.StartsWith("https://" + Site + "/")) e.Cancel = true; };
                // the browser part closed itself, nearly always for lack of memory: say so, and bring the page back with lower limits
                web.CoreWebView2.ProcessFailed += (s, e) => { if (e.ProcessFailedKind != CoreWebView2ProcessFailedKind.RenderProcessExited) return; ready = false; Work.Lost("The panel ran out of memory and was opened again. Press Restore my work in it."); web.CoreWebView2.Reload(); };
                web.CoreWebView2.NewWindowRequested += (s, e) => e.Handled = true;
                web.CoreWebView2.Navigate("https://" + Site + "/index.html");
            }
            catch (Exception x)
            {
                host.Controls.Clear();
                host.Controls.Add(new Label { Dock = DockStyle.Fill, ForeColor = Color.White, Padding = new Padding(16), Text = "The panel could not start. It needs the Microsoft Edge WebView2 Runtime, which is free from Microsoft.\r\n\r\n" + x.Message });
            }
        }

        // a line from the engine, on a thread of its own
        static void Said(string line) { try { web.BeginInvoke(new Action(() => { if (ready && web.CoreWebView2 != null) web.CoreWebView2.PostWebMessageAsJson(Json.Write(new Reply { m = "engine", text = line })); })); } catch (InvalidOperationException) { } }

        // the scan that is open in the drawing opens in the panel too, for its photos
        static string[] shown;
        static bool Bring() { var f = Commands.Files; if (!ready || engine == null || !engine.Here || f == null || f == shown) return false; shown = f; Post(new Reply { m = "files", hs = f.Select(n => new FileInfo(n).Length + "|" + n).ToArray() }); return true; }
        /// <summary>The photo nearest to a spot. The first time, the panel has to read the scan before it knows the photos.</summary>
        public static bool Photo(double x, double y, double z) { var fresh = web == null || Commands.Files != null && Commands.Files != shown; Show(); if (fresh) { Bring(); return false; } Post(new Reply { m = "cmd", name = "photo", x = x, y = y, z = z }); return true; }

        // the engine reads scans by their path, which a page cannot see, so the file window is the plugin's
        static void Browse()
        {
            using (var f = new System.Windows.Forms.OpenFileDialog { Title = "Open point cloud", Multiselect = true, Filter = "Point clouds and photos|*.las;*.laz;*.e57;*.ply;*.pcd;*.ptx;*.pts;*.xyz;*.xyzrgb;*.xyzi;*.txt;*.csv;*.asc;*.neu;*.zip;*.gz;*.jpg;*.jpeg;*.png|All files|*.*" })
                if (f.ShowDialog(web) == DialogResult.OK) Post(new Reply { m = "files", hs = f.FileNames.Select(n => new FileInfo(n).Length + "|" + n).ToArray() });
        }

        public static void Post(Reply r)
        {
            if (web != null && web.InvokeRequired) { web.BeginInvoke(new Action(() => Post(r))); return; }
            if (!ready || web == null || web.CoreWebView2 == null) { if (r.m == "cmd") later.Add(r); return; }      // the page asks for the rest when it is up
            // a page may open the file window only after a click of the user, and that click was on the ribbon
            if (r.m == "cmd" && r.name == "open") { web.CoreWebView2.CallDevToolsProtocolMethodAsync("Runtime.evaluate", "{\"expression\":\"document.getElementById('file').click()\",\"userGesture\":true}"); return; }
            web.CoreWebView2.PostWebMessageAsJson(Json.Write(r));
        }

        /// <summary>Opens the panel and has it do what a ribbon button or a typed command asks for.</summary>
        public static void Do(string name, double x = 0, double y = 0, double z = 0, string text = null) { Show(); Post(new Reply { m = "cmd", name = name, x = x, y = y, z = z, text = text }); }

        static void Hello()
        {
            var d = Acad.DocumentManager.MdiActiveDocument;
            Post(new Reply { m = "hello", product = Convert.ToString(Acad.GetSystemVariable("PRODUCT")), civil = d != null && Civil.Here(d.Database), name = d == null ? "" : Path.GetFileName(d.Name), units = d == null ? "" : d.Database.Insunits.ToString(), warn = d == null ? null : Draw.Units(d.Database) });
        }

        static void Got(string json)
        {
            var doc = Acad.DocumentManager.MdiActiveDocument; string m = "";
            try
            {
                var q = Json.Read<Msg>(json); m = q.m;
                if (m == "ready") { Work.Off(); ready = true; if (engine.Here) engine.Hello(); Hello(); Bring(); var L = later.ToArray(); later.Clear(); foreach (var r in L) Post(r); return; }
                if (m == "engine") { engine.Send(q.text); return; }
                if (m == "browse") { web.BeginInvoke(new Action(() => { try { Browse(); } catch (Exception x) { doc?.Editor.WriteMessage("\nCSTP Scan: " + x.Message + "\n"); } })); return; }      // not from inside the page's own call
                if (m == "live") return;
                if (m == "work") { Near(); Work.Page(q, () => Post(new Reply { m = "cmd", name = "stop" })); return; }
                if (doc == null) { Post(new Reply { m = "drew", error = "Open a drawing first." }); return; }
                if (m == "draw") { Near(); Work.Begin("Drawing in CAD"); var r = Draw.Apply(doc, q); Work.Over(r.added + " drawn, " + r.removed + " taken out, " + r.kept + " already there."); Post(r); }
                else if (m == "surface")
                {
                    if (!Civil.Here(doc.Database)) { Post(new Reply { m = "surface", error = "Surfaces need Civil 3D." }); return; }
                    Near(); Work.Begin("Making the surface"); var r = Civil.Surface(doc, q); Work.Over("Surface \"" + r.name + "\" made."); Post(r);
                }
                else if (m == "look") Look(doc, q);
                else if (m == "tell") doc.Editor.WriteMessage("\n" + q.name + "\n");
                else if (m == "unpick") doc.SendStringToExecute("\x03\x03", true, false, false);
                else if (m == "pick") { What = q.name; Autodesk.AutoCAD.Internal.Utils.SetFocusToDwgView(); doc.SendStringToExecute("\x03\x03CSTPPICK ", true, false, false); }
            }
            catch (OperationCanceledException) { const string t = "Stopped. The drawing was not changed."; Work.Over(t, false, true); Post(new Reply { m = m == "surface" ? "surface" : "drew", error = t }); }
            catch (Exception x) { Work.Over("AutoCAD would not do that: " + x.Message, true); Post(new Reply { m = m == "surface" ? "surface" : "drew", error = "AutoCAD would not do that: " + x.Message }); }
        }

        // the progress window opens over AutoCAD, on whichever screen that is
        [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, int[] r);
        static void Near() { try { var r = new int[4]; if (GetWindowRect(Acad.MainWindow.Handle, r)) Work.Near = Rectangle.FromLTRB(r[0], r[1], r[2], r[3]); } catch (Exception) { } }

        // shows a place in the drawing and marks the item there
        static void Look(Document doc, Msg q)
        {
            var ids = Draw.Named(doc, q.set, q.hs);
            Draw.Zoom(doc, q.x, q.y, q.r);
            mine = true; try { doc.Editor.SetImpliedSelection(ids); } finally { mine = false; }
            doc.Editor.UpdateScreen();
        }

        static readonly System.Collections.Generic.HashSet<Document> watched = new System.Collections.Generic.HashSet<Document>();
        static void Watch(Document d) { if (d == null || !watched.Add(d)) return; d.ImpliedSelectionChanged += (s, e) => { if (!mine && ready && set != null && set.Visible) Picked(d); }; d.BeginDocumentClose += (s, e) => watched.Remove(d); }

        // what is selected in the drawing is selected in the panel too
        static void Picked(Document d)
        {
            try
            {
                var r = d.Editor.SelectImplied(); if (r.Status != PromptStatus.OK || r.Value.Count > 200) return;
                using (var tr = d.TransactionManager.StartOpenCloseTransaction())
                {
                    var hs = r.Value.GetObjectIds().Select(i => Draw.NameOf(tr.GetObject(i, OpenMode.ForRead))).Where(h => h != null).Distinct().ToArray();
                    if (hs.Length > 0) Post(new Reply { m = "sel", hs = hs });
                }
            }
            catch (Exception) { }
        }
    }
}
