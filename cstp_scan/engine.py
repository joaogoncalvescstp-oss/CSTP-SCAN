"""JSON-lines tracing server used by the CAD plugins (AutoCAD / Civil 3D).

The plugin starts ``cstp-scan serve`` (or the packaged ``cstp-engine.exe``)
once and keeps it running, so the point cloud is loaded and indexed only once.
Each request is one JSON object per line on stdin; each response is one JSON
object per line on stdout. Log messages go to stderr.

Requests::

    {"cmd": "load",  "path": "C:/scan/site.las", "classes": [2]}
    {"cmd": "trace", "seeds": [[x, y], ...], "guided": false, "params": {...}}
    {"cmd": "auto",  "bbox": [xmin, ymin, xmax, ymax], "params": {...}}
    {"cmd": "ping"}
    {"cmd": "quit"}

``params`` are optional :class:`TraceParams` overrides (e.g. ``min_height``).
Responses always carry ``"ok"``; failures carry ``"error"``. ``trace`` and
``auto`` answer with ``"curbs"``: a list of
``{"lines": {"CURB_TOP": [[x, y, z], ...], "CURB_FLOWLINE": ..., "CURB_FACE": ...},
"length": m, "mean_height": m, "closed": bool}``.
If the request has an ``"id"`` it is echoed back.
"""

from __future__ import annotations

import dataclasses
import json
import sys
import time

import numpy as np

from .curb import CurbTracer, TraceParams, auto_detect_curbs
from .io import read_points

_PARAM_NAMES = {f.name for f in dataclasses.fields(TraceParams)}


def _log(msg):
    print(f"[cstp-engine] {msg}", file=sys.stderr, flush=True)


def _params(d):
    d = d or {}
    unknown = set(d) - _PARAM_NAMES
    if unknown:
        raise ValueError(f"unknown parameter(s): {', '.join(sorted(unknown))}")
    return TraceParams(**d)


def _curb_json(c):
    return {
        "lines": {k: np.round(v, 4).tolist() for k, v in c.lines().items()},
        "length": round(c.length, 3),
        "mean_height": round(c.mean_height, 4),
        "closed": bool(c.closed),
        "bridged_gaps": int(c.bridged_gaps),
    }


class Engine:
    def __init__(self):
        self.tracer: CurbTracer | None = None
        self.source = None

    def handle(self, req: dict) -> dict:
        cmd = req.get("cmd")
        if cmd == "ping":
            return {"ok": True, "loaded": self.source}
        if cmd == "load":
            return self._load(req)
        if cmd in ("trace", "auto"):
            if self.tracer is None:
                raise RuntimeError("no point cloud loaded (send a 'load' request first)")
            self.tracer.p = _params(req.get("params"))
            return self._trace(req) if cmd == "trace" else self._auto(req)
        raise ValueError(f"unknown command: {cmd!r}")

    def _load(self, req):
        path, classes = req["path"], req.get("classes") or None
        key = (path, tuple(classes) if classes else None)
        if self.source != key:
            t = time.time()
            pts = read_points(path, classes)
            if len(pts) == 0:
                raise ValueError("the point cloud is empty (check the classification filter)")
            self.tracer = CurbTracer(pts)
            self.source = key
            _log(f"loaded {len(pts):,} points from {path} in {time.time() - t:.1f}s")
        xy = self.tracer.xy
        lo, hi = xy.min(axis=0), xy.max(axis=0)
        return {"ok": True, "points": int(len(xy)),
                "bounds": [float(lo[0]), float(lo[1]), float(hi[0]), float(hi[1])]}

    def _trace(self, req):
        seeds = [np.asarray(s, dtype=float)[:2] for s in req.get("seeds", [])]
        if not seeds:
            raise ValueError("no seed points")
        if req.get("guided") and len(seeds) > 1:
            curbs = [self.tracer.trace_guided(seeds)]
        else:
            curbs = [self.tracer.trace(s) for s in seeds]
        found = [c for c in curbs if c is not None]
        return {"ok": True, "curbs": [_curb_json(c) for c in found],
                "missed": len(curbs) - len(found)}

    def _auto(self, req):
        tracer = self.tracer
        bbox = req.get("bbox")
        if bbox:
            x0, y0, x1, y1 = bbox
            m = tracer.p.search_width
            xy = tracer.xy
            sel = ((xy[:, 0] >= min(x0, x1) - m) & (xy[:, 0] <= max(x0, x1) + m)
                   & (xy[:, 1] >= min(y0, y1) - m) & (xy[:, 1] <= max(y0, y1) + m))
            if sel.sum() < 100:
                return {"ok": True, "curbs": []}
            tracer = CurbTracer(tracer.xyz[sel], tracer.p)
        curbs = auto_detect_curbs(tracer, min_length=float(req.get("min_length", 3.0)))
        return {"ok": True, "curbs": [_curb_json(c) for c in curbs]}


def serve(stdin=None, stdout=None):
    stdin = stdin or sys.stdin
    stdout = stdout or sys.stdout
    engine = Engine()
    _log("ready")
    for line in stdin:
        line = line.strip()
        if not line:
            continue
        rid = None
        try:
            req = json.loads(line)
            rid = req.get("id")
            if req.get("cmd") == "quit":
                resp = {"ok": True}
                if rid is not None:
                    resp["id"] = rid
                stdout.write(json.dumps(resp) + "\n")
                stdout.flush()
                break
            resp = engine.handle(req)
        except Exception as e:  # report every failure to the plugin, keep serving
            resp = {"ok": False, "error": f"{type(e).__name__}: {e}"}
        if rid is not None:
            resp["id"] = rid
        stdout.write(json.dumps(resp) + "\n")
        stdout.flush()
    return 0


if __name__ == "__main__":
    sys.exit(serve())
