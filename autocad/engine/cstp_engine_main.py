"""Entry point for the stand-alone engine (cstp-engine.exe, built with PyInstaller).

The plugin runs it as ``cstp-engine.exe serve``; extra arguments are ignored.
"""

import sys

from cstp_scan.engine import serve

if __name__ == "__main__":
    sys.exit(serve())
