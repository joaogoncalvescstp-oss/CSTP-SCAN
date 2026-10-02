"""Synthetic street scene for demos and tests.

A road ~8 m wide between two curved curbs (15 cm high) with sidewalks, a
parked "car" standing on the road and a hole in the data (occlusion).
"""

from __future__ import annotations

import numpy as np

CURB_HEIGHT = 0.15
ROAD_WIDTH = 8.0


def curb_y(x):
    """Y of the near (lower) curb face along the street."""
    return 1.5 * np.sin(x / 9.0)


def make_street(length=40.0, density=150, noise=0.005, seed=0, car=True, hole=True):
    rng = np.random.default_rng(seed)
    y0, y1 = -ROAD_WIDTH / 2 - 4, ROAD_WIDTH / 2 + 6
    n = int(length * (y1 - y0) * density)
    x = rng.uniform(0, length, n)
    y = rng.uniform(y0, y1, n)
    yc1 = curb_y(x) - ROAD_WIDTH / 2  # curb 1: sidewalk on -y side
    yc2 = curb_y(x) + ROAD_WIDTH / 2  # curb 2: sidewalk on +y side
    base = 0.01 * x  # longitudinal grade
    z = base + 0.02 * np.abs(y - curb_y(x)) / (ROAD_WIDTH / 2)  # road crown

    def step(dist):  # 0 on road side, CURB_HEIGHT past a 3 cm sloped face
        return CURB_HEIGHT * np.clip(dist / 0.03, 0, 1)

    d1 = yc1 - y  # > 0 on sidewalk 1
    d2 = y - yc2  # > 0 on sidewalk 2
    z = np.where(d1 > 0, base + 0.02 + step(d1) + 0.01 * d1, z)
    z = np.where(d2 > 0, base + 0.02 + step(d2) + 0.01 * d2, z)
    pts = np.column_stack([x, y, z + rng.normal(0, noise, n)])

    if hole:  # occlusion: no data in a 1.5 m stretch across curb 2
        m = (pts[:, 0] > 24) & (pts[:, 0] < 25.5) & (pts[:, 1] > 1)
        pts = pts[~m]
    if car:  # a box on the road next to curb 1 (points on its top and sides)
        cx, cy = 12.0, curb_y(12.0) - ROAD_WIDTH / 2 + 1.2
        k = 6000
        bx = rng.uniform(cx - 2.2, cx + 2.2, k)
        by = rng.uniform(cy - 0.5, cy + 0.9, k)
        bz = 0.01 * cx + rng.uniform(0.3, 1.5, k)
        under = (np.abs(pts[:, 0] - cx) < 2.2) & (pts[:, 1] > cy - 0.5) & (pts[:, 1] < cy + 0.9)
        pts = np.vstack([pts[~under], np.column_stack([bx, by, bz])])
    return pts


def truth_faces(x):
    """Ground truth curb face (mid-slope) XY for both curbs at the given x values."""
    x = np.asarray(x, dtype=float)
    c = curb_y(x)
    return (np.column_stack([x, c - ROAD_WIDTH / 2 - 0.015]),
            np.column_stack([x, c + ROAD_WIDTH / 2 + 0.015]))


def make_corner(radius=5.0, size=30.0, density=200, noise=0.005, seed=0):
    """Street corner: a sidewalk block (x > 0, y > 0) whose curb wraps around
    a curb return of the given radius. Returns (points, signed_distance_fn),
    where the function gives the distance of XY points from the curb line
    (positive on the sidewalk)."""
    rng = np.random.default_rng(seed)
    n = int(size * size * density)
    xy = rng.uniform(-size / 3, 2 * size / 3, (n, 2))

    def dist(p):
        p = np.atleast_2d(p)
        q = p - radius
        in_arc = (q[:, 0] < 0) & (q[:, 1] < 0)
        return np.where(in_arc, radius - np.hypot(q[:, 0], q[:, 1]), np.minimum(p[:, 0], p[:, 1]))

    z = CURB_HEIGHT * np.clip(dist(xy) / 0.03, 0, 1) + rng.normal(0, noise, n)
    return np.column_stack([xy, z]), dist
