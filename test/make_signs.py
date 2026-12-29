"""A made-up street with signs and trees of known size, scanned from two set-ups with ray-traced panoramas inside the file (needs numpy, pillow, pye57).
Writes signs.e57 and signs.json (where each sign and tree is, metres). For test/look.js."""
import sys,os,io,json,glob,numpy as np,pye57
from pye57 import libe57 as L
from PIL import Image,ImageDraw,ImageFont
d=sys.argv[1];os.makedirs(d,exist_ok=True);r=np.random.default_rng(4);N=360
fonts=[f for f in glob.glob('/usr/share/fonts/**/*.ttf',recursive=True) if 'Bold' in f and 'Oblique' not in f and 'Italic' not in f];FT=lambda n:ImageFont.truetype(sorted(fonts,key=lambda f:'Liberation' not in f and 'DejaVuSans-' not in f)[0],n) if fonts else ImageFont.load_default(n)
def sheet(w,h):
    im=Image.new('RGBA',(int(N*w/max(w,h)),int(N*h/max(w,h))),(0,0,0,0));return im,ImageDraw.Draw(im)
def text(g,xy,t,n,c):g.text(xy,t,font=FT(n),fill=c,anchor='mm')
RED,WH,BK=(178,28,38,255),(236,236,232,255),(24,24,26,255)
def stop():
    im,g=sheet(1,1);c=N/2;o=[(c+c*1.08*np.cos(np.pi/8+k*np.pi/4),c+c*1.08*np.sin(np.pi/8+k*np.pi/4)) for k in range(8)];g.polygon(o,WH);g.polygon([(c+(x-c)*.94,c+(y-c)*.94) for x,y in o],RED);text(g,(c,c),'STOP',118,WH);return im
def enter():
    im,g=sheet(1,1);g.rectangle((0,0,N,N),WH);g.ellipse((8,8,N-8,N-8),RED);g.rectangle((52,150,N-52,210),WH);text(g,(N/2,100),'DO NOT',44,WH);text(g,(N/2,262),'ENTER',44,WH);return im
def giveway():
    im,g=sheet(.91,.79);w,h=im.size;g.polygon([(0,0),(w,0),(w/2,h)],RED);g.polygon([(70,42),(w-70,42),(w/2,h-86)],WH);text(g,(w/2,82),'YIELD',40,RED);return im
def speed():
    im,g=sheet(.61,.76);w,h=im.size;g.rectangle((0,0,w,h),WH);g.rectangle((8,8,w-8,h-8),outline=BK,width=6);text(g,(w/2,62),'SPEED',62,BK);text(g,(w/2,122),'LIMIT',62,BK);text(g,(w/2,246),'30',168,BK);return im
def curve():
    im,g=sheet(1,1);g.polygon([(N/2,0),(N,N/2),(N/2,N),(0,N/2)],(242,184,20,255));g.line([(150,262),(150,190),(205,150),(205,96)],BK,26);g.polygon([(172,104),(238,104),(205,58)],BK);return im
def street():
    im,g=sheet(.91,.23);w,h=im.size;g.rectangle((0,0,w,h),(12,104,70,255));text(g,(w/2,h/2),'RICE ST',62,WH);return im
def wrong():
    im,g=sheet(.91,.61);w,h=im.size;g.rectangle((0,0,w,h),RED);text(g,(w/2,h*.3),'WRONG',78,WH);text(g,(w/2,h*.72),'WAY',78,WH);return im
# name, what it should be read as, x, y, which way it faces (degrees), width, height, bottom above ground
G=[('stop','STOP',7,3,190,.76,.76,2.1,stop),('enter','DO NOT ENTER',6,-6,130,.76,.76,2.1,enter),('yield','YIELD',-6,-5,40,.91,.79,2.1,giveway),('speed','REGULATORY',-7,4,-25,.61,.76,2.1,speed),('curve','WARNING',1,8,-85,.9,.9,2.0,curve),('street','STREET NAME',-1.5,-7.5,80,.91,.23,2.7,street),('wrong','WRONG WAY',9,-1.5,175,.91,.61,2.1,wrong)]
P=[]
for n,k,x,y,a,w,h,z,f in G:
    a=np.radians(a);nn=np.array([np.cos(a),np.sin(a),0]);u=np.array([-np.sin(a),np.cos(a),0]);P.append(dict(p=np.array([x,y,z+h/2])+nn*.04,n=nn,u=u,w=w,h=h,t=np.asarray(f())))
# upright cylinders: posts, then the trunks. A tree is a name, a place and its trunks [dx, dy, radius]
T=[('one',3.5,-3,[[0,0,.19]]),('three',-3.5,6.5,[[0,0,.14],[.33,.12,.11],[-.3,-.1,.09]]),('two',12,5,[[0,0,.16],[.36,0,.12]])]
C=[(x,y,.03,z+h,(150,152,155)) for n,k,x,y,a,w,h,z,f in G]+[(x+a,y+b,c,4.6,(112,86,62)) for n,x,y,s in T for a,b,c in s]
B=[(x,y,5.6,1.5,(74,92,48)) for n,x,y,s in T]          # crowns
def cast(o,D):
    t=np.full(len(D),np.inf);k=np.full(len(D),-1);col=np.zeros((len(D),3));D=np.where(np.abs(D)<1e-9,1e-9,D)
    def put(h,q,i,c):h=h&(q>.3)&(q<t);t[h]=q[h];k[h]=i;col[h]=c[h] if isinstance(c,np.ndarray) else c
    put(D[:,2]<0,-o[2]/D[:,2],100,(104,104,100))
    for i,(x,y,R,top,c) in enumerate(C):
        a=D[:,0]**2+D[:,1]**2;ex,ey=o[0]-x,o[1]-y;b=ex*D[:,0]+ey*D[:,1];s=b*b-a*(ex*ex+ey*ey-R*R);q=(-b-np.sqrt(np.maximum(s,0)))/a;z=o[2]+q*D[:,2];put((s>0)&(z>0)&(z<top),q,1,c)
    for x,y,z,R,c in B:
        e=o-np.array([x,y,z]);b=D@e;s=b*b-(e@e-R*R);put(s>0,-b-np.sqrt(np.maximum(s,0)),2,c)
    for p in P:
        q=((p['p']-o)@p['n'])/(D@p['n']);X=o+D*q[:,None]-p['p'];u=(X@p['u'])/p['w']+.5;v=.5-X[:,2]/p['h'];H,W=p['t'].shape[:2];on=(u>0)&(u<1)&(v>0)&(v<1);x=p['t'][np.clip(np.nan_to_num(v)*H,0,H-1).astype(int),np.clip(np.nan_to_num(u)*W,0,W-1).astype(int)];front=(D@p['n'])<0
        put(on&(x[:,3]>0),q,3,np.where(front[:,None],x[:,:3],[142,144,146]).astype(float))
    return t,k,col
S=[dict(name='Setup_1',o=np.array([0.,0.,1.7]),a=.6),dict(name='Setup_2',o=np.array([4.5,1.2,1.6]),a=-2.2)]
def world(D,a):c,s=np.cos(a),np.sin(a);return np.c_[c*D[:,0]-s*D[:,1],s*D[:,0]+c*D[:,1],D[:,2]]
def photo(o,a,W):
    H=W//2;az=(.5-(np.arange(W)+.5)/W)*2*np.pi;el=(.5-(np.arange(H)+.5)/H)*np.pi;A,E=np.meshgrid(az,el);D=world(np.c_[(np.cos(E)*np.cos(A)).ravel(),(np.cos(E)*np.sin(A)).ravel(),np.sin(E).ravel()],a);out=np.empty((W*H,3),'u1')
    for i in range(0,len(D),500000):t,k,c=cast(o,D[i:i+500000]);c[k<0]=(150,185,228);out[i:i+500000]=np.clip(c+r.normal(0,5,c.shape),0,255)
    b=io.BytesIO();Image.fromarray(out.reshape(H,W,3)).save(b,'JPEG',quality=88);return b.getvalue(),W,H
f=os.path.join(d,'signs.e57')
if os.path.exists(f):os.remove(f)
e=pye57.E57(f,mode='w');T0=np.array([200.,300.,50.]);step=np.radians(.13)
for s in S:
    A,E=np.meshgrid(np.arange(-np.pi,np.pi,step),np.arange(np.radians(-55),np.radians(60),step));l=np.c_[(np.cos(E)*np.cos(A)).ravel(),(np.cos(E)*np.sin(A)).ravel(),np.sin(E).ravel()];t,k,c=cast(s['o'],world(l,s['a']));h=np.isfinite(t)&(t<45);p=l[h]*(t[h]+r.normal(0,.002,h.sum()))[:,None]
    e.write_scan_raw({'cartesianX':p[:,0],'cartesianY':p[:,1],'cartesianZ':p[:,2],'intensity':np.clip(c[h].mean(1)/255,0,1)},name=s['name'],rotation=np.array([np.cos(s['a']/2),0,0,np.sin(s['a']/2)]),translation=T0+s['o'])
im=e.image_file;root=im.root();v=L.VectorNode(root.get('images2D')) if root.isDefined('images2D') else None
if v is None:v=L.VectorNode(im,True);root.set('images2D',v)
F=lambda x:L.FloatNode(im,float(x));I=lambda x:L.IntegerNode(im,int(x))
for s in S:
    jpg,W,H=photo(s['o'],s['a'],4096);n=L.StructureNode(im);n.set('guid',L.StringNode(im,'{'+s['name']+'}'));n.set('name',L.StringNode(im,s['name']+' photo'));v.append(n);po=L.StructureNode(im);n.set('pose',po);ro=L.StructureNode(im);po.set('rotation',ro);tr=L.StructureNode(im);po.set('translation',tr)
    for i,x in zip('wxyz',(np.cos(s['a']/2),0,0,np.sin(s['a']/2))):ro.set(i,F(x))
    for i,x in zip('xyz',T0+s['o']):tr.set(i,F(x))
    sp=L.StructureNode(im);n.set('sphericalRepresentation',sp);b=L.BlobNode(im,len(jpg));sp.set('jpegImage',b);b.write(bytearray(jpg),0,len(jpg));sp.set('imageWidth',I(W));sp.set('imageHeight',I(H));sp.set('pixelWidth',F(2*np.pi/W));sp.set('pixelHeight',F(np.pi/H))
    if s is S[0]:open(os.path.join(d,'pano.jpg'),'wb').write(jpg)
e.close()
json.dump(dict(T0=T0.tolist(),signs=[dict(name=g[0],type=g[1],x=g[2],y=g[3],h=g[7]+g[6]) for g in G],trees=[dict(name=n,x=x,y=y,trunks=[2*c/.0254 for _,_,c in s]) for n,x,y,s in T]),open(os.path.join(d,'signs.json'),'w'));print('ok',os.path.getsize(f)//1000000,'MB')
