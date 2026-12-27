# CSTP Scan inside Civil 3D

A docked panel in Civil 3D (or AutoCAD) that opens the point cloud, makes the topo, and draws it as real CAD objects in the open drawing. No DXF or CSV in between. An [engine](#the-engine) of its own does the work, with the computer's memory and all its cores; the panel is the screen for it.

## Install

1. Download [CSTP-Scan-CAD-1.4.0.zip](CSTP-Scan-CAD-1.4.0.zip) and unzip it to any folder.
2. Close Civil 3D.
3. Double-click `Install.cmd`.
4. Start Civil 3D, open your drawing (start from the city template so its description keys and linetypes are there), and type `CSTPSCAN`.

`Install.cmd` also downloads Node.js (about 90 MB, from nodejs.org, checked against its checksum), which runs the engine. Where nodejs.org is blocked, use the full zip that has it inside (`python3 cad/pack.py --full`).

It installs for you only, in `%APPDATA%\Autodesk\ApplicationPlugins`. `Uninstall.cmd` takes it out again. It covers Civil 3D and AutoCAD 2021 to 2027 on Windows (not AutoCAD LT), and needs the Microsoft Edge WebView2 Runtime, which most Windows 10 and 11 computers already have.

## Ribbon and commands

The **CSTP Scan** ribbon tab has a button for each command. The icons follow the light or dark theme.

![The ribbon, drawn from its button list](ribbon.png)

| Group | Button | Command | What it does |
|---|---|---|---|
| Scan | Open panel | `CSTPSCAN` | Opens the CSTP Scan panel. Dock it left or right of the drawing. |
| Scan | Open scan | `CSTPOPEN` | Opens a point cloud: LAS, LAZ, E57, PLY, PTX, PTS, XYZ and others. Scanner photos can be picked with it. |
| Scan | Make topo | `CSTPTOPO` | Finds the ground, curbs, buildings, trees, poles, walks and contours in the scan and codes them. |
| Scan | Ultra fine | `CSTPFINE` | Uses every point in the file and keeps smaller items. The arrow opens a menu of categories: buildings, curbs, walls, trees, poles, signs and so on. Only the codes of the one you pick are replaced. Typed, it asks for the category. |
| Draw in CAD | Draw in CAD | `CSTPDRAW` | Draws everything found into this drawing on the St Paul layers. Press it again at any time: only what changed is drawn again. |
| Draw in CAD | Keep up to date | `CSTPLIVE` | While this is on, each change in the panel goes into the drawing by itself. It turns off when you go to another drawing. |
| Draw in CAD | Make surface | `CSTPSURFACE` | Makes a Civil 3D surface from the ground shots, with curbs, walls and edges as breaklines. A surface with the same name is replaced. |
| Draw in CAD | Bring back erased | `CSTPRESTORE` | Draws again what you erased from the drawing. Until then it stays out. |
| Tools | Trace curb | `CSTPCURB` | Click on a curb in the drawing. The line follows it both ways through the scan. Press Enter to keep it. |
| Tools | Draw line | `CSTPLINE` | Draws a coded line with your clicks in the drawing. Elevations come from the scan. Enter ends the line. |
| Tools | Place point | `CSTPPOINT` | Places coded points where you click in the drawing. Elevations come from the scan. |
| Tools | Measure | `CSTPMEASURE` | Distance, bearing, rise and grade between two clicks, with elevations from the scan. |
| Check | Review codes | `CSTPREVIEW` | Goes through the items one at a time with a close-up of the scan, so you can keep or change each code. |
| Check | Photo here | `CSTPPHOTO` | Click a spot in the drawing to see the scanner photo taken nearest to it. |
| Export | CSV points | `CSTPCSV` | Saves the points as a PNEZD comma file. |
| Export | LandXML | `CSTPXML` | Saves the points and lines as LandXML. |

While you draw a line, the command line also takes `Code`, `cuRve`, `cLose` and `Undo`. Placing points takes `Code`.

## The engine

Scans are read and searched by a separate 64-bit program next to Civil 3D, not by the page in the panel. It starts with the panel and ends with Civil 3D.

| | In the panel page (before 1.4) | Engine |
|---|---|---|
| Points at a time | 12 million | Set from the computer's memory: up to about 28 million with 8 GB, 57 with 16 GB and 60 with more, less when little is free. Up to 200 if you type it under **Most points to load** |
| Ultra fine | One block after another | Several blocks at the same time, one for each core that memory allows |
| Civil 3D while it works | | Goes first: the engine runs at a lower priority and uses at most about half the memory |
| After a refresh | Scans over 1.5 GB had to be opened again | Any size: it remembers where the file is |

- The results are the same to the last digit when the same points are used.
- Quick and Best quality use one core. They gain from holding more points, not from more cores. The graphics card is not used.
- The panel shows what the engine has, under **Cloud**. If the engine cannot start, the panel says so and does the work itself, as before.
- A LAZ file over 2 GB has to be split or saved as LAS.
- Pick scans with **Open scan**. The engine reads them from the disk by their path, so a file dropped on the panel opens the file window.

## Progress window

A small window opens over the drawing when something takes longer than about a second: opening a scan, Make topo, drawing in CAD or making a surface.

![The progress window, with made-up numbers](progress.png)

- The bar shows how far the current step is. It moves back and forth when a step cannot tell.
- Below it: points read, ground points, and the curbs, buildings, poles and trees found so far, or how many objects are drawn and on which layer. Then the steps already done and how long each took.
- **Stop** ends the work. A stopped topo keeps what the panel already had. A stopped drawing or surface leaves the drawing as it was.
- Move it where you like. The X hides it for this job only. It closes by itself a few seconds after the end.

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

    node cad/icons/make.js cad/ribbon.png            # draws the icons again, only after a change
    python3 cad/pack.py                              # builds all three versions, zips to cad/  
    node test/cad.js cloud.laz outdir                # the panel, with a stand-in for AutoCAD
    dotnet build cad/window -c Release               # the progress window alone, on made-up work: run window.exe
    dotnet build cad/test -o outdir/t                 # then the same panel with the engine doing the work:
    node test/cad.js cloud.laz outdir outdir/t/test.dll
    node test/native.js street.ply outdir/t/test.dll outdir   # engine against page, Stop, crash, restore, no engine
    dotnet run --project cad/test -- outdir/msgs.json   # the plugin's own code on those messages
    python cad/test/surface.py outdir/surf.json      # how close the surface is to the ground

Needs the .NET 10 SDK. Autodesk's libraries come from NuGet to compile against and are not shipped. These tests do not run AutoCAD itself.
