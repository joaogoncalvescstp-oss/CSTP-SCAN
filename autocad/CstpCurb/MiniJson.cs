using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;

// Minimal JSON DOM (subset of the System.Text.Json.Nodes API). Self-contained on
// purpose: AutoCAD 2021-2024 load their own versions of System.Text.Json /
// System.Memory, and shipping different ones with a plugin causes load failures.
namespace CstpScan.Cad.Json
{
    public abstract class JsonNode
    {
        public virtual JsonNode this[string key]
        {
            get => throw new InvalidOperationException("not a JSON object");
            set => throw new InvalidOperationException("not a JSON object");
        }

        public virtual JsonNode this[int index] => throw new InvalidOperationException("not a JSON array");

        public virtual T GetValue<T>() => throw new InvalidOperationException("not a JSON value");

        public string ToJsonString()
        {
            var sb = new StringBuilder();
            Write(sb);
            return sb.ToString();
        }

        public override string ToString() => ToJsonString();

        internal abstract void Write(StringBuilder sb);

        public static implicit operator JsonNode(double v) => new JsonValue(v);
        public static implicit operator JsonNode(int v) => new JsonValue((double)v);
        public static implicit operator JsonNode(long v) => new JsonValue((double)v);
        public static implicit operator JsonNode(bool v) => new JsonValue(v);
        public static implicit operator JsonNode(string v) => v == null ? null : new JsonValue(v);

        public static JsonNode Parse(string text)
        {
            int i = 0;
            var node = Parser.Value(text, ref i);
            Parser.Ws(text, ref i);
            if (i != text.Length) throw new FormatException($"unexpected text at position {i}");
            return node;
        }

        internal static void WriteNode(StringBuilder sb, JsonNode n)
        {
            if (n == null) sb.Append("null");
            else n.Write(sb);
        }
    }

    public sealed class JsonValue : JsonNode
    {
        private readonly object _v; // double, bool or string

        public JsonValue(double v) { _v = v; }
        public JsonValue(bool v) { _v = v; }
        public JsonValue(string v) { _v = v; }

        public override T GetValue<T>()
        {
            if (_v is T t) return t;
            return (T)Convert.ChangeType(_v, typeof(T), CultureInfo.InvariantCulture);
        }

        internal override void Write(StringBuilder sb)
        {
            switch (_v)
            {
                case double d:
                    if (double.IsNaN(d) || double.IsInfinity(d)) sb.Append("null");
                    else sb.Append(d.ToString("R", CultureInfo.InvariantCulture));
                    break;
                case bool b: sb.Append(b ? "true" : "false"); break;
                default: WriteString(sb, (string)_v); break;
            }
        }

        internal static void WriteString(StringBuilder sb, string s)
        {
            sb.Append('"');
            foreach (char c in s)
            {
                switch (c)
                {
                    case '"': sb.Append("\\\""); break;
                    case '\\': sb.Append("\\\\"); break;
                    case '\n': sb.Append("\\n"); break;
                    case '\r': sb.Append("\\r"); break;
                    case '\t': sb.Append("\\t"); break;
                    default:
                        if (c < 0x20 || c > 0x7e) sb.Append("\\u").Append(((int)c).ToString("x4"));
                        else sb.Append(c);
                        break;
                }
            }
            sb.Append('"');
        }
    }

    public sealed class JsonObject : JsonNode, IEnumerable<KeyValuePair<string, JsonNode>>
    {
        private readonly List<KeyValuePair<string, JsonNode>> _items = new List<KeyValuePair<string, JsonNode>>();

        public override JsonNode this[string key]
        {
            get
            {
                foreach (var kv in _items) if (kv.Key == key) return kv.Value;
                return null;
            }
            set
            {
                int i = _items.FindIndex(kv => kv.Key == key);
                if (i >= 0) _items[i] = new KeyValuePair<string, JsonNode>(key, value);
                else _items.Add(new KeyValuePair<string, JsonNode>(key, value));
            }
        }

        public bool ContainsKey(string key) => _items.Any(kv => kv.Key == key);

        public IEnumerator<KeyValuePair<string, JsonNode>> GetEnumerator() => _items.GetEnumerator();
        IEnumerator IEnumerable.GetEnumerator() => GetEnumerator();

        internal override void Write(StringBuilder sb)
        {
            sb.Append('{');
            for (int i = 0; i < _items.Count; i++)
            {
                if (i > 0) sb.Append(',');
                JsonValue.WriteString(sb, _items[i].Key);
                sb.Append(':');
                WriteNode(sb, _items[i].Value);
            }
            sb.Append('}');
        }
    }

    public sealed class JsonArray : JsonNode, IEnumerable<JsonNode>
    {
        private readonly List<JsonNode> _items;

        public JsonArray(params JsonNode[] items) { _items = new List<JsonNode>(items ?? new JsonNode[0]); }

        public int Count => _items.Count;
        public void Add(JsonNode n) => _items.Add(n);
        public override JsonNode this[int index] => _items[index];

        public IEnumerator<JsonNode> GetEnumerator() => _items.GetEnumerator();
        IEnumerator IEnumerable.GetEnumerator() => GetEnumerator();

        internal override void Write(StringBuilder sb)
        {
            sb.Append('[');
            for (int i = 0; i < _items.Count; i++)
            {
                if (i > 0) sb.Append(',');
                WriteNode(sb, _items[i]);
            }
            sb.Append(']');
        }
    }

    internal static class Parser
    {
        public static void Ws(string s, ref int i)
        {
            while (i < s.Length && char.IsWhiteSpace(s[i])) i++;
        }

        public static JsonNode Value(string s, ref int i)
        {
            Ws(s, ref i);
            if (i >= s.Length) throw new FormatException("unexpected end of JSON");
            char c = s[i];
            if (c == '{') return Obj(s, ref i);
            if (c == '[') return Arr(s, ref i);
            if (c == '"') return new JsonValue(Str(s, ref i));
            if (Lit(s, ref i, "true")) return new JsonValue(true);
            if (Lit(s, ref i, "false")) return new JsonValue(false);
            if (Lit(s, ref i, "null")) return null;
            return Num(s, ref i);
        }

        private static bool Lit(string s, ref int i, string lit)
        {
            if (string.CompareOrdinal(s, i, lit, 0, lit.Length) != 0) return false;
            i += lit.Length;
            return true;
        }

        private static JsonObject Obj(string s, ref int i)
        {
            var o = new JsonObject();
            i++; // {
            Ws(s, ref i);
            if (i < s.Length && s[i] == '}') { i++; return o; }
            while (true)
            {
                Ws(s, ref i);
                if (i >= s.Length || s[i] != '"') throw new FormatException($"expected a key at position {i}");
                string key = Str(s, ref i);
                Ws(s, ref i);
                Expect(s, ref i, ':');
                o[key] = Value(s, ref i);
                Ws(s, ref i);
                if (i < s.Length && s[i] == ',') { i++; continue; }
                Expect(s, ref i, '}');
                return o;
            }
        }

        private static JsonArray Arr(string s, ref int i)
        {
            var a = new JsonArray();
            i++; // [
            Ws(s, ref i);
            if (i < s.Length && s[i] == ']') { i++; return a; }
            while (true)
            {
                a.Add(Value(s, ref i));
                Ws(s, ref i);
                if (i < s.Length && s[i] == ',') { i++; continue; }
                Expect(s, ref i, ']');
                return a;
            }
        }

        private static void Expect(string s, ref int i, char c)
        {
            if (i >= s.Length || s[i] != c) throw new FormatException($"expected '{c}' at position {i}");
            i++;
        }

        private static string Str(string s, ref int i)
        {
            var sb = new StringBuilder();
            i++; // opening quote
            while (i < s.Length)
            {
                char c = s[i++];
                if (c == '"') return sb.ToString();
                if (c != '\\') { sb.Append(c); continue; }
                if (i >= s.Length) break;
                char e = s[i++];
                switch (e)
                {
                    case 'n': sb.Append('\n'); break;
                    case 'r': sb.Append('\r'); break;
                    case 't': sb.Append('\t'); break;
                    case 'b': sb.Append('\b'); break;
                    case 'f': sb.Append('\f'); break;
                    case 'u':
                        sb.Append((char)int.Parse(s.Substring(i, 4), NumberStyles.HexNumber, CultureInfo.InvariantCulture));
                        i += 4;
                        break;
                    default: sb.Append(e); break; // " \ /
                }
            }
            throw new FormatException("unterminated string");
        }

        private static JsonValue Num(string s, ref int i)
        {
            int start = i;
            while (i < s.Length && "+-0123456789.eE".IndexOf(s[i]) >= 0) i++;
            if (i == start) throw new FormatException($"unexpected character '{s[i]}' at position {i}");
            return new JsonValue(double.Parse(s.Substring(start, i - start), NumberStyles.Float, CultureInfo.InvariantCulture));
        }
    }
}
