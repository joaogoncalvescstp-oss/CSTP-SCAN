// dotnet run --project cad/test [messages.json]   the plugin's own reading and planning code, on made-up and on real messages
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using CstpScan;
if (args.Length > 3 && args[0] == "engine") return EngineRun.Go(args);
var bad = 0; void Ok(bool v, string s) { Console.WriteLine((v ? "ok   " : "FAIL ") + s); if (!v) bad++; }
Item I(string h) => new Item { h = h, k = "P" };
var p = Plan.Make(new Dictionary<string, bool>(), new[] { I("a"), I("b"), I("a"), I(null) }, false); Ok(p.Create.Count == 2 && p.Erase.Count == 0, "first draw, a repeat is drawn once");
var d = new Dictionary<string, bool> { ["a"] = true, ["b"] = true, ["c"] = false };
p = Plan.Make(d, new[] { I("a"), I("c"), I("n") }, false); Ok(p.Create.Single().h == "n" && p.Erase.Single() == "b" && p.Kept == 1 && p.Gone.Single() == "c", "new, removed, kept, and erased by the user");
p = Plan.Make(d, new[] { I("a"), I("b"), I("c") }, true); Ok(p.Create.Single().h == "c" && p.Kept == 2 && p.Gone.Count == 0, "bring back what was erased");
var e = Ledger.Parse(Ledger.Row("Lx1", new[] { "2A", "2B" })); Ok(e.Key == "Lx1" && string.Join(",", e.Value) == "2A,2B" && Ledger.Parse("q").Value.Length == 0, "list kept in the drawing reads back");
Ok(Ledger.Key("a b|c*.las") == "CSTPSCAN_a_b_c__las" && Ledger.Key(null) == "CSTPSCAN_" && Ledger.Key(new string('x', 400)).Length == 200, "dictionary names");
Ok(Json.Write(new Reply { m = "drew", added = 2, warn = "a \"b\"" }).Contains("\"added\":2"), "reply");
// the ribbon: a command, a tip and four pictures for every button
var root = AppContext.BaseDirectory; while (!Directory.Exists(Path.Combine(root, "cad", "icons"))) root = Path.GetDirectoryName(root);
var cs = File.ReadAllText(Path.Combine(root, "cad", "plugin", "Commands.cs")); var pg = File.ReadAllText(Path.Combine(root, "src", "cad.js"));
Ok(Ribbon.Buttons.All(b => cs.Contains($"CommandMethod(\"{b.Command}\"")) && Ribbon.Buttons.Select(b => b.Command).Distinct().Count() == Ribbon.Buttons.Length, $"ribbon: {Ribbon.Buttons.Length} buttons in {Ribbon.Groups.Length} groups, each with its own command");
Ok(Ribbon.Buttons.All(b => b.Tip.Length > 20 && new[] { "16_dark", "16_light", "32_dark", "32_light" }.All(k => File.Exists(Path.Combine(root, "cad", "icons", b.Icon + "_" + k + ".png")))), "ribbon: every button has its tip and its icons");
if (args.Length > 0)
    foreach (var line in File.ReadAllLines(args[0]))
    {
        var q = Json.Read<Msg>(line);
        if (q.m == "draw")
        {
            Ok(q.items.Length > 0 && q.items.All(i => !string.IsNullOrEmpty(i.h) && !string.IsNullOrEmpty(i.l)) && q.items.Select(i => i.h).Distinct().Count() == q.items.Length, $"draw: {q.items.Length} items, each with its own name and a layer");
            Ok(q.items.All(i => i.k == "P" ? i.x != 0 && i.y != 0 : i.k == "L" ? i.p.Length >= 6 && i.p.Length % 3 == 0 : i.k == "C" && i.p.Length >= 4 && i.p.Length % 2 == 0), "draw: every item has its coordinates");
            var l = new HashSet<string>(q.layers.Select(x => x.n)); var b = new HashSet<string>(q.blocks.Select(x => x.n)); Ok(q.items.All(i => l.Contains(i.l) && (i.ll == null || l.Contains(i.ll)) && (i.b == null || b.Contains(i.b))), $"draw: all {l.Count} layers and {b.Count} symbols come along");
            Ok(q.layers.All(x => x.n.IndexOfAny("<>/\\\":;?*|,=`".ToCharArray()) < 0 && x.c > 0 && x.c < 256) && q.blocks.All(x => x.e.All(z => z.t == "t" ? z.p.Length == 3 && z.s != null : z.p.Length >= 4 && z.p.Length % 2 == 0)), "draw: names, colours and symbol shapes are ones AutoCAD takes");
        }
        else if (q.m == "surface") Ok(q.pts.Length % 3 == 0 && q.pts.Length > 300 && q.lines.All(l => l.Length % 3 == 0 && l.Length >= 6), $"surface: {q.pts.Length / 3} shots, {q.lines.Length} breaklines");
        else Ok(q.m != null, q.m + " " + (q.name ?? ""));
    }
Console.WriteLine(bad == 0 ? "all passed" : bad + " failed"); return bad == 0 ? 0 : 1;
