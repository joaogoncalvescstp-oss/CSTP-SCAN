#!/usr/bin/env bash
# Builds dist/CstpCurb.bundle (and a zip of it) on any OS with the .NET 8 SDK.
# The Python engine source is bundled; users need Python 3 with
# numpy, scipy and laspy[lazrs]. For a no-Python engine (cstp-engine.exe) use
# build.ps1 -Engine on Windows, or the GitHub Actions workflow.
set -euo pipefail
cd "$(dirname "$0")"
dotnet build CstpCurb/CstpCurb.csproj -c Release -nologo -v q
B=dist/CstpCurb.bundle
rm -rf "$B" dist/CstpCurb.bundle.zip
mkdir -p "$B/Contents/R24" "$B/Contents/R25" "$B/Contents/engine/python"
cp bundle/PackageContents.xml "$B/"
cp CstpCurb/bin/Release/net48/CstpCurb.dll "$B/Contents/R24/"
cp CstpCurb/bin/Release/net8.0-windows/CstpCurb.dll "$B/Contents/R25/"
cp -r ../cstp_scan "$B/Contents/engine/python/" && find "$B" -name __pycache__ -prune -exec rm -rf {} +
cp README.md "$B/README.md"
(cd dist && zip -qr CstpCurb.bundle.zip CstpCurb.bundle)
echo "built $(pwd)/dist/CstpCurb.bundle.zip"
