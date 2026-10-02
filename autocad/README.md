# CSTP-SCAN Curb Tracing for AutoCAD / Civil 3D

Pick a point on a curb in your drawing and the plugin follows the curb
through the point cloud, drawing **top-of-curb** and **flowline** 3D
polylines (or Civil 3D feature lines) on their own layers.

Works in AutoCAD and Civil 3D **2021 – 2026** (and AutoCAD verticals).

## Install

1. **Python engine** (skip if your bundle contains `Contents\engine\cstp-engine.exe`):
   install Python 3.9+ from python.org (tick *Add python.exe to PATH*), then in a
   command prompt:
   ```
   py -m pip install numpy scipy "laspy[lazrs]"
   ```
2. **Plugin:** copy the `CstpCurb.bundle` folder to
   `%APPDATA%\Autodesk\ApplicationPlugins\`
   (or `%PROGRAMDATA%\Autodesk\ApplicationPlugins\` for all users).
3. Restart AutoCAD / Civil 3D. If AutoCAD asks whether to load `CstpCurb.dll`,
   choose *Always load*. The command line shows
   `CSTP-SCAN curb tracing loaded`.

## Commands

| Command | What it does |
|---|---|
| `CURBSOURCE` | Choose the point cloud file to trace (LAS/LAZ/PLY/XYZ). Stored in the drawing. For classified LAS enter `2` (ground) or `2,11` to ignore cars, trees and buildings. |
| `CURBTRACE` | Pick **one point** on a curb → traced both ways until the curb ends. Pick **several points** along one curb → traced through them in order (use for long or complicated curbs). Enter traces; then pick the next curb or Enter to finish. |
| `CURBAUTO` | Window an area → every curb inside is found and traced. |
| `CURBSET` | Settings: curb height range, search width, step, gap bridging, which lines to draw (top / flowline / face), output (3D polyline or Civil 3D feature line), coordinate offset, engine path. |
| `CURBSTATUS` | Shows the point cloud file, engine state and engine log (for troubleshooting). |

Lines go on layers `CURB_TOP` (red), `CURB_FLOWLINE` (blue) and `CURB_FACE`
(green, off by default). `U` undoes a trace.

### Tips

- **Seeing the cloud:** attach the ReCap version of the same scan (`POINTCLOUDATTACH`,
  `.rcp/.rcs`) to see where the curbs are, and pick on it. The plugin traces
  from the LAS/LAZ chosen in `CURBSOURCE` (AutoCAD gives plugins no access to
  ReCap point data), so both must be in the same coordinates.
- **Coordinates:** drawing coordinates must match the point cloud file's. If the
  scan was moved when attached, set the difference in `CURBSET` → `OFfset`
  (drawing = file + offset).
- **Where to pick:** anywhere within ~1 m of the curb in plan view; the height of
  the picked point does not matter.
- **Rolled/mountable curbs:** lower the minimum height (`CURBSET` → `MINheight`,
  e.g. 0.03). Tall curbs or retaining edges: raise `MAXheight`.
- **Driveways** (curb drops to nothing for several metres) end a trace – pick
  again past the driveway, or pick points on both sides in one `CURBTRACE`.
- **Civil 3D:** `CURBSET` → `Output` → `Featureline` creates site-less feature
  lines, ready for surfaces/grading. 3D polylines can also be used directly as
  surface breaklines.
- The first trace after opening a drawing loads the point cloud (a few seconds
  to a few minutes for very large files); after that each trace takes about a
  second. For very large files, a ground-only LAS (`CURBSOURCE` classes `2`) or a
  cropped file of the work area loads faster.

## Build from source

Needs the .NET 8 SDK (builds both the AutoCAD 2021-24 and 2025+ DLLs).

```
.\build.ps1                 # Windows → dist\CstpCurb.bundle + .zip (engine needs Python)
.\build.ps1 -Engine         # also bundles cstp-engine.exe (no Python needed by users)
.\build.ps1 -Install        # also installs into %APPDATA%\Autodesk\ApplicationPlugins
./build.sh                  # Linux/macOS → dist/CstpCurb.bundle.zip
```

`CstpCurb.Tests/run_tests.sh` tests the plugin's engine bridge, settings and
JSON code against the real Python engine (no AutoCAD needed).

### How it fits together

```
AutoCAD / Civil 3D ──► CstpCurb.dll (commands, picking, drawing)
                          │  JSON lines over stdin/stdout
                          ▼
                       cstp-scan engine (Python: loads the cloud once, traces)
```
