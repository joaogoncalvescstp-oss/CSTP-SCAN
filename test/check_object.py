"""python3 test/check_object.py outdir   the files test/object.js saved, read by other programs. Needs laspy and lazrs."""
import glob, json, sys
import laspy
bad = 0
for f in sorted(glob.glob(sys.argv[1] + '/*_[0-9][0-9].laz')):
    l = laspy.read(f); a = json.loads(l.header.vlrs.get_by_id('CSTP Scan')[0].record_data); h = l.header
    ok = f.split('/')[-1].startswith(a['code'] + '_') and h.point_count == len(l.x) and abs(l.x.min() - h.mins[0]) < .002 and abs(l.z.max() - h.maxs[2]) < .002 and h.mins[0] < a['center'][0] < h.maxs[0] and h.mins[1] < a['center'][1] < h.maxs[1]
    bad += not ok; print('ok   ' if ok else 'FAIL ', f.split('/')[-1], h.point_count, 'points', a, 'crs' if h.parse_crs() else 'no crs')
print(f'{bad} failed' if bad else 'all checks passed'); sys.exit(bad > 0)
