"""A made-up bridge of known size, scanned from two set-ups, with ray-traced panoramas (needs numpy, pillow, pye57).
Writes bridge.e57 (both scans; the photo of the first is inside; with PIN=1 it is four square photos), Setup_2.jpg (a loose panorama of the second, turned by 137.3 degrees and cut 60 degrees below level like FARO's) and bridge.json (true sizes, metres)."""
import sys,os,io,json,numpy as np,pye57
from pye57 import libe57 as L
from PIL import Image
d=sys.argv[1];os.makedirs(d,exist_ok=True);r=np.random.default_rng(4)
# boxes: lo, hi, colour, laser reflectance. Deck along x, 5.2 m clear under the girders
B=[((-16,-5,6.3),(16,5,6.6),(120,118,112),.55)]+[((-15,y-.2,5.2),(15,y+.2,6.3),(70,95,80),.35) for y in(-4,-1.35,1.35,4)]+[((-16,y,6.6),(16,y+.3,7.5),(175,170,160),.7) for y in(-5,4.7)]
B+=[((x-.5,-4.6,4.4),(x+.5,4.6,5.2),(165,160,150),.6) for x in(-5,5)]+[((x-.4,y-.4,-1),(x+.4,y+.4,4.4),(150,146,138),.65) for x in(-5,5) for y in(-3.2,0,3.2)]+[((-17,-6,-1),(-15,6,6.3),(158,152,140),.62),((15,-6,-1),(17,6,6.3),(158,152,140),.62)]
B+=[((-9,-14,-1),(-8.4,-13.4,3),(200,60,40),.2),((8,12,-1),(10,13,1.5),(60,80,160),.45),((-12,10,-1),(-10.5,11,2.2),(210,190,60),.8)]
lo=np.array([b[0] for b in B],float);hi=np.array([b[1] for b in B],float);col=np.array([b[2] for b in B],float);ref=np.array([b[3] for b in B])
def cast(o,D):
    t=np.full(len(D),np.inf);k=np.full(len(D),-1);D=np.where(np.abs(D)<1e-9,1e-9,D)
    for i in range(len(B)):
        a=(lo[i]-o)/D;b=(hi[i]-o)/D;n=np.minimum(a,b).max(1);f=np.maximum(a,b).min(1);h=(n<f)&(n>.3)&(n<t);t[h]=n[h];k[h]=i
    g=-o[2]/D[:,2];h=(D[:,2]<0)&(g<t)&(g<70);t[h]=g[h];k[h]=100;return t,k
def paint(o,D,t,k):      # what the camera sees: colour, joints in the concrete, sun, sky
    P=o+D*np.where(np.isfinite(t),t,0)[:,None];c=np.zeros((len(D),3));s=k<0;c[s]=np.array([135,175,225])+(D[s,2:]*40);g=k==100;w=np.abs(P[:,1])<1.6;c[g]=[96,110,70];c[g&w]=[88,88,92]
    b=(k>=0)&~g
    if b.any():
        q=k[b];c[b]=col[q];p=P[b];n=np.argmin(np.minimum(np.abs(p-lo[q]),np.abs(p-hi[q])),1);c[b]*=np.array([.8,1.0,.55])[n][:,None];c[b]*=np.where((np.mod(p[:,0],2.5)<.05)|(np.mod(p[:,2],1.2)<.04),.6,1)[:,None]
    return np.clip(c,0,255).astype('u1')
S=[dict(name='Setup_1',o=np.array([-1.5,-1.0,1.7]),a=.6),dict(name='Setup_2',o=np.array([2.0,9.0,1.6]),a=-2.2)]
def world(D,a):c,s=np.cos(a),np.sin(a);return np.c_[c*D[:,0]-s*D[:,1],s*D[:,0]+c*D[:,1],D[:,2]]
def photo(o,a,W,top,bot):
    H=int(round(W*(top-bot)/360));u=(np.arange(W)+.5)/W;v=(np.arange(H)+.5)/H;az=(.5-u)*2*np.pi;el=np.radians(top-v*(top-bot));A,E=np.meshgrid(az,el);D=np.c_[(np.cos(E)*np.cos(A)).ravel(),(np.cos(E)*np.sin(A)).ravel(),np.sin(E).ravel()]
    D=world(D,a);out=np.empty((W*H,3),'u1')
    for i in range(0,len(D),400000):q=D[i:i+400000];t,k=cast(o,q);out[i:i+400000]=paint(o,q,t,k)
    b=io.BytesIO();Image.fromarray(out.reshape(H,W,3)).save(b,'JPEG',quality=90);return b.getvalue(),W,H
f=os.path.join(d,'bridge.e57')
if os.path.exists(f):os.remove(f)
e=pye57.E57(f,mode='w');T0=np.array([200.,300.,50.]);step=np.radians(.16)
for s in S:
    A,E=np.meshgrid(np.arange(-np.pi,np.pi,step),np.arange(np.radians(-60),np.radians(89),step));l=np.c_[(np.cos(E)*np.cos(A)).ravel(),(np.cos(E)*np.sin(A)).ravel(),np.sin(E).ravel()];t,k=cast(s['o'],world(l,s['a']));h=np.isfinite(t);p=l[h]*(t[h]+r.normal(0,.002,h.sum()))[:,None]
    q=k[h];I=np.where(q==100,.3,ref[np.where(q==100,0,q)])*(1-.004*t[h])+r.normal(0,.02,h.sum());e.write_scan_raw({'cartesianX':p[:,0],'cartesianY':p[:,1],'cartesianZ':p[:,2],'intensity':np.clip(I,0,1)},name=s['name'],rotation=np.array([np.cos(s['a']/2),0,0,np.sin(s['a']/2)]),translation=T0+s['o'])
im=e.image_file;root=im.root();v=L.VectorNode(root.get('images2D')) if root.isDefined('images2D') else None
if v is None:v=L.VectorNode(im,True);root.set('images2D',v)
F=lambda x:L.FloatNode(im,float(x));I=lambda x:L.IntegerNode(im,int(x))
def quat(M):
    w=np.sqrt(max(0,1+M[0,0]+M[1,1]+M[2,2]))/2;x,y,z=[np.sqrt(max(0,1+s@np.diag(M)))/2 for s in np.array([[1,-1,-1],[-1,1,-1],[-1,-1,1]])];return w,np.copysign(x,M[2,1]-M[1,2]),np.copysign(y,M[0,2]-M[2,0]),np.copysign(z,M[1,0]-M[0,1])
def put(name,q,o,kind,jpg,W,H,**k):
    n=L.StructureNode(im);n.set('guid',L.StringNode(im,'{'+name+'}'));n.set('name',L.StringNode(im,name));v.append(n);po=L.StructureNode(im);n.set('pose',po);ro=L.StructureNode(im);po.set('rotation',ro);tr=L.StructureNode(im);po.set('translation',tr)
    for i,x in zip('wxyz',q):ro.set(i,F(x))
    for i,x in zip('xyz',T0+o):tr.set(i,F(x))
    sp=L.StructureNode(im);n.set(kind,sp);b=L.BlobNode(im,len(jpg));sp.set('jpegImage',b);b.write(bytearray(jpg),0,len(jpg));sp.set('imageWidth',I(W));sp.set('imageHeight',I(H))
    for i,x in k.items():sp.set(i,F(x))
o,a=S[0]['o'],S[0]['a']
if not os.environ.get('PIN'):
    jpg,W,H=photo(o,a,4096,90,-90);put('Setup_1 photo',(np.cos(a/2),0,0,np.sin(a/2)),o,'sphericalRepresentation',jpg,W,H,pixelWidth=2*np.pi/W,pixelHeight=np.pi/H)
else:      # four square photos instead: the camera looks along its own -Z with X right and Y up
    N=1000;fl=.01;px=2*fl/N
    for i in range(4):
        th=a+i*np.pi/2+.2;f=np.array([np.cos(th),np.sin(th),0]);up=np.array([0,0,1.]);rt=np.cross(f,up);M=np.c_[rt,up,-f];u,w=np.meshgrid((np.arange(N)+.5-N/2)*px,(N/2-np.arange(N)-.5)*px);D=np.c_[u.ravel(),w.ravel(),np.full(N*N,-fl)]@M.T;D/=np.linalg.norm(D,axis=1)[:,None];t,k=cast(o,D);bb=io.BytesIO();Image.fromarray(paint(o,D,t,k).reshape(N,N,3)).save(bb,'JPEG',quality=90)
        put('face %d'%i,quat(M),o,'pinholeRepresentation',bb.getvalue(),N,N,focalLength=fl,pixelWidth=px,pixelHeight=px,principalPointX=N/2,principalPointY=N/2)
e.close()
open(os.path.join(d,'Setup_2.jpg'),'wb').write(photo(S[1]['o'],np.radians(137.3),6000,90,-60)[0])
json.dump(dict(T0=T0.tolist(),turn=137.3,set=[s['o'].tolist() for s in S],girder=[-15,15,5.2],pier=dict(x=[4.6,5.4],y=[-3.6,-2.8]),clear=5.2),open(os.path.join(d,'bridge.json'),'w'));print('ok',os.path.getsize(f)//1000000,'MB')
