# Builds dist\CstpCurb.bundle on Windows.
#   .\build.ps1            plugin DLLs + bundled Python engine source (users need Python)
#   .\build.ps1 -Engine    also builds cstp-engine.exe with PyInstaller (users need nothing else)
#   .\build.ps1 -Install   also copies the bundle to %APPDATA%\Autodesk\ApplicationPlugins
param([switch]$Engine, [switch]$Install)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

dotnet build CstpCurb\CstpCurb.csproj -c Release -nologo -v q
if ($LASTEXITCODE) { throw "dotnet build failed" }

$b = "dist\CstpCurb.bundle"
if (Test-Path $b) { Remove-Item $b -Recurse -Force }
New-Item -ItemType Directory "$b\Contents\R24", "$b\Contents\R25", "$b\Contents\engine\python" | Out-Null
Copy-Item bundle\PackageContents.xml $b
Copy-Item CstpCurb\bin\Release\net48\CstpCurb.dll "$b\Contents\R24\"
Copy-Item CstpCurb\bin\Release\net8.0-windows\CstpCurb.dll "$b\Contents\R25\"
Copy-Item ..\cstp_scan "$b\Contents\engine\python\" -Recurse -Exclude __pycache__
Copy-Item README.md "$b\README.md"

if ($Engine) {
    python -m pip install --upgrade pyinstaller numpy scipy "laspy[lazrs]"
    python -m PyInstaller --noconfirm --onefile --name cstp-engine --paths .. `
        --collect-submodules laspy --collect-all lazrs --hidden-import scipy.spatial `
        --distpath dist\engine-build --workpath build\pyinstaller --specpath build `
        engine\cstp_engine_main.py
    if ($LASTEXITCODE) { throw "PyInstaller failed" }
    Copy-Item dist\engine-build\cstp-engine.exe "$b\Contents\engine\"
}

Compress-Archive -Path $b -DestinationPath dist\CstpCurb.bundle.zip -Force
Write-Host "built $PWD\dist\CstpCurb.bundle.zip"

if ($Install) {
    $dest = Join-Path $env:APPDATA "Autodesk\ApplicationPlugins\CstpCurb.bundle"
    if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
    Copy-Item $b $dest -Recurse
    Write-Host "installed to $dest - restart AutoCAD / Civil 3D"
}
