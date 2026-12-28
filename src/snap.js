/* Snapping to the scan itself: fits flat planes to the points round a click and gives back where three of them meet (a corner),
   where two meet, or where one stops (an edge). The answer is worked out from many points, so it is finer than any single one.
   A look is a line of sight: from o along d (unit length). In plan it runs straight down. */
function CSTPSnap(){
'use strict';
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],go=(p,u,s)=>[p[0]+u[0]*s,p[1]+u[1]*s,p[2]+u[2]*s],len=a=>Math.sqrt(dot(a,a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>{const l=len(a)||1;return[a[0]/l,a[1]/l,a[2]/l];},med=a=>a.length?a.slice().sort((x,y)=>x-y)[a.length>>1]:0;
const SIDE=6;     // a step up to this high, in feet, has a top and a foot to choose from in plan
const off=(p,L)=>{const a=sub(p,L.o),t=dot(a,L.d);return{t,r:Math.sqrt(Math.max(0,dot(a,a)-t*t))};};
/* flattest direction through a set of points: normal, middle, and how far they lie off it (rms) */
function flat(P,L){const n=L.length,m=[0,0,0];for(const i of L)for(let k=0;k<3;k++)m[k]+=P[i*3+k]/n;const A=[[0,0,0],[0,0,0],[0,0,0]];for(const i of L){const e=[P[i*3]-m[0],P[i*3+1]-m[1],P[i*3+2]-m[2]];for(let r=0;r<3;r++)for(let c=r;c<3;c++)A[r][c]+=e[r]*e[c]/n;}A[1][0]=A[0][1];A[2][0]=A[0][2];A[2][1]=A[1][2];
  const V=[[1,0,0],[0,1,0],[0,0,1]];for(let s=0;s<12;s++){let z=0;for(const[p,q]of[[0,1],[0,2],[1,2]]){if(Math.abs(A[p][q])<1e-14)continue;z=1;const h=(A[q][q]-A[p][p])/(2*A[p][q]),t=(h<0?-1:1)/(Math.abs(h)+Math.sqrt(h*h+1)),c=1/Math.sqrt(t*t+1),w=t*c;for(let k=0;k<3;k++){const a=A[k][p],b=A[k][q];A[k][p]=c*a-w*b;A[k][q]=w*a+c*b;}for(let k=0;k<3;k++){const a=A[p][k],b=A[q][k];A[p][k]=c*a-w*b;A[q][k]=w*a+c*b;}for(let k=0;k<3;k++){const a=V[k][p],b=V[k][q];V[k][p]=c*a-w*b;V[k][q]=w*a+c*b;}}if(!z)break;}
  const e=[0,1,2].sort((a,b)=>A[a][a]-A[b][b]),v=k=>[V[0][k],V[1][k],V[2][k]];return{n:v(e[0]),m,rms:Math.sqrt(Math.max(0,A[e[0]][e[0]])),mid:Math.sqrt(Math.max(0,A[e[1]][e[1]]))};}
/* every point of the scan near a line of sight, or near a spot. The scan is kept in tiles, so far ones are passed over */
function each(S,near,f){const{c,cls,tiles,T}=S;for(const t of tiles){if(!near(t.x0+T/2,t.y0+T/2,(t.z0+t.z1)/2,Math.hypot(T/2,T/2,(t.z1-t.z0)/2)))continue;for(let i=t.o,e=t.o+t.n;i<e;i++)f(i);}}
/* the surface under the pointer: depth along the look of the nearest one, and of the farthest */
function hit(S,L,r){for(const w of[r,r*2.5]){const H=[];each(S,(x,y,z,R)=>off([x,y,z],L).r<R+w,i=>{const q=off([S.c.x[i],S.c.y[i],S.c.z[i]],L);if(q.r<=w&&q.t>.3&&S.cls(i)!==2)H.push([q.t,q.r]);});if(!H.length)continue;H.sort((a,b)=>a[0]-b[0]);const k=H.length<30?0:2,pick=(t,s)=>H.reduce((b,q)=>Math.abs(q[0]-t)<=Math.max(.4,2*w)&&(!b||q[1]<b[1])?q:b,null)[0];const low=pick(H[H.length-1-k][0]);const up=new Set(H.map(q=>Math.floor(low-q[0])));return{top:pick(H[k][0]),low,wall:[1,2,3,4,5].every(k=>up.has(k)),at:H.reduce((b,q)=>q[0]>low-SIDE&&q[1]<b[1]?q:b,[low,1e9])[0]};}return null;}
/* the points within R of a spot, evened out so that a dense side does not outweigh a thin one */
function round(S,m,R){const Q=[];each(S,(x,y,z,r)=>Math.hypot(x-m[0],y-m[1],z-m[2])<r+R,i=>{const x=S.c.x[i]-m[0],y=S.c.y[i]-m[1],z=S.c.z[i]-m[2];if(x*x+y*y+z*z<=R*R&&S.cls(i)!==2)Q.push(i);});const st=Math.max(1,Math.ceil(Q.length/150000));let v=R/45,K;for(;;v*=1.25){const seen=new Set();K=[];for(let k=0;k<Q.length;k+=st){const i=Q[k],a=Math.floor((S.c.x[i]-m[0]+R)/v),b=Math.floor((S.c.y[i]-m[1]+R)/v),d=Math.floor((S.c.z[i]-m[2]+R)/v),h=(a*1024+b)*1024+d;if(seen.has(h))continue;seen.add(h);K.push(i);if(K.length>4000)break;}if(K.length<=4000)break;}
  const P=new Float64Array(K.length*3);K.forEach((i,k)=>{P[k*3]=S.c.x[i]-m[0];P[k*3+1]=S.c.y[i]-m[1];P[k*3+2]=S.c.z[i]-m[2];});
  // all of them too, for the exact place where a surface stops
  const raw=new Float64Array(Math.ceil(Q.length/st)*3);for(let k=0,j=0;k<Q.length;k+=st){const i=Q[k];raw[j++]=S.c.x[i]-m[0];raw[j++]=S.c.y[i]-m[1];raw[j++]=S.c.z[i]-m[2];}return{P,raw};}
/* the flat surfaces in a small piece of scan, biggest first */
function planes(P,R,rnd){const n=P.length/3,at=i=>[P[i*3],P[i*3+1],P[i*3+2]],d2=(i,j)=>(P[i*3]-P[j*3])**2+(P[i*3+1]-P[j*3+1])**2+(P[i*3+2]-P[j*3+2])**2;
  const all=Array.from({length:n},(_,i)=>i),nearest=(L,i)=>{const q=new Float64Array(L.length);for(let k=0;k<q.length;k++)q[k]=d2(i,L[k]);return q.sort();};
  // how rough the surfaces are, from small patches
  const rough=[];for(let k=0;k<40;k++){const i=rnd()*n|0,q=nearest(all,i),c=q[Math.min(13,n-1)],L=all.filter(j=>d2(i,j)<=c);if(L.length>6)rough.push(flat(P,L).rms*1.13);}rough.sort((a,b)=>a-b);const tol=Math.max(.025,Math.min(.22,2.6*(rough[rough.length*.4|0]||.03)));
  let left=Array.from({length:n},(_,i)=>i);const out=[],need=Math.max(12,Math.min(40,n*.02));
  for(let turn=0;turn<9&&left.length>=need&&out.length<7;turn++){const probe=left.length>1200?left.filter((_,k)=>k%Math.ceil(left.length/1200)===0):left;let best=null,bn=0;
    for(let t=0;t<260;t++){const a=left[rnd()*left.length|0];let b=-1,c=-1,s=t%2?.5:3;for(let q=0;q<12&&c<0;q++){const j=left[rnd()*left.length|0];if(j===a||j===b||d2(a,j)>s*s)continue;if(b<0)b=j;else c=j;}if(c<0)continue;const A=at(a),N=cross(sub(at(b),A),sub(at(c),A)),l=len(N);if(l<1e-3)continue;const u=[N[0]/l,N[1]/l,N[2]/l],h=dot(u,A);let k=0;for(const i of probe)if(Math.abs(P[i*3]*u[0]+P[i*3+1]*u[1]+P[i*3+2]*u[2]-h)<tol)k++;if(k>bn){bn=k;best={n:u,h};}}
    if(!best)break;let L=null,g=null;for(let k=0;k<5;k++){L=left.filter(i=>Math.abs(dot(best.n,at(i))-best.h)<tol);if(L.length<need)break;g=flat(P,L);best={n:g.n,h:dot(g.n,g.m)};}if(!L||L.length<need)break;
    // leaves and grass fill a slab evenly; a real surface is much denser on the plane than beside it
    const by=left.reduce((s,i)=>{const e=Math.abs(dot(best.n,at(i))-best.h);return s+(e>=tol*1.5&&e<tol*3.5?1:0);},0),gone=new Set(L),was=left.length;left=left.filter(i=>!gone.has(i));if(g.mid<tol||by>.55*L.length||L.length<3*tol/R*was)continue;
    if(out.some(o=>Math.abs(dot(o.n,best.n))>.985&&Math.abs(dot(o.n,g.m)-o.h)<tol*2.5))continue;out.push({n:best.n,h:best.h,rms:g.rms,k:L.length});}
  // a bush or a crown gives a few slabs by chance, but most of it lies on none of them
  if(left.length>.5*n)out.length=0;else for(let i=out.length-1;i>=0;i--)if(out[i].k<.4*left.length)out.splice(i,1);
  for(const o of out){o.L=[];for(let i=0;i<n;i++)if(Math.abs(dot(o.n,at(i))-o.h)<tol*1.4)o.L.push(i);
    const s=[];for(let k=0;k<50;k++){const i=o.L[rnd()*o.L.length|0],q=nearest(o.L,i);s.push(Math.sqrt(q[Math.min(24,q.length-1)]));}o.gap=Math.max(.015,med(s)/2.76);}
  return{out,tol};}
/* stretches of a line where all the lists have a point at least every g feet: [[from,to],...] */
function runs(lists,g){const has=lists.map(L=>{const s=new Set();for(const v of L)s.add(Math.floor(v/g));return s;}),near=(s,k)=>s.has(k)||s.has(k-1)||s.has(k+1),K=[...has[0]].sort((a,b)=>a-b),out=[];let a=null,b=0;for(const k of K){if(!has.every(s=>near(s,k)))continue;if(a!==null&&k-b<=2)b=k;else{if(a!==null)out.push([a,b]);a=b=k;}}if(a!==null)out.push([a,b]);
  return out.map(([a,b])=>{const v=lists[0].filter(q=>q>=a*g&&q<(b+1)*g);let x=1e9,y=-1e9;for(const q of v){if(q<x)x=q;if(q>y)y=q;}return[x,y];});}
/* how far past the true end of a surface its outermost point lies, for n points per foot and a noise of s: below zero when they are few and quiet */
function outer(n,s){if(s<1e-4)return-.85/n;const beyond=z=>{const p=Math.exp(-z*z/2)/2.5066,k=1/(1+.2316419*Math.abs(z)),q=p*k*(.31938153+k*(-.356563782+k*(1.781477937+k*(-1.821255978+k*1.330274429))));return p-z*(z>0?q:1-q);};let a=-2/n-s,b=6*s;for(let i=0;i<30;i++){const m=(a+b)/2;n*s*beyond(m/s)>.85?a=m:b=m;}return a;}
function edges(P,raw,F,tol,R){const at=i=>[P[i*3],P[i*3+1],P[i*3+2]],out=[];
  // where two surfaces meet
  for(let i=0;i<F.length;i++)for(let j=i+1;j<F.length;j++){const A=F[i],B=F[j],c=cross(A.n,B.n),l=len(c);if(l<.26)continue;const u=[c[0]/l,c[1]/l,c[2]/l],k=dot(A.n,B.n),q=1-k*k,a=(A.h-k*B.h)/q,b=(B.h-k*A.h)/q,o=[0,1,2].map(e=>a*A.n[e]+b*B.n[e]);if(len(o)>R)continue;const g=Math.max(3.2*A.gap,3.2*B.gap,.12),reach=Math.max(g,.3),side=(X,Y)=>X.L.filter(e=>{const p=at(e);return Math.abs(dot(Y.n,p)-Y.h)>tol*1.3&&off(p,{o,d:u}).r<reach;}).map(e=>dot(sub(at(e),o),u));
    const r=runs([side(A,B),side(B,A)],g).filter(([a,b])=>b-a>=Math.max(.25,Math.min(1.2,2*g)));if(r.length)out.push({o,u,r,g,on:[A,B],kind:'two',rms:Math.max(A.rms,B.rms)});}
  // where one surface stops
  for(const A of F){const e1=unit(cross(A.n,Math.abs(A.n[2])<.8?[0,0,1]:[1,0,0])),e2=cross(A.n,e1),o=[A.n[0]*A.h,A.n[1]*A.h,A.n[2]*A.h],Q=A.L.map(i=>{const p=sub(at(i),o);return[dot(p,e1),dot(p,e2)];}),h=3.4*A.gap;if(Q.length<20||h>R/2)continue;
    const cell=new Map(),key=(x,y)=>Math.floor(x/h)*4096+Math.floor(y/h);Q.forEach((q,i)=>{const k=key(q[0],q[1]);cell.has(k)?cell.get(k).push(i):cell.set(k,[i]);});const near=(q,f)=>{for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const j of cell.get(key(q[0]+a*h,q[1]+b*h))||[])f(Q[j]);};
    const all=[];for(let i=0;i<raw.length;i+=3){const p=[raw[i],raw[i+1],raw[i+2]];if(Math.abs(dot(A.n,p)-A.h)>tol*1.4)continue;const e=sub(p,o);all.push([dot(e,e1),dot(e,e2)]);}
    const rim=[],lim=Math.sqrt(Math.max(0,R*R-A.h*A.h))-h;for(const q of Q){if(Math.hypot(q[0],q[1])>lim)continue;const T=[];near(q,p=>{const x=p[0]-q[0],y=p[1]-q[1],d=x*x+y*y;if(d>1e-8&&d<h*h)T.push(Math.atan2(y,x));});if(T.length<4)continue;T.sort((a,b)=>a-b);let w=T[0]+2*Math.PI-T[T.length-1];for(let k=1;k<T.length;k++)w=Math.max(w,T[k]-T[k-1]);if(w>2.35)rim.push(q);}
    let left=rim;for(let turn=0;turn<5&&left.length>=7;turn++){const w=Math.max(.8*A.gap,tol*.6);let best=null,bn=0;const step=Math.max(1,Math.ceil(left.length*left.length/2/2500));let c=0;for(let i=0;i<left.length;i++)for(let j=i+1;j<left.length;j++){if(c++%step)continue;const x=left[j][0]-left[i][0],y=left[j][1]-left[i][1],l=Math.hypot(x,y);if(l<h)continue;let k=0;for(const p of left)if(Math.abs((p[0]-left[i][0])*y-(p[1]-left[i][1])*x)/l<w)k++;if(k>bn){bn=k;best=[left[i],[x/l,y/l]];}}
      if(!best||bn<7)break;let[m,d]=best;const on=left.filter(p=>Math.abs((p[0]-m[0])*d[1]-(p[1]-m[1])*d[0])<w*1.3);left=left.filter(p=>!on.includes(p));
      // which side is empty, then the outermost point in each short piece: the surface ends there
      let s=0;for(const p of Q){const v=(p[0]-m[0])*-d[1]+(p[1]-m[1])*d[0];if(Math.abs(v)<h*1.5&&Math.abs(v)>w)s+=v>0?1:-1;}const sg=s>0?-1:1,N=[-d[1]*sg,d[0]*sg],S=on.map(p=>(p[0]-m[0])*d[0]+(p[1]-m[1])*d[1]),r=runs([S],h).filter(([a,b])=>b-a>=Math.max(.5,2.5*h));if(!r.length)continue;
      const[a,b]=r.reduce((x,y)=>y[1]-y[0]>x[1]-x[0]?y:x);let k0=0,c0=0,n1=0,bad=false;
      for(let turn=0;turn<3&&!bad;turn++){const U=[];let full=0;for(const p of all){const x=p[0]-m[0],y=p[1]-m[1],t=x*d[0]+y*d[1],v=x*N[0]+y*N[1]-c0-k0*t;if(t<a||t>b||v>w*2||v<-h)continue;U.push([t,v]);if(v<-w)full++;}
        const rho=full/((b-a)*(h-w))||1/A.gap**2,bw=Math.max(2.2/Math.sqrt(rho),(b-a)/40),top=new Map();for(const q of U){const k=Math.floor((q[0]-a)/bw);if(!top.has(k)||top.get(k)[1]<q[1])top.set(k,q);}n1=rho*bw;
        let V=[...top.values()],k1=0,c1=0;if(V.length<4){bad=true;break;}for(let t=0;t<3;t++){const n=V.length,mt=V.reduce((s,v)=>s+v[0],0)/n,mv=V.reduce((s,v)=>s+v[1],0)/n;let x=0,y=0;for(const v of V){x+=(v[0]-mt)**2;y+=(v[0]-mt)*(v[1]-mv);}k1=x?y/x:0;c1=mv-k1*mt;const e=Math.max(.01,2.5*med(V.map(v=>Math.abs(v[1]-c1-k1*v[0]))));const W=V.filter(v=>Math.abs(v[1]-c1-k1*v[0])<=e);if(W.length<4||W.length===n)break;V=W;}k0+=k1;c0+=c1;}
      if(bad||Math.abs(k0)>.4)continue;
      c0-=outer(n1,A.rms);
      let past=0,inn=0;for(const p of Q){const x=p[0]-m[0],y=p[1]-m[1],t=x*d[0]+y*d[1],v=x*N[0]+y*N[1]-c0-k0*t;if(t<a||t>b)continue;if(v>w*1.5&&v<h*1.5)past++;else if(v<0&&v>-h*1.5)inn++;}if(past>.12*inn)continue;
      const to=(x,y)=>[0,1,2].map(e=>o[e]+x*e1[e]+y*e2[e]),pt=t=>to(m[0]+d[0]*t+N[0]*(c0+k0*t),m[1]+d[1]*t+N[1]*(c0+k0*t)),p=pt(a),z=pt(b),u=unit(sub(z,p));
      if(out.some(q=>q.kind==='two'&&q.on.includes(A)&&Math.abs(dot(q.u,u))>.96&&off(go(p,u,(b-a)/2),{o:q.o,d:q.u}).r<Math.max(.15,3*A.gap)))continue;out.push({o:p,u,r:[[0,len(sub(z,p))]],g:h,on:[A],kind:'end',rms:A.rms});}}
  return out;}
const past=(E,s)=>Math.min(...E.r.map(([a,b])=>s<a?a-s:s>b?s-b:0));
/* where two edges of the same surface meet, both of them reaching that far */
function corners(E){const out=[];for(let i=0;i<E.length;i++)for(let j=i+1;j<E.length;j++){const A=E[i],B=E[j];if(!A.on.some(f=>B.on.includes(f)))continue;const k=dot(A.u,B.u);if(Math.abs(k)>.94)continue;const w=sub(A.o,B.o),d=dot(A.u,w),e=dot(B.u,w),q=1-k*k,s=(k*e-d)/q,t=(e-k*d)/q,p=go(A.o,A.u,s),z=go(B.o,B.u,t);if(len(sub(p,z))>.1)continue;if(past(A,s)>Math.max(.3,1.3*A.g)||past(B,t)>Math.max(.3,1.3*B.g))continue;
    const F=new Set([...A.on,...B.on]),both=A.kind==='two'&&B.kind==='two',c={p:[0,1,2].map(e=>(p[e]+z[e])/2),n:both?F.size:0,rms:Math.max(A.rms,B.rms),E:[A,B]},old=out.find(o=>len(sub(o.p,c.p))<.06);if(!old)out.push(c);else if(c.n>old.n)Object.assign(old,c);}return out;}
/* what the click takes in one piece of scan. low: we look at the foot of things from straight above, so walls are followed down to the ground */
function piece(S,L,seed,R,tol,want,plan,low){const m=go(L.o,L.d,seed),{P,raw}=round(S,m,R);if(P.length<450)return[];let s=(Math.round(m[0]*100)*73856093^Math.round(m[1]*100)*19349663)>>>0||1;const rnd=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};
  const{out:F,tol:w}=planes(P,R,rnd),E=edges(P,raw,F,w,R),l={o:sub(L.o,m),d:L.d},C=[],back=p=>[p[0]+m[0],p[1]+m[1],p[2]+m[2]],up=E=>Math.abs(dot(E.u,L.d))>.985,floor=F.filter(f=>Math.abs(f.n[2])>.93).sort((a,b)=>b.L.length-a.L.length);
  // nothing may stand in front of it, except in plan, where a roof hides the wall below. A surface seen nearly edge on does not hide its own corner
  const seen=p=>{if(plan)return true;const r=Math.max(.06,1.5*(F.length?Math.max(...F.map(f=>f.gap)):.05)),a=off(p,l).t,own=F.filter(f=>Math.abs(dot(f.n,p)-f.h)<w);let n=0;for(let i=0;i<P.length;i+=3){const e=[P[i]-p[0],P[i+1]-p[1],P[i+2]-p[2]],t=dot(e,L.d);if(t<-Math.max(.3,4*r,4*w)&&dot(e,e)-t*t<r*r&&!own.some(f=>Math.abs(dot(f.n,e))<1.5*w))if(++n>2)return false;}return a>0;};
  const foot=(o,u)=>{for(const f of floor){const k=dot(f.n,u);if(Math.abs(k)<.8)continue;return go(o,u,(f.h-dot(f.n,o))/k);}return null;};
  // in plan: does the level surface of this edge lie on the side that was clicked?
  const beside=(e,p,on)=>{const f=on||e.on.filter(f=>Math.abs(f.n[2])>.7);if(f.length!==1||Math.hypot(e.u[0],e.u[1])<.7)return undefined;const l1=Math.hypot(e.u[0],e.u[1]),v=[-e.u[1]/l1,e.u[0]/l1],g=(x,y)=>(x-p[0])*v[0]+(y-p[1])*v[1];let a=0;for(const i of f[0].L)a+=g(P[i*3],P[i*3+1])>0?1:-1;return a*g(l.o[0],l.o[1])>0;};
  // the end of a surface in a thin scan needs a long stretch to be placed well, and so does a surface with few points
  const slack=e=>e.kind==='end'&&e.on[0].gap>.07||e.on.some(f=>f.L.length<60);
  const add=(kind,p,dist,cost,why,rms,seg,z,thin,mine)=>{if(dist<=tol&&seen(p))C.push({thin:!!thin,mine,kind,p:back(p),q:dist+cost*tol,dist,why,rms,seg:seg&&seg.map(back),noz:!!z,low});},ends=(E,p)=>{const s=dot(sub(p,E.o),E.u),r=E.r.reduce((a,b)=>Math.max(b[0]-s,s-b[1])<Math.max(a[0]-s,s-a[1])?b:a);return[go(E.o,E.u,r[0]),go(E.o,E.u,r[1])];};
  // two walls seen from above are a corner, whether or not the ground beside them was scanned
  if(plan)for(const e of E)if(e.kind==='two'&&up(e)){const g=low&&foot(e.o,e.u),p=g||go(e.o,e.u,Math.min(...e.r.map(([a,b])=>e.u[2]>0?a:-b))*(e.u[2]>0?1:-1));if(want!=='edge')add('corner',p,off(p,l).r,0,'Two walls meet here',e.rms,null,!g,slack(e));}
  if(want!=='edge')for(const c of corners(E))add('corner',c.p,off(c.p,l).r,c.n>=3?0:.3,c.n>=3?'Three surfaces meet here':'Two edges meet here',c.rms,null,false,c.E.some(slack));
  if(want!=='corner'){for(const e of E){if(up(e))continue;const k=dot(e.u,l.d),v=sub(e.o,l.o),s=(k*dot(l.d,v)-dot(e.u,v))/(1-k*k);let b=null;for(const[x,y]of e.r){const t=Math.max(x,Math.min(y,s)),p=go(e.o,e.u,t),d=off(p,l).r;if(!b||d<b[1])b=[p,d];}add('edge',b[0],b[1],e.kind==='two'?0:.3,e.kind==='two'?'Two surfaces meet here':'A surface ends here',e.rms,ends(e,b[0]),false,slack(e),plan?beside(e,b[0]):undefined);}
    // from above a wall is an edge in itself
    if(plan)for(const f of F)if(Math.abs(f.n[2])<.12){const a=Math.hypot(f.n[0],f.n[1]),h=f.n[0]*l.o[0]+f.n[1]*l.o[1]-f.h,x=l.o[0]-f.n[0]*h/a/a,y=l.o[1]-f.n[1]*h/a/a,u=[-f.n[1]/a,f.n[0]/a,0],T=f.L.map(i=>(P[i*3]-x)*u[0]+(P[i*3+1]-y)*u[1]),r=runs([T],Math.max(.3,4*f.gap)).find(([p,q])=>p<=.05&&q>=-.05);if(!r)continue;const g=low&&foot([x,y,0],[0,0,1]),z=g?g[2]:0;add('edge',[x,y,z],off([x,y,z],l).r,.12,'The face of a wall',f.rms,[[x+u[0]*r[0],y+u[1]*r[0],z],[x+u[0]*r[1],y+u[1]*r[1],z]],!g,false,g?beside({u},[x,y],floor.slice(0,1)):undefined);}}
  return C;}
/* S: {c,cls,tiles,T}, the scan and its tiles. d: {o,d} the look, r how far from it to search in feet, want corner|edge|both, plan, ground: leave out what stands above, at: depth already known.
   Gives {x,y,z,kind,why,rms,dist,seg,other}, z null when only the plan position is known, other when the edge belongs to the surface across from the click; or null */
function find(S,d){const L={o:d.o,d:unit(d.d)},tol=Math.max(.08,Math.min(4,d.r));let D,H=null;if(d.at)D=[[d.at,false]];else{const h=H=hit(S,L,tol);if(!h)return null;D=d.plan?(d.ground||h.low-h.top<.5?[[h.low,true]]:[[h.low,true],[h.top,false]]):[[h.top,false]];}
  const out=b=>b&&{x:b.p[0],y:b.p[1],z:b.noz?null:b.p[2],kind:b.kind,why:b.why,rms:b.rms,dist:b.dist,seg:b.seg},near=(a,b)=>Math.hypot(a.p[0]-b.p[0],a.p[1]-b.p[1]);
  const longer=(b,R)=>{if(!b.thin||R>7)return b;const C=[];for(const[t,low]of D)if(low===b.low)C.push(...piece(S,L,t,R*1.9,tol,d.want,!!d.plan,low));return C.filter(c=>c.kind===b.kind&&!c.noz&&Math.hypot(near(c,b),c.p[2]-b.p[2])<.5).sort((x,y)=>x.q-y.q)[0]||b;};
  let R=Math.max(1.2,1.7*tol),got=null,more=0;for(let k=0;k<4&&!(k&&R>13);k++,R*=1.8){let C=[];for(const[t,low]of D)if(!got||low)C.push(...piece(S,L,t,R,tol,d.want,!!d.plan,low));
    // seen from above, the foot of a wall is what a topo shows: go on a little to find it below what was found first
    if(got){const f=C.filter(c=>c.kind===got.kind&&!c.noz&&near(c,got)<.3).sort((a,b)=>a.q-b.q)[0];if(f)return out(f);if(++more>1)break;continue;}
    if(!C.length)continue;if(d.want==='both'&&C.some(c=>c.kind==='corner'))C=C.filter(c=>c.kind==='corner');C.sort((a,b)=>a.q-b.q);got=C[0];if(!d.plan)return out(longer(got,R));
    // the top and the foot of a curb or a low wall are at the same place in plan: the side that was clicked says which
    {const deep=c=>L.o[2]-c.p[2],s=C.filter(c=>!c.noz&&c.kind===got.kind&&c.dist<got.dist+Math.max(.12,.12*tol)&&near(c,got)<.15&&deep(c)>H.low-SIDE),e=c=>H.wall?0:c.mine===undefined?Math.abs(deep(c)-H.at):c.mine?0:.5,b=s.sort((x,y)=>e(x)-e(y))[0];if(b){const c=longer(s.filter(c=>e(c)<e(b)+.1).sort((x,y)=>x.q-y.q)[0],R);
        // only the other one was found: a thin scan may show the right one in a larger piece
        if(e(c)<.25)return out(c);const Z=piece(S,L,H.low,R*1.8,tol,d.want,true,true).concat(piece(S,L,H.low,R*3.2,tol,d.want,true,true)).filter(z=>!z.noz&&z.kind===c.kind&&near(z,c)<.3&&e(z)<Math.min(.25,e(c)-.2)).sort((x,y)=>x.q-y.q)[0];return Z?out(Z):{...out(c),other:c.mine===false};}}
    const f=C.filter(c=>c.low&&!c.noz&&c.q<got.q+Math.max(.12,.12*tol)&&near(c,got)<.15)[0];if(f)return out(longer(f,R));got=longer(got,R);}
  return out(got);}
/* one wall of a building from two looks at it: {pa,pb} the spots, {p,u} its line in plan, {a,b} the spots moved onto it, z the ground beside it.
   Only what stands upright counts: a line scores by how many different heights it has points at, so a roof edge or the ground above and below it does not pull it. */
function wall(S,A,B){const spot=L=>{const l={o:L.o,d:unit(L.d)};if(L.plan)return[L.o[0],L.o[1],null];const t=L.at||(hit(S,l,Math.max(.08,Math.min(1,L.r*.4)))||{}).top;return t?go(l.o,l.d,t):null;},low=p=>{if(!p||p[2]!==null)return p;const z=foot(S,[p],false).z[0];return z===null?null:[p[0],p[1],z];};
  const pa=low(spot(A));if(!pa)return null;if(!B)return{pa};const pb=low(spot(B));if(!pb)return null;const len2=Math.hypot(pb[0]-pa[0],pb[1]-pa[1]);if(len2<.5)return{error:'near'};
  const u=[(pb[0]-pa[0])/len2,(pb[1]-pa[1])/len2],w=A.plan?Math.max(.3,Math.min(2,A.r)):.4,Q=[];each(S,(x,y,z,r)=>{const a=x-pa[0],b=y-pa[1],t=a*u[0]+b*u[1];return t>-r&&t<len2+r&&Math.abs(b*u[0]-a*u[1])<r+w;},i=>{const a=S.c.x[i]-pa[0],b=S.c.y[i]-pa[1],t=a*u[0]+b*u[1],v=b*u[0]-a*u[1];if(t>=0&&t<=len2&&Math.abs(v)<=w&&S.cls(i)!==2)Q.push([t,v,S.c.z[i]]);});
  const zs=Q.map(q=>q[2]).sort((a,b)=>a-b),z0=zs.length?zs[zs.length*.02|0]:Math.min(pa[2],pb[2]),lo=A.plan?z0+.3:Math.min(pa[2],pb[2])-3,hi=A.plan?z0+12:Math.max(pa[2],pb[2])+3,all=Q.filter(q=>q[2]>lo&&q[2]<hi),st=Math.max(1,Math.ceil(all.length/6000)),P=all.filter((_,i)=>i%st===0);
  const out=(c,k,more)=>{const l=Math.hypot(1,k),d=[(u[0]-u[1]*k)/l,(u[1]+u[0]*k)/l],p=[pa[0]-u[1]*c,pa[1]+u[0]*c],on=q=>{const t=(q[0]-p[0])*d[0]+(q[1]-p[1])*d[1];return[p[0]+d[0]*t,p[1]+d[1]*t];};return{pa,pb,p,u:d,a:on(pa),b:on(pb),z:z0,...more};};
  const nt=Math.max(4,Math.min(40,Math.ceil(len2/.5))),nz=Math.max(1,Math.ceil((hi-lo)/.5)),cell=P.map(q=>Math.min(nt-1,q[0]/len2*nt|0)*nz+Math.min(nz-1,(q[2]-lo)/.5|0)),stamp=new Int32Array(nt*nz);let s=7,run=0,best=null,bn=0;const rnd=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};
  if(P.length>20)for(let t=0;t<400;t++){const a=P[rnd()*P.length|0],b=P[rnd()*P.length|0];if(Math.abs(a[0]-b[0])<len2*.3)continue;const k=(b[1]-a[1])/(b[0]-a[0]),c=a[1]-k*a[0];if(Math.abs(c)>w||Math.abs(c+k*len2)>w)continue;run++;let n=0;for(let i=0;i<P.length;i++){if(Math.abs(P[i][1]-c-k*P[i][0])<.07&&stamp[cell[i]]!==run){stamp[cell[i]]=run;n++;}}if(n>bn){bn=n;best=[c,k];}}
  if(!best)return out(0,0,{fit:false,rms:0});let[c,k]=best,L=[],e=.07,rms=0;for(let r=0;r<6;r++){L=all.filter(q=>Math.abs(q[1]-c-k*q[0])<e);if(L.length<12)break;const n=L.length,mt=L.reduce((s,q)=>s+q[0],0)/n,mv=L.reduce((s,q)=>s+q[1],0)/n;let x=0,y=0;for(const q of L){x+=(q[0]-mt)**2;y+=(q[0]-mt)*(q[1]-mv);}k=x?y/x:0;c=mv-k*mt;rms=Math.sqrt(L.reduce((s,q)=>s+(q[1]-c-k*q[0])**2,0)/n);e=Math.max(.04,Math.min(.2,2.8*rms));}
  // a wall has points at several heights along a good part of it
  const col=Array.from({length:nt},()=>new Set());for(const q of L)col[Math.min(nt-1,q[0]/len2*nt|0)].add((q[2]-lo)/.5|0);if(L.length<12||col.filter(s=>s.size>=3).length<Math.max(2,.25*nt))return out(0,0,{fit:false,rms:0});return out(c,k,{fit:true,rms});}
/* the lowest scan point beside each spot. One stray point far below the rest does not count. raised: how many stood well above both neighbours and took their height */
function foot(S,pts,closed){const z=pts.map(p=>{for(const r of[.75,1.5,3]){const H=[];each(S,(x,y,_,R)=>Math.hypot(x-p[0],y-p[1])<S.T*.7072+r,i=>{if(Math.hypot(S.c.x[i]-p[0],S.c.y[i]-p[1])<=r&&S.cls(i)!==2)H.push(S.c.z[i]);});if(H.length<3)continue;H.sort((a,b)=>a-b);for(let i=0;i+2<H.length;i++)if(H[i+2]-H[i]<.3)return H[i];}return null;}),n=z.length;let raised=0;
  const o=z.map((v,i)=>{const a=z[closed?(i+n-1)%n:i-1],b=z[closed?(i+1)%n:i+1];if(v==null||a==null||b==null||v<Math.max(a,b)+1.5)return v;raised++;return(a+b)/2;});return{z:o,raised};}
return{find,wall,foot};
}
if(typeof module!=='undefined')module.exports=CSTPSnap;
