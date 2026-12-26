/* Ultra fine: a scan too big to hold is worked through in blocks, each with every point in the file. The blocks overlap, each item belongs to one
   of them, and lines cut at an edge are joined again. */
function CSTPFine(Eng){
const hyp=Math.hypot;
/* blocks: the thinned cloud c, each point standing for `by`, cut in two until one block and its margin hold no more than lim points */
function blocks(c,by,lim,margin){const out=[],b=Eng.bounds(c),cs=8,nx=Math.ceil((b.x1-b.x0)/cs)+1,ny=Math.ceil((b.y1-b.y0)/cs)+1,A=new Float64Array((nx+1)*(ny+1));
  for(let i=0;i<c.n;i++)A[(Math.floor((c.y[i]-b.y0)/cs)+1)*(nx+1)+Math.floor((c.x[i]-b.x0)/cs)+1]+=by;
  for(let j=1;j<=ny;j++)for(let i=1;i<=nx;i++)A[j*(nx+1)+i]+=A[(j-1)*(nx+1)+i]+A[j*(nx+1)+i-1]-A[(j-1)*(nx+1)+i-1];
  const m=Math.ceil(margin/cs),sum=(i0,j0,i1,j1)=>{i0=Math.max(0,i0);j0=Math.max(0,j0);i1=Math.min(nx,i1);j1=Math.min(ny,j1);return A[j1*(nx+1)+i1]-A[j0*(nx+1)+i1]-A[j1*(nx+1)+i0]+A[j0*(nx+1)+i0];};
  const cut=(i0,j0,i1,j1)=>{const own=sum(i0,j0,i1,j1);if(!own)return;const n=sum(i0-m,j0-m,i1+m,j1+m),w=i1-i0,h=j1-j0;
    // a block much narrower than its margins gains nothing by another cut
    if(n>lim&&Math.max(w,h)>=3*m){const wide=w>=h,a=wide?i0:j0,z=wide?i1:j1;let k=(a+z)>>1,best=1e18;for(let t=a+Math.ceil((z-a)*.3);t<=z-Math.ceil((z-a)*.3);t++){const L=wide?sum(i0,j0,t,j1):sum(i0,j0,i1,t),d=Math.abs(own-2*L);if(d<best){best=d;k=t;}}
      if(k>a&&k<z){wide?(cut(i0,j0,k,j1),cut(k,j0,i1,j1)):(cut(i0,j0,i1,k),cut(i0,k,i1,j1));return;}}
    // the outer edges have no neighbour, so nothing is cut there
    const x=(k,n,o)=>k<=0?-1e9:k>=n?1e9:o+k*cs,q={x0:x(i0,nx,b.x0),y0:x(j0,ny,b.y0),x1:x(i1,nx,b.x0),y1:x(j1,ny,b.y0),n,every:Math.max(1,Math.ceil(n/lim))};out.push(q);};
  cut(0,0,nx,ny);return out;}
// the same line in another material: a block that sees little of it can read it differently, so these join, and the longest part names the line
const KIN={};['RTOC RBTC','RBIT RCED RBRK RGED','RDRA RDRC RDRB RDRG','RWLK RWBK','RBCL RCCL RPCL RGCL RWCL'].forEach(s=>s.split(' ').forEach(c=>KIN[c]=s));
const inside=(q,x,y,e=0)=>x>=q.x0-e&&x<q.x1+e&&y>=q.y0-e&&y<q.y1+e;
// a coded line as points about a foot apart, arcs followed
function dense(f,step=1){const V=f.closed?f.v.concat([f.v[0]]):f.v,o=[],put=(x,y,z)=>o.push([x,y,z]);if(!V.length)return o;
  const seg=(a,b,C)=>{const L=hyp(b.x-a.x,b.y-a.y),n=Math.max(1,Math.ceil(L/step));let w0,w=0;if(C){w0=Math.atan2(a.y-C.y,a.x-C.x);w=Math.atan2(b.y-C.y,b.x-C.x)-w0;w=Math.atan2(Math.sin(w),Math.cos(w));}for(let k=1;k<=n;k++){const t=k/n;k===n?put(b.x,b.y,b.z):C?put(C.x+C.r*Math.cos(w0+w*t),C.y+C.r*Math.sin(w0+w*t),a.z+(b.z-a.z)*t):put(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,a.z+(b.z-a.z)*t);}};
  put(V[0].x,V[0].y,V[0].z);const has=(v,...k)=>(v.t||[]).some(t=>k.includes(t));
  for(let i=0;i<V.length-1;){if(has(V[i],'BC','PCC','PRC')){let j=i+1;while(j<V.length-1&&!has(V[j],'EC','PCC','PRC'))j++;const C=j-i>1?Eng.circleLS(V.slice(i,j+1).map(v=>[v.x,v.y]),0,j-i):null;for(let k=i;k<j;k++)seg(V[k],V[k+1],C&&C.r<5000?C:null);i=j;}else{seg(V[i],V[i+1],null);i++;}}
  return o;}
/* gather: add(block, its features and contours) for each block, then done(P) gives one set for the whole scan */
function gather(){const pts=[],whole=[],bits=[],soft=[],cont=[],cbits=[];let no=0;
  // the runs of a path that lie in the block; a run that stops at the edge can go on in the next block
  const runs=(D,q,e)=>{const R=[];let r=null;D.forEach((p,i)=>{if(inside(q,p[0],p[1],e)){if(!r)R.push(r={p:[],a:i>0,b:false});r.p.push(p);}else if(r){r.b=true;r=null;}});return R;};
  // where a path crosses the edge exactly, so both sides end at the same spot
  const edge=(D,q)=>{const o=[];D.forEach((p,i)=>{if(i){const a=D[i-1],T=[];for(const[k,v]of[[0,q.x0],[0,q.x1],[1,q.y0],[1,q.y1]])if((a[k]<v)!==(p[k]<v)){const t=(v-a[k])/(p[k]-a[k]);if(t>1e-6&&t<1-1e-6)T.push(t);}T.sort((x,y)=>x-y).forEach(t=>o.push([0,1,2].map(j=>a[j]+(p[j]-a[j])*t)));}o.push(p);});return o;};
  const cutUp=(D,closed,q)=>{let E=edge(D,q);const G=.02;let R=runs(E,q,G);
    // a ring that starts inside the block is one run over its own start
    if(closed&&R.length>1&&!R[0].a&&!R[R.length-1].b){const l=R.pop();R[0]={p:l.p.concat(R[0].p.slice(1)),a:l.a,b:R[0].b};}return R.filter(r=>r.p.length>1);};
  const lines=(D,f,q,B,W)=>{if(D.every(p=>inside(q,p[0],p[1]))){W.push(f);return;}for(const r of cutUp(D,f.closed,q))B.push({f,...r,q:no});if(B===bits)for(const r of runs(D,q,1.5)){const P=r.p.filter(p=>!inside(q,p[0],p[1]));if(P.length>4)soft.push({f,p:P});}};
  function add(q,F,K){no++;for(const f of F){if(f.pair)f.pair=no+':'+f.pair;f.block=no;if(f.kind==='point'){if(inside(q,f.x,f.y,3))pts.push(Object.assign(f,{own:inside(q,f.x,f.y)}));}else if(f.grp!=='wire')lines(dense(f),f,q,bits,whole);}
    for(const k of K){const D=k.p.map(p=>[p[0],p[1],k.z]),o=[D[0]];for(let i=1;i<D.length;i++){const a=D[i-1],b=D[i],n=Math.ceil(hyp(b[0]-a[0],b[1]-a[1])/4);for(let t=1;t<=n;t++)o.push([a[0]+(b[0]-a[0])*t/n,a[1]+(b[1]-a[1])*t/n,k.z]);}lines(o,k,q,cbits,cont);}}
  // put runs together end to end: nearest first, heading on the same way
  function join(B,key,far){const E=[],by=new Map();B.forEach((r,i)=>{r.id=i;r.nx=[null,null];for(const s of[0,1])if(s?r.b:r.a){const P=r.p,n=P.length,p=s?P[n-1]:P[0],o=s?P[Math.max(0,n-7)]:P[Math.min(n-1,6)],L=hyp(p[0]-o[0],p[1]-o[1])||1,e={r,s,p,d:[(p[0]-o[0])/L,(p[1]-o[1])/L]};const k=key(r.f);by.has(k)?by.get(k).push(e):by.set(k,[e]);}});
    for(const L of by.values())for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){const a=L[i],b=L[j];if(a.r.q===b.r.q&&a.r!==b.r&&hyp(a.p[0]-b.p[0],a.p[1]-b.p[1])>.3||a.r.q===b.r.q&&a.r===b.r)continue;const g=hyp(a.p[0]-b.p[0],a.p[1]-b.p[1]);if(g<far&&(a.d[0]*b.d[0]+a.d[1]*b.d[1]<-.6||g<.3))E.push([g,a,b]);}
    E.sort((x,y)=>x[0]-y[0]);const root=B.map((_,i)=>i),up=i=>{while(root[i]!==i)i=root[i]=root[root[i]];return i;};for(const[,a,b]of E)if(!a.r.nx[a.s]&&!b.r.nx[b.s]){a.r.nx[a.s]=b;b.r.nx[b.s]=a;root[up(a.r.id)]=up(b.r.id);}
    const used=new Set(),out=[];const walk=(r,s)=>{const g=[],P=[],first=s?r.b:r.a;let closed=false,last=false;for(let e={r,s};;){if(used.has(e.r)){closed=true;break;}used.add(e.r);g.push(e.r);const p=e.s?e.r.p.slice().reverse():e.r.p;P.push(...p);const n=e.r.nx[e.s?0:1];if(!n){last=e.s?e.r.a:e.r.b;break;}e={r:n.r,s:n.s};}out.push({g,p:P,closed,c:closed?[false,false]:[first,last]});};
    for(const r of B)if(!used.has(r)&&!(r.nx[0]&&r.nx[1]))walk(r,r.nx[0]?1:0);for(const r of B)if(!used.has(r))walk(r,0);return{out,up};}
  // a line that runs along an edge crosses it more than once, so its parts overlap a little or leave a short gap: those are put together too
  function weld(O,key,far){const end=(o,s)=>{const P=o.p,n=P.length,p=s?P[n-1]:P[0],q=s?P[Math.max(0,n-9)]:P[Math.min(n-1,8)],L=hyp(p[0]-q[0],p[1]-q[1])||1;return{p,d:[(p[0]-q[0])/L,(p[1]-q[1])/L]};};
    for(let again=true;again;){again=false;let best=null;for(let i=0;i<O.length;i++)for(let j=i+1;j<O.length;j++){const A=O[i],B=O[j];if(A.closed||B.closed||key(A.g[0].f)!==key(B.g[0].f))continue;for(const s of[0,1])for(const t of[0,1]){if(!(A.c[s]&&B.c[t]))continue;const a=end(A,s),b=end(B,t),x=b.p[0]-a.p[0],y=b.p[1]-a.p[1],h=hyp(x,y);if(h>far||a.d[0]*b.d[0]+a.d[1]*b.d[1]>-.8||Math.abs(x*a.d[1]-y*a.d[0])>.8)continue;if(!best||h<best[0])best=[h,i,j,s,t,x*a.d[0]+y*a.d[1]];}}
      if(!best)break;const[,i,j,s,t,on]=best,A=O[i],B=O[j];let P=s?A.p:A.p.slice().reverse(),Q=t?B.p.slice().reverse():B.p;if(on<0){const b=Q[0],d=end({p:P},1).d;let k=P.length;while(k>1&&(P[k-1][0]-b[0])*d[0]+(P[k-1][1]-b[1])*d[1]>-.3)k--;P=P.slice(0,k);}
      O.splice(j,1);O[i]={g:A.g.concat(B.g),p:P.concat(Q),closed:false,c:[A.c[1-s],B.c[1-t]]};again=true;}
    return O;}
  const clean=P=>{const o=[P[0]];for(const p of P)if(hyp(p[0]-o[o.length-1][0],p[1]-o[o.length-1][1])>.25)o.push(p);const l=P[P.length-1];if(o.length>1&&o[o.length-1]!==l)o[o.length-1]=l;return o;},long=P=>{let L=0;for(let i=1;i<P.length;i++)L+=hyp(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);return L;};
  function done(P,tol){const F=[],{out,up}=join(bits,f=>KIN[f.code]||f.code,2.5);
    const kin=f=>KIN[f.code]||f.code;
    // a line that runs along an edge may have been just outside for both blocks
    for(const s of soft){const f={...s.f,closed:false,v:s.p.map(p=>({x:p[0],y:p[1],z:p[2],t:[]}))},have=whole.filter(w=>kin(w)===kin(f)).concat(out.filter(o=>kin(o.g[0].f)===kin(f)).map(o=>({v:o.p.map(p=>({x:p[0],y:p[1]}))})));if(Eng.cover(f,have,1.5)<.5)out.push({g:[{f:s.f,p:s.p}],p:s.p,closed:false,c:[true,true]});}
    weld(out,kin,10);
    // curbs come as a flow line and a back that share a number: joined ones share it from end to end
    const num=new Map(),R=[],find=k=>{let r=k;while(num.has(r)&&num.get(r)!==r)r=num.get(r);return r;},same=(a,b)=>{a=find(a);b=find(b);if(a!==b)num.set(a,b);};for(const o of out)for(const r of o.g)if(r.f.pair)same(r.f.pair,o.g[0].f.pair||r.f.pair);
    for(const o of out){const f=o.g.reduce((a,r)=>r.p.length>a.p.length?r:a,o.g[0]).f;let D=clean(o.p);const L=long(D);if(D.length<2||L<2)continue;let v=Eng.codeVerts(D,tol);const cl=o.closed||f.closed&&hyp(D[0][0]-D[D.length-1][0],D[0][1]-D[D.length-1][1])<2.6&&v.length>3;if(cl)v=v.slice(0,-1);if(v.length<2)continue;
      const by={};for(const r of o.g)by[r.f.code]=(by[r.f.code]||0)+r.p.length;const code=Object.keys(by).sort((a,b)=>by[b]-by[a])[0];
      R.push({...f,code,v,closed:cl,info:{...f.info,...(f.info&&f.info.len!==undefined?{len:L}:{})}});}
    F.push(...whole,...R);for(const f of F)if(f.pair)f.pair=find(f.pair);
    // a point close to an edge may have been found from both sides
    pts.sort((a,b)=>b.own-a.own||b.q-a.q);const Q=new Map(),key=(i,j)=>i*100003+j,kept=[];for(const f of pts){const r=f.code==='TGS'?Math.min(3,.45*(P.shotGrid||6)):3.5,g=f.grp==='ground'?0:1;let dup=false;const X=Math.floor(f.x/4),Y=Math.floor(f.y/4);for(let a=-1;a<2&&!dup;a++)for(let b=-1;b<2&&!dup;b++)for(const o of Q.get(key(X+a,Y+b))||[])if(o.block!==f.block&&(o.grp==='ground'?0:1)===g&&hyp(o.x-f.x,o.y-f.y)<r){dup=true;break;}
      if(dup||!f.own&&f.code==='TGS')continue;const k=key(X,Y);Q.has(k)?Q.get(k).push(f):Q.set(k,[f]);kept.push(f);}
    F.push(...kept);for(const f of F){delete f.block;delete f.own;}
    const J=join(cbits,k=>k.z,6),K=cont.slice();for(const o of J.out){const D=clean(o.p),len=long(D);if(len<(P.minContour||0))continue;const p=D.map(q=>[q[0],q[1]]);if(o.closed)p.push(p[0].slice());K.push({...o.g[0].f,p:Eng.thin(p,.12),closed:o.closed,len});}
    return{F,K};}
  return{add,done};}
// past some 60 points per sq ft more of them only take time: how many can be passed over, from the density half of the points lie in
function spare(c,by){const b=Eng.bounds(c),nx=Math.ceil((b.x1-b.x0)/8)+1,H=new Map();for(let i=0;i<c.n;i++){const k=Math.floor((c.y[i]-b.y0)/8)*nx+Math.floor((c.x[i]-b.x0)/8);H.set(k,(H.get(k)||0)+1);}const v=[...H.values()].sort((x,y)=>x-y);let s=0,i=0;while(s<c.n/2)s+=v[i++];return Math.max(1,Math.floor(v[i-1]*by/64/60));}
return{blocks,spare,inside,dense,gather};
}
if(typeof module!=='undefined')module.exports=CSTPFine;
