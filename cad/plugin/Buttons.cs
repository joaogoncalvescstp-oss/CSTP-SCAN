// The ribbon: one line for each button, in order. No Autodesk types here, so the tests can read it.
using System.Linq;

namespace CstpScan
{
    public class Button { public string Group, Command, Text, Icon, Tip; public bool Big, Toggle; }

    public static class Ribbon
    {
        static Button B(string group, string command, string text, string icon, bool big, string tip, bool toggle = false) { return new Button { Group = group, Command = command, Text = text, Icon = icon, Big = big, Tip = tip, Toggle = toggle }; }

        public static readonly Button[] Buttons =
        {
            B("Scan", "CSTPSCAN", "Open panel", "panel", true, "Opens the CSTP Scan panel. Dock it left or right of the drawing."),
            B("Scan", "CSTPOPEN", "Open scan", "open", true, "Opens a point cloud: LAS, LAZ, E57, PLY, PTX, PTS, XYZ and others. Scanner photos can be picked with it."),
            B("Scan", "CSTPTOPO", "Make topo", "topo", true, "Finds the ground, curbs, buildings, trees, poles, walks and contours in the scan and codes them."),
            B("Scan", "CSTPFINE", "Ultra fine", "fine", true, "Uses every point in the file and keeps smaller items. Press the arrow to pick one category: only its codes are replaced. It takes the longest."),
            B("Draw in CAD", "CSTPDRAW", "Draw in CAD", "draw", true, "Draws everything found into this drawing on the St Paul layers. Press it again at any time: only what changed is drawn again."),
            B("Draw in CAD", "CSTPLIVE", "Keep up to date", "live", false, "While this is on, each change in the panel goes into the drawing by itself. It turns off when you go to another drawing.", true),
            B("Draw in CAD", "CSTPSURFACE", "Make surface", "surface", false, "Makes a Civil 3D surface from the ground shots, with curbs, walls and edges as breaklines. A surface with the same name is replaced."),
            B("Draw in CAD", "CSTPRESTORE", "Bring back erased", "restore", false, "Draws again what you erased from the drawing. Until then it stays out."),
            B("Tools", "CSTPCURB", "Trace curb", "curb", true, "Click on a curb in the drawing. The line follows it both ways through the scan. Press Enter to keep it."),
            B("Tools", "CSTPLINE", "Draw line", "line", false, "Draws a coded line with your clicks in the drawing. Elevations come from the scan. Enter ends the line."),
            B("Tools", "CSTPPOINT", "Place point", "point", false, "Places coded points where you click in the drawing. Elevations come from the scan."),
            B("Tools", "CSTPMEASURE", "Measure", "measure", false, "Distance, bearing, rise and grade between two clicks, with elevations from the scan."),
            B("Check", "CSTPREVIEW", "Review codes", "review", true, "Goes through the items one at a time with a close-up of the scan, so you can keep or change each code."),
            B("Check", "CSTPPHOTO", "Photo here", "photo", true, "Click a spot in the drawing to see the scanner photo taken nearest to it."),
            B("Export", "CSTPCSV", "CSV points", "csv", false, "Saves the points as a PNEZD comma file."),
            B("Export", "CSTPXML", "LandXML", "xml", false, "Saves the points and lines as LandXML."),
        };
        /// <summary>What Ultra fine can look for: the word typed at the command line (its capitals are the shortcut), the page's own name for it, and the text on the menu.</summary>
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
}
