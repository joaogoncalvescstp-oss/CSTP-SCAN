/* Your own trained AI for the classes: a RandLA-Net model file made by tools/randlanet.py (or its Colab notebook) from scans
   labelled in this app, run with ONNX Runtime Web on the graphics chip (WebGPU) or, where there is none, on the processor.
   The steps around the network are the same as in tools/randlanet.py: one point a 0.2 ft cell, blocks of the 16384 nearest
   points, shuffled, four layers each keeping the first quarter, 16 nearest neighbours found exactly. What every cell's block
   votes is summed, and each point of the scan takes the class of its cell.
   Also here: labelling points by hand for training, on what shows in a box on the screen. Units: US survey feet. */
function CSTPRandla(){
'use strict';
const CLASSES=['ground','plants','building','vehicle','pole','fence','wire'];
/* ---------- the model file: the settings it was trained with are in its metadata, key "cstp" ---------- */
function meta(buf){const u=new Uint8Array(buf);let p=0;const vint=()=>{let r=0,s=0,b;do{b=u[p++];r+=(b&127)*2**s;s+=7;}while(b&128);return r;};
  // the top level of an ONNX ModelProto; metadata_props is field 14, each entry key 1 and value 2
  while(p<u.length){const t=vint(),f=Math.floor(t/8),w=t&7;if(w===0){vint();continue;}if(w===1){p+=8;continue;}if(w===5){p+=4;continue;}if(w!==2)break;const n=vint(),e=p+n;
    if(f===14){let k='',v='';while(p<e){const t2=vint(),n2=vint(),s=new TextDecoder().decode(u.subarray(p,p+n2));if(t2>>3===1)k=s;else if(t2>>3===2)v=s;p+=n2;}if(k==='cstp'){try{return JSON.parse(v);}catch(_){return null;}}}p=e;}
  return null;}
function check(c){if(!c)return'This file has no CSTP Scan settings in it. Make it with the CSTP Scan training notebook.';if(c.v!==1)return`This model was made for another version of the training (${c.v}).`;if(c.N!==16384||c.K!==16||String(c.R)!=='4,4,4,4'||!Array.isArray(c.las)||c.las.length!==7)return'The model was trained with other settings than this app uses.';return'';}
/* ---------- nearest neighbours, exactly, in a grid of cells ---------- */
function knn(P,n,Q,m,k){const out=new Int32Array(m*k);if(!n)return out;let x0=1e18,y0=1e18,z0=1e18,x1=-1e18,y1=-1e18,z1=-1e18;for(let i=0;i<n;i++){const x=P[3*i],y=P[3*i+1],z=P[3*i+2];if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;if(z<z0)z0=z;if(z>z1)z1=z;}
  // cells of about k points, taking the points as lying on a surface
  const s=Math.max(1e-3,Math.sqrt(Math.max(1e-6,(x1-x0)*(y1-y0)+(x1-x0)*(z1-z0)+(y1-y0)*(z1-z0))/n*k*.5)),nx=Math.floor((x1-x0)/s)+1,ny=Math.floor((y1-y0)/s)+1,nz=Math.floor((z1-z0)/s)+1,cell=new Int32Array(n),M=new Map();
  for(let i=0;i<n;i++){const c=(Math.floor((P[3*i]-x0)/s)*ny+Math.floor((P[3*i+1]-y0)/s))*nz+Math.floor((P[3*i+2]-z0)/s);cell[i]=c;M.set(c,(M.get(c)||0)+1);}
  const start=new Map();let o=0;for(const[c,v]of M){start.set(c,o);o+=v;}const fill=new Map(start),ord=new Int32Array(n);for(let i=0;i<n;i++){const c=cell[i],j=fill.get(c);ord[j]=i;fill.set(c,j+1);}
  const bd=new Float64Array(k),bi=new Int32Array(k);
  for(let q=0;q<m;q++){const x=Q[3*q],y=Q[3*q+1],z=Q[3*q+2],ci=Math.floor((x-x0)/s),cj=Math.floor((y-y0)/s),ck=Math.floor((z-z0)/s);let have=0;bd.fill(Infinity);bi.fill(0);
    for(let r=0;;r++){for(let a=ci-r;a<=ci+r;a++){if(a<0||a>=nx)continue;for(let b=cj-r;b<=cj+r;b++){if(b<0||b>=ny)continue;const edge=a===ci-r||a===ci+r||b===cj-r||b===cj+r;for(let c=ck-r;c<=ck+r;c++){if(c<0||c>=nz)continue;if(!edge&&c!==ck-r&&c!==ck+r)continue;
        const key=(a*ny+b)*nz+c,st=start.get(key);if(st===undefined)continue;const en=st+M.get(key);for(let t=st;t<en;t++){const i=ord[t],dx=P[3*i]-x,dy=P[3*i+1]-y,dz=P[3*i+2]-z,d=dx*dx+dy*dy+dz*dz;if(have<k||d<bd[k-1]){let j=Math.min(have,k-1);while(j>0&&bd[j-1]>d){bd[j]=bd[j-1];bi[j]=bi[j-1];j--;}bd[j]=d;bi[j]=i;if(have<k)have++;}}}}}
      // what lies beyond this ring is at least r cells away
      const reach=r*s;if(have>=Math.min(k,n)&&bd[Math.min(k,n)-1]<=reach*reach||r>nx+ny+nz)break;}
    for(let j=0;j<k;j++)out[q*k+j]=bi[Math.min(j,have-1)];}
  return out;}
/* the inputs of the network for one block of N points, already in the order the network takes them */
function feeds(ort,cfg,xyz,feat){const N=cfg.N,K=cfg.K,R=cfg.R,X=[xyz],n=[N],F={feat:new ort.Tensor('float32',feat,[1,N,7])};
  for(let l=0;l<4;l++){const nl=n[l],m=Math.floor(nl/R[l]),P=X[l],nb=knn(P,nl,P,nl,K),sub=nb.slice(0,m*K),Pn=P.slice(0,m*3),up=knn(Pn,m,P,nl,1);X.push(Pn);n.push(m);
    F['xyz'+l]=new ort.Tensor('float32',P,[1,nl,3]);F['neigh'+l]=new ort.Tensor('int32',nb,[1,nl,K]);F['sub'+l]=new ort.Tensor('int32',sub,[1,m,K]);F['up'+l]=new ort.Tensor('int32',up,[1,nl,1]);}
  return F;}
async function open(ort,buf,say){const cfg=meta(buf),bad=check(cfg);if(bad)throw new Error(bad);ort.env.wasm.numThreads=1;let s=null,how='',why='';
  for(const ep of['webgpu','wasm']){if(ep==='webgpu'&&!(typeof navigator!=='undefined'&&navigator.gpu))continue;try{s=await ort.InferenceSession.create(new Uint8Array(buf),{executionProviders:[ep],graphOptimizationLevel:'all'});how=ep;break;}catch(e){why=e&&e.message||String(e);if(say)say(ep==='webgpu'?'The graphics chip could not run it, so the processor will':'');}}
  if(!s)throw new Error('ONNX Runtime could not open the model on this device'+(why?` (${why.slice(0,160)})`:'')+'.');return{s,cfg,how};}
/* ---------- the classes of a whole scan ---------- */
async function classify(ort,M,c,say,stop){const{cfg}=M,N=cfg.N,g=cfg.grid,n=c.n;say('Sampling the scan for the AI',0);
  // one point a cell, the first in the file
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity;for(let i=0;i<n;i++){const a=Math.floor(c.x[i]/g),b=Math.floor(c.y[i]/g),e=Math.floor(c.z[i]/g);if(a<x0)x0=a;if(a>x1)x1=a;if(b<y0)y0=b;if(b>y1)y1=b;if(e<z0)z0=e;}
  // the cell number stays a whole number a double holds exactly (below 2^53)
  const NX=x1-x0+1,NY=y1-y0+1,reps=[],owner=new Int32Array(n),H=new Map();for(let i=0;i<n;i++){const key=((Math.floor(c.z[i]/g)-z0)*NY+(Math.floor(c.y[i]/g)-y0))*NX+(Math.floor(c.x[i]/g)-x0);let r=H.get(key);if(r===undefined){r=reps.length;H.set(key,r);reps.push(i);}owner[i]=r;}
  const m=reps.length,P=new Float32Array(m*3),rgb=c.rgb?new Float32Array(m*3):null,I=new Float32Array(m);let q99=1;{const s=[];for(let i=0;i<n;i+=Math.max(1,n/20000|0))s.push(c.I[i]);s.sort((a,b)=>a-b);q99=Math.max(1,s[Math.floor(.99*(s.length-1))]||1);}
  let mx=0,my=0,mz=0;for(const i of reps){mx+=c.x[i];my+=c.y[i];mz+=c.z[i];}mx/=m;my/=m;mz/=m;
  reps.forEach((i,r)=>{P[3*r]=c.x[i]-mx;P[3*r+1]=c.y[i]-my;P[3*r+2]=c.z[i]-mz;I[r]=Math.min(1.5,c.I[i]/q99);if(rgb)for(let k=0;k<3;k++)rgb[3*r+k]=c.rgb[3*i+k]/255;});
  // blocks: the N nearest to the least covered cell, until every cell has been in one
  const seen=new Float32Array(m),prob=new Float32Array(m*7),grid=new Map(),cs=Math.max(1,Math.sqrt(N/(m/Math.max(1,area(P,m))))/3);
  for(let r=0;r<m;r++){const k=Math.floor(P[3*r]/cs)*1e6+Math.floor(P[3*r+1]/cs);let L=grid.get(k);if(!L)grid.set(k,L=[]);L.push(r);}
  let left=m,runs=0,rnd=1;const rand=()=>{rnd=(rnd*16807)%2147483647;return rnd/2147483647;},t0=Date.now();
  while(left>0){if(stop&&stop())throw new Error('stopped');let a=-1,b=Infinity;for(let r=0;r<m;r++){const v=seen[r]+rand()*1e-3;if(v<b){b=v;a=r;}}if(b>=1)break;
    const cx=P[3*a],cy=P[3*a+1],cz=P[3*a+2],near=[];for(let ring=0;near.length<N*1.2&&ring<1e4;ring++){const gi=Math.floor(cx/cs),gj=Math.floor(cy/cs);for(let i=gi-ring;i<=gi+ring;i++)for(let j=gj-ring;j<=gj+ring;j++){if(Math.max(Math.abs(i-gi),Math.abs(j-gj))!==ring)continue;const L=grid.get(i*1e6+j);if(L)for(const r of L)near.push(r);}if(near.length>=m)break;}
    const d=near.map(r=>{const x=P[3*r]-cx,y=P[3*r+1]-cy,z=P[3*r+2]-cz;return x*x+y*y+z*z;}),o=near.map((_,i)=>i).sort((i,j)=>d[i]-d[j]);let idx=o.slice(0,N).map(i=>near[i]);const far=d[o[Math.min(N,o.length)-1]]||1;
    while(idx.length<N)idx.push(idx[Math.floor(rand()*idx.length)]);for(let i=N-1;i>0;i--){const j=Math.floor(rand()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]];}
    const xyz=new Float32Array(N*3),feat=new Float32Array(N*7);let sx=0,sy=0,sz=0;for(const r of idx){sx+=P[3*r];sy+=P[3*r+1];sz+=P[3*r+2];}sx/=N;sy/=N;sz/=N;
    idx.forEach((r,k)=>{xyz[3*k]=feat[7*k]=P[3*r]-sx;xyz[3*k+1]=feat[7*k+1]=P[3*r+1]-sy;xyz[3*k+2]=feat[7*k+2]=P[3*r+2]-sz;if(rgb){feat[7*k+3]=rgb[3*r];feat[7*k+4]=rgb[3*r+1];feat[7*k+5]=rgb[3*r+2];}feat[7*k+6]=I[r];});
    const out=(await M.s.run(feeds(ort,cfg,xyz,feat))).logits.data;runs++;
    idx.forEach((r,k)=>{let mxl=-1e9;for(let j=0;j<7;j++)mxl=Math.max(mxl,out[7*k+j]);let s=0;const e=[];for(let j=0;j<7;j++){e.push(Math.exp(out[7*k+j]-mxl));s+=e[j];}const x=P[3*r]-cx,y=P[3*r+1]-cy,z=P[3*r+2]-cz,w=Math.max(.05,1-(x*x+y*y+z*z)/far);
      for(let j=0;j<7;j++)prob[7*r+j]+=w*e[j]/s;const was=seen[r];seen[r]+=w;if(was<1&&seen[r]>=1)left--;});
    say(`The AI is classifying: block ${runs}, ${Math.round(100*(m-left)/m)}% of the scan`,(m-left)/m);}
  const K=new Uint8Array(n),sure=new Uint8Array(n),cls=new Uint8Array(m),sr=new Uint8Array(m);for(let r=0;r<m;r++){let b=0,s=0;for(let j=0;j<7;j++){s+=prob[7*r+j];if(prob[7*r+j]>prob[7*r+b])b=j;}cls[r]=cfg.las[b];sr[r]=s?Math.round(100*prob[7*r+b]/s):0;}
  for(let i=0;i<n;i++){K[i]=cls[owner[i]];sure[i]=sr[owner[i]];}return{cls:K,sure,runs,cells:m,ms:Date.now()-t0};}
function area(P,m){let x0=1e18,y0=1e18,x1=-1e18,y1=-1e18;for(let r=0;r<m;r++){const x=P[3*r],y=P[3*r+1];if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}return Math.max(1,(x1-x0)*(y1-y0));}
/* ---------- labels by hand: the points inside a box on the screen, the front ones only if a depth picture is given ----------
   s: {L lens coefficients in device pixels, per, pf, ps, pn, pm, pq, rect [x0,y0,x1,y1], cls LAS class or 0 to take the label off (Hd keeps the class given by hand, 0 for none),
   only LAS class to change or -1 for any, depth {x0,y0,w,h,z Float32Array of the front depth, tol}} */
function label(c,K,Hd,s,out_){const L=s.L,[rx0,ry0,rx1,ry1]=s.rect,D=s.depth,ch=[],oK=[],oH=[];
  for(let i=0;i<c.n;i++){if(s.only>=0&&K[i]!==s.only)continue;if(out_&&out_(i))continue;const x=c.x[i],y=c.y[i],z=c.z[i],e=L.d0+x*L.dx+y*L.dy+z*L.dz;let a=L.a0+x*L.ax+y*L.ay+z*L.az,b=L.b0+x*L.bx+y*L.by+z*L.bz;
    if(s.per){const w=s.pf-e*s.ps;if(w<s.pn)continue;const k=s.pf/w;a=s.pm+(a-s.pm)*k;b=s.pq+(b-s.pq)*k;}if(a<rx0||a>rx1||b<ry0||b>ry1)continue;
    if(D){const u=(a|0)-D.x0,v=(b|0)-D.y0;if(u>=0&&v>=0&&u<D.w&&v<D.h){const f=D.z[v*D.w+u];if(f>-1e8&&e<f-D.tol)continue;}}
    const nk=s.cls||K[i],nh=s.cls;if(K[i]===nk&&Hd[i]===nh)continue;ch.push(i);oK.push(K[i]);oH.push(Hd[i]);K[i]=nk;Hd[i]=nh;}
  return{i:Int32Array.from(ch),k:Uint8Array.from(oK),h:Uint8Array.from(oH)};}
function unlabel(K,Hd,u){for(let j=0;j<u.i.length;j++){K[u.i[j]]=u.k[j];Hd[u.i[j]]=u.h[j];}}
return{CLASSES,meta,check,knn,feeds,open,classify,label,unlabel};
}
if(typeof module!=='undefined')module.exports=CSTPRandla;
