"""Write one small known scan in every supported format (needs numpy, laspy, pye57, plyfile)."""
import sys,os,gzip,zipfile,numpy as np,pye57,laspy
from plyfile import PlyData,PlyElement
d=sys.argv[1];os.makedirs(d,exist_ok=True);p=lambda f:os.path.join(d,f)
r=np.random.default_rng(3);n=60000;x=r.random(n)*60;y=r.random(n)*40;z=5+.02*x+(y>20)*.15;I=np.where(y>20,900,300).astype(float);R=np.where(y>20,160,60);G=np.where(y>20,150,70);B=np.where(y>20,140,80)
np.savetxt(p('truth.txt'),np.c_[x,y,z,I,R,G,B][:2000],fmt='%.5f')
t=np.c_[x,y,z]
def w(f,cols,fmt,head=''):np.savetxt(p(f),np.c_[tuple(cols)],fmt=fmt,header=head,comments='')
w('xyzi.xyz',[t,I],'%.5f %.5f %.5f %d');w('pts.pts',[t,I-2048,R,G,B],'%.5f %.5f %.5f %d %d %d %d',str(n));w('rgbi.txt',[t,R,G,B,I/1000],'%.5f %.5f %.5f %d %d %d %.4f','//X Y Z R G B Intensity')
w('names.csv',[np.c_[y,x,z],R,G,B],'%.5f,%.5f,%.5f,%d,%d,%d','Northing,Easting,Elevation,Red,Green,Blue');w('float.xyzrgb',[t,R/255,G/255,B/255],'%.5f %.5f %.5f %.5f %.5f %.5f')
v=np.zeros(n,dtype=[('x','f8'),('y','f8'),('z','f8'),('red','u1'),('green','u1'),('blue','u1'),('scalar_Intensity','f4')])
for k,a in zip(v.dtype.names,[x,y,z,R,G,B,I]):v[k]=a
for f,o in(('ascii.ply',dict(text=True)),('le.ply',dict(byte_order='<')),('be.ply',dict(byte_order='>'))):PlyData([PlyElement.describe(v,'vertex')],**o).write(p(f))
# PCD, plain and packed; literal-only LZF is a valid stream, plus a real back reference for the constant column
rgb=(R<<16|G<<8|B).astype('u4');q=np.zeros(n,dtype=[('x','f4'),('y','f4'),('z','f4'),('intensity','f4'),('rgb','u4')])
for k,a in zip(q.dtype.names,[x,y,z,I,rgb]):q[k]=a
h=lambda k:f'# .PCD v0.7 - Point Cloud Data file format\nVERSION 0.7\nFIELDS x y z intensity rgb\nSIZE 4 4 4 4 4\nTYPE F F F F F\nCOUNT 1 1 1 1 1\nWIDTH {n}\nHEIGHT 1\nVIEWPOINT 0 0 0 1 0 0 0\nPOINTS {n}\nDATA {k}\n'.encode()
open(p('bin.pcd'),'wb').write(h('binary')+q.tobytes())
fr=rgb.view('f4');open(p('ascii.pcd'),'wb').write(h('ascii')+''.join(f'{a:.5f} {b:.5f} {c:.5f} {i:.0f} {f:.9g}\n' for a,b,c,i,f in zip(x,y,z,I,fr)).encode())
soa=b''.join(q[k].tobytes() for k in q.dtype.names)
def lzf(s):
    o=bytearray();i=0;tab={};lit=bytearray()
    def fl():
        for a in range(0,len(lit),32):c=lit[a:a+32];o.append(len(c)-1);o.extend(c)
        lit.clear()
    while i<len(s):
        k=s[i:i+3];j=tab.get(k);tab[k]=i
        if j is not None and i-j<=8192 and len(k)==3:
            m=3
            while m<264 and i+m<len(s) and s[j+m]==s[i+m]:m+=1
            fl();e=i-j-1;l=m-2
            if l<7:o.append(l<<5|e>>8)
            else:o.append(7<<5|e>>8);o.append(l-7)
            o.append(e&255);i+=m
        else:lit.append(s[i]);i+=1
    fl();return bytes(o)
c=lzf(soa);open(p('packed.pcd'),'wb').write(h('binary_compressed')+np.array([len(c),len(soa)],'<u4').tobytes()+c)
# two set-ups turned and moved: the reader has to put them back together
def pose(a,tx):ca,sa=np.cos(a),np.sin(a);M=np.array([[ca,-sa,0],[sa,ca,0],[0,0,1]]);T=np.array(tx,float);return M,T,(t-T)@M      # local = M^T (p-T)
s=[(slice(0,n//2),pose(.7,[10,5,1.5])),(slice(n//2,n),pose(-2.1,[40,30,1.2]))]
with open(p('two.ptx'),'w') as f:
    for sl,(M,T,l) in s:
        l=l[sl];m=len(l)+100;f.write(f'{m//100}\n100\n{T[0]} {T[1]} {T[2]}\n');[f.write('%.9f %.9f %.9f\n'%tuple(M[:,k])) for k in range(3)];[f.write('%.9f %.9f %.9f 0\n'%tuple(M[:,k])) for k in range(3)];f.write(f'{T[0]} {T[1]} {T[2]} 1\n')
        np.savetxt(f,np.c_[l,I[sl]/1000,R[sl],G[sl],B[sl]],fmt='%.5f %.5f %.5f %.4f %d %d %d');f.write('0 0 0 0.5 0 0 0\n'*100)
if os.path.exists(p('two.e57')):os.remove(p('two.e57'))
e=pye57.E57(p('two.e57'),mode='w')
for sl,(M,T,l) in s:
    l=l[sl];a=np.arctan2(M[1,0],M[0,0]);e.write_scan_raw({'cartesianX':l[:,0],'cartesianY':l[:,1],'cartesianZ':l[:,2],'intensity':I[sl]/1000,'colorRed':R[sl].astype('u1'),'colorGreen':G[sl].astype('u1'),'colorBlue':B[sl].astype('u1')},rotation=np.array([np.cos(a/2),0,0,np.sin(a/2)]),translation=T)
e.close()
H=laspy.LasHeader(point_format=7,version='1.4');H.scales=[.0001]*3;L=laspy.LasData(H);L.x=x;L.y=y;L.z=z;L.intensity=I;L.red=R*257;L.green=G*257;L.blue=B*257;L.write(p('a.las'));L.write(p('a.laz'))
gzip.open(p('xyzi.xyz.gz'),'wb').write(open(p('xyzi.xyz'),'rb').read())
with zipfile.ZipFile(p('set.zip'),'w',zipfile.ZIP_DEFLATED) as f:f.write(p('le.ply'),'scans/le.ply');f.writestr('scans/readme.txt','notes only')
