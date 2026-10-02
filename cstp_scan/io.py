"""Point cloud readers and linework writers."""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np

# ---------------------------------------------------------------------- read


def read_points(path, classes=None) -> np.ndarray:
    """Read a point cloud as an (N, 3) float array.

    Supported: .las/.laz (needs ``laspy``; .laz also needs ``lazrs``),
    .ply (ascii / binary), .xyz/.txt/.csv/.pts (first three numeric columns),
    .npy. ``classes`` keeps only those LAS classification codes (e.g. ``[2]``
    for ground) - recommended when the cloud is classified.
    """
    path = Path(path)
    ext = path.suffix.lower()
    if ext in (".las", ".laz"):
        try:
            import laspy
        except ImportError as e:  # pragma: no cover
            raise ImportError("reading LAS/LAZ needs: pip install laspy[lazrs]") from e
        las = laspy.read(str(path))
        pts = np.column_stack([las.x, las.y, las.z]).astype(float)
        if classes:
            pts = pts[np.isin(np.asarray(las.classification), list(classes))]
        return pts
    if classes:
        raise ValueError("classification filtering needs a LAS/LAZ file")
    if ext == ".ply":
        return _read_ply(path)
    if ext == ".npy":
        return np.load(path)[:, :3].astype(float)
    if ext in (".xyz", ".txt", ".csv", ".pts"):
        return _read_text(path)
    raise ValueError(f"unsupported point cloud format: {ext}")


def _read_text(path: Path) -> np.ndarray:
    rows = []
    with open(path) as f:
        for line in f:
            parts = line.replace(",", " ").replace(";", " ").split()
            if len(parts) < 3:
                continue  # header lines / point counts (.pts)
            try:
                rows.append((float(parts[0]), float(parts[1]), float(parts[2])))
            except ValueError:
                continue
    if not rows:
        raise ValueError(f"no XYZ points found in {path}")
    return np.array(rows, dtype=float)


_PLY_TYPES = {
    "char": "i1", "uchar": "u1", "short": "i2", "ushort": "u2", "int": "i4", "uint": "u4",
    "float": "f4", "double": "f8", "int8": "i1", "uint8": "u1", "int16": "i2",
    "uint16": "u2", "int32": "i4", "uint32": "u4", "float32": "f4", "float64": "f8",
}


def _read_ply(path: Path) -> np.ndarray:
    with open(path, "rb") as f:
        if f.readline().strip() != b"ply":
            raise ValueError("not a PLY file")
        fmt, count, props, in_vertex = None, 0, [], False
        while True:
            line = f.readline().decode("ascii", "ignore").strip()
            if line == "end_header":
                break
            tok = line.split()
            if not tok:
                continue
            if tok[0] == "format":
                fmt = tok[1]
            elif tok[0] == "element":
                in_vertex = tok[1] == "vertex"
                if in_vertex:
                    count = int(tok[2])
            elif tok[0] == "property" and in_vertex:
                if tok[1] == "list":
                    raise ValueError("list properties on vertices are not supported")
                props.append((tok[2], _PLY_TYPES[tok[1]]))
        if fmt == "ascii":
            data = np.loadtxt(f, max_rows=count, ndmin=2)
            names = [p[0] for p in props]
            return data[:, [names.index(c) for c in "xyz"]].astype(float)
        endian = "<" if fmt == "binary_little_endian" else ">"
        dt = np.dtype([(n, endian + t) for n, t in props])
        data = np.frombuffer(f.read(dt.itemsize * count), dtype=dt, count=count)
        return np.column_stack([data["x"], data["y"], data["z"]]).astype(float)


# --------------------------------------------------------------------- write

LAYER_COLORS = {"CURB_TOP": 1, "CURB_FLOWLINE": 5, "CURB_FACE": 3}  # red, blue, green


def _iter_lines(curbs, layers):
    for i, curb in enumerate(curbs):
        for layer, pts in curb.lines().items():
            if layers and layer not in layers:
                continue
            if len(pts) >= 2:
                yield i, layer, curb, pts


def write_dxf(path, curbs, layers=("CURB_TOP", "CURB_FLOWLINE")):
    """Write curbs as 3D polylines to an AutoCAD R12 ASCII DXF (opens in
    AutoCAD, Civil 3D, MicroStation, BricsCAD, QGIS, ...)."""
    used = sorted({layer for _, layer, _, _ in _iter_lines(curbs, layers)})
    out = ["0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1009", "0", "ENDSEC",
           "0", "SECTION", "2", "TABLES", "0", "TABLE", "2", "LAYER", "70", str(len(used))]
    for layer in used:
        out += ["0", "LAYER", "2", layer, "70", "0", "62", str(LAYER_COLORS.get(layer, 7)),
                "6", "CONTINUOUS"]
    out += ["0", "ENDTAB", "0", "ENDSEC", "0", "SECTION", "2", "ENTITIES"]
    for _, layer, curb, pts in _iter_lines(curbs, layers):
        closed = curb.closed and np.allclose(pts[0], pts[-1])
        if closed:
            pts = pts[:-1]
        out += ["0", "POLYLINE", "8", layer, "66", "1", "10", "0.0", "20", "0.0", "30", "0.0",
                "70", str(8 | (1 if closed else 0))]
        for x, y, z in pts:
            out += ["0", "VERTEX", "8", layer, "10", f"{x:.4f}", "20", f"{y:.4f}",
                    "30", f"{z:.4f}", "70", "32"]
        out += ["0", "SEQEND", "8", layer]
    out += ["0", "ENDSEC", "0", "EOF"]
    Path(path).write_text("\n".join(out) + "\n")


def write_geojson(path, curbs, layers=("CURB_TOP", "CURB_FLOWLINE")):
    feats = []
    for i, layer, curb, pts in _iter_lines(curbs, layers):
        feats.append({
            "type": "Feature",
            "properties": {"curb_id": i, "layer": layer, "length_m": round(curb.length, 3),
                           "mean_height_m": round(curb.mean_height, 3), "closed": curb.closed},
            "geometry": {"type": "LineString",
                         "coordinates": [[round(float(c), 4) for c in p] for p in pts]},
        })
    Path(path).write_text(json.dumps({"type": "FeatureCollection", "features": feats}, indent=1))


def write_csv(path, curbs, layers=("CURB_TOP", "CURB_FLOWLINE")):
    rows = ["curb_id,layer,vertex,x,y,z"]
    for i, layer, _, pts in _iter_lines(curbs, layers):
        rows += [f"{i},{layer},{j},{x:.4f},{y:.4f},{z:.4f}" for j, (x, y, z) in enumerate(pts)]
    Path(path).write_text("\n".join(rows) + "\n")


def write_lines(path, curbs, layers=("CURB_TOP", "CURB_FLOWLINE")):
    """Write by extension: .dxf, .geojson/.json or .csv."""
    ext = Path(path).suffix.lower()
    if ext == ".dxf":
        write_dxf(path, curbs, layers)
    elif ext in (".geojson", ".json"):
        write_geojson(path, curbs, layers)
    elif ext == ".csv":
        write_csv(path, curbs, layers)
    else:
        raise ValueError(f"unsupported output format: {ext} (use .dxf, .geojson or .csv)")
