"""Curb tracing on point clouds.

How it works
------------
A curb shows up in a point cloud as a short vertical step (typically
5-30 cm) between two fairly flat surfaces: the road and the sidewalk.

Starting from a seed point the tracer repeatedly:

1. Cuts a thin cross-section slice perpendicular to the current travel
   direction (``slice_length`` along x ``search_width`` across).
2. Bins the slice into a 1D elevation profile using a low percentile of z in
   each bin (this ignores cars, vegetation and other things standing on the
   ground).
3. Finds the curb step in the profile: the position with the largest height
   change between two flat windows, within ``min_height``..``max_height``,
   on the same side as at the seed, preferring positions near the predicted
   location.
4. Records the curb face, the top-of-curb edge and the flowline (bottom)
   edge, re-estimates the travel direction from the recent points and steps
   forward.

Occlusions (parked cars, missing data) are bridged by extrapolating along
the current direction for up to ``max_gap`` steps. Tracing stops at the end
of the curb, when the line closes on itself, or at ``max_length``.
"""

from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np
from numpy.lib.stride_tricks import sliding_window_view
from scipy.spatial import cKDTree

from . import geometry


@dataclass
class TraceParams:
    step: float = 0.5               # advance per iteration (m)
    slice_length: float = 0.5       # slice thickness along the curb (m)
    search_width: float = 2.0       # slice width across the curb (m)
    bin_size: float = 0.05          # profile bin size (m)
    percentile: float = 20.0        # z percentile per bin (low = ignore objects)
    min_bin_points: int = 1
    min_height: float = 0.05        # smallest accepted curb height (m)
    max_height: float = 0.35        # largest accepted curb height (m)
    level_window: float = 0.25      # flat window each side of the face (m)
    face_gap: float = 0.05          # skip this much each side of the face (m)
    max_roughness: float = 0.04     # max std-dev of a "flat" window (m)
    min_coverage: float = 0.3       # min points in each flat window vs. slice average
    z_window: float = 1.5           # ignore points this far from the curb z (m)
    max_gap: int = 6                # missed steps bridged before stopping
    max_turn_deg: float = 35.0      # max direction change per step
    max_z_jump: float = 0.10        # max change of curb elevation per step (m)
    direction_history: int = 6      # points used to estimate direction
    max_length: float = 5000.0      # safety stop (m)
    # post-processing
    spike_tolerance: float = 0.15   # drop vertices off-line by more (m)
    smooth_window: int = 3
    simplify_tolerance: float = 0.02  # Douglas-Peucker tolerance (m, 0 = off)


@dataclass
class _Detection:
    center: np.ndarray      # profile centre (xy)
    n: np.ndarray           # profile axis (unit, left normal of travel dir)
    s_face: float
    s_top: float
    s_bottom: float
    z_top: float
    z_bottom: float
    dz: float               # signed height (positive = high side towards +n)
    score: float

    @property
    def face_xy(self) -> np.ndarray:
        return self.center + self.s_face * self.n

    def xyz(self, which: str) -> np.ndarray:
        if which == "top":
            xy, z = self.center + self.s_top * self.n, self.z_top
        elif which == "bottom":
            xy, z = self.center + self.s_bottom * self.n, self.z_bottom
        else:
            xy, z = self.face_xy, 0.5 * (self.z_top + self.z_bottom)
        return np.array([xy[0], xy[1], z])


@dataclass
class CurbLine:
    """Linework generated for one traced curb."""

    top: np.ndarray        # (N, 3) top-of-curb edge
    bottom: np.ndarray     # (N, 3) flowline / bottom-of-curb edge
    face: np.ndarray       # (N, 3) curb face centre line
    heights: np.ndarray    # (N,) curb height at each raw detection
    closed: bool = False
    bridged_gaps: int = 0
    meta: dict = field(default_factory=dict)

    @property
    def length(self) -> float:
        return geometry.polyline_length(self.face)

    @property
    def mean_height(self) -> float:
        return float(np.mean(self.heights)) if len(self.heights) else 0.0

    def lines(self) -> dict[str, np.ndarray]:
        return {"CURB_TOP": self.top, "CURB_FLOWLINE": self.bottom, "CURB_FACE": self.face}


class CurbTracer:
    """Traces curbs through a point cloud from seed points."""

    def __init__(self, points: np.ndarray, params: TraceParams | None = None):
        pts = np.asarray(points, dtype=float)
        if pts.ndim != 2 or pts.shape[1] < 3:
            raise ValueError("points must be an (N, 3) array")
        self.xyz = pts[:, :3]
        self.xy = self.xyz[:, :2]
        self.z = self.xyz[:, 2]
        self.p = params or TraceParams()
        self.tree = cKDTree(self.xy)

    # ------------------------------------------------------------------ profile
    def _profile(self, center, d, sign=0, z_ref=None, lateral_sigma=None):
        """Detect the curb step in the cross-section at ``center`` (travel dir ``d``)."""
        p = self.p
        n = np.array([-d[1], d[0]])
        half_w, half_l = p.search_width / 2, p.slice_length / 2
        idx = self.tree.query_ball_point(center, np.hypot(half_w, half_l))
        if len(idx) < 10:
            return None
        idx = np.asarray(idx)
        rel = self.xy[idx] - center
        t, s, z = rel @ d, rel @ n, self.z[idx]
        m = (np.abs(t) <= half_l) & (np.abs(s) < half_w)
        if z_ref is not None:
            m &= np.abs(z - z_ref) <= p.z_window
        s, z = s[m], z[m]
        nb = int(round(p.search_width / p.bin_size))
        if len(s) < nb:
            return None

        bi = np.clip(((s + half_w) / p.bin_size).astype(int), 0, nb - 1)
        order = np.lexsort((z, bi))
        bi_s, z_s = bi[order], z[order]
        counts = np.bincount(bi_s, minlength=nb)
        starts = np.concatenate(([0], np.cumsum(counts)[:-1]))
        valid = counts >= p.min_bin_points
        if valid.sum() < 0.5 * nb:
            return None
        zb = np.full(nb, np.nan)
        pick = starts[valid] + np.floor(p.percentile / 100.0 * (counts[valid] - 1)).astype(int)
        zb[valid] = z_s[pick]
        centers = -half_w + (np.arange(nb) + 0.5) * p.bin_size
        zb = np.interp(centers, centers[valid], zb[valid])

        k = max(2, int(round(p.level_window / p.bin_size)))
        g = max(1, int(round(p.face_gap / p.bin_size)))
        win = sliding_window_view(zb, k)            # win[j] = zb[j:j+k]
        # point count per window relative to the slice's average density: rejects
        # windows lying over voids (occlusion shadows) whose z is only interpolated
        cwin = sliding_window_view(counts, k).sum(axis=1) / max(counts.mean() * k, 1e-9)
        # boundary i sits between bins i-1 and i; left window ends at i-g, right starts at i+g
        i = np.arange(k + g, nb - k - g + 1)
        if len(i) == 0:
            return None
        left, right = win[i - g - k], win[i + g]
        lv, rv = np.median(left, axis=1), np.median(right, axis=1)
        dz = rv - lv
        rough = np.maximum(left.std(axis=1), right.std(axis=1))
        coverage = np.minimum(cwin[i - g - k], cwin[i + g])
        s_i = -half_w + i * p.bin_size
        ok = (
            (np.abs(dz) >= p.min_height)
            & (np.abs(dz) <= p.max_height)
            & (rough <= p.max_roughness)
            & (coverage >= p.min_coverage)
            # the low side of a curb is the road: it must be (near) the lowest
            # surface in the slice. Rejects steps on cars, walls, vegetation...
            & (np.minimum(lv, rv) - np.percentile(zb, 5) <= p.max_height)
        )
        if sign:
            ok &= np.sign(dz) == sign
        if not ok.any():
            return None
        sigma = lateral_sigma or p.search_width / 4
        score = np.abs(dz) / (rough + 0.01) * np.exp(-0.5 * (s_i / sigma) ** 2)
        score[~ok] = -1
        b = int(np.argmax(score))
        bi0, dzb = i[b], dz[b]
        low, high = min(lv[b], rv[b]), max(lv[b], rv[b])

        # refine face: where the profile crosses the mid level near the boundary
        mid = 0.5 * (low + high)
        s_face = s_i[b]
        lo_j, hi_j = max(0, bi0 - g - k // 2), min(nb - 1, bi0 + g + k // 2)
        sgn = np.sign(zb[lo_j:hi_j + 1] - mid)
        for j in range(lo_j, hi_j):
            if sgn[j - lo_j] != sgn[j + 1 - lo_j] and sgn[j - lo_j] != 0:
                z0, z1 = zb[j], zb[j + 1]
                f = (mid - z0) / (z1 - z0) if z1 != z0 else 0.5
                s_face = centers[j] + f * p.bin_size
                break

        # walk from the face to the low (bottom) and high (top) edges
        tol = max(0.01, 0.2 * abs(dzb))
        jf = int(np.clip((s_face + half_w) / p.bin_size, 0, nb - 1))
        hi_step = 1 if dzb > 0 else -1
        reach = g + k  # never look past the flat windows used for the levels

        def edge(level, direction):
            for m in range(reach + 1):
                j = jf + direction * m
                if not 0 <= j < nb:
                    break
                if abs(zb[j] - level) <= tol:
                    return centers[j]
            return s_face + direction * (g + 0.5) * p.bin_size

        return _Detection(
            center=np.asarray(center, dtype=float), n=n,
            s_face=float(s_face), s_top=float(edge(high, hi_step)),
            s_bottom=float(edge(low, -hi_step)),
            z_top=float(high), z_bottom=float(low), dz=float(dzb), score=float(score[b]),
        )

    def _best_direction(self, seed):
        """Try several orientations at the seed and keep the strongest curb response."""
        best = None
        for ang in np.radians(np.arange(0, 180, 10)):
            d = np.array([np.cos(ang), np.sin(ang)])
            det = self._profile(seed, d)
            if det is not None and (best is None or det.score > best[1].score):
                best = (d, det)
        return best

    # --------------------------------------------------------------------- walk
    def _walk(self, start: _Detection, d, sign, target=None, stop_tree=None, stop_radius=0.0):
        p = self.p
        out: list[_Detection] = []
        hist = [start.face_xy]
        last = start.face_xy
        cursor = last + d * p.step
        misses = gaps = 0
        travelled = 0.0
        closed = False
        z_ref = 0.5 * (start.z_top + start.z_bottom)
        max_turn = np.radians(p.max_turn_deg)
        t_dir = None if target is None else (target - last) / max(np.linalg.norm(target - last), 1e-9)

        while travelled < p.max_length:
            det = self._profile(cursor, d, sign, z_ref)
            accepted = False
            if det is not None:
                c = det.face_xy
                v = c - last
                dist = np.linalg.norm(v)
                z_ok = abs(0.5 * (det.z_top + det.z_bottom) - z_ref) <= p.max_z_jump * (misses + 1)
                if dist > 1e-6 and z_ok:
                    turn = np.arccos(np.clip((v / dist) @ d, -1, 1))
                    # after a gap allow a sideways shift, otherwise limit turning
                    if turn <= max_turn or abs(det.s_face) <= 0.15 * (misses + 1):
                        accepted = True
            if accepted and t_dir is not None and (c - target) @ t_dir > 0.5 * p.step:
                break  # guided: don't run past the next seed
            if accepted:
                if misses:
                    gaps += 1
                out.append(det)
                travelled += dist
                last = c
                hist.append(c)
                z_ref = 0.5 * (det.z_top + det.z_bottom)
                if len(hist) >= 3:
                    nd = geometry.principal_direction(np.array(hist[-p.direction_history:]), d)
                    ang = np.arccos(np.clip(nd @ d, -1, 1))
                    if ang > max_turn:  # rotate only part of the way
                        f = max_turn / ang
                        nd = d * (1 - f) + nd * f
                        nd /= np.linalg.norm(nd)
                    d = nd
                misses = 0
                cursor = last + d * p.step
                if len(out) >= 8 and np.linalg.norm(c - start.face_xy) < 1.5 * p.step:
                    closed = True
                    break
                if stop_tree is not None and len(out) >= 2 and stop_tree.query(c)[0] < stop_radius:
                    break
            else:
                misses += 1
                if misses > p.max_gap:
                    break
                cursor = cursor + d * p.step
                travelled += p.step
            if t_dir is not None and min((target - last) @ t_dir, (target - cursor) @ t_dir) <= 0:
                break
        return out, closed, gaps

    # -------------------------------------------------------------------- public
    def detect_at(self, seed, direction=None):
        """Detect the curb at ``seed``; returns (direction, detection) or None."""
        seed = np.asarray(seed, dtype=float)[:2]
        if direction is None:
            return self._best_direction(seed)
        d = np.asarray(direction, dtype=float)[:2]
        d = d / np.linalg.norm(d)
        det = self._profile(seed, d)
        return None if det is None else (d, det)

    def trace(self, seed, direction=None, both_ways=True, stop_tree=None, stop_radius=0.0):
        """Trace a curb from a single seed point. Returns a :class:`CurbLine` or None."""
        found = self.detect_at(seed, direction)
        if found is None:
            return None
        d, start = found
        sign = int(np.sign(start.dz))
        # re-centre on the detected face so the walk starts on the curb
        d, start = self._recentre(start, d, sign)
        fwd, closed, g1 = self._walk(start, d, sign, stop_tree=stop_tree, stop_radius=stop_radius)
        bwd, g2 = [], 0
        if both_ways and not closed:
            bwd, _, g2 = self._walk(start, -d, -sign, stop_tree=stop_tree, stop_radius=stop_radius)
        dets = bwd[::-1] + [start] + fwd
        return self._build(dets, closed, g1 + g2)

    def trace_guided(self, seeds):
        """Trace a curb following an ordered list of seed points (picked along the curb).

        The tracer follows the curb from each seed towards the next one, so
        clicking a few points along a long or complex curb keeps it on track.
        """
        seeds = [np.asarray(s, dtype=float)[:2] for s in seeds]
        if len(seeds) == 1:
            return self.trace(seeds[0])
        dets: list[_Detection] = []
        gaps = 0
        high_side = None  # unit vector pointing to the high (sidewalk) side
        for a, b in zip(seeds[:-1], seeds[1:]):
            d = (b - a) / np.linalg.norm(b - a)
            n = np.array([-d[1], d[0]])
            if high_side is None:
                start = self._profile(a, d)
                if start is None:
                    raise ValueError(f"no curb found near seed {a.tolist()}")
                sign = int(np.sign(start.dz))
                d, start = self._recentre(start, d, sign)
                dets.append(start)
            else:
                sign = int(np.sign(high_side @ n)) or 1
                start = self._profile(a, d, sign) or dets[-1]
                if start is not dets[-1]:
                    dets.append(start)
            high_side = sign * start.n
            seg, _, g = self._walk(start, d, sign, target=b)
            dets.extend(seg)
            gaps += g
        return self._build(dets, False, gaps)

    def _recentre(self, det, d, sign):
        """Refine the travel direction at the start: detect the curb half a step
        ahead and behind and use the chord between them, then re-detect on the face."""
        h = 0.5 * self.p.step
        for _ in range(3):
            c = det.face_xy
            a, b = self._profile(c - d * h, d, sign), self._profile(c + d * h, d, sign)
            if a is None or b is None:
                break
            v = b.face_xy - a.face_xy
            if np.linalg.norm(v) < 1e-6 or np.arccos(np.clip(v @ d / np.linalg.norm(v), -1, 1)) > np.radians(60):
                break
            d_new = v / np.linalg.norm(v)
            det_new = self._profile(0.5 * (a.face_xy + b.face_xy), d_new, sign)
            if det_new is None:
                break
            converged = d_new @ d > np.cos(np.radians(1))
            d, det = d_new, det_new
            if converged:
                break
        return d, det

    def _build(self, dets, closed, gaps):
        if len(dets) < 2:
            return None
        p = self.p
        raw = {w: np.array([dt.xyz(w) for dt in dets]) for w in ("top", "bottom", "face")}
        heights = np.array([abs(dt.dz) for dt in dets])

        def clean(pts):
            pts = geometry.remove_spikes(pts, p.spike_tolerance)
            pts = geometry.smooth(pts, p.smooth_window)
            pts = geometry.simplify(pts, p.simplify_tolerance)
            if closed and len(pts) > 2:
                pts = np.vstack([pts, pts[:1]])
            return pts

        return CurbLine(
            top=clean(raw["top"]), bottom=clean(raw["bottom"]), face=clean(raw["face"]),
            heights=heights, closed=closed, bridged_gaps=gaps,
            meta={"raw_points": len(dets)},
        )


# ---------------------------------------------------------------------- auto
def auto_detect_curbs(points, params: TraceParams | None = None, cell: float = 0.1,
                      min_length: float = 3.0, max_seeds: int = 400,
                      cover_radius: float = 0.75, join_distance: float = 5.0):
    """Find and trace all curbs in the cloud without manual seeds.

    A low-percentile elevation grid is built, cells with a curb-sized height
    step become candidate seeds (strongest first) and each one not already
    covered by a traced line is traced.
    """
    tracer = points if isinstance(points, CurbTracer) else CurbTracer(points, params)
    p = tracer.p
    xy, z = tracer.xy, tracer.z
    origin = xy.min(axis=0)
    ij = np.floor((xy - origin) / cell).astype(np.int64)
    nx, ny = ij.max(axis=0) + 1
    key = ij[:, 0] * ny + ij[:, 1]
    order = np.lexsort((z, key))
    uk, start, cnt = np.unique(key[order], return_index=True, return_counts=True)
    zg = np.full(nx * ny, np.nan, dtype=np.float32)
    zg[uk] = z[order][start + np.floor(p.percentile / 100 * (cnt - 1)).astype(int)]
    Z = zg.reshape(nx, ny)

    k = max(1, int(round(0.3 / cell)))
    gx = np.full_like(Z, np.nan)
    gy = np.full_like(Z, np.nan)
    gx[k:-k, :] = Z[2 * k:, :] - Z[:-2 * k, :]
    gy[:, k:-k] = Z[:, 2 * k:] - Z[:, :-2 * k]
    mag = np.hypot(gx, gy)
    cand = np.argwhere((mag >= p.min_height) & (mag <= 1.5 * p.max_height))
    cand = cand[np.argsort(-mag[cand[:, 0], cand[:, 1]])]

    lines: list[CurbLine] = []
    covered: list[np.ndarray] = []
    tree = None
    tried = np.zeros_like(Z, dtype=bool)
    r = max(1, int(round(cover_radius / cell)))
    attempts = 0
    for ci, cj in cand:
        if attempts >= max_seeds:
            break
        if tried[ci, cj]:
            continue
        tried[max(0, ci - r):ci + r + 1, max(0, cj - r):cj + r + 1] = True
        seed = origin + (np.array([ci, cj]) + 0.5) * cell
        if tree is not None and tree.query(seed)[0] < cover_radius:
            continue
        attempts += 1
        # the grid gradient is too coarse for orientation; let the tracer search it
        line = tracer.trace(seed, stop_tree=tree, stop_radius=cover_radius)
        if line is None or not _plausible(line, p):
            continue
        lines.append(line)
        covered.append(line.face[:, :2])
        tree = cKDTree(np.vstack([_densify(c, 0.25) for c in covered]))

    lines = _drop_duplicates(_join_lines(lines, join_distance), cover_radius)
    return [ln for ln in lines if ln.length >= min_length]


def _drop_duplicates(lines, radius, frac=0.7):
    """Remove lines lying mostly on top of a longer line."""
    lines = sorted(lines, key=lambda ln: -ln.length)
    kept: list[CurbLine] = []
    for ln in lines:
        pts = _densify(ln.face[:, :2], 0.25)
        if any(np.mean(cKDTree(_densify(k.face[:, :2], 0.25)).query(pts)[0] < radius) >= frac
               for k in kept):
            continue
        kept.append(ln)
    return kept


def _plausible(line: CurbLine, p: TraceParams) -> bool:
    """Quality gate for unattended detections: a real curb gives a steady
    height over several consecutive detections."""
    h = line.heights
    if len(h) < 5 or line.length < 2 * p.step:
        return False
    med = np.median(h)
    return np.mean(np.abs(h - med) > 0.35 * med) <= 0.2


def _densify(pts, spacing):
    """Insert vertices so no segment is longer than ``spacing``."""
    out = [pts[:1]]
    for a, b in zip(pts[:-1], pts[1:]):
        n = max(1, int(np.ceil(np.linalg.norm(b - a) / spacing)))
        out.append(a + (b - a) * (np.arange(1, n + 1) / n)[:, None])
    return np.vstack(out)


def _join_lines(lines, dist):
    """Join lines whose end points touch (pieces of one curb traced from different seeds)."""
    lines = [ln for ln in lines if not ln.closed] + [ln for ln in lines if ln.closed]
    changed = True
    while changed:
        changed = False
        for a in range(len(lines)):
            if lines[a].closed:
                continue
            for b in range(a + 1, len(lines)):
                if lines[b].closed:
                    continue
                joined = _try_join(lines[a], lines[b], dist)
                if joined is not None:
                    lines[a] = joined
                    del lines[b]
                    changed = True
                    break
            if changed:
                break
    return lines


def _end_dir(pts, end, reach=2.0):
    """Unit heading leaving the polyline at ``end`` ('s' or 'e'), over ~``reach`` m."""
    xy = pts[:, :2] if end == "e" else pts[::-1, :2]
    tip = xy[-1]
    far = xy[0]
    for q in xy[-2::-1]:
        far = q
        if np.linalg.norm(tip - q) >= reach:
            break
    v = tip - far
    return v / max(np.linalg.norm(v), 1e-12)


def _try_join(A: CurbLine, B: CurbLine, dist):
    ends = {"s": A.face[0, :2], "e": A.face[-1, :2]}
    bends = {"s": B.face[0, :2], "e": B.face[-1, :2]}
    for ea, pa in ends.items():
        for eb, pb in bends.items():
            if np.linalg.norm(pa - pb) > dist:
                continue
            # the pieces must line up: same heading, and the gap between them
            # continues that heading (no fold or dog-leg)
            da = _end_dir(A.face, ea)
            db = -_end_dir(B.face, eb)
            if da @ db < np.cos(np.radians(30)):
                continue
            gap = pb - pa
            gl = np.linalg.norm(gap)
            if gl > 1.0 and min(gap @ da, gap @ db) < gl * np.cos(np.radians(25)):
                continue

            def cat(x, y):
                xa = x if ea == "e" else x[::-1]
                yb = y if eb == "s" else y[::-1]
                # drop the part of B that overlaps A (behind A's end along its heading)
                keep = (yb[:, :2] - pa) @ da > 0
                if keep.sum() >= 2:
                    yb = yb[keep]
                return np.vstack([xa, yb])

            # the high (sidewalk) side must agree too, otherwise these are two different curbs
            ia, ib = (-1 if ea == "e" else 0), (0 if eb == "s" else -1)
            ha = A.top[ia, :2] - A.bottom[ia, :2]
            hb = B.top[ib, :2] - B.bottom[ib, :2]
            if ha @ hb <= 0:
                continue
            return CurbLine(
                top=cat(A.top, B.top), bottom=cat(A.bottom, B.bottom), face=cat(A.face, B.face),
                heights=np.concatenate([A.heights, B.heights]),
                bridged_gaps=A.bridged_gaps + B.bridged_gaps + 1,
                meta={"raw_points": A.meta.get("raw_points", 0) + B.meta.get("raw_points", 0)},
            )
    return None
