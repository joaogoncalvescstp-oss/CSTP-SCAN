"""Turn the City of Saint Paul 2026 workbook + point-symbol DXF (standard/) into data/standard.json.

Run this again whenever the city code list changes, then run tools/build.py.
Needs: pip install openpyxl ezdxf
"""
import json, os, math, openpyxl, ezdxf
from ezdxf import path as P
R = os.path.join(os.path.dirname(__file__), '..')
wb = openpyxl.load_workbook(f'{R}/standard/StPaul_Civil3D_CodeList_2026.xlsx', data_only=True)
rows = lambda s: [dict(zip([c.value for c in wb[s][1]], r)) for r in wb[s].iter_rows(min_row=2, values_only=True)]

styles = {r['Name']: r for r in rows('PointStyles')}
figs = {}
for r in rows('FigurePrefixes'):
    if r['PrefixDatabase'] == 'CityOfStPaul-PFIX' and '.' not in r['Prefix']:
        figs[r['Prefix']] = r['Layer']
codes, used = {}, set()
for r in rows('DescriptionKeys'):
    if r['KeySet'] != 'St. Paul DescKey Set-dec':
        continue
    st = styles.get(r['PointStyle'], {})
    blk = st.get('MarkerSymbolName') if st.get('MarkerType') == 'UseSymbolForMarker' else None
    c = r['Code'].rstrip('*')
    # node layer / label layer / symbol block / label format / figure (line) layer
    codes[c] = dict(nl=r['Layer'], ll=st.get('LabelPlan_Layer') or r['Layer'], b=blk, f=r['Format'], l=figs.get(c))
    if blk: used.add(blk)
CAT = dict(B='Building', C='Control', M='Misc', O='Bridge', R='Road', S='Sewer', T='Topo', U='Utility', W='Water')
desc = {}
reg = f'{R}/standard/codes.json'
for r in json.load(open(reg)):
    desc[r['c']] = r
for c, v in codes.items():
    d = desc.get(c, {})
    v['n'] = (d.get('n') or c).capitalize()
    v['t'] = d.get('t') or ('L' if v['l'] else 'P')
    if v['t'] == 'L' and not v['l']: v['l'] = d.get('l')

doc = ezdxf.readfile(f'{R}/standard/StPaul_Point_Blocks_2026.dxf')
def flat(b, depth=0):
    out = []
    for e in b:
        t = e.dxftype()
        if t in ('WIPEOUT', 'ATTDEF', 'POINT'): continue
        if t == 'INSERT':
            out += flat(e.virtual_entities(), depth + 1); continue
        if t in ('TEXT',):
            p = e.dxf.insert; out.append(['t', round(p.x, 4), round(p.y, 4), round(e.dxf.height, 4), e.dxf.text]); continue
        if t == 'HATCH':
            ps = [P.from_hatch_boundary_path(b) for b in e.paths]; fill = 1
        elif t == 'SOLID':
            ps = [P.from_vertices([e.dxf.vtx0, e.dxf.vtx1, e.dxf.vtx3, e.dxf.vtx2], close=True)]; fill = 1
        else:
            try: ps = [P.make_path(e)]
            except TypeError: print('skipped', t); continue
            fill = 0
        for p in ps:
            v = [(round(q.x, 4), round(q.y, 4)) for q in p.flattening(0.002)]
            if len(v) > 1: out.append(['f' if fill else 'p'] + [k for q in v for k in q])
    return out
blocks = {n: flat(doc.blocks[n]) for n in sorted(used) if n in doc.blocks}
print('blocks missing from the DXF:', sorted(used - set(blocks)))
for v in codes.values():
    if v['b'] and v['b'] not in blocks: v['b'] = None

need = {'0'} | {v[k] for v in codes.values() for k in ('nl', 'll', 'l') if v[k]}
need |= {'C-SURF-EG-MAJR', 'C-SURF-EG-MINR', 'C-SURF-EG-MAJR-TEXT'}
layers = {r['Name']: [int(r['Color'] or 7), r['LineType'] or 'Continuous', 1 if r['IsPlotted'] else 0, r['Description'] or '']
          for r in rows('Layers') if r['Name'] in need}
print('layers missing from the workbook:', sorted(need - set(layers)))
json.dump(dict(codes=codes, layers=layers, blocks=blocks), open(f'{R}/data/standard.json', 'w'), separators=(',', ':'))
print(len(codes), 'codes', len(layers), 'layers', len(blocks), 'blocks', os.path.getsize(f'{R}/data/standard.json'), 'bytes')
