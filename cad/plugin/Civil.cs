// The Civil 3D part: COGO points, feature lines and the surface. Every call is kept out of line, so plain AutoCAD never loads a Civil 3D library.
using System;
using System.Linq;
using System.Runtime.CompilerServices;
using Autodesk.AutoCAD.DatabaseServices;
using Autodesk.AutoCAD.Geometry;
using Autodesk.Civil.ApplicationServices;
using CDb = Autodesk.Civil.DatabaseServices;

namespace CstpScan
{
    public static class Civil
    {
        static bool? has;
        public static bool Here(Database db)
        {
            if (has == null) has = AppDomain.CurrentDomain.GetAssemblies().Any(a => a.GetName().Name.Equals("AeccDbMgd", StringComparison.OrdinalIgnoreCase)) || Load();
            if (has == false) return false;
            try { return Doc(db); } catch (Exception) { return false; }
        }
        static bool Load() { try { return System.Reflection.Assembly.Load("AeccDbMgd") != null; } catch (Exception) { return false; } }
        [MethodImpl(MethodImplOptions.NoInlining)] static bool Doc(Database db) { return CivilDocument.GetCivilDocument(db) != null; }

        public static bool IsPoint(ObjectId id) { return id.ObjectClass.Name == "AeccDbCogoPoint"; }

        /// <summary>A COGO point. The drawing's description keys give it the city style, layer and label.</summary>
        [MethodImpl(MethodImplOptions.NoInlining)]
        public static ObjectId AddPoint(Database db, Point3d at, string desc) { return CivilDocument.GetCivilDocument(db).CogoPoints.Add(at, desc ?? "", true, true, true); }

        [MethodImpl(MethodImplOptions.NoInlining)]
        public static void Remove(Database db, ObjectId id) { CivilDocument.GetCivilDocument(db).CogoPoints.Remove(id); }

        [MethodImpl(MethodImplOptions.NoInlining)]
        public static ObjectId FeatureLine(Transaction tr, ObjectId pl, string layer, string code, out string why)
        {
            why = null;
            try
            {
                var id = CDb.FeatureLine.Create("", pl); var f = (CDb.FeatureLine)tr.GetObject(id, OpenMode.ForWrite); f.Layer = layer;
                try { if (!string.IsNullOrEmpty(code)) f.Description = code; } catch (Exception) { }
                // in a site, lines that cross would change each other's elevations
                try { if (!f.SiteId.IsNull) CDb.FeatureLine.MoveToNoneSite(id); } catch (Exception) { }
                return id;
            }
            catch (Exception x) { why = x.Message; return ObjectId.Null; }
        }

        /// <summary>A TIN surface from the ground shots and the lines the ground breaks along. One of the same name is replaced.</summary>
        [MethodImpl(MethodImplOptions.NoInlining)]
        public static Reply Surface(Autodesk.AutoCAD.ApplicationServices.Document doc, Msg q)
        {
            var db = doc.Database; var r = new Reply { m = "surface", name = q.name };
            using (doc.LockDocument())
            using (var tr = db.TransactionManager.StartTransaction())
            {
                int shots = (q.pts ?? new double[0]).Length / 3, all = (q.lines ?? new double[0][]).Length, at = 0;
                Func<string[]> data = () => new[] { "Surface|" + q.name, "Ground shots|" + shots.ToString("N0"), "Breaklines|" + r.kept.ToString("N0") + " of " + all.ToString("N0"), "Not accepted|" + r.removed.ToString("N0") };
                Work.Say("Adding the ground shots", 0, 0, data);
                foreach (ObjectId id in CivilDocument.GetCivilDocument(db).GetSurfaceIds()) { var s = tr.GetObject(id, OpenMode.ForRead) as CDb.Surface; if (s != null && s.Name == q.name) { s.UpgradeOpen(); s.Erase(); } }
                var t = (CDb.TinSurface)tr.GetObject(CDb.TinSurface.Create(db, q.name), OpenMode.ForWrite);
                var pts = To3d(q.pts); if (pts.Count > 0) t.AddVertices(pts); r.added = pts.Count;
                foreach (var l in q.lines ?? new double[0][])
                {
                    Work.Say("Adding breaklines", at++, all, data); var b = To3d(l); if (b.Count < 2) continue;
                    try { t.BreaklinesDefinition.AddStandardBreaklines(b, .1, 100, 0, 0); r.kept++; }
                    catch (Exception) { try { t.BreaklinesDefinition.AddStandardBreaklines(b, .1, 100, .01, .01); r.kept++; } catch (Exception) { r.removed++; } }
                }
                Work.Say("Building the surface", 0, 0, data); t.Rebuild(); Work.Last("Saving to the drawing"); tr.Commit();
            }
            r.warn = Draw.Units(db); return r;
        }
        static Point3dCollection To3d(double[] p) { var o = new Point3dCollection(); if (p != null) for (var i = 0; i + 2 < p.Length; i += 3) o.Add(new Point3d(p[i], p[i + 1], p[i + 2])); return o; }
    }
}
