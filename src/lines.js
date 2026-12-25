/* The rest of the city line codes: surface edges, centre lines, things that stand up, steps, rails, water,
   decks, bridges and painted utility marks. H = helpers shared by engine.js. Pure computation, no DOM.
   Every finder returns ordinary features; one that lacks the data it needs returns nothing. */
function CSTPLines(H){
'use strict';
const{Grid,Index,gauss,distTo,components,morph,ring,dpRing,resample,smoothPath,normals,line,sharpen,planeRms,med,quant,clamp,density,strips,findBuildings,ridgeBreaks}=H,hyp=Math.hypot;
const plen=P=>{let s=0;for(let i=1;i<P.length;i++)s+=hyp(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);return s;};
const each=(f,st,fn)=>{const V=f.closed?f.v.concat([f.v[0]]):f.v;for(let i=1;i<V.length;i++){const a=V[i-1],b=V[i],L=hyp(b.x-a.x,b.y-a.y),m=Math.max(1,Math.ceil(L/st));for(let k=i>1?1:0;k<=m;k++)fn(a.x+(b.x-a.x)*k/m,a.y+(b.y-a.y)*k/m,(b.x-a.x)/(L||1),(b.y-a.y)/(L||1),a.z+(b.z-a.z)*k/m);}};
// distance to the nearest of some features
const reach=(b,fs,cs)=>{const g=new Grid(b,cs||1);let any=false;for(const f of fs)each(f,g.cs*.7,(x,y)=>{g.v[g.k(x,y)]=1;any=true;});return any?distTo(g,i=>g.v[i]>0):g.like(1e9);};
const poly=(code,P,z,x)=>({kind:'line',code,closed:true,v:P.map(p=>({x:p[0],y:p[1],z:typeof z==='function'?z(p[0],p[1]):z,t:[]})),...x});
const pca=Q=>{let x=0,y=0;for(const p of Q){x+=p[0];y+=p[1];}x/=Q.length;y/=Q.length;let a=0,d=0,e=0;for(const p of Q){a+=(p[0]-x)**2;d+=(p[1]-y)**2;e+=(p[0]-x)*(p[1]-y);}const t=.5*Math.atan2(2*e,a-d),r=Math.sqrt((a-d)**2/4+e*e);return{x,y,ux:Math.cos(t),uy:Math.sin(t),s:Math.sqrt(Math.max(0,(a+d)/2-r)/Q.length),l:Math.sqrt(((a+d)/2+r)/Q.length)};};

/* outline of the region where g >= L, region on the LEFT; open where it runs off the grid */
function iso(g,L){const nx=g.nx,ny=g.ny,segs=[],at=new Map(),v=g.v;
  for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){const k=j*nx+i,z=[v[k],v[k+1],v[k+nx+1],v[k+nx]],c=(z[0]>=L)+(z[1]>=L)+(z[2]>=L)+(z[3]>=L);if(!c||c===4)continue;
    const e=[],ed=(a,d,id,x0,y0,x1,y1)=>{if((a>=L)!==(d>=L)){const t=clamp((L-a)/(d-a),0,1);e.push([id,x0+(x1-x0)*t,y0+(y1-y0)*t]);}};
    ed(z[0],z[1],2*k,i,j,i+1,j);ed(z[1],z[2],2*(k+1)+1,i+1,j,i+1,j+1);ed(z[3],z[2],2*(k+nx),i,j+1,i+1,j+1);ed(z[0],z[3],2*k+1,i,j,i,j+1);
    if(e.length===2)segs.push([e[0],e[1]]);else{const m=(z[0]+z[1]+z[2]+z[3])/4>=L;for(const[a,d]of(z[0]>=L)===m?[[0,1],[2,3]]:[[0,3],[1,2]])segs.push([e[a],e[d]]);}}
  segs.forEach((s,i)=>{for(const e of s){if(!at.has(e[0]))at.set(e[0],[]);at.get(e[0]).push(i);}});const used=new Uint8Array(segs.length),out=[];
  const grow=(i,q)=>{const P=[];let cur=segs[i][q];for(;;){const n=at.get(cur[0]).find(t=>!used[t]);if(n===undefined)return P;used[n]=1;const s=segs[n];cur=s[0][0]===cur[0]?s[1]:s[0];P.push(cur);}};
  segs.forEach((s,i)=>{if(used[i])return;used[i]=1;const A=grow(i,1),B=grow(i,0).reverse();let P=B.concat([s[0],s[1]],A).map(p=>[g.cx(0)+p[1]*g.cs,g.cy(0)+p[2]*g.cs]);const n=P.length;if(n<3)return;
    let r=0;for(let q=1;q<n;q+=Math.max(1,n>>4)){const a=P[q-1],d=P[q],h=hyp(d[0]-a[0],d[1]-a[1])||1,w=.4*g.cs,X=(a[0]+d[0])/2,Y=(a[1]+d[1])/2,l=[-(d[1]-a[1])/h*w,(d[0]-a[0])/h*w];r+=g.bil(X+l[0],Y+l[1])>g.bil(X-l[0],Y-l[1])?1:-1;}
    if(r<0)P.reverse();out.push({p:P,closed:hyp(P[0][0]-P[n-1][0],P[0][1]-P[n-1][1])<.01});});
  return out;}
const maskGrid=(g,m)=>{const o=g.like();for(let i=0;i<m.length;i++)o.v[i]=m[i]?1:0;return o;};
const opened=(m,g,ft)=>{const r=Math.max(1,Math.round(ft/g.cs));return morph(morph(m,g.nx,g.ny,r,true),g.nx,g.ny,r,false);};
const closed=(m,g,ft)=>{const r=Math.max(1,Math.round(ft/g.cs));return morph(morph(m,g.nx,g.ny,r,false),g.nx,g.ny,r,true);};
// join runs that carry on from each other
function joinRuns(R,gap){for(;;){let b=null;for(let a=0;a<R.length;a++)for(let q=0;q<R.length;q++){if(a===q)continue;const A=R[a],B=R[q],n=A.length,e=A[n-1],e0=A[Math.max(0,n-7)],s=B[0],s1=B[Math.min(B.length-1,6)],g=hyp(s[0]-e[0],s[1]-e[1]);if(g>gap||b&&g>=b.g)continue;
      const h=hyp(e[0]-e0[0],e[1]-e0[1])||1,t=[(e[0]-e0[0])/h,(e[1]-e0[1])/h],k=hyp(s1[0]-s[0],s1[1]-s[1])||1,u=[(s1[0]-s[0])/k,(s1[1]-s[1])/k];if(t[0]*u[0]+t[1]*u[1]<.88||(s[0]-e[0])*t[0]+(s[1]-e[1])*t[1]<-1||Math.abs((s[0]-e[0])*t[1]-(s[1]-e[1])*t[0])>.8+(g>40?4+.02*(g-40):.1*g))continue;b={a,q,g};}
    if(!b)return R;R[b.a]=R[b.a].concat(R[b.q]);R.splice(b.q,1);}}

/* ---------- what the ground is made of ---------- */
const ASPH=1,CONC=2,BRCK=3,GRAV=4,SOFT=5,SOIL=6;
function materials(c,b,S,P){
  let rgb=null;if(c.rgb){const v=[];for(let i=0;i<S.ids.length;i+=Math.max(1,S.ids.length/4000|0)){const p=S.ids[i]*3;v.push(c.rgb[p]+c.rgb[p+1]+c.rgb[p+2]);}if(quant(v,.95)-quant(v,.05)>40)rgb=c.rgb;}
  const s=[];for(let i=0;i<S.ids.length;i+=Math.max(1,S.ids.length/20000|0)){const p=S.ids[i];if(!c.NR||c.NR[p]<=1)s.push(c.I?c.I[p]:0);}
  if(s.length<200)return null;const i0=quant(s,.01),i1=quant(s,.99),hasI=i1-i0>8;if(!rgb&&!hasI)return null;
  const ik=hasI?1/(i1-i0):0,val=p=>rgb?[rgb[p*3]/255,rgb[p*3+1]/255,rgb[p*3+2]/255]:[clamp((c.I[p]-i0)*ik,-.2,1.3)],nc=rgb?3:1;
  const g=new Grid(b,clamp(1.15*S.gs,.5,2)),n=g.v.length,w=new Float32Array(n),sum=Array.from({length:nc},()=>new Float32Array(n)),rough=new Float32Array(n);
  for(const p of S.ids){if(c.NR&&c.NR[p]>1)continue;const k=g.k(c.x[p],c.y[p]),v=val(p);for(let q=0;q<nc;q++)sum[q][k]+=v[q];w[k]++;rough[k]+=Math.abs(c.z[p]-S.dem.bil(c.x[p],c.y[p]));}
  const M=new Uint8Array(n);let c1,c2;
  // average with the neighbours that have points
  const cell=(k,q)=>{let z=0,m=0;const i=k%g.nx,j=(k/g.nx)|0;for(let a=-1;a<=1;a++)for(let d=-1;d<=1;d++){const I=i+d,J=j+a;if(I<0||J<0||I>=g.nx||J>=g.ny)continue;const o=J*g.nx+I,f=a||d?.35:1;z+=f*sum[q][o];m+=f*w[o];}return m?z/m:NaN;};
  const otsu=(v,cuts)=>{const N=48,h=new Float64Array(N),lo=quant(v,.005),hi=quant(v,.995),k=N/((hi-lo)||1);for(const x of v)h[clamp(Math.floor((x-lo)*k),0,N-1)]++;const W=[0],T=[0];for(let i=0;i<N;i++){W.push(W[i]+h[i]);T.push(T[i]+h[i]*i);}const sc=(a,d)=>W[d]>W[a]?(T[d]-T[a])**2/(W[d]-W[a]):0;let bs=-1,r=[];
    if(cuts===1){for(let i=1;i<N;i++){const s=sc(0,i)+sc(i,N);if(s>bs){bs=s;r=[i];}}}else for(let i=1;i<N-1;i++)for(let j=i+1;j<N;j++){const s=sc(0,i)+sc(i,j)+sc(j,N);if(s>bs){bs=s;r=[i,j];}}return r.map(i=>lo+i/k);};
  if(rgb){const L=new Float32Array(n).fill(NaN),gray=[];
    for(let k=0;k<n;k++){if(!w[k])continue;const r=cell(k,0),e=cell(k,1),u=cell(k,2),t=r+e+u+1e-6,x=(2*e-r-u)/t,wm=(r-u)/t;L[k]=t/3;if(x>.055)M[k]=SOFT;else if(wm>.17&&r>e*1.25&&t/3>.31)M[k]=BRCK;else if(wm>.075)M[k]=t/3<.42?SOIL:GRAV;else{M[k]=9;gray.push(t/3);}}
    c1=.47;if(gray.length>100){const t=otsu(gray,1)[0],a=med(gray.filter(v=>v<t)),d=med(gray.filter(v=>v>=t));if(d-a>.13)c1=t;}for(let k=0;k<n;k++)if(M[k]===9)M[k]=L[k]<c1?ASPH:CONC;}
  else{const v=[],V=new Float32Array(n).fill(NaN);for(let k=0;k<n;k++)if(w[k]){V[k]=cell(k,0);v.push(V[k]);}
    [c1,c2]=otsu(v,2);const a=med(v.filter(x=>x<c1)),m=med(v.filter(x=>x>=c1&&x<c2)),d=med(v.filter(x=>x>=c2));if(d-a<.2)return null;c1=(a+m)/2;c2=(m+d)/2;
    for(let k=0;k<n;k++)if(w[k])M[k]=V[k]<c1?ASPH:V[k]<c2?CONC:SOFT;}
  // lone odd cells follow their neighbours
  for(let it=0;it<2;it++){const o=M.slice(),ct=new Uint8Array(8);for(let j=1;j<g.ny-1;j++)for(let i=1;i<g.nx-1;i++){const k=j*g.nx+i;if(!o[k])continue;ct.fill(0);for(let a=-1;a<=1;a++)for(let d=-1;d<=1;d++)ct[o[k+a*g.nx+d]]++;let m=o[k];if(ct[m]<=3)for(let q=1;q<7;q++)if(ct[q]>ct[m]&&ct[q]>=4)m=q;M[k]=m;}}
  // small holes (single missed cells) are filled from around; larger ones stay unknown
  const N=M.slice(),st=[];for(let k=0;k<n;k++)if(N[k])st.push(k);const dist=new Float32Array(n);for(let h=0;h<st.length;h++){const k=st[h],i=k%g.nx,j=(k/g.nx)|0;for(const[a,d]of[[1,0],[-1,0],[0,1],[0,-1]]){const I=i+a,J=j+d;if(I<0||J<0||I>=g.nx||J>=g.ny)continue;const o=J*g.nx+I;if(!N[o]){N[o]=N[k];dist[o]=dist[k]+1;st.push(o);}}}
  for(let k=0;k<n;k++)if(!M[k]&&dist[k]<=1.5)M[k]=N[k];
  return{g,M,N,dist,val,nc,rgb:!!rgb,c1,at:(x,y)=>N[g.k(x,y)]};}
/* slide an outline onto the exact place where the points change from one material to the other */
function refine(c,S,X,D,ds){const N=normals(D),h=clamp(1.6*S.gs,.6,2.5),W=clamp(2.2*S.gs,1,2.6),nc=X.nc,sh=D.map((p,i)=>{const pt=[];S.idx.each(p[0],p[1],W+h,q=>{const dx=c.x[q]-p[0],dy=c.y[q]-p[1],u=dx*N[i][0]+dy*N[i][1];if(Math.abs(u)<=W&&Math.abs(dx*N[i][1]-dy*N[i][0])<=h&&(!c.NR||c.NR[q]<=1))pt.push([u,X.val(q)]);});
    const a=pt.filter(q=>q[0]>.3*W),b=pt.filter(q=>q[0]<-.3*W);if(a.length<3||b.length<3)return NaN;const A=[],B=[];let dd=0;for(let q=0;q<nc;q++){A[q]=med(a.map(o=>o[1][q]));B[q]=med(b.map(o=>o[1][q]));dd+=(A[q]-B[q])**2;}if(dd<.0036)return NaN;
    const O=pt.map(o=>{let t=0;for(let q=0;q<nc;q++)t+=(o[1][q]-(A[q]+B[q])/2)*(A[q]-B[q]);return[o[0],t>0?1:0];}).sort((x,y)=>x[0]-y[0]);let bad=0;for(const o of O)if(!o[1])bad++;let m=bad,s0=0,s1=0;for(let k=0;k<O.length;k++){bad+=O[k][1]?1:-1;if(bad<m){m=bad;s0=s1=k+1;}else if(bad===m)s1=k+1;}
    if(m>.25*O.length)return NaN;const at=k=>k<=0?O[0][0]:k>=O.length?O[O.length-1][0]:(O[k-1][0]+O[k][0])/2;return(at(s0)+at(s1))/2;});
  const R=Math.max(2,Math.round(2.5/ds));return D.map((p,i)=>{const w=sh.slice(Math.max(0,i-R),i+R+1).filter(v=>v===v),d=w.length>2?med(w):0;return[p[0]+N[i][0]*d,p[1]+N[i][1]*d];});}

/* ---------- pavement, driveway, walk, gravel, brick, garden and water edges ---------- */
function surfaces(c,b,S,P,X,F){const g=X.g,nx=g.nx,ny=g.ny,out=[],a1=g.cs*g.cs,R=new Uint8Array(nx*ny),reg=[null];   // R: region id; reg[id]={type,mat}
  const curb=reach(b,F.filter(f=>f.code==='RCFL'),1),stop=reach(b,F.filter(f=>f.grp==='wall'||f.grp==='building'),1),bm=S.bmask;
  const ids=[];const add=(k,type,mat)=>{const q=ids.length+1;ids.push({type,mat,k});return q;},R2=new Int32Array(nx*ny);
  for(const mat of[ASPH,CONC,BRCK,GRAV,SOIL]){let m=new Uint8Array(nx*ny);for(let k=0;k<m.length;k++)if(X.M[k]===mat&&!(bm&&bm.at(g.cx(k%nx),g.cy((k/nx)|0))))m[k]=1;
    // a road stays one piece under a stray car or a paint line
    m=closed(m,g,1);for(let k=0;k<m.length;k++)if(R2[k])m[k]=0;
    if(mat===SOIL){for(const q of components(opened(m,g,1),nx,ny).out)if(q.length*a1>=40&&q.length*a1<4000){const id=add(q,'garden',mat);for(const k of q)R2[k]=id;}continue;}
    const wide=opened(m,g,4.4),big=opened(m,g,10.5),wd=morph(wide,nx,ny,Math.max(1,Math.round(1/g.cs)),false),thin=m.map((v,k)=>v&&!wd[k]?1:0);
    const hasBig=new Uint8Array(nx*ny);{const s=[];for(let k=0;k<big.length;k++)if(big[k]){hasBig[k]=1;s.push(k);}let lim=Math.round(2.5/g.cs);let f=s;while(lim--&&f.length){const n2=[];for(const k of f)for(const o of[k-1,k+1,k-nx,k+nx])if(o>=0&&o<wide.length&&wide[o]&&!hasBig[o]){hasBig[o]=1;n2.push(o);}f=n2;}}
    for(const q of components(hasBig,nx,ny).out)if(q.length*a1>=900){const id=add(q,'road',mat);for(const k of q)R2[k]=id;}
    for(const q of components(wide.map((v,k)=>v&&!R2[k]?1:0),nx,ny).out){const A=q.length*a1;if(A<90)continue;const e=pca(q.map(k=>[g.cx(k%nx),g.cy((k/nx)|0)])),L=e.l*Math.sqrt(12),w=A/L;const id=add(q,L>140&&w>8||A>4000?'road':'drive',mat);for(const k of q)R2[k]=id;}
    if(mat===ASPH)continue;
    // between dark pavement and bright grass every cell of the seam averages out to "concrete": such slivers are not walks
    let tm=thin.map((v,k)=>v&&!R2[k]?1:0);const er=Math.round(1.1/g.cs);if(er>=1&&g.cs<.8)tm=opened(tm,g,1.1);
    for(const q of components(tm,nx,ny).out){const A=q.length*a1;if(A<60)continue;let pe=0;for(const k of q)pe+=!tm[k-1]+!tm[k+1]+!tm[k-nx]+!tm[k+nx];if(2*A/(pe*g.cs*.85)<Math.max(2.4,1.7*g.cs))continue;const e=pca(q.map(k=>[g.cx(k%nx),g.cy((k/nx)|0)])),L=e.l*Math.sqrt(12);if(L<18||L*L<5*A)continue;const id=add(q,mat===GRAV?'drive':'walk',mat);for(const k of q)R2[k]=id;}}
  const hi=[0,1,2,3].map(r=>distTo(g,k=>R2[k]>0&&({road:3,drive:2,walk:1,garden:0})[ids[R2[k]-1].type]>r)),laid=new Grid(b,.5);
  const rank={road:3,drive:2,walk:1,garden:0},CODE={road:{1:'RBIT',2:'RCED',3:'RBRK',4:'RGED'},drive:{1:'RDRA',2:'RDRC',3:'RDRB',4:'RDRG'},walk:{2:'RWLK',3:'RWBK'},garden:{6:'TGDN'}},ds=Math.max(.7,.6*g.cs);
  ids.forEach((r,q)=>{let x0=nx,x1=0,y0=ny,y1=0;for(const k of r.k){const i=k%nx,j=(k/nx)|0;if(i<x0)x0=i;if(i>x1)x1=i;if(j<y0)y0=j;if(j>y1)y1=j;}
    const pad=5,sb={x0:g.x0+(x0-pad)*g.cs,y0:g.y0+(y0-pad)*g.cs,x1:g.x0+(x1+pad)*g.cs,y1:g.y0+(y1+pad)*g.cs},s=new Grid(sb,g.cs);for(const k of r.k)s.v[(((k/nx)|0)-y0+pad)*s.nx+k%nx-x0+pad]=1;
    let runs=[];const loopsIn=iso(gauss(s,.75*g.cs),.5).sort((p,q)=>q.p.length-p.p.length);for(const o of loopsIn){if(plen(o.p)<(r.type==='road'?14:10))continue;let D=smoothPath(resample(o.p,ds),1.2*g.cs,ds,[0,1]);D=smoothPath(refine(c,S,X,D,ds),g.cs,ds,[0,1]);const N=normals(D);
      // an edge counts only where the ground on the far side was seen, and it is not already a curb, wall or a higher ranking edge
      const ok=D.map((p,i)=>{const x=p[0]-N[i][0]*1.6*g.cs,y=p[1]-N[i][1]*1.6*g.cs;if(x<b.x0+1||y<b.y0+1||x>b.x1-1||y>b.y1-1)return false;const k=g.k(x,y);if(X.dist[k]>1.5||stop.at(p[0],p[1])<1.5||curb.at(p[0],p[1])<(r.type==='walk'?1.1:3))return false;if(hi[rank[r.type]].at(p[0],p[1])<1.7*g.cs+(r.type==='walk'?1.2:.6)||laid.at(p[0],p[1])===q+1)return false;const o=R2[k];if(r.type==='road'&&o&&ids[o-1].type==='drive'&&ids[o-1].mat===r.mat)return false;return!(o&&o!==q+1&&rank[ids[o-1].type]>=rank[r.type]&&(rank[ids[o-1].type]>rank[r.type]||o<q+1));});
      if(o.closed&&ok.every(v=>v)&&r.type==='garden'){runs.push(Object.assign(D,{cl:true}));continue;}
      if(o.closed){const z=ok.indexOf(false);if(z>0){D=D.slice(z).concat(D.slice(1,z+1));ok.push(...ok.splice(0,z).slice(1),false);}}
      let i=0;while(i<D.length){if(!ok[i]){i++;continue;}let e=i;while(e+1<D.length&&ok[e+1])e++;if((e-i)*ds>=4)runs.push(D.slice(i,e+1));i=e+1;}
      D.forEach((p,i)=>{if(ok[i])for(let a=-1;a<=1;a++)for(let d=-1;d<=1;d++)laid.v[laid.k(p[0]+a*.5,p[1]+d*.5)]=q+1;});}
    const loops=runs.filter(D=>D.cl);runs=joinRuns(runs.filter(D=>!D.cl),r.type==='road'?P.bridge:12);
    const code=CODE[r.type][r.mat];if(!code)return;const min=r.type==='road'?15:r.type==='garden'?8:12,p2={...P,tol:Math.max(P.tol*1.5,.2*g.cs+.1),ztol:P.ztol*1.5};
    for(const D0 of loops.concat(runs)){let D=D0;const L=plen(D);if(L<min)continue;D=resample(D,1).map(p=>[p[0],p[1],S.dem.bil(p[0],p[1])]);const cl=loops.some(o=>o===D0);if(!cl)D=unhook(unhook(D).reverse()).reverse();D=squareUp(smoothPath(D,1.5,1,[2]));if(D.length<5)continue;
      const f=line(code,D,p2,{grp:'surface',q:r.type!=='road'&&S.dens<2?.2+.25*clamp((L-30)/80,0,1):clamp((X.rgb?.55:.42)+(S.dens>4?.2:0)+.15*clamp((L-15)/60,0,1),.1,.92),info:{len:L},side:1,region:q+1,type:r.type,mat:r.mat});if(cl){f.closed=true;f.v.pop();for(const v of f.v)v.t=[];}out.push(f);}});
  // a walk poured against the curb is an outwalk
  const boc=reach(b,F.filter(f=>f.code==='RBCB'&&f.info.road>.5&&f.info.len>30),.5);ids.forEach((r,q)=>{if(r.type!=='walk')return;let n=0;const E=r.k.filter(k=>boc.at(g.cx(k%nx),g.cy((k/nx)|0))<2.2+.5*g.cs).length;n=E*g.cs;const e=out.filter(f=>f.region===q+1),L=e.reduce((s,f)=>s+f.info.len,0);if(n*g.cs>1.2*L&&L)for(const f of e)f.code='RMONO';});
  return{out,R:R2,ids};}

/* ---------- lines halfway between two facing edges: road centre lines, walk centre lines ---------- */
function middles(b,E,w0,w1,min,ok){const hit=new Map(),cs=4,key=(x,y)=>Math.floor(x/cs)*100003+Math.floor(y/cs),st=[];
  for(const f of E)each(f,1.5,(x,y,ux,uy)=>{const s=f.side,o={x,y,nx:-uy*s,ny:ux*s,f};const k=key(x,y);if(!hit.has(k))hit.set(k,[]);hit.get(k).push(o);});
  const used=new Grid(b,1),out=[];let tick=100;
  for(const f of E.slice().sort((p,q)=>q.info.len-p.info.len)){const S=[];each(f,2,(x,y,ux,uy)=>{const nX=-uy*f.side,nY=ux*f.side;let r=null;
      for(let d=w0*.8;d<=w1&&!r;d+=1.5){const X=x+nX*d,Y=y+nY*d;for(let a=-1;a<=1;a++)for(let e=-1;e<=1;e++)for(const o of hit.get(key(X+a*cs,Y+e*cs))||[]){const s=(o.x-x)*nX+(o.y-y)*nY,t=Math.abs((o.x-x)*nY-(o.y-y)*nX);if(s<w0||s>w1||t>1||s>d+2)continue;if(!r||s<r.w)r={w:s,face:o.nx*nX+o.ny*nY};}}
      const m=r&&r.face<-.88?[x+nX*r.w/2,y+nY*r.w/2,r.w]:null;S.push(m&&ok(m[0],m[1])&&!(used.at(m[0],m[1])&&tick-used.at(m[0],m[1])>w0+6)?m:null);tick++;if(S[S.length-1]){const R=Math.max(2,w0*.9);for(let a=-R;a<=R;a++)for(let d=-R;d<=R;d++){const k=used.k(m[0]+a,m[1]+d);if(!used.v[k])used.v[k]=tick;}}});tick+=1000;
    const runs=[];let cur=[];const flush=()=>{// only where the width holds steady: a parking apron or a side street would pull the line off centre
      if(cur.length>4){const w=med(cur.map(p=>p[2]));let r=[];for(const p of cur.concat([null])){if(p&&Math.abs(p[2]-w)<=Math.max(1,.12*w)){r.push(p);continue;}if(r.length>4)runs.push(r);r=[];}}cur=[];};
    let miss=0;for(const m of S){if(!m){if(++miss>4)flush();continue;}const l=cur[cur.length-1];if(l&&(hyp(m[0]-l[0],m[1]-l[1])>3.5+3*miss||Math.abs(m[2]-l[2])>2.5+miss))flush();cur.push(m);miss=0;}flush();
    out.push(...runs);}
  const L=joinRuns(out,w0>8?150:40).filter(r=>plen(r)>=min).sort((p,q)=>plen(q)-plen(p)),keep=[];
  for(const r of L)if(!keep.some(k=>r.filter(p=>k.some((q,i)=>{if(!i)return false;const a=k[i-1],dx=q[0]-a[0],dy=q[1]-a[1],t=clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1),0,1);return hyp(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)<w0+3;})).length>.5*r.length))keep.push(r);
  return keep;}

/* ---------- things that stand up: fence, guard rail, hand rail, hedge, brush ---------- */
function standing(c,b,S,P,X,F,skip,note){const hg=S.hg,ids=[];for(const i of S.up)if(hg[i]>.8&&hg[i]<11&&!S.roof[i]&&!skip[i])ids.push(i);if(ids.length<30)return[];
  const dU=density(c,b,ids),out=[],away=reach(b,F.filter(f=>f.grp==='wall'),1),fac=reach(b,F.filter(f=>f.info&&f.info.facade),1),steps=reach(b,F.filter(f=>f.code==='RSTP'),1),road=reach(b,F.filter(f=>f.code==='RCFL'||f.type==='road'),1);
  const near=(x,y)=>S.nb&&S.nb.at(x,y)<1.6||fac.at(x,y)<1.6||away.at(x,y)<1.3&&steps.at(x,y)>5;
  const paved=(x,y)=>X&&[ASPH].includes(X.at(x,y)),taken=new Uint8Array(c.n);
  if(dU>2.5){const g=new Grid(b,clamp(1.3/Math.sqrt(dU),.35,.7)),top=g.like(0),n=new Uint16Array(g.v.length),m=new Uint8Array(g.v.length);for(const i of ids){const k=g.k(c.x[i],c.y[i]);n[k]++;if(hg[i]>top.v[k])top.v[k]=hg[i];}
    for(let k=0;k<m.length;k++)if(n[k]>=2&&top.v[k]>1.4&&!near(g.cx(k%g.nx),g.cy((k/g.nx)|0)))m[k]=1;
    const I=new Index(c,b,1,ids),seg=[];
    for(const s of strips(g,m,{win:Math.round(3/g.cs),half:1,sd:.75,gap:Math.ceil(2.2/g.cs),min:4})){const[p,q]=s.p,L=hyp(q[0]-p[0],q[1]-p[1]),ux=(q[0]-p[0])/L,uy=(q[1]-p[1])/L,h=[],off=[];let side=0;const seen=new Set(),bin=new Map();
      for(let t=0;t<=L;t+=1)I.each(p[0]+ux*t,p[1]+uy*t,2.6,i=>{if(seen.has(i))return;seen.add(i);const o=(c.x[i]-p[0])*uy-(c.y[i]-p[1])*ux;if(Math.abs(o)<.55){h.push(hg[i]);off.push(o);const k=Math.floor(((c.x[i]-p[0])*ux+(c.y[i]-p[1])*uy)/1.5);bin.set(k,Math.max(bin.get(k)||0,hg[i]));}else if(Math.abs(o)>.9)side++;});
      if(h.length<12||side>.5*h.length)continue;const T=[...bin.values()],Ht=quant(T,.8),even=quant(T,.8)-quant(T,.25),low=h.filter(v=>v<.45*Ht).length/h.length;if(even>1.3||bin.size<.7*L/1.5)continue;
      const X0=(p[0]+q[0])/2,Y0=(p[1]+q[1])/2,rd=road.at(X0,Y0);let code=null;
      if(Ht>2.2&&Ht<3.9&&steps.at(X0,Y0)<6&&L<60)code='BHR';else if(Ht>1.8&&Ht<3.3&&low<.24&&rd<16&&L>=15)code='RGR';else if(Ht>=2.4&&Ht<10.8)code='TFNC';if(!code||code!=='BHR'&&L<9)continue;
      const w=med(off.map(o=>Math.abs(o-med(off))));if(w>.3)continue;for(const i of seen){const o=(c.x[i]-p[0])*uy-(c.y[i]-p[1])*ux;if(Math.abs(o)<.8)taken[i]=1;}const o0=med(off);
      seg.push({code,h:Ht,p:[[p[0]+uy*o0,p[1]-ux*o0],[q[0]+uy*o0,q[1]-ux*o0]],L});}
    // runs that meet at a corner or carry on are one fence
    for(const code of['TFNC','RGR','BHR']){const R=seg.filter(s=>s.code===code).map(s=>({P:s.p.slice(),h:s.h,L:s.L}));for(;;){let bst=null;for(let a=0;a<R.length;a++)for(let q=a+1;q<R.length;q++)for(const ea of[0,1])for(const eb of[0,1]){const A=R[a].P,B=R[q].P,pa=ea?A[A.length-1]:A[0],pb=eb?B[B.length-1]:B[0],d=hyp(pa[0]-pb[0],pa[1]-pb[1]);
            const a2=ea?A[A.length-2]:A[1],b2=eb?B[B.length-2]:B[1],u=[pa[0]-a2[0],pa[1]-a2[1]],v=[b2[0]-pb[0],b2[1]-pb[1]],cs=(u[0]*v[0]+u[1]*v[1])/((hyp(...u)*hyp(...v))||1),lim=cs>.985?9:3;if(d<lim&&Math.abs(R[a].h-R[q].h)<1.5&&(!bst||d<bst.d))bst={a,q,ea,eb,d,cs};}
        if(!bst)break;const A=bst.ea?R[bst.a].P:R[bst.a].P.slice().reverse(),B=bst.eb?R[bst.q].P.slice().reverse():R[bst.q].P;let J;const n=A.length;if(bst.cs<.97){const p=A[n-2],q=A[n-1],r=B[0],s=B[1],d1=[q[0]-p[0],q[1]-p[1]],d2=[s[0]-r[0],s[1]-r[1]],cr=d1[0]*d2[1]-d1[1]*d2[0],t=((r[0]-p[0])*d2[1]-(r[1]-p[1])*d2[0])/cr;J=A.slice(0,-1).concat([[p[0]+t*d1[0],p[1]+t*d1[1]]],B.slice(1));}else J=A.slice(0,-1).concat(B.slice(1));
        R[bst.a]={P:J.length>1?J:A.concat(B),h:(R[bst.a].h*R[bst.a].L+R[bst.q].h*R[bst.q].L)/(R[bst.a].L+R[bst.q].L),L:R[bst.a].L+R[bst.q].L};R.splice(bst.q,1);}
      for(const r of R)out.push({kind:'line',code,closed:false,v:r.P.map(p=>({x:p[0],y:p[1],z:S.dem.bil(p[0],p[1]),t:[]})),grp:'fence',q:clamp(.45+.3*clamp(r.L/50,0,1),.1,.9),info:{len:r.L,h:r.h}});}}
  // what is left and has body: hedges (long, even) and brush (everything else)
  const g=new Grid(b,clamp(1.8/Math.sqrt(dU),1,2.5)),m=new Uint8Array(g.v.length),top=g.like(0),tall=new Uint8Array(g.v.length),n=new Uint16Array(g.v.length),mr=new Uint16Array(g.v.length);
  for(const i of S.up)if(hg[i]>11&&!skip[i])tall[g.k(c.x[i],c.y[i])]=1;for(const i of ids){if(taken[i])continue;const k=g.k(c.x[i],c.y[i]);n[k]++;if(c.NR&&c.NR[i]>1)mr[k]++;if(hg[i]>top.v[k])top.v[k]=hg[i];}
  const tl=morph(tall,g.nx,g.ny,1,false);for(let k=0;k<m.length;k++)if(n[k]>=Math.max(2,.3*dU*g.cs*g.cs)&&top.v[k]>1.4&&!tl[k]&&!near(g.cx(k%g.nx),g.cy((k/g.nx)|0)))m[k]=1;
  const mm=closed(m,g,g.cs);
  for(const q of components(mm,g.nx,g.ny).out){const A=q.length*g.cs*g.cs;if(A<20||q.length<6)continue;const Q=q.map(k=>[g.cx(k%g.nx),g.cy((k/g.nx)|0)]),e=pca(Q),L=e.l*Math.sqrt(12),W=A/L,T=q.map(k=>top.v[k]).filter(v=>v>0),Ht=quant(T,.85),hard=X?Q.filter(p=>paved(p[0],p[1])).length/Q.length:0;if(T.length<.5*q.length||hard>.4)continue;
    if(L>=12&&L/W>=3.2&&W<8.5&&Ht<10.5&&quant(T,.85)-quant(T,.3)<1.6){// centre of the hedge, following it round gentle bends
      const st=Math.max(4,2*g.cs),bins=new Map();for(const p of Q){const s=(p[0]-e.x)*e.ux+(p[1]-e.y)*e.uy,t=-(p[0]-e.x)*e.uy+(p[1]-e.y)*e.ux,k=Math.round(s/st);if(!bins.has(k))bins.set(k,[]);bins.get(k).push([s,t]);}
      let D=[...bins.entries()].sort((x,y)=>x[0]-y[0]).map(([,v])=>[med(v.map(o=>o[0])),v.reduce((s,o)=>s+o[1],0)/v.length]);if(D.length<3)continue;D=D.map(([s,t])=>[e.x+s*e.ux-t*e.uy,e.y+s*e.uy+t*e.ux]);D=smoothPath(resample(D,1),4,1,[0,1]).map(p=>[p[0],p[1],S.dem.bil(p[0],p[1])]);if(D.length<6)continue;
      const air=dU<=2.5&&W<=1.7*g.cs;out.push(line(air?'TFNC':'THDG',D,{...P,tol:.6,ztol:.3},{grp:air?'fence':'plant',q:clamp((air?.2:dU>4?.55:.24)+.15*clamp(L/60,0,1),.1,.85),info:{len:L,h:Ht,w:W}}));continue;}
    if(A<170||W<7||opened(maskOf(g,q),g,3).every(v=>!v))continue;
    const s=maskGrid(g,maskOf(g,q));for(const o of iso(gauss(s,g.cs),.5)){if(!o.closed||plen(o.p)<35)continue;out.push(loop('TBSH',o.p,S,2,1,{grp:'plant',q:clamp((dU>4?.45:.2)+.1*clamp(A/2000,0,1),.1,.8),info:{area:A,h:Ht}}));}}
  return out;}
const maskOf=(g,q)=>{const m=new Uint8Array(g.nx*g.ny);for(const k of q)m[k]=1;return m;};
// drop the last few feet of a line where it curls away at a joint with another surface
function unhook(D){const n=D.length;if(n<16)return D;const e=pca(D.slice(n-13,n-4).map(p=>[p[0],p[1]]));if(e.s>.12)return D;let k=n;for(let i=n-1;i>=n-4;i--)if(Math.abs((D[i][0]-e.x)*e.uy-(D[i][1]-e.y)*e.ux)>.18)k=i;return D.slice(0,k);}
// a square corner that smoothing rounded off: run the two long sides on to where they meet
function squareUp(D){const n=D.length,ix=[0];{const keep=new Uint8Array(n);keep[n-1]=1;const st=[[0,n-1]];while(st.length){const[i,j]=st.pop(),p=D[i],q=D[j],h=hyp(q[0]-p[0],q[1]-p[1]);let w=.3,k=-1;for(let t=i+1;t<j;t++){const e=h<1e-6?hyp(D[t][0]-p[0],D[t][1]-p[1]):Math.abs((D[t][0]-p[0])*(q[1]-p[1])-(D[t][1]-p[1])*(q[0]-p[0]))/h;if(e>w){w=e;k=t;}}if(k>0){keep[k]=1;st.push([i,k],[k,j]);}}for(let i=1;i<n;i++)if(keep[i])ix.push(i);}
  const len=i=>hyp(D[ix[i+1]][0]-D[ix[i]][0],D[ix[i+1]][1]-D[ix[i]][1]),out=[],m=ix.length;let from=0;
  for(let i=0;i<m-2;i++){if(len(i)<5)continue;let j=i+1,s=0;while(j<m-1&&len(j)<5&&s<=6)s+=len(j++);if(j>=m-1||s>6)continue;const A=D[ix[i]],B=D[ix[i+1]],P=D[ix[j]],Q=D[ix[j+1]],u=[B[0]-A[0],B[1]-A[1]],v=[Q[0]-P[0],Q[1]-P[1]],cr=u[0]*v[1]-u[1]*v[0],an=Math.abs(Math.atan2(cr,u[0]*v[0]+u[1]*v[1]));if(an<.9||an>2.3)continue;
    // side directions from the straight middles, clear of the rounding
    const fit=(a,b)=>{const e=pca(D.slice(a,b+1).map(p=>[p[0],p[1]]));return[e.x,e.y,e.ux,e.uy];},a=fit(ix[i],Math.max(ix[i]+2,ix[i+1]-2)),b=fit(Math.min(ix[j+1]-2,ix[j]+2),ix[j+1]),c=a[2]*b[3]-a[3]*b[2];if(Math.abs(c)<.5)continue;const t=((b[0]-a[0])*b[3]-(b[1]-a[1])*b[2])/c,X=a[0]+t*a[2],Y=a[1]+t*a[3];if(hyp(X-B[0],Y-B[1])>3||hyp(X-P[0],Y-P[1])>3)continue;
    const c0=Math.max(from,ix[i+1]-2),c1=Math.min(n-1,ix[j]+2);out.push(...D.slice(from,c0+1),[X,Y,B[2]]);from=c1;}
  return out.concat(D.slice(from));}
function loop(code,p,S,sm,tol,x){let D=resample(p,1);const n=D.length,w=Math.min(20,n>>1);D=smoothPath(D.slice(-w-1,-1).concat(D,D.slice(1,w+1)),sm,1,[0,1]).slice(w,w+n);const Q=dpRing(D.slice(0,-1),tol);return poly(code,Q,(a,b)=>S.dem.bil(a,b),x);}

/* ---------- edge of the woods ---------- */
function treeLine(c,b,S,P,F,skip){const g=new Grid(b,3),m=new Uint8Array(g.v.length);for(const i of S.up)if(S.hg[i]>8&&!S.roof[i]&&!skip[i])m[g.k(c.x[i],c.y[i])]=1;const T=F.filter(f=>f.grp==='tree'),out=[],mm=opened(closed(m,g,3),g,6);
  for(const q of components(mm,g.nx,g.ny).out){if(q.length*9<6500)continue;const k=maskOf(g,q);if(T.filter(t=>k[g.k(t.x,t.y)]).length<7)continue;const homes=F.some(f=>f.grp==='building'&&f.v.some(v=>k[g.k(v.x,v.y)]));for(const o of iso(gauss(maskGrid(g,k),4),.5)){const L=plen(o.p);if(L<250)continue;const x={grp:'plant',q:homes?.2:.5,info:{len:L,area:q.length*9}};if(o.closed)out.push(loop('TRL',o.p,S,6,2.5,x));else out.push(line('TRL',smoothPath(resample(o.p,1),6,1,[0,1]).map(p=>[p[0],p[1],S.dem.bil(p[0],p[1])]),{...P,tol:2.5,ztol:1,maxShot:80},x));}}
  return out;}

/* ---------- steps: three or more even risers in a row ---------- */
function steps(c,b,S,P){if(S.dens<8)return[];const g=new Grid(b,1),m=new Uint8Array(g.v.length),z=S.dem,GX=g.like(),GY=g.like(),out=[];
  let s=g.like();for(let j=0;j<g.ny;j++)for(let i=0;i<g.nx;i++)s.v[j*g.nx+i]=z.bil(g.cx(i),g.cy(j));s=gauss(s,1.1);
  for(let j=1;j<g.ny-1;j++)for(let i=1;i<g.nx-1;i++){const k=j*g.nx+i;GX.v[k]=(s.v[k+1]-s.v[k-1])/2;GY.v[k]=(s.v[k+g.nx]-s.v[k-g.nx])/2;const h=hyp(GX.v[k],GY.v[k]);if(h>.25&&h<1.1){const q=[];S.idx.each(g.cx(i),g.cy(j),1.3,p=>q.push(p));if(q.length>9&&planeRms(c,q)>.075)m[k]=1;}}
  const all=[];for(let i=0;i<c.n;i++)if(c.C[i]!==7&&c.C[i]!==18&&c.z[i]<z.bil(c.x[i],c.y[i])+1.2&&m[g.k(c.x[i],c.y[i])])all.push(i);if(all.length<50)return out;const I=new Index(c,b,2,all);
  for(const q of components(m,g.nx,g.ny).out){if(q.length<6||q.length>900)continue;let gx=0,gy=0,t=0,X=0,Y=0;for(const k of q){gx+=GX.v[k];gy+=GY.v[k];t+=hyp(GX.v[k],GY.v[k]);X+=g.cx(k%g.nx);Y+=g.cy((k/g.nx)|0);}const h=hyp(gx,gy);if(h<.85*t)continue;X/=q.length;Y/=q.length;const ux=gx/h,uy=gy/h,k=maskOf(g,q),A=[];
    let r=0;for(const w of q)r=Math.max(r,hyp(g.cx(w%g.nx)-X,g.cy((w/g.nx)|0)-Y));I.each(X,Y,r+2,p=>{const x=c.x[p]-X,y=c.y[p]-Y;if(k[g.k(c.x[p],c.y[p])])A.push([x*ux+y*uy,-x*uy+y*ux,c.z[p]]);});if(A.length<60)continue;
    const t0=quant(A.map(a=>a[1]),.03),t1=quant(A.map(a=>a[1]),.97);if(t1-t0<2)continue;
    const s0=Math.min(...bin1(A,-1)),s1=Math.max(...bin1(A,1)),nb=Math.floor((s1-s0)/.1),B=Array.from({length:nb+1},()=>[]);for(const a of A)if(a[1]>t0+.3&&a[1]<t1-.3)B[Math.floor((a[0]-s0)/.1)].push(a[2]);const Z=B.map(v=>v.length>1?med(v):NaN);
    const J=Z.map((_,i)=>{const lo=Z.slice(Math.max(0,i-4),i-0).filter(v=>v===v),hi=Z.slice(i+1,i+5).filter(v=>v===v);return lo.length&&hi.length?med(hi)-med(lo):0;}),R=[];
    for(let i=1;i<J.length-1;i++)if(J[i]>.27&&J[i]<.85&&J[i]>=J[i-1]&&J[i]>J[i+1]&&(!R.length||i-R[R.length-1].i>=6))R.push({i,h:J[i],z:med(Z.slice(i+1,i+5).filter(v=>v===v))});
    if(R.length<3)continue;const hs=R.map(o=>o.h),dt=R.slice(1).map((o,i)=>(o.i-R[i].i)*.1);if(quant(hs,.9)-quant(hs,.1)>.25||med(dt)<.7||med(dt)>2.6||Math.max(...dt)-Math.min(...dt)>1)continue;
    // treads are flat: a plain slope shows no plateaus
    let fl=0,ft=0;for(let i=1;i<R.length;i++){const w=Z.slice(R[i-1].i+3,R[i].i-2).filter(v=>v===v);if(w.length>2){ft++;if(Math.max(...w)-Math.min(...w)<.12)fl++;}}if(!ft||fl<.7*ft)continue;
    for(const o of R){const d=s0+(o.i+.5)*.1,e=[t0,t1].map(v=>({x:X+d*ux-v*uy,y:Y+d*uy+v*ux,z:o.z,t:[]}));out.push({kind:'line',code:'RSTP',closed:false,v:e,grp:'steps',q:.75,info:{len:t1-t0,h:o.h,n:R.length}});}}
  return out;}
const bin1=(A,s)=>{let m=-Infinity;for(const a of A)if(s*a[0]>m)m=s*a[0];return[s*m];};

/* ---------- railroad: two thin ridges at track gauge ---------- */
function rails(c,b,S){if(S.dens<8||S.dem.cs>.45)return[];const g=S.dem,s=gauss(g,2.2),m=new Uint8Array(g.v.length);let any=0;for(let k=0;k<m.length;k++)if(S.away.v[k]<.5&&g.v[k]-s.v[k]>.16&&g.v[k]-s.v[k]<.8){m[k]=1;any++;}if(any<100)return[];
  const T=strips(g,m,{win:Math.round(4/g.cs),half:1,sd:.9,gap:Math.ceil(2/g.cs),min:15}).map(o=>o.p),pairs=[],E=T.map(p=>{const L=hyp(p[1][0]-p[0][0],p[1][1]-p[0][1]);return{p,L,ux:(p[1][0]-p[0][0])/L,uy:(p[1][1]-p[0][1])/L};}),on=new Set();
  for(let a=0;a<E.length;a++)for(let q=a+1;q<E.length;q++){const A=E[a],B=E[q];if(Math.abs(A.ux*B.ux+A.uy*B.uy)<.995)continue;const f=p=>[(p[0]-A.p[0][0])*A.ux+(p[1]-A.p[0][1])*A.uy,-(p[0]-A.p[0][0])*A.uy+(p[1]-A.p[0][1])*A.ux],u=B.p.map(f),d=Math.abs(u[0][1]+u[1][1])/2,ov=Math.min(A.L,Math.max(u[0][0],u[1][0]))-Math.max(0,Math.min(u[0][0],u[1][0]));if(d>4.5&&d<5.4&&ov>.6*Math.min(A.L,B.L)){on.add(a);on.add(q);}}
  return[...on].map(i=>({kind:'line',code:'RR',closed:false,v:E[i].p.map(p=>({x:p[0],y:p[1],z:Math.max(...[-.3,-.15,0,.15,.3].map(d=>g.bil(p[0]-E[i].uy*d-(p===E[i].p[1]?1:-1)*E[i].ux,p[1]+E[i].ux*d-(p===E[i].p[1]?1:-1)*E[i].uy))),t:[]})),grp:'rail',q:.7,info:{len:E[i].L}}));}

/* ---------- water: class 9, or a large level hole in the ground ---------- */
function water(c,b,S){const out=[],g=new Grid(b,Math.max(1.5,1.3*S.gs)),m=new Uint8Array(g.v.length);let n9=0;for(let i=0;i<c.n;i++)if(c.C[i]===9){m[g.k(c.x[i],c.y[i])]=1;n9++;}
  const by9=n9>50;if(!by9){const up=new Uint8Array(g.v.length);for(const i of S.up)up[g.k(c.x[i],c.y[i])]=1;for(let k=0;k<m.length;k++){const x=g.cx(k%g.nx),y=g.cy((k/g.nx)|0);if(S.away.at(x,y)>1.1*S.gs+.2&&!up[k]&&!(S.nb&&S.nb.at(x,y)<4))m[k]=1;}}
  const mm=by9?closed(m,g,4):opened(m,g,6);
  for(const q of components(mm,g.nx,g.ny).out){const A=q.length*g.cs*g.cs;if(A<(by9?150:900))continue;const k=maskOf(g,q),d=morph(k,g.nx,g.ny,by9?1:2,false),zs=[],far=[];let edge=0;const r2=Math.ceil(8/g.cs),dd=morph(k,g.nx,g.ny,r2,false);for(let i=0;i<d.length;i++){const x=g.cx(i%g.nx),y=g.cy((i/g.nx)|0);if(d[i]&&!k[i]&&S.away.at(x,y)<g.cs)zs.push(S.dem.bil(x,y));else if(dd[i]&&!d[i]&&S.away.at(x,y)<g.cs)far.push(S.dem.bil(x,y));if(k[i]&&(i%g.nx<2||i%g.nx>g.nx-3))edge++;}
    if(!by9&&(zs.length<20||quant(zs,.8)-quant(zs,.2)>.5||med(far)<med(zs)+.25))continue;const z=by9?med(c.z.filter((_,i)=>c.C[i]===9&&k[g.k(c.x[i],c.y[i])])):med(zs);
    for(const o of iso(gauss(maskGrid(g,k),1.2*g.cs),.5)){const L=plen(o.p);if(L<30)continue;const x={grp:'water',q:by9?.8:.45,info:{len:L,area:A}};let f;if(o.closed)f=loop('TWE',o.p,S,2.5,.7,x);else f=line('TWE',smoothPath(resample(o.p,1),2.5,1,[0,1]).map(p=>[p[0],p[1],z]),{tol:.7,ztol:9,maxShot:60},x);for(const v of f.v)v.z=z;out.push(f);}}
  return out;}

/* ---------- decks, canopies, garages, bridges, planters ---------- */
function structures(c,b,S,P,F,note,X){const out=[],drop=new Set(),hg=S.hg,B=F.filter(f=>f.code==='BLD'&&f.closed);
  const inside=(V,x,y)=>{let r=false;for(let i=0,j=V.length-1;i<V.length;j=i++){const a=V[i],q=V[j];if((a.y>y)!==(q.y>y)&&x<(q.x-a.x)*(y-a.y)/(q.y-a.y)+a.x)r=!r;}return r;},box=V=>({x0:Math.min(...V.map(v=>v.x)),x1:Math.max(...V.map(v=>v.x)),y0:Math.min(...V.map(v=>v.y)),y1:Math.max(...V.map(v=>v.y))});
  const upI=new Index(c,b,4,S.up);
  // bridges: a long flat top that meets the ground at both ends and has nothing holding it up along the sides
  const cand=B.slice();{const s17=S.up.filter(i=>c.C[i]===17);if(s17.length>200){const h=new Float32Array(c.n);for(const f of findBuildings(c,b,{...S,up:s17,hg:h},{...P,bldgMinH:-99,bldgMinA:150,c17:true},()=>{}))cand.unshift(Object.assign(f,{b17:true}));}}
  for(const f of cand){if(out.some(o=>o.code==='OBDK'&&inside(o.v,f.v.reduce((s,v)=>s+v.x,0)/f.v.length,f.v.reduce((s,v)=>s+v.y,0)/f.v.length))){drop.add(f);continue;}
    let l=0,ux=1,uy=0;f.v.forEach((v,i)=>{const q=f.v[(i+1)%f.v.length],L=hyp(q.x-v.x,q.y-v.y);if(L>l){l=L;ux=(q.x-v.x)/L;uy=(q.y-v.y)/L;}});const bx=box(f.v),cx=(bx.x0+bx.x1)/2,cy=(bx.y0+bx.y1)/2,R=hyp(bx.x1-bx.x0,bx.y1-bx.y0)/2;
    let best=null;for(const[a,d]of[[ux,uy],[-uy,ux]]){const T=f.v.map(v=>-(v.x-cx)*d+(v.y-cy)*a),t0=Math.min(...T),t1=Math.max(...T);if(t1-t0<8||t1-t0>140)continue;const pts=[];upI.each(cx,cy,R+90,p=>{const x=c.x[p]-cx,y=c.y[p]-cy,t=-x*d+y*a;if(t>t0+1&&t<t1-1)pts.push([x*a+y*d,t,c.z[p]]);});const mid=pts.filter(p=>Math.abs(p[0])<Math.min(R,20));if(mid.length<30)continue;
      // deck profile: the usual top surface, carried outward while it stays smooth
      const prof=new Map();for(const p of pts){const k=Math.round(p[0]/3);if(!prof.has(k))prof.set(k,[]);prof.get(k).push(p[2]);}const lev=k=>prof.has(k)&&prof.get(k).length>3?quant(prof.get(k),.6):null;let z0=lev(0)??quant(mid.map(p=>p[2]),.6);
      const end=sg=>{let z=z0,sl=0,k=0,miss=0;for(;Math.abs(k)<140;){k+=sg;const x=cx+a*k*3,y=cy+d*k*3;if(x<b.x0||y<b.y0||x>b.x1||y>b.y1)return null;const gr=S.dem.bil(x,y),se=S.away.at(x,y)<Math.max(1.5,2*S.gs);if(se&&Math.abs(gr-(z+sl))<.8)return k*3;const v=lev(k);if(v==null||Math.abs(v-z-sl)>.7){if(++miss>2)return null;z+=sl;continue;}miss=0;sl=.7*sl+.3*(v-z);z=v;}return null;};
      const e0=end(-1),e1=end(1);if(e0==null||e1==null||e1-e0<15)continue;let under=0,nn=0;for(let s=e0+3;s<e1-3;s+=3)for(const t of[t0-3,t1+3]){const x=cx+a*s-d*t,y=cy+d*s+a*t;nn++;if(S.dem.bil(x,y)<z0-4)under++;}if(under<.55*nn)continue;best={a,d,t0,t1,e0,e1,lev,z0,pts};break;}
    if(!best){if(f.b17)drop.add(f);continue;}drop.add(f);const{a,d,e0,e1,lev,z0}=best;let{t0,t1}=best;{// out to the very edge of the deck, under the parapet
      const T=[];upI.each(cx,cy,hyp(Math.max(-e0,e1),t1-t0)+5,p=>{const X=c.x[p]-cx,Y=c.y[p]-cy,s=X*a+Y*d,t=-X*d+Y*a;if(s>e0+4&&s<e1-4&&t>t0-3.5&&t<t1+3.5&&Math.abs(c.z[p]-z0)<8){const v=lev(Math.round(s/3));if(v!=null&&c.z[p]>v-.5&&c.z[p]<v+4.5)T.push(t);}});if(T.length>50){t0=Math.min(t0,quant(T,.003));t1=Math.max(t1,quant(T,.997));}}
    const W=(s,t,z)=>({x:cx+a*s-d*t,y:cy+d*s+a*t,z,t:[]}),zAt=s=>{for(const k of[Math.round(s/3),Math.round(s/3)-1,Math.round(s/3)+1,Math.round(s/3)-2,Math.round(s/3)+2]){const v=lev(k);if(v!=null)return v;}return z0;},z=[zAt(e0),zAt(e1)],q=f.b17?.85:.6;
    const x={grp:'bridge',q,info:{len:e1-e0,w:t1-t0}};out.push({kind:'line',code:'OBDK',closed:true,v:[W(e0,t0,z[0]),W(e1,t0,z[1]),W(e1,t1,z[1]),W(e0,t1,z[0])],...x});out.push({kind:'line',code:'OABT',closed:false,v:[W(e0,t0,z[0]),W(e0,t1,z[0])],...x,q:q-.15},{kind:'line',code:'OABT',closed:false,v:[W(e1,t0,z[1]),W(e1,t1,z[1])],...x,q:q-.15});
    // parapet: a wall standing on the edge of the deck
    const rail=[[],[]],low=[];upI.each(cx,cy,hyp(Math.max(-e0,e1),t1-t0)+5,p=>{const X=c.x[p]-cx,Y=c.y[p]-cy,s=X*a+Y*d,t=-X*d+Y*a;if(s<e0||s>e1||t<t0-1||t>t1+1)return;const h=c.z[p]-zAt(s);if(h>1.2&&h<5){if(t<t0+2.5)rail[0].push([s,t,h]);else if(t>t1-2.5)rail[1].push([s,t,h]);}else if(h<-2.5&&hg[p]>1)low.push([s,t,hg[p],-h]);});
    for(const r of rail){const k=new Set(r.map(p=>Math.floor(p[0]/2)));if(k.size<.6*(e1-e0)/2)continue;const t=med(r.map(p=>p[1]));out.push({kind:'line',code:'OPRP',closed:false,v:[W(e0,t,z[0]),W(e1,t,z[1])],...x,info:{len:e1-e0,h:quant(r.map(p=>p[2]),.9)}});}
    if(low.length>40){const lg=new Grid({x0:e0,x1:e1,y0:t0-1,y1:t1+1},.75),bits=new Uint32Array(lg.v.length),lm=new Uint8Array(lg.v.length);for(const p of low)bits[lg.k(p[0],p[1])]|=1<<clamp(Math.floor(p[2]/2),0,30);for(let k=0;k<lm.length;k++){let v=bits[k],n=0;while(v){v&=v-1;n++;}if(n>=3)lm[k]=1;}
      for(const q2 of components(morph(lm,lg.nx,lg.ny,1,false),lg.nx,lg.ny).out){const Q=q2.map(k=>[lg.cx(k%lg.nx),lg.cy((k/lg.nx)|0)]),e=pca(Q);if(Q.length<9)continue;const s=Q.map(p=>(p[0]-e.x)*e.ux+(p[1]-e.y)*e.uy),t=Q.map(p=>-(p[0]-e.x)*e.uy+(p[1]-e.y)*e.ux),A=[Math.min(...s)+.4,Math.max(...s)-.4],T=[Math.min(...t)+.4,Math.max(...t)-.4],L=A[1]-A[0],w=T[1]-T[0];if(w>10||L>1.2*(t1-t0)||e.x<e0+4||e.x>e1-4)continue;
        const C=[[A[0],T[0]],[A[1],T[0]],[A[1],T[1]],[A[0],T[1]]].map(([u,v])=>{const o=W(e.x+u*e.ux-v*e.uy,e.y+u*e.uy+v*e.ux,0);o.z=S.dem.bil(o.x,o.y);return o;});out.push({kind:'line',code:L>3*Math.max(w,1)&&L>8?'OPIR':'OCOL',closed:true,v:C,grp:'bridge',q:.5,info:{len:L,w}});}}}
  const dk=out.filter(o=>o.code==='OBDK');for(const f of F)if(['BLD','RCFL','RBCB','TTW','TBW'].includes(f.code)&&!drop.has(f)&&dk.some(o=>f.v.filter(v=>inside(o.v,v.x,v.y)).length>=.5*f.v.length))drop.add(f);
  // a roof with ground seen right under it is a canopy; a small low building by a larger one is a garage
  const big=B.filter(f=>!drop.has(f)&&f.info.area>=800);
  for(const f of B){if(drop.has(f))continue;const bx=box(f.v);let n=0,h=0;if(S.dens>2)for(let y=bx.y0+1;y<bx.y1;y+=1.5)for(let x=bx.x0+1;x<bx.x1;x+=1.5)if(inside(f.v,x,y)&&inside(f.v,x+3,y)&&inside(f.v,x-3,y)&&inside(f.v,x,y+3)&&inside(f.v,x,y-3)){n++;if(S.away.at(x,y)<1)h++;}
    if(n>6&&h>.6*n){f.code='BCAN';f.q=Math.min(f.q,.7);continue;}
    if(f.info.area<=820&&f.info.area>=150&&f.info.h<15&&big.some(o=>hyp(o.v[0].x-f.v[0].x,o.v[0].y-f.v[0].y)<130))f.code='BGCR';}
  // decks: flat platforms at step height against a building
  if(S.nb){const lo=S.up.filter(i=>hg[i]>1&&hg[i]<7&&!S.roof[i]&&S.nb.at(c.x[i],c.y[i])<30);if(lo.length>60&&density(c,b,lo)>1.2)for(const f of findBuildings(c,b,{...S,up:lo},{...P,bldgMinH:1,bldgMinA:40,roofRough:.1,bldgJog:2,low:true},()=>{})){let nr=1e9,sl=0;each(f,2,(x,y)=>{nr=Math.min(nr,S.nb.at(x,y));});const z=[];upI.each(f.v[0].x,f.v[0].y,60,p=>{if(hg[p]>1&&hg[p]<7&&inside(f.v,c.x[p],c.y[p]))z.push(c.z[p]);});sl=quant(z,.85)-quant(z,.15);if(nr>4||sl>.3||dk.some(o=>f.v.some(v=>inside(o.v,v.x,v.y)))||f.info.area>2500||!f.info.sq)continue;const zd=med(z);out.push({...f,code:'BDEC',q:.6,info:{area:f.info.area,h:f.info.h},v:f.v.map(v=>({...v}))});}}
  // planters: small raised boxes on pavement
  if(S.dens>4&&X){const g=new Grid(b,.5),z=g.like(NaN),n=new Uint16Array(g.v.length);z.v.fill(0);for(let i=0;i<c.n;i++){if(c.C[i]===7||c.C[i]===18)continue;const h=c.z[i]-S.dem.bil(c.x[i],c.y[i]);if(h>3.5||S.roof[i])continue;const k=g.k(c.x[i],c.y[i]);z.v[k]+=c.z[i];n[k]++;}for(let k=0;k<n.length;k++)z.v[k]=n[k]?z.v[k]/n[k]:NaN;const f=H.inpaint(z),r=Math.round(9/g.cs),base=H.extrema(H.extrema(f.v,g.nx,g.ny,r,1),g.nx,g.ny,r,-1),m=new Uint8Array(n.length);for(let k=0;k<m.length;k++){const h=f.v[k]-base[k];if(h>.8&&h<3.4&&n[k])m[k]=1;}
    for(const q of components(opened(closed(m,g,.5),g,.7),g.nx,g.ny).out){const A=q.length*.25;if(A<9||A>300)continue;const Q=q.map(k=>[g.cx(k%g.nx),g.cy((k/g.nx)|0)]),e=pca(Q),s=Q.map(p=>(p[0]-e.x)*e.ux+(p[1]-e.y)*e.uy),t=Q.map(p=>-(p[0]-e.x)*e.uy+(p[1]-e.y)*e.ux),a0=Math.min(...s)-.25,a1=Math.max(...s)+.25,b0=Math.min(...t)-.25,b1=Math.max(...t)+.25;if(A<.8*(a1-a0)*(b1-b0)||b1-b0<2.2)continue;const h=med(q.map(k=>f.v[k]-base[k]));if(quant(q.map(k=>f.v[k]-base[k]),.8)-quant(q.map(k=>f.v[k]-base[k]),.2)>.4)continue;
      const C=[[a0,b0],[a1,b0],[a1,b1],[a0,b1]].map(([u,v])=>[e.x+u*e.ux-v*e.uy,e.y+u*e.uy+v*e.ux]);let hard=0;for(const p of C){const x=e.x+(p[0]-e.x)*1.25,y=e.y+(p[1]-e.y)*1.25;if([ASPH,CONC,BRCK].includes(X.at(x,y)))hard++;}if(hard<3||S.nb&&S.nb.at(e.x,e.y)<1)continue;out.push(poly('TPLTR',C,(x,y)=>base[g.k(x,y)],{grp:'plant',q:.55,info:{area:A,h}}));}}
  return{out,drop};}

/* ---------- curb extras: top of curb and ramps ---------- */
function curbTops(c,S,P,X,F){const out=[];for(const f of F){if(f.code!=='RBCB')continue;const V=f.v,n=V.length,v=V.map((p,i)=>{const a=V[Math.max(0,i-1)],q=V[Math.min(n-1,i+1)],h1=hyp(p.x-a.x,p.y-a.y)||1,h2=hyp(q.x-p.x,q.y-p.y)||1;let tx=(i?(p.x-a.x)/h1:0)+(i<n-1?(q.x-p.x)/h2:0),ty=(i?(p.y-a.y)/h1:0)+(i<n-1?(q.y-p.y)/h2:0);const h=hyp(tx,ty)||1;return{x:p.x+ty/h*P.curbTop,y:p.y-tx/h*P.curbTop,z:p.z,t:(p.t||[]).slice()};});
    let code='RTOC';if(X&&X.rgb&&S.dens>6){let s=0,m=0;each(f,2,(x,y,ux,uy)=>{S.idx.each(x+uy*P.curbTop/2,y-ux*P.curbTop/2,.2,p=>{const q=X.val(p);s+=(q[0]+q[1]+q[2])/3;m++;});});if(m>20&&s/m<X.c1-.03)code='RBTC';}
    out.push({kind:'line',code,closed:false,v,grp:'curb',q:f.q,pair:f.pair,info:{...f.info}});}
  return out;}
function ramps(c,S,P,X,F){const out=[];if(S.dens<4)return out;for(const f of F){if(f.code!=='RCFL')continue;const T=[];each(f,.5,(x,y,ux,uy)=>{const z=d=>S.dem.bil(x-uy*d,y+ux*d);T.push({x,y,ux,uy,h:z(1.1)-z(-.35),z,k:X?X.at(x-uy*3,y+ux*3):CONC});});
    let i=0;while(i<T.length){if(T[i].h>=.2){i++;continue;}let e=i;while(e+1<T.length&&T[e+1].h<.2)e++;const L=(e-i)*.5,m=T[(i+e)>>1];if(i>6&&e<T.length-7&&L>=2.5&&L<=9){let dp=0,sl=(m.z(4)-m.z(1.2))/2.8;for(let d=2;d<=9;d+=.5)if((m.z(d+.7)-m.z(d-.7))/1.4>.028)dp=d;const conc=[CONC,BRCK].includes(m.k);
          if(conc&&sl>.03&&sl<.14&&dp>=2.5){const a=T[i],q=T[e],W=(t,d)=>({x:t.x-t.uy*d,y:t.y+t.ux*d,z:t.z(d),t:[]});out.push({kind:'line',code:'RAMP',closed:true,v:[W(a,.6),W(q,.6),W(q,dp),W(a,dp)],grp:'curb',q:.6,info:{w:L,len:dp}});}}
      i=e+1;}}
  return out;}

/* ---------- paint: locate marks by colour, and the edge line of the travelled way ---------- */
const PAINT={red:'UEL',yellow:'UGAS',orange:'UTEL',blue:'WML',green:'SANL',purple:'WIRL'};
function paint(c,b,S,P,X,F){if(!X||S.dens<6)return[];const g=new Grid(b,.25);if(g.v.length>60e6)return[];const col={},put=(n,p)=>{(col[n]=col[n]||[]).push(p);},rgb=X.rgb?c.rgb:null,onA=(x,y)=>X.at(x+1.4,y)===ASPH&&X.at(x-1.4,y)===ASPH||X.at(x,y+1.4)===ASPH&&X.at(x,y-1.4)===ASPH;
  for(const p of S.ids){if(rgb){const r=rgb[p*3],e=rgb[p*3+1],u=rgb[p*3+2],hi=Math.max(r,e,u),lo=Math.min(r,e,u),s=(hi-lo)/(hi||1);if(hi>=105&&s>.5){let h=hi===r?(e-u)/(hi-lo):hi===e?2+(u-r)/(hi-lo):4+(r-e)/(hi-lo);h=(h*60+360)%360;if(h>95&&h<175&&(s<.62||hi<140))continue;const n=h<13||h>340?'red':h<38?'orange':h<68?'yellow':h>95&&h<170?'green':h>185&&h<255?'blue':h>=255&&h<320?'purple':null;if(n)put(n,p);}else if(s<.16&&onA(c.x[p],c.y[p])&&(r+e+u)/765>X.c1+.12)put('white',p);}
    else if(onA(c.x[p],c.y[p])&&X.val(p)[0]>X.c1+.3)put('white',p);}
  const out=[],cl=reach(b,F.filter(f=>/^R[BCGP]CL$/.test(f.code)),1),mid=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2],edge=F.filter(f=>f.code==='RCFL'||f.type==='road'),near=reach(b,edge,1),dir=(()=>{const a=g.like?new Grid(b,2):null,u=new Float32Array(a.v.length*2);for(const f of edge.concat(F.filter(f=>/^R[BCGP]CL$/.test(f.code))))each(f,1,(x,y,ux,uy)=>{for(let d=-14;d<=14;d+=1)for(const s of[1]){const k=a.k(x-uy*d,y+ux*d);if(!u[2*k]&&!u[2*k+1]||Math.abs(d)<2){u[2*k]=ux;u[2*k+1]=uy;}}});return(x,y)=>{const k=a.k(x,y);return[u[2*k],u[2*k+1]];};})();
  for(const[name,ids]of Object.entries(col)){if(ids.length<12)continue;const m=new Uint8Array(g.v.length),bag=new Map();for(const p of ids)m[g.k(c.x[p],c.y[p])]=1;const mm=morph(m,g.nx,g.ny,1,false),cc=components(mm,g.nx,g.ny);for(const p of ids){const l=cc.L[g.k(c.x[p],c.y[p])];if(!bag.has(l))bag.set(l,[]);bag.get(l).push(p);}
    const bl=[];for(const v of bag.values()){if(v.length<5)continue;const e=pca(v.map(p=>[c.x[p],c.y[p]]));if(e.s>.35||e.l<2.2*e.s||e.l<.25)continue;const s=v.map(p=>(c.x[p]-e.x)*e.ux+(c.y[p]-e.y)*e.uy),a=Math.min(...s),d=Math.max(...s);bl.push({p:[[e.x+a*e.ux,e.y+a*e.uy],[e.x+d*e.ux,e.y+d*e.uy]],L:d-a,used:false});}
    if(bl.length>4000)continue;bl.sort((x,y)=>y.L-x.L);const gap=name==='white'?45:28;
    for(const s of bl){if(s.used)continue;s.used=true;let D=[s.p[0],s.p[1]],n=1,ink=s.L;for(const tail of[1,0]){for(;;){const e=tail?D[D.length-1]:D[0],o=tail?D[D.length-2]:D[1],h=hyp(e[0]-o[0],e[1]-o[1])||1,t=[(e[0]-o[0])/h,(e[1]-o[1])/h];let r=null;for(const q of bl){if(q.used)continue;for(const z of[0,1]){const w=q.p[z],f=q.p[1-z],gx=w[0]-e[0],gy=w[1]-e[1],al=gx*t[0]+gy*t[1],of=Math.abs(gx*t[1]-gy*t[0]),qd=((f[0]-w[0])*t[0]+(f[1]-w[1])*t[1])/(q.L||1);if(al<-.3||al>gap||of>.4+.1*al||qd<.9)continue;const sc=al+4*of;if(!r||sc<r.sc)r={q,w,f,sc};}}
          if(!r)break;r.q.used=true;n++;ink+=r.q.L;if(tail)D.push(r.w,r.f);else D.unshift(r.f,r.w);}}
      const L=plen(D);if(L<15||n<2&&L<20||ink<.08*L)continue;const M=D[D.length>>1],u=dir(...mid(D[0],D[1])),h=hyp(D[1][0]-D[0][0],D[1][1]-D[0][1])||1,par=Math.abs(((D[1][0]-D[0][0])*u[0]+(D[1][1]-D[0][1])*u[1])/h)>.985;let code=PAINT[name];
      if(name==='white'){let ok=0;for(const p of D){const d=near.at(p[0],p[1]);if(d>1.5&&d<14&&cl.at(p[0],p[1])>7)ok++;}if(!par||ok<.7*D.length||L<40||ink<.6*L)continue;code='RTW';}
      else if(name==='yellow'&&par&&D.filter(p=>cl.at(p[0],p[1])<5).length>.6*D.length)continue;                        // centre stripe, not gas
      D=thinPath(D,.45);out.push({kind:'line',code,closed:false,v:D.map(p=>({x:p[0],y:p[1],z:S.dem.bil(p[0],p[1]),t:[]})),grp:name==='white'?'surface':'marks',q:clamp((name==='white'?.5:.42)+.03*n+.15*clamp(L/80,0,1),.1,.85),info:{len:L,marks:n,paint:name},side:0});}}
  return out;}
function thinPath(Q,tol){const keep=new Uint8Array(Q.length);keep[0]=keep[Q.length-1]=1;const st=[[0,Q.length-1]];while(st.length){const[i,j]=st.pop(),p=Q[i],q=Q[j],h=hyp(q[0]-p[0],q[1]-p[1])||1e-9;let w=tol,k=-1;for(let t=i+1;t<j;t++){const e=Math.abs((Q[t][0]-p[0])*(q[1]-p[1])-(Q[t][1]-p[1])*(q[0]-p[0]))/h;if(e>w){w=e;k=t;}}if(k>0){keep[k]=1;st.push([i,k],[k,j]);}}return Q.filter((_,i)=>keep[i]);}

/* ---------- lower wires on the same poles ---------- */
function telecom(c,W,poles,chains,S){const out=[];for(const ch of chains){const run=[];const flush=()=>{if(run.length>1)out.push({kind:'line',code:'UOHT',closed:false,grp:'wire',q:.55,info:{spans:run.length-1},v:run.map(i=>({x:poles[i].x,y:poles[i].y,z:S.dem.bil(poles[i].x,poles[i].y),t:[]}))});run.length=0;};
    for(let q=1;q<ch.length;q++){const A=poles[ch[q-1]],B=poles[ch[q]],L=hyp(B.x-A.x,B.y-A.y),ux=(B.x-A.x)/L,uy=(B.y-A.y)/L;let n=0,two=0;for(let s=6;s<L-6;s+=5){const z=[];W.each(A.x+ux*s,A.y+uy*s,5,p=>{const x=c.x[p]-A.x,y=c.y[p]-A.y;if(Math.abs(x*uy-y*ux)<5&&Math.abs(x*ux+y*uy-s)<2.6)z.push(c.z[p]);});if(z.length<2)continue;n++;z.sort((a,d)=>a-d);for(let i=1;i<z.length;i++)if(z[i]-z[i-1]>2.5){two++;break;}}
      if(n>4&&two>.55*n){if(!run.length)run.push(ch[q-1]);run.push(ch[q]);}else flush();}flush();}
  return out;}

/* ---------- mid slope: halfway from a top to its toe ---------- */
function midSlope(c,S,P,F){const toe=F.filter(f=>f.code==='TOE'),out=[];for(const f of F){if(f.code!=='TOP')continue;const D=[];let cur=[];const fl=()=>{if(plen(cur)>=25)D.push(cur);cur=[];};each(f,3,(x,y,ux,uy,z)=>{let b=null;for(const t of toe)each(t,3,(X,Y,a,d,Z)=>{const s=(X-x)*uy-(Y-y)*ux,o=Math.abs((X-x)*ux+(Y-y)*uy);if(o<2&&s>8&&s<90&&z-Z>5&&(!b||s<b.s))b={s,X,Y};});if(b){const X=(x+b.X)/2,Y=(y+b.Y)/2;cur.push([X,Y,S.dem.bil(X,Y)]);}else fl();});fl();
    for(const d of D)out.push(line('TMS',smoothPath(resample(d,2),4,2,[0,1]).map(p=>[p[0],p[1],S.dem.bil(p[0],p[1])]),{...P,tol:.6,ztol:.3},{grp:'slope',q:.5,info:{len:plen(d)}}));}
  return out;}

/* ---------- all of it, in the order the pieces need each other ---------- */
function run(c,b,S,P,F,ctx,say,note){let X=null;const{W,poles,chains}=ctx,mats=()=>ctx.mats?ctx.mats(()=>materials(c,b,S,P)):materials(c,b,S,P),skip=new Uint8Array(c.n);for(const p of W.o)skip[p]=1;
  if(P.structures!==false){say('Looking for decks, garages, canopies and bridges');X=P.surface!==false?mats():null;const r=structures(c,b,S,P,F,note,X);F=F.filter(f=>!r.drop.has(f)).concat(r.out);
    const st=steps(c,b,S,P),ns=reach(b,st,.5);if(st.length)F=F.filter(f=>!(['curb','wall','slope'].includes(f.grp)&&f.v.filter(v=>ns.at(v.x,v.y)<1.5).length>.5*f.v.length)).concat(st);
    const pl=reach(b,r.out.filter(f=>f.code==='TPLTR'||f.code==='BDEC'),.5);F=F.filter(f=>!(['curb','wall'].includes(f.grp)&&f.v.filter(v=>pl.at(v.x,v.y)<1.6).length>.5*f.v.length));
    const rr=rails(c,b,S),nr=reach(b,rr,.5);if(rr.length)F=F.filter(f=>!(['curb','slope'].includes(f.grp)&&f.v.filter(v=>nr.at(v.x,v.y)<3).length>.5*f.v.length)).concat(rr);
    const wt=water(c,b,S);F=F.concat(wt);}
  if(P.surface!==false){say('Sorting pavement, concrete and grass');X=X||mats();
    S.X=X;if(!X)note.push('The scan has no usable intensity or colour, so walk, driveway and pavement edges cannot be traced.');
    else{const r=surfaces(c,b,S,P,X,F);F=F.concat(r.out);say('Finding centre lines');
      for(const f of F)if(f.code==='RCFL')f.side=-1;
      const rd=middles(b,F.filter(f=>f.code==='RCFL'||f.type==='road'),9,75,40,(x,y)=>X.at(x,y)<=GRAV&&!(S.bmask&&S.bmask.at(x,y)));
      for(const D of rd){const k=[0,0,0,0,0];for(const p of D)k[X.at(p[0],p[1])]=(k[X.at(p[0],p[1])]||0)+1;const m=k.indexOf(Math.max(...k.slice(1,5)));const Q=smoothPath(resample(D,2),12,2,[0,1]).map(p=>[p[0],p[1],S.dem.bil(p[0],p[1])]);F.push(line({1:'RBCL',2:'RCCL',3:'RPCL',4:'RGCL'}[m]||'RBCL',Q,{...P,tol:.35,ztol:.15},{grp:'surface',q:clamp(.45+.25*clamp(plen(D)/200,0,1),0,.85),info:{len:plen(D),w:med(D.map(p=>p[2]))}}));}
      for(const D of middles(b,F.filter(f=>f.type==='walk'),2.5,10,15,(x,y)=>[CONC,BRCK].includes(X.at(x,y)))){const w=med(D.map(p=>p[2])),Q=smoothPath(resample(D,1),4,1,[0,1]).map(p=>[p[0],p[1],S.dem.bil(p[0],p[1])]);if(Q.length>5)F.push(line('RWCL',Q,{...P,tol:.3,ztol:.15},{grp:'surface',q:S.dens<2?.25:.5,note:w.toFixed(1)+' FT WIDE',info:{len:plen(D),w}}));}}
    F=F.concat(curbTops(c,S,P,X,F),ramps(c,S,P,X,F));
    if(P.marks!==false){say('Reading paint marks');F=F.concat(paint(c,b,S,P,X,F));}}
  else F=F.concat(curbTops(c,S,P,null,F));
  if(P.fences!==false){say('Looking for fences, rails and hedges');const pts=F.filter(f=>f.grp==='pole'||f.grp==='tree');for(const i of S.up){if(S.hg[i]<11)for(const t of ctx.trunk(c.x[i],c.y[i]))if(hyp(t.x-c.x[i],t.y-c.y[i])<1.6)skip[i]=1;}
    F=F.concat(standing(c,b,S,P,X,F,skip,note));F=F.concat(treeLine(c,b,S,P,F,skip));}
  if(P.wires!==false)F=F.concat(telecom(c,W,poles,chains,S));
  if(P.breaks!==false){say('Looking for grade breaks');F=F.concat(midSlope(c,S,P,F),ridgeBreaks(c,S,P,F));}
  for(const f of F){delete f.side;delete f.region;delete f.type;delete f.mat;}
  return F;}
return{run,materials,iso,middles,curbTops};
}
if(typeof module!=='undefined')module.exports=CSTPLines;
