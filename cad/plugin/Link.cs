// The line between AutoCAD's commands and the engine. Long work answers later, when AutoCAD is free to draw; short questions are waited for.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Threading;
using Autodesk.AutoCAD.ApplicationServices;
using Acad = Autodesk.AutoCAD.ApplicationServices.Application;

namespace CstpScan
{
    public static class Link
    {
        class Wait { public Document Doc; public Action<Answer> Then; public ManualResetEvent Done; public Answer Got; }
        static readonly object gate = new object(); static readonly Dictionary<int, Wait> asked = new Dictionary<int, Wait>(); static readonly Queue<KeyValuePair<Wait, Answer>> inbox = new Queue<KeyValuePair<Wait, Answer>>();
        static Engine engine; static int no; static System.Windows.Forms.Timer timer; static string folder;
        /// <summary>The name of the scan's items in the drawing's own list.</summary>
        public static string Set = "";

        static void Up()
        {
            if (engine == null)
            {
                var dir = Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location); folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "CSTP Scan", "engine");
                engine = new Engine(Path.GetFullPath(Path.Combine(dir, "..", "engine")), folder, Said); Acad.QuitWillStart += (s, e) => engine.Stop();
                timer = new System.Windows.Forms.Timer { Interval = 150 }; timer.Tick += (s, e) => Take(); timer.Start();
            }
            if (!engine.Here) throw new InvalidOperationException("The engine is not installed. Close Civil 3D and run Install.cmd again, or use the full zip.");
        }

        /// <summary>Fills in what every request carries. drawn: also what is in the drawing by now.</summary>
        static Req Full(Document doc, Req q, bool drawn)
        {
            q.id = Interlocked.Increment(ref no); q.o = Settings.Now.For(Civil.Here(doc.Database)); if (!drawn) return q;
            q.dwg = doc.Database.FingerprintGuid; Draw.Known(doc, Set, out q.have, out q.gone); return q;
        }

        /// <summary>Long work. then runs on AutoCAD's own thread, once the drawing is in front and no command is running.</summary>
        public static void Ask(Document doc, Req q, Action<Answer> then)
        {
            Up(); Place(); Full(doc, q, true); lock (gate) asked[q.id] = new Wait { Doc = doc, Then = then }; engine.Send(Json.Write(q));
        }

        /// <summary>A question that is answered right away.</summary>
        public static Answer Now(Document doc, Req q, bool drawn = false, int ms = 20000)
        {
            Up(); Place(); Full(doc, q, drawn); var w = new Wait { Doc = doc, Done = new ManualResetEvent(false) }; lock (gate) asked[q.id] = w; engine.Send(Json.Write(q));
            if (!w.Done.WaitOne(ms)) { lock (gate) asked.Remove(q.id); throw new TimeoutException("The engine gave no answer. Try again."); }
            if (!string.IsNullOrEmpty(w.Got.error)) throw new InvalidOperationException(w.Got.error); return w.Got;
        }
        public static void Stop() { if (engine != null && engine.Here) engine.Send("{\"m\":\"cad\",\"id\":0,\"do\":\"stop\"}"); }
        public static string PathOf(string f) { return Path.Combine(folder, Path.GetFileName(f)); }

        // on the engine's own thread
        static void Said(string line)
        {
            Answer a; try { a = Json.Read<Answer>(line); if (a.m == "cad" && a.f != null) { var p = PathOf(a.f); a = Json.Read<Answer>(File.ReadAllText(p)); File.Delete(p); } } catch (Exception x) { a = new Answer { m = "gone", t = x.Message }; }
            if (a.m == "cad" && a.what == "work") { Work.Page(a.work, Stop); return; }
            if (a.m == "gone")
            {
                Work.Lost("The engine stopped."); KeyValuePair<int, Wait>[] L; lock (gate) { L = asked.ToArray(); asked.Clear(); }
                foreach (var e in L) Give(e.Value, new Answer { end = true, error = "The engine stopped. What is in the drawing stays. Open the scan again. " + a.t }); return;
            }
            if (a.m != "cad") return; Wait w; lock (gate) { if (!asked.TryGetValue(a.id, out w)) return; if (a.end) asked.Remove(a.id); } Give(w, a);
        }
        static void Give(Wait w, Answer a) { if (w.Done != null) { if (a.end) { w.Got = a; w.Done.Set(); } return; } lock (gate) inbox.Enqueue(new KeyValuePair<Wait, Answer>(w, a)); }

        // on AutoCAD's thread: nothing is drawn into the middle of a command, or into another drawing
        static bool inside;
        static void Take()
        {
            if (inside) return; inside = true;
            try
            {
                while (true)
                {
                    KeyValuePair<Wait, Answer> e; lock (gate) { if (inbox.Count == 0) return; e = inbox.Peek(); }
                    var d = e.Key.Doc; if (!Acad.DocumentManager.Cast<Document>().Contains(d)) { lock (gate) inbox.Dequeue(); continue; }
                    if (Acad.DocumentManager.MdiActiveDocument != d || !d.Editor.IsQuiescent) return;
                    lock (gate) inbox.Dequeue(); if (!string.IsNullOrEmpty(e.Value.set)) Set = e.Value.set;
                    try { if (!string.IsNullOrEmpty(e.Value.error)) Say(d, e.Value.error); else e.Key.Then(e.Value); }
                    catch (OperationCanceledException) { Work.Over("Stopped. The drawing was not changed.", false, true); Say(d, "Stopped. The drawing was not changed. CSTPDRAW draws what was found."); }
                    catch (Exception x) { Work.Over("AutoCAD would not do that: " + x.Message, true); Say(d, "AutoCAD would not do that: " + x.Message); }
                    d.Editor.PostCommandPrompt();
                }
            }
            finally { inside = false; }
        }

        public static void Say(Document d, string text) { if (!string.IsNullOrEmpty(text)) d.Editor.WriteMessage("\nCSTP Scan: " + text.Replace("\n", "\n  ") + "\n"); }

        // the progress window opens over AutoCAD, on whichever screen that is
        [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, int[] r);
        static void Place() { try { var r = new int[4]; if (GetWindowRect(Acad.MainWindow.Handle, r)) Work.Near = System.Drawing.Rectangle.FromLTRB(r[0], r[1], r[2], r[3]); } catch (Exception) { } }
    }
}
