# CSTP Scan inside Civil 3D

A docked panel in Civil 3D (or AutoCAD) that opens the point cloud, makes the topo, and draws it as real CAD objects in the open drawing. No DXF or CSV in between.

## Install

1. Download [CSTP-Scan-CAD-1.0.0.zip](CSTP-Scan-CAD-1.0.0.zip) and unzip it to any folder.
2. Close Civil 3D.
3. Double-click `Install.cmd`.
4. Start Civil 3D, open your drawing (start from the city template so its description keys and linetypes are there), and type `CSTPSCAN`.

It installs for you only, in `%APPDATA%\Autodesk\ApplicationPlugins`. `Uninstall.cmd` takes it out again. It covers Civil 3D and AutoCAD 2021 to 2027 on Windows (not AutoCAD LT), and needs the Microsoft Edge WebView2 Runtime, which most Windows 10 and 11 computers already have.

## Commands

| Command | What it does |
|---|---|
| `CSTPSCAN` | Opens the panel |
| `CSTPREVIEW` | Reviews the codes one item at a time; the drawing follows |
| `CSTPPHOTO` | Click a spot in the drawing to see the nearest scanner photo |

The same three are on the CSTP Scan ribbon tab.

## What it draws

| In the panel | In the drawing |
|---|---|
| Lines | 3D polylines on the St Paul layer, or Civil 3D feature lines if you tick that |
| Trees, poles, signs, shots | Civil 3D COGO points with the code as raw description, so your description keys style and label them. In plain AutoCAD: city symbols and labels |
| Contours | Polylines at their elevation on `C-SURF-EG-MAJR` and `C-SURF-EG-MINR` |
| Make surface | A Civil 3D TIN surface from the ground shots, with curbs, walls and edges as breaklines. A surface with the same name is replaced |

- **Draw in CAD** can be pressed again at any time. Only what changed is drawn again.
- What you erase in the drawing stays out until you press **Bring back what I erased**.
- An item you move or edit in the drawing stays as you left it, until you change the same item in the panel.
- **Keep the drawing up to date** redraws after each change. It turns itself off when you go to another drawing.
- **Click in the drawing**: the line, point, curb and measure tools take their clicks from the drawing. Enter ends the line.
- Select something in the drawing and the panel shows it, and the other way round.

The scan itself is opened in the panel, from LAS, LAZ, E57 and the other formats. AutoCAD does not let an add-in read the points of an attached RCP or RCS file.

## Build and test

    python3 cad/pack.py                              # builds all three versions, zips to cad/  
    node test/cad.js cloud.laz outdir                # the panel, with a stand-in for AutoCAD
    dotnet run --project cad/test -- outdir/msgs.json   # the plugin's own code on those messages
    python cad/test/surface.py outdir/surf.json      # how close the surface is to the ground

Needs the .NET 10 SDK. Autodesk's libraries come from NuGet to compile against and are not shipped. These tests do not run AutoCAD itself.
