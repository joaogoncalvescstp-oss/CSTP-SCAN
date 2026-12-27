// The small window that shows what is being done: a progress bar, the step, what was found so far and the steps behind it.
// It has a thread of its own, so it keeps moving, and Stop keeps working, while AutoCAD itself is busy drawing. No Autodesk types here.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

namespace CstpScan
{
    /// <summary>What the window shows. Rows and Done are "label|value".</summary>
    public class Job
    {
        public int Id; public string Title = "", Step = "", End; public double Part = -1; public string[] Rows = new string[0], Done = new string[0];
        public bool Bad, Cut, CanStop = true, Stopping, Hidden; public Stopwatch Clock = Stopwatch.StartNew(); public double Before; public long EndedAt; public Action Stop;
        public double Seconds { get { return Before + Clock.Elapsed.TotalSeconds; } }
    }

    public static class Work
    {
        public const int Wait = 700, Stay = 5000;      // ms: quick jobs never show, and the result stays a moment
        static readonly object gate = new object(); static Job job; static Thread thread; static int own;
        static List<string> steps = new List<string>(); static double stepAt; static long told; static volatile bool stop;
        /// <summary>Where AutoCAD's window is on the screen.</summary>
        public static Rectangle Near;

        /// <summary>The panel page tells all there is to show each time.</summary>
        public static void Page(Msg q, Action onStop)
        {
            lock (gate)
            {
                if (job == null || job.Id != q.job) { if (!q.on) return; job = new Job { Id = q.job, Stop = onStop }; }
                else if (!q.on && job.End != null) return;
                job.Title = q.name ?? ""; job.Before = q.sec; job.Clock.Restart(); job.Rows = q.rows ?? new string[0]; job.Done = q.done ?? new string[0]; job.CanStop = q.stop;
                if (q.on) { job.Step = q.text ?? ""; job.Part = q.part; } else Finish(q.text, q.bad);
            }
            Run();
        }

        /// <summary>Work the plugin does itself, on AutoCAD's own thread.</summary>
        public static void Begin(string title) { lock (gate) { stop = false; steps = new List<string>(); stepAt = 0; told = 0; job = new Job { Id = --own, Title = title, Stop = () => stop = true }; } Run(); }

        /// <summary>Says how far it is. Throws when the user pressed Stop, so nothing is committed.</summary>
        public static void Say(string step, int n = 0, int of = 0, Func<string[]> rows = null)
        {
            if (stop) throw new OperationCanceledException();
            var now = Environment.TickCount; lock (gate)
            {
                if (job == null || job.Id >= 0) return;
                if (step == job.Step && n < of && unchecked(now - (int)told) < 80) return; told = now;
                if (step != job.Step) { var s = job.Seconds; if (job.Step != "") steps.Add(job.Step + "|" + Time(s - stepAt)); stepAt = s; job.Step = step; job.Done = steps.ToArray(); }
                job.Part = of > 0 ? (double)n / of : -1; if (rows != null) job.Rows = rows();
            }
        }
        /// <summary>Past this point the work can no longer be stopped.</summary>
        public static void Last(string step) { Say(step); lock (gate) if (job != null) job.CanStop = false; }
        /// <summary>cut: it was stopped, so its last step is not one that was finished.</summary>
        public static void Over(string text, bool bad = false, bool cut = false) { lock (gate) { if (job != null && job.Id < 0 && job.End == null) { job.Cut = cut; if (!bad && !cut && job.Step != "") { steps.Add(job.Step + "|" + Time(job.Seconds - stepAt)); job.Done = steps.ToArray(); } Finish(text, bad); } } }
        public static void Off() { lock (gate) job = null; }
        /// <summary>The page is gone in the middle of its work.</summary>
        public static void Lost(string text) { lock (gate) if (job != null && job.End == null) Finish(text, true); }
        static void Finish(string text, bool bad) { job.End = string.IsNullOrEmpty(text) ? "Done" : text; job.Bad = bad; job.Clock.Stop(); job.EndedAt = Environment.TickCount; job.Step = ""; if (!bad && !job.Cut) job.Part = 1; else if (job.Part < 0) job.Part = 0; }

        public static string Time(double s) { return s < 9.95 ? s.ToString("0.0", System.Globalization.CultureInfo.InvariantCulture) + " s" : s < 60 ? (int)s + " s" : (int)(s / 60) + " min " + (int)(s % 60) + " s"; }

        static void Run()
        {
            lock (gate) if (thread != null && thread.IsAlive) return; else { thread = new Thread(() => { try { Application.Run(new Loop()); } catch (Exception) { } }) { IsBackground = true, Name = "CSTP Scan progress" }; thread.SetApartmentState(ApartmentState.STA); thread.Start(); }
        }

        // shows and hides the window; it is there only while AutoCAD is the program in front
        class Loop : ApplicationContext
        {
            readonly Window w = new Window(); readonly System.Windows.Forms.Timer t = new System.Windows.Forms.Timer { Interval = 100 };
            public Loop() { t.Tick += (s, e) => { try { Tick(); } catch (Exception) { } }; t.Start(); }
            void Tick()
            {
                Job j; bool show;
                lock (gate)
                {
                    j = job; if (j != null && j.End != null && (unchecked(Environment.TickCount - (int)j.EndedAt) > (j.Bad ? 3 : 1) * Stay || !w.Shown(j.Id) && !j.Bad)) { job = null; j = null; }
                    show = j != null && !j.Hidden && (w.Shown(j.Id) || j.Seconds * 1000 > Wait || j.Bad);
                    if (show) w.Set(j);
                }
                show = show && Front(); if (show) { if (!w.Visible) { w.Place(Near); w.Show(); } w.Invalidate(); } else if (w.Visible) w.Hide();
                if (j == null) w.Forget();
            }
        }

        [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr h, out int pid);
        static readonly int me = Process.GetCurrentProcess().Id;
        static bool Front() { try { var h = GetForegroundWindow(); if (h == IntPtr.Zero) return true; int p; GetWindowThreadProcessId(h, out p); return p == me; } catch (Exception) { return true; } }

        class Window : Form
        {
            static readonly Color Back = Color.FromArgb(16, 26, 41), Line = Color.FromArgb(43, 61, 89), Ink = Color.FromArgb(233, 240, 250), Mut = Color.FromArgb(159, 178, 204), Go = Color.FromArgb(244, 182, 51), Good = Color.FromArgb(111, 207, 151), Red = Color.FromArgb(255, 150, 135);
            readonly System.Windows.Forms.Button b = new System.Windows.Forms.Button { Text = "Stop", FlatStyle = FlatStyle.Flat, BackColor = Color.FromArgb(34, 51, 78), ForeColor = Ink, TabStop = false };
            readonly Font big, mid, small; readonly float k; Job j; int shown = int.MaxValue; bool placed;
            string title = "", step = "", end; double part, sec; string[] rows = new string[0], done = new string[0]; bool bad, cut;
            const int W = 340, Pad = 14, Row = 19, Most = 5;

            public Window()
            {
                using (var g = Graphics.FromHwnd(IntPtr.Zero)) k = Math.Max(1, g.DpiX / 96f);
                big = new Font("Segoe UI", 10.5f, FontStyle.Bold); mid = new Font("Segoe UI", 9.5f); small = new Font("Segoe UI", 9f);
                Text = "CSTP Scan"; FormBorderStyle = FormBorderStyle.FixedToolWindow; ShowInTaskbar = false; StartPosition = FormStartPosition.Manual; BackColor = Back; DoubleBuffered = true; AutoScaleMode = AutoScaleMode.None; ClientSize = new Size(S(W), S(200));
                b.Font = mid; b.FlatAppearance.BorderColor = Line; b.Size = new Size(S(84), S(28)); b.Click += (s, e) => Press(); Controls.Add(b);
                FormClosing += (s, e) => { if (e.CloseReason != CloseReason.UserClosing) return; e.Cancel = true; lock (gate) if (j != null) j.Hidden = true; Hide(); };
            }
            int S(double v) { return (int)Math.Round(v * k); }
            // it never takes the keyboard away from the drawing
            protected override bool ShowWithoutActivation { get { return true; } }
            protected override CreateParams CreateParams { get { var c = base.CreateParams; c.ExStyle |= 0x08000000 | 0x8 | 0x80; return c; } }

            public bool Shown(int id) { return shown == id; }
            public void Forget() { shown = int.MaxValue; j = null; }
            public void Place(Rectangle a) { if (placed) return; placed = true; if (a.Width < 200) a = Screen.PrimaryScreen.WorkingArea; var x = a.Left + (a.Width - Width) / 2; var y = a.Bottom - S(420) - S(110); var s = Screen.FromRectangle(a).WorkingArea; Location = new Point(Math.Max(s.Left, Math.Min(x, s.Right - Width)), Math.Max(s.Top, Math.Min(y, s.Bottom - S(420)))); }
            void Press() { Action a = null; lock (gate) { if (j == null) return; if (j.End != null) { j.Hidden = true; return; } if (j.CanStop && !j.Stopping) { j.Stopping = true; a = j.Stop; } } if (a != null) a(); }

            public void Set(Job n)
            {
                j = n; shown = n.Id; title = n.Title; step = n.Stopping && n.End == null ? "Stopping" : n.Step; end = n.End; part = n.Part; sec = n.Seconds; rows = n.Rows; done = n.Done.Skip(Math.Max(0, n.Done.Length - Most)).ToArray(); bad = n.Bad; cut = n.Cut;
                b.Text = end != null ? "Close" : "Stop"; b.Enabled = end != null || n.CanStop && !n.Stopping;
                var h = S(Pad + 24 + (end != null ? Tall(end) : 24) + 26 + (rows.Length > 0 ? 8 + rows.Length * Row : 0) + (done.Length > 0 ? 14 + done.Length * Row : 0) + 10 + 28 + Pad);
                if (ClientSize.Height != h) ClientSize = new Size(S(W), h); b.Location = new Point(ClientSize.Width - b.Width - S(Pad), h - b.Height - S(Pad));
            }
            int Tall(string t) { return (int)(TextRenderer.MeasureText(t, mid, new Size(S(W - 2 * Pad), 999), TextFormatFlags.WordBreak | TextFormatFlags.NoPrefix).Height / k) + 8; }

            protected override void OnPaint(PaintEventArgs e)
            {
                var g = e.Graphics; int l = S(Pad), w = ClientSize.Width - 2 * l, y = l; const TextFormatFlags F = TextFormatFlags.NoPrefix | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPadding;
                TextRenderer.DrawText(g, title, big, new Rectangle(l, y, w - S(80), S(22)), Ink, F); TextRenderer.DrawText(g, Time(sec), mid, new Rectangle(l + w - S(80), y, S(80), S(22)), Mut, F | TextFormatFlags.Right); y += S(24);
                if (end != null) { var t = S(Tall(end)); TextRenderer.DrawText(g, end, mid, new Rectangle(l, y, w, t), bad ? Red : cut ? Ink : Good, TextFormatFlags.NoPrefix | TextFormatFlags.WordBreak | TextFormatFlags.NoPadding); y += t; }
                else { TextRenderer.DrawText(g, step, mid, new Rectangle(l, y, w - S(50), S(22)), Ink, F); if (part >= 0) TextRenderer.DrawText(g, (int)(Math.Min(1, part) * 100) + "%", mid, new Rectangle(l + w - S(50), y, S(50), S(22)), Ink, F | TextFormatFlags.Right); y += S(24); }
                // the bar: how far this step is, or a moving piece when the step cannot tell
                var bar = new Rectangle(l, y + S(3), w, S(10)); using (var q = new SolidBrush(Line)) g.FillRectangle(q, bar);
                using (var q = new SolidBrush(bad ? Red : cut ? Mut : end != null ? Good : Go))
                    if (part >= 0) g.FillRectangle(q, new Rectangle(bar.X, bar.Y, (int)(bar.Width * Math.Min(1, part)), bar.Height));
                    else { var p = (float)(sec / 1.6 % 1); var x0 = bar.X + bar.Width * (p * 1.3f - .3f); g.SetClip(bar); g.FillRectangle(q, x0, bar.Y, bar.Width * .3f, bar.Height); g.ResetClip(); }
                y += S(26);
                if (rows.Length > 0) { y += S(8); foreach (var r in rows) { Pair(g, r, l, y, w, Mut, Ink, F); y += S(Row); } }
                if (done.Length > 0) { y += S(6); using (var n = new Pen(Line)) g.DrawLine(n, l, y, l + w, y); y += S(8); foreach (var r in done) { using (var n = new Pen(Good, 1.6f * k)) { g.SmoothingMode = SmoothingMode.AntiAlias; g.DrawLines(n, new[] { new PointF(l + S(1), y + S(8)), new PointF(l + S(4), y + S(11)), new PointF(l + S(10), y + S(4)) }); g.SmoothingMode = SmoothingMode.Default; } Pair(g, r, l + S(18), y, w - S(18), Mut, Mut, F); y += S(Row); } }
            }
            void Pair(Graphics g, string r, int x, int y, int w, Color a, Color c, TextFormatFlags F)
            {
                var i = r.LastIndexOf('|'); var u = i < 0 ? r : r.Substring(0, i); var v = i < 0 ? "" : r.Substring(i + 1); var n = Math.Min(w * 2 / 3, TextRenderer.MeasureText(v, small, new Size(9999, 99), TextFormatFlags.NoPrefix | TextFormatFlags.NoPadding).Width + S(4));
                TextRenderer.DrawText(g, u, small, new Rectangle(x, y, w - n - S(6), S(Row)), a, F); TextRenderer.DrawText(g, v, small, new Rectangle(x + w - n, y, n, S(Row)), c, F | TextFormatFlags.Right);
            }
        }
    }
}
