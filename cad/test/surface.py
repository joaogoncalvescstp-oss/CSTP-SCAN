# python cad/test/surface.py surf.json   how far a TIN of the sent shots is from the ground it stands for
import json, sys, numpy as np
from scipy.interpolate import LinearNDInterpolator
q = json.load(open(sys.argv[1])); g = q['g']; P = np.array(q['s']['pts']).reshape(-1, 3); z = np.array(g['v'], float).reshape(g['ny'], g['nx']); a = np.array(g['away'], float).reshape(z.shape) * g['cs']
j, i = np.nonzero(a <= 1)
X = np.c_[g['x0'] + (i + .5) * g['cs'], g['y0'] + (j + .5) * g['cs']]
d = LinearNDInterpolator(P[:, :2] - np.array(q['org']), P[:, 2])(X) - z[j, i]; d = d[~np.isnan(d)]
print(len(P), 'shots for', len(d), 'grid cells; median %.3f ft, 95%% within %.3f ft, 99%% within %.3f ft' % (np.median(abs(d)), np.percentile(abs(d), 95), np.percentile(abs(d), 99)))
sys.exit(0 if np.percentile(abs(d), 95) < .15 else 1)
