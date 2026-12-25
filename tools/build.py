"""Pack src/, vendor/ and data/ into the single file the app ships as: index.html."""
import base64, json, os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
rd = lambda p: open(os.path.join(R, p), encoding='utf-8').read()
safe = lambda s: s.replace('</script', '<\\/script').replace('<!--', '<\\!--')
wasm = base64.b64encode(open(os.path.join(R, 'vendor/laz-perf.wasm'), 'rb').read()).decode()
js = '\n'.join(['const CSTP_STD=' + rd('data/standard.json') + ';', 'const LAZ_WASM="' + wasm + '";', 'const LAZ_JS=' + json.dumps(rd('vendor/laz-perf.js')) + ';']
               + [rd('src/' + f) for f in ('crs.js', 'formats.js', 'load.js', 'lines.js', 'engine.js', 'worker.js', 'export.js', 'app.js')])
html = rd('src/app.html').replace('/*@@BUNDLE@@*/', safe(js))
open(os.path.join(R, 'index.html'), 'w', encoding='utf-8').write(html)
print('index.html', len(html) // 1024, 'KB')
