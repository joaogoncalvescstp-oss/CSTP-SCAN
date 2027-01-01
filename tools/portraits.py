"""Cuts the small president portraits for the version badge out of Joao's grid picture (5 rows of 8, 8, 8, 8 and 13 faces).
Run: python3 tools/portraits.py path/to/presidents-grid.png  ->  assets/presidents/<name>.jpg (64 px, about 1.5 KB each).
The grid has no George W. Bush and two faces that look like Carter (slots 39 and 40); slot 40, the smiling one, is used for
Carter and slot 39 is left out. Trump is not in the grid and not in the names."""
import re, sys, os
from PIL import Image
im = Image.open(sys.argv[1]).convert('L')
_w = Image.new('L', (im.width + 80, im.height + 80), 255); _w.paste(im, (40, 40)); im = _w   # white margin, so an edge crop is not black
rows = [(10, 211), (220, 415), (423, 611), (620, 823), (832, 1008)]
cols = [[(15,201),(224,409),(435,606),(627,794),(813,963),(984,1155),(1172,1339),(1349,1518)],
        [(16,199),(227,386),(425,584),(608,780),(810,972),(1004,1156),(1186,1337),(1372,1518)],
        [(18,183),(211,403),(424,589),(617,785),(809,965),(998,1161),(1182,1348),(1369,1523)],
        [(14,186),(218,393),(419,613),(635,794),(809,978),(1000,1159),(1170,1342),(1363,1511)],
        [(17,118),(147,244),(271,371),(392,492),(515,615),(635,733),(751,849),(865,961),(979,1073),(1099,1194),(1208,1315),(1330,1418),(1430,1527)]]
boxes = []
for k, ((y0, y1), cs) in enumerate(zip(rows, cols)):
    for x0, x1 in cs:
        cx = (x0 + x1) / 2; s = (y1 - y0) * 0.82 if k < 4 else (x1 - x0) * 1.35
        boxes.append((int(cx - s / 2) + 40, y0 + 38, int(cx + s / 2) + 40, int(y0 + 38 + s)))
b = open(os.path.join(os.path.dirname(__file__), 'build.py')).read()
names = [n for n in re.search(r"NAMES = '([^']*)'", b).group(1).split(',') if n]
slot = list(range(38)) + [39, 40, 41, 42, None, 43, 44]   # grid slot (0-based) for each name, in order
os.makedirs('assets/presidents', exist_ok=True)
for n, s in zip(names, slot):
    if s is None: continue
    im.crop(boxes[s]).resize((64, 64), Image.LANCZOS).save('assets/presidents/%s.jpg' % re.sub(r'[^a-z]+', '-', n.lower()).strip('-'), quality=72, optimize=True)
