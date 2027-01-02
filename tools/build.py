"""Pack src/, vendor/ and data/ into the single file the app ships as: index.html."""
import base64, gzip, json, os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
rd = lambda p: open(os.path.join(R, p), encoding='utf-8').read()
safe = lambda s: s.replace('</script', '<\\/script').replace('<!--', '<\\!--')
wasm = base64.b64encode(open(os.path.join(R, 'vendor/laz-perf.wasm'), 'rb').read()).decode()
# squeezed, since the browser can open it again by itself
mani = base64.b64encode(gzip.compress(open(os.path.join(R, 'vendor/manifold.wasm'), 'rb').read(), 9, mtime=0)).decode()
js = '\n'.join(['const CSTP_STD=' + rd('data/standard.json') + ';', 'const CLASS_NET=' + rd('data/classes.json').strip() + ';', 'const CAST_NET=' + rd('data/castings.json').strip() + ';', 'const LAZ_WASM="' + wasm + '";', 'const MANI_WASM="' + mani + '";', 'const MANI_JS=' + json.dumps(rd('vendor/manifold.js')) + ';', 'const LAZ_JS=' + json.dumps(rd('vendor/laz-perf.js')) + ';']
               + [rd('src/' + f) for f in ('crs.js', 'formats.js', 'laz.js', 'load.js', 'lines.js', 'stand.js', 'guys.js', 'castings.js', 'trunk.js', 'engine.js', 'fine.js', 'classify.js', 'tiles.js', 'pano.js', 'signs.js', 'snap.js', 'member.js', 'openings.js', 'forms.js', 'ifc.js', 'solid.js', 'monitor.js', 'randla.js', 'worker.js', 'export.js', 'app.js')])
# the review tool shares the page's own names, so it goes inside the page code
js = js.replace('/*@@REVIEW@@*/', rd('src/review.js')).replace('/*@@PHOTO@@*/', rd('src/photo.js')).replace('/*@@SNAP@@*/', rd('src/snapper.js')).replace('/*@@OUTLINE@@*/', rd('src/outliner.js')).replace('/*@@KEEP@@*/', rd('src/keep.js')).replace('/*@@EXTRAS@@*/', rd('src/extras.js')).replace('/*@@OBJECT@@*/', rd('src/object.js')).replace('/*@@SOLIDS@@*/', rd('src/solids.js')).replace('/*@@WATCH@@*/', rd('src/watcher.js')).replace('/*@@MODES@@*/', rd('src/modes.js')).replace('/*@@LOOK@@*/', rd('src/look.js')).replace('/*@@AERIAL@@*/', rd('src/aerial.js')).replace('/*@@STREET@@*/', rd('src/street.js')).replace('/*@@MODEL@@*/', rd('src/modeler.js')).replace('/*@@BIM@@*/', rd('src/bim.js')).replace('/*@@HOLES@@*/', rd('src/holes.js')).replace('/*@@KIT@@*/', rd('src/bimkit.js')).replace('/*@@CLASS@@*/', rd('src/classer.js')).replace('/*@@LOUPE@@*/', rd('src/loupe.js')).replace('/*@@LOOKS@@*/', rd('src/looks.js')).replace('/*@@WALLS@@*/', rd('src/walls.js')).replace('/*@@DEVICE@@*/', rd('src/device.js')).replace('/*@@WHEEL@@*/', rd('src/wheel.js')).replace('/*@@CURBS@@*/', rd('src/curbs.js'))
# version N carries the name of the Nth US president; raise it by one for each release
VERSION = 68
NAMES = 'Washington,Adams,Jefferson,Madison,Monroe,Quincy Adams,Jackson,Van Buren,Harrison,Tyler,Polk,Taylor,Fillmore,Pierce,Buchanan,Lincoln,Johnson,Grant,Hayes,Garfield,Arthur,Cleveland,Benjamin Harrison,Cleveland Again,McKinley,Roosevelt,Taft,Wilson,Harding,Coolidge,Hoover,Franklin Roosevelt,Truman,Eisenhower,Kennedy,Lyndon Johnson,Nixon,Ford,Carter,Reagan,George H. W. Bush,Clinton,George W. Bush,Obama,,Biden,'.split(',')
# past the last president there is no name yet: the version goes by its number alone
# from v50 the names start again at Washington, leaving out the names Joao asked to leave out (v45 and v47 have none now)
CYCLE = [n for n in NAMES if n]
NAME = NAMES[VERSION - 1] if VERSION <= len(NAMES) else CYCLE[(VERSION - 50) % len(CYCLE)] if VERSION >= 50 else ''
LABEL = ('v%d %s' % (VERSION, NAME)).strip()
# the president's portrait beside the version on the badge, from Joao's grid picture (tools/portraits.py); none when there is no picture
import base64 as _b64, re as _re
_pf = 'assets/presidents/%s.jpg' % _re.sub(r'[^a-z]+', '-', NAME.lower()).strip('-') if NAME else ''
PORTRAIT = ('<img id="verP" alt="" title="%s" width="26" height="26" src="data:image/jpeg;base64,%s">' % (NAME, _b64.b64encode(open(_pf, 'rb').read()).decode())) if _pf and os.path.exists(_pf) else ''
html = rd('src/app.html').replace('<small id="ver">@@VERSION@@</small>', PORTRAIT + '<small id="ver">@@VERSION@@</small>').replace('@@VERSION@@', LABEL).replace('/*@@BUNDLE@@*/', safe(js))
open(os.path.join(R, 'index.html'), 'w', encoding='utf-8').write(html)
print(LABEL, 'index.html', len(html) // 1024, 'KB')
