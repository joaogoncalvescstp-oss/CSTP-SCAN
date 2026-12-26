@echo off
setlocal
set "TO=%APPDATA%\Autodesk\ApplicationPlugins\CSTP Scan.bundle"
tasklist /fi "imagename eq acad.exe" 2>nul | find /i "acad.exe" >nul && (echo Close AutoCAD and Civil 3D first.& pause & exit /b 1)
if exist "%TO%\PackageContents.xml" rmdir /s /q "%TO%"
echo Removed. Your drawings are not changed.
pause
