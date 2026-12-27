# CSTP Scan inside Civil 3D

Opens a point cloud in Civil 3D (or AutoCAD), shows it in the drawing window, finds the topo in it and draws that as feature lines, COGO points and contours. Everything runs from the ribbon and the command line, in the drawing itself. No DXF or CSV in between. An [engine](#the-engine) in the background does the searching, with the computer's memory and all its cores.

## Install

1. Download [CSTP-Scan-CAD-1.5.0.zip](CSTP-Scan-CAD-1.5.0.zip) and unzip it to any folder.
2. Close Civil 3D.
3. Double-click `Install.cmd`.
4. Start Civil 3D, open your drawing (start from the city template so its description keys and linetypes are there), and type `CSTPOPEN` or press **Open scan** on the **CSTP Scan** ribbon tab.

`Install.cmd` also downloads Node.js (about 90 MB, from nodejs.org, checked against its checksum), which runs the engine. Where nodejs.org is blocked, use the full zip that has it inside (`python3 cad/pack.py --full`).

It installs for you only, in `%APPDATA%\Autodesk\ApplicationPlugins`. `Uninstall.cmd` takes it out again. It covers Civil 3D and AutoCAD 2021 to 2027 on Windows (not AutoCAD LT), 64-bit. Only the scanner photo viewer needs the Microsoft Edge WebView2 Runtime, which most Windows 10 and 11 computers already have.

## Ribbon and commands

The **CSTP Scan** ribbon tab has a button for each command. The icons follow the light or dark theme.

![The ribbon, drawn from its button list](ribbon.png)

| Group | Button | Command | What it does |
|---|---|---|---|
| Scan | Open scan | `CSTPOPEN` | Opens a point cloud and shows it in this drawing: LAS, LAZ, E57, PLY, PTX, PTS, XYZ and others. |
| Scan | Use an area | `CSTPAREA` | Picks a part of the scan in the drawing and works on that alone, with more detail. Whole goes back to all of it. |
| Scan | Show or hide scan | `CSTPCLOUD` | Shows or hides the points in the drawing window. They are never saved in the drawing. |
| Scan | Settings | `CSTPSETTINGS` | Quality, contour interval, ground shots, feature lines, COGO points, coordinates and more. |
| Make topo | Make topo | `CSTPTOPO` | Finds the ground, curbs, buildings, trees, poles, walks and contours in the scan and draws them here as feature lines and COGO points on the St Paul layers. |
| Make topo | Find one kind | `CSTPFIND` | Press the arrow to pick what to look for. Only that is searched and drawn again; the rest stays. |
| Make topo | Ultra fine | `CSTPFINE` | Uses every point in the file and keeps smaller items. Press the arrow to pick one kind. It takes the longest. |
| Drawing | Make surface | `CSTPSURFACE` | Makes a Civil 3D surface from the ground, with curbs, walls and edges as breaklines. A surface with the same name is replaced. |
| Drawing | Draw again | `CSTPDRAW` | Draws what was found into the drawing you are in. Only what changed is drawn again. |
| Drawing | Bring back erased | `CSTPRESTORE` | Draws again what you erased from the drawing. Until then it stays out. |
| Tools | Trace curb | `CSTPCURB` | Click on a curb in the drawing. The line follows it both ways through the scan. Press Enter to keep it as feature lines. |
| Tools | Draw line | `CSTPLINE` | Draws a coded feature line with your clicks. Elevations come from the scan, or from the object you snap to. Enter ends the line. |
| Tools | Place point | `CSTPPOINT` | Places coded points where you click. Elevations come from the scan, or from the object you snap to. |
| Tools | Measure | `CSTPMEASURE` | Distance, bearing, rise and grade between clicks, with elevations from the scan. |
| Check | Review codes | `CSTPREVIEW` | Goes through the items one at a time in the drawing, the least certain first. Keep, change or delete each at the command line. |
| Export | CSV points | `CSTPCSV` | Saves the points as a PNEZD comma file. What you erased in the drawing is left out. |
| Export | LandXML | `CSTPXML` | Saves the points and lines as LandXML. What you erased in the drawing is left out. |
| Export | Scanner photo | `CSTPPHOTO` | For scans with photos in them: click a spot to see the photo taken nearest to it. This one opens in a panel. |

While you draw a line, the command line also takes `Code`, `cuRve`, `cLose` and `Undo`. Placing points takes `Code`. `CSTPSCAN` is the same as `CSTPOPEN`.

## From scan to topo

1. **Open scan** and pick the file. The points appear in the drawing window and the view goes to them. They are a picture only: they are not in the drawing, so they are not saved or plotted. You can keep working while it opens.
2. **Make topo**. When the search is done, the feature lines, COGO points and contours are drawn on the St Paul layers.
3. **Review codes** goes to each item in the drawing, the least certain first. Answer Keep, Change, Delete, Next, Back or eXit.
4. **Trace curb**, **Draw line** and **Place point** add what is missing. Elevations come from the scan.
5. **Make surface**, **CSV points**, **LandXML**.

**Settings** holds the quality, contour interval, ground shots, feature lines or 3D polylines, COGO points or symbols, coordinates and how many points are used and shown.

## The engine

Scans are read and searched by a separate 64-bit program next to Civil 3D, without a window of its own. It starts with the first scan and ends with Civil 3D.

| | The web page | Engine |
|---|---|---|
| Points at a time | 12 million | Set from the computer's memory: up to about 28 million with 8 GB, 57 with 16 GB and 60 with more, less when little is free. Up to 200 if you type it under **Settings**, Most points to use |
| Ultra fine | One block after another | Several blocks at the same time, one for each core that memory allows |
| Civil 3D while it works | | Goes first: the engine runs at a lower priority and uses at most about half the memory |

- The results are the same to the last digit when the same points are used.
- Quick and Best quality use one core. They gain from holding more points, not from more cores. The graphics card is not used.
- A LAZ file over 2 GB has to be split or saved as LAS.

## Progress window

A small window opens over the drawing when something takes longer than about a second: opening a scan, Make topo, drawing in CAD or making a surface.

![The progress window, with made-up numbers](progress.png)

- The bar shows how far the current step is. It moves back and forth when a step cannot tell.
- Below it: points read, ground points, and the curbs, buildings, poles and trees found so far, or how many objects are drawn and on which layer. Then the steps already done and how long each took.
- **Stop** ends the work. A stopped search leaves the drawing as it was; the scan is read again by itself when it is next needed. A stopped drawing or surface leaves the drawing as it was.
- Move it where you like. The X hides it for this job only. It closes by itself a few seconds after the end.

## What it draws

| Found in the scan | In the drawing |
|---|---|
| Curbs, walls, walks, buildings and other lines | Civil 3D feature lines on the St Paul layer, with the code as description and in no site, so crossing lines do not change each other. In plain AutoCAD, or when turned off in Settings: 3D polylines |
| Trees, poles, signs, shots | Civil 3D COGO points with the code as raw description, so your description keys style and label them. In plain AutoCAD: city symbols and labels |
| Contours | Polylines at their elevation on `C-SURF-EG-MAJR` and `C-SURF-EG-MINR` |
| Make surface | A Civil 3D TIN surface from the ground, with curbs, walls and edges as breaklines. A surface with the same name is replaced |

- Searching again only draws what changed. What you drew, traced or changed by hand stays, also when you open the scan again another day.
- What you erase in the drawing stays out, also of the CSV and LandXML, until you press **Bring back erased**.
- An item you move or edit in the drawing stays as you left it there. The CSV and LandXML have it as it was found.
- The CSV and LandXML hold the work since the scan was opened. When the drawing also has items from an earlier session, the command line says how many are not in the file: run **Make topo** again to have them, except the ones you drew by hand then.
- Where Civil 3D does not accept a line as a feature line it stays a 3D polyline, and the command line says how many and why.

AutoCAD does not let an add-in read the points of an attached RCP or RCS file, so open the LAS, LAZ, E57 or other file itself.

## The old panel

`CSTPPANEL` still opens the panel with the web page in it. No other command does, except **Scanner photo**, which shows the photos there.

## Build and test

    node cad/icons/make.js cad/ribbon.png            # draws the icons again, only after a change
    python3 cad/pack.py                              # builds all three versions, zips to cad/  
    node test/session.js cloud.laz outdir            # all that the commands ask of the engine
    dotnet run --project cad/test -- outdir/session.json   # the plugin's own code on the answers
    node test/cad.js cloud.laz outdir                # the old panel, with a stand-in for AutoCAD
    dotnet build cad/window -c Release               # the progress window alone, on made-up work: run window.exe
    dotnet build cad/test -o outdir/t                 # then the same panel with the engine doing the work:
    node test/cad.js cloud.laz outdir outdir/t/test.dll
    node test/native.js street.ply outdir/t/test.dll outdir   # engine against page, Stop, crash, restore, no engine
    dotnet run --project cad/test -- outdir/msgs.json   # the plugin's own code on those messages
    python cad/test/surface.py outdir/surf.json      # how close the surface is to the ground

Needs the .NET 10 SDK. Autodesk's libraries come from NuGet to compile against and are not shipped. These tests do not run AutoCAD itself.
