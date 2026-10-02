using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using CstpScan.Cad.Json;
using Autodesk.AutoCAD.Colors;
using Autodesk.AutoCAD.DatabaseServices;
using Autodesk.AutoCAD.Geometry;

namespace CstpScan.Cad
{
    /// <summary>A traced curb as returned by the engine (drawing coordinates).</summary>
    public class Curb
    {
        public Dictionary<string, List<Point3d>> Lines { get; } = new Dictionary<string, List<Point3d>>();
        public double Length { get; set; }
        public double MeanHeight { get; set; }
        public bool Closed { get; set; }

        public static List<Curb> FromResponse(JsonObject resp, Settings s)
        {
            var list = new List<Curb>();
            var curbs = resp["curbs"] as JsonArray;
            if (curbs == null) return list;
            foreach (var cn in curbs)
            {
                var c = (JsonObject)cn;
                var curb = new Curb
                {
                    Length = c["length"]?.GetValue<double>() ?? 0,
                    MeanHeight = c["mean_height"]?.GetValue<double>() ?? 0,
                    Closed = c["closed"]?.GetValue<bool>() ?? false,
                };
                foreach (var kv in (JsonObject)c["lines"])
                {
                    curb.Lines[kv.Key] = ((JsonArray)kv.Value).Select(p =>
                    {
                        var a = (JsonArray)p;
                        return new Point3d(a[0].GetValue<double>() + s.OffsetX,
                                           a[1].GetValue<double>() + s.OffsetY,
                                           a[2].GetValue<double>() + s.OffsetZ);
                    }).ToList();
                }
                list.Add(curb);
            }
            return list;
        }
    }

    public static class CadOutput
    {
        public const string Top = "CURB_TOP";
        public const string Flowline = "CURB_FLOWLINE";
        public const string Face = "CURB_FACE";

        private static readonly Dictionary<string, short> LayerColors = new Dictionary<string, short>
        {
            [Top] = 1,      // red
            [Flowline] = 5, // blue
            [Face] = 3,     // green
        };

        public static IEnumerable<string> EnabledLayers(Settings s)
        {
            if (s.DrawTop) yield return Top;
            if (s.DrawFlowline) yield return Flowline;
            if (s.DrawFace) yield return Face;
        }

        /// <summary>Draws the curbs into model space. Returns the number of lines created.</summary>
        public static int Draw(Database db, IEnumerable<Curb> curbs, Settings s, out string note)
        {
            note = null;
            var created = new List<(ObjectId id, string layer)>();
            using (var tr = db.TransactionManager.StartTransaction())
            {
                var ms = (BlockTableRecord)tr.GetObject(SymbolUtilityServices.GetBlockModelSpaceId(db), OpenMode.ForWrite);
                foreach (var layer in EnabledLayers(s)) EnsureLayer(db, tr, layer);

                foreach (var curb in curbs)
                {
                    foreach (var layer in EnabledLayers(s))
                    {
                        if (!curb.Lines.TryGetValue(layer, out var pts) || pts.Count < 2) continue;
                        bool closed = curb.Closed && pts.Count > 3 && pts[0].DistanceTo(pts[pts.Count - 1]) < 1e-6;
                        var verts = new Point3dCollection((closed ? pts.Take(pts.Count - 1) : pts).ToArray());
                        var pl = new Polyline3d(Poly3dType.SimplePoly, verts, closed) { Layer = layer };
                        created.Add((ms.AppendEntity(pl), layer));
                        tr.AddNewlyCreatedDBObject(pl, true);
                    }
                }
                tr.Commit();
            }

            if (string.Equals(s.Output, "FEATURELINE", StringComparison.OrdinalIgnoreCase))
                note = ConvertToFeatureLines(db, created);
            return created.Count;
        }

        public static void EnsureLayer(Database db, Transaction tr, string name)
        {
            var lt = (LayerTable)tr.GetObject(db.LayerTableId, OpenMode.ForRead);
            if (lt.Has(name)) return;
            lt.UpgradeOpen();
            var rec = new LayerTableRecord
            {
                Name = name,
                Color = Color.FromColorIndex(ColorMethod.ByAci, LayerColors.TryGetValue(name, out var c) ? c : (short)7),
            };
            lt.Add(rec);
            tr.AddNewlyCreatedDBObject(rec, true);
        }

        /// <summary>
        /// Civil 3D: replace the 3D polylines with (site-less) feature lines.
        /// Uses reflection so the plugin also loads in plain AutoCAD.
        /// </summary>
        private static string ConvertToFeatureLines(Database db, List<(ObjectId id, string layer)> polys)
        {
            Type fl = AppDomain.CurrentDomain.GetAssemblies()
                .Select(a => a.GetType("Autodesk.Civil.DatabaseServices.FeatureLine", false))
                .FirstOrDefault(t => t != null);
            MethodInfo create = fl?.GetMethod("Create", BindingFlags.Public | BindingFlags.Static, null,
                                              new[] { typeof(string), typeof(ObjectId) }, null);
            if (create == null)
                return "Feature lines need Civil 3D - 3D polylines were created instead.";

            int ok = 0;
            string error = null;
            string stamp = DateTime.Now.ToString("yyMMdd-HHmmss");
            using (var tr = db.TransactionManager.StartTransaction())
            {
                int n = 0;
                foreach (var (id, layer) in polys)
                {
                    try
                    {
                        var flId = (ObjectId)create.Invoke(null, new object[] { $"{layer}-{stamp}-{++n}", id });
                        var ent = (Entity)tr.GetObject(flId, OpenMode.ForWrite);
                        ent.Layer = layer;
                        tr.GetObject(id, OpenMode.ForWrite).Erase();
                        ok++;
                    }
                    catch (Exception e)
                    {
                        error = (e.InnerException ?? e).Message;
                    }
                }
                tr.Commit();
            }
            return error == null
                ? $"{ok} feature line(s) created."
                : $"{ok} feature line(s) created; the rest stay 3D polylines ({error}).";
        }
    }
}
