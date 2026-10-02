"""Command line interface.

    cstp-scan trace  cloud.las --seed 512.3,880.1 -o curbs.dxf
    cstp-scan trace  cloud.las --seed 1,2 --seed 30,4 --seed 60,1 --guided -o curb.dxf
    cstp-scan auto   cloud.las -o curbs.dxf
    cstp-scan pick   cloud.las -o curbs.dxf        (interactive: click on curbs)
    cstp-scan demo   -o demo_out                   (synthetic street, end to end)
    cstp-scan serve                                (engine for the AutoCAD plugin)
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np

from .curb import CurbTracer, TraceParams, auto_detect_curbs
from .io import read_points, write_lines

LAYER_ALIASES = {"top": "CURB_TOP", "flowline": "CURB_FLOWLINE", "bottom": "CURB_FLOWLINE",
                 "face": "CURB_FACE"}


def _params(a) -> TraceParams:
    return TraceParams(step=a.step, search_width=a.width, min_height=a.min_height,
                       max_height=a.max_height, max_gap=a.max_gap,
                       simplify_tolerance=a.simplify)


def _layers(a):
    out = []
    for name in a.layers.split(","):
        name = name.strip().lower()
        if name not in LAYER_ALIASES:
            raise SystemExit(f"unknown layer '{name}' (use top, flowline, face)")
        out.append(LAYER_ALIASES[name])
    return tuple(out)


def _seed(text):
    try:
        x, y = (float(v) for v in text.split(",")[:2])
    except ValueError:
        raise argparse.ArgumentTypeError(f"seed must be X,Y (got '{text}')")
    return np.array([x, y])


def _report(curbs):
    for i, c in enumerate(curbs):
        print(f"  curb {i}: length {c.length:7.2f} m, mean height {c.mean_height * 100:5.1f} cm, "
              f"{len(c.top)} top / {len(c.bottom)} flowline vertices"
              + (", closed" if c.closed else "")
              + (f", {c.bridged_gaps} gap(s) bridged" if c.bridged_gaps else ""))


def _save(curbs, a):
    if not curbs:
        print("no curbs traced - nothing written", file=sys.stderr)
        return 1
    for out in a.output:
        write_lines(out, curbs, _layers(a))
        print(f"wrote {out}")
    if a.preview:
        from .viewer import save_preview
        save_preview(a.points, curbs, a.preview)
        print(f"wrote {a.preview}")
    return 0


def cmd_trace(a):
    a.points = read_points(a.cloud, a.classes)
    print(f"loaded {len(a.points):,} points")
    tracer = CurbTracer(a.points, _params(a))
    if a.guided:
        lines = [tracer.trace_guided(a.seed)]
    else:
        lines = []
        for s in a.seed:
            ln = tracer.trace(s)
            if ln is None:
                print(f"  no curb found near seed {s[0]:.3f},{s[1]:.3f}", file=sys.stderr)
            lines.append(ln)
    curbs = [c for c in lines if c is not None]
    _report(curbs)
    return _save(curbs, a)


def cmd_auto(a):
    a.points = read_points(a.cloud, a.classes)
    print(f"loaded {len(a.points):,} points")
    curbs = auto_detect_curbs(a.points, _params(a), min_length=a.min_length)
    print(f"found {len(curbs)} curb(s)")
    _report(curbs)
    return _save(curbs, a)


def cmd_pick(a):
    from .viewer import PickViewer
    a.points = read_points(a.cloud, a.classes)
    print(f"loaded {len(a.points):,} points")
    viewer = PickViewer(a.points, _params(a), outputs=a.output, layers=_layers(a))
    viewer.run()
    return 0


def cmd_demo(a):
    from .synthetic import make_street
    out = Path(a.output_dir)
    out.mkdir(parents=True, exist_ok=True)
    a.points = make_street()
    np.savetxt(out / "street.xyz", a.points, fmt="%.4f")
    print(f"wrote synthetic cloud {out / 'street.xyz'} ({len(a.points):,} points)")
    curbs = auto_detect_curbs(a.points, TraceParams())
    _report(curbs)
    a.output = [str(out / "curbs.dxf"), str(out / "curbs.geojson")]
    a.preview = str(out / "curbs.png")
    a.layers = "top,flowline"
    return _save(curbs, a)


def build_parser():
    ap = argparse.ArgumentParser(prog="cstp-scan", description="Point cloud curb tracing")
    sub = ap.add_subparsers(dest="cmd", required=True)

    def common(p, needs_output=True):
        p.add_argument("cloud", help="point cloud (.las .laz .ply .xyz .txt .csv .pts .npy)")
        p.add_argument("-o", "--output", action="append", required=needs_output, default=None,
                       help="output linework (.dxf .geojson .csv); repeat for several")
        p.add_argument("--layers", default="top,flowline",
                       help="lines to export: top, flowline, face (default top,flowline)")
        p.add_argument("--preview", help="also save a PNG plan view with the traced lines")
        p.add_argument("--classes", type=lambda v: [int(c) for c in v.split(",")],
                       help="LAS only: use just these classification codes, e.g. 2 (ground) "
                            "or 2,11 (ground, road surface)")
        g = p.add_argument_group("tracing parameters")
        g.add_argument("--step", type=float, default=0.5, help="step along the curb, m (0.5)")
        g.add_argument("--width", type=float, default=2.0, help="search width across, m (2.0)")
        g.add_argument("--min-height", type=float, default=0.05, help="min curb height, m (0.05)")
        g.add_argument("--max-height", type=float, default=0.35, help="max curb height, m (0.35)")
        g.add_argument("--max-gap", type=int, default=6,
                       help="missed steps to bridge across occlusions (6)")
        g.add_argument("--simplify", type=float, default=0.02,
                       help="Douglas-Peucker tolerance, m (0.02, 0 = keep all vertices)")

    p = sub.add_parser("trace", help="trace curbs from seed points")
    common(p)
    p.add_argument("--seed", type=_seed, action="append", required=True,
                   help="X,Y of a point on/near the curb; repeat for several curbs")
    p.add_argument("--guided", action="store_true",
                   help="treat all seeds as points along ONE curb, traced in order")
    p.set_defaults(func=cmd_trace)

    p = sub.add_parser("auto", help="detect and trace all curbs automatically")
    common(p)
    p.add_argument("--min-length", type=float, default=3.0, help="drop shorter curbs, m (3.0)")
    p.set_defaults(func=cmd_auto)

    p = sub.add_parser("pick", help="interactive: click seed points in a plan view")
    common(p, needs_output=False)
    p.set_defaults(func=cmd_pick)

    p = sub.add_parser("demo", help="run on a synthetic street and write example outputs")
    p.add_argument("-o", "--output-dir", default="demo_out")
    p.set_defaults(func=cmd_demo)

    p = sub.add_parser("serve", help="JSON-lines tracing server for the AutoCAD/Civil 3D plugin")
    p.set_defaults(func=lambda a: __import__("cstp_scan.engine", fromlist=["serve"]).serve())
    return ap


def main(argv=None):
    a = build_parser().parse_args(argv)
    if getattr(a, "output", None) is None and a.cmd == "pick":
        a.output = ["curbs.dxf"]
    return a.func(a)


if __name__ == "__main__":
    sys.exit(main())
