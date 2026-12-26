// The progress window on made-up work. Prints a mark at each stage and waits a moment, so a script can take its picture or press Stop.
using System;
using System.Drawing;
using System.Threading;
using CstpScan;

static class Program
{
    static int bad; static void Ok(bool v, string s) { Console.WriteLine((v ? "ok   " : "FAIL ") + s); if (!v) bad++; }
    static void Mark(string s) { Console.WriteLine("@" + s); Console.Out.Flush(); Thread.Sleep(1300); }
    static int Main()
    {
        Work.Near = new Rectangle(0, 0, 1000, 800); var stopped = false;
        Work.Begin("Quick job"); Work.Say("Drawing lines", 1, 2); Work.Over("2 drawn."); Mark("quick");
        var q = new Msg { m = "work", job = 1, on = true, stop = true, name = "Make topo, Best quality", text = "Looking for trees", part = -1, sec = 14.2, rows = new[] { "Scan|Shepard Rd north tile.laz", "Points used|11,870,221", "Size|1,240 x 860 ft", "Ground points|6,201,554", "Curbs|46", "Walls|3", "Buildings|21", "Poles and signs|38" }, done = new[] { "Finding the ground|2.1 s", "Building the surface|0.8 s", "Tracing curbs and walls|4.4 s", "Outlining buildings|1.3 s", "Looking for overhead wires|0.6 s", "Looking for poles|2.0 s" } };
        Work.Page(q, () => stopped = true); Mark("page");
        q.on = false; q.text = "673 items and 146 contours."; Work.Page(q, null); Mark("done");
        // the calling thread is busy the whole time, as AutoCAD's is while it draws; the script presses Stop
        Work.Begin("Drawing in CAD"); var threw = false; var n = 0;
        try { for (; n < 4000; n++) { if (n == 1300) Console.WriteLine("@draw"); Work.Say("Drawing lines", n, 4000, () => new[] { "Drawn|" + n.ToString("N0") + " of 4,000", "Taken out|12", "Already there|0", "Layer|V-ROAD-CURB-FLOW" }); Thread.Sleep(1); } }
        catch (OperationCanceledException) { threw = true; Work.Over("Stopped. The drawing was not changed.", false, true); }
        Ok(threw, "Stop ends the drawing while its thread is busy, at " + n); Ok(!stopped, "and not the page's work"); Mark("stopped");
        Work.Begin("Making the surface"); Work.Say("Adding breaklines", 3, 9); Work.Over("AutoCAD would not do that: eLockViolation, the layer is in use by another command", true); Mark("bad");
        Console.WriteLine(bad == 0 ? "all passed" : bad + " failed"); return bad;
    }
}
