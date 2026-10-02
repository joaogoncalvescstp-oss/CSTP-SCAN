#!/usr/bin/env bash
# Builds the plugin's engine bridge into a console app and tests it against the
# Python engine on a synthetic street. Usage: ./run_tests.sh [python]
set -euo pipefail
cd "$(dirname "$0")"
PY="${1:-python3}"
TMP="$(mktemp -d)"
export HOME="$TMP" XDG_CONFIG_HOME="$TMP/.config"   # keep test settings out of the real profile
mkdir -p "$XDG_CONFIG_HOME"
read -r SX SY < <(PYTHONPATH=../.. "$PY" - "$TMP/street.npy" <<'PYEOF'
import sys, numpy as np
from cstp_scan.synthetic import make_street, curb_y, ROAD_WIDTH
np.save(sys.argv[1], make_street())
print(20.0, curb_y(20.0) - ROAD_WIDTH / 2)
PYEOF
)
PYTHONPATH="$(cd ../.. && pwd)" dotnet run -c Release -- "$TMP/street.npy" "$PY" "$SX" "$SY"
