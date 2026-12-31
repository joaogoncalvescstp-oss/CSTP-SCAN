"""python3 test/check_laz.py outdir   reads what test/laz.js wrote with lazrs, byte for byte. Needs laspy and lazrs."""
import glob, json, sys
import laspy
bad = 0
for f in sorted(glob.glob(sys.argv[1] + '/laz_*.laz')):
    for be in laspy.LazBackend.detect_available():
        try:
            l = laspy.read(f, laz_backend=be); ok = l.points.array.tobytes() == open(f[:-3] + 'bin', 'rb').read() and json.loads(l.header.vlrs.get_by_id('CSTP Scan')[0].record_data)['code'] == 'STCB'; e = ''
        except Exception as x: ok, e = False, x
        bad += not ok; print('ok   ' if ok else 'FAIL ', f.split('/')[-1], be, e)
print(f'{bad} failed' if bad else 'all checks passed'); sys.exit(bad > 0)
