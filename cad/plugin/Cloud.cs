// The scan in the drawing window: a picture made of points at their true place. It is not part of the drawing, so nothing is saved, plotted or slowed down by it.
using System;
using System.Collections.Generic;
using System.IO;
using Autodesk.AutoCAD.ApplicationServices;
using Autodesk.AutoCAD.Colors;
using Autodesk.AutoCAD.Geometry;
using Autodesk.AutoCAD.GraphicsInterface;
using Acad = Autodesk.AutoCAD.ApplicationServices.Application;

namespace CstpScan
{
    public class Cloud
    {
        readonly List<KeyValuePair<EntityColor, Point3dCollection>> sets = new List<KeyValuePair<EntityColor, Point3dCollection>>(); double[] box;
        static Cloud cloud; static Document home; static bool on, hooked;

        void Paint(SubEntityTraits t, Geometry g, Func<bool> cut) { foreach (var s in sets) { if (cut()) return; t.TrueColor = s.Key; g.Polypoint(s.Value, null, null); } }

        // .NET cannot make a kind of drawable of its own, so one shape that is in no drawing stands for the scan and is drawn as its points
        class Points : DrawableOverrule
        {
            public Cloud Of; public IntPtr Shape; public bool Called;
            public Points() { SetCustomFilter(); }
            public override bool IsApplicable(Autodesk.AutoCAD.Runtime.RXObject o) { return o != null && o.UnmanagedObject == Shape; }
            public override bool WorldDraw(Drawable d, WorldDraw w) { Called = true; Of.Paint(w.SubEntityTraits, w.Geometry, () => w.RegenAbort); return true; }
        }
        // the second way, if AutoCAD does not ask the first: drawn anew at each regeneration
        class Dots : Glyph
        {
            public Cloud Of;
            public override void SetLocation(Point3d p) { }
            protected override void SubViewportDraw(ViewportDraw v) { Of.Paint(v.SubEntityTraits, v.Geometry, () => v.RegenAbort); }
        }
        static Points points; static Drawable shown; static readonly Autodesk.AutoCAD.Runtime.RXClass Kind = Autodesk.AutoCAD.Runtime.RXObject.GetClass(typeof(Autodesk.AutoCAD.DatabaseServices.Trace));

        /// <summary>Reads the engine's sample: true colour when the scan has it, or else a colour for each height.</summary>
        static Cloud Read(string file)
        {
            var c = new Cloud { box = new[] { 1e99, 1e99, -1e99, -1e99, 0 } }; var by = new Dictionary<int, Point3dCollection>(); var b = File.ReadAllBytes(file); int n = BitConverter.ToInt32(b, 0); var rgb = BitConverter.ToInt32(b, 4) == 1;
            double ox = BitConverter.ToDouble(b, 8), oy = BitConverter.ToDouble(b, 16), z0 = BitConverter.ToSingle(b, 24), z1 = BitConverter.ToSingle(b, 28);
            for (var i = 0; i < n; i++)
            {
                var p = 32 + i * 12; double z = BitConverter.ToSingle(b, p + 8); int k;
                if (rgb) { var q = 32 + n * 12 + i * 3; k = Step(b[q]) << 16 | Step(b[q + 1]) << 8 | Step(b[q + 2]); } else k = Height((z - z0) / Math.Max(.1, z1 - z0));
                Point3dCollection s; if (!by.TryGetValue(k, out s)) by[k] = s = new Point3dCollection(); var v = new Point3d(ox + BitConverter.ToSingle(b, p), oy + BitConverter.ToSingle(b, p + 4), z); s.Add(v);
                c.box[0] = Math.Min(c.box[0], v.X); c.box[1] = Math.Min(c.box[1], v.Y); c.box[2] = Math.Max(c.box[2], v.X); c.box[3] = Math.Max(c.box[3], v.Y); c.box[4] = z0;
            }
            foreach (var e in by) c.sets.Add(new KeyValuePair<EntityColor, Point3dCollection>(new EntityColor((byte)(e.Key >> 16), (byte)(e.Key >> 8), (byte)e.Key), e.Value));
            return c;
        }
        static int Step(int v) { return Math.Min(255, 36 + v / 43 * 43); }      // six steps a colour keep the number of sets small
        static readonly int[] Ramp = { 0x3B5BA5, 0x3F7FC0, 0x45A3C4, 0x4FBFA8, 0x74C77E, 0xA9CC62, 0xD9C655, 0xE8A64C, 0xE27F4A, 0xCF5B4E };
        static int Height(double t) { return Ramp[(int)Math.Max(0, Math.Min(Ramp.Length - 1, t * Ramp.Length))]; }

        public static void Load(Document doc, string file)
        {
            Hide(); try { cloud = Read(file); } finally { try { File.Delete(file); } catch (IOException) { } }
            home = doc; if (!hooked) { hooked = true; Acad.DocumentManager.DocumentToBeDestroyed += (s, e) => { if (e.Document == home) { Hide(); cloud = null; home = null; } }; }
            Show();
        }
        static bool Add(Drawable d) { shown = d; return on = TransientManager.CurrentTransientManager.AddTransient(d, TransientDrawingMode.Main, 128, new IntegerCollection()); }
        static void Show()
        {
            if (cloud == null || on) return; var b = cloud.box;
            var t = new Autodesk.AutoCAD.DatabaseServices.Trace(new Point3d(b[0], b[1], b[4]), new Point3d(b[2], b[1], b[4]), new Point3d(b[0], b[3], b[4]), new Point3d(b[2], b[3], b[4]));
            points = new Points { Of = cloud, Shape = t.UnmanagedObject }; Autodesk.AutoCAD.Runtime.Overrule.AddOverrule(Kind, points, true); Autodesk.AutoCAD.Runtime.Overrule.Overruling = true;
            if (Add(t)) { home.Editor.UpdateScreen(); if (points.Called) return; }
            Hide(); Add(new Dots { Of = cloud });
        }
        // a picture AutoCAD did not let go of, as when its drawing is not in front: it is kept, and draws nothing from then on
        static readonly List<object> left = new List<object>();
        static void Hide()
        {
            var gone = shown == null; if (!gone) try { gone = TransientManager.CurrentTransientManager.EraseTransient(shown, new IntegerCollection()); } catch (Exception) { }
            if (gone)
            {
                if (points != null) { Autodesk.AutoCAD.Runtime.Overrule.RemoveOverrule(Kind, points); points.Dispose(); }
                if (shown != null) shown.Dispose();
            }
            else { var none = new Cloud(); if (points != null) points.Of = none; var d = shown as Dots; if (d != null) d.Of = none; left.Add(points); left.Add(shown); }
            points = null; shown = null; on = false;
        }
        /// <summary>Shows or hides it, and says what it did.</summary>
        public static string Toggle(Document doc)
        {
            if (cloud == null) return "Open a scan first, with CSTPOPEN."; if (home != doc) return "The scan is shown in " + Path.GetFileName(home.Name) + ".";
            if (on) Hide(); else Show(); doc.Editor.UpdateScreen(); return on ? "The scan is shown." : "The scan is hidden. Run CSTPCLOUD again to show it.";
        }
    }

    /// <summary>Lines shown while a command is running, before they are kept.</summary>
    public sealed class Preview : IDisposable
    {
        readonly List<Autodesk.AutoCAD.DatabaseServices.Polyline> L = new List<Autodesk.AutoCAD.DatabaseServices.Polyline>();
        public void Set(IEnumerable<double[]> lines, short color = 2)
        {
            Dispose(); foreach (var p in lines ?? new double[0][])
            {
                if (p.Length < 6) continue; var l = new Autodesk.AutoCAD.DatabaseServices.Polyline(); for (int i = 0, k = 0; i + 2 < p.Length; i += 3, k++) l.AddVertexAt(k, new Point2d(p[i], p[i + 1]), 0, 0, 0);
                l.Elevation = p[2]; l.ColorIndex = color; L.Add(l); TransientManager.CurrentTransientManager.AddTransient(l, TransientDrawingMode.DirectTopmost, 128, new IntegerCollection());
            }
        }
        public void Dispose() { foreach (var l in L) { TransientManager.CurrentTransientManager.EraseTransient(l, new IntegerCollection()); l.Dispose(); } L.Clear(); }
    }
}
