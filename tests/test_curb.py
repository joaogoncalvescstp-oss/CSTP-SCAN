import json

import numpy as np
import pytest

from cstp_scan import CurbTracer, TraceParams, auto_detect_curbs, read_points, write_dxf
from cstp_scan.cli import main
from cstp_scan.io import write_csv, write_geojson
from cstp_scan.synthetic import CURB_HEIGHT, ROAD_WIDTH, curb_y, make_street, truth_faces


@pytest.fixture(scope="module")
def street():
    return make_street()


@pytest.fixture(scope="module")
def tracer(street):
    return CurbTracer(street)


def face_error(line):
    """Max XY distance of the traced face line from the closest true curb face."""
    f = line.face
    t1, t2 = truth_faces(f[:, 0])
    return np.minimum(np.abs(f[:, 1] - t1[:, 1]), np.abs(f[:, 1] - t2[:, 1])).max()


def test_single_seed_traces_whole_curb(tracer):
    line = tracer.trace((20.0, curb_y(20.0) - ROAD_WIDTH / 2 + 0.3))  # seed 30 cm off the curb
    assert line is not None
    assert line.length > 38
    assert face_error(line) < 0.06
    assert abs(line.mean_height - CURB_HEIGHT) < 0.02
    # top of curb is higher than the flowline and on the sidewalk side (-y for curb 1)
    top, bot = line.top[np.argsort(line.top[:, 0])], line.bottom[np.argsort(line.bottom[:, 0])]
    z_bot_at_top = np.interp(top[:, 0], bot[:, 0], bot[:, 2])
    y_bot_at_top = np.interp(top[:, 0], bot[:, 0], bot[:, 1])
    assert np.median(top[:, 2] - z_bot_at_top) == pytest.approx(CURB_HEIGHT, abs=0.03)
    assert np.all(top[:, 1] < y_bot_at_top)


def test_bridges_occlusion(tracer):
    # curb 2 has a 1.5 m hole in the data at x = 24..25.5
    line = tracer.trace((15.0, curb_y(15.0) + ROAD_WIDTH / 2))
    assert line.bridged_gaps >= 1
    assert line.face[:, 0].min() < 1 and line.face[:, 0].max() > 39
    assert face_error(line) < 0.06


def test_not_distracted_by_parked_car(tracer):
    line = tracer.trace((12.0, curb_y(12.0) - ROAD_WIDTH / 2))
    assert face_error(line) < 0.06
    assert line.top[:, 2].max() < 0.7  # nothing snapped to the car body


def test_guided_trace_stays_between_seeds(tracer):
    xs = [5.0, 15.0, 25.0]
    seeds = [(x, curb_y(x) + ROAD_WIDTH / 2) for x in xs]
    line = tracer.trace_guided(seeds)
    assert face_error(line) < 0.06
    assert line.face[:, 0].min() >= 4.5 and line.face[:, 0].max() <= 25.6


def test_no_curb_returns_none(tracer):
    assert tracer.trace((20.0, curb_y(20.0))) is None  # middle of the road


def test_auto_detect_finds_both_curbs(tracer):
    curbs = auto_detect_curbs(tracer)
    assert len(curbs) == 2
    for c in curbs:
        assert c.length > 35
        assert face_error(c) < 0.06


def test_flat_ground_has_no_curbs():
    rng = np.random.default_rng(1)
    pts = np.column_stack([rng.uniform(0, 20, 40000), rng.uniform(0, 10, 40000),
                           rng.normal(0, 0.005, 40000)])
    assert auto_detect_curbs(pts) == []


def test_exports(tmp_path, tracer):
    curbs = [tracer.trace((20.0, curb_y(20.0) - ROAD_WIDTH / 2))]
    write_dxf(tmp_path / "c.dxf", curbs)
    txt = (tmp_path / "c.dxf").read_text()
    assert "CURB_TOP" in txt and "CURB_FLOWLINE" in txt and txt.count("POLYLINE") == 2
    assert txt.rstrip().endswith("EOF")

    write_geojson(tmp_path / "c.geojson", curbs)
    gj = json.loads((tmp_path / "c.geojson").read_text())
    assert len(gj["features"]) == 2
    assert len(gj["features"][0]["geometry"]["coordinates"][0]) == 3

    write_csv(tmp_path / "c.csv", curbs, layers=("CURB_FACE",))
    rows = (tmp_path / "c.csv").read_text().splitlines()
    assert rows[0] == "curb_id,layer,vertex,x,y,z" and len(rows) == len(curbs[0].face) + 1


def test_readers_roundtrip(tmp_path, street):
    pts = street[:1000]
    np.savetxt(tmp_path / "p.xyz", pts, fmt="%.4f")
    assert np.allclose(read_points(tmp_path / "p.xyz"), pts, atol=1e-4)

    hdr = ("ply\nformat binary_little_endian 1.0\nelement vertex 1000\n"
           "property double x\nproperty double y\nproperty double z\nend_header\n")
    (tmp_path / "p.ply").write_bytes(hdr.encode() + pts.astype("<f8").tobytes())
    assert np.allclose(read_points(tmp_path / "p.ply"), pts)

    laspy = pytest.importorskip("laspy")
    h = laspy.LasHeader(point_format=3, version="1.2")
    h.scales, h.offsets = [0.001] * 3, pts.min(axis=0)
    las = laspy.LasData(h)
    las.x, las.y, las.z = pts.T
    las.write(tmp_path / "p.las")
    assert np.allclose(read_points(tmp_path / "p.las"), pts, atol=1e-3)


def test_cli_trace_and_auto(tmp_path, street):
    cloud = tmp_path / "s.npy"
    np.save(cloud, street)
    out = tmp_path / "t.dxf"
    seed = f"20,{curb_y(20.0) - ROAD_WIDTH / 2:.3f}"
    assert main(["trace", str(cloud), "--seed", seed, "-o", str(out)]) == 0
    assert out.read_text().count("POLYLINE") == 2

    out2 = tmp_path / "a.geojson"
    assert main(["auto", str(cloud), "-o", str(out2), "--layers", "top,flowline,face"]) == 0
    assert len(json.loads(out2.read_text())["features"]) == 6


def test_custom_params_reject_low_curb(street):
    tr = CurbTracer(street, TraceParams(min_height=0.2))  # curb is only 15 cm
    assert tr.trace((20.0, curb_y(20.0) - ROAD_WIDTH / 2)) is None


def test_follows_curb_return_around_corner():
    from cstp_scan.synthetic import make_corner

    pts, dist = make_corner(radius=5.0)
    line = CurbTracer(pts).trace((15.0, 0.0))
    f = line.face[:, :2]
    assert np.abs(dist(f) - 0.015).max() < 0.08  # face is mid-slope at 1.5 cm
    # it went all the way round: one end on the x-axis leg, the other on the y-axis leg
    ends = sorted([tuple(f[0]), tuple(f[-1])])
    assert ends[0][0] < 1 and ends[0][1] > 15
    assert ends[1][0] > 15 and ends[1][1] < 1


def test_las_class_filter(tmp_path, street):
    laspy = pytest.importorskip("laspy")
    h = laspy.LasHeader(point_format=3, version="1.2")
    h.scales, h.offsets = [0.001] * 3, street.min(axis=0)
    las = laspy.LasData(h)
    las.x, las.y, las.z = street.T
    cls = np.full(len(street), 2, dtype=np.uint8)
    cls[street[:, 2] > 0.6] = 5  # pretend high points are vegetation
    las.classification = cls
    las.write(tmp_path / "c.las")
    assert len(read_points(tmp_path / "c.las", classes=[2])) == (cls == 2).sum()


def test_pick_viewer_click_trace_save(tmp_path, street):
    matplotlib = pytest.importorskip("matplotlib")
    matplotlib.use("Agg")
    from types import SimpleNamespace

    from cstp_scan.viewer import PickViewer

    out = tmp_path / "picked.dxf"
    v = PickViewer(street, outputs=[str(out)])
    v.run()  # non-blocking with the Agg backend
    for x in (5.0, 20.0):  # two clicks along curb 2 -> guided trace
        v._on_click(SimpleNamespace(inaxes=v.ax, button=1, xdata=x,
                                    ydata=curb_y(x) + ROAD_WIDTH / 2))
    v._on_key(SimpleNamespace(key="enter"))
    assert len(v.curbs) == 1 and face_error(v.curbs[0]) < 0.06
    v._on_key(SimpleNamespace(key="s"))
    assert out.read_text().count("POLYLINE") == 2
    v._on_key(SimpleNamespace(key="u"))
    assert v.curbs == []


def test_engine_server_roundtrip(tmp_path, street):
    import subprocess
    import sys

    cloud = tmp_path / "s.npy"
    np.save(cloud, street)
    reqs = [
        {"id": 1, "cmd": "trace", "seeds": [[20, 0]]},  # before load -> error
        {"id": 2, "cmd": "load", "path": str(cloud)},
        {"id": 3, "cmd": "trace", "seeds": [[20.0, curb_y(20.0) - ROAD_WIDTH / 2]],
         "params": {"min_height": 0.08}},
        {"id": 4, "cmd": "trace", "seeds": [[20.0, curb_y(20.0)]]},  # road centre: no curb
        {"id": 5, "cmd": "auto", "bbox": [0, -8, 40, 0]},  # only curb 1 lies in this window
        {"id": 6, "cmd": "trace", "seeds": [[1, 1]], "params": {"bogus": 1}},
        {"id": 7, "cmd": "quit"},
    ]
    out = subprocess.run([sys.executable, "-m", "cstp_scan", "serve"],
                         input="\n".join(json.dumps(r) for r in reqs) + "\n",
                         capture_output=True, text=True, timeout=120)
    resp = {r["id"]: r for r in map(json.loads, out.stdout.splitlines())}
    assert not resp[1]["ok"] and "load" in resp[1]["error"]
    assert resp[2]["ok"] and resp[2]["points"] == len(street)
    curb = resp[3]["curbs"][0]
    assert set(curb["lines"]) == {"CURB_TOP", "CURB_FLOWLINE", "CURB_FACE"}
    assert curb["length"] > 38 and abs(curb["mean_height"] - CURB_HEIGHT) < 0.02
    assert resp[4]["ok"] and resp[4]["curbs"] == [] and resp[4]["missed"] == 1
    assert len(resp[5]["curbs"]) == 1
    assert not resp[6]["ok"] and "bogus" in resp[6]["error"]
    assert resp[7]["ok"]
