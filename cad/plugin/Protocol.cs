// What the panel page and the plugin say to each other, as JSON. No Autodesk types here, so it can be tested anywhere.
using System.Collections.Generic;
using System.IO;
using System.Runtime.Serialization;
using System.Runtime.Serialization.Json;
using System.Text;

namespace CstpScan
{
    [DataContract] public class Layer { [DataMember] public string n; [DataMember] public int c; [DataMember] public string lt; [DataMember] public bool plot; }
    [DataContract] public class BlockPart { [DataMember] public string t; [DataMember] public double[] p; [DataMember] public string s; }
    [DataContract] public class BlockDef { [DataMember] public string n; [DataMember] public BlockPart[] e; }

    /// <summary>One thing to draw. k: L line, P point, C contour. h names its content: the same h is the same drawing.</summary>
    [DataContract]
    public class Item
    {
        [DataMember] public string k, h, l, ll, d, t, b;
        [DataMember] public int id;
        [DataMember] public bool c;
        [DataMember] public double x, y, z;
        [DataMember] public double[] p;
    }

    [DataContract]
    public class Msg
    {
        [DataMember] public string m, set, name, text;
        [DataMember] public Item[] items;
        [DataMember] public Layer[] layers;
        [DataMember] public BlockDef[] blocks;
        [DataMember] public bool cogo, feature, again, on;
        [DataMember] public double scale, x, y, r;
        [DataMember] public string[] hs;
        [DataMember] public double[] pts;
        [DataMember] public double[][] lines;
        // what the page is doing, for the progress window
        [DataMember] public int job;
        [DataMember] public bool bad, stop;
        [DataMember] public double part, sec;
        [DataMember] public string[] rows, done;
    }

    [DataContract]
    public class Reply
    {
        [DataMember(EmitDefaultValue = false)] public string m, product, units, error, warn, name, what, text;
        [DataMember(EmitDefaultValue = false)] public bool civil, end;
        [DataMember] public int added, removed, kept;
        [DataMember(EmitDefaultValue = false)] public string[] hs;
        [DataMember] public double x, y, z;
        // lines that could not become feature lines, and why the first of them could not
        [DataMember(EmitDefaultValue = false)] public int plain;
        [DataMember(EmitDefaultValue = false)] public string why;
    }

    /// <summary>What the engine is to look for and how it is drawn, from CSTPSETTINGS.</summary>
    [DataContract]
    public class Opts
    {
        [DataMember] public string quality = "best", xf = "auto", ground = "auto";
        [DataMember] public double max, view = 1, minQ = .3, contour = 1, shots = 25, dE, dN, dZ, scale = 20;
        [DataMember] public bool cogo = true, feature = true, verts;
        [DataMember] public int start = 1000;
    }

    /// <summary>One request of an AutoCAD command to the engine (cad/engine/session.js).</summary>
    [DataContract]
    public class Req
    {
        [DataMember] public string m = "cad";
        [DataMember] public int id;
        [DataMember(Name = "do")] public string act;
        [DataMember] public Opts o;
        [DataMember(EmitDefaultValue = false)] public string[] files, have, gone, tags;
        [DataMember(EmitDefaultValue = false)] public string dwg, cat, q, code, kind, path, k;
        [DataMember(EmitDefaultValue = false)] public double x, y, z, r;
        [DataMember(EmitDefaultValue = false)] public double[] v;
        [DataMember(EmitDefaultValue = false)] public double[][] pts, clip;
        [DataMember(EmitDefaultValue = false)] public bool line, closed, again;
        [DataMember(EmitDefaultValue = false)] public int item;
    }

    [DataContract]
    public class Check
    {
        [DataMember] public int id, q;
        [DataMember] public string code, name, why;
        [DataMember] public string[] alt, hs;
        [DataMember] public double x, y, r;
    }

    [DataContract]
    public class Answer
    {
        [DataMember] public string m, what, error, text, warn, name, set, f, f2, t;
        [DataMember] public int id;
        [DataMember] public bool end, cut;
        [DataMember] public double z;
        [DataMember] public double[] box;
        [DataMember] public double[][] lines;
        [DataMember] public Msg draw, work;
        [DataMember] public Check[] items;
    }

    public static class Json
    {
        public static T Read<T>(string s)
        {
            using (var ms = new MemoryStream(Encoding.UTF8.GetBytes(s))) return (T)new DataContractJsonSerializer(typeof(T)).ReadObject(ms);
        }
        public static string Write<T>(T o)
        {
            using (var ms = new MemoryStream()) { new DataContractJsonSerializer(typeof(T)).WriteObject(ms, o); return Encoding.UTF8.GetString(ms.ToArray()); }
        }
    }

    /// <summary>What an update has to do. Only what changed is touched, and what the user erased in the drawing is not brought back.</summary>
    public class Plan
    {
        public readonly List<Item> Create = new List<Item>();
        public readonly List<string> Erase = new List<string>(), Gone = new List<string>();
        public int Kept;

        /// <param name="stay">what is not in the list but is left alone: an earlier session's</param>
        /// <param name="drawn">what earlier updates drew, and whether it is still in the drawing</param>
        public static Plan Make(IDictionary<string, bool> drawn, IEnumerable<Item> want, bool again, IEnumerable<string> stay = null)
        {
            var p = new Plan(); var seen = new HashSet<string>();
            foreach (var i in want)
            {
                if (i == null || string.IsNullOrEmpty(i.h) || !seen.Add(i.h)) continue;
                bool there;
                if (!drawn.TryGetValue(i.h, out there)) p.Create.Add(i);
                else if (there) p.Kept++;
                else if (again) p.Create.Add(i);
                else p.Gone.Add(i.h);
            }
            if (stay != null) seen.UnionWith(stay); foreach (var k in drawn) if (!seen.Contains(k.Key)) p.Erase.Add(k.Key);
            return p;
        }
    }

    /// <summary>The list kept in the drawing: content name, then the handles drawn for it.</summary>
    public static class Ledger
    {
        public static string Row(string h, IEnumerable<string> handles) { return h + "|" + string.Join(",", handles); }
        public static KeyValuePair<string, string[]> Parse(string row)
        {
            var i = row.IndexOf('|');
            return i < 0 ? new KeyValuePair<string, string[]>(row, new string[0]) : new KeyValuePair<string, string[]>(row.Substring(0, i), row.Substring(i + 1).Split(new[] { ',' }, System.StringSplitOptions.RemoveEmptyEntries));
        }
        /// <summary>A name the drawing's dictionary accepts.</summary>
        public static string Key(string set)
        {
            var b = new StringBuilder("CSTPSCAN_");
            foreach (var ch in set ?? "") b.Append(char.IsLetterOrDigit(ch) || ch == '_' || ch == '-' ? ch : '_');
            return b.Length > 200 ? b.ToString(0, 200) : b.ToString();
        }
    }
}
