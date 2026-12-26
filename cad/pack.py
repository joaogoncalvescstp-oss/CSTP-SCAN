"""Build the plugin for every AutoCAD generation and zip it with the page: python3 cad/pack.py -> cad/out/"""
import os, re, shutil, subprocess, sys, zipfile
H = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(H); OUT = os.path.join(H, 'out')
V = '1.2.2'
# folder, build, first and last release: 2021 to 2024, 2025 and 2026, 2027
SETS = [('2021-2024', 'net48', 'R24.0', 'R24.3'), ('2025-2026', 'net8.0-windows', 'R25.0', 'R25.1'), ('2027', 'net10.0-windows', 'R26.0', 'R26.0')]
subprocess.run([sys.executable, os.path.join(R, 'tools/build.py')], check=True)
subprocess.run(['dotnet', 'build', os.path.join(H, 'plugin'), '-c', 'Release', '-v', 'q', '-nologo', '-p:CstpVersion=' + V], check=True)
B = os.path.join(OUT, 'CSTP Scan.bundle'); shutil.rmtree(OUT, ignore_errors=True); os.makedirs(B + '/Contents/app')
shutil.copy(os.path.join(R, 'index.html'), B + '/Contents/app/index.html')
# WebView2 is Microsoft's; its licence goes with it
shutil.copy(os.path.expanduser('~/.nuget/packages/microsoft.web.webview2/1.0.1462.37/LICENSE.txt'), B + '/Contents/WebView2-LICENSE.txt')
comp = ''
src = open(os.path.join(H, 'plugin/Commands.cs'), encoding='utf-8').read(); cmds = ''.join(f'<Command Global="{c}" Local="{c}" />' for c in re.findall(r'CommandMethod\("(\w+)"', src))
for d, tf, a, b in SETS:
    src, dst = os.path.join(H, 'plugin/bin/Release', tf), f'{B}/Contents/{d}'; os.makedirs(dst)
    for f in ('CstpScan.dll', 'Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll'): shutil.copy(os.path.join(src, f), dst)
    shutil.copy(os.path.join(src, 'runtimes/win-x64/native/WebView2Loader.dll'), dst)
    comp += f'''  <Components Description="{d}">
    <RuntimeRequirements OS="Win64" Platform="AutoCAD*" SeriesMin="{a}" SeriesMax="{b}" />
    <ComponentEntry AppName="CstpScan" ModuleName="./Contents/{d}/CstpScan.dll" AppType=".Net" LoadOnAutoCADStartup="True" LoadOnCommandInvocation="True">
      <Commands GroupName="CSTPSCAN">
        {cmds}
      </Commands>
    </ComponentEntry>
  </Components>
'''
x = open(os.path.join(H, 'bundle/PackageContents.xml'), encoding='utf-8').read().replace('@@V@@', V).replace('@@P@@', '%03d' % int(V.replace('.', ''))).replace('@@C@@', comp)
open(B + '/PackageContents.xml', 'w', encoding='utf-8').write(x)
for f in ('Install.cmd', 'Uninstall.cmd'): open(os.path.join(OUT, f), 'w', newline='\r\n').write(open(os.path.join(H, 'bundle', f)).read())
z = os.path.join(OUT, f'CSTP-Scan-CAD-{V}.zip')
with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED) as q:
    for r, _, fs in os.walk(OUT):
        for f in fs:
            p = os.path.join(r, f)
            if p != z: q.write(p, os.path.relpath(p, OUT))
for f in os.listdir(H):
    if f.startswith('CSTP-Scan-CAD-') and f.endswith('.zip'): os.remove(os.path.join(H, f))
shutil.copy(z, H)      # the copy people download
print(os.path.basename(z), os.path.getsize(z) // 1024, 'KB')
