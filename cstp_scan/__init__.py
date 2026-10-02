"""CSTP-SCAN: point cloud processing tools.

Main feature: curb tracing. Pick one or more seed points on a curb and the
tracer follows the curb through the cloud, generating top-of-curb and
flowline (bottom-of-curb) linework that can be exported to DXF / GeoJSON / CSV.
"""

from .curb import CurbLine, CurbTracer, TraceParams, auto_detect_curbs
from .io import read_points, write_csv, write_dxf, write_geojson

__all__ = [
    "CurbLine",
    "CurbTracer",
    "TraceParams",
    "auto_detect_curbs",
    "read_points",
    "write_csv",
    "write_dxf",
    "write_geojson",
]

__version__ = "0.1.0"
