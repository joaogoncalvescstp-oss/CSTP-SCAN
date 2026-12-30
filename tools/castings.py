"""Trains the small network in src/castings.js that finds manhole covers and drain grates.
  python3 tools/castings.py part.flat marks.json net.pt all0 4800 clean.flat ...    # the digit is the seed; fold0 to fold3 leave a quarter out and grade on it
  python3 tools/castings.py pack data/castings.json a.pt b.pt         # the page averages the networks packed together
part.flat: int32 n, then float32 x, y, brightness, height of n ground points in feet, as made by flat() in src/castings.js
marks.json: {"35": [[x, y, width, depth], ...] covers, "36": [...] drains}
Data: SUD-ROAD, https://zenodo.org/records/23528547, CC BY 4.0 (Qiu et al. 2026). Needs numpy, scipy and torch."""
import sys,json,base64,time,os
for k in('OMP_NUM_THREADS','OPENBLAS_NUM_THREADS'):os.environ.setdefault(k,'1')
import numpy as np
from scipy.spatial import cKDTree
import torch,torch.nn as nn,torch.nn.functional as fn
CELL,OUT=.2,.4;PATCH=63  # cells; odd, so a turned picture and its answer still fit
class Net(nn.Module):
    def __init__(s,w=(10,14,14,16,16)):
        super().__init__();s.c=nn.ModuleList();p=4
        for i,q in enumerate(w):s.c.append(nn.Conv2d(p,q,5 if i==0 else 3,stride=2 if i==0 else 1));p=q
        s.o=nn.Conv2d(p,2,1);s.o.bias.data.fill_(-3)
    def forward(s,x):
        for c in s.c:x=fn.leaky_relu(c(x),.1)
        return s.o(x)
def raster(x,y,V,h,n):
    """the four pictures the network sees, the same as picture() in castings.js: brightness, speckle, points, height"""
    ok=(x>=0)&(y>=0)&(x<n*CELL)&(y<n*CELL);k=(y[ok]/CELL).astype(int)*n+(x[ok]/CELL).astype(int);b=lambda w=None:np.bincount(k,w,n*n).reshape(n,n)
    N=b();q=np.maximum(N,1);C=np.pad(N,((13,12),(13,12))).cumsum(0).cumsum(1);L=(C[25:,25:]-C[:-25,25:]-C[25:,:-25]+C[:-25,:-25])/625;V=V[ok]
    return np.stack([b(V)/q/2,b(np.abs(V))/q/2,np.minimum(2,N/(L+.05))/2,np.clip(b(h[ok])/q*8,-1,1)]).astype('f4')
class Data:
    def __init__(s,f,g,keep):
        n=int(np.fromfile(f,'i4',1)[0]);a=np.fromfile(f,'f4',offset=4).reshape(4,n);a=a[:,np.random.default_rng(0).random(n)<.5] if n>1e7 else a;n=a.shape[1];s.x0,s.y0=a[0].min(),a[1].min();s.nx=int(np.ptp(a[0])/2)+2;s.ny=int(np.ptp(a[1])/2)+2;k=((a[1]-s.y0)/2).astype(int)*s.nx+((a[0]-s.x0)/2).astype(int);o=np.argsort(k,kind='stable');s.a=a[:,o];s.i=np.searchsorted(k[o],np.arange(s.nx*s.ny+1))
        s.hard=[]
        m=[[p[0],p[1],t,p[2],p[3]] for t,q in enumerate(('35','36')) for p in g[q] if max(p[2],p[3])<4.2];s.all=np.array(m).reshape(-1,5);s.keep=keep;s.m=s.all[keep(s.all[:,1])];w=np.arange(0,n,997);w=w[keep(s.a[1][w])];s.free=s.a[:2,w].T;s.hard=[]
    def near(s,x,y,r):
        i0,i1=max(0,int((x-r-s.x0)/2)),min(s.nx-1,int((x+r-s.x0)/2));q=[]
        for j in range(max(0,int((y-r-s.y0)/2)),min(s.ny-1,int((y+r-s.y0)/2))+1):q.append(np.arange(s.i[j*s.nx+i0],s.i[j*s.nx+i1+1]))
        return s.a[:,np.concatenate(q)] if q else s.a[:,:0]
    clean=[]  # streets from other kinds of scanner; the few covers in them, if any, are in name.flat.json
    def lid(s,r,P,V,h,at):
        """puts a cover from the marked road, or a grate of the Saint Paul size (35 1/4 x 17 3/4 in, plates 2211 and 2212), on other points"""
        if r.random()<.6:
            e=s.m[s.m[:,2]==0];e=e[r.integers(len(e))];rad=max(e[3],e[4])/2+.12;q=s.near(e[0],e[1],3);u=np.nonzero(np.hypot(*(P-at).T)<rad)[0]
            if len(u)<5 or q.shape[1]<50:return P,V,h,None
            a=r.uniform(0,6.3);v=(P[u]-at)@np.array([[np.cos(a),-np.sin(a)],[np.sin(a),np.cos(a)]])+e[:2];i=cKDTree(q[:2].T).query(v,3)[1][np.arange(len(u)),r.integers(0,3,len(u))];V=V.copy();h=h.copy();V[u]=q[2][i];h[u]+=q[3][i]-np.median(q[3]);k=np.ones(len(P),bool);k[u]=r.random(len(u))>r.uniform(0,.35);return P[k],V[k],h[k],(at[0],at[1],0)
        a=r.uniform(0,6.3);v=(P-at)@np.array([[np.cos(a),-np.sin(a)],[np.sin(a),np.cos(a)]]);f=r.uniform(.8,1.1);l,w=2.94*f,1.48*f;on=(abs(v[:,0])<l/2)&(abs(v[:,1])<w/2)
        if on.sum()<5:return P,V,h,None
        b=r.uniform(.18,.4);sl=((v[:,0]+9)%b<b*r.uniform(.4,.65))&(abs(abs(v[:,1])-w*.25)<w*r.uniform(.15,.22)) if r.random()<.75 else ((v[:,1]+9)%b<b*.5)&(abs(v[:,0])<l*.45)
        V=V.copy();h=h.copy();m=r.uniform(-2.2,.6);V[on]=m+r.normal(0,r.uniform(.6,1.5),on.sum());z=on&sl;V[z]-=r.uniform(0,1.5);h[z]-=r.uniform(.02,.5,z.sum());k=~z|(r.random(len(P))>r.uniform(.2,.9))|False;k&=h>-.6;return P[k],np.clip(V[k],-5,3),h[k],(at[0],at[1],1)
    def patch(s,r):
        n=PATCH+0;t=r.random();size=n*CELL;put=[]
        if len(s.clean) and r.random()<.45:
            C=s.clean[r.integers(len(s.clean))];p=C.hard[r.integers(len(C.hard))] if len(C.hard) and r.random()<.6 else C.free[r.integers(len(C.free))];c=np.array(p)+r.uniform(-3,3,2);q=C.near(c[0],c[1],size*.79);q=q[:,r.random(q.shape[1])<r.choice([.15,.3,.6,1,1])]
        else:C=s
        if C is not s:pass
        elif t<.5:p=s.m[r.integers(len(s.m))][:2]
        elif t<.8 and len(s.hard):p=s.hard[r.integers(len(s.hard))]
        else:p=s.free[r.integers(len(s.free))]
        if C is s:c=np.array(p)+r.uniform(-3,3,2);q=s.near(c[0],c[1],size*.79)
        d=r.choice([14,18,25,40,60,100,130]);a0=max(1.,q.shape[1]/((size*1.58)**2+1));w=r.random(q.shape[1])<(min(1,d/max(a0,1.)) if C is s else 1);q=q[:,w]
        th=r.uniform(0,2*np.pi);sx=r.choice([-1,1]);k=np.exp(r.uniform(-.08,.12));R=np.array([[np.cos(th)*sx,-np.sin(th)*sx],[np.sin(th),np.cos(th)]])*k
        T=lambda P:(P-c)@R.T+size/2
        P=T(q[:2].T);V=q[2]*np.exp(r.normal(0,.15))+r.normal(0,.12);h=q[3]+r.normal(0,.02)
        if r.random()<(.55 if C is not s else .12):
            at=r.uniform(3,size-3,2)
            if C is not s or np.hypot(*(T(s.all[:,:2])-at).T).min()>4:
                P,V,h,e=s.lid(r,P,V,h,at)
                if e:put.append(e)
        if r.random()<.3:V=V+r.normal(0,r.uniform(0,.8),len(V))
        if r.random()<.3:h=h*0+r.normal(0,.02,len(h))
        if C is s and r.random()<.6:  # the road was cut out of its scan: put something where nothing is, so an edge of the data means nothing
            g=np.zeros((14,14),bool);u=(P/1.).astype(int);ok=(u>=0).all(1)&(u<14).all(1);g[u[ok,1],u[ok,0]]=1;m=int(d*196);e=r.uniform(0,14,(m,2));e=e[~g[e[:,1].astype(int),e[:,0].astype(int)]];P=np.vstack([P,e]);V=np.concatenate([V,np.clip(r.normal(r.uniform(-1,3),r.uniform(.3,1.2),len(e)),-5,3)]);h=np.concatenate([h,r.normal(r.uniform(-.1,.15),.03,len(e))])
        X=raster(P[:,0],P[:,1],np.clip(V,-5,3),h,n);m=(n-5)//2+1-8;Y=np.zeros((2,m,m),'f4');W=np.ones((2,m,m),'f4');g=(np.arange(m)*2+2+8+.5)*CELL;gx,gy=np.meshgrid(g,g)
        for e in ([[*T(e[None,:2])[0],e[2]] for e in C.all])+put:
            v=np.array(e[:2])
            if (v<-3).any()or(v>size+3).any():continue
            D=np.hypot(gx-v[0],gy-v[1]);t=int(e[2]);on=D<.45;Y[t][on]=1;W[t][(D<1.3)&~on]=0;W[1-t][D<1.]=.3
        return X,Y,W
def scan(net,D,box,q,rng):
    """whole area at q points per sq ft: peaks as x, y, class, p"""
    a=D.a;m=(a[1]>=box[0]-8)&(a[1]<box[1]+8);a=a[:,m];x0,y0=a[0].min(),a[1].min();A=np.unique((a[0]//1).astype('i8')*100000+(a[1]//1).astype('i8')).size;a=a[:,rng.random(a.shape[1])<q*A/a.shape[1]];out=[];S=300
    with torch.no_grad():
        for ty in np.arange(y0,a[1].max(),S*CELL-10):
            r=a[:,(a[1]>=ty)&(a[1]<ty+S*CELL)]
            for tx in np.arange(x0,a[0].max(),S*CELL-10):
                c=r[:,(r[0]>=tx)&(r[0]<tx+S*CELL)]
                if c.shape[1]<200:continue
                X=raster(c[0]-tx,c[1]-ty,c[2],c[3],S);P=torch.sigmoid(net(torch.from_numpy(X)[None]))[0];M=fn.max_pool2d(P[None],7,1,3)[0];t,j,i=torch.nonzero((P==M)&(P>.05),as_tuple=True)
                for t,j,i in zip(t.tolist(),j.tolist(),i.tolist()):out.append((tx+(2*i+10.5)*CELL,ty+(2*j+10.5)*CELL,t,float(P[t,j,i])))
    out=sorted(out,key=lambda p:-p[3])[:1500];K=[]
    for p in out:
        if box[0]<=p[1]<box[1] and all(np.hypot(p[0]-k[0],p[1]-k[1])>1.9 or p[2]!=k[2] for k in K):K.append(p)
    return K
def grade(K,D,box,th):
    s=[]
    for t in(0,1):
        G=D.all[(D.all[:,2]==t)&(D.all[:,1]>=box[0])&(D.all[:,1]<box[1])];used=set();f=0
        for p in K:
            if p[2]!=t or p[3]<th[t]:continue
            d=np.hypot(G[:,0]-p[0],G[:,1]-p[1]) if len(G) else np.array([9.]);i=int(d.argmin())
            if d[i]<1.6:used.add(i)
            elif d[i]>3:f+=1
        s.append((len(used),len(G),f))
    return s
def train(D,box,steps,seed,log=True):
    torch.manual_seed(seed);torch.set_num_threads(1);r=np.random.default_rng(seed);net=Net();o=torch.optim.AdamW(net.parameters(),2.5e-3,weight_decay=1e-2);sch=torch.optim.lr_scheduler.OneCycleLR(o,5e-3,steps);t0=time.time();pool=[D.patch(r) for _ in range(300)];at=0
    def turned(p):
        k=int(r.integers(4));p=[np.rot90(a,k,(1,2)) for a in p];return [a[:,:,::-1] for a in p] if r.random()<.5 else p
    for i in range(steps):
        # making pictures is the slow part, so each is used about four times, turned another way
        for _ in range(6):
            if len(pool)<900:pool.append(D.patch(r))
            else:pool[at%900]=D.patch(r);at+=1
        X,Y,W=map(lambda a:torch.from_numpy(np.stack(a).copy()),zip(*[turned(pool[r.integers(len(pool))]) for _ in range(24)]));z=net(X);p=torch.sigmoid(z);l=fn.binary_cross_entropy_with_logits(z,Y,reduction='none');f=(l*W*torch.where(Y>0,3.*(1-p)**1.5,1.*p**1.5)).sum()/(Y.sum()+20);o.zero_grad();f.backward();nn.utils.clip_grad_norm_(net.parameters(),5);o.step();sch.step()
        if i in(steps//4,steps//2,3*steps//4):  # look at what fools it
            D.hard=[p[:2] for q in(25,80) for p in scan(net,D,(-1e9,1e9),q,r) if D.keep(np.array([p[1]]))[0] and p[3]>.2 and np.hypot(D.all[:,0]-p[0],D.all[:,1]-p[1]).min()>2.5]
            for C in D.clean:C.hard=[p[:2] for p in scan(net,C,(-1e9,1e9),float(r.choice([20,60,200])),r) if p[3]>.15 and (len(C.all)==0 or np.hypot(C.all[:,0]-p[0],C.all[:,1]-p[1]).min()>2.5)]
            if log:print([len(C.hard) for C in D.clean],end=' ');print(seed,i,'loss',round(float(f),3),'hard',len(D.hard),round(time.time()-t0),'s',flush=True)
    return net
def save(nets,f):
    L=[]
    for net in nets:
        q=[]
        for c in list(net.c)+[net.o]:
            w=c.weight.detach().numpy();s=np.abs(w).reshape(len(w),-1).max(1)/127+1e-9;q.append({'n':w.shape[0],'m':w.shape[1],'k':w.shape[2],'s':[float(f'{v:.4g}') for v in s],'b':[float(f'{v:.4g}') for v in c.bias.detach().numpy()],'w':base64.b64encode(np.round(w/s[:,None,None,None]).astype('i1').tobytes()).decode()})
        L.append(q)
    json.dump({'about':'SUD-ROAD, zenodo.org/records/23528547, CC BY 4.0, Qiu et al. 2026','nets':L},open(f,'w'),separators=(',',':'))
if __name__=='__main__' and sys.argv[1]=='pack':  # pack out.json a.pt b.pt
    L=[]
    for f in sys.argv[3:]:n=Net();n.load_state_dict(torch.load(f));L.append(n)
    save(L,sys.argv[2])
elif __name__=='__main__':
    f,g,out=sys.argv[1:4];G=json.load(open(g));mode=sys.argv[4] if len(sys.argv)>4 else 'all';steps=int(sys.argv[5]) if len(sys.argv)>5 else 3000
    Data.clean=[Data(q,json.load(open(q+'.json')) if os.path.exists(q+'.json') else {'35':[],'36':[]},lambda y:y>-1e9) for q in sys.argv[6:]]
    ys=np.sort([p[1] for k in G for p in G[k]]);
    if mode.startswith('fold'):
        k=int(mode[4:]);e=np.quantile(ys,np.linspace(0,1,5));e[0]=-1e9;e[-1]=1e9;b=(e[k],e[k+1]);D=Data(f,G,lambda y:(y<b[0]-8)|(y>b[1]+8));net=train(D,b,steps,k);torch.save(net.state_dict(),out)
        for q in(15,20,40,100):
            K=scan(net,D,b,q,np.random.default_rng(5));print('RES',k,q,json.dumps({t:grade(K,D,b,(t,t)) for t in(.3,.4,.5,.6,.7,.8)}),flush=True)
    else:
        s=int(mode[3:]or 0);D=Data(f,G,lambda y:y>-1e9);net=train(D,None,steps,s);torch.save(net.state_dict(),out)
