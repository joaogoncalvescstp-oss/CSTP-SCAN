// CSTPSETTINGS: one ordinary dialog, kept for this user.
using System;
using System.ComponentModel;
using System.Drawing;
using System.IO;
using System.Runtime.Serialization;
using System.Windows.Forms;

namespace CstpScan
{
    public enum Quality { Quick, Best, UltraFine }
    public enum Place { WorkItOut, FromTheFileHeader, Utm15Metres, UsedAsIs, LocalMetres }

    [DataContract]
    public class Settings
    {
        [DataMember, Category("1. Search"), DisplayName("Quality"), Description("Quick: a fast first look. Best: every loaded point and a cross-check. UltraFine: every point in the file and smaller items; it takes the longest."), DefaultValue(Quality.Best)] public Quality Quality { get; set; }
        [DataMember, Category("1. Search"), DisplayName("Least confidence, %"), Description("Items the search is less sure of than this are left out."), DefaultValue(30.0)] public double Confidence { get; set; }
        [DataMember, Category("1. Search"), DisplayName("Contour interval, ft"), Description("0 for no contours."), DefaultValue(1.0)] public double Contour { get; set; }
        [DataMember, Category("1. Search"), DisplayName("Ground shots every, ft"), Description("0 for no ground shots."), DefaultValue(25.0)] public double Shots { get; set; }
        [DataMember, Category("2. Drawing"), DisplayName("Lines as feature lines"), Description("Civil 3D feature lines. When off, 3D polylines."), DefaultValue(true)] public bool FeatureLines { get; set; }
        [DataMember, Category("2. Drawing"), DisplayName("Points as COGO points"), Description("Civil 3D COGO points with the code as raw description. When off, city symbols and labels."), DefaultValue(true)] public bool Cogo { get; set; }
        [DataMember, Category("2. Drawing"), DisplayName("Points at line shots too"), Description("A point at each shot of each line."), DefaultValue(false)] public bool LineShots { get; set; }
        [DataMember, Category("2. Drawing"), DisplayName("Drawing scale, 1 in = ft"), Description("Size of symbols and labels where points are not COGO points."), DefaultValue(20.0)] public double Scale { get; set; }
        [DataMember, Category("3. Scan"), DisplayName("Coordinates"), Description("How the numbers in the file become Ramsey County feet. Used the next time a scan is opened."), DefaultValue(Place.WorkItOut)] public Place Coordinates { get; set; }
        [DataMember, Category("3. Scan"), DisplayName("Move east, ft"), DefaultValue(0.0)] public double East { get; set; }
        [DataMember, Category("3. Scan"), DisplayName("Move north, ft"), DefaultValue(0.0)] public double North { get; set; }
        [DataMember, Category("3. Scan"), DisplayName("Move up, ft"), DefaultValue(0.0)] public double Up { get; set; }
        [DataMember, Category("3. Scan"), DisplayName("Most points to use, millions"), Description("0: as many as this computer's memory allows."), DefaultValue(0.0)] public double Most { get; set; }
        [DataMember, Category("3. Scan"), DisplayName("Points shown, millions"), Description("How many points the picture of the scan has. The search always uses all of them. Fewer make zooming quicker."), DefaultValue(1.0)] public double Shown { get; set; }
        [DataMember, Category("4. Export"), DisplayName("First point number"), DefaultValue(1000)] public int First { get; set; }

        public Settings() { Set(new StreamingContext()); }
        // a file from an older version has not every value in it
        [OnDeserializing] void Set(StreamingContext c) { Quality = Quality.Best; Confidence = 30; Contour = 1; Shots = 25; FeatureLines = Cogo = true; Scale = 20; Shown = 1; First = 1000; }

        static string Path1 { get { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "CSTP Scan", "settings.json"); } }
        static Settings now;
        public static Settings Now { get { if (now == null) try { now = Json.Read<Settings>(File.ReadAllText(Path1)); } catch (Exception) { now = new Settings(); } return now; } }

        /// <summary>As the engine takes them.</summary>
        public Opts For(bool civil)
        {
            return new Opts { quality = new[] { "quick", "best", "fine" }[(int)Quality], minQ = Math.Max(0, Math.Min(95, Confidence)) / 100, contour = Contour, shots = Shots, feature = civil && FeatureLines, cogo = civil && Cogo, verts = LineShots, scale = Scale > 0 ? Scale : 20,
                xf = new[] { "auto", "file", "utm15", "asis", "m2us" }[(int)Coordinates], dE = East, dN = North, dZ = Up, max = Most, view = Shown > 0 ? Shown : 1, start = Math.Max(1, First) };
        }

        public static Form Dialog()
        {
            var s = Json.Read<Settings>(Json.Write(Now)); var f = new Form { Text = "CSTP Scan settings", ClientSize = new Size(440, 520), MinimumSize = new Size(360, 400), StartPosition = FormStartPosition.CenterParent, ShowInTaskbar = false, MaximizeBox = false, MinimizeBox = false, Font = new Font("Segoe UI", 9f), AutoScaleMode = AutoScaleMode.Font };
            var g = new PropertyGrid { Dock = DockStyle.Fill, SelectedObject = s, ToolbarVisible = false, PropertySort = PropertySort.Categorized }; var row = new FlowLayoutPanel { Dock = DockStyle.Bottom, FlowDirection = FlowDirection.RightToLeft, AutoSize = true, Padding = new Padding(6) };
            var no = new System.Windows.Forms.Button { Text = "Cancel", DialogResult = DialogResult.Cancel, AutoSize = true }; var ok = new System.Windows.Forms.Button { Text = "OK", DialogResult = DialogResult.OK, AutoSize = true };
            var back = new System.Windows.Forms.Button { Text = "Defaults", AutoSize = true }; back.Click += (a, b) => g.SelectedObject = s = new Settings();
            ok.Click += (a, b) => { now = s; Directory.CreateDirectory(Path.GetDirectoryName(Path1)); File.WriteAllText(Path1, Json.Write(s)); };
            row.Controls.Add(no); row.Controls.Add(ok); row.Controls.Add(back); f.Controls.Add(g); f.Controls.Add(row); f.AcceptButton = ok; f.CancelButton = no; return f;
        }
    }
}
