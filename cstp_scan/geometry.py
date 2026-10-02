"""Polyline helpers: cleaning, smoothing and simplification."""

from __future__ import annotations

import numpy as np


def polyline_length(pts: np.ndarray) -> float:
    if len(pts) < 2:
        return 0.0
    return float(np.linalg.norm(np.diff(pts[:, :2], axis=0), axis=1).sum())


def remove_spikes(pts: np.ndarray, max_dev: float) -> np.ndarray:
    """Drop interior vertices that deviate more than ``max_dev`` (in XY) from
    the chord joining their neighbours. Repeats until stable."""
    pts = np.asarray(pts, dtype=float)
    while len(pts) > 2:
        a, b, c = pts[:-2, :2], pts[1:-1, :2], pts[2:, :2]
        ac = c - a
        L = np.linalg.norm(ac, axis=1)
        L[L == 0] = 1e-12
        dev = np.abs(ac[:, 0] * (b - a)[:, 1] - ac[:, 1] * (b - a)[:, 0]) / L
        bad = np.where(dev > max_dev)[0]
        if len(bad) == 0:
            break
        # remove only the worst one per pass so that neighbours are re-evaluated
        worst = bad[np.argmax(dev[bad])] + 1
        pts = np.delete(pts, worst, axis=0)
    return pts


def smooth(pts: np.ndarray, window: int = 3) -> np.ndarray:
    """Moving-average smoothing that keeps the end points fixed."""
    pts = np.asarray(pts, dtype=float)
    if window < 2 or len(pts) <= 2:
        return pts.copy()
    half = window // 2
    out = pts.copy()
    for i in range(1, len(pts) - 1):
        lo, hi = max(0, i - half), min(len(pts), i + half + 1)
        out[i] = pts[lo:hi].mean(axis=0)
    return out


def simplify(pts: np.ndarray, tol: float) -> np.ndarray:
    """Douglas-Peucker simplification in 3D."""
    pts = np.asarray(pts, dtype=float)
    if tol <= 0 or len(pts) <= 2:
        return pts.copy()
    keep = np.zeros(len(pts), dtype=bool)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        if j <= i + 1:
            continue
        a, b = pts[i], pts[j]
        ab = b - a
        L2 = float(ab @ ab)
        seg = pts[i + 1 : j]
        if L2 == 0:
            d = np.linalg.norm(seg - a, axis=1)
        else:
            t = np.clip((seg - a) @ ab / L2, 0.0, 1.0)
            d = np.linalg.norm(seg - (a + t[:, None] * ab), axis=1)
        k = int(np.argmax(d))
        if d[k] > tol:
            m = i + 1 + k
            keep[m] = True
            stack.append((i, m))
            stack.append((m, j))
    return pts[keep]


def principal_direction(xy: np.ndarray, reference: np.ndarray) -> np.ndarray:
    """Unit direction of the best-fit line through ``xy`` oriented along ``reference``."""
    c = xy - xy.mean(axis=0)
    _, _, vt = np.linalg.svd(c, full_matrices=False)
    d = vt[0]
    if d @ reference < 0:
        d = -d
    return d / np.linalg.norm(d)
