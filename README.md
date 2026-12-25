# CSTP Scan

Point cloud in, topo out, on City of Saint Paul 2026 layers. Open `index.html` in Chrome or Edge. Nothing to install, and the scan never leaves the computer.

## Use it

1. **Open point cloud**: LAZ, LAS, XYZ, CSV or PTS. Pick several tiles at once if you have them.
2. Check the coordinates under **Cloud**. Files with a coordinate system in the header go to Ramsey County, US survey feet. Use **Position and size** to override or shift.
3. **Make topo**.
4. Check it. **Go to the least certain** walks through the weakest items; the small view shows the scan points behind each one. Recode, drag, delete, draw lines and add points as needed.
5. **Export CSV**, **Export DXF** or **Export report**.

A file over the point limit is thinned evenly. Use **Set area** to load every point in the part you need.

## What it makes

| Item | Codes | Layer |
|---|---|---|
| Curbs | RBCB, RCFL | V-ROAD-CURB-BOC, V-ROAD-CURB-FL |
| Walls | TTW, TBW | V-WALL-TOP, V-WALL-BOTM |
| Slope breaks | TOP, TOE | V-BRKL-TOP, V-BRKL-TOE |
| Buildings | BLD | V-BLDG-OTLN |
| Trees | TDTR, TCTR | V-NODE-TREE-SYMB |
| Power and light poles | UPP, ULP | V-NODE-POLE-SYMB |
| Overhead lines | UOHE | V-UTIL-ELEC-OVHD |
| Ground shots | TGS | V-NODE-TOPO-MRKR |
| Contours | (DXF only) | C-SURF-EG-MAJR, C-SURF-EG-MINR |

Any of the 210 city codes can be used for lines and points you add by hand.

The CSV is point, northing, easting, elevation, description, with FBK Checker control codes: `RCFL1 B`, `RCFL1 BC`, `RCFL1 EC`, `RCFL1 E`, `BLD1 CLS`. In Civil 3D, import it as PNEZD (comma); the city description keys make the COGO points. DXF cannot hold COGO points, so the DXF carries the city symbols and labels instead.

## Limits

- It does **not** find sidewalk or pavement edges without a height step, striping, signs, hydrants, manholes, valves or fences. Draw or add those.
- An aerial scan shows the roof edge, not the wall. BLD and UOHE elevations are at the ground.
- Trunk size needs a dense ground-level scan. Species is never known. Deciduous or coniferous is a guess from crown shape.
- Aerial lidar at a few points per square foot gives approximate curbs, and misses some poles and wires.
- It is a draft to check against field shots, not a survey.

## Rebuild and test

    python3 tools/build.py                       # src + vendor + data -> index.html
    node test/synthetic.js                       # known scene; DENS=6 or 40 for other densities
    node test/facade.js                          # street-level building walls
    node test/ui.js cloud.laz outdir             # drives the page (Playwright)
    node test/roundtrip.js fbk-checker/index.html work.json topo.csv
    python3 test/check_dxf.py topo.dxf           # needs ezdxf

`tools/build_standard.py` makes `data/standard.json` from the city workbook and block drawing, which are kept out of this repo. LAZ reading uses laz-perf (Apache-2.0).
