"""Plan-view viewer for picking curb seeds and previewing generated linework.

Controls in ``cstp-scan pick``:

    left click        add a seed point on a curb
    Enter / t         trace the picked seed(s)
                        1 seed  -> follow the curb both ways from it
                        2+ seeds -> follow the curb through the seeds in order
    a                 auto-detect all curbs
    u / Backspace     undo the last seed (or the last curb if no seeds)
    s                 save linework
    close window      saves too, if there are unsaved curbs

Use the toolbar zoom/pan tools to navigate; clicks are ignored while they are active.
"""

from __future__ import annotations

import numpy as np

from .curb import CurbTracer, TraceParams, auto_detect_curbs
from .io import write_lines

MAX_DISPLAY_POINTS = 400_000
STYLE = {"CURB_TOP": dict(color="red", lw=1.6), "CURB_FLOWLINE": dict(color="blue", lw=1.6),
         "CURB_FACE": dict(color="lime", lw=1.0, ls="--")}


def _subsample(points, n=MAX_DISPLAY_POINTS):
    if len(points) <= n:
        return points
    idx = np.random.default_rng(0).choice(len(points), n, replace=False)
    return points[idx]


def _draw_cloud(ax, points):
    p = _subsample(points)
    lo, hi = np.percentile(p[:, 2], [2, 98])
    sc = ax.scatter(p[:, 0], p[:, 1], c=p[:, 2], s=0.3, cmap="viridis", vmin=lo, vmax=hi,
                    linewidths=0, rasterized=True)
    ax.set_aspect("equal")
    return sc


def _draw_curbs(ax, curbs, layers=("CURB_TOP", "CURB_FLOWLINE")):
    arts = []
    for c in curbs:
        for layer, pts in c.lines().items():
            if layer in layers and len(pts) >= 2:
                arts += ax.plot(pts[:, 0], pts[:, 1], **STYLE[layer])
    return arts


def save_preview(points, curbs, path, layers=("CURB_TOP", "CURB_FLOWLINE")):
    import matplotlib
    matplotlib.use("Agg", force=False)
    import matplotlib.pyplot as plt
    from matplotlib.lines import Line2D

    fig, ax = plt.subplots(figsize=(12, 8), dpi=150)
    sc = _draw_cloud(ax, points)
    fig.colorbar(sc, ax=ax, label="elevation (m)", shrink=0.7)
    _draw_curbs(ax, curbs, layers)
    ax.legend(handles=[Line2D([], [], label=lyr, **STYLE[lyr]) for lyr in layers], loc="upper right")
    ax.set_title(f"{len(curbs)} curb(s) traced")
    fig.tight_layout()
    fig.savefig(path)
    plt.close(fig)


class PickViewer:
    def __init__(self, points, params: TraceParams | None = None, outputs=("curbs.dxf",),
                 layers=("CURB_TOP", "CURB_FLOWLINE")):
        self.points = points
        self.tracer = CurbTracer(points, params)
        self.outputs = list(outputs)
        self.layers = layers
        self.seeds: list[np.ndarray] = []
        self.curbs = []
        self.curb_artists: list[list] = []
        self.dirty = False

    def run(self):
        import matplotlib.pyplot as plt

        self.fig, self.ax = plt.subplots(figsize=(13, 9))
        _draw_cloud(self.ax, self.points)
        (self.seed_artist,) = self.ax.plot([], [], "o-", color="orange", ms=7, mfc="none", lw=1)
        self._status("click on a curb to place seeds, Enter = trace, a = auto, s = save")
        self.fig.canvas.mpl_connect("button_press_event", self._on_click)
        self.fig.canvas.mpl_connect("key_press_event", self._on_key)
        self.fig.canvas.mpl_connect("close_event", self._on_close)
        plt.show()

    # ------------------------------------------------------------------ events
    def _status(self, msg):
        self.ax.set_title(msg, fontsize=10)
        print(msg)
        self.fig.canvas.draw_idle()

    def _on_click(self, ev):
        tb = getattr(self.fig.canvas, "toolbar", None)
        if ev.inaxes is not self.ax or ev.button != 1 or (tb is not None and tb.mode):
            return
        self.seeds.append(np.array([ev.xdata, ev.ydata]))
        self._update_seeds()
        self._status(f"{len(self.seeds)} seed(s) - Enter to trace")

    def _on_key(self, ev):
        if ev.key in ("enter", "t"):
            self.trace()
        elif ev.key == "a":
            self.auto()
        elif ev.key in ("u", "backspace"):
            self.undo()
        elif ev.key == "s":
            self.save()

    def _on_close(self, _ev):
        if self.dirty:
            self.save()

    # ----------------------------------------------------------------- actions
    def _update_seeds(self):
        s = np.array(self.seeds) if self.seeds else np.empty((0, 2))
        self.seed_artist.set_data(s[:, 0], s[:, 1])

    def _add(self, curb):
        self.curbs.append(curb)
        self.curb_artists.append(_draw_curbs(self.ax, [curb], self.layers))
        self.dirty = True

    def trace(self):
        if not self.seeds:
            return
        try:
            if len(self.seeds) == 1:
                curb = self.tracer.trace(self.seeds[0])
            else:
                curb = self.tracer.trace_guided(self.seeds)
        except ValueError as e:
            curb, err = None, str(e)
        else:
            err = "no curb found near the seed(s) - try clicking closer to the curb edge"
        self.seeds = []
        self._update_seeds()
        if curb is None:
            self._status(err)
            return
        self._add(curb)
        self._status(f"curb {len(self.curbs)}: {curb.length:.1f} m, "
                     f"height {curb.mean_height * 100:.1f} cm")

    def auto(self):
        self._status("detecting curbs...")
        found = auto_detect_curbs(self.tracer)
        for c in found:
            self._add(c)
        self._status(f"auto: {len(found)} curb(s) found, {len(self.curbs)} total")

    def undo(self):
        if self.seeds:
            self.seeds.pop()
            self._update_seeds()
            self._status(f"{len(self.seeds)} seed(s)")
        elif self.curbs:
            self.curbs.pop()
            for art in self.curb_artists.pop():
                art.remove()
            self.dirty = True
            self._status(f"removed last curb, {len(self.curbs)} left")

    def save(self):
        if not self.curbs:
            self._status("nothing to save")
            return
        for out in self.outputs:
            write_lines(out, self.curbs, self.layers)
        self.dirty = False
        self._status(f"saved {len(self.curbs)} curb(s) to {', '.join(self.outputs)}")
