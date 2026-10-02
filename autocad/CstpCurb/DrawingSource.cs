using System;
using System.Linq;
using Autodesk.AutoCAD.DatabaseServices;

namespace CstpScan.Cad
{
    /// <summary>The point cloud file used for tracing, saved inside each drawing.</summary>
    public static class DrawingSource
    {
        private const string Key = "CSTP_SCAN_CURB_SOURCE";

        public static (string path, int[] classes) Get(Database db)
        {
            using (var tr = db.TransactionManager.StartTransaction())
            {
                var nod = (DBDictionary)tr.GetObject(db.NamedObjectsDictionaryId, OpenMode.ForRead);
                if (!nod.Contains(Key)) return (null, null);
                var xr = (Xrecord)tr.GetObject(nod.GetAt(Key), OpenMode.ForRead);
                var vals = xr.Data?.AsArray();
                tr.Commit();
                if (vals == null || vals.Length == 0) return (null, null);
                string path = vals[0].Value as string;
                string classes = vals.Length > 1 ? vals[1].Value as string : "";
                return (path, ParseClasses(classes));
            }
        }

        public static void Set(Database db, string path, int[] classes)
        {
            using (var tr = db.TransactionManager.StartTransaction())
            {
                var nod = (DBDictionary)tr.GetObject(db.NamedObjectsDictionaryId, OpenMode.ForWrite);
                var data = new ResultBuffer(
                    new TypedValue((int)DxfCode.Text, path),
                    new TypedValue((int)DxfCode.Text, FormatClasses(classes)));
                if (nod.Contains(Key))
                {
                    var xr = (Xrecord)tr.GetObject(nod.GetAt(Key), OpenMode.ForWrite);
                    xr.Data = data;
                }
                else
                {
                    var xr = new Xrecord { Data = data };
                    nod.SetAt(Key, xr);
                    tr.AddNewlyCreatedDBObject(xr, true);
                }
                tr.Commit();
            }
        }

        public static int[] ParseClasses(string text)
        {
            if (string.IsNullOrWhiteSpace(text)) return new int[0];
            return text.Split(new[] { ',', ' ', ';' }, StringSplitOptions.RemoveEmptyEntries)
                       .Select(t => int.Parse(t.Trim())).ToArray();
        }

        public static string FormatClasses(int[] classes) =>
            classes == null ? "" : string.Join(",", classes);
    }
}
