# CSTP Scan

Point cloud in, topo out, on City of Saint Paul 2026 layers. Open `index.html` in Chrome or Edge. Nothing to install, and the scan never leaves the computer. Only two things use the internet, and only when you ask for them: the **Aerial map** and **Street View**.

## Five modes

The tabs under the title are the five ways of working. Each shows only its own tools, on the left, with what each one does and its key. The line beside the tabs says where the work stands and what comes next.

- **Process** (1): open a scan, classify it, set an area, **Extract topo**.
- **QA/QC** (2): go through the codes, look at photos and Street View, measure, save an object for training.
- **2D Linework** (3): building outlines, curbs, lines and points on the plan.
- **3D Modeling** (4): solids fitted to the scan, building masses, walls with openings, beams and columns.
- **Monitoring** (5): how a structure settled or moved between scans of different dates.

A shortcut works from any mode and goes to the mode that has the tool. Turning the view to 3D while drafting goes to 3D Modeling, and back. **Massing** and **Walls and openings** ask for the building: click it, or draw its outline first and they go on from there. On a phone the tabs are at the bottom and the list of tools is under **Tools**.

**Settings**, at the foot of the left side, holds the viewing range, colours, units, aerial map, export options and the work file. `index.html?tools=all` opens the page the old way, with every tool at once.

## Monitoring: settlement and movement

Open the latest scan, go to **Monitoring**, and follow the steps on the left.

1. **Scans.** Add one or more earlier scans of the same place. All need the same coordinates, within about 2 ft. A date in the file name is read; otherwise type it.
2. **What did not move.** The earlier scan is first laid onto what stayed put. *Work it out* trusts what most of both scans agrees on, so use it when the structure is a small part of the scan. If the structure fills the scan, *mark* pavement or buildings well away from it, on more than one side. *As surveyed* moves nothing and takes your figure for how well the control ties agree.
3. **Compare.** Red went down, blue came up. Light grey is no change that can be told from noise, dark grey was not measured. **Read a spot** gives the change at a click.
4. **Parts to watch.** Drag a box round a footing, pier or corner. Each part is measured as a whole: up or down, east, north and lean, each with a ± that holds 19 times in 20. A direction that no face of it shows is called not seen. With more than one earlier scan there is a line for each date. Between parts the uneven settling is given as a ratio, against the usual guide values for buildings: 1/500, 1/300 and 1/150.

**Report CSV** has the parts, dates, pairs and how the scans were laid together. **Save places** keeps the marked places for next time; the comparison itself is not kept when the page closes.

The method is M3C2 (Lague, Brodu and Leroux 2013). Its distances match py4dgeo, the reference program. The noise is judged more strictly than in the plain method: scan lines are not spread evenly, so ninths of each patch are compared as well. In real scans split in two halves, with one part lowered on purpose, .300 ft came back as .297 ± .032 in an aerial scan and .100 ft as .100 ± .010 in a street scan. Both halves come from one survey, so scans of two dates will do somewhat worse. It does not replace leveling where thousandths of a foot or a legal limit matter.

## Fit solids to scan

In 3D Modeling, press **Fit solids to scan** (S) and drag a box round one part: a building, a pier, an abutment, a tank. In 3D it takes what you see inside the box; from above, everything in it. The ground and the plants are left out.

The app fills the scanned surface in, then fits boxes, turned boxes, cylinders, balls and slopes to it. Some are added and some are cut out, each time the one that takes away the most error. Every face is then moved onto the scan points. At the end all that is added is joined, and all that is cut out is taken away, so the result is one closed solid with a true volume. It says how close the points lie to it, and which sides the scan never saw and were closed straight across.

When plain boxes and upright or level cylinders do not lie right on the points, it also looks for shapes that lean, taper or curve:

| Name in the list | What it is for |
|---|---|
| Leaning round | A battered pile, a raking leg, a brace, a leaning trunk, a hole drilled at an angle |
| Cone | A tapered pier or pole, a hopper, a pointed roof |
| Ring, Pipe bend | A torus, or part of the way round one |
| Ellipsoid | A tank end, a boulder that is nearly regular |
| Rounded box | Anything between a box and an ellipsoid (a superquadric) |
| Turned shape | Any outline turned about an axis: a cooling tower, a bell, a bottle-shaped pier |

Leaning cylinders and cones are found by guessing from two or three points and the way the surface faces there, and keeping the guess most points agree with. The method is from R. Schnabel, R. Wahl and R. Klein, [Efficient RANSAC for Point-Cloud Shape Detection](https://cg.cs.uni-bonn.de/research/point-cloud-processing-with-primitive-shapes), 2007; the code here is our own.

**Shape: Free shape** is for rock, rubble, a pile or a worn surface, which no simple shape fits. It lays one closed skin over the points, so the volume is true to the scan. It also says how rough the surface is, as a fractal dimension: 2.0 is smooth, and the higher the number, the rougher at every size. On made ground of known dimension it reads up to about 0.15 too low, so use it to compare surfaces, not as an exact figure. A free shape has no sizes to change.

A thin scan from the air (points a foot or more apart) is too coarse to tell these shapes apart; use a ground scan.

**Detail** sets how small a shape may be. **From** and **to** set the bottom and leave out what is above. After **Make it**, the panel on the right lists the shapes: change a size or the lean, move or turn one, switch it between Added and Cut out, take it away, or add a box. The solid goes out in the DXF as a mesh with its edges, and in the OBJ. It is a best fit to simple shapes, not a survey of every detail.

## On a phone or tablet

On a small screen the title bar, the tabs and the common tools bar each take one thin row, and scroll sideways when they hold more than fits. Panels such as Model or BIM parts sit between the top and bottom bars. **⛶ Full screen**, at the start of the bottom bar, gives the drawing the whole screen: the title bar, tabs and modes go away, and so do the browser's own bars where the phone allows it. Tap it again, or use the phone's back gesture, to bring them back. On its side, the bars get thinner still and the line of help at the top goes.

The page finds out what it runs on. A phone works on 1.5 million points at a time (a tablet 3, a computer 12) and reads the file again, piece by piece, only near curbs, poles and signs. So Best quality still measures those on every point, or as many as fit.

- A first result shows after a short time. **Stop and keep this** ends the work there.
- The screen stays on while it works, and the time is shown so you can see that it is not stuck.
- If the phone closes the page for lack of memory, open it again and press **Restore my work**. The limits are then lower: half the points the first time, Quick quality the second. **Back to normal limits** is in Settings.
- LAS and LAZ need far less room than E57 or text. For large E57 scans use a computer.

## Use it

1. **Open point cloud**: LAZ, LAS, COPC, E57, PLY, PCD, PTX, PTS, XYZ, CSV or TXT, plain or inside a zip or gz. Pick several tiles at once if you have them.
2. Check the coordinates under **Cloud**. Files with a coordinate system in the header go to Ramsey County, US survey feet. Use **Coordinate system and shift** to override or shift. UTM numbers without a zone are taken as zone 15 (Minnesota). The [Toronto-3D](https://github.com/WeikaiTan/Toronto-3D) street scan is recognised and put in Toronto (zone 17), with distances about 1 ft in 2,000 longer than in the file and north about 10° off.
3. **Extract topo**. Leave it on **Best quality**, or pick **Quick** for a fast first look or **Ultra fine** for the most detail. The list next to it picks one category, such as only trees or only curbs. See [Steps and quality](#steps-and-quality).
4. Check it. **Check items that disagree** walks through what the cross-check flagged, such as a curb that runs through a building. **Go to the least certain** walks through the weakest items; the small view shows the scan points behind each one. Recode, drag, delete, draw lines and add points as needed.
5. Fix the curbs. **CURB** (T): click a curb the app missed and the line follows it both ways, past driveways and parked cars. Click again to steer it, then **Keep** (Enter). It replaces what the search had there and stays through the next Extract topo. **Find more like it** looks for other curbs with that face height and lowers the curb settings to match.
6. **Export CSV**, **Export DXF**, or pick LandXML, GeoJSON, KML or the report CSV under **Other formats**.

A file over the point limit is thinned evenly. Use **Set area** to load every point in the part you need.

## Object snap

**SNAP** (Q) opens the snap palette. The first time, it turns on corners, edges, cylinders and spheres and picks POINT. Close it with SNAP again; what is on stays on, and the button keeps a yellow rim. The switches work with DRAW, POINT and INV, and when you drag a shot of the selected item, in plan, 3D, perspective and the photo view. Extract topo does not have to run first.

| Switch | Takes |
| --- | --- |
| **Corner** (K) | where three surfaces or two walls meet |
| **Edge** (E) | where two surfaces meet, or one ends |
| **Cylinder** | poles, columns, trunks, pipes. U turns this and Sphere on together |
| **Sphere** | balls, such as a target or a globe light |
| **Square** | square (perpendicular) from the last shot to an edge, a drawn line, or in 3D a flat surface. In plan the square is level. It needs scan points where it lands, so a wall that has ended gives nothing |
| **Scan point** | the nearest scan point, when nothing else is in reach |

- **Hover, then click.** Rest the pointer: what a click would take is shown with its name, and other spots in reach have small yellow rings. Move onto a ring to take that one. On a touch screen hold, slide, and let go; a plain tap works too.
- **Round photo.** Beside the pointer the scanner's own photo shows the spot close up, when a photo has it in view with nothing in the way. Move into it to pick there: snapping works in it, the wheel zooms, dragging looks round. With snapping off, a click in it takes the scan point behind the picture. Photos from separate files must be lined up in PHOTO first. With no photo, a loaded aerial map shows instead. The box in the palette turns it off.
- **Reach** is how close, in pixels, the pointer has to be: 16 at first, 8 to 40.

In a very dense scan the preview can take a second or so.

How it works:

- The app fits flat surfaces to the scan points round the pointer. A corner is where three of them meet, or two walls seen from above. An edge is where two meet, or where one ends, such as a roof line. With both on, a corner in reach wins.
- **Cylinder** and **Sphere** find things from 1.5 in to 6 ft across, also when only one side was scanned. An upright cylinder gives its centre at the ground, a pipe the middle of it, a ball its centre. The bar gives the diameter. It needs a few dozen points on the object. In a thin or noisy scan a small square post can pass for a round one. A flat circle, such as a manhole cover level with the road, is not found by the snap; **Extract topo** looks for those.
- Rest the pointer to see where a click would go: a square for a corner, a triangle and its line for an edge, rings for a round object. The flat surfaces it used are tinted. Red and yellow lines run along the two level directions, blue ones up. The spot itself is orange. After a click the bar says what was found, its elevation, and how flat the points are.
- In plan, a wall gives the ground at its foot. At a curb or low wall, click on the side whose elevation you want: the road for the foot, the lawn for the top.
- When nothing is in reach (at most 4 ft), nothing is placed. **Shift**-click, or Shift while you let go of a dragged shot, places without snapping.

It uses the points that are loaded. If the scan was thinned, set an AREA first.

## Look of the points

**Look**, over the drawing, changes how the points are drawn. The topo uses every point whatever is set here.

- Four ready-made looks: Plain, Clear shapes, Solid, Fine points.
- **Point size**, **Brightness**, **Contrast**, and **Darken edges**, which puts a shadow where something nearer stands in front, so poles, curbs and walls stand out.
- **Colour by**, the same list as over the drawing. With Elevation: where blue starts and red ends, and colours that repeat every 1, 2, 5 or 10 ft, for small height differences.
- **Show these classes**, when the scan has classes: hide plants or vehicles, for example. What is hidden is not snapped to either.

The look is kept for next time; the elevation range and hidden classes go back when another scan is opened. **Reset the look** undoes it all.

## Building footprint

**BLDG** (B) draws a building from its walls, in plan, 3D or the photo view. Extract topo does not have to run first.

Rest the pointer near a wall to see what it snaps to before you click: the face of the wall is tinted orange, with its foot in red, the corners in blue, and the walls that turn there in yellow. Its length is next to the pointer. On a touch screen it shows after the first click.

1. Click two spots on a wall, then two on the next wall round the corner, and so on. The spots only say which wall: each wall is fitted to all the scan points between them, so put them well apart. In 3D and the photo view click on the face of the wall.
2. Neighbouring walls are extended until they meet, which gives sharp corners. A wall that steps back needs its short return wall picked as well.
3. **Finish** (Enter) leaves the outline open. **Close and finish** takes the last wall round to the first. **Undo click** is Backspace.

**Curved walls** work the same way: click two spots on the curve. The whole curve shows before you click, with its radius and length. It is fitted with an arc, and where it runs smoothly into a straight wall the two join without a corner. A round building needs two clicks and **Close and finish**. The curve is exported with BC and EC, so it stays a true arc in the CSV figures and in a 2D DXF. A wall that curves by less than about 0.3 ft is taken as straight, and curves of 3 to 400 ft radius are looked for.

It makes two BLD lines on V-BLDG-OTLN:

| Line | Elevation | Shots |
|---|---|---|
| Flat | 0 | The corners, and a few along each curve |
| Ground | The lowest scan point beside the wall at each shot | The corners, and every 5 ft along each wall. The distance can be changed |

- From above, a roof often hangs over its walls. A click up to 3 ft from a wall still finds it, and the bar says how far it stood from your clicks.
- Where the scan shows no wall, as in most aerial scans, the line goes on the edge of the roof and the bar says so. The wall itself may stand further in.
- With neither, it runs straight through your two clicks and the bar says so.
- Where the foot of the wall is hidden, the elevation comes from the ground surface or the shots beside it, and the bar says at how many shots.
- BLD lines the search had in the same place are replaced, and do not come back with the next Extract topo.
- Both lines are exported. The shots at elevation 0 also go into the CSV and LandXML, so leave them out of a surface. To leave that line out of the export, select it and untick **Include in the export**.

## Walls with doors and windows

Select a building outline, or any line along a wall, and press **Find doors and windows** in its panel. The app makes a solid wall along each straight side and cuts out the openings the scan shows. The same works for a bridge: set **What it is** to abutment, pier wall, wing wall or parapet. The line can be drawn with **BLDG**.

- Each opening is listed with its width, height and sill. It can be a door, a window, or another opening, such as an arch. Arched tops keep their rise.
- Select an opening to type its size and place, drag a corner, change what it is, or delete it. **Add a door** and **Add a window** put in one the scan missed.
- **Wall thickness** and **Top elevation** are read from the scan unless you type them. The thickness needs the inside face in the scan; without it the app uses the depth seen in the openings, or 0.67 ft, and says it is a guess.
- The holes are real holes: the volume is less, and the DXF and OBJ surfaces have them. **Save list, CSV** gives the openings as a table. The walls are parts under **Model**, in one group for each building.

How it decides: an opening is a gap in the face of the wall with straight sides. It has to show something behind it, show its side faces, or have been in free view of the scanner. A gap in the shadow of a tree or a car is left out and counted in the message. What the scan cannot prove is marked **check**.

What to know before relying on it:

- It needs a scan from the ground. On a clean wall sizes come within about 0.05 ft at 100 points per square foot, and 0.1 to 0.2 ft at 40. Below about 15 openings are missed.
- Shutters, closed doors flush with the wall, and glass that the scanner sees as a flat face are not gaps, so they are not found. Add them by hand.
- A hedge in front of a window can make it reach the ground in the list. Glass fronts that touch each other can come out as one.
- Curved sides are left out.

## Photo view

**PHOTO** (H) puts you where the scanner stood and shows its panorama. It is made for bridges and other structures that a plan view hides. Your drawing is laid over the photo, and faint where something stands in front of it.

- Drag to look, scroll to zoom, click for the scan point behind that spot. A click always takes a real scan point, with its own elevation, so girders, caps and deck undersides come out at their true height.
- Pick a bridge part under the photo (OGRD, OPIR, OCAP, OBRG and the other bridge codes), click along it, and press Enter. DRAW, POINT, CURB and INV work in the photo too. INV between the road and a girder gives the clearance.
- **Points / Photo** fades between the scan and the photo, to check that they agree.
- **Stand at a spot** lets you look round from anywhere, with or without a photo.

Where the photos come from:

| File | Result |
|---|---|
| E57 with panoramas or square photos inside | They open in place, turned as the file says |
| E57 or PTX without photos | The scanner spots are found, and the view is drawn from the points. **Add photos** for each |
| Separate JPG or PNG panoramas, as FARO SCENE exports them | Matched to the scan with the same name, then **Line up** turns each one to fit the points. It says so when it is not sure |
| LAS, LAZ and others | They do not say where the scanner stood. Use **Stand at a spot**, then **Add photos** |

A separate panorama has to be the full 360 degrees and level. If it is not twice as wide as it is high, its top edge is taken as straight up. A big file is thinned when it opens, so set an AREA round the bridge to click on every point.

## Review the codes

**Review codes** (R) goes through the items one at a time, least certain first, or starts with the one selected. It shows the scan round each item in elevation: a 6 ft piece close up, and the whole height beside it. Drag a picture or use the arrows to look from another side. The piece can also be 3, 12 or 25 ft.

| Key | Answer |
|---|---|
| Enter | The code is right |
| 1 to 9 | Change it to that code. Any other city code can be typed |
| X | Not there: leave it out of the export |
| Left, Right | Back, skip |
| Ctrl+Z | Undo, and go back to that item |

Pick trees, poles and other points, lines, ground shots, or everything. What you review stays as it is when a step or Extract topo runs again.

### Photo of the item

When the scan has panoramas, a piece of the photo shows beside the scan, cut out round the item only. It comes from the nearest scanner spot with a clear view. **Other photo** goes to the next spot, and + and - (or the wheel) zoom. A panorama you added yourself has to be opened once with **PHOTO** first, so that it is lined up.

### Sign types

For a TSGN the photo is also read for the type of sign, which goes after the code: `TSGN STOP`. The suggestion stands in **Sign type**; keeping the code keeps it too, and you can type another. **Read sign types from photos** does all signs that have none, and one Undo takes them back. A type you typed is never replaced.

It goes by colour and shape and does not read words or numbers. It can say STOP, YIELD, DO NOT ENTER, WRONG WAY, WARNING, SCHOOL CROSSING, ROAD WORK, STREET NAME, PROHIBITION (a red ring), and in general terms GUIDE, SERVICE or REGULATORY. It cannot tell a speed limit from another black on white sign, or say which warning it is. On about 1,500 street photos it had not seen, it named 97% of warning signs, 80% of do not enter signs and 76% of stop signs. Most of the missed stop signs got no answer, but 1 in 5 do not enter signs was called STOP. So check each one.

### Tree trunks

Trunks are measured at breast height, 4.5 ft above the ground, as foresters do. When a tree has several trunks each one is measured and they are **added together**: trunks less than 1.5 ft apart, bark to bark, count as one tree. Changing a code to TDTR or TCTR measures the trunk again and says what it found, such as `TDTR 27: 3 trunks, 11.0 + 8.6 + 7.1 in`. Changing a tree to something else drops the trunk size. **Measure the trunk again** is also in the item panel. A trunk hidden behind another from every scanner spot cannot be counted.

## Classes

When a scan opens without classes, or with only its ground classified, the app says so and recommends **Classify points**. **Classes**, over the drawing, opens the same panel at any time. A scan that has them shows what they are and how much of each.

Each point becomes ground (2), low, medium or high plants (3, 4, 5), building (6), wire (14), fence (65), pole or sign (67) or vehicle (69). The numbers above 63 are free for own use in a LAS file, so other programs show them as numbers. If the file already had its ground, water or bridges classified, those are kept.

- **How it works:** the shape of what surrounds each spot is measured at five sizes, from 1.5 to 24 ft across. A small network trained on real scans names it, and a second one looks again knowing what was found nearby. It runs on your computer and nothing is sent.
- **Time:** about 3 s for each million points of a dense street scan, and about 20 s for each million of a thin aerial one.
- **Save as LAS** writes the loaded points with their classes, as LAS 1.4 in county feet. A file that was thinned when it opened is saved thinned. Of the echoes, only how many there were is kept, not which one a point was.
- **Extract topo does not use classes the app made**, also when that LAS file is opened again. Its own search for the ground is finer, and finds more curbs. Classes that came with the file from elsewhere are used as before.
- A refresh or an **AREA** makes them again by itself.

On scans the network was not trained on, this share of the points got the right class:

| Scan | Right |
|---|---|
| Saint Paul from the air, 2011 and 2022 | 96 to 99% |
| Nashville from the air | 89% |
| Streets in Edmonton | 88 to 99% |
| Streets in Santiago de Compostela | 95% |

Ground, plants, buildings and vehicles are the most reliable. From one street to the next, 54 to 100% of the pole points were found and only 9 to 86% of the fence points; fences are often taken for walls. Wires were learned from made-up ones, because few labelled scans name them. From the air, vehicles, poles and fences are not to be relied on: no labelled aerial scan was there to learn them from. Bridges, water and noise are not looked for. The 2022 scan was checked only where the 2011 one agrees that a building or tree stands there.

### Teach the AI your own scans

The built-in network stays the default. Under **Classes > Teach the AI** the city can train its own, on its own scans, and the app classifies with it instead.

1. **Label:** pick a class in **Label as**, tap **Label by box** and drag a box over the points. **Only points that are now** keeps the box to one class, for example turning only the ground under a parked car into vehicle. **Front points only, in 3D** leaves out what is hidden behind. **Undo label** takes the last box back. Labels by hand stay when the scan is classified again.
2. **Save training file (LAS):** writes `_training.las`, with every class and, in the user data byte, a 1 on each point labelled by hand. Label several scans, and ground and the other classes too: the network learns only from the points labelled by hand.
3. **Train:** open `tools/train_randlanet.ipynb` in Google Colab (free, with a T4 GPU), upload the training files and run the cells. It trains RandLA-Net and downloads one model file, `cstp-randlanet.onnx`, about 5 MB. On a computer with Python the same is `python3 tools/randlanet.py train cstp-randlanet.onnx a_training.las b_training.las --hold b_training.las`.
4. **Load a trained model (.onnx):** the app checks that the file was made for it, says how well it scored on the scan kept apart, and keeps it in this browser. **Classify with** picks it or the built-in network.

- **The network:** RandLA-Net (Hu et al., CVPR 2020), written from the paper. It starts from nothing and learns only from the scans given to it, so no outside weights, whose licence does not allow city use, are in it.
- **On the phone:** the model runs on the graphics chip with WebGPU where the browser has it, and on the processor where not. The first time a model is loaded, the app fetches ONNX Runtime Web (about 15 to 30 MB) from the internet; the scan and the model stay on the device.
- **Classes it knows:** ground (2), plants (5), building (6), vehicle (69), pole or sign (67), fence (65) and wire (14). Low and medium plants in a training file are learned as plants.
- **Checked so far** only on made-up street scans: trained 400 steps on a computer's processor, it named 91% of the points of a scan it had not seen, in about a minute for 340,000 points. Real scans, a GPU and a phone are still to be tried.

## Steps and quality

**Extract topo** runs six steps: buildings and structures, curbs and walls, trees poles and wires, pavement walks and paint, fences and plants, slopes shots and contours. Under **Steps** each can be run alone. It replaces only its own items; the other steps, and everything you drew or traced, stay as they are, and Undo brings the old ones back. Steps that used its earlier result are marked **Out of date** until you run them again.

| | Quick | Best quality |
|---|---|---|
| Points used | About 1.5 million, evenly spread | Every point loaded |
| Second look | No | Follows good curbs past their ends, and looks for fainter curbs beside smooth pavement |
| File over the point limit | Thinned | Reads the file again for every point near the curbs, and measures their faces on those |
| Cross-check | No | Lowers the confidence of items that disagree, and lists them to check |

**Ultra fine** is the slowest and finds the most. A file that was thinned when it opened is read again in overlapping blocks, with every point in it, and the lines are joined where blocks meet. Where a scan has far more than 60 points per sq ft, the extra ones are passed over, and the page says so. It also keeps smaller things: curbs from 8 ft, retaining walls from 5 ft, building walls from 6 ft, sheds from 60 sq ft, trees from 7 ft, and ground shots every 10 ft. Smaller numbers you set yourself stay.

**One category at a time**: pick it in the list next to the quality, then press **Process**. Only the codes of that category are replaced. Everything else, and what you drew or reviewed, stays.

On a scan over 1.5 million points, Best quality shows the quick result first and then replaces it. Apart from curbs, the steps gain only the extra points and the cross-check.

## Measure

**INV** (I) has four ways to measure, picked in its bar. They work in plan, 3D and the photo view.

- **Between two points:** distance, bearing, rise, slope in percent and degrees.
- **Height above ground:** click a wire, a branch or a roof edge. The ground is the one Extract topo found; before that it is the lowest points nearby, and the answer says so.
- **Wall to wall:** click one wall, then the other. The distance is square to the first wall. Walls that are not parallel also give the angle between them.
- **Slope of a surface:** click a ramp, a roof or a road for its slope and which way it falls. On a wall it says how far off plumb it is.

## Clip part of the scan

**Box** (X), over the drawing, shows only the points inside a box. Drag it round the part you want, in plan or 3D. **Clip** opens the panel with the rest:

- **Top elevation** and **Bottom elevation** cut off everything above and below. They work with or without a box, and apply to all boxes.
- **Add another box** shows more than one part at a time. Each box can be removed on its own. In 2D, drag the square on a side to move that side.
- **Cut along a line** leaves a strip, such as one wall.
- **Show everything** brings the whole scan back.

A box drawn in 3D lies square to that view, and its place is taken on the ground. Snapping and measuring use only what shows, except that the ground is always looked for in the whole scan. The photo view and Extract topo use every point; to make a topo of one part only, use **AREA**.

## Curb tools

Select a curb line and the **Curb** part of its panel has three tools:

- **Curb code**: FBK Checker's curb codes (its curb cross-section database, from FieldEdit-Pro), such as R624. Pick only the type from the list (624, 618, 612, 606, 824, 818, 812, D418, PARK, D, DPRK, or a drop with a 24, 18, 12 or 6 in. gutter). The app puts **L** or **R** in front from which side the street is on going along the line (L with the street on the right, as FBK Checker's L templates offset to the right of travel), found from where the flow line and the top or back of curb lie; for a drop it puts the curb height in inches (0 to 5) from the scan, as in L324. The code goes on the RBCB or RCFL line's first shot in the export, and where it changes, so FBK Checker's knockdown reads it. A line needs its partner line (flow line with top or back of curb) for the app to tell the side.
- **Connect to the next …**: joins the line to the next piece of the same code within 80 ft that goes on the same way (the finder often breaks a curb at a driveway or curb drop), and joins the flow line or top of curb that goes with it too. Across the gap the flow line runs straight, and the top of curb keeps the same horizontal offset from it as on either side; nothing moves sideways. Only the heights across the gap come from the scan, the top of curb from the top of the points there and the flow line from the bottom, so a curb drop shows as the top of curb coming down. The note says how high the top of curb stands over the flow line at its lowest. When the flow line has a curb code and the curb comes down under 5 1/2 in. across the gap, the first shot in the gap gets the drop code (L124 for a 1 in. drop on an L624 curb) and the first shot after it the curb's own code again.
- **Fit heights to the scan**: takes every shot's height on the line from the scan, again without moving it sideways.

Undo takes any of them back.

## Review: street view and the code buttons

**📷 Street View** (in the Review bar, and under any item you select) opens Google Street View inside the app at the item, standing back from it and facing it, with the drawing's points near it shown in the panorama: the item as a gold arrow with its code, the others as white dots with theirs, as FBK Checker does. The first time, it asks for a Google Maps JavaScript key: paste it once and it stays in this browser only (not in work files or exports); **Settings › Export › Google Maps key** changes it. Without a key, **Open in Google Maps ↗** opens Google's own Street View there. **Invert colors** (on by default, as in FBK Checker) lays a colour-inverting layer over the panorama for phones that draw it with its colours inverted; untick it if the picture looks wrong. It stays on in full screen too.

Review also shows the scan **from eye height** across the top: the scan in perspective from 5.5 ft over the ground, standing back from the item and looking at it, with the item ringed in gold and its code over it. Drag it sideways, or use ↺ ↻, to walk round the item; **Stand back** sets 12, 25 or 45 ft. **Views** turns the eye-height view, the close-up elevation and the whole-height elevation on and off, and **Bigger window** opens Review over most of the map with taller views.

The code buttons: the code in use is bright gold with a thick white outline and **✓ now**; the code the app found is marked **1st guess** and the next it thought of **2nd guess**, and a code you set is marked **your choice**, so none of it rests on colour. **All codes** lists every point (or line) code as a button.

## The code wheel

With **Select** or **Point**, press and hold on a point for about half a second: a ring of codes opens round your finger (or the mouse). The code it has now is in the middle; round it are the codes the app thought it could also be, then the usual ones for its kind. Slide towards one: that wedge grows, turns gold and gets a thick white outline, so the pick shows without relying on colour, and the phone gives a small buzz. Let go on it and a card asks **Change it** or **Cancel**. Let go in the middle to keep the code (the point then counts as checked), or well outside the ring to cancel. Press and hold on empty ground to add a new point: the middle is the last code you used, and round it are the codes of what was found near, then common ones. Nothing changes until you press the button on the card, and Undo takes it back.

## What to drop: the confidence bar

After Extract topo a bar sits across the top of the map: **Drop under** with a slider, − and + buttons, the cut-off in per cent, and how many items (and points) are kept and dropped. Moving it changes the drawing at once, with no new Extract topo. Dropped items are drawn dashed and faded, are not exported, and **Hide dropped** takes them off the map. ✕ closes the bar; **Show the confidence bar on the map** in the right panel brings it back. The default is 30%. An item you added or changed by hand is never dropped.

## Push buttons

A push button post (UPED) is found by its shape, built to city plate 5301: a 4 in. post about 5 ft tall on a square pedestal base, the button unit at 42 in. When the button is on the side the scanner did not see, the post still counts as one if a traffic signal stands near (within 80 ft, or 120 ft when a second post like it stands 6 to 15 ft away), a curb ramp is within 15 ft, or the reflective bands the plate puts under the button and near the top come back bright. That follows MnDOT's APS rules: a button 1.5 to 10 ft back of the curb beside its crosswalk, two on a corner at least 10 ft apart, 6 ft on an island or median (MnDOT APS compliance checklist guidance and ADA design criteria). A post that size with no signal or ramp near stays TPST unless its button shows.

## Guy wires, poles and the pole report

**Trees, poles and wires** also looks for guy wires. A scan often holds only pieces of a guy, so a line is fitted through the pieces there are, allowed to droop a little, and carried on up to the pole and down to the ground. A **UGW** point goes where it meets the ground, and the CSV writes it the way FBK Checker's UGW→CPN does: `UGW 179.61 CPN1012`, the rotation (west 0, south 90, east 180, north 270) and the point number of its pole, so Civil 3D turns the symbol and draws the line to the pole. Two wires to one anchor make one point.

- **Sidewalk guys**: a guy that comes down from the tip of a short arm off the pole is followed to the arm; the anchor still points to the pole.
- **Guy poles**: a pole with no wires of its own, a span guy across to it from the top of a line pole, and its own down guy carrying the pull on, is coded **UGP** and written `UGP <rotation> CPN<power pole>`. Its down guy points to the guy pole, so CAD draws power pole, guy pole, anchor. This tie from the guy pole to the power pole is this app's rule; change it if the office wants another. When its own down guy is not in the scan, it is still a guy pole if the span guy shows well, it is shorter than the line pole, and it stands off the end of the line in line with the wires (RUS Bulletin 1724E-153: a dead-end guy is in line with the conductors). The span guy is then not taken for a down guy on the line pole.
- **Which pole is which**: wires and no light make a power pole (UPP); wires and a light arm, a light pole (ULP); a light with no overhead wires, a light standard (ULS). Wires count when a span to the next pole is found, or when overhead wire points come within 20 ft of the pole's top half past the end of any light arm. A pole with no wires found that is taller than 34 ft, or is guyed, stays UPP and says to check it.
- **Traffic signals**: an arm 15 ft or longer is a signal mast arm even when the scan shows no signal heads (the street light arms on the plates are 6 ft), and a light with an arm 12 ft or longer within 160 ft of a signal is coded UTS, since signals stand together at intersections. Signal heads still decide UTS over a light on the same pole.
- **Lean**: each pole is cut in 2 ft slices and a circle is fitted to the side the scanner saw, usually a third to a half of the way round; the centre line through them gives the lean, which way, and how far the top is off. A slice that is flat, like a piece of wall, does not count, and a "pole" with no round slices in a dense scan is left out.

**Light standards and their plates.** A light with no overhead wires to it is coded ULS, and the app writes the Saint Paul standard plate it matches after the code, as **ULS 5057**. It matches by the height to the top, the arm and how wide the head is: 5056 L10 single lantern (13 ft; the 5058 L10 globe stands on the same post at the same height, and the scan does not tell them apart), 5057 L14 single lantern (17 ft), 5059 2L14 twin lantern (17 ft), 5061A bent straw 22.5 ft and 5060A bent straw 32.5 ft (6 ft arm), 5062A bent straw twin arm (32.5 ft). A light that fits none gets no number. Write a plate number in a point's note to set it by hand. **Other formats › Light standard report CSV** and **Light standard report to print** list every ULS with its plate, type, height against the plate's, lean and notes, with a count by plate. Sizes are from the City of Saint Paul Public Works standard plates, Signals & Lighting 5000 series (stpaul.gov).

**Poles under trees.** Leaves hide the top of a pole and the wires near it, so the scan shows the wires only in pieces either side. A wire hangs in a parabola between supports (sag D = W S² / 8T, RUS Bulletin 1724E-152, sec. 2.3.1), so each piece is fitted with one, and where the pieces either side of a gap both rise into it, or two runs of wire meet at a turn, a support stands. The app puts a UPP on the narrow upright it finds there under the leaves, and says so in its note. With no upright found the support stays a check-it point that is off. A pole with no overhead wires to it is never coded UPP from its height alone: no line, no power pole. Unguyed poles take a line angle of 5° at most (RUS Bulletin 1724E-150), so a line is followed straight from support to support.

**Other formats › Pole report CSV** and **Pole report to print** list every pole with its height, lean, how sure the lean is, what it is on its line (end, a turn, a straight run) and each guy with its anchor point, rotation, lead and angle from the pole. A pole leaning more than the limit in Settings (1 ft at the top unless changed, where NAVFAC MO-322 vol. 2 has a pole straightened) is marked ⚠ Over the limit. It also notes a guy under 45° from the pole or with a lead under 15 ft, and an end or turn of the line with no guy found where one would take the pull (RUS Bulletin 1724E-153, sec. 5.4, 8.1, 14.16). A lean towards or away from the scanner is told less well than one across its view.

On made-up streets it was not tuned on (`node test/guys.js 8 101`), it found 13 of 18 guys whose pole was found and that had a quarter or more of the wire in the scan, with the anchor a median 0.16 ft off and the rotation within 0.1°; lean came within 0.15° for 9 poles in 10 rated Good or Fair. It finds few guy poles yet (4 of 8), and sidewalk guys poorly. No real Saint Paul scan with surveyed guys has been tried.

## Save one object for training

**Training sample** (A), over the drawing, cuts one object out of the scan and saves it as a small LAZ file. Files like these are what the app is trained on.

1. Drag a box tight round one object, in plan or 3D, or click an item of the drawing. The yellow box is the object. The blue one is the edge of what is saved: **Ground round it** is 6 ft unless you change it.
2. Type the city code, such as `STCB`. A box round an item in the drawing takes that item's code.
3. Tick **Only looks like one** for something easily taken for that code that is not one, such as a patch in the road that looks like a manhole cover. Those files are named `NOT_01.laz`.
4. **Save** (Enter). The files are named by code and numbered: `STCB_01.laz`, `STCB_02.laz`. The numbers go on from scan to scan in the same browser. What you saved from this scan stays marked while the tool is on.

The file holds every point in the blue box from the bottom of the scan to the top, also what **Clip** hides. A scan that was thinned when it opened is read again for it, which takes as long as opening it did. Intensity, colour and the classes that came with the file are kept; classes the app made are not. As in the LAS file, only how many echoes there were is kept. The file is in the same feet as the drawing, and also says the code, the place and size of the yellow box, and the name of the scan. An object can be up to 150 ft long and 3 million points.

## Model beams, columns and masses

**Model**, over the drawing, opens the panel; **L** picks a part right away. It works in 3D and in the photo view, on what **Clip** shows. From above (2D) you mostly hit the deck.

1. Click a beam, girder, column or cap. The app finds which way it runs and how far, and fits a section to the scan every 5 ft (set **Section every**) and at both ends. Click a second spot on the same part to stop it there.
2. Check it. The panel shows each section with the scan points beside it. Drag a corner or a side to change one section, or all of them the same way. **Shape** can be set to rectangle, I-beam, round, or as scanned (32 shots round the outside, for shapes none of the others fit).
3. **Keep** (Enter), or **Find others like it** first. That looks beside the part for the same section, such as the other girders of the span. Each one is fitted to its own points, not copied.

A part is made of ordinary lines on the city's bridge layers: the sections, the edge lines along it, and a centerline. The edges follow when a section is changed. **Put in group** names the set a part goes in, such as *Bent 1*; a whole group is selected, lofted or renamed at once.

- **Loft** puts a surface through the sections, shows it shaded, and gives the volume in cubic feet and cubic yards.
- **Pull it up to a mass**: select a closed line, such as a building outline, and give a bottom and top elevation, or read both from the scan.
- **Loft through these lines**: select two or more closed lines at different places.
- **Colour by deviation from model** paints the scan by how far it lies from the model: pale is on it, yellow to red outside, blue inside, grey not near any part.

In the DXF, sections are flat closed polylines, and circles when round, in their own planes, so AutoCAD's LOFT takes them as cross-sections. The edge lines are 3D polylines. Parts that are lofted here also go out as polyface meshes; untick **DXF surfaces of modelled parts** in Settings to leave those out. **OBJ**, under Other formats, holds the surface of every part, in survey feet. Model lines are left out of the CSV, GeoJSON and KML.

Sizes are in feet, with feet and inches to 1/16 in beside them. **Show feet and inches too**, under Units in Settings, turns the second one off.

What to know before relying on it:

- A side the scan does not show is named under **Not in the scan, so assumed**. Its size is a guess until you set it.
- The ends are cut square to the part. Skewed ends need their corners dragged.
- I-beams get one flange width, top and bottom. For other shapes, such as prestressed girders with a wider bottom flange, use **As scanned** and check it; it follows the outside only and does not go in between the flanges.
- Two flat faces in one plane, such as a barrier above a deck edge, are taken as one. Show only the part with **Box** or **Clip** first.

## IFC for Revit

**IFC4 for Revit**, under Other formats, writes every modelled part as a BIM object: walls, columns, beams, girders, pier caps, piles, footings, decks, parapets, solids from scan and masses. Doors and windows in a wall go out as their own objects, filling their holes. Each object carries its city code, layer, name, group, volume, how well it fits the scan and what the scan did not show, in a property set called **CSTP_Scan**.

| City code | In IFC4 |
|---|---|
| OCOL | Column |
| OPIR | Column (Pier), or Wall (Pier wall) when drawn as a wall |
| OBEM, OGRD, OCAP | Beam (Beam, Girder, Pier cap) |
| OPIL, OFTG, OBDK | Pile, Footing, Slab (Bridge deck) |
| OWW, OPRP, TBW, TTW | Wall (Wing wall, Parapet, Retaining wall) |
| BLD walls | Wall (Building wall), with Door and Window |
| BLD mass or solid, OABT, anything else | Building element proxy, named for what it is |

The file is IFC4 Reference View in US survey feet, drawn near 0,0,0. Its origin is the middle of the scan rounded to the foot, at the lowest modelled point rounded down to the foot. That origin's Ramsey County easting, northing and elevation are in the file (IfcMapConversion, with the county coordinate system) and on the screen when the file is saved.

In Revit 2026:

1. Set the Survey Point to the N, E and elevation the app showed.
2. Insert > Link IFC, Positioning **IFC Origin to Survey Point**.

Each part keeps the same IFC id on the next export, so a re-linked file keeps its tags. A scan with no known place still exports, with no county coordinates in it.

### BIM parts from the topo

**BIM parts**, in 3D Modeling, gives the topo items a 3D body, so they go into the IFC file with the modelled parts. Press **Make BIM parts**, and tick the kinds to make:

| Kind | Body | What the scan gives | Typical size used |
|---|---|---|---|
| Poles and lights (UPP, UTPP, UGP, ULP, ULS, UTS, UTSL, TFLG) | Tapered round pole, leaning as measured | Height, lean and which way | Thickness, for example a power pole 12 in at the ground and about 8 in at the top |
| Guy wires (UGW) | Thin tube along the worked-out guy path | Path, length, slope | Wire thickness, set in the panel (1/2 in) |
| Overhead wires (UOHE) | Thin tube along each conductor's sag | Sag curve, where it was seen | Wire thickness |
| Curbs (RCFL with RTOC, RBCB, RLTC, RRTC, RBTC or RGTC) | Curb section swept along the flow line | Reveal and top width from the two lines | 1 ft below the flow line |
| Signs and posts (TSGN, TPST, UPED) | Post, and a panel on a sign | Height | 30 in square panel, turned along the nearest curb |
| Trees (TDTR, TCTR, TSTP) | Trunk and crown | Height, crown, trunk | Any of the three the scan did not give |
| Manhole covers and drains | The lid or grate only | Place and elevation | 2 ft 2 in lid, 2 ft by 3 ft grate |

The parts follow their items: change a code, move a point, edit a curb or leave an item out, and the part changes with it. Each says in its properties which sizes came from the scan and which are typical. In IFC4 they are members (poles, posts, guys), cable segments (wires), geographic elements (trees), distribution chambers (manholes and drains) and building element proxies named Curb or Sign. A curb needs both its flow line and a top or back of curb line within 3 ft of it.

## Undo history

**History** lists what was done, newest first, up to 40 steps. Click a step to go back to how things were right after it, or forward again.

## Snapped items only

**Other formats** can export just what was snapped to the scan, as DXF or LandXML: points, lines with at least one snapped shot, and building outlines. A point snapped to a round object keeps its diameter; a tree gets its trunk size from it.

## Viewing range

The page holds only the points the view needs: all of them near the middle of the view, fewer with distance. **Viewing range** sets how far full detail reaches and the most points to hold. It changes the picture only, never the topo.

## Moving around

The tool column and keys match FBK Checker.

| Key | Tool |
|---|---|
| V | Select. Click an item, or drag a box round several; Shift adds |
| P | Pan. Also hold Space, or drag the middle button |
| Z | Zoom window |
| O | 3D orbit on and off. Drag orbits about the spot under the pointer, Shift-drag pans, **Height** exaggerates |
| W | Perspective on and off: 3D as the eye sees it, near things larger. **Lens** sets how wide the view is |
| I | Measure: two points, height above ground, wall to wall, slope of a surface |
| R | Review codes one at a time |
| H | Photo view |
| T, D, N, Y | Trace curb, draw line, add point, set area |
| K, E, U | Snap to corners, to edges, to round objects |
| B | Building footprint |
| L | Pick a beam or column to model |
| G | Google Street View at a spot |
| M | Aerial map on and off |
| F, +, - | Fit, zoom in, zoom out. The wheel zooms at the pointer |
| Ctrl+Z, Ctrl+Y | Undo, redo. **History** lists the steps |

### Perspective

**PERSP** (W) turns the 3D view into a camera view. Drag turns about the spot under the pointer, Shift-drag pans, and the wheel moves in toward the pointer. Drawing, snapping, measuring, box select, modelled parts and the aerial map work in it as in the flat 3D view. It starts with true heights; **Height** still stretches them. Sizes on the screen change with distance, so use **3D** or **2D** to compare sizes by eye. Press **3D** for the flat view again.

## Colours

The screen uses blue, red, yellow and orange on black, and no green, so that nothing depends on telling red from green. Elevation runs from blue (low) through pale and yellow to red (high). Layers the city's standard draws in green, cyan or purple are shown in one of these colours instead. DXF and KML files keep the city's own layer colours. **RGB colour**, photos and the aerial map show the real colours, grass included.

**Colours**, under Settings, has two more sets: one with no red or green, and one in greys with yellow for your own work. **Legend**, over the drawing, keeps the meaning of each colour in view. This browser remembers both.

## Aerial map

**Aerial map** (M), over the drawing, shows the photo with your drawing on it and hides the points, which would cover it. Press it again to go back. To see the points on top of the map, pick a colour in the list.

Under Settings, pick which year or map to use, and press **Load the map** to lay it under the points, or **Colour points from it** to give every point the colour of the map at that spot. **Original colours** goes back to what the scan had: the map never changes the colours in the scan, and Extract topo always uses the scan's own. **Aerial map** in the colour list does the same.

- Ramsey County's own photos, 2024 back to 1940, are in county feet already, at 3 inches to a pixel. A site over 1,000 ft across gets larger pixels.
- Esri World Imagery covers places outside the county. It can be a few feet off.
- The app has to know where the scan is: Ramsey County coordinates, a coordinate system in the file, or one you pick under Coordinate system and shift. Outside the county it uses the Esri map.
- It needs the internet. The map server is told the corners of the area and which map, and nothing else is sent.
- A point takes the colour of what is seen from above, so a wall takes the colour of its roof edge, and the ground under a tree that of the tree.

## Fill voids

Ground the scanner did not see, such as behind parked cars, under people or in the shadow of a pole, shows as a hole in the scan. **Fill voids**, under Settings next to Aerial map, fills those holes with made-up points on the ground surface that Extract topo worked out, and colours them from the aerial map under them. If no map is loaded yet, ticking it loads the one picked there.

- **What counts as a hole:** ground with no scan point within 0.75 ft, closed in all round by scanned ground. What runs out to the edge of the scan is left alone.
- **What stands on the ground stays as scanned:** a car stands on its four tyres with open space under its body, so the ground where it was parked is filled and its tyres are not. A pole, post, sign, hydrant, tree or pedestal stands on the ground all round its base, so its base is not filled. No spot is filled where a scan point that is not ground lies less than 0.6 ft above the ground, and none within about a foot of a vertical item in the drawing (1 1/2 ft of a pedestal or box, a tree's trunk and 6 in more).
- **Largest hole:** 400 sq ft unless you change it, so that an empty lot or a closed street is not filled.
- **Building footprints:** inside a closed building outline stays empty, unless you untick it.
- **Colours:** in Aerial map colouring the fill shows the map, and in RGB colour it keeps the map's colour it had when it was made. In Elevation, Class and Intensity colouring it is coloured like the scan's ground.

The fill is only drawn: the scan, the topo and the exports stay as they are. **Save void fill, LAS**, or **Void fill, LAS** under Other formats, saves the made-up points on their own, as LAS 1.2 ground (class 2) with the synthetic flag set, in Ramsey County US survey feet, to lay over the scan in another program.

## Street View

**Street View** (G), over the drawing, opens Google Street View in a new browser tab, to see what something in the scan is. It needs no key and costs nothing.

- **Plan:** click where to stand, then what to look at. Click the same spot twice to leave the direction to Google.
- **3D:** one click. Street View faces the way the 3D view does.
- **Photo view:** the **Street View** button opens it from the same spot, facing the same way, with the same zoom. With G on, click in the picture to face that spot.
- Google shows its nearest picture, which can be some way off, years older or newer than the scan, or missing. The two views are not linked after that: click again to move.
- The app has to know where the scan is, as for the aerial map. Google is told the spot and the direction, and nothing from the scan is sent.
- For looking only. Google's terms do not allow tracing or measuring from its pictures: take the lines from the scan.

## Your changes stay

What you do by hand is kept: items you draw or trace, items you move, recode, note, review, include or leave out, and items you delete.

- **Extract topo and single steps** work round them. A changed item is not found a second time, neither where you put it nor where it was. If you changed one line of a curb or wall, the other line stays with it. A longer line found over a changed or deleted piece is cut there. Undo takes back a whole Extract topo.
- **Reload, AREA and a shift** under Coordinate system and shift clear the other items until Extract topo runs again. Your changes stay and move with the scan.
- **Opening another scan** puts them away with this one. They come back when the same files are opened again in this browser with the same choice under **Coordinates in the file**. A renamed or newly exported file counts as another scan: use **Save work** and **Open work** for that.
- **Your changes**, under Layers, shows how many there are. **Let deleted items come back** and **Let Extract topo redo changed items** let go of them; Undo works on both.

A changed item keeps the shape it had, so it does not get better when you go from Quick to Best quality.

## If the page is refreshed

The scan, topo, edits, settings and view are kept in the browser on this computer. After a refresh choose **Restore my work** or **Start fresh**. **Reset and start fresh** (bottom left) clears everything, the changes kept for other scans too. **Start fresh** clears only this job. Undo steps are not kept, of other scans only your own changes are, and scans over 1.5 GB must be opened again. Use **Save work** for a copy you can keep or move.

## File formats

| Open | Notes |
|---|---|
| LAS, LAZ, COPC | LAS 1.0 to 1.4, point formats 0 to 10. The header coordinate system is used |
| E57, PTX | Several set-ups are put together from their stored positions. Metres become US survey feet, except E57 or PTX numbers already in Ramsey County feet |
| PLY, PCD | Text and binary, and compressed PCD |
| PTS, XYZ, CSV, TXT | Intensity and colour are found from the columns or a header row |
| ZIP, GZ | Any of the above inside |

ReCap (RCP, RCS), FARO, Leica, Trimble, Z+F and RIEGL project files are closed formats. The app names the export to use instead.

Some PLY and PCD files carry a label for each point. Label numbers differ from one data set to the next, so open the list of class names (a text file with one name and number a line, such as `Pole 6`) together with the scan. Without a list the app recognises the Toronto-3D numbers, and leaves out labels nobody explains.

PLY, PCD and text files do not say their units. Local numbers are used as feet; choose **Local metres** under **Coordinate system and shift** if they are metres.

| Export | Holds |
|---|---|
| CSV | PNEZD with FBK Checker codes |
| DXF | Line work, symbols, labels and contours on city layers |
| LandXML | COGO points and 3D lines. Curves are short straight pieces |
| GeoJSON, KML | Latitude and longitude (NAD83) for GIS and Google Earth. Needs a scan whose place is known |
| OBJ | Surfaces of modelled parts, for 3D programs |
| IFC | Modelled parts, and BIM parts from the topo, as BIM objects with their city codes, for Revit, Civil 3D, TBC and Trimble Access |
| LAS | The loaded points with their classes; or the filled holes alone, marked synthetic |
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
| Power and light poles, light standards | UPP, ULP, ULS | V-NODE-POLE-SYMB |
| Guy wires and guy poles | UGW, UGP | V-NODE-ELEC-SYMB |
| Signs, signals, pedestals, flag poles, hydrants, mailboxes, posts | TSGN, UTS, UTSL, USLPD, TFLG, WHYD, UPD, MAIL, TPST, UPED, UEBX, UBX | the city layer for each code |
| Manhole covers and drains | UMH, STCB | V-NODE-UNKN-SYMB, V-NODE-STRM-SYMB |
| Overhead lines | UOHE, UOHT | V-UTIL-ELEC-OVHD, V-UTIL-TELE-OVHD |
| Ground shots | TGS | V-NODE-TOPO-MRKR |
| Contours | (DXF only) | C-SURF-EG-MAJR, C-SURF-EG-MINR |

Any of the 210 city codes can be used for lines and points you add by hand.

The CSV is point, northing, easting, elevation, description, with FBK Checker control codes: `RCFL1 B`, `RCFL1 BC`, `RCFL1 EC`, `RCFL1 E`, `BLD1 CLS`. In Civil 3D, import it as PNEZD (comma); the city description keys make the COGO points. DXF cannot hold COGO points, so the DXF carries the city symbols and labels instead.

## Limits

- The curb tool needs a visible step. On aerial scans under about 1 ground point per square foot it often stops short or finds nothing; add a second click at the far end.
- 56 of the 82 line codes are found. The app lists the other 26 under **Line codes it cannot find**: most bridge parts, pavement joints, tile walks, notes, and codes that look the same as another one in a scan.
- Signs, signals, light poles, flag poles, hydrants, mailboxes, posts and cabinets are told apart by shape, and by the sizes on the Saint Paul standard plates for street lights, signal poles, button posts and the lighting cabinet, which needs a dense scan: about 4 ground points per square foot or more. In a thinner scan only trees and poles are found, and a pole without wires is coded ULP at low confidence.
- A file over the point limit is thinned when it opens. **Best quality** reads it again and uses every point round each upright thing; Quick does not, and says so.
- A sign seen edge on, a signal hidden in a tree, or a hydrant behind a car can still get the wrong code or be missed. Use **Review codes**: it says why each code was picked and offers the likely others.
- Corner and edge snapping needs flat surfaces with enough points. On made-up scans of 20 to 300 points per sq ft the typical error was 0.02 ft or less for walls and curbs and up to 0.08 ft for roof corners. A few clicks in a hundred on a bush still find an edge that is not there. Below about 15 per sq ft curbs and roof corners are often missed or up to a quarter foot off. An edge can also be the rim of a scan shadow, so look before you trust "a surface ends here".
- **Manhole covers and drains** need a dense scan with laser brightness or colour: 15 ground points per sq ft or more, better 40. They are a help, not a count. On marked road the network had not seen, at 100 points per sq ft, it found 83 of 120 covers with 24 wrong, and 36 of 95 drains with 31 wrong; at 20 points, 61 of 120 covers and 9 of 95 drains. Fresh square patches in the pavement are the usual mistake. That road is in Spain; no Saint Paul scan with marked covers has been tried. Grates of the Saint Paul size were only learned from made-up ones.
- A cover is coded **UMH**, unknown manhole, because the lid does not show whether it is storm, sanitary, water or other. **Review codes** offers STMH, SNMH and the rest. Weak ones are listed but left out.
- With colour and no laser brightness, covers and drains are only listed as weak and left out of the drawing, as shadows and stains look alike: on a real street with one cover, colour alone gave about a dozen wrong ones.
- It does **not** find valves or curb stops. Add those.
- Walk, driveway and pavement edges need intensity or colour. Brick, gravel, garden beds and locate paint need colour.
- Buried lines are found only where locate paint shows in a dense colour scan. Their elevation is the ground.
- Fences, rails, steps, ramps, track and planters need a dense scan, about 6 points per square foot or more. In a sparse aerial scan, walks, driveways, brush and fences are mostly left out by the confidence setting; they show dashed.
- An aerial scan shows the roof edge, not the wall. BLD and UOHE elevations are at the ground.
- Trunk size needs a dense ground-level scan that sees at least a quarter of the way round each trunk. Species is never known. Deciduous or coniferous is a guess from crown shape.
- Aerial lidar at a few points per square foot gives approximate curbs, and misses some poles and wires.
- It is a draft to check against field shots, not a survey.

## Rebuild and test

Version N carries the name of the Nth US president: v8 is Van Buren. Raise `VERSION` in `tools/build.py` for each release.

    python3 tools/build.py                       # src + vendor + data -> index.html
    node test/ifc.js [out.ifc]                   # the IFC4 writer: classes, closed bodies, origin, ids; with web-ifc installed it reads the file back
    node test/synthetic.js                       # known scene; DENS=6 or 40 for other densities
    node test/posts.js                           # signs, signals, poles, hydrants, trees: right codes
    node test/make_guys.js dir [n] [seed]        # the guy wire training set: made-up streets with poles, guys, guy poles, lights, walls
    node test/guys.js [n] [seed]                 # guy wires, guy poles, pole codes and lean on them; seeds from 101 were not tuned on
    node test/plates.js                          # lights, signals, button posts and cabinets at the sizes on the Saint Paul standard plates
    node test/peds.js                            # push buttons at signalized corners and islands (plate 5301, MnDOT APS placement); look-alikes away from signals
    node test/castings.js                        # manhole covers and drain grates in a made street
    node test/make_street.js street.ply 7 17 glass  # a made-up city street in the Toronto-3D layout: seed, turn, shop fronts
    MAX=95000 node test/walls.js street.ply [nolabel]  # walls are drawn, also when thinned, and none becomes a tree or pole
    node test/labels.js street.ply outdir        # labelled PLY, with and without a class list
    node test/thin.js outdir                     # the same in the page, from a file thinned on loading
    node test/lines.js 1                         # line codes: scenes 1, 1i (no colour), 2, 3, 4
    python3 test/make_formats.py dir             # needs numpy, laspy, pye57, plyfile
    node test/formats.js dir                     # every open format gives the same points back
    node test/trace.js                           # curb tool on a known street; DENS=3 for a thin scan
    node test/snap.js 60 .02                     # corner and edge snapping: points per sq ft, noise in ft
    node test/snap.js 40 .02 scene.xyz           # writes that scene, for the next one
    node test/shapes.js 60 .02                   # round objects and whole walls: points per sq ft, noise in ft
    node test/shapes.js 60 .02 shapes.xyz        # writes that scan, for the next one
    node test/colours.js cloud.laz outdir        # no green on the screen, in the code or in the picture
    node test/walltool.js shapes.xyz outdir      # what BLDG and the round shapes show and snap to in the page
    node test/persp.js outdir                    # perspective: places on the screen, clicks, zoom, snapping, the way back
    node test/snapui.js scene.xyz outdir         # snapping in the page: plan, 3D, photo view, dragging
    node test/snappal.js shapes.xyz scene.xyz bridgedir outdir [part]  # snap palette, round photo, look; PLY=labelled scan; parts: scene shapes photo look class
    node test/outline.js scene.xyz outdir        # building outline in the page, on the same scene
    node test/openings.js 120 .015               # doors, windows and arches in walls: points per sq ft, noise in ft
    node test/doors.js outdir                    # walls with openings in the page: a house and an abutment of known size
    node test/nav.js cloud.laz outdir            # navigation and curb tool in the page
    node test/keep.js street.ply outdir run      # hand changes stay through Extract topo and steps; open: reload, area, other scans, refresh
    node test/restore.js cloud.laz outdir        # refresh, restore, reset
    node test/fine.js scan.ply|curbs [step]      # Ultra fine in blocks gives what the whole scan gives
    node test/category.js street.ply outdir      # the page: one category at a time changes only its codes
    node test/quality.js                         # Quick against Best on known curbs
    node test/steps.js cloud.laz                 # each step alone gives what the full run gives
    node test/view.js cloud.laz outdir           # viewing range, steps and quality in the page
    node test/review.js cloud.laz outdir         # review codes in the page
    python3 test/make_bridge.py dir              # a bridge of known size with panoramas; needs numpy, pillow, pye57
    node test/photo.js dir outdir                # photo view on it
    node test/big.js outdir                      # writes and loads a 14 million point scan
    node test/facade.js                          # street-level building walls
    node test/curves.js 60 .02                   # curved walls, and trunks at breast height, one or several to a tree
    node test/curves.js 60 .02 curves.xyz        # writes that scan, for the next one
    node test/bend.js curves.xyz outdir          # BLDG on curved walls in the page
    python3 test/make_signs.py dir               # a street with signs, trees and panoramas; needs numpy, pillow, pye57
    node test/classes.js street.ply outdir       # points without classes: recommended, made, coloured, saved as LAS, read back
    node test/look.js dir outdir                 # the photo beside the review, sign types, trunks measured again
    node test/aerial.js outdir [live]            # the aerial map; live asks the real map servers
    node test/street.js outdir                   # Street View links: the right spot and direction, with Google played by the test
    node test/toronto.js outdir [scan.ply]       # a scan in Toronto lands in Toronto: Street View, aerial map, KML
    node test/extras.js shapes.xyz outdir        # measuring, boxes and slices, history, legend, snapped exports
    node test/laz.js outdir                      # LAZ files the app writes: read back point for point
    python3 test/check_laz.py outdir             # the same with another LAZ reader; needs laspy, lazrs
    node test/modes.js dir/doors.xyz outdir      # the four modes: tools, shortcuts, next steps, mass and walls, phone; doors.xyz from doors.js. The other page tests use ?tools=all
    node test/solid.js                          # best-fit solids on made scans of known size
    node test/rough.js                          # the measured roughness against made surfaces of known fractal dimension
    node test/formsui.js outdir                 # leaning, tapering and free shapes in the page
    node test/solidui.js dir/doors.xyz outdir   # Fit solids to scan in the page: from above, in 3D, in perspective, on a phone, changed and exported
    node test/monitor.js outdir                      # change between made scans of known movement
    python3 test/check_monitor.py outdir             # the same spots measured by py4dgeo (pip install py4dgeo)
    node test/monitorui.js outdir                    # Monitor in the page: three dates, parts, report, phone
    node test/object.js shapes.xyz outdir        # Training sample in the page: plan, 3D, thinned scan, phone
    python3 test/check_object.py outdir          # the files it saved, read by other programs; needs laspy, lazrs
    node test/member.js 60 .02                   # beams and columns of known size: points per sq ft, noise in ft
    python3 test/make_mock_bridge.py mock.laz sizes.txt  # a made-up three-span bridge of known size; needs numpy, trimesh, embreex, laspy, lazrs, mapbox_earcut, shapely
    node test/model.js mock.laz outdir           # the Model tools on it: picks, loft, groups, masses, exports, units
    node test/ui.js cloud.laz outdir             # drives the page (Playwright)
    node test/roundtrip.js fbk-checker/index.html work.json topo.csv
    python3 test/check_dxf.py topo.dxf           # needs ezdxf

`tools/class_rows.js` and `tools/train_classes.py` make `data/classes.json`, the network behind **Classes**; the scans it learned from are named there and in `vendor/NOTICE.txt`. `tools/castings.py` makes `data/castings.json`, the network that finds manhole covers and drains. `tools/build_standard.py` makes `data/standard.json` from the city workbook and block drawing, which are kept out of this repo. LAZ reading uses laz-perf (Apache-2.0).

## Version badge portrait

Each version is named after a US president (from v50 the names start again at Washington, leaving Trump out), and the badge in the header shows that president's small engraved portrait beside the version. The portraits are cut from Joao's grid picture by `tools/portraits.py` into `assets/presidents/` (64 px, about 1.4 KB each), and the build puts only the current one in the page. The grid has no George W. Bush, so that version shows no portrait; it has two faces that look like Carter, and the smiling one is used.

## Curb connect wheel

In the Curb box, **Connect: pick where, then the shape**, then tap where the curb goes to: the end of another curb line (the nearest one that carries on is marked "next"), or a bare spot. A wheel opens there with the ways across, and each is drawn on the map as a dashed line with its number before anything changes:

1. **Straight**: a straight line across.
2. **Follow the curve**: an arc that carries on the way this curb bends (shown only when it bends).
3. **Meet both ends**: a smooth curve that leaves this curb and meets the other one going their own ways (only when joining to a curb line).

Slide or tap onto a way: its line turns thick and solid with a white edge and its wedge lights up, so the pick does not rest on colour. A card then asks to connect; the middle of the wheel cancels. The line goes where the path shows, a partner line (top of curb with its flow line) keeps its side offset from it, easing from one end's offset to the other's, and the heights across come from the scan. Joining to a spot extends the line to it. The curb code and the drop code across the gap work as with the plain connect.

## One curb, one object

The lines that make one curb (flow line, top of curb, back of curb) go together. Tap one with SEL and the whole curb lights up and the curb wheel opens right there: **Connect** (pick where, then the shape), **Curb code** (a second ring: 624, 618, 612, 606, 824, 812, Drop, or More for the full list), **Fit** (heights to the scan, on every line of the curb), **Edit alone**, and **Panel** (the Curb box). The middle closes it. Drag a shot and the partner lines' nearest shots (within 4 ft) move with it, keeping their offset. **Edit alone** breaks the link for that line: only it lights up, its shots move by themselves, and tapping it no longer opens the wheel; tap another line, or "Link the curb lines again" in the Curb box, to join them again.

## A curb with a lip: four lines, one curb

As in FBK Checker, a curb with a lip is four lines: back of curb (RBCB), top of curb (RTOC), flow line (RCFL) and edge of travel way (RTW, the lip of the gutter). The flow line is the guide. Every back, top or edge line that runs along a flow line for most of its length (a back or top within 2 ft of it, an edge within 2.8 ft, the widest lip in FBK Checker's table being 2.5 ft) belongs to that curb, so a white edge line the scan found beside the gutter is taken in, and a lane line further out is not. Tap any of the four and all of them light up and the curb wheel opens. Picking a curb code fills in the lines the scan did not find, from FBK Checker's cross section for that code (its CURB_FL table: H along the flow line, V over it); Fit then takes their heights from the scan. Connect carries all four across the gap, each at its own offset from the path, and joins each to the same line of the other curb. Drags move the nearest shot of every line, and Fit works on all four.

## Curb wheel on a phone (v57)

- A tap picks a line from up to 26 px away on a touch screen, and a finger may drift 14 px before the tap counts as a pan, so the wheel opens on the first tap.
- A tap never moves a line. On a touch screen, hold still on a shot of the picked line for about half a second (it buzzes and says "Drag to move this shot"), then drag. A mouse drags at once as before.
- Heights from the scan (Connect and Fit) are smooth: each shot reads the scan within 0.6 ft, readings more than 0.6 ft off the grade between the shots either side (a car, a bush) are dropped, a running median over 5 shots takes out spikes and a short mean evens the rest. On a test with 0.06 ft of scan noise and a parked car across two shots, the flow line and top of curb stayed within 0.08 ft of the true grade, with no step over 0.09 ft between shots.
- The tap that opens a ring can no longer pick in the next ring by itself. When the app cannot tell which side the street is on, a small wheel asks: street on the right or on the left. The side now comes from any of the curb's lines, the lip included.

## Points work like the curb wheel (v58)

With SEL on, **one tap** on a point picks it and opens its code wheel right there (its own code in the middle, what the finder said it could also be and the usual codes for its kind round it). Slide or tap onto a code and let go; the card asks to change it (or to keep it, from the middle, which counts as checked). A tap on the map outside the wheel closes it. A tap never moves a point: on a touch screen, hold still on a point for about half a second (picked or not; it buzzes and says "Drag to move this point"), then drag. Press and hold on bare ground still opens the wheel to add a new point there.

## How a guy wire was worked out (v59)

Each guy wire (UGW) is drawn along its wire, in plan and in the 3D view: **solid blue** where the scan had points on the wire, **dashed yellow** where the app carried the line on, up to the pole or the arm and down to where it meets the ground (the UGW point). Solid against dashed, as well as blue against yellow, so it does not rest on colour. A picked guy is drawn thicker, and its panel says how many scan points and how many feet of wire it came from, and where the worked-out part goes.

## The power lines as worked out (v60)

Each overhead line (UOHE) is drawn in red along its wires, in plan and in the 3D view. Span by span, the wire points along the span are fitted to a sag curve (a parabola), one conductor after another (up to four), each at its own side offset; the curve runs from pole to pole. **Solid red** where the scan had points on that wire, **dashed red** where the sag curve carried it on (through a tree, or where the scan had nothing). A span with no wire that fits is drawn dashed from pole top to pole top with a 1.5% sag. The picked line is drawn thicker, and its panel says how many wires were fitted and in how many spans the scan saw them.

## Delete, and curbs round an island (v61)

- **Delete** is on the point wheel (the last wedge; a card asks "Delete this TPST?") and on the curb wheel (it deletes the whole curb, or just the line being edited alone, after a card). Undo brings it back. The Delete button in the panel is still there.
- **Curbs round a median island**: a curb line that wraps round an island and carries on past its own start now has its two ends checked. The closest pair of shots, one in the first 35% of the line and one in the last 35% with at least half the line between them, is where it meets itself: within 2.5 ft, the overlap past them is cut and the line is closed (a closed polyline, written with CLS). Ends that stop short of each other by up to 6 ft round a loop close as they are. A long curb that only bends is left open (the loop has to close a real area). The finder does this for every curb line (RTOC, RGTC, RBTC, RLTC, RRTC, RBCB, RCFL, RTW). **Island** on the curb wheel does it by hand, a little looser (ends within 4 ft, or up to 15 ft short), on every line of the curb together.

## Common tools always on screen (v62)

A bar along the bottom of the drawing holds the tools used most, always on screen, also on a phone where the top bar scrolls off the side: **Undo**, **Redo**, **Fit**, **Delete** (what is picked; Undo brings it back), **Points only** (hides the lines, the picked one apart, so only the points show and a tap lands on a point; gold with a white edge when on) and a **Scan** slider (0 to 100%) that fades the scan so the points and lines stand out. The slider and Points only are kept for next time.
