"""A made-up three-span bridge of known size for trying the Model tools (needs numpy, trimesh, embreex, laspy, lazrs, mapbox_earcut, shapely).
   python3 make_mock_bridge.py out.laz [out.txt]      US survey feet, in Ramsey County coordinates, coloured, seen from ten scanner set-ups,
so what one set-up cannot see is missing or thin, as in a real scan. out.txt lists every true size. It is not a real bridge."""
import sys,numpy as np,trimesh,laspy
from shapely.geometry import Polygon
R=np.random.default_rng(7);ORG=np.array([574200.,162350.,0.]);TURN=np.radians(23.);GRADE=.012;NOISE=.006
M=[];TXT=[]
top=lambda x:920.+GRADE*x                      # underside of the deck at station x
def add(m,col,ref,cls,name=None):M.append((m,np.array(col,float),ref,cls))
def fi(v):n=round(v*192);f,n=divmod(n,192);i,s=divmod(n,16);g=np.gcd(s,16) if s else 1;return f"{f}'-{i}"+(f" {s//g}/{16//g}" if s else '')+'"'
def tell(n,*a):TXT.append(f"{n:<34}"+', '.join(f"{t} {v:.3f} ft ({fi(v)})" for t,v in a))
def loft(secs):
    """solid through outlines of equal count, [[(x,y,z)...],...], the first and last closed"""
    n=len(secs[0]);v=np.array(secs,float).reshape(-1,3);f=[]
    for i in range(len(secs)-1):
        for j in range(n):a=i*n+j;b=i*n+(j+1)%n;f+=[[a,b,b+n],[a,b+n,a+n]]
    for k,o in((0,0),(-1,(len(secs)-1)*n)):
        P=np.array(secs[k],float);q=P-P.mean(0);ax=np.linalg.svd(q)[2][:2];import mapbox_earcut as E
        t=E.triangulate_float64(q@ax.T,np.array([n],np.uint32)).reshape(-1,3);f+=(t+o).tolist()
    return trimesh.Trimesh(v,f,process=False)
box=lambda x0,x1,y0,y1,z0,z1:loft([[(x,y0,z0),(x,y1,z0),(x,y1,z1),(x,y0,z1)] for x in(x0,x1)])
def cyl(x,y,r0,r1,z0,z1,n=72):t=np.arange(n)*2*np.pi/n;return loft([[(x+r*np.cos(a),y+r*np.sin(a),z) for a in t] for r,z in((r0,z0),(r1,z1))])
CONC=(172,168,158);STEEL=(120,92,74);DECK=(150,150,148)
TXT+=['MOCK BRIDGE. Made up for testing, not a real structure. All sizes in US survey feet.','Three spans of 60, 70 and 60 ft on a 1.2% grade. Joints between girders are 0.25 ft.','']
Y=[-16,-8,0,8,16]
# spans 1 and 3: steel plate girders, 4'-0" deep, flanges 1'-4" by 1 1/2", web 3/4"
D,FW,FT,WT=4.,16/12,1.5/12,.75/12
def ibeam(x0,x1,y):
    def s(x):
        t=top(x);h=FW/2;w=WT/2;P=[(-h,0),(-h,-FT),(-w,-FT),(-w,-D+FT),(-h,-D+FT),(-h,-D),(h,-D),(h,-D+FT),(w,-D+FT),(w,-FT),(h,-FT),(h,0)];return[(x,y+a,t+b) for a,b in P]
    return loft([s(x0),s(x1)])
for n,(a,b) in((1,(.5,59.875)),(3,(130.125,189.5))):
    for y in Y:add(ibeam(a,b,y),STEEL,.35,17)
    tell(f'Span {n}: 5 steel I-girders',('length',b-a),('depth',D),('flange width',FW),('flange',FT),('web',WT),('spacing',8))
# span 2: concrete beams 1'-8" wide, 3'-0" deep at mid span and 4'-6" at the ends (parabola)
dep=lambda x:3.+1.5*((x-95)/34.875)**2
for y in Y:add(loft([[(x,y-10/12,top(x)-dep(x)),(x,y+10/12,top(x)-dep(x)),(x,y+10/12,top(x)),(x,y-10/12,top(x))] for x in np.linspace(60.125,129.875,29)]),CONC,.55,17)
tell('Span 2: 5 haunched concrete beams',('length',69.75),('width',20/12),('depth at mid span',3.),('depth at the ends',4.5),('spacing',8))
# deck, barriers
X=(-2,192);add(loft([[(x,-20,top(x)),(x,20,top(x)),(x,20,top(x)+.75),(x,-20,top(x)+.75)] for x in X]),DECK,.5,17)
for s in(-1,1):add(loft([[(x,s*20,top(x)+.75),(x,s*18.5,top(x)+.75),(x,s*19.2,top(x)+3.6),(x,s*20,top(x)+3.6)] for x in X]),CONC,.6,17)
tell('Deck',('width',40),('thickness',.75))
# bents: cap under both spans' girder ends, with bearing blocks
low=lambda x:top(x)-4.5
def bent(x,kind):
    zt=low(x)-.35;add(box(x-2,x+2,-19,19,zt-4,zt),CONC,.6,17)
    for y in Y:
        for e,d in((-1.1,D if x<90 else dep(x)),(1.1,dep(x) if x<90 else D)):add(box(x+e-.6,x+e+.6,y-.75,y+.75,zt,top(x+e)-d+.02),(90,90,95),.3,17)
    return zt-4
G0=893.;z=bent(60,1)
for y in(-13,0,13):add(cyl(60,y,1.5,1.5,G0-1,z),CONC,.6,17)
tell('Bent 1: cap',('length',38),('width',4),('depth',4));tell('Bent 1: 3 round columns',('diameter',3),('about, height',z-G0),('spacing',13))
z=bent(130,2)
for y in(-13,0,13):add(box(130-1.25,130+1.25,y-1.5,y+1.5,G0-1,z),CONC,.6,17)
tell('Bent 2: cap',('length',38),('width',4),('depth',4));tell('Bent 2: 3 rectangular columns',('along bridge',2.5),('across',3),('about, height',z-G0),('spacing',13))
# abutments with wing walls
for x,s in((0,-1),(190,1)):
    zs=top(x)-D-.35;add(box(*sorted((x-s*1.5,x+s*3)),-20,20,G0-1,zs),CONC,.6,17);add(box(*sorted((x+s*1.2,x+s*3)),-20,20,zs-.1,top(x)+.7),CONC,.6,17)
    for y in Y:add(box(x-s*.9-.5,x-s*.9+.5,y-.7,y+.7,zs,top(x)-D+.02),(90,90,95),.3,17)
    for w in(-1,1):add(box(*sorted((x+s*2.9,x+s*22)),*sorted((w*20,w*18.8)),G0-1,top(x)+.7),CONC,.6,17)
    add(loft([[(q,-18.8,G0-1),(q,18.8,G0-1),(q,18.8,top(x)+.7),(q,-18.8,top(x)+.7)] for q in sorted((x+s*3,x+s*22))]),DECK,.5,2)
TXT.append('Abutments: face at stations 1.5 and 188.5, seat 4 ft 6 in deep, 40 ft wide')
# the ground: a road under span 2, gentle banks elsewhere, and a few things that stand in the way
def gz(x,y):return G0+.7*np.clip((np.abs(x-95)-26)/9,0,1)+.18*np.sin(x/17)*np.cos(y/13)*(np.abs(x-95)>30)
gx,gy=np.meshgrid(np.arange(-60,251,2.),np.arange(-90,91,2.));v=np.c_[gx.ravel(),gy.ravel(),gz(gx,gy).ravel()];r,c=gx.shape;i=np.arange(r*c).reshape(r,c);q=np.c_[i[:-1,:-1].ravel(),i[:-1,1:].ravel(),i[1:,1:].ravel(),i[1:,:-1].ravel()];add(trimesh.Trimesh(v,np.r_[q[:,[0,1,2]],q[:,[0,2,3]]],process=False),(140,128,96),.3,2)
def car(x,y,c):add(box(x-3,x+3,y-7.5,y+7.5,G0+.8,G0+2.8),c,.5,1);add(box(x-2.7,x+2.7,y-3.5,y+4,G0+2.8,G0+4.8),(40,46,56),.1,1)
car(86,-34,(190,40,40));car(103,12,(235,235,235))
for x,y,h in((30,-48,24),(150,52,28),(20,44,20),(172,-46,18)):
    add(cyl(x,y,.6,.4,G0-1,G0+h*.55),(96,72,50),.3,5)
    for _ in range(14):p=np.array([x,y,G0+h*.68])+R.normal(0,1,3)*[h*.13,h*.13,h*.12];m=trimesh.creation.icosphere(1,R.uniform(.05,.11)*h);m.vertices*=1+R.uniform(-.2,.2,(len(m.vertices),1));m.apply_translation(p);add(m,(92,112,58),.45,5)
mesh=trimesh.util.concatenate([m for m,*_ in M]);own=np.concatenate([np.full(len(m.faces),i) for i,(m,*_) in enumerate(M)])
from trimesh.ray.ray_pyembree import RayMeshIntersector
ray=RayMeshIntersector(mesh);print(len(mesh.faces),'faces')
ST=[(28,-8,5),(32,9,5.2),(82,-26,5),(108,27,5.1),(95,0,5),(158,8,5),(162,-9,5.2),(60,-50,5),(135,52,5),(95,0,top(95)-G0+.75+5.3)];step=np.radians(.115);P=[];C=[];I=[];K=[]
for sx,sy,h in ST:
    o=np.array([sx,sy,(G0 if h<15 else gz(sx,sy))+h]);o[2]=gz(np.array(sx),np.array(sy))+h
    az,el=np.meshgrid(np.arange(0,2*np.pi,step)+R.uniform(0,step),np.arange(np.radians(-58),np.radians(88),step));az=az.ravel();el=el.ravel()
    keep=R.random(len(az))<np.cos(el)*.72;az=az[keep];el=el[keep];d=np.c_[np.cos(el)*np.cos(az),np.cos(el)*np.sin(az),np.sin(el)]
    f=ray.intersects_first(np.tile(o,(len(d),1)),d);ok=f>=0;f=f[ok];d=d[ok];n=mesh.face_normals[f];p0=mesh.triangles[f][:,0];t=((p0-o)*n).sum(1)/(d*n).sum(1);far=(t<170)&(np.abs((d*n).sum(1))>.03);t=t[far];d=d[far];f=f[far];n=n[far]
    p=o+d*(t+R.normal(0,NOISE,len(t)))[:,None];j=own[f];col=np.array([m[1] for m in M])[j];sh=.62+.38*np.abs(n@np.array([.4,.5,.77]));road=(j==[i for i,m in enumerate(M) if m[3]==2 and len(m[0].faces)>5000][0])&(np.abs(p[:,0]-95)<24);col[road]=(92,92,96)
    P.append(p);C.append(np.clip(col*sh[:,None]*R.normal(1,.05,(len(p),1)),0,255));I.append(np.array([m[2] for m in M])[j]*np.abs((d*n).sum(1))**.3*(1-t*.002));K.append(np.array([m[3] for m in M])[j]);print('set-up',len(p))
P=np.concatenate(P);C=np.concatenate(C);I=np.concatenate(I);K=np.concatenate(K)
# thin it as a scanner program does on export: at most a point per 0.1 ft cell
k=np.unique(np.floor(P/.1).astype(np.int64)@np.array([1,1<<21,1<<42]),return_index=True)[1];k.sort();P,C,I,K=P[k],C[k],I[k],K[k]
c,s=np.cos(TURN),np.sin(TURN);Q=np.c_[P[:,0]*c-P[:,1]*s,P[:,0]*s+P[:,1]*c,P[:,2]]+ORG
h=laspy.LasHeader(point_format=2,version='1.2');h.scales=[.001]*3;h.offsets=np.floor(Q.min(0));L=laspy.LasData(h);L.x,L.y,L.z=Q.T;L.intensity=np.clip(I*65535,0,65535).astype('u2');L.red,L.green,L.blue=(C*257).astype('u2').T;L.classification=K.astype('u1');L.write(sys.argv[1]);print(len(P),'points',Q.min(0),Q.max(0))
TXT+=['','Station 0 is at E %.1f N %.1f; the bridge runs %.1f degrees north of east.'%(ORG[0],ORG[1],np.degrees(TURN)),'Scanner noise: %.3f ft. Undersides, backs and tops that no set-up could see are missing on purpose.'%NOISE]
if len(sys.argv)>2:open(sys.argv[2],'w').write('\n'.join(TXT)+'\n')
