"""Smoke test for a packaged engine: python smoke_test.py path/to/cstp-engine.exe"""

import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from cstp_scan.synthetic import ROAD_WIDTH, curb_y, make_street  # noqa: E402

def main(exe):
    with tempfile.TemporaryDirectory() as tmp:
        cloud = Path(tmp) / "street.xyz"
        np.savetxt(cloud, make_street(), fmt="%.4f")
        reqs = [
            {"id": 1, "cmd": "ping"},
            {"id": 2, "cmd": "load", "path": str(cloud)},
            {"id": 3, "cmd": "trace", "seeds": [[20.0, curb_y(20.0) - ROAD_WIDTH / 2]]},
            {"id": 4, "cmd": "auto"},
            {"id": 5, "cmd": "quit"},
        ]
        out = subprocess.run([exe, "serve"], input="\n".join(map(json.dumps, reqs)) + "\n",
                             capture_output=True, text=True, timeout=600)
        print(out.stderr)
        resp = {r["id"]: r for r in map(json.loads, out.stdout.splitlines())}
        assert all(r["ok"] for r in resp.values()), resp
        assert resp[3]["curbs"][0]["length"] > 38, resp[3]
        assert len(resp[4]["curbs"]) == 2, len(resp[4]["curbs"])
        print("engine smoke test passed:", resp[3]["curbs"][0]["length"], "m traced")


if __name__ == "__main__":
    main(sys.argv[1])
