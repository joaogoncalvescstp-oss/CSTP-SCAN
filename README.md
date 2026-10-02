# CSTP-SCAN
POINT CLOUD PROCESSING

## Curb tracing → automatic linework

Pick a point on a curb and CSTP-SCAN follows the curb through the point cloud,
generating **top-of-curb** and **flowline** (bottom-of-curb) 3D polylines ready
for CAD (DXF), GIS (GeoJSON) or spreadsheets (CSV).

```
                 sidewalk                 ← CURB_TOP      (red)
   ─────────────┐
                │ curb face  (≈5–35 cm)   ← CURB_FACE     (green, optional)
                └──────────────
                     road                 ← CURB_FLOWLINE (blue)
```

**AutoCAD / Civil 3D plugin:** the same tracing inside AutoCAD (`CURBTRACE`,
`CURBAUTO`, ...) - see [autocad/README.md](autocad/README.md).

### Install

```bash
pip install -e ".[las,viewer]"      # numpy + scipy, plus LAS/LAZ reading and the viewer
```

### Use

```bash
# 1. Interactive: click on curbs in a plan view, Enter to trace, s to save
cstp-scan pick  cloud.las -o curbs.dxf

# 2. One seed per curb: the tracer follows each curb both ways from its seed
cstp-scan trace cloud.las --seed 512034.2,4123301.7 --seed 512080.0,4123290.5 -o curbs.dxf

# 3. Guided: several seeds along ONE curb, traced in order (long/complex curbs)
cstp-scan trace cloud.las --guided --seed 10,2 --seed 40,6 --seed 75,3 -o curb.dxf

# 4. Fully automatic: find and trace every curb
cstp-scan auto  cloud.las -o curbs.dxf -o curbs.geojson --preview curbs.png

# Try it on a synthetic street (writes cloud, DXF, GeoJSON and a PNG preview)
cstp-scan demo -o demo_out
```

Inputs: `.las .laz .ply .xyz .txt .csv .pts .npy`. Outputs (by extension):
`.dxf` (R12 3D polylines, layers `CURB_TOP` / `CURB_FLOWLINE` / `CURB_FACE`),
`.geojson`, `.csv`. Pick which lines to export with `--layers top,flowline,face`.

If your LAS is classified, pass `--classes 2` (ground) or `--classes 2,11` so
cars, vegetation and buildings are ignored from the start.

#### Pick viewer controls

| key / mouse    | action                                                      |
|----------------|-------------------------------------------------------------|
| left click     | add a seed on a curb                                        |
| Enter / `t`    | trace: 1 seed → both ways; 2+ seeds → through the seeds    |
| `a`            | auto-detect all curbs                                       |
| `u` / Backspace| undo last seed (or last curb)                               |
| `s`            | save (also saves on close if there are unsaved curbs)       |

### How it works

From the seed, the tracer repeatedly cuts a thin slice across the curb
(0.5 m × 2 m by default), builds an elevation profile from a low percentile of
z in 5 cm bins (ignores cars/vegetation standing on the ground), and finds the
curb step: two flat surfaces separated by 5–35 cm, with the low side being the
road. It records the face, top edge and flowline, re-estimates the direction
from recent points and steps 0.5 m forward. Occlusions up to `--max-gap` steps
(3 m) are bridged. Lines are then de-spiked, smoothed and simplified
(Douglas-Peucker, `--simplify 0.02` m).

Auto mode seeds the tracer from cells of a low-percentile elevation grid that
show a curb-sized step, skips areas already traced, keeps only lines with a
steady curb height, and joins pieces of the same curb split by occlusions.

### Tuning

| option          | default | when to change                                         |
|-----------------|---------|--------------------------------------------------------|
| `--min-height`  | 0.05    | lower for mountable/rolled curbs; raise to skip small steps |
| `--max-height`  | 0.35    | raise for tall curbs / retaining edges                 |
| `--width`       | 2.0     | wider if seeds are clicked far from the curb           |
| `--step`        | 0.5     | smaller for tight curb returns; larger for speed       |
| `--max-gap`     | 6       | more to bridge long occlusions (parked car rows)       |

### Python API

```python
from cstp_scan import CurbTracer, auto_detect_curbs, read_points, write_dxf

pts = read_points("cloud.las", classes=[2])
tracer = CurbTracer(pts)
curb = tracer.trace((512034.2, 4123301.7))          # or tracer.trace_guided([...])
print(curb.length, curb.mean_height)                 # curb.top / .bottom / .face: (N, 3)
write_dxf("curbs.dxf", [curb] + auto_detect_curbs(tracer))
```

### Tests

```bash
pip install -e ".[dev]" && pytest
```
