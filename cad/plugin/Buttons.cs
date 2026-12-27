// The ribbon: one line for each button, in order. No Autodesk types here, so the tests can read it.
using System.Linq;

namespace CstpScan
{
    public class Button { public string Group, Command, Text, Icon, Tip; public bool Big, Menu; }

    public static class Ribbon
    {
        static Button B(string group, string command, string text, string icon, bool big, string tip, bool menu = false) { return new Button { Group = group, Command = command, Text = text, Icon = icon, Big = big, Tip = tip, Menu = menu }; }

        public static readonly Button[] Buttons =
        {
            B("Scan", "CSTPOPEN", "Open scan", "open", true, "Opens a point cloud and shows it in this drawing: LAS, LAZ, E57, PLY, PTX, PTS, XYZ and others."),
            B("Scan", "CSTPAREA", "Use an area", "area", false, "Picks a part of the scan in the drawing and works on that alone, with more detail. Whole goes back to all of it."),
            B("Scan", "CSTPCLOUD", "Show or hide scan", "cloud", false, "Shows or hides the points in the drawing window. They are never saved in the drawing."),
            B("Scan", "CSTPSETTINGS", "Settings", "settings", false, "Quality, contour interval, ground shots, feature lines, COGO points, coordinates and more."),
            B("Make topo", "CSTPTOPO", "Make topo", "topo", true, "Finds the ground, curbs, buildings, trees, poles, walks and contours in the scan and draws them here as feature lines and COGO points on the St Paul layers."),
            B("Make topo", "CSTPFIND", "Find one kind", "find", true, "Press the arrow to pick what to look for. Only that is searched and drawn again; the rest stays.", true),
            B("Make topo", "CSTPFINE", "Ultra fine", "fine", true, "Uses every point in the file and keeps smaller items. Press the arrow to pick one kind. It takes the longest.", true),
            B("Drawing", "CSTPSURFACE", "Make surface", "surface", true, "Makes a Civil 3D surface from the ground, with curbs, walls and edges as breaklines. A surface with the same name is replaced."),
            B("Drawing", "CSTPDRAW", "Draw again", "draw", false, "Draws what was found into the drawing you are in. Only what changed is drawn again."),
            B("Drawing", "CSTPRESTORE", "Bring back erased", "restore", false, "Draws again what you erased from the drawing. Until then it stays out."),
            B("Tools", "CSTPCURB", "Trace curb", "curb", true, "Click on a curb in the drawing. The line follows it both ways through the scan. Press Enter to keep it as feature lines."),
            B("Tools", "CSTPLINE", "Draw line", "line", false, "Draws a coded feature line with your clicks. Elevations come from the scan, or from the object you snap to. Enter ends the line."),
            B("Tools", "CSTPPOINT", "Place point", "point", false, "Places coded points where you click. Elevations come from the scan, or from the object you snap to."),
            B("Tools", "CSTPMEASURE", "Measure", "measure", false, "Distance, bearing, rise and grade between clicks, with elevations from the scan."),
            B("Check", "CSTPREVIEW", "Review codes", "review", true, "Goes through the items one at a time in the drawing, the least certain first. Keep, change or delete each at the command line."),
            B("Export", "CSTPCSV", "CSV points", "csv", false, "Saves the points as a PNEZD comma file. What you erased in the drawing is left out."),
            B("Export", "CSTPXML", "LandXML", "xml", false, "Saves the points and lines as LandXML. What you erased in the drawing is left out."),
            B("Export", "CSTPPHOTO", "Scanner photo", "photo", false, "For scans with photos in them: click a spot to see the photo taken nearest to it. This one opens in a panel."),
        };
        /// <summary>What one search can look for: the word typed at the command line (its capitals are the shortcut), the page's own name for it, and the text on the menu.</summary>
        public static readonly string[][] Kinds =
        {
            new[] { "Everything", "", "Everything" },
            new[] { "Buildings", "buildings:buildings", "Buildings and their walls" },
            new[] { "STructures", "buildings:structures", "Steps, decks, bridges, track, water" },
            new[] { "Curbs", "curbs:curbs", "Curbs, gutters and ramps" },
            new[] { "Walls", "curbs:walls", "Retaining walls" },
            new[] { "Trees", "trees:trees", "Trees" },
            new[] { "Poles", "trees:poles", "Power and light poles" },
            new[] { "Signs", "trees:posts", "Signs, signals, hydrants, posts" },
            new[] { "Overhead", "trees:wires", "Overhead lines" },
            new[] { "PAvement", "surface:surface", "Pavement, drives and walks" },
            new[] { "Marks", "surface:marks", "Paint marks" },
            new[] { "Fences", "fences:fences", "Fences and rails" },
            new[] { "Hedges", "fences:plants", "Hedges, brush and tree lines" },
            new[] { "BReaks", "slopes:breaks", "Slope and grade breaks" },
            new[] { "SHots", "slopes:shots", "Ground shots" },
            new[] { "COntours", "slopes:contours", "Contours" },
        };
        public static string[] Groups { get { return Buttons.Select(b => b.Group).Distinct().ToArray(); } }
    }

    /// <summary>What the line and measure tools work out. tags: BC where a curve starts, EC where it ends.</summary>
    public static class Shots
    {
        public static bool Open(System.Collections.Generic.IList<string> t) { return string.Join(" ", t).Trim().EndsWith("BC"); }
        /// <summary>Starts a curve at the last shot, or ends the one that is open there.</summary>
        public static void Curve(System.Collections.Generic.IList<string> t)
        {
            var n = t.Count - 1; if (n < 0) return; var last = t[n];
            t[n] = last.EndsWith("BC") ? last.Substring(0, last.Length - 2).Trim() : (last + (Open(t) ? " EC" : " BC")).Trim();
        }
        /// <summary>A curve still open when the line ends, ends with it.</summary>
        public static void End(System.Collections.Generic.IList<string> t) { if (Open(t)) Curve(t); }
        public static double Far(double[] a, double[] b) { return System.Math.Sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1])); }
        public static string Inverse(double[] a, double[] b, double sum)
        {
            var c = System.Globalization.CultureInfo.InvariantCulture; double d = Far(a, b), az = System.Math.Atan2(b[0] - a[0], b[1] - a[1]) * 180 / System.Math.PI, rise = b[2] - a[2]; if (az < 0) az += 360;
            var q = az <= 90 ? az : az <= 180 ? 180 - az : az <= 270 ? az - 180 : 360 - az; var s = (int)System.Math.Round(q * 3600);
            return string.Format(c, "{0:F2} ft, {1} {2}d{3:00}'{4:00}\" {5}, rise {6:+0.00;-0.00;0.00} ft, grade {7}, elevation {8:F2}, total {9:F2} ft", d, az <= 90 || az > 270 ? "N" : "S", s / 3600, s / 60 % 60, s % 60, az <= 180 ? "E" : "W", rise, d < .01 ? "-" : (rise / d * 100).ToString("F2", c) + "%", b[2], sum);
        }
    }
}
