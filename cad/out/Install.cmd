@echo off
rem Puts the panel where AutoCAD and Civil 3D look for add-ins of this user. Nothing else on the computer is changed.
setlocal
set "FROM=%~dp0CSTP Scan.bundle"
set "TO=%APPDATA%\Autodesk\ApplicationPlugins\CSTP Scan.bundle"
if not exist "%FROM%\PackageContents.xml" (echo Unzip the whole folder first, then run Install again.& pause & exit /b 1)
tasklist /fi "imagename eq acad.exe" 2>nul | find /i "acad.exe" >nul && (echo Close AutoCAD and Civil 3D first, then run Install again.& pause & exit /b 1)
robocopy "%FROM%" "%TO%" /MIR /NFL /NDL /NJH /NJS >nul
if errorlevel 8 (echo The files could not be copied to "%TO%".& pause & exit /b 1)
rem files from the internet are marked by Windows, and AutoCAD does not load marked files
powershell -NoProfile -Command "Get-ChildItem -LiteralPath $env:TO -Recurse -File | Unblock-File"
echo Installed. Start Civil 3D and type CSTPSCAN.
pause
