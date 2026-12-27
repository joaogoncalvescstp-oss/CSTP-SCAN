// Puts the items into the current drawing as real AutoCAD objects on the city layers.
using System;
using System.Collections.Generic;
using System.Linq;
using Autodesk.AutoCAD.ApplicationServices;
using Autodesk.AutoCAD.Colors;
using Autodesk.AutoCAD.DatabaseServices;
using Autodesk.AutoCAD.Geometry;

namespace CstpScan
{
    public static class Draw
    {
        public const string App = "CSTPSCAN";

        public static Reply Apply(Document doc, Msg q)
        {
            var db = doc.Database; var r = new Reply { m = "drew" };
            var civil = q.cogo && Civil.Here(db);
            using (doc.LockDocument())
            using (var tr = db.TransactionManager.StartTransaction())
            {
                Register(db, tr);
                var key = Ledger.Key(q.set); var rows = ReadLedger(db, tr, key);
                var live = rows.ToDictionary(e => e.Key, e => e.Value.Any(h => Find(db, h) != ObjectId.Null));
                var plan = Plan.Make(live, q.items ?? new Item[0], q.again, q.hs);

                var total = plan.Erase.Count + plan.Create.Count; var at = 0; var layer = "";
                Func<string[]> data = () => new[] { "Drawn|" + r.added.ToString("N0") + " of " + plan.Create.Count.ToString("N0"), "Taken out|" + r.removed.ToString("N0"), "Already there|" + plan.Kept.ToString("N0"), "Layer|" + layer };
                foreach (var h in plan.Erase)
                {
                    Work.Say("Taking out what changed", at++, total, data);
                    foreach (var s in rows[h])
                    {
                        var id = Find(db, s); if (id == ObjectId.Null) continue;
                        // the last true: also on a locked layer
                        if (Civil.IsPoint(id)) Civil.Remove(db, id); else tr.GetObject(id, OpenMode.ForWrite, false, true).Erase();
                        r.removed++;
                    }
                    rows.Remove(h);
                }

                Work.Say("Setting up layers and symbols", 0, 0, data); Layers(db, tr, q.layers); Blocks(db, tr, q.blocks);
                var space = (BlockTableRecord)tr.GetObject(SymbolUtilityServices.GetBlockModelSpaceId(db), OpenMode.ForWrite);
                foreach (var i in plan.Create)
                {
                    layer = i.l; Work.Say(i.k == "C" ? "Drawing contours" : i.k == "P" ? "Placing points" : "Drawing lines", at++, total, data);
                    var made = Make(db, tr, space, i, q, civil, r);
                    var hs = new List<string>();
                    foreach (var id in made) { Tag(tr, id, q.set, i); hs.Add(id.Handle.ToString()); }
                    if (hs.Count > 0) { rows[i.h] = hs.ToArray(); r.added++; }
                }
                r.kept = plan.Kept; r.hs = plan.Gone.ToArray();
                layer = ""; Work.Say("Saving to the drawing", 0, 0, () => data().Take(3).ToArray()); Work.Last("Saving to the drawing");
                WriteLedger(db, tr, key, rows);
                tr.Commit();
            }
            r.warn = Units(db); doc.Editor.UpdateScreen();
            return r;
        }

        static IEnumerable<ObjectId> Make(Database db, Transaction tr, BlockTableRecord space, Item i, Msg q, bool civil, Reply r)
        {
            var made = new List<ObjectId>();
            Func<Entity, string, ObjectId> add = (e, l) =>
            {
                e.SetDatabaseDefaults(db); if (!string.IsNullOrEmpty(l)) e.Layer = l;
                var id = space.AppendEntity(e); tr.AddNewlyCreatedDBObject(e, true); made.Add(id); return id;
            };
            if (i.k == "L")
            {
                var pts = new Point3dCollection(); for (var n = 0; n + 2 < i.p.Length; n += 3) pts.Add(new Point3d(i.p[n], i.p[n + 1], i.p[n + 2]));
                if (pts.Count < 2) return made;
                var pl = new Polyline3d(Poly3dType.SimplePoly, pts, i.c); var id = add(pl, i.l); pl.DowngradeOpen();
                if (q.feature && Civil.Here(db))
                {
                    string why; var f = Civil.FeatureLine(tr, id, i.l, i.d, out why);
                    if (f != ObjectId.Null) { pl.UpgradeOpen(); pl.Erase(); made.Clear(); made.Add(f); }
                    else { r.plain++; if (r.why == null) r.why = why; }
                }
            }
            else if (i.k == "C")
            {
                var pl = new Polyline(); for (int n = 0, k = 0; n + 1 < i.p.Length; n += 2, k++) pl.AddVertexAt(k, new Point2d(i.p[n], i.p[n + 1]), 0, 0, 0);
                pl.Elevation = i.z; pl.Closed = i.c; add(pl, i.l);
            }
            else if (i.k == "P")
            {
                var at = new Point3d(i.x, i.y, i.z);
                if (civil) { var g = Civil.AddPoint(db, at, i.d); ((Entity)tr.GetObject(g, OpenMode.ForWrite, false, true)).Layer = i.l; made.Add(g); return made; }
                var bt = (BlockTable)tr.GetObject(db.BlockTableId, OpenMode.ForRead); var s = q.scale > 0 ? q.scale : 20;
                if (!string.IsNullOrEmpty(i.b) && bt.Has(i.b)) add(new BlockReference(at, bt[i.b]) { ScaleFactors = new Scale3d(s) }, i.l); else add(new DBPoint(at), i.l);
                if (!string.IsNullOrEmpty(i.t)) add(new DBText { Position = new Point3d(i.x + .08 * s, i.y + .04 * s, i.z), Height = .08 * s, TextString = i.t }, string.IsNullOrEmpty(i.ll) ? i.l : i.ll);
            }
            return made;
        }

        // a layer that is already in the drawing keeps its own colour and linetype
        static void Layers(Database db, Transaction tr, Layer[] want)
        {
            if (want == null) return; var lt = (LayerTable)tr.GetObject(db.LayerTableId, OpenMode.ForRead);
            foreach (var w in want)
            {
                if (w == null || string.IsNullOrEmpty(w.n) || lt.Has(w.n)) continue;
                var l = new LayerTableRecord { Name = w.n, Color = Color.FromColorIndex(ColorMethod.ByAci, (short)(w.c < 1 || w.c > 255 ? 7 : w.c)), IsPlottable = w.plot };
                var t = Linetype(db, tr, w.lt); if (t != ObjectId.Null) l.LinetypeObjectId = t;
                if (!lt.IsWriteEnabled) lt.UpgradeOpen(); lt.Add(l); tr.AddNewlyCreatedDBObject(l, true);
            }
        }

        static ObjectId Linetype(Database db, Transaction tr, string n)
        {
            if (string.IsNullOrEmpty(n) || n == "Continuous") return ObjectId.Null;
            var t = (LinetypeTable)tr.GetObject(db.LinetypeTableId, OpenMode.ForRead); if (t.Has(n)) return t[n];
            foreach (var f in new[] { "acad.lin", "C3D.lin" }) try { db.LoadLineTypeFile(n, f); if (t.Has(n)) return t[n]; } catch (Autodesk.AutoCAD.Runtime.Exception) { }
            return ObjectId.Null;      // the city template has it; without the template the line stays solid
        }

        static void Blocks(Database db, Transaction tr, BlockDef[] want)
        {
            if (want == null) return; var bt = (BlockTable)tr.GetObject(db.BlockTableId, OpenMode.ForRead);
            foreach (var w in want)
            {
                if (w == null || w.e == null || bt.Has(w.n)) continue;
                if (!bt.IsWriteEnabled) bt.UpgradeOpen();
                var b = new BlockTableRecord { Name = w.n }; bt.Add(b); tr.AddNewlyCreatedDBObject(b, true);
                foreach (var e in w.e)
                {
                    Entity o;
                    if (e.t == "t") o = new DBText { Position = new Point3d(e.p[0], e.p[1], 0), Height = e.p[2], TextString = e.s ?? "" };
                    else { var pl = new Polyline(); for (int n = 0, k = 0; n + 1 < e.p.Length; n += 2, k++) pl.AddVertexAt(k, new Point2d(e.p[n], e.p[n + 1]), 0, 0, 0); pl.Closed = e.t == "f"; o = pl; }
                    o.SetDatabaseDefaults(db); o.Layer = "0"; b.AppendEntity(o); tr.AddNewlyCreatedDBObject(o, true);
                }
            }
        }

        static void Register(Database db, Transaction tr)
        {
            var t = (RegAppTable)tr.GetObject(db.RegAppTableId, OpenMode.ForRead); if (t.Has(App)) return;
            t.UpgradeOpen(); var a = new RegAppTableRecord { Name = App }; t.Add(a); tr.AddNewlyCreatedDBObject(a, true);
        }

        static void Tag(Transaction tr, ObjectId id, string set, Item i)
        {
            var o = tr.GetObject(id, OpenMode.ForWrite, false, true);
            using (var x = new ResultBuffer(new TypedValue((int)DxfCode.ExtendedDataRegAppName, App), new TypedValue((int)DxfCode.ExtendedDataAsciiString, Short(set)), new TypedValue((int)DxfCode.ExtendedDataAsciiString, i.h))) o.XData = x;
        }
        static string Short(string s) { s = s ?? ""; return s.Length > 200 ? s.Substring(0, 200) : s; }

        /// <summary>The content name of something this plugin drew, or null.</summary>
        public static string NameOf(DBObject o)
        {
            using (var x = o.GetXDataForApplication(App)) { if (x == null) return null; var v = x.AsArray(); return v.Length > 2 ? v[2].Value as string : null; }
        }

        static ObjectId Find(Database db, string handle)
        {
            long v; ObjectId id;
            if (!long.TryParse(handle, System.Globalization.NumberStyles.HexNumber, null, out v)) return ObjectId.Null;
            return db.TryGetObjectId(new Handle(v), out id) && !id.IsNull && !id.IsErased ? id : ObjectId.Null;
        }

        static Dictionary<string, string[]> ReadLedger(Database db, Transaction tr, string key)
        {
            var o = new Dictionary<string, string[]>(); var nod = (DBDictionary)tr.GetObject(db.NamedObjectsDictionaryId, OpenMode.ForRead);
            if (!nod.Contains(key)) return o; var x = tr.GetObject(nod.GetAt(key), OpenMode.ForRead) as Xrecord; if (x == null || x.Data == null) return o;
            foreach (var v in x.Data.AsArray()) { var s = v.Value as string; if (s != null) { var e = Ledger.Parse(s); o[e.Key] = e.Value; } }
            return o;
        }

        static void WriteLedger(Database db, Transaction tr, string key, Dictionary<string, string[]> rows)
        {
            var nod = (DBDictionary)tr.GetObject(db.NamedObjectsDictionaryId, OpenMode.ForWrite); Xrecord x;
            if (nod.Contains(key)) x = (Xrecord)tr.GetObject(nod.GetAt(key), OpenMode.ForWrite); else { x = new Xrecord(); nod.SetAt(key, x); tr.AddNewlyCreatedDBObject(x, true); }
            x.Data = new ResultBuffer(rows.Select(e => new TypedValue((int)DxfCode.Text, Ledger.Row(e.Key, e.Value))).ToArray());
        }

        public static string Units(Database db)
        {
            var u = db.Insunits.ToString();
            return u == "Feet" || u == "Undefined" || u.IndexOf("Survey", StringComparison.OrdinalIgnoreCase) >= 0 ? null : "This drawing is set to " + u + ". The scan is in US survey feet, so check the drawing units.";
        }

        /// <summary>What was drawn into this drawing for a scan, and which of it the user has erased since.</summary>
        public static void Known(Document doc, string set, out string[] have, out string[] gone)
        {
            using (var tr = doc.TransactionManager.StartOpenCloseTransaction())
            {
                var rows = ReadLedger(doc.Database, tr, Ledger.Key(set)); have = rows.Keys.ToArray();
                gone = rows.Where(e => e.Value.All(h => Find(doc.Database, h) == ObjectId.Null)).Select(e => e.Key).ToArray();
            }
        }

        /// <summary>Moves the view to a place, r ft from the middle to the top.</summary>
        public static void Zoom(Document doc, double x, double y, double r)
        {
            using (doc.LockDocument())
            using (var v = doc.Editor.GetCurrentView())
            {
                var m = Matrix3d.PlaneToWorld(v.ViewDirection); m = Matrix3d.Displacement(v.Target - Point3d.Origin) * m; m = Matrix3d.Rotation(-v.ViewTwist, v.ViewDirection, v.Target) * m;
                var c = new Point3d(x, y, 0).TransformBy(m.Inverse()); var ratio = v.Width / v.Height; r = Math.Max(5, r);
                v.CenterPoint = new Point2d(c.X, c.Y); v.Height = 2 * r; v.Width = 2 * r * ratio; doc.Editor.SetCurrentView(v);
            }
        }

        /// <summary>The objects in the drawing with these content names.</summary>
        public static ObjectId[] Named(Document doc, string set, string[] hs)
        {
            using (var tr = doc.TransactionManager.StartOpenCloseTransaction())
            {
                var rows = ReadLedger(doc.Database, tr, Ledger.Key(set)); var o = new List<ObjectId>();
                foreach (var h in hs ?? new string[0]) { string[] v; if (rows.TryGetValue(h, out v)) o.AddRange(v.Select(s => Find(doc.Database, s)).Where(i => i != ObjectId.Null)); }
                return o.ToArray();
            }
        }
    }
}
