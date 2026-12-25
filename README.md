# CSTP Scan

Point cloud in, topo out, on City of Saint Paul 2026 layers. Open `index.html` in Chrome or Edge. Nothing to install, and the scan never leaves the computer.

## Use it

1. **Open point cloud**: LAZ, LAS, COPC, E57, PLY, PCD, PTX, PTS, XYZ, CSV or TXT, plain or inside a zip or gz. Pick several tiles at once if you have them.
2. Check the coordinates under **Cloud**. Files with a coordinate system in the header go to Ramsey County, US survey feet. Use **Position and size** to override or shift.
3. **Make topo**.
4. Check it. **Go to the least certain** walks through the weakest items; the small view shows the scan points behind each one. Recode, drag, delete, draw lines and add points as needed.
5. **Export CSV**, **Export DXF**, or pick LandXML, GeoJSON, KML or the report CSV under **Other formats**.

A file over the point limit is thinned evenly. Use **Set area** to load every point in the part you need.

## File formats

| Open | Notes |
|---|---|
| LAS, LAZ, COPC | LAS 1.0 to 1.4, point formats 0 to 10. The header coordinate system is used |
| E57, PTX | Several set-ups are put together from their stored positions. Metres become US survey feet, except E57 or PTX numbers already in Ramsey County feet |
| PLY, PCD | Text and binary, and compressed PCD |
| PTS, XYZ, CSV, TXT | Intensity and colour are found from the columns or a header row |
| ZIP, GZ | Any of the above inside |

ReCap (RCP, RCS), FARO, Leica, Trimble, Z+F and RIEGL project files are closed formats. The app names the export to use instead.

PLY, PCD and text files do not say their units. Local numbers are used as feet; choose **Local metres** under **Position and size** if they are metres.

| Export | Holds |
|---|---|
| CSV | PNEZD with FBK Checker codes |
| DXF | Line work, symbols, labels and contours on city layers |
| LandXML | COGO points and 3D lines. Curves are short straight pieces |
| GeoJSON, KML | Latitude and longitude (NAD83) for GIS and Google Earth. Needs Ramsey County coordinates |
| Report CSV | Confidence, height, trunk size and so on for each item |

## What it makes

| Item | Codes | Layer |
|---|---|---|
| Curbs | RBCB, RCFL, RTOC, RBTC, RAMP | V-ROAD-CURB-BOC, V-ROAD-CURB-FL, V-ROAD-TOC, V-ROAD-TOC-ASPH, V-SWLK-RAMP |
| Road edges | RBIT, RCED, RBRK, RGED, RTW | V-ROAD-ASPH-EDGE, V-ROAD-EGSH, V-ROAD-PAVR-EDGE, V-ROAD |
| Center lines | RBCL, RCCL, RPCL, RGCL, RWCL | V-ROAD-CNTR, V-ROAD-EGSW |
| Driveways | RDRA, RDRC, RDRB, RDRG | V-DRIV-ASPH, V-DRIV-CONC, V-DRIV |
| Walks | RWLK, RWBK, RMONO | V-SWLK, V-SWLK-PAVR, V-ROAD-EGSW |
| Fences and rails | TFNC, RGR, BHR | V-SITE-FENC-LINE, V-ROAD-GRAL, V-BLDG-HRAL |
| Plants | THDG, TBSH, TRL, TGDN, TPLTR | V-VEGE-HDGE, V-VEGE-BUSH, V-VEGE-TREE, V-VEGE-GRDN, V-VEGE-PLTR |
| Structures | RSTP, BDEC, BCAN, BGCR, RR, TWE | V-SWLK-STEP, V-BLDG-DECK, V-BLDG-OVHD, V-BLDG-OTLN, V-RAIL-TRAK, V-WATR-EDGE |
| Bridges | OBDK, OABT, OPRP, OPIR, OCOL | V-BRDG-DECK, V-BRDG-ABUT, V-BRDG-PRPT, V-BRDG-PIER, V-BRDG-COLM |
| Locate paint | UEL, UGAS, UTEL, WML, SANL, WIRL | V-UTIL-... |
| Walls | TTW, TBW | V-WALL-TOP, V-WALL-BOTM |
| Slope breaks | TOP, TMS, TOE, TGB | V-BRKL-TOP, V-BRKL-MID, V-BRKL-TOE, V-BRKL |
| Buildings | BLD | V-BLDG-OTLN |
| Trees | TDTR, TCTR | V-NODE-TREE-SYMB |
| Power and light poles | UPP, ULP | V-NODE-POLE-SYMB |
| Overhead lines | UOHE, UOHT | V-UTIL-ELEC-OVHD, V-UTIL-TELE-OVHD |
| Ground shots | TGS | V-NODE-TOPO-MRKR |
| Contours | (DXF only) | C-SURF-EG-MAJR, C-SURF-EG-MINR |

Any of the 210 city codes can be used for lines and points you add by hand.

The CSV is point, northing, easting, elevation, description, with FBK Checker control codes: `RCFL1 B`, `RCFL1 BC`, `RCFL1 EC`, `RCFL1 E`, `BLD1 CLS`. In Civil 3D, import it as PNEZD (comma); the city description keys make the COGO points. DXF cannot hold COGO points, so the DXF carries the city symbols and labels instead.

## Limits

- 56 of the 82 line codes are found. The app lists the other 26 under **Line codes it cannot find**: most bridge parts, pavement joints, tile walks, notes, and codes that look the same as another one in a scan.
- It does **not** find signs, hydrants, manholes or valves. Add those.
- Walk, driveway and pavement edges need intensity or colour. Brick, gravel, garden beds and locate paint need colour.
- Buried lines are found only where locate paint shows in a dense colour scan. Their elevation is the ground.
- Fences, rails, steps, ramps, track and planters need a dense scan, about 6 points per square foot or more. In a sparse aerial scan, walks, driveways, brush and fences are mostly left out by the confidence setting; they show dashed.
- An aerial scan shows the roof edge, not the wall. BLD and UOHE elevations are at the ground.
- Trunk size needs a dense ground-level scan. Species is never known. Deciduous or coniferous is a guess from crown shape.
- Aerial lidar at a few points per square foot gives approximate curbs, and misses some poles and wires.
- It is a draft to check against field shots, not a survey.

## Rebuild and test

    python3 tools/build.py                       # src + vendor + data -> index.html
    node test/synthetic.js                       # known scene; DENS=6 or 40 for other densities
    node test/lines.js 1                         # line codes: scenes 1, 1i (no colour), 2, 3, 4
    python3 test/make_formats.py dir             # needs numpy, laspy, pye57, plyfile
    node test/formats.js dir                     # every open format gives the same points back
    node test/facade.js                          # street-level building walls
    node test/ui.js cloud.laz outdir             # drives the page (Playwright)
    node test/roundtrip.js fbk-checker/index.html work.json topo.csv
    python3 test/check_dxf.py topo.dxf           # needs ezdxf

`tools/build_standard.py` makes `data/standard.json` from the city workbook and block drawing, which are kept out of this repo. LAZ reading uses laz-perf (Apache-2.0).
