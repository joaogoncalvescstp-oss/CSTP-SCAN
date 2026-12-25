"""python test/check_dxf.py file.dxf - strict structural audit with ezdxf (pip install ezdxf)."""
import sys, collections, ezdxf
for f in sys.argv[1:]:
    d = ezdxf.readfile(f); a = d.audit()
    print(f.split('/')[-1], d.dxfversion, 'errors', len(a.errors), 'fixes', len(a.fixes), [e.message for e in (a.errors + a.fixes)[:5]])
    print(collections.Counter((e.dxf.layer, e.dxftype()) for e in d.modelspace()).most_common(40))
    miss = {e.dxf.layer for e in d.modelspace()} - {l.dxf.name for l in d.layers}; assert not miss, miss
    assert not a.errors
