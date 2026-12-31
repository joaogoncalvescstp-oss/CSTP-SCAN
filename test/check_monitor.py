"""python3 test/check_monitor.py outdir   after node test/monitor.js outdir: the same spots measured by py4dgeo, the reference program for M3C2 (pip install py4dgeo)"""
import sys, json, numpy as np, py4dgeo
d = sys.argv[1]
was, now = np.loadtxt(d + '/was.xyz'), np.loadtxt(d + '/now.xyz')
T = json.load(open(d + '/lie.json')); R, t, o = np.array(T['R']), np.array(T['t']), np.array(T['o'])
was = o + (was - o) @ R.T + t
h = open(d + '/spots.csv').readline().strip().split(','); wide, reg = float(h[1]), float(h[5])
S = np.loadtxt(d + '/spots.csv', delimiter=',', skiprows=1)
m = py4dgeo.M3C2(epochs=(py4dgeo.Epoch(was), py4dgeo.Epoch(now)), corepoints=S[:, :3].copy(), corepoint_normals=S[:, 3:6].copy(), cyl_radius=wide / 2, max_distance=.4, registration_error=reg)
q, u = m.run()
# our own patches leave out what is behind or beside a surface, which the plain method mixes in near edges: compare where it saw one clean surface
ok = ~np.isnan(q) & (u['spread1'] < .03) & (u['spread2'] < .03) & (u['num_samples1'] > 20) & (u['num_samples2'] > 20)
e = np.abs(q - S[:, 6])[ok]; l = np.abs(u['lodetection'] - S[:, 7])[ok]
print('%d of %d spots compared. Distance: middle difference %.5f ft, 95%% within %.5f. Smallest change that shows: middle %.4f here, %.4f there' % (ok.sum(), len(S), np.median(e), np.percentile(e, 95), np.median(S[ok, 7]), np.median(u['lodetection'][ok])))
good = ok.sum() > .5 * len(S) and np.median(e) < .001 and np.percentile(e, 95) < .005 and abs(np.median(S[ok, 7]) / np.median(u['lodetection'][ok]) - 1) < .25
print('ok' if good else 'FAIL'); sys.exit(not good)
