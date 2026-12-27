@echo off
rem Puts the panel where AutoCAD and Civil 3D look for add-ins of this user. Nothing else on the computer is changed.
setlocal
set "FROM=%~dp0CSTP Scan.bundle"
set "TO=%APPDATA%\Autodesk\ApplicationPlugins\CSTP Scan.bundle"
if not exist "%FROM%\PackageContents.xml" (echo Unzip the whole folder first, then run Install again.& pause & exit /b 1)
tasklist /fi "imagename eq acad.exe" 2>nul | find /i "acad.exe" >nul && (echo Close AutoCAD and Civil 3D first, then run Install again.& pause & exit /b 1)
robocopy "%FROM%" "%TO%" /MIR /XF node.exe /NFL /NDL /NJH /NJS >nul
if errorlevel 8 (echo The files could not be copied to "%TO%".& pause & exit /b 1)
rem the engine runs on Node.js, one file of about 90 MB: from this folder if it is here, kept if it is already installed, or else from nodejs.org. Its checksum has to match
set "CSTP_NODE=%TO%\Contents\engine\node.exe"
if exist "%FROM%\Contents\engine\node.exe" copy /y "%FROM%\Contents\engine\node.exe" "%CSTP_NODE%" >nul
echo Getting the engine ready. This can take a minute.
powershell -NoProfile -Command "$f=$env:CSTP_NODE; $h='@@SHA@@'; $ok={param($p) (Test-Path -LiteralPath $p) -and (Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash -eq $h}; if(& $ok $f){exit 0}; try{[Net.ServicePointManager]::SecurityProtocol='Tls12'; $ProgressPreference='SilentlyContinue'; Invoke-WebRequest -UseBasicParsing -Uri 'https://nodejs.org/dist/@@NODE@@/win-x64/node.exe' -OutFile ($f+'.new'); if(-not (& $ok ($f+'.new'))){throw 'wrong checksum'}; Move-Item -Force -LiteralPath ($f+'.new') -Destination $f; exit 0}catch{Write-Host $_; Remove-Item -Force -LiteralPath $f,($f+'.new') -ErrorAction SilentlyContinue; exit 1}"
if errorlevel 1 (echo The engine could not be downloaded. The panel still works, with its smaller limits. Use the full zip, or run Install again when nodejs.org can be reached.) else (echo The engine is ready.)
rem files from the internet are marked by Windows, and AutoCAD does not load marked files
powershell -NoProfile -Command "Get-ChildItem -LiteralPath $env:TO -Recurse -File | Unblock-File"
echo Installed. Start Civil 3D and type CSTPSCAN.
pause
