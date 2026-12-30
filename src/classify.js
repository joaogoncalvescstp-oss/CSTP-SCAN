/* Classes for a scan that has none. The points are gathered in half-foot cells, the shape of what lies round each cell is measured at five sizes
   (1.5 ft to 24 ft across), and a small trained network reads the class from that. A second network then looks again, knowing what the first one
   saw nearby, and the answers are evened out between neighbours. The weights are made by tools/train_classes.py from labelled scans.
   Units: US survey feet, as in the engine. */
function CSTPClassify(Eng,MODEL){
'use strict';
/* the network's own classes, and the LAS class each one becomes. Above 63 is free for own use: 65, 67 as for labelled scans, 69 vehicles */
const OUT=['ground','plants','building','vehicle','pole','fence','wire'],LAS=[2,5,6,69,67,65,14],NC=OUT.length;
const NAMES={0:'Not classified',1:'Other',2:'Ground',3:'Low plants',4:'Medium plants',5:'High plants, trees',6:'Building',7:'Noise',8:'Key points',9:'Water',10:'Rail',11:'Road',13:'Wire guard',14:'Wire',15:'Tower',16:'Wire connector',17:'Bridge deck',18:'High noise',65:'Fence',66:'Building seen from the street',67:'Pole or sign',68:'Plants',69:'Vehicle'};
const SIZE=[.5,1,2,4,8],PER=10,EXTRA=12,NF=SIZE.length*PER+EXTRA,CTX=3*NC;
/* what the classes in a file amount to: none at all, only the ground, or a full set. h counts the points of each class */
function state(h){let n=0,given=0,kinds=0;for(let k=0;k<256;k++){n+=h[k]||0;if(k>1&&k!==7&&k!==12&&k!==18&&h[k]>Math.max(20,1e-5*n)){given+=h[k];kinds++;}}
  if(!n||given<.02*n)return'none';const up=given-(h[2]||0)-(h[8]||0);return kinds<2||up<.005*n?'ground':'full';}
/* cells in a hash table: key -> row number */
class Cells{
  constructor(n){let k=1024;while(k<n*1.7)k*=2;this.m=k-1;this.key=new Float64Array(k).fill(-1);this.row=new Int32Array(k);this.n=0;}
  at(ix,iy,iz){return(Math.imul(ix,73856093)^Math.imul(iy,19349663)^Math.imul(iz,83492791))>>>0;}
  add(ix,iy,iz,key){let h=this.at(ix,iy,iz);h=(h^h>>>15)&this.m;while(this.key[h]!==-1){if(this.key[h]===key)return this.row[h];h=(h+1)&this.m;}this.key[h]=key;return this.row[h]=this.n++;}
  get(ix,iy,iz,key){let h=this.at(ix,iy,iz);h=(h^h>>>15)&this.m;while(this.key[h]!==-1){if(this.key[h]===key)return this.row[h];h=(h+1)&this.m;}return-1;}
}
const BIG=2097152,keyOf=(x,y,z)=>(z*BIG+y)*BIG+x;   // 21 bits each way: a site 200 miles across
/* eigenvalues of a symmetric 3x3 matrix, largest first, and how upright its longest and shortest directions are */
const ev=new Float64Array(5);
function eig(a,b,c,d,e,f){const q=(a+d+f)/3,p1=b*b+c*c+e*e,p2=(a-q)**2+(d-q)**2+(f-q)**2+2*p1,p=Math.sqrt(p2/6);if(!(p>1e-9)){ev[0]=ev[1]=ev[2]=q;ev[3]=ev[4]=0;return;}
  const A=(a-q)/p,D=(d-q)/p,F=(f-q)/p,B=b/p,C=c/p,E=e/p;let r=(A*(D*F-E*E)-B*(B*F-E*C)+C*(B*E-D*C))/2;r=r<-1?-1:r>1?1:r;const t=Math.acos(r)/3,l0=q+2*p*Math.cos(t),l2=q+2*p*Math.cos(t+2.0943951023931953),l1=3*q-l0-l2;
  ev[0]=l0;ev[1]=l1;ev[2]=Math.max(0,l2);ev[3]=up(a,b,c,d,e,f,l0);ev[4]=up(a,b,c,d,e,f,l2);}
// the vertical part of the direction that goes with l: the longest cross product of two rows
function up(a,b,c,d,e,f,l){const A=a-l,D=d-l,F=f-l;let best=0,z=0;const t=(x,y,w)=>{const n=x*x+y*y+w*w;if(n>best){best=n;z=w;}};t(b*e-c*D,c*b-A*e,A*D-b*b);t(b*F-c*e,c*c-A*F,A*e-b*c);t(D*F-e*e,e*c-b*F,b*e-D*c);return best>0?Math.abs(z)/Math.sqrt(best):0;}
/* half-foot cells, the shape round each at every size, and what stands above and below it. ground(x,y) gives the elevation of the ground.
   Returns the cell of each point (-1 for noise) and one row of numbers for each cell */
function measure(c,b,ground,say){
  const n=c.n,cs=SIZE[0],skip=i=>c.C[i]===7||c.C[i]===18;let z0=1e9;for(let i=0;i<n;i++)if(!skip(i)&&c.z[i]<z0)z0=c.z[i];
  const L=[],cell=new Int32Array(n).fill(-1);let any=false;
  {const T=new Cells(Math.min(n,6e6)*.8+1000);let H=T,cap=0;const ix=[],P=[];
    // first pass counts the cells so that the arrays fit
    const grow=()=>{const N=new Cells((H.m+1)*1.3);for(let h=0;h<=H.m;h++){const k=H.key[h];if(k===-1)continue;const x=k%BIG,r=Math.floor(k/BIG),y=r%BIG,z=Math.floor(r/BIG);let q=N.at(x,y,z);q=(q^q>>>15)&N.m;while(N.key[q]!==-1)q=(q+1)&N.m;N.key[q]=k;N.row[q]=H.row[h];}N.n=H.n;H=N;};
    for(let i=0;i<n;i++){if(skip(i))continue;const x=Math.floor((c.x[i]-b.x0)/cs)+1,y=Math.floor((c.y[i]-b.y0)/cs)+1,z=Math.floor((c.z[i]-z0)/cs)+1;cell[i]=H.add(x,y,z,keyOf(x,y,z));if(H.n>.62*H.m)grow();}
    const m=H.n,q={H,m,X:new Int32Array(m),Y:new Int32Array(m),Z:new Int32Array(m),w:new Float32Array(m),a:new Float32Array(m*3),M:new Float32Array(m*6),r:new Float32Array(m)};
    for(let h=0;h<=H.m;h++){const k=H.key[h];if(k===-1)continue;const j=H.row[h],r=Math.floor(k/BIG);q.X[j]=k%BIG;q.Y[j]=r%BIG;q.Z[j]=Math.floor(r/BIG);}
    const mid=j=>[b.x0+(q.X[j]-.5)*cs,b.y0+(q.Y[j]-.5)*cs,z0+(q.Z[j]-.5)*cs];
    for(let i=0;i<n;i++){const j=cell[i];if(j<0)continue;const x=c.x[i]-(b.x0+(q.X[j]-.5)*cs),y=c.y[i]-(b.y0+(q.Y[j]-.5)*cs),z=c.z[i]-(z0+(q.Z[j]-.5)*cs),k=j*6;q.w[j]++;q.a[j*3]+=x;q.a[j*3+1]+=y;q.a[j*3+2]+=z;q.M[k]+=x*x;q.M[k+1]+=x*y;q.M[k+2]+=x*z;q.M[k+3]+=y*y;q.M[k+4]+=y*z;q.M[k+5]+=z*z;if(c.NR&&c.NR[i]>1){q.r[j]++;any=true;}}
    q.pts=q.w.slice();
    // each cell counts once from here on, however many points fell in it: close to the scanner there are far more than further off
    for(let j=0;j<m;j++){const w=1/q.w[j],k=j*6,p=j*3,x=q.a[p]*=w,y=q.a[p+1]*=w,z=q.a[p+2]*=w;q.M[k]=q.M[k]*w-x*x;q.M[k+1]=q.M[k+1]*w-x*y;q.M[k+2]=q.M[k+2]*w-x*z;q.M[k+3]=q.M[k+3]*w-y*y;q.M[k+4]=q.M[k+4]*w-y*z;q.M[k+5]=q.M[k+5]*w-z*z;q.r[j]*=w;const s=mid(j);q.a[p]+=s[0];q.a[p+1]+=s[1];q.a[p+2]+=s[2];q.w[j]=1;}
    L.push(q);}
  const base=L[0],m=base.m;
  // each size up is made of the cells of the one before
  for(let s=1;s<SIZE.length;s++){const p=L[s-1],H=new Cells(p.m*.7+100),to=p.up=new Int32Array(p.m);for(let j=0;j<p.m;j++){const x=(p.X[j]+1)>>1,y=(p.Y[j]+1)>>1,z=(p.Z[j]+1)>>1;to[j]=H.add(x,y,z,keyOf(x,y,z));}
    const k=H.n,q={H,m:k,X:new Int32Array(k),Y:new Int32Array(k),Z:new Int32Array(k),w:new Float32Array(k),a:new Float32Array(k*3),M:new Float32Array(k*6),r:new Float32Array(k)};
    for(let j=0;j<p.m;j++){const t=to[j],w=p.w[j];q.X[t]=(p.X[j]+1)>>1;q.Y[t]=(p.Y[j]+1)>>1;q.Z[t]=(p.Z[j]+1)>>1;q.w[t]+=w;for(let u=0;u<3;u++)q.a[t*3+u]+=w*p.a[j*3+u];q.r[t]+=w*p.r[j];}
    for(let t=0;t<k;t++){for(let u=0;u<3;u++)q.a[t*3+u]/=q.w[t];q.r[t]/=q.w[t];}
    for(let j=0;j<p.m;j++){const t=to[j],w=p.w[j]/q.w[t],x=p.a[j*3]-q.a[t*3],y=p.a[j*3+1]-q.a[t*3+1],z=p.a[j*3+2]-q.a[t*3+2],a=j*6,o=t*6;q.M[o]+=w*(p.M[a]+x*x);q.M[o+1]+=w*(p.M[a+1]+x*y);q.M[o+2]+=w*(p.M[a+2]+x*z);q.M[o+3]+=w*(p.M[a+3]+y*y);q.M[o+4]+=w*(p.M[a+4]+y*z);q.M[o+5]+=w*(p.M[a+5]+z*z);}
    L.push(q);}
  // the shape of the 27 cells round each cell
  L.forEach((q,s)=>{say('Measuring shapes',(s+.2)/SIZE.length);const S=SIZE[s],F=q.F=new Float32Array(q.m*8),near=q.near=new Int32Array(q.m*7).fill(-1);
    for(let j=0;j<q.m;j++){const X=q.X[j],Y=q.Y[j],Z=q.Z[j],A=q.a[j*3],B=q.a[j*3+1],C=q.a[j*3+2];let w=0,x=0,y=0,z=0,a=0,d=0,e=0,f=0,g=0,h=0,r=0,k=0;
      for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++)for(let t=-1;t<=1;t++){const i=u||v||t?q.H.get(X+t,Y+v,Z+u,keyOf(X+t,Y+v,Z+u)):j;if(i<0)continue;if(!u+!v+!t>=2)near[j*7+(u?u<0?1:2:v?v<0?3:4:t?t<0?5:6:0)]=i;k++;const W=q.w[i],p=q.a[i*3]-A,o=q.a[i*3+1]-B,l=q.a[i*3+2]-C,M=q.M,n=i*6;w+=W;x+=W*p;y+=W*o;z+=W*l;a+=W*(M[n]+p*p);d+=W*(M[n+1]+p*o);e+=W*(M[n+2]+p*l);f+=W*(M[n+3]+o*o);g+=W*(M[n+4]+o*l);h+=W*(M[n+5]+l*l);r+=W*q.r[i];}
      x/=w;y/=w;z/=w;eig(a/w-x*x,d/w-x*y,e/w-x*z,f/w-y*y,g/w-y*z,h/w-z*z);const o=j*8,l0=Math.max(ev[0],1e-6),l1=Math.max(0,ev[1]);
      F[o]=Math.log1p(k)/3.33;F[o+1]=(l0-l1)/l0;F[o+2]=(l1-ev[2])/l0;F[o+3]=ev[2]/l0;F[o+4]=Math.sqrt(l0)/S;F[o+5]=ev[3];F[o+6]=ev[4];F[o+7]=any?r/w:-1;q.cz=q.cz||new Float32Array(q.m);q.cz[j]=C+z;}
    q.M=q.r=null;});
  // what stands in the same 2 ft and 8 ft of ground: how high it goes, how low, and how much of the height is filled
  const col=S=>{const g=new Eng.Grid(b,S,-99),lo=g.like(999),num=g.like(0),flr=g.like(0);return{g,lo,num,flr};},hg=new Float32Array(m);for(let j=0;j<m;j++)hg[j]=base.a[j*3+2]-ground(base.a[j*3],base.a[j*3+1]);
  const K=[2,8].map(col);for(const k of K)for(let j=0;j<m;j++){const i=k.g.k(base.a[j*3],base.a[j*3+1]),h=hg[j];if(h>k.g.v[i])k.g.v[i]=h;if(h>1&&h<k.lo.v[i])k.lo.v[i]=h;if(h>1)k.num.v[i]++;if(h<1)k.flr.v[i]++;}
  return{cell,m,L,hg,K,any,base};}
const cap=(v,a,b)=>v<a?a:v>b?b:v,lg=h=>Math.sign(h)*Math.log1p(Math.abs(h));
/* the numbers of cell j, into o from place p */
function row(Q,j,o,p){const{L,hg,K,base}=Q,x=base.a[j*3],y=base.a[j*3+1],z=base.a[j*3+2],h=hg[j];let t=j;
  for(let s=0;s<L.length;s++){const q=L[s],f=t*8;for(let i=0;i<8;i++)o[p++]=q.F[f+i];o[p++]=cap((z-q.cz[t])/SIZE[s],-2,2);o[p++]=q.near[t*7+1]>=0?1:0;if(q.up)t=q.up[t];}
  o[p++]=cap(h/5,-1,2);o[p++]=lg(h)/3;o[p++]=Math.min(1,Math.log1p(base.pts[j])/5);
  for(const k of K){const i=k.g.k(x,y),top=k.g.v[i],lo=k.lo.v[i];o[p++]=lg(top)/3;o[p++]=lg(top-h)/3;o[p++]=lo>900?-1:lg(lo)/3;o[p++]=Math.min(1,Math.log1p(k.num.v[i])/6);}
  o[p++]=K[0].flr.v[K[0].g.k(x,y)]>0?1:0;return p;}
/* a small network: layers of {n, w, b}, relu between them. X holds one row, the answer goes to y as shares that add to 1 */
function net(N){const T=N.map(l=>new Float64Array(l.n)),V=N.map(l=>{const m=l.w.length/l.n,v=new Float32Array(l.w.length);for(let i=0;i<l.n;i++)for(let j=0;j<m;j++)v[j*l.n+i]=l.w[i*m+j];return v;}),on=new Int32Array(256);
  // input by input, so that those relu set to 0 cost nothing
  return(X,y,at)=>{let a=X;for(let u=0;u<N.length;u++){const o=T[u],v=V[u],n=o.length,m=a.length;o.set(N[u].b);let c=0;for(let j=0;j<m;j++)if(a[j]!==0)on[c++]=j;let t=0;for(;t+3<c;t+=4){const e=on[t],f=on[t+1],g=on[t+2],h=on[t+3],p=a[e],q=a[f],r=a[g],s=a[h],E=e*n,F=f*n,G=g*n,H=h*n;for(let i=0;i<n;i++)o[i]+=v[E+i]*p+v[F+i]*q+v[G+i]*r+v[H+i]*s;}for(;t<c;t++){const q=a[on[t]],E=on[t]*n;for(let i=0;i<n;i++)o[i]+=v[E+i]*q;}if(u<N.length-1)for(let i=0;i<n;i++)if(o[i]<0)o[i]=0;a=o;}
    let t=-1e9,s=0;for(let i=0;i<NC;i++)if(a[i]>t)t=a[i];for(let i=0;i<NC;i++)s+=y[at+i]=Math.exp(a[i]-t);for(let i=0;i<NC;i++)y[at+i]/=s;};}
/* what the first look said round each cell: within 6 ft, within 12 ft, and in the 8 ft column of ground */
function context(Q,P){const{L,m,K,base}=Q,out=[];let to=new Int32Array(m);for(let j=0;j<m;j++)to[j]=j;
  for(let s=0;s<3;s++){const up=L[s].up;for(let j=0;j<m;j++)to[j]=up[to[j]];if(s<1)continue;const q=L[s+1],A=new Float32Array(q.m*NC),B=new Float32Array(q.m*NC),W=new Float32Array(q.m),N=q.H;for(let j=0;j<m;j++){const t=to[j];W[t]++;for(let i=0;i<NC;i++)A[t*NC+i]+=P[j*NC+i];}
    for(let t=0;t<q.m;t++){let w=0;const x=q.X[t],y=q.Y[t],z=q.Z[t],o=t*NC;for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++)for(let e=-1;e<=1;e++){const k=N.get(x+e,y+v,z+u,keyOf(x+e,y+v,z+u));if(k<0)continue;w+=W[k];for(let i=0;i<NC;i++)B[o+i]+=A[k*NC+i];}for(let i=0;i<NC;i++)B[o+i]/=w;}
    out.push([to.slice(),B]);}
  const g=K[1].g,A=new Float32Array(g.v.length*NC),W=new Float32Array(g.v.length),to2=new Int32Array(m);for(let j=0;j<m;j++){const k=to2[j]=g.k(base.a[j*3],base.a[j*3+1]);if(Q.hg[j]<1)continue;W[k]++;for(let i=0;i<NC;i++)A[k*NC+i]+=P[j*NC+i];}for(let k=0;k<W.length;k++)if(W[k])for(let i=0;i<NC;i++)A[k*NC+i]/=W[k];out.push([to2,A]);
  return(j,o,p)=>{for(const[t,B]of out){const k=t[j]*NC;for(let i=0;i<NC;i++)o[p++]=B[k+i];}};}
const unpack=M=>{const bin=typeof atob==='function'?atob(M.data):Buffer.from(M.data,'base64').toString('binary'),u=new Uint8Array(bin.length);for(let i=0;i<u.length;i++)u[i]=bin.charCodeAt(i);const v=new Int16Array(u.buffer);let k=0;
  return M.nets.map(N=>N.map(l=>{const w=new Float32Array(l.n*l.m),b=new Float32Array(l.n);for(let i=0;i<w.length;i++)w[i]=v[k++]*l.s;for(let i=0;i<l.n;i++)b[i]=v[k++]*l.t;return{n:l.n,w,b};}));};
/* the class of every point, 0 to 255 as in a LAS file, and how sure it is of each, in percent. A big scan is done in blocks that overlap,
   so that the cells of only one are held at a time */
// the second look is spared where the first is this sure, and so is all that lies round it
const SURE=.9;
const FULL=1.5e6,EDGE=20;
function run(c,b,ground,say,full=FULL){if(c.n<=full*1.3)return some(c,b,ground,say);const cls=new Uint8Array(c.n),sure=new Uint8Array(c.n),B=[];
  const cut=(q,ids)=>{if(ids.length<=full||Math.max(q.x1-q.x0,q.y1-q.y0)<4*EDGE){B.push([q,ids]);return;}const wide=q.x1-q.x0>=q.y1-q.y0,A=wide?c.x:c.y,s=[];for(let i=0,k=Math.max(1,ids.length/4000|0);i<ids.length;i+=k)s.push(A[ids[i]]);s.sort((x,y)=>x-y);const [lo,hi]=wide?[q.x0,q.x1]:[q.y0,q.y1],m=Math.min(hi-2*EDGE,Math.max(lo+2*EDGE,s[s.length>>1]));let k=0;for(const i of ids)if(A[i]<m)k++;const L=new Uint32Array(k),R=new Uint32Array(ids.length-k);let u=0,v=0;for(const i of ids)if(A[i]<m)L[u++]=i;else R[v++]=i;cut(wide?{...q,x1:m}:{...q,y1:m},L);cut(wide?{...q,x0:m}:{...q,y0:m},R);};
  cut(b,Uint32Array.from({length:c.n},(_,i)=>i));
  B.forEach(([q,ids],t)=>{const more=[],x0=q.x0-EDGE,x1=q.x1+EDGE,y0=q.y0-EDGE,y1=q.y1+EDGE;B.forEach(([o,L],u)=>{if(u===t||o.x0>x1||o.x1<x0||o.y0>y1||o.y1<y0)return;for(const i of L){const x=c.x[i],y=c.y[i];if(x>=x0&&x<=x1&&y>=y0&&y<=y1)more.push(i);}});
    const m=ids.length,n=m+more.length,o={n};for(const k of['x','y','z','C','NR']){const A=c[k],a=o[k]=new A.constructor(n);for(let i=0;i<m;i++)a[i]=A[ids[i]];for(let i=m;i<n;i++)a[i]=A[more[i-m]];}
    const r=some(o,{x0:Math.max(b.x0,x0),y0:Math.max(b.y0,y0),x1:Math.min(b.x1,x1),y1:Math.min(b.y1,y1)},ground,(a,p)=>say(`Block ${t+1} of ${B.length}: ${a.toLowerCase()}`,p));for(let i=0;i<m;i++){cls[ids[i]]=r.cls[i];sure[ids[i]]=r.sure[i];}});
  return{cls,sure};}
function some(c,b,ground,say){const Q=measure(c,b,ground,say),{m,base}=Q,[n1,n2]=unpack(MODEL).map(net),P=new Float32Array(m*NC),R=new Float32Array(m*NC),X=new Float32Array(NF),Y=new Float32Array(NF+CTX);
  for(let j=0;j<m;j++){if(!(j&8191))say('Naming the points, first look',j/m);row(Q,j,X,0);n1(X,P,j*NC);}
  const ctx=context(Q,P);for(let j=0;j<m;j++){if(!(j&8191))say('Naming the points, second look',j/m);const o=j*NC;let k=0;for(let i=1;i<NC;i++)if(P[o+i]>P[o+k])k=i;ctx(j,Y,NF);if(P[o+k]>SURE&&Y[NF+k]>SURE&&Y[NF+NC+k]>SURE){for(let i=0;i<NC;i++)R[o+i]=P[o+i];continue;}row(Q,j,Y,0);n2(Y,R,o);}
  // neighbours even each other out
  say('Evening out');let A=R,B=P;const near=base.near;for(let it=0;it<2;it++){for(let j=0;j<m;j++){let w=1;const o=j*NC;for(let i=0;i<NC;i++)B[o+i]=A[o+i];for(let d=1;d<7;d++){const k=near[j*7+d];if(k<0)continue;w+=.5;for(let i=0;i<NC;i++)B[o+i]+=.5*A[k*NC+i];}for(let i=0;i<NC;i++)B[o+i]/=w;}[A,B]=[B,A];}
  const K=new Uint8Array(m),S=new Uint8Array(m);for(let j=0;j<m;j++){let k=0;for(let i=1;i<NC;i++)if(A[j*NC+i]>A[j*NC+k])k=i;const h=Q.hg[j];K[j]=k===1?h<1.64?3:h<6.56?4:5:LAS[k];S[j]=Math.round(100*A[j*NC+k]);}
  const cls=new Uint8Array(c.n),sure=new Uint8Array(c.n);for(let i=0;i<c.n;i++){const j=Q.cell[i];if(j<0){cls[i]=c.C[i];sure[i]=100;}else{cls[i]=K[j];sure[i]=S[j];}}return{cls,sure};}
return{run,measure,row,context,net,unpack,state,NAMES,OUT,LAS,NF,NC,CTX};
}
if(typeof module!=='undefined')module.exports=CSTPClassify;
