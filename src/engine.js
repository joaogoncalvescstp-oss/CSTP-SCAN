/* CSTP-SCAN extraction engine: point cloud -> coded topo features.
   Pure computation, no DOM. Runs inside a Web Worker in the app and under Node in test/.
   Units: US survey feet. x = Easting - ox, y = Northing - oy (local offsets keep Float32 exact). */
function CSTPEngine(){
'use strict';
const clamp=(v,a,b)=>v<a?a:v>b?b:v, hyp=Math.hypot;
const med=a=>{if(!a.length)return NaN;const s=Float64Array.from(a).sort(),m=s.length>>1;return s.length&1?s[m]:(s[m-1]+s[m])/2;};
const quant=(a,q)=>{if(!a.length)return NaN;const s=Float64Array.from(a).sort();return s[clamp(Math.floor(q*(s.length-1)+.5),0,s.length-1)];};

/* ---------- grids ---------- */
class Grid{
  constructor(b,cs,fill){this.x0=b.x0;this.y0=b.y0;this.cs=cs;this.nx=Math.max(2,Math.ceil((b.x1-b.x0)/cs)+1);this.ny=Math.max(2,Math.ceil((b.y1-b.y0)/cs)+1);
    this.v=new Float32Array(this.nx*this.ny);if(fill!==undefined)this.v.fill(fill);}
  like(fill){const g=Object.create(Grid.prototype);Object.assign(g,this);g.v=new Float32Array(this.v.length);if(fill!==undefined)g.v.fill(fill);return g;}
  ix(x){return clamp(Math.floor((x-this.x0)/this.cs),0,this.nx-1);}
  iy(y){return clamp(Math.floor((y-this.y0)/this.cs),0,this.ny-1);}
  k(x,y){return this.iy(y)*this.nx+this.ix(x);}
  cx(i){return this.x0+(i+.5)*this.cs;} cy(j){return this.y0+(j+.5)*this.cs;}
  at(x,y){return this.v[this.k(x,y)];}
  bil(x,y){const fx=clamp((x-this.x0)/this.cs-.5,0,this.nx-1.001),fy=clamp((y-this.y0)/this.cs-.5,0,this.ny-1.001),i=fx|0,j=fy|0,a=fx-i,b=fy-j,o=j*this.nx+i,v=this.v;
    return v[o]*(1-a)*(1-b)+v[o+1]*a*(1-b)+v[o+this.nx]*(1-a)*b+v[o+this.nx+1]*a*b;}
}
// push-pull hole filling: NaN cells get a smooth interpolation of what surrounds them
function inpaint(g){
  const lv=[];let v=Float32Array.from(g.v),w=new Float32Array(v.length),nx=g.nx,ny=g.ny,holes=false;
  for(let i=0;i<v.length;i++){if(v[i]===v[i])w[i]=1;else{v[i]=0;holes=true;}}
  if(!holes)return g;
  lv.push({v,w,nx,ny});
  while(nx>1||ny>1){const mx=(nx+1)>>1,my=(ny+1)>>1,V=new Float32Array(mx*my),W=new Float32Array(mx*my),p=lv[lv.length-1];
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const a=j*nx+i,b=(j>>1)*mx+(i>>1);V[b]+=p.v[a]*p.w[a];W[b]+=p.w[a];}
    for(let i=0;i<V.length;i++)if(W[i]>0){V[i]/=W[i];W[i]=Math.min(1,W[i]);}
    lv.push({v:V,w:W,nx:mx,ny:my});nx=mx;ny=my;}
  for(let l=lv.length-2;l>=0;l--){const a=lv[l],b=lv[l+1];
    for(let j=0;j<a.ny;j++)for(let i=0;i<a.nx;i++){const k=j*a.nx+i;if(a.w[k]>=1)continue;
      const fx=clamp((i+.5)/2-.5,0,b.nx-1),fy=clamp((j+.5)/2-.5,0,b.ny-1),i0=fx|0,j0=fy|0,i1=Math.min(i0+1,b.nx-1),j1=Math.min(j0+1,b.ny-1),p=fx-i0,q=fy-j0;
      const u=b.v[j0*b.nx+i0]*(1-p)*(1-q)+b.v[j0*b.nx+i1]*p*(1-q)+b.v[j1*b.nx+i0]*(1-p)*q+b.v[j1*b.nx+i1]*p*q;
      a.v[k]=a.w[k]*a.v[k]+(1-a.w[k])*u;a.w[k]=1;}}
  g.v=lv[0].v;return g;}
function gauss(g,sFt){const s=sFt/g.cs;const o=g.like();if(s<0.3){o.v.set(g.v);return o;}
  const r=Math.ceil(3*s),K=[];let t=0;for(let i=-r;i<=r;i++){const w=Math.exp(-i*i/(2*s*s));K.push(w);t+=w;}for(let i=0;i<K.length;i++)K[i]/=t;
  const nx=g.nx,ny=g.ny,T=new Float32Array(nx*ny);
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){let z=0;for(let d=-r;d<=r;d++)z+=K[d+r]*g.v[j*nx+clamp(i+d,0,nx-1)];T[j*nx+i]=z;}
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){let z=0;for(let d=-r;d<=r;d++)z+=K[d+r]*T[clamp(j+d,0,ny-1)*nx+i];o.v[j*nx+i]=z;}
  return o;}
// separable running min (sgn=1) / max (sgn=-1), window 2r+1, O(n) by van Herk
function extrema(src,nx,ny,r,sgn){
  const w=2*r+1,run=(get,set,n)=>{const m=n+2*r,a=new Float32Array(m),L=new Float32Array(m),R=new Float32Array(m);
    for(let i=0;i<m;i++)a[i]=sgn*get(clamp(i-r,0,n-1));
    for(let i=0;i<m;i++)L[i]=i%w?Math.min(L[i-1],a[i]):a[i];
    for(let i=m-1;i>=0;i--)R[i]=(i===m-1||(i+1)%w===0)?a[i]:Math.min(R[i+1],a[i]);
    for(let i=0;i<n;i++)set(i,sgn*Math.min(R[i],L[i+w-1]));};
  const t=new Float32Array(nx*ny),o=new Float32Array(nx*ny);
  for(let j=0;j<ny;j++)run(i=>src[j*nx+i],(i,v)=>{t[j*nx+i]=v;},nx);
  for(let i=0;i<nx;i++)run(j=>t[j*nx+i],(j,v)=>{o[j*nx+i]=v;},ny);
  return o;}
// distance (ft, chamfer) to the nearest cell where test(i) is true
function distTo(g,test){const nx=g.nx,ny=g.ny,d=g.like(1e9),v=d.v,a=1,b=Math.SQRT2;
  for(let i=0;i<v.length;i++)if(test(i))v[i]=0;
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const k=j*nx+i;let m=v[k];if(i)m=Math.min(m,v[k-1]+a);if(j){m=Math.min(m,v[k-nx]+a);if(i)m=Math.min(m,v[k-nx-1]+b);if(i<nx-1)m=Math.min(m,v[k-nx+1]+b);}v[k]=m;}
  for(let j=ny-1;j>=0;j--)for(let i=nx-1;i>=0;i--){const k=j*nx+i;let m=v[k];if(i<nx-1)m=Math.min(m,v[k+1]+a);if(j<ny-1){m=Math.min(m,v[k+nx]+a);if(i)m=Math.min(m,v[k+nx-1]+b);if(i<nx-1)m=Math.min(m,v[k+nx+1]+b);}v[k]=m;}
  for(let i=0;i<v.length;i++)v[i]*=g.cs;return d;}
// bucket index over a subset of points (counting sort)
class Index{
  constructor(c,b,cs,ids){this.g=new Grid(b,cs);const g=this.g,n=ids.length,s=this.s=new Uint32Array(g.v.length+1),q=new Uint32Array(n);
    for(let i=0;i<n;i++){const k=g.k(c.x[ids[i]],c.y[ids[i]]);q[i]=k;s[k+1]++;}
    for(let i=0;i<s.length-1;i++)s[i+1]+=s[i];
    const p=s.slice(),o=this.o=new Uint32Array(n);for(let i=0;i<n;i++)o[p[q[i]]++]=ids[i];this.c=c;}
  each(x,y,r,f){const g=this.g,i0=g.ix(x-r),i1=g.ix(x+r),j0=g.iy(y-r),j1=g.iy(y+r),r2=r*r,c=this.c;
    for(let j=j0;j<=j1;j++)for(let k=this.s[j*g.nx+i0],e=this.s[j*g.nx+i1+1];k<e;k++){const p=this.o[k],dx=c.x[p]-x,dy=c.y[p]-y,d=dx*dx+dy*dy;if(d<=r2)f(p,d);}}
}

/* ---------- 1. surface ---------- */
function bounds(c){let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(let i=0;i<c.n;i++){const x=c.x[i],y=c.y[i];if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}return{x0,y0,x1,y1};}
// pts per sq ft over the area that actually has points
function density(c,b,ids){const n=ids?ids.length:c.n;if(!n)return 0;let cs=Math.max(1,Math.sqrt((b.x1-b.x0)*(b.y1-b.y0)/Math.max(n/8,1))),g=new Grid(b,cs);
  for(let i=0;i<n;i++){const p=ids?ids[i]:i;g.v[g.k(c.x[p],c.y[p])]++;}let o=0;for(const v of g.v)if(v)o++;return n/(o*cs*cs);}
function classifyGround(c,b,P,say){
  const NOISE=k=>k===7||k===18;let nG=0;for(let i=0;i<c.n;i++)if(c.C[i]===2)nG++;
  const useCls=P.ground==='class'||(P.ground==='auto'&&nG>0.04*c.n&&nG>500);
  const cls=new Uint8Array(c.n);                       // 0 above ground, 1 ground, 2 noise
  const dAll=density(c,b),cs=clamp(1.6/Math.sqrt(dAll),1,4),g=new Grid(b,cs,NaN);
  if(useCls){for(let i=0;i<c.n;i++)cls[i]=c.C[i]===2?1:NOISE(c.C[i])?2:0;return{cls,useCls,dAll};}
  say('Finding the ground');
  for(let i=0;i<c.n;i++)if(NOISE(c.C[i]))cls[i]=2;
  for(let pass=0;pass<3;pass++){                         // lowest return per cell; isolated low returns are noise
    g.v.fill(NaN);const low=new Int32Array(g.v.length).fill(-1);
    for(let i=0;i<c.n;i++){if(cls[i]===2)continue;const k=g.k(c.x[i],c.y[i]);if(!(g.v[k]<=c.z[i])){g.v[k]=c.z[i];low[k]=i;}}
    let bad=0;for(let j=0;j<g.ny;j++)for(let i=0;i<g.nx;i++){const k=j*g.nx+i;if(low[k]<0)continue;const a=[];
      for(let q=-2;q<=2;q++)for(let p=-2;p<=2;p++)if(p||q){const I=i+p,J=j+q;if(I>=0&&J>=0&&I<g.nx&&J<g.ny){const v=g.v[J*g.nx+I];if(v===v)a.push(v);}}
      if(a.length>5&&g.v[k]<quant(a,.15)-1.5){cls[low[k]]=2;bad++;}}
    if(!bad)break;}
  const raw=g.v.slice();inpaint(g);
  const obj=new Uint8Array(g.v.length),R=Math.max(2,Math.ceil(P.maxBldg/2/cs));let cur=g.v,r0=0;
  for(let r=1;r0<R;r=Math.min(R,Math.ceil(r*1.5+.5))){
    const op=extrema(extrema(cur,g.nx,g.ny,r,1),g.nx,g.ny,r,-1),t=Math.max(0.8,Math.min(9,P.slope*r*cs));
    for(let i=0;i<obj.length;i++)if(cur[i]-op[i]>t)obj[i]=1;
    cur=op;r0=r;if(r===R)break;}
  for(let i=0;i<obj.length;i++)g.v[i]=obj[i]?NaN:raw[i];inpaint(g);
  for(let i=0;i<c.n;i++){if(cls[i]===2)continue;const x=c.x[i],y=c.y[i],d=c.z[i]-g.bil(x,y);
    const sl=hyp(g.bil(x+cs,y)-g.bil(x-cs,y),g.bil(x,y+cs)-g.bil(x,y-cs))/(2*cs);
    if(d<-3-2*sl)cls[i]=2;else if(d<0.45+1.05*sl*cs)cls[i]=1;}
  return{cls,useCls,dAll};}
function surface(c,b,cls){
  const ids=[],up=[];for(let i=0;i<c.n;i++)if(cls[i]===1)ids.push(i);else if(cls[i]===0)up.push(i);
  if(ids.length<50)throw new Error('No ground surface could be found in this cloud. Check the Ground setting.');
  const dens=density(c,b,ids),gs=1/Math.sqrt(dens);let f=clamp(.7*gs,.25,1.5);
  while((b.x1-b.x0)*(b.y1-b.y0)/f/f>24e6)f*=1.25;
  const g=new Grid(b,f),w=new Uint16Array(g.v.length);
  for(const i of ids){const k=g.k(c.x[i],c.y[i]);if(w[k]<65535){g.v[k]+=c.z[i];w[k]++;}}
  for(let i=0;i<w.length;i++)g.v[i]=w[i]?g.v[i]/w[i]:NaN;
  const away=distTo(g,i=>w[i]>0);inpaint(g);
  return{b,dem:g,away,ids:Uint32Array.from(ids),up:Uint32Array.from(up),dens,gs,idx:new Index(c,b,2,ids)};}

/* ---------- 2. ridge tracing (curbs, walls, slope breaks) ----------
   F = strength field, (GX,GY) = the uphill direction. Traces run with the HIGH side on their left. */
function traceRidges(F,GX,GY,o){
  const nx=F.nx,ny=F.ny,cs=F.cs,used=new Uint8Array(nx*ny),seeds=[],v=F.v;
  if(!o.from)for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){const k=j*nx+i,m=v[k];if(m<o.hi)continue;const h=hyp(GX.v[k],GY.v[k])||1,ux=GX.v[k]/h,uy=GY.v[k]/h,x=F.cx(i),y=F.cy(j);
    if(m>=F.bil(x+ux*cs,y+uy*cs)&&m>=F.bil(x-ux*cs,y-uy*cs))seeds.push(k);}
  seeds.sort((a,b)=>v[b]-v[a]);
  const dir=(x,y)=>{const a=GX.bil(x,y),b=GY.bil(x,y),h=hyp(a,b)||1e-9;return[a/h,b/h];};
  const step=Math.max(cs*.8,.5),W=o.snap||1.5*cs,out=[];
  const centre=(x,y,nX,nY)=>{let bd=0,bm=-1;const q=W/6;for(let d=-W;d<=W+1e-6;d+=q){const m=F.bil(x+nX*d,y+nY*d)-1e-4*Math.abs(d);if(m>bm){bm=m;bd=d;}}return[x+nX*bd,y+nY*bd,bm];};
  const usedAt=(x,y)=>used[F.k(x,y)];
  const walk=(x,y,sg)=>{let[n0,n1]=dir(x,y),tx=sg*n1,ty=-sg*n0,miss=0,last=0;const P=[];
    for(let it=0;it<20000;it++){let X=x+tx*step,Y=y+ty*step;if(X<F.x0+cs||Y<F.y0+cs||X>F.x0+(nx-1)*cs||Y>F.y0+(ny-1)*cs)break;
      let nX=-sg*ty,nY=sg*tx,[a,bb,m]=centre(X,Y,nX,nY);
      if(m>=o.lo){const[g0,g1]=dir(a,bb);if(g0*nX+g1*nY<.6)m=0;}
      if(m<o.lo){miss+=step;if(miss>o.gap)break;P.push([X,Y,0]);x=X;y=Y;continue;}
      if(usedAt(a,bb))break;
      miss=0;let ux=a-x,uy=bb-y,h=hyp(ux,uy)||1;const[g0,g1]=dir(a,bb);ux=.5*tx+.25*ux/h+.25*sg*g1;uy=.5*ty+.25*uy/h-.25*sg*g0;h=hyp(ux,uy)||1;tx=ux/h;ty=uy/h;
      x=a;y=bb;P.push([x,y,m]);last=P.length;}
    P.length=last;return P;};
  if(o.from)return walk(o.from[0],o.from[1],o.from[2]);
  const rad=Math.max(o.clear||1.2,1.2*cs),rc=Math.ceil(rad/cs);
  for(const k of seeds){if(used[k])continue;const x=F.cx(k%nx),y=F.cy((k/nx)|0),[n0,n1]=dir(x,y),[a,b,m]=centre(x,y,n0,n1);if(usedAt(a,b)){used[k]=1;continue;}
    const L=walk(a,b,1),B=walk(a,b,-1).reverse(),T=B.concat([[a,b,m]],L);
    for(const p of T){const I=F.ix(p[0]),J=F.iy(p[1]);for(let q=-rc;q<=rc;q++)for(let r=-rc;r<=rc;r++)if(q*q+r*r<=rc*rc){const A=I+r,Bq=J+q;if(A>=0&&Bq>=0&&A<nx&&Bq<ny)used[Bq*nx+A]=1;}}
    let len=0;for(let i=1;i<T.length;i++)len+=hyp(T[i][0]-T[i-1][0],T[i][1]-T[i-1][1]);
    if(len>=o.minLen)out.push(T);}
  return out;}
function resample(P,ds){const S=[0];for(let i=1;i<P.length;i++)S.push(S[i-1]+hyp(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]));const L=S[S.length-1],n=Math.max(1,Math.round(L/ds)),o=[];let j=0;
  for(let i=0;i<=n;i++){const s=L*i/n;while(j<S.length-2&&S[j+1]<s)j++;const t=(s-S[j])/((S[j+1]-S[j])||1),a=P[j],b=P[Math.min(j+1,P.length-1)];o.push(a.map((v,q)=>v+(b[q]-v)*clamp(t,0,1)));}
  return o;}
function smoothPath(P,sFt,ds,cols){const r=Math.ceil(2.5*sFt/ds),n=P.length;return P.map((p,i)=>{const R=Math.min(r,i,n-1-i),o=p.slice();
  for(const q of cols){let z=0,w=0;for(let d=-R;d<=R;d++){const k=Math.exp(-(d*ds)*(d*ds)/(2*sFt*sFt));z+=k*P[i+d][q];w+=k;}o[q]=z/w;}return o;});}
const normals=P=>P.map((p,i)=>{const a=P[Math.max(0,i-1)],b=P[Math.min(P.length-1,i+1)],h=hyp(b[0]-a[0],b[1]-a[1])||1;return[-(b[1]-a[1])/h,(b[0]-a[0])/h];});   // left = high side

/* two straight lines either side of a break at d: the jump between them is the curb/wall height */
function stepFit(D,Z,ex){const n=D.length;let best=null;
  for(let d0=-1.2;d0<=1.2001;d0+=.1){let r=0,cnt=0;const fit=[];
    for(const sg of[-1,1]){let a=0,b=0,cc=0,d=0,e=0,m=0;for(let i=0;i<n;i++){const u=D[i]-d0;if(sg*u<ex)continue;m++;a+=u;b+=u*u;cc+=Z[i];d+=u*Z[i];e+=Z[i]*Z[i];}
      if(m<5){fit.length=0;break;}
      const q=m*b-a*a+.4*m,s=clamp((m*d-a*cc)/q,-.6,.6),t=(cc-s*a)/m;r+=Math.max(0,e-2*s*d-2*t*cc+s*s*b+2*s*t*a+m*t*t);cnt+=m;fit.push([t,s,m]);}
    if(fit.length<2)continue;const rms=Math.sqrt(r/cnt);if(!best||rms<best.rms)best={d:d0,rms,lo:fit[0],hi:fit[1],h:fit[1][0]-fit[0][0]};}
  if(best){// exact face: the offset that best parts the points lying low from the points lying high
    const c0=best.d,L=best.lo,H=best.hi,A=[];for(let i=0;i<n;i++){const u=D[i]-c0;if(Math.abs(u)>1)continue;const a=L[0]+L[1]*u,b=H[0]+H[1]*u;A.push([D[i],Z[i]>(a+b)/2?1:0]);}
    if(A.length>5&&best.h>.12){A.sort((p,q)=>p[0]-q[0]);let bad=0;for(const p of A)if(!p[1])bad++;let m=bad,s0=0,s1=0;for(let i=0;i<A.length;i++){bad+=A[i][1]?1:-1;if(bad<m){m=bad;s0=s1=i+1;}else if(bad===m)s1=i+1;}
      const at=k=>k<=0?A[0][0]:k>=A.length?A[A.length-1][0]:(A[k-1][0]+A[k][0])/2;if(m<.2*A.length)best.d=clamp((at(s0)+at(s1))/2,c0-.6,c0+.6);}}
  return best;}

// what the scan shows square across a trace, station by station: exact face, height, and the elevations either side
function stations(c,S,P,t,ds){const{dens}=S,half=clamp(2.2/dens,.6,6),ex=dens>4?.3:dens>1?.2:.12,N=normals(t),n=t.length;let upI=S.upI;
    const bin=t.map(()=>[]),seen=new Map();                              // every ground point near the trace → (station, offset)
    for(let i=0;i<n;i++)S.idx.each(t[i][0],t[i][1],3.2,p=>{const dx=c.x[p]-t[i][0],dy=c.y[p]-t[i][1],al=Math.abs(dx*N[i][1]-dy*N[i][0]);const o=seen.get(p);if(!o||al<o[1])seen.set(p,[i,al,dx*N[i][0]+dy*N[i][1],c.z[p]]);});
    seen.forEach(o=>{if(o[1]<=.8*ds)bin[o[0]].push(o);});
    const W=Math.max(1,Math.round(half/ds)),st=[];
    for(let i=0;i<n;i++){const X=[],Z=[];for(let j=Math.max(0,i-W);j<=Math.min(n-1,i+W);j++)for(const o of bin[j]){X.push(o[2]);Z.push(o[3]);}
      const f=X.length>=12?stepFit(X,Z,ex):null;if(!f||f.rms>.35){st.push(null);continue;}
      if(f.h>=P.wallMin){// the ground filter shies away from the brink of a wall; its top edge is found from the points it left out
        upI=S.upI=upI||new Index(c,S.b,2,S.up);const e=[];upI.each(t[i][0],t[i][1],2.5,p=>{const dx=c.x[p]-t[i][0],dy=c.y[p]-t[i][1],u=dx*N[i][0]+dy*N[i][1];if(Math.abs(dx*N[i][1]-dy*N[i][0])<=(W+.8)*ds&&u<f.d+.3&&u>f.d-1.2&&Math.abs(c.z[p]-f.hi[0]-f.hi[1]*(u-f.d))<.15)e.push(u);});
        if(e.length>=4)f.d=Math.min(f.d,quant(e,.1));}
      const near=(a,b,qz)=>{const w=[];for(let k=0;k<X.length;k++)if(X[k]>=f.d+a&&X[k]<=f.d+b)w.push(Z[k]);return w.length>=5?quant(w,qz):null;};
      const zl=near(-ex-.45,-ex+.05,.35),zh=near(ex,ex+.6,.5);
      st.push({x:t[i][0],y:t[i][1],n:N[i],d:f.d,h:f.h,rms:f.rms,zl:zl==null?f.lo[0]-f.lo[1]*.1:zl,zh:zh==null?f.hi[0]+f.hi[1]*.35:zh,ls:f.lo[1]});}
  return st;}
function edgeField(dem,away,gs){const sig=Math.max(.35,.8*gs),A=gauss(dem,sig),B=gauss(dem,Math.max(3,4*sig)),D=A.like();
  for(let i=0;i<D.v.length;i++)D.v[i]=A.v[i]-B.v[i];
  const GX=D.like(),GY=D.like(),M=D.like(),nx=D.nx,ny=D.ny,q=1/(2*D.cs),far=Math.max(1.5,2.2*gs);
  for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){const k=j*nx+i;GX.v[k]=(D.v[k+1]-D.v[k-1])*q;GY.v[k]=(D.v[k+nx]-D.v[k-nx])*q;M.v[k]=away.v[k]>far?0:hyp(GX.v[k],GY.v[k]);}
  return{GX,GY,M,sig,far,pk:h=>h/(Math.hypot(sig,.25)*2.507)};}       // pk: slope a step of h ft leaves after the smoothing
function findEdges(c,S,P,say){
  say('Tracing curbs and walls');
  const{dem,away,gs}=S,E=edgeField(dem,away,gs),{GX,GY,M,far}=E,D=M,pk=E.pk(P.edgeH||.45);
  let T=traceRidges(M,GX,GY,{hi:.5*pk,lo:.27*pk,gap:3+gs,minLen:8,snap:Math.max(1.2*D.cs,.6),clear:Math.max(1.3,gs)});
  const ds=1,runs=[];
  for(let t of T){t=smoothPath(resample(t,ds),1.2+gs*.6,ds,[0,1]);const st=stations(c,S,P,t,ds),n=t.length;
    const kind=s=>!s?0:s.h>=P.wallMin?2:s.h>=P.curbMin?1:0;
    // runs of one kind; short interruptions are absorbed
    let i=0;while(i<n){const k=kind(st[i]);if(!k){i++;continue;}let e=i,miss=0,j=i;
      while(j+1<n&&miss<=5){j++;if(kind(st[j])===k){e=j;miss=0;}else miss++;}
      const r=st.slice(i,e+1).filter(s=>kind(s)===k);i=e+1;if(r.length*ds<5)continue;
      const dm=r.map((s,q)=>med(r.slice(Math.max(0,q-3),q+4).map(u=>u.d))),
        F=r.map((s,q)=>{const w=r.slice(Math.max(0,q-3),q+4);return[s.x+s.n[0]*dm[q],s.y+s.n[1]*dm[q],med(w.map(u=>u.zl)),med(w.map(u=>u.zh)),s.h];});
      const hook=(a,b,q)=>{const x=(a[0]-b[0])*(b[0]-q[0])+(a[1]-b[1])*(b[1]-q[1]);return x<.9*hyp(a[0]-b[0],a[1]-b[1])*hyp(b[0]-q[0],b[1]-q[1]);};    // stray last station
      for(let z=0;z<3&&F.length>12&&hook(F[0],F[1],F[7]);z++)F.shift();for(let z=0;z<3&&F.length>12&&hook(F[F.length-1],F[F.length-2],F[F.length-8]);z++)F.pop();
      runs.push({k,F,rms:med(r.map(s=>s.rms)),h:med(r.map(s=>s.h)),ls:med(r.map(s=>Math.abs(s.ls)))});}}
  // join runs that continue each other: driveway openings, parked cars, scan shadows
  const end=(F,tail)=>{const n=F.length,a=tail?F[n-1]:F[0],b=tail?F[Math.max(0,n-1-8)]:F[Math.min(n-1,8)],h=hyp(a[0]-b[0],a[1]-b[1])||1;return{p:a,t:tail?[(a[0]-b[0])/h,(a[1]-b[1])/h]:[(b[0]-a[0])/h,(b[1]-a[1])/h]};};
  for(;;){let best=null;for(let a=0;a<runs.length;a++)for(let b=0;b<runs.length;b++){if(a===b||runs[a].k!==runs[b].k)continue;
      const A=end(runs[a].F,true),B2=end(runs[b].F,false),dx=B2.p[0]-A.p[0],dy=B2.p[1]-A.p[1],g=hyp(dx,dy);if(g>P.bridge||g>.9*Math.max(runs[a].F.length,runs[b].F.length)*ds+4)continue;
      const al=dx*A.t[0]+dy*A.t[1],off=Math.abs(dx*A.t[1]-dy*A.t[0]),off2=Math.abs(dx*B2.t[1]-dy*B2.t[0]);if(al<-1||A.t[0]*B2.t[0]+A.t[1]*B2.t[1]<.9)continue;
      if(Math.min(off,off2)>.7+.05*g||Math.max(off,off2)>1+.18*g)continue;if(Math.abs(B2.p[2]-A.p[2])>.5+.1*g)continue;
      if(!best||g<best.g)best={a,b,g};}
    if(!best)break;const R=runs[best.a],Q=runs[best.b];R.F=R.F.concat(Q.F);R.gap=Math.max(R.gap||0,best.g,Q.gap||0);R.rms=Math.max(R.rms,Q.rms);R.h=(R.h+Q.h)/2;R.ls=Math.max(R.ls,Q.ls);runs.splice(best.b,1);}
  const feats=[];let id=0;
  for(const r of runs)feats.push(...edgeLines(S,P,r,++id,far));
  return feats;}
function edgeLines(S,P,r,pair,far){const{dem,away,dens,gs}=S,ds=1;  let L=0;for(let i=1;i<r.F.length;i++)L+=hyp(r.F[i][0]-r.F[i-1][0],r.F[i][1]-r.F[i-1][1]);
    if(L<(r.k===2?P.minWall:P.minCurb))return[];
    let F=smoothPath(resample(r.F,ds),1+gs,ds,[0,1,2,3]);if(F.length>12&&!r.whole)F=F.slice(2,-2);      // the last stations of a trace only see one side
    const N=normals(F),feats=[];
    const off=(d,z)=>F.map((p,i)=>[p[0]+N[i][0]*d,p[1]+N[i][1]*d,p[z]]);
    let q=clamp((dens>4?.55:dens>1?.35:.15)+.25*clamp((L-15)/60,0,1)+.2*clamp((.12-r.rms)/.1,-1,1)-(r.gap>12?.1:0)-(r.ls>.12?.25:0),.05,.98);
    // a street curb has a strip of smooth, nearly level pavement on its low side
    let rd=0,rn=0;for(let i=0;i<F.length;i+=3){const zz=[],p=F[i],m=N[i];let ok=true;for(let d=2;d<=11;d++){const x=p[0]-m[0]*d,y=p[1]-m[1]*d;if(away.at(x,y)>far*1.5){ok=false;break;}zz.push(dem.bil(x,y));}if(!ok)continue;rn++;
      let a=0,e=0;for(let k=0;k<10;k++){a+=(k-4.5)*zz[k];e+=(k-4.5)**2;}const s=a/e,z0=zz.reduce((u,v)=>u+v)/10,rs=Math.sqrt(zz.reduce((u,v,k)=>u+(v-z0-s*(k-4.5))**2,0)/10);if(Math.abs(s)<.075&&rs<.11)rd++;}
    const road=rn>2?rd/rn:.5;if(r.k===1)q=clamp(q+.35*(road-.6),.05,.98);
    const info={len:L,h:r.h,rms:r.rms,gap:r.gap||0,road};
    if(r.k===1){feats.push(line('RCFL',off(-.1,2),P,{grp:'curb',q,pair,info}));feats.push(line('RBCB',off(.1+P.curbTop,3),P,{grp:'curb',q,pair,info}));}
    else{feats.push(line('TBW',sharpen(off(-.15,2)),P,{grp:'wall',q,pair,info}));feats.push(line('TTW',sharpen(off(.15,3)),P,{grp:'wall',q,pair,info}));}
  return feats;}
/* ---------- a curb the user points at ----------
   pts: clicks in order along the curb. One click follows the step both ways; more clicks steer it.
   Between clicks the line takes the route with the clearest step, so shadows and parked cars are crossed. */
function windowOf(S,pts,pad){const d=S.dem,W=S.win;if(W&&pts.every(p=>p[0]>W.x0+pad/3&&p[0]<W.x1-pad/3&&p[1]>W.y0+pad/3&&p[1]<W.y1-pad/3))return W;
  const X=pts.map(p=>p[0]),Y=pts.map(p=>p[1]),i0=d.ix(Math.min(...X)-pad),i1=d.ix(Math.max(...X)+pad),j0=d.iy(Math.min(...Y)-pad),j1=d.iy(Math.max(...Y)+pad),cut=g=>{const o=g.like();o.x0=g.x0+i0*g.cs;o.y0=g.y0+j0*g.cs;o.nx=i1-i0+1;o.ny=j1-j0+1;o.v=new Float32Array(o.nx*o.ny);for(let j=0;j<o.ny;j++)o.v.set(g.v.subarray((j+j0)*g.nx+i0,(j+j0)*g.nx+i1+1),j*o.nx);return o;};
  if((i1-i0+1)*(j1-j0+1)>12e6)throw new Error('The clicks are too far apart. Keep this curb in shorter pieces.');
  // a side that is the edge of the scan is no limit
  const w={E:edgeField(cut(d),cut(S.away),S.gs),x0:i0?d.cx(i0):-1e9,x1:i1<d.nx-1?d.cx(i1):1e9,y0:j0?d.cy(j0):-1e9,y1:j1<d.ny-1?d.cy(j1):1e9};return S.win=w;}
function route(M,a,b,ref){const pad=12+.25*hyp(b[0]-a[0],b[1]-a[1]),i0=M.ix(Math.min(a[0],b[0])-pad),i1=M.ix(Math.max(a[0],b[0])+pad),j0=M.iy(Math.min(a[1],b[1])-pad),j1=M.iy(Math.max(a[1],b[1])+pad),nx=i1-i0+1,ny=j1-j0+1,n=nx*ny,cost=new Float32Array(n).fill(1e9),from=new Int32Array(n).fill(-1),done=new Uint8Array(n);
  const at=p=>(M.iy(p[1])-j0)*nx+M.ix(p[0])-i0,s=at(a),e=at(b),H=[[0,s]];cost[s]=0;                         // binary heap, cheapest on top
  const push=x=>{let i=H.push(x)-1;while(i){const p=(i-1)>>1;if(H[p][0]<=H[i][0])break;[H[p],H[i]]=[H[i],H[p]];i=p;}},pop=()=>{const r=H[0],l=H.pop();if(H.length){H[0]=l;let i=0;for(;;){let m=i,q=2*i+1;if(q<H.length&&H[q][0]<H[m][0])m=q;if(q+1<H.length&&H[q+1][0]<H[m][0])m=q+1;if(m===i)break;[H[m],H[i]]=[H[i],H[m]];i=m;}}return r;};
  while(H.length){const[d,k]=pop();if(done[k])continue;done[k]=1;if(k===e)break;const x=k%nx,y=(k/nx)|0;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=nx||Y>=ny)continue;const q=Y*nx+X;if(done[q])continue;const m=1-Math.min(1,M.v[(Y+j0)*M.nx+X+i0]/ref),c=d+(dx&&dy?1.4142:1)*(.05+m*m);if(c<cost[q]){cost[q]=c;from[q]=k;push([c,q]);}}}
  const o=[];for(let k=e;k>=0;k=from[k]){o.push([M.cx(k%nx+i0),M.cy(((k/nx)|0)+j0)]);if(k===s)break;}return o.reverse();}
function trace(c,S,opt){// a thin scan cannot tell a very low lip from noise
  const P={...S.P,curbMin:S.dens<1.5?.2:S.dens<4?.12:.06},{pts,r=3,past=true}=opt,W=windowOf(S,pts,220),{GX,GY,M,far,pk}=W.E,ds=1,min=pk(S.dens<1.5?.16:S.dens<4?.11:.09);
  // each click moves to the clearest step near it
  const near=pts.map(p=>{let b=null,w=0;for(let y=p[1]-r;y<=p[1]+r;y+=M.cs*.7)for(let x=p[0]-r;x<=p[0]+r;x+=M.cs*.7){const d=hyp(x-p[0],y-p[1]);if(d>r)continue;const m=M.bil(x,y),s=m*(1-.45*d/r);if(s>w){w=s;b=[x,y,m];}}return b&&b[2]>=min?b:[p[0],p[1],0];});
  if(!near.some(p=>p[2]))return{error:pts.length>1?'No curb step shows in the scan at these clicks. Use Draw line there.':'No curb step shows in the scan here. Zoom in and click right on the curb, or add a second click further along it.'};
  const ref=Math.max(min*1.5,.75*med(near.filter(p=>p[2]).map(p=>p[2])));let T=[[near[0][0],near[0][1]]];
  for(let i=1;i<near.length;i++)T=T.concat(route(M,near[i-1],near[i],ref).slice(1,-1),[[near[i][0],near[i][1]]]);
  // high side on the left, as everywhere else
  if(T.length>1){let s=0;const N=normals(T);T.forEach((p,i)=>{s+=N[i][0]*GX.bil(p[0],p[1])+N[i][1]*GY.bil(p[0],p[1]);});if(s<0){T.reverse();near.reverse();}}
  const thin=S.dens<2,lo1=thin?.45:.55,hi1=thin?2.1:1.7,need=thin?5:6;let limit=false;const n0=near[0],n1=near[near.length-1];
  if(past||pts.length<2){const go=(p,sg,seed)=>{if(!p[2])return[];const lo=Math.max(min,Math.min(.45*p[2],pk(.2))),o=[p];let L=0;
      const add=q=>{const e=o[o.length-1];L+=hyp(q[0]-e[0],q[1]-e[1]);o.push(q);return L>25&&hyp(q[0]-p[0],q[1]-p[1])<1.2;};
      // the face at the click sets what counts as the same curb further on
      const face=(x,y,ux,uy,n)=>{const q=[];for(let k=0;k<n;k++)q.push([x+ux*k,y+uy*k]);if(sg<0)q.reverse();return stations(c,S,P,q,1).filter(s=>s&&Math.abs(s.d)<1.1&&(!h0||s.h>lo1*h0&&s.h<hi1*h0));};let h0=0;{const E=W.E,a=E.GX.bil(p[0],p[1]),b=E.GY.bil(p[0],p[1]),g=hyp(a,b)||1,q=face(p[0]-sg*b/g*4,p[1]+sg*a/g*4,sg*b/g,-sg*a/g,9);h0=med(q.map(s=>s.h))||0;if(!h0)return[];}
      while(L<1500){const e=o[o.length-1],E=windowOf(S,[e],220).E,n=o.length;
        for(const q of traceRidges(E.M,E.GX,E.GY,{from:[e[0],e[1],sg],lo,gap:4+S.gs,snap:Math.max(1.2*M.cs,.6)}))if(add(q))return o.slice(1);
        // nothing clear in the slope: look straight ahead for the same face, past openings and shadows
        const tail=[];let far=0;for(let i=o.length-1;i>=0;i--){tail.unshift(o[i]);far+=i?hyp(o[i][0]-o[i-1][0],o[i][1]-o[i-1][1]):0;if(far>18)break;}let ux,uy,x,y;const g0=E.GX.bil(e[0],e[1]),g1=E.GY.bil(e[0],e[1]);
        if(tail.length<5){const g=hyp(g0,g1)||1;ux=sg*g1/g;uy=-sg*g0/g;[x,y]=o[o.length-1];}
        else{let mx=0,my=0;for(const q of tail){mx+=q[0]/tail.length;my+=q[1]/tail.length;}let a=0,b=0,d=0;for(const q of tail){const X=q[0]-mx,Y=q[1]-my;a+=X*X;b+=Y*Y;d+=X*Y;}const th=.5*Math.atan2(2*d,a-b),z=tail[tail.length-1],q=tail[0];ux=Math.cos(th);uy=Math.sin(th);if((z[0]-q[0])*ux+(z[1]-q[1])*uy<0){ux=-ux;uy=-uy;}const s=(z[0]-mx)*ux+(z[1]-my)*uy;x=mx+ux*s;y=my+uy*s;}
        let hit=false;for(let g=1;g<=Math.min(P.bridge,40)+1;g+=4){const q=face(x+ux*g,y+uy*g,ux,uy,8);if(q.length<need)continue;const d=q.map(s=>s.d);if(quant(d,.9)-quant(d,.1)>.4+.25*Math.min(1.2,S.gs))continue;if(sg<0)q.reverse();hit=true;for(const s of q)if(add([s.x+s.n[0]*s.d,s.y+s.n[1]*s.d]))return o.slice(1);break;}
        if(!hit)return o.slice(1);if(o.length-n<4)return o.slice(1);}
      limit=true;return o.slice(1);};
    const f=go(n1,1),z=f[f.length-1],ring=T.length<2&&f.length>25&&hyp(z[0]-n0[0],z[1]-n0[1])<2;T=(ring?[]:go(n0,-1)).reverse().concat(T,f).map(p=>[p[0],p[1]]);}
  // stopping at the clicks: still measure a little beyond them, so the ends are as good as the middle
  let cut=null;if(!past&&pts.length>1){let Q=resample(T,1);if(Q.length>6){const w=Math.min(12,Q.length-1),e=(p,q)=>{const o=[];let a=0,b=0;for(let y=-2.5;y<=2.5;y+=.5)for(let x=-2.5;x<=2.5;x+=.5){a+=GX.bil(p[0]+x,p[1]+y);b+=GY.bil(p[0]+x,p[1]+y);}let ux=b,uy=-a,h=hyp(ux,uy);const X=p[0]-q[0],Y=p[1]-q[1];if(h<1e-6){ux=X;uy=Y;h=hyp(X,Y)||1;}if(ux*X+uy*Y<0)h=-h;for(let k=1;k<=10;k++)o.push([p[0]+ux/h*k,p[1]+uy/h*k]);return o;};cut=[10,9+Q.length];T=e(Q[0],Q[w]).reverse().concat(Q,e(Q[Q.length-1],Q[Q.length-1-w]));}}
  let L=0;for(let i=1;i<T.length;i++)L+=hyp(T[i][0]-T[i-1][0],T[i][1]-T[i-1][1]);if(L<4)return{error:'The step here is only a few feet long. Add a second click further along the curb.'};
  const t=smoothPath(resample(T,ds),1.2+S.gs*.6,ds,[0,1]),st=stations(c,S,P,t,ds),N=normals(t),good=st.map(s=>s&&s.h>=P.curbMin?s:null),hs=good.filter(Boolean).map(s=>s.h);if(hs.length<4)return{error:'The scan is too thin here to measure the curb face. Use Draw line, or add clicks further apart.'};
  const h=med(hs),wall=h>=P.wallMin;for(let i=0;i<good.length;i++)if(good[i]&&((good[i].h>=P.wallMin)!==wall||cut&&(i<cut[0]||i>cut[1])&&Math.abs(good[i].h-h)>.4*h))good[i]=null;
  // ends that nothing in the scan supports are cut, unless the user clicked there
  let a=0,b=t.length-1;const by=(i,p)=>pts.length>1&&hyp(t[i][0]-p[0],t[i][1]-p[1])<1.5;while(a<b&&!good[a]&&!by(a,n0))a++;while(b>a&&!good[b]&&!by(b,n1))b--;if(b-a<4)return{error:'The step here is only a few feet long. Add a second click further along the curb.'};
  // the stations beside a hole in the scan see only half a face
  {const runs=[];for(let i=a;i<=b;i++)if(good[i]){const l=runs[runs.length-1];if(l&&i-l[1]<=5)l[1]=i;else runs.push([i,i]);}for(let k=1;k<runs.length;k++)for(const[r,at,s]of[[runs[k-1],1,-1],[runs[k],0,1]]){const e=r[at];if(r[1]-r[0]>=9)for(let j=0;j<3;j++)good[e+s*j]=null;}}
  const ok=[];for(let i=a;i<=b;i++)if(good[i])ok.push(i);if(!ok.length)return{error:'The scan is too thin here to measure the curb face. Use Draw line.'};
  // one click: what was followed has to be the step that was clicked
  if(pts.length<2&&!ok.some(i=>hyp(t[i][0]+N[i][0]*good[i].d-n0[0],t[i][1]+N[i][1]*good[i].d-n0[1])<3.5))return{error:'No clear curb face shows at this click. Click where the step is plain, or add a second click further along the curb.'};
  const ci=near.map(p=>{let k=0,w=1e9;t.forEach((q,i)=>{const d=hyp(q[0]-p[0],q[1]-p[1]);if(d<w){w=d;k=i;}});return k;}),key=['d','zl','zh','h'],F=[];let gap=0,q=0;for(let i=1;i<ok.length;i++)gap=Math.max(gap,ok[i]-ok[i-1]);
  const md=new Map(ok.map((k,i)=>[k,key.map(z=>med(ok.slice(Math.max(0,i-3),i+4).filter(j=>Math.abs(j-k)<5).map(j=>good[j][z])))]));
  for(let i=a;i<=b;i++){while(q<ok.length-1&&ok[q+1]<=i)q++;const u=ok[q],v=ok[Math.min(q+1,ok.length-1)],w=v>u?clamp((i-u)/(v-u),0,1):0,A=md.get(u),B=md.get(v),m=A.map((z,k)=>z+(B[k]-z)*w),g=S.dem.bil(t[i][0],t[i][1]);
    // nothing measured for a stretch and no click in it: run straight from the last face to the next
    if(v-u>2&&i>u&&i<v&&!ci.some(k=>k>u+2&&k<v-2)){const e=(k,Q)=>[t[k][0]+N[k][0]*Q[0],t[k][1]+N[k][1]*Q[0]],a=e(u,A),b=e(v,B);F.push([a[0]+(b[0]-a[0])*w,a[1]+(b[1]-a[1])*w,m[1],m[2],m[3]]);continue;}
    // past the last measured face, the elevation comes from the ground there
    const out=i<ok[0]||i>ok[ok.length-1];F.push([t[i][0]+N[i][0]*m[0],t[i][1]+N[i][1]*m[0],out?g-m[3]/2:m[1],out?g+m[3]/2:m[2],m[3]]);}
  if(cut){const j=k=>clamp(k-a,0,F.length-1);F.splice(j(cut[1])+1);F.splice(0,j(cut[0]));if(F.length<3)return{error:'The two clicks are too close together.'};b=a+F.length-1;}
  const f=edgeLines(S,{...P,minCurb:3,minWall:3,minQ:0},{k:wall?2:1,F,rms:med(ok.map(i=>good[i].rms)),h,ls:med(ok.map(i=>Math.abs(good[i].ls))),gap,whole:pts.length>1},0,far);
  return{feats:f.concat(S.tops?S.tops(f):[]),h,len:b-a,gap,seen:Math.min(1,ok.length/(b-a+1)),wall,limit};}
/* curbs with the same face height as the one the user showed, that the first search passed over */
function more(c,S,opt,say){const h=opt.h,P={...S.P,edgeH:Math.min(S.P.edgeH||.45,h),curbMin:Math.max(.06,.65*h),minCurb:Math.min(S.P.minCurb,15)};if(h<P.wallMin)P.wallMin=Math.max(P.wallMin,1.6*h);
  let F=findEdges(c,S,P,say).filter(f=>f.info.h>=.65*h&&f.info.h<=1.5*h);const N=S.nb,m=S.bmask,most=(f,t)=>f.v.filter(t).length>.5*f.v.length;
  const bad=new Set(F.filter(f=>m&&most(f,v=>m.at(v.x,v.y))||f.grp==='curb'&&N&&most(f,v=>N.at(v.x,v.y)<4)).map(f=>f.pair));F=F.filter(f=>!bad.has(f.pair));
  const tops=S.tops?S.tops(F):[];return{feats:F.concat(tops)};}


/* ---------- vertices and control codes ----------
   A dense trace becomes the shots a crew would take: B at the start, E at the end, BC..EC round a
   curve with shots on it, PCC / PRC where one curve runs into the next. */
function circleLS(P,i,j){let mx=0,my=0,n=j-i+1;for(let k=i;k<=j;k++){mx+=P[k][0];my+=P[k][1];}mx/=n;my/=n;let uu=0,vv=0,uv=0,a=0,b=0;
  for(let k=i;k<=j;k++){const u=P[k][0]-mx,v=P[k][1]-my,s=u*u+v*v;uu+=u*u;vv+=v*v;uv+=u*v;a+=u*s;b+=v*s;}
  const d=2*(uu*vv-uv*uv);if(Math.abs(d)<1e-9)return null;const cx=(a*vv-b*uv)/d,cy=(b*uu-a*uv)/d;return{x:cx+mx,y:cy+my,r:Math.sqrt(cx*cx+cy*cy+(uu+vv)/n)};}
function codeVerts(D,P){
  const tol=P.tol,n=D.length,cum=[0];for(let i=1;i<n;i++)cum.push(cum[i-1]+hyp(D[i][0]-D[i-1][0],D[i][1]-D[i-1][1]));
  const lineOK=(i,j)=>{const a=D[i],b=D[j],h=hyp(b[0]-a[0],b[1]-a[1])||1e-9,ux=(b[0]-a[0])/h,uy=(b[1]-a[1])/h;for(let k=i+1;k<j;k++)if(Math.abs((D[k][0]-a[0])*uy-(D[k][1]-a[1])*ux)>tol)return false;return true;};
  const arc=(i,j)=>{if(j-i<5)return null;const c=circleLS(D,i,j);if(!c||c.r<4||c.r>1500)return null;for(let k=i;k<=j;k++)if(Math.abs(hyp(D[k][0]-c.x,D[k][1]-c.y)-c.r)>tol)return null;
    c.sweep=(cum[j]-cum[i])/c.r;const m=(i+j)>>1;c.sg=Math.sign((D[m][0]-D[i][0])*(D[j][1]-D[i][1])-(D[m][1]-D[i][1])*(D[j][0]-D[i][0]));return c.sweep>.2&&c.sweep<5?c:null;};
  const reach=(i,ok)=>{let lo=i+1,st=4,hi=n-1;while(lo+st<=hi&&ok(i,lo+st)){lo+=st;st*=2;}let b=Math.min(hi,lo+st);while(lo<b){const m=(lo+b+1)>>1;if(ok(i,m))lo=m;else b=m-1;}return lo;};
  const seg=[];let i=0;while(i<n-1){const l=reach(i,lineOK);let e=l,best=null;
    if(l<n-1){for(let j=Math.min(n-1,i+Math.max(8,(l-i)*2));j<=n-1;){const a=arc(i,j);if(a){e=j;best=a;if(j===n-1)break;j=Math.min(n-1,j+Math.max(1,Math.ceil((j-i)*.15)));}else break;}}
    if(best&&cum[e]-cum[i]>1.6*(cum[l]-cum[i])&&cum[e]-cum[i]>6){seg.push({i,j:e,a:best});i=e;}else{seg.push({i,j:l});i=l;}}
  const V=[],put=(k,t)=>{const p=D[k];V.push({x:p[0],y:p[1],z:p[2],t:t||[]});};
  put(0);
  const zcut=(a,b)=>{let m=-1,w=P.ztol;for(let k=a+1;k<b;k++){const z=D[a][2]+(D[b][2]-D[a][2])*(cum[k]-cum[a])/((cum[b]-cum[a])||1),e=Math.abs(D[k][2]-z);if(e>w){w=e;m=k;}}
    if(m<0&&cum[b]-cum[a]>P.maxShot)m=a+((b-a)>>1);if(m>a&&m<b){zcut(a,m);put(m);zcut(m,b);}};
  seg.forEach((s,q)=>{const last=V[V.length-1];
    if(s.a){const pr=seg[q-1];if(pr&&pr.a){last.t=last.t.filter(t=>t!=='EC');last.t.push(pr.a.sg===s.a.sg?'PCC':'PRC');}else last.t.push('BC');
      const m=Math.max(1,Math.min(s.j-s.i-1,Math.ceil(Math.max(s.a.sweep/.6,(cum[s.j]-cum[s.i])/P.maxShot))-1));for(let k=1;k<=m;k++)put(Math.round(s.i+(s.j-s.i)*k/(m+1)));put(s.j,['EC']);}
    else{zcut(s.i,s.j);put(s.j);}});
  return V;}
// walls turn at square corners, which smoothing rounds off: run both faces on to where they meet
function sharpen(D){D=D.slice();for(let g=0;g<20;g++){let bi=-1,bt=.75;const hd=(a,b)=>Math.atan2(D[b][1]-D[a][1],D[b][0]-D[a][0]);
    for(let i=6;i<D.length-6;i++){if(D[i].fix||D.slice(i-5,i+6).some(p=>p.fix))continue;let t=hd(i+3,i+6)-hd(i-6,i-3);t=Math.abs(Math.atan2(Math.sin(t),Math.cos(t)));if(t>bt){bt=t;bi=i;}}
    if(bi<0)break;const a=D[Math.max(0,bi-9)],b=D[bi-4],c=D[Math.min(D.length-1,bi+9)],d=D[bi+4],r=[b[0]-a[0],b[1]-a[1]],s=[d[0]-c[0],d[1]-c[1]],x=r[0]*s[1]-r[1]*s[0];if(Math.abs(x)<1e-6)break;
    const t=((c[0]-a[0])*s[1]-(c[1]-a[1])*s[0])/x,p=[a[0]+t*r[0],a[1]+t*r[1],D[bi][2]];p.fix=true;if(hyp(p[0]-D[bi][0],p[1]-D[bi][1])>4){D[bi]=Object.assign(D[bi].slice(),{fix:true});continue;}D.splice(bi-3,7,p);}
  return D;}
function line(code,D,P,x){return Object.assign({kind:'line',code,v:codeVerts(D,P),closed:false},x);}

/* ---------- slope breaks ---------- */
function findBreaks(c,S,P,say,edges,tgb){
  say(tgb?'Tracing grade breaks':'Tracing top and toe of slopes');const cs=Math.max(1.5,S.gs*1.2),b={x0:S.dem.x0,y0:S.dem.y0,x1:S.dem.x0+S.dem.nx*S.dem.cs,y1:S.dem.y0+S.dem.ny*S.dem.cs};
  let g=new Grid(b,cs);for(let j=0;j<g.ny;j++)for(let i=0;i<g.nx;i++)g.v[j*g.nx+i]=S.dem.bil(g.cx(i),g.cy(j));g=gauss(g,2.5);
  const nx=g.nx,ny=g.ny,GX=g.like(),GY=g.like(),out=[];
  for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){const k=j*nx+i;GX.v[k]=(g.v[k+1]-g.v[k-1])/(2*cs);GY.v[k]=(g.v[k+nx]-g.v[k-nx])/(2*cs);}
  const near=new Grid(b,2);for(const f of edges)for(let i=1;i<f.v.length;i++){const a=f.v[i-1],q=f.v[i],L=hyp(q.x-a.x,q.y-a.y),m=Math.ceil(L)+1;for(let t=0;t<=m;t++)near.v[near.k(a.x+(q.x-a.x)*t/m,a.y+(q.y-a.y)*t/m)]=f.grp==='wall'?2:1;}
  const dn=distTo(near,i=>near.v[i]>0);
  for(const[code,sg]of[['TOP',-1],['TOE',1]]){const K=g.like();
    for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){const k=j*nx+i,x=g.cx(i),y=g.cy(j),gx=GX.v[k],gy=GY.v[k],h=hyp(gx,gy);if(h<.03||S.away.at(x,y)>6+2*S.gs)continue;
      const xx=(g.v[k+1]-2*g.v[k]+g.v[k-1])/cs/cs,yy=(g.v[k+nx]-2*g.v[k]+g.v[k-nx])/cs/cs,xy=(g.v[k+nx+1]-g.v[k+nx-1]-g.v[k-nx+1]+g.v[k-nx-1])/(4*cs*cs);
      K.v[k]=Math.max(0,sg*(gx*gx*xx+2*gx*gy*xy+gy*gy*yy)/(h*h));}
    const T=traceRidges(K,GX,GY,tgb?{hi:.014,lo:.006,gap:6,minLen:30,snap:2.2,clear:8}:{hi:.03,lo:.013,gap:6,minLen:20,snap:2.2,clear:5});
    for(let t of T){t=smoothPath(resample(t,2),4,2,[0,1]);const N=normals(t);
      const ok=t.map((p,i)=>{const ux=-sg*0+N[i][0]*sg,uy=N[i][1]*sg;                      // toward the steep side: up from a toe, down from a top
        const z0=g.bil(p[0],p[1]),z1=g.bil(p[0]+ux*8,p[1]+uy*8),z2=g.bil(p[0]-ux*8,p[1]-uy*8);
        if(tgb){const u=Math.abs(z1-z0)/8;return u>=.09&&u<P.breakSlope*1.15&&Math.abs((z1-z0)/8-(z0-z2)/8)>=.075&&dn.at(p[0],p[1])>7&&!(S.nb&&S.nb.at(p[0],p[1])<8);}
        return Math.abs(z1-z0)/8>=P.breakSlope&&Math.abs(z1-z0)>=2*Math.abs(z0-z2)&&dn.at(p[0],p[1])>4;});
      let i=0;while(i<t.length){if(!ok[i]){i++;continue;}let e=i,m=0,j=i;while(j+1<t.length&&m<=4){j++;if(ok[j]){e=j;m=0;}else m++;}
        if((e-i)*2>=(tgb?Math.max(40,P.minBreak):P.minBreak)){const D=t.slice(i,e+1).map(p=>[p[0],p[1],S.dem.bil(p[0],p[1])]);
          out.push(line(tgb?'TGB':code,smoothPath(D,3,2,[2]),{...P,tol:Math.max(.5,P.tol*2.5),ztol:Math.max(.25,P.ztol*2),maxShot:50},{grp:'slope',q:tgb?(S.dens<2?.25:.45):.6,info:{len:(e-i)*2}}));}
        i=e+1;}}}
  return out;}

/* ---------- 3. buildings ---------- */
function planeRms(c,ids){const n=ids.length;let x=0,y=0,z=0;for(const i of ids){x+=c.x[i];y+=c.y[i];z+=c.z[i];}x/=n;y/=n;z/=n;let xx=0,xy=0,yy=0,xz=0,yz=0,zz=0;
  for(const i of ids){const a=c.x[i]-x,b=c.y[i]-y,d=c.z[i]-z;xx+=a*a;xy+=a*b;yy+=b*b;xz+=a*d;yz+=b*d;zz+=d*d;}
  const D=xx*yy-xy*xy;if(D<1e-6)return 9;const p=(xz*yy-yz*xy)/D,q=(yz*xx-xz*xy)/D;return Math.sqrt(Math.max(0,zz-p*xz-q*yz)/n);}
// how far points lie to either side of their long way, in ft: a signal arm or a wire is no crown
function narrow(c,ids){let x=0,y=0,a=0,b=0,e=0;const n=ids.length;for(const i of ids){x+=c.x[i];y+=c.y[i];}x/=n;y/=n;for(const i of ids){const u=c.x[i]-x,v=c.y[i]-y;a+=u*u;b+=v*v;e+=u*v;}return Math.sqrt(Math.max(0,(a+b)/2-Math.sqrt((a-b)**2/4+e*e))/n);}
// points in one narrow row, like a wire, lie in a plane too, but they are not a roof
function thinRow(c,ids){let x=0,y=0,a=0,b=0,e=0;const n=ids.length;for(const i of ids){x+=c.x[i];y+=c.y[i];}x/=n;y/=n;for(const i of ids){const u=c.x[i]-x,v=c.y[i]-y;a+=u*u;b+=v*v;e+=u*v;}const m=(a+b)/2,r=Math.sqrt((a-b)**2/4+e*e);return m-r<.03*(m+r);}
function components(m,nx,ny){const L=new Int32Array(m.length),out=[],st=[];for(let s=0;s<m.length;s++){if(!m[s]||L[s])continue;const id=out.length+1,a=[];L[s]=id;st.push(s);
    while(st.length){const k=st.pop();a.push(k);const i=k%nx,j=(k/nx)|0;if(i&&m[k-1]&&!L[k-1]){L[k-1]=id;st.push(k-1);}if(i<nx-1&&m[k+1]&&!L[k+1]){L[k+1]=id;st.push(k+1);}if(j&&m[k-nx]&&!L[k-nx]){L[k-nx]=id;st.push(k-nx);}if(j<ny-1&&m[k+nx]&&!L[k+nx]){L[k+nx]=id;st.push(k+nx);}}
    out.push(a);}return{L,out};}
const morph=(m,nx,ny,r,erode)=>{const f=Float32Array.from(m),o=extrema(f,nx,ny,r,erode?1:-1);return Uint8Array.from(o);};
// outer ring of a cell mask, corner to corner, building on the left
function ring(m,nx,ny){let s=-1;for(let i=0;i<m.length;i++)if(m[i]){s=i;break;}if(s<0)return[];const at=(i,j)=>i>=0&&j>=0&&i<nx&&j<ny&&m[j*nx+i];
  let x=s%nx,y=(s/nx)|0,d=0;const X=x,Y=y,R=[[x,y]],dx=[1,0,-1,0],dy=[0,1,0,-1];                     // d: 0 E,1 N,2 W,3 S; walks lattice corners
  for(let it=0;it<4*m.length+8;it++){const L=[[x,y],[x-1,y],[x-1,y-1],[x,y-1]][d],Rr=[[x,y-1],[x,y],[x-1,y],[x-1,y-1]][d];
    if(at(Rr[0],Rr[1])){d=(d+3)%4;R.push([x,y]);}else if(!at(L[0],L[1])){d=(d+1)%4;R.push([x,y]);continue;}
    x+=dx[d];y+=dy[d];if(x===X&&y===Y&&it>0)break;}
  return R;}
const areaOf=P=>{let a=0;for(let i=0,j=P.length-1;i<P.length;j=i++)a+=P[j][0]*P[i][1]-P[i][0]*P[j][1];return a/2;};
function dpRing(P,tol){if(P.length<5)return P;let a=0,b=0,m=0;for(let i=1;i<P.length;i++){const d=hyp(P[i][0]-P[0][0],P[i][1]-P[0][1]);if(d>m){m=d;b=i;}}
  const half=(Q)=>{const keep=new Uint8Array(Q.length);keep[0]=keep[Q.length-1]=1;const st=[[0,Q.length-1]];while(st.length){const[i,j]=st.pop(),p=Q[i],q=Q[j],h=hyp(q[0]-p[0],q[1]-p[1])||1e-9;let w=tol,k=-1;
    for(let t=i+1;t<j;t++){const e=Math.abs((Q[t][0]-p[0])*(q[1]-p[1])-(Q[t][1]-p[1])*(q[0]-p[0]))/h;if(e>w){w=e;k=t;}}if(k>0){keep[k]=1;st.push([i,k],[k,j]);}}return Q.filter((_,i)=>keep[i]);};
  return half(P.slice(a,b+1)).slice(0,-1).concat(half(P.slice(b).concat([P[0]])).slice(0,-1));}
function findBuildings(c,b,S,P,say){
  say('Outlining buildings');const up=S.up,dA=density(c,b,up)||.1,cs=clamp(1.15/Math.sqrt(dA),.75,3),hg=new Float32Array(c.n),hi=[];let n6=0;
  for(const i of up){hg[i]=c.z[i]-S.dem.bil(c.x[i],c.y[i]);if(hg[i]>=P.bldgMinH&&hg[i]<400){hi.push(i);if(c.C[i]===6&&!P.low&&!P.c17)n6++;}}
  const use6=n6>200,roofPts=new Uint8Array(c.n);S.hg=hg;S.roof=roofPts;S.bmask=null;if(!hi.length)return[];
  const src=use6?hi.filter(i=>c.C[i]===6):c.labels?hi.filter(i=>c.C[i]===66):hi,I=new Index(c,b,cs,src),g=I.g,nx=g.nx,ny=g.ny;let m=new Uint8Array(nx*ny);
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const k=j*nx+i;if(I.s[k+1]===I.s[k])continue;if(use6){m[k]=1;continue;}
    // the top returns of the 3x3 neighbourhood must be flat; canopy is rough and gives many returns per pulse
    let ids=[],mr=0;for(let q=Math.max(0,j-1);q<=Math.min(ny-1,j+1);q++)for(let e=I.s[q*nx+Math.max(0,i-1)];e<I.s[q*nx+Math.min(nx-1,i+1)+1];e++){ids.push(I.o[e]);}
    if(ids.length<5)continue;const zs=quant(ids.map(p=>c.z[p]),.5);ids=ids.filter(p=>Math.abs(c.z[p]-zs)<3);for(const p of ids)if(c.NR&&c.NR[p]>1)mr++;
    if(ids.length<5)continue;const r=planeRms(c,ids),f=mr/ids.length;if((r<.22&&f<.55||r<.45&&f<.12)&&!(ids.length>7&&thinRow(c,ids)))m[k]=1;}
  m=morph(m,nx,ny,1,false);m=morph(m,nx,ny,1,true);const op=morph(morph(m,nx,ny,1,true),nx,ny,1,false);for(let i=0;i<m.length;i++)m[i]=m[i]&&op[i];
  const{out}=components(m,nx,ny),feats=[];S.bmask=g.like();
  for(const comp of out){if(comp.length*cs*cs<P.bldgMinA)continue;
    const mm=new Uint8Array(nx*ny);for(const k of comp)mm[k]=1;const gm=morph(mm,nx,ny,1,false),pts=[];
    const zc=med(comp.map(k=>{let z=-1e9;for(let e=I.s[k];e<I.s[k+1];e++)z=Math.max(z,c.z[I.o[e]]);return z>-1e8?z:NaN;}).filter(v=>v===v));
    let nm=0;for(let k=0;k<gm.length;k++)if(gm[k])for(let e=I.s[k];e<I.s[k+1];e++){const p=I.o[e];if(mm[k]||(!(c.NR&&c.NR[p]>1)&&c.z[p]<zc+8)){pts.push(p);if(c.NR&&c.NR[p]>1)nm++;}}
    if(pts.length<20||nm/pts.length>.4)continue;
    const flat=use6?0:med(comp.filter((_,q)=>q%Math.ceil(comp.length/150)===0).map(k=>{const i=k%nx,j=(k/nx)|0,ids=[];for(let q=Math.max(0,j-1);q<=Math.min(ny-1,j+1);q++)for(let e=I.s[q*nx+Math.max(0,i-1)];e<I.s[q*nx+Math.min(nx-1,i+1)+1];e++)ids.push(I.o[e]);return ids.length>4?planeRms(c,ids):1;}));
    if(flat>P.roofRough)continue;
    // dominant direction from the traced outline
    const R0=ring(mm,nx,ny).map(p=>[g.x0+p[0]*cs,g.y0+p[1]*cs]),Q=dpRing(R0,1.3*cs);let a4=0,b4=0;
    for(let i=0;i<Q.length;i++){const p=Q[i],q=Q[(i+1)%Q.length],L=hyp(q[0]-p[0],q[1]-p[1]),t=4*Math.atan2(q[1]-p[1],q[0]-p[0]);a4+=L*L*Math.cos(t);b4+=L*L*Math.sin(t);}
    let th=Math.atan2(b4,a4)/4;
    {let bs=Infinity,bt=th;for(let d=-8;d<=8.01;d+=.5){const t=th+d*Math.PI/180,C=Math.cos(t),Sn=Math.sin(t),X=pts.map(p=>c.x[p]*C+c.y[p]*Sn),Y=pts.map(p=>-c.x[p]*Sn+c.y[p]*C);
      // sharpest edges: slices of the extreme faces line up best at the true angle
      let sc=0;for(const[A,B]of[[X,Y],[Y,X]]){const bl=new Map();for(let i=0;i<A.length;i++){const k=Math.floor(B[i]/(2*cs)),o=bl.get(k);if(!o)bl.set(k,[A[i],A[i]]);else{if(A[i]<o[0])o[0]=A[i];if(A[i]>o[1])o[1]=A[i];}}
        const v=[...bl.values()];for(const e of[0,1]){const w=v.map(o=>o[e]),md=med(w);sc+=w.reduce((s,u)=>s+Math.min(2,Math.abs(u-md)),0)/w.length;}}
      if(sc<bs){bs=sc;bt=t;}}th=bt;}
    const C=Math.cos(th),Sn=Math.sin(th),U=pts.map(p=>c.x[p]*C+c.y[p]*Sn),W=pts.map(p=>-c.x[p]*Sn+c.y[p]*C),lb={x0:Math.min(...bigMin(U)),x1:bigMax(U),y0:Math.min(...bigMin(W)),y1:bigMax(W)};
    lb.x0-=2*cs;lb.y0-=2*cs;lb.x1+=2*cs;lb.y1+=2*cs;const rg=new Grid(lb,cs);let rm=new Uint8Array(rg.v.length);for(let i=0;i<U.length;i++)rm[rg.k(U[i],W[i])]=1;
    rm=morph(morph(rm,rg.nx,rg.ny,1,false),rg.nx,rg.ny,1,true);const rc=components(rm,rg.nx,rg.ny).out.sort((p,q)=>q.length-p.length)[0];const r1=new Uint8Array(rm.length);for(const k of rc)r1[k]=1;
    let z=ring(r1,rg.nx,rg.ny).map(p=>[rg.x0+p[0]*cs,rg.y0+p[1]*cs]);if(z.length<4)continue;
    let poly=null;{// alternating coordinates; a short jog is folded into its neighbours until none is left
      if(Math.abs(z[0][0]-z[z.length-1][0])<1e-6)z=z.slice(1).concat([z[0]]);
      let co=[];for(let i=0;i<z.length;i++){const p=z[i],q=z[(i+1)%z.length];co.push(Math.abs(p[0]-q[0])<1e-6?{a:0,c:p[0]}:{a:1,c:p[1]});}
      const len=k=>Math.abs(co[(k+1)%co.length].c-co[(k-1+co.length)%co.length].c);
      while(co.length>4){let k=-1,w=P.bldgJog;for(let i=0;i<co.length;i++){const L=len(i);if(L<w){w=L;k=i;}}if(k<0)break;const p=(k-1+co.length)%co.length,q=(k+1)%co.length,lp=len(p),lq=len(q);
        co[p].c=(co[p].c*lp+co[q].c*lq)/((lp+lq)||1);const rmv=new Set([k,q]);co=co.filter((_,i)=>!rmv.has(i));}
      const nC=co.length,sgn=k=>{const d=co[(k+1)%nC].c-co[(k-1+nC)%nC].c;return co[k].a===0?Math.sign(d):-Math.sign(d);};   // outward direction (ring runs with the roof on its left)
      const nc=co.map((o,k)=>{const s0=co[(k-1+nC)%nC].c,s1=co[(k+1)%nC].c,lo=Math.min(s0,s1),h=Math.max(s0,s1),sg=sgn(k),A=o.a===0?U:W,B=o.a===0?W:U,sl=Math.max(1.5,1.5*cs),bk=new Map();
        for(let i=0;i<A.length;i++){if(B[i]<lo+.5||B[i]>h-.5||Math.abs(A[i]-o.c)>2.2*cs)continue;const q=Math.floor(B[i]/sl),v=sg*A[i];if(!(bk.get(q)>=v))bk.set(q,v);}
        return bk.size>=2?sg*med([...bk.values()])+sg*.25/Math.sqrt(dA):o.c;});
      co.forEach((o,k)=>{o.c=nc[k];});
      const V=co.map((o,k)=>{const q=co[(k+1)%nC];return o.a===0?[o.c,q.c]:[q.c,o.c];});poly=V.map(p=>[p[0]*C-p[1]*Sn,p[0]*Sn+p[1]*C]);}
    const A0=comp.length*cs*cs,A1=Math.abs(areaOf(poly));let sq=true;
    {let inn=0,tot=0;const inside=(x,y)=>{let r=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],q=poly[j];if((a[1]>y)!==(q[1]>y)&&x<(q[0]-a[0])*(y-a[1])/(q[1]-a[1])+a[0])r=!r;}return r;};
      for(const k of comp){tot++;if(inside(g.cx(k%nx),g.cy((k/nx)|0)))inn++;}if(inn/tot<.9||A1>1.45*A0){sq=false;poly=dpRing(R0,1.1*cs);}}
    for(const p of pts)roofPts[p]=1;for(let k=0;k<gm.length;k++)if(gm[k])S.bmask.v[k]=1;
    if(areaOf(poly)<0)poly.reverse();
    // elevation of a corner = ground just outside it (a BLD shot is taken at the ground)
    const ce=[0,0];for(const p of poly){ce[0]+=p[0]/poly.length;ce[1]+=p[1]/poly.length;}
    const v=poly.map(p=>{const dx=p[0]-ce[0],dy=p[1]-ce[1],h=hyp(dx,dy)||1;let z=0;for(let r=1.5;r<9;r+=1){z=S.dem.bil(p[0]+dx/h*r,p[1]+dy/h*r);if(S.away.at(p[0]+dx/h*r,p[1]+dy/h*r)<1.5*S.gs)break;}return{x:p[0],y:p[1],z,t:[]};});
    feats.push({kind:'line',code:'BLD',v,closed:true,grp:'building',q:clamp((sq?.8:.4)-.3*nm/pts.length+(dA>2?.1:0),.1,.95),info:{area:Math.abs(areaOf(poly)),h:med(pts.map(p=>hg[p])),sq,flat,mr:nm/pts.length}});}
  // small elevated planes touching nothing (canopy tops, vehicles) stay available to the tree step
  return feats;}
function bigMin(a){let m=Infinity;for(const v of a)if(v<m)m=v;return[m];}
function bigMax(a){let m=-Infinity;for(const v of a)if(v>m)m=v;return m;}

// straight thin strips in a cell mask, each followed to its ends
function strips(g,m,o){const cs=g.cs,nx=g.nx,ny=g.ny;
  const used=new Uint8Array(m.length),out=[];
  for(let s=0;s<m.length;s++){if(!m[s]||used[s])continue;const X=s%nx,Y=(s/nx)|0,L=[];for(let q=-o.win;q<=o.win;q++)for(let p=-o.win;p<=o.win;p++){const a=X+p,d=Y+q;if(a>=0&&d>=0&&a<nx&&d<ny&&m[d*nx+a]&&!used[d*nx+a])L.push([a,d]);}
    if(L.length<8)continue;const pca=Q=>{let x=0,y=0;for(const p of Q){x+=p[0];y+=p[1];}x/=Q.length;y/=Q.length;let a=0,d=0,e=0;for(const p of Q){a+=(p[0]-x)**2;d+=(p[1]-y)**2;e+=(p[0]-x)*(p[1]-y);}const t=.5*Math.atan2(2*e,a-d),r=Math.sqrt((a-d)**2/4+e*e);return{x,y,t,s:Math.sqrt(Math.max(0,(a+d)/2-r)/Q.length),l:Math.sqrt(((a+d)/2+r)/Q.length)};};
    let f=pca(L);if(f.s>o.sd||f.l<.44*o.win)continue;let Q=[];
    for(let it=0;it<4;it++){Q=[];const ux=Math.cos(f.t),uy=Math.sin(f.t);for(const sg of[1,-1]){let gap=0;for(let r=sg>0?0:1;gap<o.gap&&r<4000;r++){let hit=false;for(let w=-o.half-1;w<=o.half+1;w++){const a=Math.round(f.x+sg*r*ux-w*uy),d=Math.round(f.y+sg*r*uy+w*ux);if(a>=0&&d>=0&&a<nx&&d<ny&&m[d*nx+a]&&!used[d*nx+a]){Q.push([a,d]);hit=true;}}gap=hit?0:gap+1;}}if(Q.length<8)break;f=pca(Q);}
    if(Q.length<8)continue;const ux=Math.cos(f.t),uy=Math.sin(f.t),T=Q.map(p=>(p[0]-f.x)*ux+(p[1]-f.y)*uy),t0=Math.min(...T),t1=Math.max(...T);for(const p of Q)used[p[1]*nx+p[0]]=1;
    if((t1-t0)*cs<o.min||f.s>o.sd+.1)continue;out.push({p:[t0,t1].map(t=>[g.x0+(f.x+t*ux+.5)*cs,g.y0+(f.y+t*uy+.5)*cs]),s:f.s*cs});}
  return out;}
/* What belongs to a building seen from the street. S.bldg(x,y,h) is 1 on a wall or in the rooms behind it, 2 on what may hang on it (balconies,
   columns, signs), else 0. The room side of a wall is the one where the scanner saw next to no ground. */
// a low crown is full of tall columns of points on all sides; a wall is one row of them
function crownLike(g,m,s){const l=hyp(s[1][0]-s[0][0],s[1][1]-s[0][1]),ux=(s[1][0]-s[0][0])/l,uy=(s[1][1]-s[0][1])/l,n=[0,0,0];let k=0;for(let t=0;t<=l;t+=.5,k++)[0,1,-1].forEach((q,e)=>{let h=0;for(const w of q?[1.8,2.4,3]:[-.5,0,.5]){const x=s[0][0]+ux*t-uy*w*(q||1),y=s[0][1]+uy*t+ux*w*(q||1);if(m(g.k(x,y)))h=1;}n[e]+=h;});return l<30&&Math.min(n[1],n[2])>.4*k||l<16&&Math.max(n[1],n[2])>.5*k;}
function wallsOf(c,b,S,all,long,tall){S.bldg=null;S.wallD=null;const L=all.filter(long);for(const s of all)if(!long(s)&&L.some(w=>[0,1].some(k=>segD(s[k][0],s[k][1],w)<25)))L.push(s);if(!L.length)return;
  // what is left of a wall behind a tree or a pole: more tall columns on the same line, a little further on
  for(let i=0,n=L.length;i<n;i++){const s=L[i],l=hyp(s[1][0]-s[0][0],s[1][1]-s[0][1]),ux=(s[1][0]-s[0][0])/l,uy=(s[1][1]-s[0][1])/l;if(l<12)continue;L[i]=[-1,1].map(q=>{const p=s[q<0?0:1];let far=0,hit=0;for(let r=1;r<far+12&&r<40;r+=.5){let h=0;for(const w of[-.6,0,.6]){const x=p[0]+ux*r*q-uy*w,y=p[1]+uy*r*q+ux*w;if(x>b.x0&&x<b.x1&&y>b.y0&&y<b.y1&&tall(x,y))h=1;}if(h&&++hit>1)far=r;}return[p[0]+ux*far*q,p[1]+uy*far*q];});}
  // one wall with a gap in it, where a tree or a van stood in the way
  const G=[];for(let i=0;i<L.length;i++)for(let j=0;j<L.length;j++){if(i===j)continue;const a=L[i],q=L[j],l=hyp(a[1][0]-a[0][0],a[1][1]-a[0][1]),ux=(a[1][0]-a[0][0])/l,uy=(a[1][1]-a[0][1])/l,T=q.map(p=>(p[0]-a[0][0])*ux+(p[1]-a[0][1])*uy),D=q.map(p=>Math.abs((p[0]-a[0][0])*uy-(p[1]-a[0][1])*ux)),t=Math.min(...T);if(Math.max(...D)<1.5&&t>l-1&&t-l<25)G.push([a[1],q[T[0]<T[1]?0:1]]);}
  const g=new Grid(b,1),w=g.like(),gr=g.like(),top=g.like(),inn=g.like(),put=(s)=>{const n=Math.ceil(2*hyp(s[1][0]-s[0][0],s[1][1]-s[0][1]))+1;for(let i=0;i<=n;i++)w.v[g.k(s[0][0]+(s[1][0]-s[0][0])*i/n,s[0][1]+(s[1][1]-s[0][1])*i/n)]=1;};L.concat(G).forEach(put);
  for(const i of S.ids)gr.v[g.k(c.x[i],c.y[i])]++;for(const i of S.up){const k=g.k(c.x[i],c.y[i]);if(S.hg[i]>top.v[k]&&S.hg[i]<400)top.v[k]=S.hg[i];}
  const d=distTo(w,i=>w.v[i]>0);S.wallD=d;
  for(const s of L){const l=hyp(s[1][0]-s[0][0],s[1][1]-s[0][1]),ux=(s[1][0]-s[0][0])/l,uy=(s[1][1]-s[0][1])/l,n=Math.max(2,Math.ceil(l)),cnt=[0,0],sum=[0,0],H=[];
    for(let i=0;i<=n;i++){const x=s[0][0]+ux*l*i/n,y=s[0][1]+uy*l*i/n;H.push(Math.max(top.at(x,y),top.at(x+uy,y-ux),top.at(x-uy,y+ux)));[1,-1].forEach((q,e)=>{for(let r=2;r<16;r++){const X=x-uy*r*q,Y=y+ux*r*q;if(X<b.x0||X>b.x1||Y<b.y0||Y>b.y1)continue;cnt[e]++;sum[e]+=Math.min(8,gr.at(X,Y));}});}
    const A=sum[0]/(cnt[0]||1),B=sum[1]/(cnt[1]||1),front=Math.max(A,B),back=Math.min(A,B);if(front<.1||back>.3*front)continue;const q=A<B?1:-1,h=quant(H,.6);
    for(let i=0;i<=n;i++){const x=s[0][0]+ux*l*i/n,y=s[0][1]+uy*l*i/n;let run=0;for(let r=1;r<60;r+=.7){const X=x-uy*r*q,Y=y+ux*r*q;if(X<b.x0||X>b.x1||Y<b.y0||Y>b.y1)break;if(r>2&&gr.at(X,Y)>.4*front){run++;if(run>6)break;}else run=Math.max(0,run-1);const k=g.k(X,Y);if(h>inn.v[k])inn.v[k]=h;}}}
  // up to the top of the wall in front; a crown that shows above it is a tree in the yard behind
  S.bldg=(x,y,h)=>{const D=d.at(x,y);return D<1.7||inn.at(x,y)>0&&h<inn.at(x,y)+4?1:D<6?2:0;};}
const segD=(x,y,w)=>{const dx=w[1][0]-w[0][0],dy=w[1][1]-w[0][1],t=clamp(((x-w[0][0])*dx+(y-w[0][1])*dy)/(dx*dx+dy*dy||1),0,1);return hyp(x-w[0][0]-t*dx,y-w[0][1]-t*dy);};
// labels say it is something else than a pole or sign
const LAB=c=>c.labels?i=>c.C[i]>=65&&c.C[i]!==67:()=>false;
/* is it part of a building: does it join up, half a step at a time, with a wall no more than 9 ft off? */
function joins(c,b,S,I){return(x,y)=>{if(!S.wallD||S.wallD.at(x,y)>9)return false;const seen=new Set(),q=[],key=(a,d,e)=>a+40*(d+40*e),X=x-12,Y=y-12,cell=new Set();I.each(x,y,11.5,p=>{const h=S.hg[p];if(h>3&&h<60)cell.add(key(Math.floor((c.x[p]-X)/.8),Math.floor((c.y[p]-Y)/.8),Math.floor(h/.8)));});
    for(const k of cell){const i=k%40,j=((k/40)|0)%40;if(hyp((i+.5)*.8-12,(j+.5)*.8-12)<1.3){seen.add(k);q.push(k);}}let hit=0;while(q.length){const k=q.pop(),i=k%40,j=((k/40)|0)%40,e=(k/1600)|0;if(S.wallD.at(X+(i+.5)*.8,Y+(j+.5)*.8)<1.2&&++hit>5)return true;for(let a=-1;a<2;a++)for(let d=-1;d<2;d++)for(let f=-1;f<2;f++){const m=key(i+a,j+d,e+f);if(i+a>=0&&j+d>=0&&i+a<40&&j+d<40&&e+f>=0&&cell.has(m)&&!seen.has(m)){seen.add(m);q.push(m);}}}return false;};}
/* The same with wider cells and up to 65 ft, for walls with few points on them: far off, thinned on loading, or with a glass front at street level.
   Less is asked of each cell, so each wall found has to prove itself: tall along most of its length, and thin. */
// straight rows of tall cells, the strongest first; a taller cell counts for more, so the wall goes before the balconies in front of it. Yes to a row takes its cells out
function*tallLines(g,m,bits,pc,min){const cs=g.cs,nx=g.nx,NT=360,K=[];for(let k=0;k<m.length;k++)if(m[k])K.push(k);if(K.length<5)return;while(K.length>60000)for(let i=K.length-1;i>=0;i-=2)K.splice(i,1);
  const co=[],si=[];for(let a=0;a<NT;a++){co.push(Math.cos(a*Math.PI/NT));si.push(Math.sin(a*Math.PI/NT));}const R=Math.ceil(Math.hypot(nx,g.ny))+2,NR=2*R,acc=new Float32Array(NT*NR),wt=K.map(k=>pc(bits[k]));
  const vote=(i,s)=>{const x=K[i]%nx,y=(K[i]/nx)|0,w=s*wt[i];for(let a=0;a<NT;a++)acc[a*NR+Math.round(R+y*co[a]-x*si[a])]+=w;};for(let i=0;i<K.length;i++)vote(i,1);const live=new Uint8Array(K.length).fill(1);
  const top=new Float32Array(NT),at=new Int32Array(NT),row=a=>{let q=a*NR,e=q+NR,h=-1,w=q;for(;q<e;q++)if(acc[q]>h){h=acc[q];w=q;}top[a]=h;at[a]=w;};
  for(let n=0,bad=0;n<600&&bad<60;n++){for(let a=0;a<NT;a++)row(a);let A=0;for(let a=1;a<NT;a++)if(top[a]>top[A])A=a;if(top[A]<4*min/cs)return;const r=at[A]-A*NR-R,ux=co[A],uy=si[A],H=[];
    for(let i=0;i<K.length;i++)if(live[i]){const x=K[i]%nx,y=(K[i]/nx)|0,d=y*ux-x*uy-r;if(Math.abs(d)<1.3)H.push([x*ux+y*uy,i]);}H.sort((p,q)=>p[0]-q[0]);let took=false;
    for(let i=0,j;i<H.length;i=j){j=i+1;while(j<H.length&&(H[j][0]-H[j-1][0])*cs<12)j++;const t0=H[i][0],t1=H[j-1][0];if((t1-t0+1)*cs<min||j-i<5||(j-i)<.4*(t1-t0+1))continue;
      if(yield[t0-.4,t1+.4].map(t=>[g.x0+(t*ux-r*uy+.5)*cs,g.y0+(t*uy+r*ux+.5)*cs])){took=true;for(let q=0;q<K.length;q++)if(live[q]){const x=K[q]%nx,y=(K[q]/nx)|0,t=x*ux+y*uy;if(Math.abs(y*ux-x*uy-r)*cs<2.2&&t>t0-1&&t<t1+1){live[q]=0;vote(q,-1);}}}}
    if(took)bad=0;else{bad++;for(let a=A-3;a<=A+3;a++)for(let d=-1;d<2;d++){const e=(a+NT)%NT,q=a<0||a>=NT?-r:r;acc[e*NR+Math.round(R+q)+d]=0;}}}}
function moreWalls(c,b,S,P,cs,every,G){const g=new Grid(b,cs);if(g.v.length>30e6)return;const hg=S.hg,bits=new Uint32Array(g.v.length),m=new Uint8Array(g.v.length),done=g.like(),ids=[],pc=v=>{let n=0;while(v){v&=v-1;n++;}return n;};
  for(const s of every){const l=hyp(s[1][0]-s[0][0],s[1][1]-s[0][1]),n=Math.ceil(2*l/cs)+1;for(let i=0;i<=n;i++){const x=s[0][0]+(s[1][0]-s[0][0])*i/n,y=s[0][1]+(s[1][1]-s[0][1])*i/n;for(let a=-3;a<4;a++)for(let d=-3;d<4;d++)done.v[g.k(x+a,y+d)]=1;}}
  for(const i of S.up){const h=hg[i];if(h<1||h>65||S.roof[i]||c.labels&&c.C[i]!==66)continue;const k=g.k(c.x[i],c.y[i]);if(done.v[k])continue;bits[k]|=1<<Math.min(31,(h-1)/2|0);ids.push(i);}
  for(let k=0;k<bits.length;k++)if(bits[k]&&pc(bits[k])>=(c.labels?3:4))m[k]=1;
  // the ground stops at a building; it runs on under a tree. A side wall may stand where no ground is seen at all: it joins another wall
  const gr=new Grid(b,2);for(const i of S.ids)gr.v[gr.k(c.x[i],c.y[i])]++;const hides=([p,q])=>{const l=hyp(q[0]-p[0],q[1]-p[1]),ux=(q[0]-p[0])/l,uy=(q[1]-p[1])/l,s=[0,0];let k=0;[1,-1].forEach((e,j)=>{for(let t=1;t<l;t+=2)for(let r=3;r<16;r+=2){const x=p[0]+ux*t-uy*r*e,y=p[1]+uy*t+ux*r*e;if(x>b.x0&&x<b.x1&&y>b.y0&&y<b.y1){s[j]+=Math.min(12,gr.at(x,y));k++;}}});const m=Math.max(...s);return m>.1*k*Math.min(12,4*S.dens)&&Math.min(...s)<.4*m;};
  const I=new Index(c,b,4,ids);
  const T=tallLines(g,m,bits,pc,Math.max(10,P.minFacade));for(let r=T.next();!r.done;r=T.next(yes(r.value)));
  function yes(s){
    // settle the line on the points near it, then judge it
    let[p,q]=s,ok=true,U,L=[],l=0;for(let it=0;it<3&&ok;it++){l=hyp(q[0]-p[0],q[1]-p[1]);const ux=(q[0]-p[0])/l,uy=(q[1]-p[1])/l,w=[cs*1.5+.6,1.5,1.2][it],seen=new Set();L=[];for(let t=0;t<=l;t+=3)I.each(p[0]+ux*t,p[1]+uy*t,5,i=>{if(seen.has(i))return;seen.add(i);const dx=c.x[i]-p[0],dy=c.y[i]-p[1],T=dx*ux+dy*uy;if(T>-1.5&&T<l+1.5)L.push([T,dy*ux-dx*uy,hg[i]]);});
      const D=L.filter(e=>Math.abs(e[1])<w);if(D.length<12){ok=false;break;}if(it===0){const H=new Map();for(const e of D){const k=Math.round(e[1]*2);H.set(k,(H.get(k)||0)+1);}let k0=0,n0=0;for(const[k]of H){const n=(H.get(k)||0)+.5*((H.get(k-1)||0)+(H.get(k+1)||0));if(n>n0){n0=n;k0=k;}}for(const e of[p,q]){e[0]-=uy*k0/2;e[1]+=ux*k0/2;}continue;}
      if(it===1){let a=0,d=0,e=0,f=0;for(const v of D){a+=v[0];d+=v[1];}a/=D.length;d/=D.length;for(const v of D){e+=(v[0]-a)*(v[1]-d);f+=(v[0]-a)**2;}const k=f?clamp(e/f,-.12,.12):0,at=t=>d+k*(t-a),o0=at(0),o1=at(l);p=[p[0]-uy*o0,p[1]+ux*o0];q=[q[0]-uy*o1,q[1]+ux*o1];continue;}
      U=D;}
    if(!ok)return false;const n=Math.max(2,Math.round(l/4)),B=new Array(n).fill(0);for(const e of U)B[clamp(Math.floor(e[0]/l*n),0,n-1)]|=1<<Math.min(31,Math.max(0,e[2]-1)/2|0);
    const high=quant(U.map(e=>e[2]),.95),full=B.filter(v=>pc(v)>=4).length/n,side=[1,-1].map(k=>L.filter(e=>e[1]*k>1.5&&e[1]*k<4.2).length*2.4/2.7/U.length);
    // a wall is a plane, a crown or a row of balcony ends is spread out
    const core=U.filter(e=>Math.abs(e[1])<.5).length/U.length;if(high<9||full<.6||core<(l<25?.8:c.labels?.6:.7)||!c.labels&&(Math.min(...side)>.2||Math.max(...side)>1.6||Math.max(...side)>.3&&core<.8))return false;const w=[p,q];if((!c.labels||l<25)&&!hides(w)&&!every.some(o=>{const L=hyp(o[1][0]-o[0][0],o[1][1]-o[0][1]),k=Math.abs((o[1][0]-o[0][0])*(q[0]-p[0])+(o[1][1]-o[0][1])*(q[1]-p[1]))/L/hyp(q[0]-p[0],q[1]-p[1]);return(k<.35||k>.97)&&(w.some(e=>segD(e[0],e[1],o)<4)||o.some(e=>segD(e[0],e[1],w)<4));}))return false;
    // the back of a wall that is already drawn, or the balconies in front of it
    const same=every.some(o=>{const L=hyp(o[1][0]-o[0][0],o[1][1]-o[0][1]),k=Math.abs((o[1][0]-o[0][0])*(q[0]-p[0])+(o[1][1]-o[0][1])*(q[1]-p[1]))/L/hyp(q[0]-p[0],q[1]-p[1]);return k>.95&&[0,.25,.5,.75,1].filter(t=>segD(p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,o)<6).length>2;});if(!same)every.push(w);return true;}
  G.push([g,m]);}
/* walls seen from the ground (tripod / mobile scans): vertical, straight strips of points */
function findFacades(c,b,S,P,have){const cs=(b.x1-b.x0)*(b.y1-b.y0)*4>30e6?1:.5,g=new Grid(b,cs);if(g.v.length>30e6)return[];const bits=new Uint32Array(g.v.length),hg=S.hg;
  for(const i of S.up){const h=hg[i];if(h<1||h>17||S.roof[i]||c.labels&&c.C[i]!==66)continue;const k=g.k(c.x[i],c.y[i]);bits[k]|=1<<Math.floor(h-1);}
  const pc=v=>{let n=0;while(v){v&=v-1;n++;}return n;},m=new Uint8Array(bits.length);for(let k=0;k<bits.length;k++)if(bits[k]&&pc(bits[k])>=7)m[k]=1;
  const every=S.dens<8?[]:strips(g,m,{win:5,half:1,sd:.9,gap:6,min:Math.min(6,P.minFacade)}).map(o=>o.p).filter(o=>!crownLike(g,k=>m[k]||pc(bits[k])>3,o)),long=o=>hyp(o[1][0]-o[0][0],o[1][1]-o[0][1])>=P.minFacade,out=every.filter(long);
  const G=[[g,m]];for(const f of[1,2])if(f>=2*cs||cs===.5)moreWalls(c,b,S,P,f,every,G);out.length=0;out.push(...every.filter(long));
  wallsOf(c,b,S,every,long,(x,y)=>G.some(([g,m])=>m[g.k(x,y)]));if(!P.buildings)return[];
  // meet neighbouring walls at their corner
  for(let a=0;a<out.length;a++)for(let q=a+1;q<out.length;q++){const A=out[a],B=out[q],d1=[A[1][0]-A[0][0],A[1][1]-A[0][1]],d2=[B[1][0]-B[0][0],B[1][1]-B[0][1]],cr=d1[0]*d2[1]-d1[1]*d2[0];if(Math.abs(cr)<.3*hyp(...d1)*hyp(...d2))continue;
    const t=((B[0][0]-A[0][0])*d2[1]-(B[0][1]-A[0][1])*d2[0])/cr,p=[A[0][0]+t*d1[0],A[0][1]+t*d1[1]];const ia=hyp(p[0]-A[0][0],p[1]-A[0][1])<hyp(p[0]-A[1][0],p[1]-A[1][1])?0:1,ib=hyp(p[0]-B[0][0],p[1]-B[0][1])<hyp(p[0]-B[1][0],p[1]-B[1][1])?0:1;
    if(hyp(p[0]-A[ia][0],p[1]-A[ia][1])<3&&hyp(p[0]-B[ib][0],p[1]-B[ib][1])<3){A[ia]=p;B[ib]=p.slice();}}
  const roof=S.bmask;return out.filter(w=>!roof||![0,.5,1].some(t=>roof.at(w[0][0]+(w[1][0]-w[0][0])*t,w[0][1]+(w[1][1]-w[0][1])*t)>0)).map(w=>({kind:'line',code:'BLD',closed:false,v:w.map(p=>({x:p[0],y:p[1],z:S.dem.bil(p[0],p[1]),t:[]})),grp:'building',q:.6,info:{len:hyp(w[1][0]-w[0][0],w[1][1]-w[0][1]),facade:true}}));}


/* A curb that goes round an island comes back to where it started, and the finder often carries it on past the start, so its two
   ends overlap. Look for the closest pair of shots, one in the first 35% of the line and one in the last 35%, with at least half
   the line between them: within 2.5 ft they are the same place, so the bits outside them are the overlap; drop them and close the
   line there. Ends that stop short of each other within 6 ft, round a loop, close as they are. Returns true when it closed. */
function closeLoop(f){const v=f.v,n=v.length;if(n<6)return false;const arc=[0];for(let k=1;k<n;k++)arc.push(arc[k-1]+Math.hypot(v[k].x-v[k-1].x,v[k].y-v[k-1].y));const L=arc[n-1];if(L<30)return false;
  let best=null;for(let i=0;i<n&&arc[i]<=.35*L;i++)for(let j=n-1;j>i&&arc[j]>=.65*L;j--){if(arc[j]-arc[i]<.5*L)continue;const d=Math.hypot(v[j].x-v[i].x,v[j].y-v[i].y);if(!best||d<best.d)best={i,j,d};}
  if(!best)return false;const gap=Math.hypot(v[n-1].x-v[0].x,v[n-1].y-v[0].y);
  // round a loop, not a long curb that happens to bend back: the ends have to close a real area
  let area=0;for(let k=best.i;k<=best.j;k++){const a=v[k],b=v[k===best.j?best.i:k+1];area+=a.x*b.y-b.x*a.y;}area=Math.abs(area)/2;if(area<.02*L*L)return false;
  if(best.d<=2.5&&(best.i>0||best.j<n-1)){f.v=v.slice(best.i,best.d<1?best.j:best.j+1);f.closed=true;f.island='trimmed';return true;}
  if(gap<=6&&best.i===0&&best.j===n-1){f.closed=true;f.island='closed';return true;}
  return false;}
/* ---------- 4. wires, poles, trees ---------- */
function findWires(c,b,S,say){say('Looking for overhead wires');const ids=[];for(const i of S.up)if(S.hg[i]>13&&S.hg[i]<90&&!S.roof[i]&&!(S.bldg&&S.bldg(c.x[i],c.y[i],S.hg[i])===1))ids.push(i);const W=[];
  if(c.labels){for(const i of ids)if(c.C[i]===14)W.push(i);return new Index(c,b,4,W);}
  // where a scan is dense, one point stands for all those in the same half foot; it speaks for them too
  let one=ids,mate=null;if(ids.length>15000){const K=new Map(),nx=Math.ceil((b.x1-b.x0)*2)+1,ny=Math.ceil((b.y1-b.y0)*2)+1;mate=new Map();one=[];for(const i of ids){const k=(Math.floor((c.y[i]-b.y0)*2)+ny*Math.floor(S.hg[i]*2))*nx+Math.floor((c.x[i]-b.x0)*2),a=K.get(k);if(a===undefined){K.set(k,i);one.push(i);}else{const m=mate.get(a);m?m.push(i):mate.set(a,[i]);}}if(one.length>.7*ids.length){one=ids;mate=null;}}
  const I=new Index(c,b,4,one),hit=i=>{W.push(i);if(mate&&mate.has(i))for(const j of mate.get(i))W.push(j);};
  // a wire point has neighbours strung out on one straight line through it, at the same height, and little else around
  const NA=24,ca=[],sa=[];for(let a=0;a<NA;a++){ca.push(Math.cos(a*Math.PI/NA));sa.push(Math.sin(a*Math.PI/NA));}
  const on=new Int32Array(NA),fw=new Float32Array(NA),bk=new Float32Array(NA);
  for(const i of one){if(c.C[i]===13||c.C[i]===14){hit(i);continue;}const X=c.x[i],Y=c.y[i],Z=c.z[i];let tot=0;on.fill(0);fw.fill(0);bk.fill(0);
    I.each(X,Y,6,(p,d)=>{if(d<.25||tot>400||Math.abs(c.z[p]-Z)>.4+.12*Math.sqrt(d))return;tot++;const dx=c.x[p]-X,dy=c.y[p]-Y;for(let a=0;a<NA;a++)if(Math.abs(dx*sa[a]-dy*ca[a])<.42){on[a]++;const s=dx*ca[a]+dy*sa[a];if(s>fw[a])fw[a]=s;if(s<bk[a])bk[a]=s;}});
    if(tot<3)continue;let m=0;for(let a=1;a<NA;a++)if(on[a]>on[m])m=a;if(!(on[m]>=3&&fw[m]-bk[m]>4&&on[m]>=.3*tot))continue;
    // in a dense scan a wire is an unbroken row with clear air right beside it, which the skin of a crown is not
    if(mate){let bits=0,side=0;I.each(X,Y,6,p=>{const dx=c.x[p]-X,dy=c.y[p]-Y,s=dx*ca[m]+dy*sa[m],e=Math.abs(dx*sa[m]-dy*ca[m]),dz=Math.abs(c.z[p]-Z);if(dz>1.4)return;if(e<.42&&dz<.4+.12*Math.abs(s))bits|=1<<(s+6);else if(e<1.4)side++;});let k=0;while(bits){bits&=bits-1;k++;}if(k<.7*(fw[m]-bk[m])||side>.35*on[m])continue;}
    hit(i);}
  return new Index(c,b,4,W);}
function findPoles(c,b,S,P,W,say){
  say('Looking for poles');const hg=S.hg,ids=[],lab=LAB(c);for(const i of S.up)if(hg[i]>1.5&&hg[i]<110&&!S.roof[i]&&!lab(i)&&!(S.bldg&&S.bldg(c.x[i],c.y[i],hg[i])===1))ids.push(i);
  const part=S.bldg?joins(c,b,S,new Index(c,b,4,S.up)):()=>false;
  const I=new Index(c,b,2,ids),q=new Grid(b,1),top=q.like(-1),bin=new Uint32Array(q.v.length);
  for(const i of ids){const k=q.k(c.x[i],c.y[i]),h=hg[i];if(h>top.v[k])top.v[k]=h;bin[k]|=1<<Math.min(31,Math.floor(h/3));}
  const pc=v=>{let n=0;v>>>=0;while(v){v&=v-1;v>>>=0;n++;}return n;},cand=[],dU=density(c,b,ids),dense=S.dens>4&&dU>4,wire=new Uint8Array(c.n);for(const p of W.o)wire[p]=1;
  for(let j=1;j<q.ny-1;j++)for(let i=1;i<q.nx-1;i++){const k=j*q.nx+i;if(top.v[k]<P.poleMinH-3)continue;let B=0;for(let a=-1;a<=1;a++)for(let d=-1;d<=1;d++)B|=bin[k+a*q.nx+d];const n=pc(B);if(n>=(dense?4:3))cand.push([n,k]);}
  cand.sort((a,d)=>d[0]-a[0]);const taken=q.like(),out=[];
  for(const[,k]of cand){if(taken.v[k])continue;let x=q.cx(k%q.nx),y=q.cy((k/q.nx)|0),col=[];
    for(let it=0;it<3;it++){col=[];I.each(x,y,it?1.1:1.6,p=>{col.push(p);});if(col.length<4)break;x=med(col.map(p=>c.x[p]));y=med(col.map(p=>c.y[p]));}
    if(col.length<4||taken.at(x,y))continue;
    // the pole stops at the first clear gap going up: wires passing over a street light are not part of it
    if(dense){const u=col.map(p=>hg[p]).sort((a,d)=>a-d);let e=0;while(e<u.length&&u[e]<6)e++;for(;e<u.length;e++)if(e&&u[e]-u[e-1]>3)break;if(e<u.length){const cut=u[e-1];col=col.filter(p=>hg[p]<=cut);if(col.length<4)continue;}}
    const H=quant(col.map(p=>hg[p]),1);if(H<P.poleMinH||H>105)continue;
    const nb=Math.floor((H-2)/2),occ=new Set(col.map(p=>Math.floor((hg[p]-2)/2)).filter(v=>v>=0&&v<nb)),cov=occ.size/Math.max(1,nb);
    if(cov<(dense?.6:.34))continue;
    // anything but air round the lower part of the column makes it a tree
    const head=Math.max(5,H*.3);let near=0,wide=0,low=0;for(const p of col)if(hg[p]<H-head&&hg[p]>4)low++;
    I.each(x,y,7,(p,d)=>{if(hg[p]<4||hg[p]>H-head)return;d=Math.sqrt(d);if(d>1.7&&d<4)near++;else if(d>=4)wide++;});
    if(low<(dense?6:2)||near>(dense?.12:.5)*low+(dense?2:0)||wide>(dense?.5:1.6)*low+2)continue;
    let above=0;I.each(x,y,5,p=>{if(hg[p]>H+3&&!wire[p])above++;});if(above>.5*col.length+3)continue;
    const lo=col.filter(p=>hg[p]<H-head);if(lo.length>=4){x=med(lo.map(p=>c.x[p]));y=med(lo.map(p=>c.y[p]));}
    if(S.nb&&S.nb.at(x,y)<3.5||part(x,y))continue;
    let wn=0,arm=0;W.each(x,y,9,(p,d)=>{if(d>2.2)wn++;});I.each(x,y,8,(p,d)=>{if(d>2.2&&hg[p]>H-head)arm++;});
    I.g&&taken.v.length&&(()=>{for(let a=-3;a<=3;a++)for(let d=-3;d<=3;d++)taken.v[taken.k(x+a,y+d)]=1;})();
    out.push({x,y,H,cov,n:col.length,wires:wn,arm,dense});}
  if(!dense)poleTops(c,b,S,P,ids,I,out);
  return out;}
/* From the air a pole is a few returns off its top and crossarm with nothing underneath. One of those alone
   means little, so they are only kept when they stand in a row at pole spacing (or carry wires). */
function poleTops(c,b,S,P,ids,I,out){const hg=S.hg,g=new Grid(b,2),m=new Uint8Array(g.v.length);for(const i of ids)if(hg[i]>20&&hg[i]<60)m[g.k(c.x[i],c.y[i])]=1;
  const mm=morph(m,g.nx,g.ny,1,false),K=[];
  for(const comp of components(mm,g.nx,g.ny).out){if(comp.length>60)continue;const set=[];let x=0,y=0;for(const k of comp){x+=g.cx(k%g.nx)/comp.length;y+=g.cy((k/g.nx)|0)/comp.length;}
    I.each(x,y,8,p=>{if(hg[p]>20&&mm[g.k(c.x[p],c.y[p])])set.push(p);});if(set.length<3)continue;const H=quant(set.map(p=>hg[p]),1),top=set.filter(p=>hg[p]>H-7);if(top.length<3||H<24)continue;
    x=med(top.map(p=>c.x[p]));y=med(top.map(p=>c.y[p]));let under=0,wide=0;I.each(x,y,14,(p,d)=>{if(d<36&&hg[p]>5&&hg[p]<H-9)under++;if(d>64&&hg[p]>H-14)wide++;});
    if(under>.8*top.length+1||wide>1.2*top.length+3||(S.nb&&S.nb.at(x,y)<3.5)||out.some(o=>hyp(o.x-x,o.y-y)<6))continue;K.push({x,y,H,cov:.3,n:top.length,wires:0,arm:top.length,dense:false,top:true});}
  const all=out.concat(K);
  for(const k of K){let ok=false;for(const a of all){if(a===k)continue;const L=hyp(a.x-k.x,a.y-k.y);if(L<70||L>210||Math.abs(a.H-k.H)>12)continue;const ux=(a.x-k.x)/L,uy=(a.y-k.y)/L;
      for(const q of all){if(q===k||q===a)continue;const s=(q.x-k.x)*ux+(q.y-k.y)*uy,d=Math.abs((q.x-k.x)*uy-(q.y-k.y)*ux);if(d<4&&Math.abs(q.H-k.H)<=12&&(s<-70&&s>-210||s>L+70&&s<L+210||s>70&&s<L-70))ok=true;}
      if(!ok){let n=0;const m=Math.floor((L-20)/6);for(let i=0;i<m;i++){const s=10+(i+.5)*6;let h=0;I.each(k.x+ux*s,k.y+uy*s,5,p=>{if(hg[p]>15&&hg[p]<k.H+3&&Math.abs((c.x[p]-k.x)*uy-(c.y[p]-k.y)*ux)<4)h=1;});n+=h;}if(n>=.2*m&&n<.8*m)ok=true;}}
    if(ok){k.row=true;out.push(k);}}}
function linkPoles(c,W,poles,S){const E=[];
  for(let a=0;a<poles.length;a++)for(let b=a+1;b<poles.length;b++){const A=poles[a],B=poles[b],L=hyp(B.x-A.x,B.y-A.y);if(L<35||L>260)continue;const ux=(B.x-A.x)/L,uy=(B.y-A.y)/L,m=Math.floor(L/6),hit=new Uint8Array(m),zs=[],bz=[];
    for(let i=0;i<m;i++){const b0=zs.length,s=(i+.5)*6,X=A.x+ux*s,Y=A.y+uy*s;W.each(X,Y,5,p=>{if(Math.abs((c.x[p]-X)*uy-(c.y[p]-Y)*ux)<3.5){hit[i]=1;zs.push(c.z[p]);}});if(zs.length>b0)bz.push([(i+.5)/m,quant(zs.slice(b0),.8)]);}
    if(bz.length>2){const e0=bz[0][1]-(S.dem.bil(A.x,A.y)+A.H),e1=bz[bz.length-1][1]-(S.dem.bil(B.x,B.y)+B.H);if(e0>2.5||e1>2.5||e0<-14||e1<-14)continue;}
    let cov=0;for(const h of hit)cov+=h/m;if(cov<.6)continue;
    // a wire hangs in one smooth curve; canopy does not
    {let bad=0;for(let k=1;k<bz.length-1;k++){const a=bz[k-1],q=bz[k],d=bz[k+1],z=a[1]+(d[1]-a[1])*(q[0]-a[0])/(d[0]-a[0]);if(Math.abs(z-q[1])>1.2)bad++;}if(bad>.3*bz.length)continue;}
    if(poles.some((q,i)=>i!==a&&i!==b&&(()=>{const s=(q.x-A.x)*ux+(q.y-A.y)*uy,d=Math.abs((q.x-A.x)*uy-(q.y-A.y)*ux);return s>12&&s<L-12&&d<5&&S.dem.bil(q.x,q.y)+q.H>med(zs)-4;})()))continue;
    E.push({a,b,L,cov,z:med(zs),u:[ux,uy],used:false});}
  const deg=poles.map(()=>[]);E.forEach((e,i)=>{deg[e.a].push(i);deg[e.b].push(i);});const chains=[];
  const go=(e,at)=>{const P=[at];for(;;){e.used=true;const n=e.a===at?e.b:e.a,dx=poles[n].x-poles[at].x,dy=poles[n].y-poles[at].y,h=hyp(dx,dy);P.push(n);let bi=null,bs=.5;
      for(const i of deg[n]){const f=E[i];if(f.used)continue;const m=f.a===n?f.b:f.a,s=((poles[m].x-poles[n].x)*dx+(poles[m].y-poles[n].y)*dy)/h/f.L;if(s>bs){bs=s;bi=f;}}if(!bi)return P;e=bi;at=n;}};
  const order=E.slice().sort((p,q)=>Math.min(deg[p.a].length,deg[p.b].length)-Math.min(deg[q.a].length,deg[q.b].length));
  for(const e of order)if(!e.used)chains.push(go(e,deg[e.a].length<=deg[e.b].length?e.a:e.b));
  poles.forEach((p,i)=>{p.spans=deg[i].length;});return{chains,E};}
/* Push buttons stand at signalized crossings: MnDOT's APS rules put each 1.5 to 10 ft back of the curb by its crosswalk, two
   on a corner at least 10 ft apart and 6 ft on an island, the button at 42 in. (MnDOT APS design criteria and compliance
   checklist), on the city's 5 ft post (plate 5301). A post that size near a traffic signal or a curb ramp is most likely one,
   with its button on the side the scan did not see; one with no signal or ramp near is left a post unless its button shows. */
function pedButtons(F){const sig=F.filter(f=>f.kind==='point'&&/^(UTS|UTSL)$/.test(f.code)),ramp=F.filter(f=>f.kind==='line'&&f.code==='RAMP');
  const dR=(x,y)=>{let d=1e9;for(const f of ramp)for(const v of f.v)d=Math.min(d,Math.hypot(v.x-x,v.y-y));return d;},dS=(x,y)=>{let d=1e9;for(const f of sig)d=Math.min(d,Math.hypot(f.x-x,f.y-y));return d;};
  const size=f=>{const h=f.info&&f.info.h,sh=f.shape||[];return h>4.1&&h<6.3&&(sh[5]>0&&sh[5]<.6||sh[1]<.36)&&(sh[2]||0)<1.3;},cand=F.filter(f=>f.kind==='point'&&(f.code==='UPED'||f.code==='TPST')&&size(f));
  for(const f of cand){const s=dS(f.x,f.y),r=dR(f.x,f.y),base=/wide base/.test(f.why||''),mate=cand.find(g=>g!==f&&Math.hypot(g.x-f.x,g.y-f.y)>5.5&&Math.hypot(g.x-f.x,g.y-f.y)<16),near=s<80||r<15||(s<120&&mate),why=[];
    if(s<120&&near)why.push(`a traffic signal stands ${s.toFixed(0)} ft away`);if(r<15)why.push(`a curb ramp is ${r.toFixed(0)} ft away`);if(mate)why.push(`another post like it stands ${Math.hypot(mate.x-f.x,mate.y-f.y).toFixed(0)} ft away, as two buttons on a corner or island do`);if(f.info.refl)why.push('bright bands show where the reflective sheeting goes');
    if(f.code==='TPST'&&(near&&(base||f.info.refl||mate)||f.info.refl&&base)){f.alt=['TPST'].concat((f.alt||[]).filter(c=>c!=='UPED'&&c!=='TPST'));f.code='UPED';f.q=clamp(.38+(base?.1:0)+(mate?.08:0)+(f.info.refl?.15:0)+(s<60||r<15?.05:0),.3,.8);f.why+=`. The button does not show, but ${why.join(', ')}: most likely a push button post, check it`;}
    else if(f.code==='UPED'&&!near&&!f.info.refl&&(f.shape&&f.shape[7]||0)<.25){f.code='TPST';f.alt=['UPED','TSGN'];f.q=Math.min(f.q,.5);f.why+='. No traffic signal or curb ramp is near, and push buttons stand at signalized crossings, so it is most likely a post';}
    else if(f.code==='UPED'&&why.length)f.why+=`; ${why.join(', ')}`;}}
function findTrees(c,b,S,P,W,poles,say,posts=[]){
  say('Looking for trees');const hg=S.hg,wire=new Uint8Array(c.n);for(const p of W.o)wire[p]=1;const ids=[];for(const o of posts.concat(poles.map(p=>p.is).filter(Boolean)))for(const p of o.L)wire[p]=1;     // already part of a sign, signal or pole
  for(const i of S.up)if(hg[i]>P.treeMinH*.35&&hg[i]<130&&!S.roof[i]&&!wire[i]&&!(c.labels&&c.C[i]!==68)&&!(S.bldg&&S.bldg(c.x[i],c.y[i],hg[i]))&&!(S.nb&&S.nb.at(c.x[i],c.y[i])<2&&hg[i]<30&&!(c.NR&&c.NR[i]>2)))ids.push(i);if(!ids.length)return[];
  const dU=density(c,b,ids),cs=clamp(1.1/Math.sqrt(dU),1,2.5),g=new Grid(b,cs,0),cnt=new Uint16Array(g.v.length);
  for(const i of ids){const k=g.k(c.x[i],c.y[i]);if(hg[i]>g.v[k])g.v[k]=hg[i];cnt[k]++;}
  for(const p of poles)for(let a=-2;a<=2;a+=cs)for(let d=-2;d<=2;d+=cs)g.v[g.k(p.x+a,p.y+d)]=0;
  const s=gauss(g,Math.max(2.2,1.3*cs)),nx=g.nx,ny=g.ny,pk=[];
  for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){const k=j*nx+i,h=s.v[k];if(g.v[k]<P.treeMinH*.8||h<P.treeMinH*.45)continue;const r=clamp(.2*h+3.5,5,16),rc=Math.ceil(r/cs);let ok=true;
    for(let q=-rc;q<=rc&&ok;q++)for(let p=-rc;p<=rc;p++){if(!(p||q)||p*p+q*q>rc*rc)continue;const a=i+p,d=j+q;if(a<0||d<0||a>=nx||d>=ny)continue;const v=s.v[d*nx+a];if(v>h||(v===h&&(d*nx+a)<k)){ok=false;break;}}
    if(ok)pk.push({k,i,j,h});}
  pk.sort((a,d)=>d.h-a.h);const own=new Int32Array(nx*ny).fill(-1),Q=pk.map(()=>[]);
  // grow each crown downhill from its top
  pk.forEach((p,t)=>{own[p.k]=t;Q[t].push(p.k);});let act=true;while(act){act=false;for(let t=0;t<pk.length;t++){const nq=[],p=pk[t],R=(.38*p.h+5)/cs;for(const k of Q[t]){const i=k%nx,j=(k/nx)|0;for(const[a,d]of[[1,0],[-1,0],[0,1],[0,-1]]){const I=i+a,J=j+d;if(I<0||J<0||I>=nx||J>=ny)continue;const m=J*nx+I;
      if(own[m]>=0||s.v[m]>s.v[k]+.4||s.v[m]<.3*p.h||(I-p.i)**2+(J-p.j)**2>R*R)continue;own[m]=t;nq.push(m);act=true;}}Q[t]=nq;}}
  const pts=pk.map(()=>[]);for(const i of ids){const t=own[g.k(c.x[i],c.y[i])];if(t>=0)pts[t].push(i);}
  const cells=new Int32Array(pk.length);for(const t of own)if(t>=0)cells[t]++;
  const trunks=S.dens*0+density(c,b,ids)>6?findTrunks(c,b,S,poles.concat(posts)):[],out=[],usedT=new Set();
  pk.forEach((p,t)=>{const L=pts[t];if(L.length<Math.max(6,.25*dU*cells[t]*cs*cs*.3))return;const H=quant(L.map(i=>hg[i]),.995),dia=2*Math.sqrt(cells[t]*cs*cs/Math.PI);if(H<P.treeMinH||dia<7)return;
    const zz=L.map(i=>hg[i]),sp=quant(zz,.9)-quant(zz,.1);let mr=0;for(const i of L)if(c.NR&&c.NR[i]>1)mr++;mr/=L.length;if(sp<.1*H&&mr<.15||narrow(c,L)<.7)return;          // flat and hard: a roof scrap or a vehicle
    // crown centre: the top for a cone, the middle of the canopy otherwise
    const hiP=L.filter(i=>hg[i]>.5*H),x0=med(hiP.map(i=>c.x[i])),y0=med(hiP.map(i=>c.y[i]));
    const rad=(a,d)=>{const r=[];for(const i of L)if(hg[i]>=a*H&&hg[i]<d*H)r.push(hyp(c.x[i]-x0,c.y[i]-y0));return r.length>4?quant(r,.85):NaN;};
    const lo=rad(.15,.4),mi=rad(.4,.65),hi=rad(.8,1.01),con=lo>0&&hi>0&&hi/lo<.45&&(!(mi>0)||mi<.95*lo)&&H/dia>1.3;
    const f={kind:'point',code:con?'TCTR':'TDTR',x:x0,y:y0,grp:'tree',q:clamp(.35+.25*mr+.15*Math.min(1,L.length/80)+.1*(sp>.3*H),.1,.75),info:{h:H,crown:dia}};
    const mine=trunks.filter((u,i)=>!usedT.has(i)&&hyp(u.x-x0,u.y-y0)<dia*.5);
    if(mine.length)for(const u of mine){usedT.add(trunks.indexOf(u));out.push({...f,x:u.x,y:u.y,q:.92,info:{h:H,crown:dia,dbh:u.d}});}else out.push(f);});
  trunks.forEach((u,i)=>{if(!usedT.has(i)&&u.top>P.treeMinH)out.push({kind:'point',code:'TDTR',x:u.x,y:u.y,grp:'tree',q:.7,info:{h:u.top,dbh:u.d}});});
  return dU>4?allTrunks(c,b,S,out):out;}
/* every trunk of each tree at breast height, added up. Trunks that stand together are one tree, so what was found twice becomes one */
function allTrunks(c,b,S,out){const hg=S.hg,Tk=(typeof CSTPTrunk!=='undefined'?CSTPTrunk:require('./trunk.js'))(),ids=[];for(const i of S.up)if(hg[i]>3&&hg[i]<6.2&&!S.roof[i])ids.push(i);if(!ids.length)return out;const I=new Index(c,b,2,ids),R=[];
  out.sort((p,q)=>(q.info.dbh?1:0)-(p.info.dbh?1:0));for(const f of out){const P=[];I.each(f.x,f.y,7,p=>P.push([c.x[p],c.y[p],hg[p]]));
    // where the crown alone was seen, the trunk can stand well off its middle
    const m=P.length>=20?Tk.measure(P,f.x,f.y,f.info.dbh?1:Math.min(5,(f.info.crown||10)*.3)):null;if(!m){R.push(f);continue;}const same=R.find(g=>g.tk&&g.tk.trunks.some(a=>m.trunks.some(u=>hyp(a.x-u.x,a.y-u.y)<.4)));if(same){if((f.info.crown||0)>(same.info.crown||0)){same.info.crown=f.info.crown;same.info.h=Math.max(same.info.h,f.info.h);}continue;}
    f.tk=m;f.info.dbh=m.d;if(m.trunks.length>1)f.info.trunks=m.trunks.map(t=>t.d);[f.x,f.y]=[m.x,m.y];R.push(f);}
  for(const f of R)delete f.tk;return R;}
// trunks in a dense scan: a round ring of returns at chest height that carries on up and down
function findTrunks(c,b,S,poles){const hg=S.hg,ids=[];for(const i of S.up)if(hg[i]>1.5&&hg[i]<8.5&&!S.roof[i]&&!(c.labels&&c.C[i]!==68)&&!(S.bldg&&S.bldg(c.x[i],c.y[i],hg[i])===1))ids.push(i);const I=new Index(c,b,1,ids),I2=new Index(c,b,4,S.up),part=S.bldg?joins(c,b,S,I2):()=>false,g=new Grid(b,.5),bin=new Uint8Array(g.v.length);
  for(const i of ids)bin[g.k(c.x[i],c.y[i])]|=1<<Math.min(6,Math.floor(hg[i]-1.5));
  const m=new Uint8Array(bin.length);for(let k=0;k<bin.length;k++){let n=0,v=bin[k];while(v){v&=v-1;n++;}m[k]=n>=5?1:0;}
  const mm=morph(m,g.nx,g.ny,1,false),out=[];
  for(const comp of components(mm,g.nx,g.ny).out){if(comp.length*g.cs*g.cs>30)continue;let x=0,y=0;for(const k of comp){x+=g.cx(k%g.nx);y+=g.cy((k/g.nx)|0);}x/=comp.length;y/=comp.length;
    if(poles.some(p=>hyp(p.x-x,p.y-y)<2.5))continue;let sl=[];I.each(x,y,3,p=>{if(hg[p]>3.5&&hg[p]<5.5)sl.push([c.x[p],c.y[p]]);});if(sl.length<8)continue;
    let f=null;for(let it=0;it<4&&sl.length>=8;it++){f=circleLS(sl,0,sl.length-1);if(!f)break;const e=sl.map(p=>Math.abs(hyp(p[0]-f.x,p[1]-f.y)-f.r)),t=Math.max(.06,2*med(e));sl=sl.filter((_,i)=>e[i]<=t);}
    if(!f||f.r<.12||f.r>2.5||hyp(f.x-x,f.y-y)>2)continue;const e=med(sl.map(p=>Math.abs(hyp(p[0]-f.x,p[1]-f.y)-f.r)));if(e>.12*f.r+.04)continue;
    const an=new Set(sl.map(p=>Math.floor((Math.atan2(p[1]-f.y,p[0]-f.x)+Math.PI)/(Math.PI/6))));if(an.size<4)continue;
    let wide=0,at=0,top=0;I.each(f.x,f.y,f.r+2.2,(p,d)=>{if(hg[p]<3||hg[p]>6)return;if(Math.sqrt(d)>f.r+.5)wide++;else at++;});if(wide>.5*at)continue;
    // a trunk has branches or a crown above it, on several sides; its height is measured, not assumed
    const sec=new Set();I2.each(f.x,f.y,12,(p,d)=>{if(hg[p]>6.5&&d>2.2){sec.add(Math.floor((Math.atan2(c.y[p]-f.y,c.x[p]-f.x)+Math.PI)/(Math.PI/4))%8);if(d<36&&hg[p]>top)top=hg[p];}});if(sec.size<4||part(f.x,f.y))continue;
    out.push({x:f.x,y:f.y,d:f.r*24,top});}
  return out;}

/* ---------- 5. ground shots and contours ---------- */
function groundShots(c,b,S,P,feats){const st=P.shotGrid,out=[];if(!(st>0))return out;const near=new Grid(b,1);
  for(const f of feats){if(f.kind!=='line'||f.grp==='wire'||f.code==='TRL')continue;const V=f.closed?f.v.concat([f.v[0]]):f.v;for(let i=1;i<V.length;i++){const a=V[i-1],q=V[i],m=Math.ceil(hyp(q.x-a.x,q.y-a.y))+1;for(let t=0;t<=m;t++)near.v[near.k(a.x+(q.x-a.x)*t/m,a.y+(q.y-a.y)*t/m)]=1;}}
  const d=distTo(near,i=>near.v[i]>0),keep=Math.min(4,st*.2);
  // lined up on even coordinates, like a staked grid
  const X0=Math.ceil((b.x0+c.ox)/st)*st-c.ox,Y0=Math.ceil((b.y0+c.oy)/st)*st-c.oy;
  for(let y=Y0;y<=b.y1;y+=st)for(let x=X0;x<=b.x1;x+=st){if(S.away.at(x,y)>Math.max(1,1.6*S.gs)||d.at(x,y)<keep||(S.bmask&&S.bmask.at(x,y)))continue;const z=[];S.idx.each(x,y,Math.max(1,1.8*S.gs),p=>z.push(c.z[p]));if(z.length<2)continue;out.push({kind:'point',code:'TGS',x,y,z:med(z),grp:'ground',q:.9,info:{}});}
  return out;}
function contours(b,S,P){const iv=P.contour;if(!(iv>0))return[];const cs=clamp(S.gs*1.3,1,4);let g=new Grid(b,cs);for(let j=0;j<g.ny;j++)for(let i=0;i<g.nx;i++)g.v[j*g.nx+i]=S.dem.bil(g.cx(i),g.cy(j));g=gauss(g,Math.max(2,1.5*S.gs));
  const nx=g.nx,ny=g.ny,ok=new Uint8Array(nx*ny);for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const x=g.cx(i),y=g.cy(j);ok[j*nx+i]=S.away.at(x,y)<Math.max(4,3*S.gs)&&!(S.bmask&&S.bmask.at(x,y))?1:0;}
  const by=new Map();
  for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){const k=j*nx+i;if(!(ok[k]&&ok[k+1]&&ok[k+nx]&&ok[k+nx+1]))continue;const z=[g.v[k],g.v[k+1],g.v[k+nx+1],g.v[k+nx]],lo=Math.min(...z),hi=Math.max(...z);
    for(let q=Math.ceil(lo/iv);q*iv<=hi;q++){const L=q*iv+1e-5,e=[];const ed=(a,d,id,x0,y0,x1,y1)=>{if((a<L)!==(d<L)){const t=(L-a)/(d-a);e.push([id,x0+(x1-x0)*t,y0+(y1-y0)*t]);}};
      ed(z[0],z[1],2*k,i,j,i+1,j);ed(z[1],z[2],2*(k+1)+1,i+1,j,i+1,j+1);ed(z[3],z[2],2*(k+nx),i,j+1,i+1,j+1);ed(z[0],z[3],2*k+1,i,j,i,j+1);
      if(!by.has(q))by.set(q,[]);const s=by.get(q);if(e.length===2)s.push([e[0],e[1]]);else if(e.length===4){const m=(z[0]+z[1]+z[2]+z[3])/4<L;const pr=(z[0]<L)===m?[[0,1],[2,3]]:[[0,3],[1,2]];for(const[a,d]of pr)s.push([e[a],e[d]]);}}}
  const out=[];for(const[q,segs]of by){const at=new Map();segs.forEach((s,i)=>{for(const e of s){if(!at.has(e[0]))at.set(e[0],[]);at.get(e[0]).push(i);}});const used=new Uint8Array(segs.length);
    const grow=(i,end)=>{const P=[];let cur=segs[i][end];for(;;){const n=at.get(cur[0]).find(t=>!used[t]);if(n===undefined)return P;used[n]=1;const s=segs[n];cur=s[0][0]===cur[0]?s[1]:s[0];P.push(cur);}};
    segs.forEach((s,i)=>{if(used[i])return;used[i]=1;const F=grow(i,1),B=grow(i,0).reverse();let L=B.concat([s[0],s[1]],F).map(p=>[g.cx(0)+p[1]*cs,g.cy(0)+p[2]*cs]);let len=0;for(let t=1;t<L.length;t++)len+=hyp(L[t][0]-L[t-1][0],L[t][1]-L[t-1][1]);if(len<P.minContour)return;
      const cl=hyp(L[0][0]-L[L.length-1][0],L[0][1]-L[L.length-1][1])<.01;L=thin(L,.12);out.push({z:+(q*iv).toFixed(3),major:Math.abs(q%5)===0,p:L,closed:cl,len});});}
  return out;}
function thin(Q,tol){const keep=new Uint8Array(Q.length);keep[0]=keep[Q.length-1]=1;const st=[[0,Q.length-1]];while(st.length){const[i,j]=st.pop(),p=Q[i],q=Q[j],h=hyp(q[0]-p[0],q[1]-p[1]);let w=tol,k=-1;for(let t=i+1;t<j;t++){const e=h<1e-6?hyp(Q[t][0]-p[0],Q[t][1]-p[1]):Math.abs((Q[t][0]-p[0])*(q[1]-p[1])-(Q[t][1]-p[1])*(q[0]-p[0]))/h;if(e>w){w=e;k=t;}}if(k>0){keep[k]=1;st.push([i,k],[k,j]);}}return Q.filter((_,i)=>keep[i]);}

/* ---------- run everything ---------- */
const DEFAULTS={ground:'auto',maxBldg:120,slope:.15,curbs:true,curbMin:.22,wallMin:1.1,edgeH:.45,curbTop:.5,minCurb:15,minWall:8,bridge:30,tol:.12,ztol:.08,maxShot:50,
  breaks:true,breakSlope:.22,minBreak:25,buildings:true,bldgMinH:7,bldgMinA:120,bldgJog:3,roofRough:.27,minQ:.3,minFacade:8,poles:true,posts:true,guys:true,poleMinH:14,wires:true,surface:true,marks:true,fences:true,structures:true,trees:true,treeMinH:10,shotGrid:25,contour:1,minContour:20};
// Ultra fine: smaller things count, and lines follow the points more closely. A smaller number set by hand stays
const FINE={minCurb:8,minWall:5,minFacade:6,bldgMinA:60,treeMinH:7,minBreak:15,tol:.07,ztol:.05,maxShot:25,shotGrid:10,minContour:10};
/* ---------- Best quality: going back over the first result ---------- */
// share of line f that runs within d ft of any line in L
function cover(f,L,d){const seg=[];let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const v of f.v){x0=Math.min(x0,v.x);x1=Math.max(x1,v.x);y0=Math.min(y0,v.y);y1=Math.max(y1,v.y);}
  for(const o of L)for(let i=1;i<o.v.length;i++){const p=o.v[i-1],q=o.v[i];if(Math.max(p.x,q.x)<x0-d||Math.min(p.x,q.x)>x1+d||Math.max(p.y,q.y)<y0-d||Math.min(p.y,q.y)>y1+d)continue;seg.push([p.x,p.y,q.x-p.x,q.y-p.y]);}if(!seg.length)return 0;
  let n=0,m=0;for(let i=1;i<f.v.length;i++){const p=f.v[i-1],q=f.v[i],h=hyp(q.x-p.x,q.y-p.y),k=Math.max(1,Math.round(h/2));for(let j=0;j<k;j++){const x=p.x+(q.x-p.x)*(j+.5)/k,y=p.y+(q.y-p.y)*(j+.5)/k;m+=h/k;if(seg.some(s=>{const t=clamp(((x-s[0])*s[2]+(y-s[1])*s[3])/(s[2]*s[2]+s[3]*s[3]||1),0,1);return hyp(x-s[0]-t*s[2],y-s[1]-t*s[3])<d;}))n+=h/k;}}return m?n/m:0;}
const LOW=f=>f.code==='RCFL'||f.code==='TBW';
/* Follows each good curb on from its ends, then looks for fainter curbs of the kinds this scan has shown. */
function secondLook(c,S,P,F,say){const tops=S.tops;S.P=P;S.tops=null;S.win=null;const by=new Map(),put=(k,f)=>by.has(k)?by.get(k).push(f):by.set(k,[f]);for(const f of F)put(f.pair,f);const low=g=>g.find(LOW);
  const good=[...by.keys()].filter(k=>low(by.get(k))&&low(by.get(k)).q>=.45).sort((a,b)=>low(by.get(b)).info.len-low(by.get(a)).info.len);let i=0,id=1e6;
  const nb=S.nb,inB=f=>nb&&f.v.filter(v=>nb.at(v.x,v.y)<4).length>.5*f.v.length;
  for(const k of good){say('Second look: following curbs past their ends',i++/good.length);const g=by.get(k);if(!g||g[0].grp!=='curb')continue;const f=low(g);if(inB(f))continue;let l=null;const pts=[];f.v.forEach((v,j)=>{if(!l||j===f.v.length-1||hyp(v.x-l.x,v.y-l.y)>15){l=v;pts.push([v.x,v.y]);}});
    let r;try{r=trace(c,S,{pts,r:1.2,past:true});}catch(_){continue;}if(r.error||r.wall||r.h<.6*f.info.h||r.h>1.6*f.info.h||r.gap>P.bridge)continue;const n=low(r.feats);if(!n||n.info.len<f.info.len+6||cover(f,[n],.8)<.9)continue;
    // the added part must rest on the scan as well as the first part did, and must not run into another line's place sideways
    if(r.seen<.6||inB(n))continue;for(const q of r.feats){q.pair=k;q.q=Math.max(q.q-.05,f.q-.05);q.info.more=n.info.len-f.info.len;}by.set(k,r.feats);
    // pieces it has now joined
    for(const[o,h]of by){if(o===k)continue;const e=low(h);if(e&&h[0].grp==='curb'&&cover(e,[n],1.3)>.7)by.delete(o);}}
  // fainter ones: only where the low side is a smooth street, and only as faint as the scan can really show
  const hs=good.map(k=>low(by.get(k)||[])||0).filter(Boolean).filter(f=>f.grp==='curb').map(f=>f.info.h),floor=S.dens<1.5?.2:S.dens<4?.14:.09;
  if(hs.length){say('Second look: fainter curbs');const h=Math.max(floor/.65,Math.min(med(hs),.45)*.6),Q={...P,edgeH:Math.min(P.edgeH,h),curbMin:Math.max(floor,Math.min(P.curbMin,.65*h)),minCurb:Math.max(25,P.minCurb)};
    if(Q.curbMin<P.curbMin||Q.edgeH<P.edgeH){const have=[...by.values()].flat().filter(f=>LOW(f)||f.code==='RBCB'),N=new Map();for(const f of findEdges(c,S,Q,()=>{}))N.has(f.pair)?N.get(f.pair).push(f):N.set(f.pair,[f]);
      for(const g of N.values()){const f=low(g);if(!f||g[0].grp!=='curb'||inB(f)||f.info.road<.7||f.info.len<25||f.info.rms>.6*f.info.h||cover(f,have,2.5)>.25)continue;const k=id++;for(const q of g){q.pair=k;q.q=clamp(q.q-.12,.05,.8);q.info.faint=true;}by.set(k,g);}}}
  S.tops=tops;return[...by.values()].flat();}
/* The scan was thinned to load it. near holds every point of the file along the curbs found so far: measure their faces again on those. */
function closeUp(near,S,P,F,say){say('Measuring the curbs on every point in the file');const ids=[],up=[];for(let i=0;i<near.n;i++){const d=near.z[i]-S.dem.bil(near.x[i],near.y[i]);if(Math.abs(d)<.7)ids.push(i);else if(d>0)up.push(i);}if(ids.length<200)return F;
  const dens=density(near,S.b,ids);if(dens<1.5*S.dens)return F;const Z={...S,dens,gs:1/Math.sqrt(dens),idx:new Index(near,S.b,2,ids),up:Uint32Array.from(up),upI:null},by=new Map(),far=Math.max(1,2.5*S.gs);for(const f of F)by.has(f.pair)?by.get(f.pair).push(f):by.set(f.pair,[f]);const out=[];
  for(const[k,g]of by){const f=g.find(LOW),keep=()=>out.push(...g);if(!f||g[0].grp!=='curb'){keep();continue;}
    const t=smoothPath(resample(pathOf(f),1),2,1,[0,1]),st=stations(near,Z,P,t,1).map(s=>s&&s.h>.5*f.info.h&&s.h<1.8*f.info.h&&Math.abs(s.d)<1.4?s:null),ok=[];st.forEach((s,i)=>{if(s)ok.push(i);});if(ok.length<8||ok.length<.35*t.length){keep();continue;}
    const key=['d','zl','zh','h'],md=ok.map((q,i)=>key.map(z=>med(ok.slice(Math.max(0,i-3),i+4).filter(j=>Math.abs(j-q)<5).map(j=>st[j][z])))),N=normals(t),R=[];let q=0,gap=0;for(let i=1;i<ok.length;i++)gap=Math.max(gap,ok[i]-ok[i-1]);
    for(let i=0;i<t.length;i++){while(q<ok.length-1&&ok[q+1]<=i)q++;const u=ok[q],v=ok[Math.min(q+1,ok.length-1)],w=v>u?clamp((i-u)/(v-u),0,1):0,m=md[q].map((z,j)=>z+(md[Math.min(q+1,md.length-1)][j]-z)*w),out=i<ok[0]||i>ok[ok.length-1],h=S.dem.bil(t[i][0],t[i][1]);R.push([t[i][0]+N[i][0]*m[0],t[i][1]+N[i][1]*m[0],out?h-m[3]/2:m[1],out?h+m[3]/2:m[2],m[3]]);}
    const e=edgeLines(Z,{...P,minCurb:3},{k:1,F:R,rms:med(ok.map(i=>st[i].rms)),h:med(ok.map(i=>st[i].h)),ls:med(ok.map(i=>Math.abs(st[i].ls))),gap:gap>5?Math.max(gap,f.info.gap||0):0,whole:true},k,far);if(!e.length){keep();continue;}for(const x of e){x.info={...f.info,...x.info,close:true};x.q=Math.max(x.q,Math.min(f.q,.9)*.95);}out.push(...e);}
  return out;}
// a coded line as a dense path, with curve shots on their arcs left as drawn
function pathOf(f){return f.v.map(v=>[v.x,v.y]);}
/* Items that disagree with each other get a reason to be looked at, and less confidence. */
function crossCheck(c,S,P,F,say){say('Checking the items against each other');const flag=(f,t,w)=>{if(f.check||f.q<P.minQ)return;f.check=t;f.q=clamp(f.q*w,.05,.98);},lines=F.filter(f=>f.kind==='line'),G=S.bmask,ge=new Map();
  for(const f of lines)if(f.pair&&['curb','wall'].includes(f.grp))ge.has(f.pair)?ge.get(f.pair).push(f):ge.set(f.pair,[f]);
  const all=(f,t,w)=>{for(const o of f.pair&&ge.get(f.pair)||[f])flag(o,t,w);};
  for(const f of lines){if(f.grp==='building'||f.grp==='wire'||f.grp==='bridge')continue;
    if(G&&['curb','surface','slope'].includes(f.grp)){let n=0;for(let i=1;i<f.v.length;i++){const p=f.v[i-1],q=f.v[i],h=hyp(q.x-p.x,q.y-p.y);for(let s=0;s<h;s++)if(G.at(p.x+(q.x-p.x)*s/h,p.y+(q.y-p.y)*s/h))n++;}if(n>4)all(f,'Runs '+n+' ft through a building',n>.2*f.info.len?.6:.92);}
    if(f.code==='RCFL')for(let i=1;i<f.v.length;i++){const p=f.v[i-1],q=f.v[i],h=hyp(q.x-p.x,q.y-p.y),d=Math.abs(q.z-p.z);if(h>.5&&d>.35&&d/h>.16&&Math.abs(d-Math.abs(S.dem.bil(q.x,q.y)-S.dem.bil(p.x,p.y)))>.25){all(f,'The flow line jumps '+d.toFixed(2)+' ft between two shots',.75);break;}}}
  const cross=(a,b,p,q)=>{const d=(b.x-a.x)*(q.y-p.y)-(b.y-a.y)*(q.x-p.x);if(Math.abs(d)<1e-9)return false;const t=((p.x-a.x)*(q.y-p.y)-(p.y-a.y)*(q.x-p.x))/d,u=((p.x-a.x)*(b.y-a.y)-(p.y-a.y)*(b.x-a.x))/d;return t>.02&&t<.98&&u>.02&&u<.98;};
  const C=lines.filter(f=>['RCFL','TBW'].includes(f.code)),box=C.map(f=>[Math.min(...f.v.map(v=>v.x)),Math.min(...f.v.map(v=>v.y)),Math.max(...f.v.map(v=>v.x)),Math.max(...f.v.map(v=>v.y))]);
  for(let i=0;i<C.length;i++)for(let j=i+1;j<C.length;j++){const a=box[i],b=box[j];if(a[2]<b[0]||b[2]<a[0]||a[3]<b[1]||b[3]<a[1])continue;let hit=false;for(let p=1;p<C[i].v.length&&!hit;p++)for(let q=1;q<C[j].v.length;q++)if(cross(C[i].v[p-1],C[i].v[p],C[j].v[q-1],C[j].v[q])){hit=true;break;}if(hit)all(C[i].q<C[j].q?C[i]:C[j],'Crosses another curb or wall',.7);}
  for(const f of F)if(f.kind==='point'&&(f.grp==='pole'||f.grp==='tree')&&G&&G.at(f.x,f.y))flag(f,'Stands inside a building outline',.7);}

/* where every point of the file is worth reading again: round the foot of each small thing standing on the ground, and out along whatever a pole carries.
   Stops adding places once about max points would come back; by is how many file points each loaded one stands for. */
function uprights(ses,by,max){const{c,b,S}=ses,hg=S.hg,free=i=>!S.roof[i]&&!(S.bldg&&S.bldg(c.x[i],c.y[i],hg[i])===1)&&!(S.nb&&S.nb.at(c.x[i],c.y[i])<1.2),low=[],high=[];for(const i of S.up){if(hg[i]>.5&&hg[i]<3.5){if(free(i))low.push(i);}else if(hg[i]>9&&hg[i]<110&&free(i))high.push(i);}
  const g=new Grid(b,1),m=new Uint8Array(g.v.length),all=new Uint16Array(m.length),foot=new Uint8Array(m.length);for(let i=0;i<c.n;i++){const k=g.k(c.x[i],c.y[i]);if(all[k]<65535)all[k]++;}for(const i of low)foot[g.k(c.x[i],c.y[i])]=1;let est=0,cut=0;
  const put=(cells)=>{let n=0;for(const k of cells)if(!m[k])n+=all[k];if(est+n*by>max){cut++;return;}est+=n*by;for(const k of cells)m[k]=1;},disc=(x,y,r)=>{const o=[];for(let j=g.iy(y-r);j<=g.iy(y+r);j++)for(let i=g.ix(x-r);i<=g.ix(x+r);i++)if(hyp(g.cx(i)-x,g.cy(j)-y)<=r)o.push(j*g.nx+i);return o;};
  const I=new Index(c,b,4,high),P=(ses.memo.poles&&ses.memo.poles.v.poles)||[];for(const p of P){const s=new Set(disc(p.x,p.y,4.5));I.each(p.x,p.y,44,q=>{for(const k of disc(c.x[q],c.y[q],1.5))s.add(k);});put(s);}
  for(const comp of components(foot,g.nx,g.ny).out){if(comp.length>20)continue;let x=0,y=0;for(const k of comp){x+=g.cx(k%g.nx)/comp.length;y+=g.cy((k/g.nx)|0)/comp.length;}if(comp.some(k=>hyp(g.cx(k%g.nx)-x,g.cy((k/g.nx)|0)-y)>4))continue;put(disc(x,y,4.5));}
  return{at:(x,y)=>x>=b.x0&&y>=b.y0&&x<=b.x1&&y<=b.y1&&m[g.k(x,y)]===1,est,cut};}
// what stands on the ground, on the loaded points or, where the file was read again, on all of them
let GUY=null;const GUYS=()=>GUY||(GUY=(typeof CSTPGuys!=='undefined'?CSTPGuys:require('./guys.js'))({Index,med,clamp,circleLS}));
function standing(c,b,S,W,near,by,say){const St=(typeof CSTPStand!=='undefined'?CSTPStand:require('./stand.js'))({Index,Grid,components,morph,med,quant,density});const part=S.bldg?joins(c,b,S,new Index(c,b,4,S.up)):null;if(!near)return St.find(c,b,{...S,part,lab:LAB(c)},W,say);
  const a=[];for(const i of S.up)if(!near.at(c.x[i],c.y[i]))a.push(i);const n=a.length+near.n,m={n,labels:c.labels,x:new Float32Array(n),y:new Float32Array(n),z:new Float32Array(n),C:new Uint8Array(n)},hg=new Float32Array(n),roof=new Uint8Array(n),up=[];
  a.forEach((p,i)=>{m.x[i]=c.x[p];m.y[i]=c.y[p];m.z[i]=c.z[p];m.C[i]=c.C[p];hg[i]=S.hg[p];roof[i]=S.roof[p];up.push(i);});for(let i=0,k=a.length;i<near.n;i++,k++){m.x[k]=near.x[i];m.y[k]=near.y[i];m.z[k]=near.z[i];m.C[k]=near.C[i];hg[k]=near.z[i]-S.dem.bil(near.x[i],near.y[i]);if(hg[k]>.3&&m.C[k]!==7&&m.C[k]!==18)up.push(k);}
  const M={...S,part,lab:LAB(m),hg,roof,up,dens:S.dens*by},out=St.find(m,b,M,findWires(m,b,M,say),say);
  // back to the loaded points that belong to each one
  const I=new Index(c,b,4,S.up),key=(x,y,z)=>Math.floor(x)+','+Math.floor(y)+','+Math.floor(z);for(const o of out){const v=new Set();for(const p of o.L)v.add(key(m.x[p],m.y[p],m.z[p]));const L=[];I.each(o.x,o.y,48,p=>{if(v.has(key(c.x[p],c.y[p],c.z[p])))L.push(p);});o.L=L;}return out;}
/* ---------- iron in the street ---------- */
// how sure the network must be. On marked road it had not seen this found 7 in 10 covers with 1 in 4 wrong, and 4 in 10 drains with half wrong
const LID={cover:.7,grate:.7};
function castings(c,b,S,ses,kb,F,by,say,note){const Ca=(typeof CSTPCastings!=='undefined'?CSTPCastings:require('./castings.js'))({},typeof CAST_NET!=='undefined'?CAST_NET:require('../data/castings.json')),C=Ca.channel(c);if(!C)return[];
  if(S.dens<Ca.MIN){note.push(`Manhole covers and drains were not looked for. That needs about ${Ca.MIN} ground points per sq ft or more, and this ${by>1.5?'pass':'scan'} has ${S.dens.toFixed(1)}.${S.dens*by>=Ca.MIN?' Ultra fine uses every point in the file.':''}`);return[];}
  say('Looking for manhole covers and drains');const L=once(ses,'cast',kb,()=>Ca.spots(Ca.flat(c,b,S,C),b,.2,say)),P=F.filter(f=>f.kind==='point'&&(f.grp==='pole'||f.grp==='tree')),out=[],col=C.name==='colour',
    // on paving only, where the scan tells paving from grass
    paved=(x,y)=>{if(!S.X)return true;let a=0,g=0;for(let k=0;k<8;k++){const m=S.X.at(x+2.2*Math.cos(k*.785),y+2.2*Math.sin(k*.785));if(m>4)g++;else if(m>0)a++;}return a>=g;};
  for(const o of L){const g=o.t===1;if(o.p<(g?LID.grate:LID.cover)*.6||P.some(p=>hyp(p.x-o.x,p.y-o.y)<1.5)||S.bmask&&S.bmask.at(o.x,o.y)||!paved(o.x,o.y)||out.some(f=>hyp(f.x-o.x,f.y-o.y)<1.5))continue;
    // weak ones stay in the list for Review, left out of the drawing
    const e=g?LID.grate:LID.cover,q=o.p<e?.29*o.p/e:clamp(.4+.5*(o.p-e)/(1-e),.4,.9);out.push({kind:'point',code:g?'STCB':'UMH',x:o.x,y:o.y,z:S.dem.bil(o.x,o.y),grp:'casting',q:col?Math.min(q,.28):q,info:{},why:(g?'Looks like a drain grate set in the pavement':'Looks like a manhole cover, flush with the ground. The lid does not show which utility')+(col?'. Judged by colour only, which is often wrong':''),alt:g?['SGRT','SI','SCBMH','UMH']:['STMH','SNMH','UEMH','UTMH','WMH','WGV','SCBMH']});}
  return out;}
/* ---------- steps ----------
   Each step can run alone. It uses what the other steps found, with the settings they last ran with, and returns only its own items.
   PARTS: the settings each step owns. CODES: the items each step answers for. NEEDS: steps it cannot do without. FEEDS: steps to look at again after it. */
const STEPS=['buildings','curbs','trees','surface','fences','slopes'];
const PARTS={ground:['ground','maxBldg','slope'],buildings:['buildings','structures','bldgMinH','bldgMinA','bldgJog','roofRough','minFacade'],curbs:['curbs','curbMin','wallMin','edgeH','curbTop','minCurb','minWall','bridge','best_curbs'],
  trees:['trees','poles','wires','posts','guys','treeMinH','poleMinH','best_trees'],surface:['surface','marks','castings'],fences:['fences'],slopes:['breaks','breakSlope','minBreak','shotGrid','contour','minContour']};
const CODES={buildings:'BLD BGCR BCAN BDEC RSTP OBDK OABT OPRP OPIR OCOL RR TWE TPLTR',curbs:'RBCB RCFL RTOC RBTC RAMP TTW TBW',trees:'TDTR TCTR UPP ULP ULS UGP UGW UOHE UOHT TSGN TPST WHYD UPD MAIL UTS UTSL USLPD TFLG UPED UEBX UBX',
  surface:'RBIT RCED RBRK RGED RDRA RDRC RDRB RDRG RWLK RWBK RMONO TGDN RBCL RCCL RPCL RGCL RWCL RTW UEL UGAS UTEL WML SANL WIRL UMH STCB',fences:'TFNC RGR BHR THDG TBSH TRL',slopes:'TOP TMS TOE TGB TGS'};
const NEEDS={buildings:['curbs'],curbs:['buildings'],trees:['buildings'],surface:['buildings','curbs'],fences:['buildings','curbs','trees','surface'],slopes:['buildings','curbs','trees','surface','fences']};
const FEEDS={buildings:['curbs','trees','surface','fences','slopes'],curbs:['surface','slopes'],trees:['fences'],surface:['fences','slopes'],fences:['slopes'],slopes:[]};
const stepOf=(m=>code=>m[code]||'')(Object.fromEntries(STEPS.flatMap(s=>CODES[s].split(' ').map(k=>[k,s]))));
const copy=F=>F.map(f=>({...f,info:{...f.info},v:f.v&&f.v.map(v=>({...v,t:(v.t||[]).slice()}))}));
/* a session keeps the surface and the slow searches, so running one step again costs only that step */
function session(c,P,say){const t0=Date.now(),b=c.b=bounds(c),G=classifyGround(c,b,P,say);say('Building the surface');const S=surface(c,b,G.cls);S.hg=new Float32Array(c.n);return{c,b,G,S,key:keyOf(P,'ground'),memo:{},opts:{},ms:Date.now()-t0};}
// the ground alone: found from the shape of the scan, or 'auto' to go by the file's own class 2
function groundOf(c,how,say){const{b,S}=session(c,{...DEFAULTS,ground:how||'filter'},say||(()=>{}));return{b,dem:S.dem};}
const keyOf=(P,...s)=>JSON.stringify(s.flatMap(k=>PARTS[k]).concat('tol','ztol','maxShot').map(k=>P[k]));
function once(ses,name,key,fn){const m=ses.memo[name];if(m&&m.key===key)return m.v;ses.memo[name]=null;const v=fn();ses.memo[name]={key,v};return v;}
function extract(c,opt,say,ses){say=say||(()=>{});const t0=Date.now(),want=opt&&STEPS.includes(opt.step)?opt.step:'all',P={...DEFAULTS,...opt};
  for(const s of STEPS)if(want==='all'||want===s)P['best_'+s]=!!P.best;
  if(!ses||ses.c!==c||ses.key!==keyOf(P,'ground')){const old=ses;ses=session(c,P,say);if(old&&want!=='all')ses.opts=old.opts;}
  for(const s of STEPS)if(want!=='all'&&s!==want&&ses.opts[s])Object.assign(P,ses.opts[s]);
  if(P.fine)for(const k in FINE)P[k]=Math.min(P[k],FINE[k]);
  const{b,G,S}=ses,go=s=>want==='all'||s===want||NEEDS[want].includes(s);let F=[],note=[];S.X=null;const kb=keyOf(P,'buildings'),kc=keyOf(P,'curbs'),by=P.thinBy||1,nearP=P.best_trees&&ses.nearP||null,kt=kb+P.poleMinH+(nearP?'n':'');
  const bld=()=>once(ses,'bld',kb,()=>{S.hg=new Float32Array(c.n);S.nb=null;S.bldg=S.wallD=null;const B=findBuildings(c,b,S,P,say);if(S.bmask)S.nb=distTo(S.bmask,i=>S.bmask.v[i]>0);return{B,fac:findFacades(c,b,S,P,B)};});
  // only what the drawing tools need: the surface, and where the buildings are
  if(P.groundOnly){bld();S.P=P;const L=(typeof CSTPLines!=='undefined'?CSTPLines:require('./lines.js'))({Grid,Index});S.tops=f=>L.curbTops(c,S,P,null,f);return{features:[],contours:[],note,stats:{},S,cls:G.cls,ses};}
  if(want==='trees')P.structures=false;if(!go('curbs'))P.curbs=false;if(!go('slopes'))P.breaks=false;if(!go('trees'))P.trees=P.poles=P.wires=false;if(!go('surface'))P.surface=false;if(!go('fences'))P.fences=false;
  if((P.poles||P.posts!==false)&&go('trees')&&S.dens<4&&!(nearP&&S.dens*by>=4))note.push(S.dens*by>=4?'Signs, signals and hydrants were not looked for, because this pass used only 1 of every '+Math.round(by)+' points. Run Trees, poles and wires with Best quality to use all of them.':'This scan is too thin ('+(S.dens*by).toFixed(1)+' ground points per sq ft) to tell signs, signals, light poles and hydrants apart. It needs about 4 or more. Check pole codes with Review codes.');
  if(P.curbs){if(S.dens<.25)note.push('Ground points are too sparse to trace curbs ('+S.dens.toFixed(2)+' per sq ft).');else{F=copy(once(ses,'edges',kc,()=>findEdges(c,S,P,say)));if(P.best_curbs){bld();F=copy(once(ses,'second',kc+kb,()=>secondLook(c,S,P,F,say)));}if(P.best_curbs&&ses.near)F=copy(once(ses,'close',kc+kb,()=>closeUp(ses.near,S,P,F,say)));if(S.dens<4)note.push('Curbs and walls come from a sparse surface ('+S.dens.toFixed(1)+' ground points per sq ft). Treat their position as approximate and check them.');}}
  if(P.breaks)F=F.concat(findBreaks(c,S,P,say,F));
  const raw=bld();let B=copy(raw.B),fac=[];const nearF=(x,y,d)=>fac.some(({v:[p,q]})=>{const dx=q.x-p.x,dy=q.y-p.y,t=clamp(((x-p.x)*dx+(y-p.y)*dy)/(dx*dx+dy*dy||1),0,1);return Math.hypot(x-p.x-t*dx,y-p.y-t*dy)<d;});
  if(P.buildings){fac=copy(raw.fac);B=B.concat(fac);
    // the foot of a wall seen from the street reads as a step in the ground: it is the building, not a curb
    if(fac.length){const w=f=>f.v.filter(v=>nearF(v.x,v.y,1.6)).length>.5*f.v.length,gone=new Set(F.filter(w).map(f=>f.pair).filter(Boolean));F=F.filter(f=>!w(f)&&!(f.pair&&gone.has(f.pair)));}
    if(S.bmask){const inB=S.bmask,nb=S.nb,hit=f=>{let n=0;for(const v of f.v)if(inB.at(v.x,v.y))n++;return n>.5*f.v.length;},nearB=f=>{if(f.grp!=='curb')return false;let n=0;for(const v of f.v)if(nb.at(v.x,v.y)<4)n++;return n>.5*f.v.length;};F=F.filter(f=>!hit(f)&&!nearB(f));const pr={};for(const f of F)if(f.pair)pr[f.pair]=(pr[f.pair]||0)+1;F=F.filter(f=>!f.pair||pr[f.pair]===2);}F=F.concat(B);}
  const gz=(x,y)=>{const z=[];S.idx.each(x,y,Math.max(2.5,2*S.gs),p=>z.push(c.z[p]));return z.length>2?med(z):S.dem.bil(x,y);};
  const{W,poles,chains,posts,GY,LN}=go('trees')?once(ses,'poles',kt,()=>{const W=findWires(c,b,S,say),poles=findPoles(c,b,S,P,W,say),posts=[];
      // what its shape says goes before what its height alone suggested
      for(const o of standing(c,b,S,W,nearP,by,say)){const p=poles.find(p=>hyp(p.x-o.x,p.y-o.y)<2.5);if(p){p.is=o;p.x=o.x;p.y=o.y;}else if(o.H>=P.poleMinH&&/^(ULP|UPP|UTS|UTSL|TFLG)$/.test(o.code))poles.push({x:o.x,y:o.y,H:o.H,cov:.9,wires:0,arm:0,dense:true,is:o});else posts.push(o);}
      const arm=new Uint8Array(c.n);for(const p of poles)if(p.is)for(const i of p.is.L)arm[i]=1;const lk=linkPoles(c,new Index(c,b,4,W.o.filter(i=>!arm[i])),poles,S);for(const e of lk.E){(poles[e.a].linked=poles[e.a].linked||[]).push(e.b);(poles[e.b].linked=poles[e.b].linked||[]).push(e.a);}
      // the overhead lines followed through the trees: a pole the leaves hide stands where their sag says a support is
      const LN=P.poles?GUYS().lines(c,b,S,W,poles,say):{runs:[],at:[],hidden:[]};
      for(const h of LN.hidden){if(!h.n)continue;const q=poles.find(p=>hyp(p.x-h.px,p.y-h.py)<2.5);if(q){q.under=h;continue;}poles.push({x:h.px,y:h.py,H:Math.max(h.seen,h.att+2),cov:.5,n:h.n,wires:0,arm:0,dense:S.dens>4,hidden:h});h.pole=poles.length-1;}
      // guy wires and guy poles, and the lean of every pole
      const GY=P.guys!==false&&S.dens>=1?GUYS().find(c,b,S,P,poles,say):{guys:[],stubs:[],axes:[],upper:[]};let chains=lk.chains;
      // a span guy is not a line: a guy pole at the end of a run of overhead wires is taken off it
      if(GY.stubs.length){const st=new Set(GY.stubs.map(s=>s.pole));chains=chains.map(ch=>{ch=ch.slice();while(ch.length&&st.has(ch[ch.length-1]))ch.pop();while(ch.length&&st.has(ch[0]))ch.shift();return ch;}).filter(ch=>ch.length>1);
        poles.forEach((p,i)=>{p.spans=0;});for(const ch of chains)ch.forEach((i,k)=>{poles[i].spans+=(k>0)+(k<ch.length-1);});}
      return{W,poles,posts,chains,GY,LN};}):{W:{o:[]},poles:[],chains:[],posts:[],GY:{guys:[],stubs:[],axes:[],upper:[]},LN:{runs:[],at:[],hidden:[]}};
  const Gy=GUYS(),role=Gy.lineRole(poles,chains),stubOf=new Map(GY.stubs.map(s=>[s.pole,s])),pf=[];
  if(P.poles)poles.forEach((p,pi)=>{const pw=p.spans>0||p.row,o=p.is,ax=GY.axes[pi],good=ax&&ax.slices>=4&&ax.rms<.12,x=good?ax.x:p.x,y=good?ax.y:p.y,mine=GY.guys.filter(g=>g.pole===pi),st=stubOf.get(pi);
    const f={kind:'point',code:pw?'UPP':'ULP',x,y,z:gz(x,y),grp:'pole',q:clamp((p.dense?.6:p.top?.3:.35)+(p.spans?.25:pw?.12:0)+.2*(p.cov-.5),.1,.97),info:{h:p.H,spans:p.spans}};
    f.why=p.spans?'Overhead wires run to it':p.row?'Stands in a row at power pole spacing':'A pole with no wires found. The scan does not show its shape well enough to say more';f.alt=pw?['UTPP','ULP','UGP']:['UPP','UTS','UTSL','TFLG','TSGN','ULS'];if(!pw&&!o)f.q=Math.min(f.q,.45);
    if(o){f.shape=o.shape;f.info.h=o.H;if(!pw||/^UTS/.test(o.code)&&o.q>.6){f.code=o.code;f.q=clamp(o.q,.1,.95);f.why=o.why;f.alt=o.alt;}
      // a light arm makes it a light pole, also with wires on it; a light with no overhead wires is a light standard
      else if(o.code==='ULP'&&o.lamp!==false&&/arm|lamp|lantern|globe|street light/i.test(o.why||'')){f.code='ULP';f.q=clamp(Math.max(o.q,.5),.1,.95);f.why=o.why+'. Wires run to it as well, and a light arm on a pole that carries wires makes it a light pole';f.alt=['UPP','ULS','UTSL'];}}
    // what the city calls it: a light arm on a pole that carries wires makes a light pole; a light with no wires to it is a
    // light standard; wires and no light, a power pole
    // wires to it: a span found to the next pole, or overhead wire points that come right up to it (a run the scan only partly holds)
    // (past the end of any light arm, which reads as a wire too)
    let wn=0;if(!(p.spans>0)&&W.each)W.each(x,y,20,(i,d)=>{if(d>144&&c.z[i]-gz(x,y)>.45*p.H&&c.z[i]-gz(x,y)<p.H+6)wn++;});
    const hid=p.hidden||p.under,wires=p.spans>0||wn>=12||LN.at[pi]>0||!!hid,la=GY.arms&&GY.arms[pi],armLen=o&&/An arm ([\d.]+) ft/.exec(o.why||''),lamp=o&&o.code==='ULP'&&!(armLen&&wires&&(+armLen[1]>16||+armLen[1]<5.5))&&!(wires&&/^Two arms/.test(o.why||''))&&/arm|lamp|lantern|globe|street light/i.test(o.why||'');
    if(!/^(UTS|UTSL|TFLG|TSGN)$/.test(f.code)||!o){
      if(wires&&(lamp||la)){f.code='ULP';f.why=(la?`A light arm ${la.len.toFixed(0)} ft long, ${la.h.toFixed(0)} ft up`:o.why)+', on a pole that carries wires: a light pole';f.alt=['UPP','ULS','UTSL'];f.q=clamp(Math.max(f.q,o?o.q:.5),.4,.9);}
      else if(!wires&&lamp){f.code='ULS';f.why=o.why+'. No overhead wires run to it, so it is a light standard';f.alt=['ULP','UPP','TFLG'];f.q=clamp(o.q,.1,.95);}
      // no wires found: a pole as tall as a power pole, or one held by guys, is most likely one whose wires the scan missed;
      // the city's light standards on the plates are 32 1/2 ft or less
      // no line, no power pole; guy wires on it say a line pulls on it that the scan does not show
      else if(!wires&&!o&&mine.length&&f.code==='ULP'){f.code='UPP';f.why='No wires were found, but guy wires hold it, as a line would need. Check it';f.alt=['ULS','ULP','UTPP'];f.q=Math.min(f.q,.45);}
      else if(!wires&&!o&&!p.row&&f.code==='ULP'){f.code='ULS';f.why='A pole with no overhead wires to it, so most likely a light standard. The scan does not show its light well enough to be sure';f.alt=['ULP','UPP','TFLG'];}
      else if(wires&&f.code==='ULP'){f.code='UPP';f.why='Overhead wires run to it, and it has no light arm';f.alt=['ULP','UTPP','UGP'];}}
    // a pole has to be round: a piece of wall caught from one side is flat
    if(!wires&&!st&&(((p.n||(o&&o.L&&o.L.length)||0)>=60)||S.dens>=4)&&ax&&ax.flat&&!/^(UTS|UTSL|TFLG)$/.test(f.code)){f.q=Math.min(f.q,.2);f.why+='. Its sides are not round, so it may be a piece of wall';}
    if(st&&!hid){f.code='UGP';f.q=clamp(.45+.03*st.n+(st.pull?.2:0),.3,.9);f.why=`A span guy runs across to its top from the pole ${st.len.toFixed(0)} ft away`+(st.pull?', and its own down guy carries the pull on':'')+'. It carries no wires of its own, so it is a guy pole';f.alt=['UPP','ULP','UTPP'];f.info.to={x:0,y:0,pole:st.to};}
    else if(mine.length&&f.code==='ULP'&&!o&&f.q>.2){f.code='UPP';f.why='Guy wires hold it';f.alt=['ULP','UGP','UTPP'];}
    if(hid&&f.code==='UPP'){f.why=`The overhead wires need a support here: ${hid.why}, and a narrow upright stands under the leaves, seen ${hid.seen.toFixed(0)} ft up`+(mine.length?'. Guy wires hold it':'');f.q=clamp(.3+.1*hid.votes+.004*hid.n,.35,.75);f.info.hidden=true;f.info.h=p.hidden?hid.seen:f.info.h;}
    if(ax)f.info.lean={deg:+ax.lean.toFixed(2),dir:Math.round(ax.dir),off:+ax.off.toFixed(2),se:+ax.se.toFixed(2),slices:ax.slices,cov:+ax.cov.toFixed(2),seen:Math.round(ax.seen),sure:Gy.leanSure(ax)};
    if(role[pi])f.info.line={end:role[pi].end,turn:Math.round(role[pi].turn),pull:role[pi].pull===null?null:Math.round(role[pi].pull)};
    pf[pi]=f;F.push(f);});
  // poles the trees hide: where the sag of the wires on either side says a support stands
  if(P.poles)for(const h of LN.hidden){if(h.n||h.weak)continue;const x=h.px!==undefined?h.px:h.x,y=h.px!==undefined?h.py:h.y;if(F.some(f=>f.grp==='pole'&&Math.hypot(f.x-x,f.y-y)<(/^(UPP|ULP|UGP|UTS|UTSL)$/.test(f.code)?8:2.5)))continue;
    F.push({kind:'point',code:'UPP',x,y,z:gz(x,y),grp:'pole',q:h.n?clamp(.3+.1*h.votes+.004*h.n,.35,.75):.22,info:{h:h.seen||0,spans:0,hidden:true},alt:['ULP','UTPP','TDTR'],
      why:`The overhead wires need a support here: ${h.why}`+(h.n?`, and a narrow upright stands under the leaves, seen ${h.seen.toFixed(0)} ft up`:'. The scan shows no pole: check it')});}
  for(const s of GY.stubs){const f=pf[s.pole],u=pf[s.to];if(f&&u)f.info.to={x:u.x,y:u.y,code:u.code};}
  if(P.poles)for(const g of GY.guys){const p=pf[g.pole];if(!p)continue;const pc=g.boom?`from the end of an arm ${g.boom.s.toFixed(1)} ft out, ${g.boom.h.toFixed(1)} ft up`:`from ${g.att.toFixed(0)} ft up the pole`,seen=Math.round(100*g.cov);
    F.push({kind:'point',code:'UGW',x:g.x,y:g.y,z:gz(g.x,g.y),grp:'pole',q:g.q,info:{to:{x:p.x,y:p.y,code:p.code},lead:+g.lead.toFixed(1),attach:+g.att.toFixed(1),slope:+g.deg.toFixed(1),seen,wires:g.wires,sag:+g.sag.toFixed(2),boom:g.boom?{out:+g.boom.s.toFixed(1),up:+g.boom.h.toFixed(1)}:null,path:g.path?g.path.map(([x,y,h,o])=>[+x.toFixed(2),+y.toFixed(2),+((gz(x,y)||0)+h).toFixed(2),o]):null,wpts:g.n,wlen:g.len?+g.len.toFixed(1):null},
      why:`A guy wire runs down ${pc}, at ${g.deg.toFixed(0)}° to the ground; ${seen}% of it is in the scan, and its line meets the ground ${g.lead.toFixed(1)} ft from the pole`+(g.wires>1?`. ${g.wires} wires come to this anchor`:''),alt:['UGP','TPST','UPP']});}
  // a light on a post with no wires to it is a light standard
  for(const o of posts)if(o.code==='ULP'){o.code='ULS';o.why+=', with no overhead wires to it: a light standard';o.alt=['ULP','TPST','TFLG'];}
  // plate 5301 puts 3 in. reflective bands just under the push button and near the top of its post: they come back bright
  const refl=o=>{if(!c.I||!o.L||o.L.length<20||o.H>6.5)return false;const hg=S.hg,band=[],rest=[];for(const i of o.L){const h=hg[i];if(h<1.2)continue;(Math.abs(h-3.05)<.25||Math.abs(h-(o.H-.3))<.3?band:rest).push(c.I[i]);}return band.length>=3&&rest.length>=6&&quant(band,.75)>1.8*med(rest);};
  if(P.posts!==false)for(const o of posts)F.push({kind:'point',code:o.code,x:o.x,y:o.y,z:gz(o.x,o.y),grp:'pole',q:clamp(o.q,.1,.95),info:{h:o.H,refl:refl(o)},why:o.why,alt:o.alt,shape:o.shape});
  // signals stand at intersections, two to four together: a light with a long arm near a signal is most likely one too
  {const sig=F.filter(f=>f.grp==='pole'&&/^UTSL?$/.test(f.code));if(sig.length)for(const f of F){if(f.grp!=='pole'||!/^(ULP|ULS)$/.test(f.code))continue;const m=/An arm ([\d.]+) ft/.exec(f.why||'');if(!m||+m[1]<12)continue;const o=sig.find(g=>g!==f&&Math.hypot(g.x-f.x,g.y-f.y)<160);
    if(o){f.alt=[f.code].concat((f.alt||[]).filter(c=>c!=='UTS'));f.code='UTS';f.q=clamp(f.q*.85,.3,.8);f.why+=`. A traffic signal stands ${Math.hypot(o.x-f.x,o.y-f.y).toFixed(0)} ft away, so this is most likely a signal too: check it`;}}}
  /* the wires themselves, span by span, for drawing how they were worked out: the wire points along the span, each conductor in
     turn fitted to a sag curve (a parabola, as in the canopy part of guys.js), drawn from pole to pole at its own side offset.
     Where the scan has points on it, it is marked as seen; the rest of the curve was carried on by the sag. A span with no wire
     that fits is drawn from pole top to pole top with a 1.5% sag, all of it worked out. */
  const spanWires=(A,B)=>{const L=Math.hypot(B.x-A.x,B.y-A.y);if(L<5)return[];const ux=(B.x-A.x)/L,uy=(B.y-A.y)/L,pts=[];
    for(const i of W.o||[]){const dx=c.x[i]-A.x,dy=c.y[i]-A.y,sv=dx*ux+dy*uy,e=-dx*uy+dy*ux;if(sv>-1&&sv<L+1&&Math.abs(e)<3)pts.push([sv,c.z[i],e]);}
    pts.sort((p,q)=>p[0]-q[0]);const out=[],N=Math.max(6,Math.min(60,Math.round(L/3)));let left=pts;
    for(let k=0;k<4&&left.length>=15;k++){const f=Gy.fitSag(left.map(p=>[p[0],p[1]]));if(!f||!isFinite(f.sv))break;const z=sv=>f.zv+f.C*(sv-f.sv)**2,inl=left.filter(p=>Math.abs(p[1]-z(p[0]))<.5);if(inl.length<15)break;
      const es=inl.map(p=>p[2]).sort((a,b)=>a-b),e=es[es.length>>1],seen=new Uint8Array(N+1);for(const p of inl){const j=Math.round(p[0]/L*N);for(let d=-1;d<=1;d++)if(j+d>=0&&j+d<=N)seen[j+d]=1;}
      const line=[];for(let j=0;j<=N;j++){const sv=L*j/N;line.push([+(A.x+ux*sv-uy*e).toFixed(2),+(A.y+uy*sv+ux*e).toFixed(2),+z(sv).toFixed(2),seen[j]]);}out.push(line);left=left.filter(p=>!inl.includes(p));}
    if(!out.length&&A.H&&B.H){const za=gz(A.x,A.y)+A.H-.5,zb=gz(B.x,B.y)+B.H-.5,line=[];for(let j=0;j<=N;j++){const t=j/N;line.push([+(A.x+(B.x-A.x)*t).toFixed(2),+(A.y+(B.y-A.y)*t).toFixed(2),+(za+(zb-za)*t-4*.015*L*t*(1-t)).toFixed(2),0]);}out.push(line);}
    return out;};
  if(P.wires)for(const ch of chains){const wires=[];let seenSpans=0;for(let k=0;k+1<ch.length;k++){const w=spanWires(poles[ch[k]],poles[ch[k+1]]);if(w.some(l=>l.some(q=>q[3])))seenSpans++;wires.push(...w);}
    F.push({kind:'line',code:'UOHE',closed:false,grp:'wire',q:.75,info:{spans:ch.length-1,wires,seenSpans,conductors:wires.length},v:ch.map(i=>({x:poles[i].x,y:poles[i].y,z:gz(poles[i].x,poles[i].y),t:[]}))});}
  if(P.trees)for(const t of copy(once(ses,'trees',kt+','+P.treeMinH,()=>findTrees(c,b,S,P,W,poles,say,posts.concat(GY.guys.concat(GY.upper||[]).map(g=>({L:g.pts}))))))){if(!t.info.dbh&&(poles.some(p=>Math.hypot(p.x-t.x,p.y-t.y)<4)||nearF(t.x,t.y,3)))continue;
    // the trunk the wires say is a pole under the leaves
    if(F.some(f=>f.info&&f.info.hidden&&f.info.h>0&&Math.hypot(f.x-t.x,f.y-t.y)<2.5))continue;t.z=gz(t.x,t.y);F.push(t);}
  {const tr=F.filter(f=>f.grp==='tree'||f.grp==='pole'),q=new Map();for(const t of tr){for(let a=-1;a<=1;a++)for(let d=-1;d<=1;d++){const k=(Math.floor(t.x/4)+a)*100003+Math.floor(t.y/4)+d;if(!q.has(k))q.set(k,[]);q.get(k).push(t);}}
    const L=(typeof CSTPLines!=='undefined'?CSTPLines:require('./lines.js'))({Grid,Index,gauss,distTo,components,morph,ring,dpRing,resample,smoothPath,normals,line,sharpen,planeRms,med,quant,clamp,density,strips,findBuildings,inpaint,extrema,ridgeBreaks:(c,S,P,F)=>S.dens<.25?[]:findBreaks(c,S,P,say,F.filter(f=>f.kind==='line'&&!['marks','wire'].includes(f.grp)&&!['RWCL','TRL','TBSH'].includes(f.code)),true)});
    S.tops=f=>L.curbTops(c,S,P,S.X||null,f);F=L.run(c,b,S,P,F,{W,poles,chains,mats:f=>once(ses,'mats',kb,f),trunk:(x,y)=>q.get(Math.floor(x/4)*100003+Math.floor(y/4))||[]},say,note);}
  pedButtons(F);
  if(P.castings!==false&&go('surface'))F=F.concat(castings(c,b,S,ses,kb,F,by,say,note));S.P=P;
  let K=[];if(go('slopes')){say('Placing ground shots');F=F.concat(groundShots(c,b,S,P,F));if(want==='all'||want==='slopes'){say('Drawing contours');K=contours(b,S,P);}}
  if(P.best)crossCheck(c,S,P,F,say);
  if(want!=='all'){F=F.filter(f=>stepOf(f.code)===want);note=note.filter(t=>/^(Curbs and walls come|Ground points are too)/.test(t)?want==='curbs':/^(Signs, signals|This scan is too thin)/.test(t)?want==='trees':/no usable intensity/.test(t)?want==='surface':true);}
  for(const s of STEPS)if(want==='all'||want===s)ses.opts[s]=Object.fromEntries(PARTS[s].map(k=>[k,P.fine?P[k]:k in(opt||{})?opt[k]:k.startsWith('best_')?!!P.best:DEFAULTS[k]]));
  F.forEach((f,i)=>{f.id=i+1;f.on=f.q>=P.minQ;});
  // curbs round a median island: a curb line that wraps round and runs past its own start is trimmed where its ends cross and closed
  for(const f of F)if(f.kind==='line'&&!f.closed&&/^(RTOC|RGTC|RBTC|RLTC|RRTC|RBCB|RCFL|RTW)$/.test(f.code))closeLoop(f);
  return{features:F,contours:K,note,step:want,stats:{n:c.n,ground:S.ids.length,dens:G.dAll,gdens:S.dens,useCls:G.useCls,ms:Date.now()-t0,area:(b.x1-b.x0)*(b.y1-b.y0)},S,cls:G.cls,ses};}
return{FINE,groundOf,cover,codeVerts,thin,extract,uprights,trace,more,stepOf,STEPS,FEEDS,CODES,DEFAULTS,Grid,Index,circleLS,bounds,density,med};
}
if(typeof module!=='undefined')module.exports=CSTPEngine;
