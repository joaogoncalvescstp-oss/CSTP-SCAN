/* Background thread: holds the full cloud, runs the reader and the engine. */
function CSTPWorker(post,getLazPerf,getManifold){
const Crs=CSTPCrs(),Load=CSTPLoad(Crs,getLazPerf),Laz=CSTPLaz(),Eng=CSTPEngine(),Til=CSTPTiles(),Pan=CSTPPano(),Fin=CSTPFine(Eng),Cls=CSTPClassify(Eng,CLASS_NET),Rl=CSTPRandla(),QUICK=1500001;let AI=null,labUndo=[];
// ONNX Runtime Web, fetched only when someone loads a model of their own: it runs the model here, on the graphics chip or the processor
const ORT_V='1.31.1',ORT_DIR=`https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_V}/dist/`;const runtime=()=>{if(typeof ort==='undefined'){if(typeof importScripts!=='function')throw new Error('Your own AI runs in the background thread, and this browser has none for the page.');importScripts(ORT_DIR+'ort.min.js');}ort.env.wasm.wasmPaths=ORT_DIR;return ort;};let Sn=null,stand=[],C=null,R=null,last=0,Q=null,ses=null,src=null,view=null,gen=0;
let lead='';const say=(t,p)=>{if(t)t=lead+t;const n=Date.now();if(p===undefined||p===0||n-last>120){last=n;post({m:'say',t,p});}};
// ground, above ground or noise. A quick run only sorted some of the points; the rest follow from the ground it found
const cls=p=>{if(!R)return 0;if(R.c===C)return R.cls[p];const d=C.z[p]-R.S.dem.bil(C.x[p],C.y[p]);return C.C[p]===7||C.C[p]===18||d<-3?2:d<.6?1:0;};
const readAll=async(files,opt,near)=>{const parts=[];const list=[];
    // a short list of class names goes with the scan, it is not a scan
    {const rest=[];for(const f of files){const l=/\.txt$/i.test(f.name)&&f.size<20000?Load.legend(await f.text()):null;if(l)opt={...opt,legend:l};else if(files.length<2||!/\.(xml|json|md|pdf)$/i.test(f.name))rest.push(f);}if(!rest.length)throw new Error('This is a list of class names. Open it together with the scan it belongs to.');files=rest;}
    for(const f of files){say('Opening '+f.name,0);
      // peek first, so a set of large scans is never in memory all at once
      const h=new Uint8Array(await f.slice(0,4).arrayBuffer()),box=h[0]===0x50&&h[1]===0x4b||h[0]===0x1f&&h[1]===0x8b;if(box)list.push(...(await Load.unpack(await f.arrayBuffer(),f.name)).map((q,i)=>({...q,slice:async(a,b)=>(await(await Load.unpack(await f.arrayBuffer(),f.name))[i].read()).slice(a,b)})));else list.push({name:f.name,read:()=>h[0]===0x4c&&h[1]===0x41&&h[2]===0x53||h[0]===0x70&&h[1]===0x6c&&h[2]===0x79?{kind:h[0]===0x70?'ply':'las',size:f.size,slice:(a,b)=>f.slice(a,b).arrayBuffer()}:f.arrayBuffer(),slice:(a,b)=>f.slice(a,b).arrayBuffer()});}
    const sts=[];
    for(const f of list){say('Opening '+f.name,0);const o={...opt,max:Math.floor(opt.max/list.length)};if(parts[0])o.origin=[parts[0].ox,parts[0].oy];try{const p=await Load.read(await f.read(),f.name,o,say);parts.push(p);for(const s of p.info.stations||[])sts.push({...s,name:list.length>1?f.name.replace(/\.[^.]*$/,'')+(p.info.stations.length>1?' '+s.name:''):s.name,slice:f.slice});}catch(e){if(list.length>1&&/No points fall/.test(e.message))continue;throw list.length>1?new Error(f.name+': '+e.message):e;}}
    if(!parts.length){if(near)return null;throw new Error('No points fall inside the area.');}
    let c=parts[0];if(parts.length>1){const n=parts.reduce((s,p)=>s+p.n,0),j={...c,n};for(const k of['x','y','z','I','C','NR','rgb']){if(k==='rgb'&&!parts.every(p=>p.rgb)){j.rgb=null;continue;}const w=k==='rgb'?3:1,a=new c[k].constructor(n*w);let o=0;for(const p of parts){a.set(p[k].subarray(0,p.n*w),o);o+=p.n*w;}j[k]=a;}j.labels=parts.every(p=>p.labels);j.info={...c.info,name:list.length+' files',total:parts.reduce((s,p)=>s+p.info.total,0),stride:Math.max(...parts.map(p=>p.info.stride)),full:parts.some(p=>p.info.full)};c=j;}if(!near)stand=sts;return c;
};
const bufs=o=>Object.values(o).filter(v=>v&&v.buffer).map(v=>v.buffer);
/* A file over the limit was thinned on loading. This reads it once more and keeps every point within a few feet of the curbs found so far,
   and round the things that stand on the ground. */
async function closer(r,curbs,posts){if(!src)return{};const lim=src.opt.near||8e6,c=C,b=r.S.b,by=c.info.stride,cs=2,nx=Math.ceil((b.x1-b.x0)/cs)+1,ny=Math.ceil((b.y1-b.y0)/cs)+1,m=new Uint8Array(nx*ny),L=curbs?r.features.filter(f=>f.code==='RCFL'):[];
  for(const f of L)for(let i=1;i<f.v.length;i++){const p=f.v[i-1],q=f.v[i],k=Math.ceil(Math.hypot(q.x-p.x,q.y-p.y));for(let s=0;s<=k;s++){const x=Math.floor((p.x+(q.x-p.x)*s/(k||1)-b.x0)/cs),y=Math.floor((p.y+(q.y-p.y)*s/(k||1)-b.y0)/cs);for(let u=-2;u<=2;u++)for(let v=-2;v<=2;v++)if(x+u>=0&&y+v>=0&&x+u<nx&&y+v<ny)m[(y+v)*nx+x+u]=1;}}
  const inC=(X,Y)=>{const x=X-b.x0,y=Y-b.y0;return x>=0&&y>=0&&x<nx*cs&&y<ny*cs&&m[Math.floor(y/cs)*nx+Math.floor(x/cs)]===1;};let n=0;if(L.length)for(let i=0;i<c.n;i++)if(inC(c.x[i],c.y[i]))n++;
  const U=posts&&r.S.dens*by>=4?Eng.uprights(r.ses,by,Math.min(.62*lim,.94*lim-Math.min(n*by,.4*lim))):null,old=src.opt.clip;if(!L.length&&!(U&&U.est))return{};
  // along the curbs every point is kept if there is room for them, else every second, third and so on
  const room=.92*lim-(U?U.est:0),every=Math.max(1,Math.ceil(n*by/room));let turn=0;
  const clip=(E,N)=>{const x=E-c.ox,y=N-c.oy;if(!(U&&U.at(x,y))&&!(inC(x,y)&&turn++%every===0))return false;return!old||old.length<3||Load.inside(old,E,N);};
  const part=(o,f)=>{let n=0;const w=new Uint8Array(o.n);for(let i=0;i<o.n;i++)if(f(o.x[i],o.y[i])){w[i]=1;n++;}if(n===o.n)return{...o};const q={...o,n};for(const a of['x','y','z','I','C','NR','rgb'])if(o[a]){const A=o[a],m=a==='rgb'?3:1,B=q[a]=new A.constructor(n*m);for(let i=0,k=0;i<o.n;i++)if(w[i])for(let j=0;j<m;j++)B[k++]=A[i*m+j];}return q;};
  try{const o=await readAll(src.files,{...src.opt,clip,max:lim,origin:[c.ox,c.oy]},true);if(!o||o.info.full)return{};const p=U&&U.est?part(o,U.at):null;if(p){p.at=U.at;p.cut=U.cut;}return{near:L.length?U?part(o,inC):o:null,nearP:p};}catch(e){say('Reading the file again did not work, going on');return{};}}
const go=(c,o,part)=>{const before=ses&&ses.S,r=Eng.extract(c,{...o,thinBy:C.info.stride*C.n/c.n},say,ses);ses=r.ses;r.c=c;R=r;const m={m:o.groundOnly?'ground':'done',step:r.step,tag:o.tag,best:!!o.best,fine:!!o.fine,part,features:r.features,contours:r.contours,note:r.note,stats:r.stats},b=[];
      // the surface is sent only when it is a new one
      if(ses.S!==before||o.groundOnly){const g=r.S.dem;m.dem={x0:g.x0,y0:g.y0,cs:g.cs,nx:g.nx,ny:g.ny,v:g.v.slice()};m.away=r.S.away.v.slice();m.gen=++gen;b.push(m.dem.v.buffer,m.away.buffer);}post(m,b);};
/* Ultra fine on a scan that was thinned on loading: block by block with every point in the file. The surface and the picture stay those of the loaded points. */
async function fine(opt,quick){const c=C,by=c.info.stride,lim=src.opt.near||8e6,EDGE=40,skip=Fin.spare(c,by),B=Fin.blocks(c,by,.88*lim*skip,EDGE),wires=(!opt.step||opt.step==='trees'),part=!opt.step;
  // the loaded points give a first result, the ground for the page, and the overhead lines, which run from block to block
  if(part)go(quick||c,{...opt,best:false,fine:false},true);else if(!ses||!R)go(quick||c,{...opt,best:false,fine:false,groundOnly:true});
  let W=[];if(wires){if(!part||quick){const r=Eng.extract(c,{...opt,best:false,fine:false,step:'trees',thinBy:by},say,quick?null:ses);if(!quick)ses=r.ses;W=r.features;}else W=R.features;W=W.filter(f=>f.grp==='wire'||f.code==='UPP');}
  const keep=R,G=Fin.gather(),notes=new Set(),t0=Date.now();let used=0,dens=0,thinned=1;if(ses)for(const k of Object.keys(ses.memo))if(!['bld'].includes(k))delete ses.memo[k];
  try{for(let i=0;i<B.length;i++){const q=B[i];q.every*=skip;lead=`Block ${i+1} of ${B.length}: `;const old=src.opt.clip;let turn=0,o=null;
      const clip=(E,N)=>Fin.inside(q,E-c.ox,N-c.oy,EDGE)&&(!old||old.length<3||Load.inside(old,E,N))&&turn++%q.every===0;
      o=await readAll(src.files,{...src.opt,clip,max:lim,origin:[c.ox,c.oy]},true);if(C!==c)return;if(!o)continue;thinned=Math.max(thinned,q.every/skip);used+=o.n;
      const r=Eng.extract(o,{...opt,thinBy:q.every},say,null);dens=Math.max(dens,r.stats.gdens);r.note.forEach(t=>notes.add(t.replace(/ Run Trees.*$/,'')));G.add(q,r.features,r.contours);}}
  finally{lead='';}
  say('Joining the blocks');const P={...Eng.DEFAULTS,...opt};for(const k in Eng.FINE)P[k]=Math.min(P[k],Eng.FINE[k]);const g=G.done(P,P);let F=g.F;
  if(wires){const pole=F.filter(f=>f.grp==='pole');for(const w of W){const at=p=>pole.reduce((a,f)=>{const d=Math.hypot(f.x-p.x,f.y-p.y);return d<a[0]?[d,f]:a;},[4,null])[1];
      if(w.kind==='line'){for(const v of w.v){const f=at(v);if(f){v.x=f.x;v.y=f.y;v.z=f.z;}}F.push(w);}else if(opt.poles!==false){const f=at(w);if(!f){F.push(w);pole.push(w);}else if(f.code==='ULP')Object.assign(f,{code:'UPP',why:w.why,alt:w.alt,q:Math.max(f.q,w.q)});}}}
  F.forEach((f,i)=>{f.id=i+1;f.on=f.q>=P.minQ;});if(thinned>1)notes.add(`The densest blocks were too full to hold, so 1 of every ${thinned*skip} points was used there.`);else if(skip>1)notes.add(`This scan has more points than help, so 1 of every ${skip} was used. That still leaves about 60 per sq ft or more.`);
  R=keep;post({m:'done',step:opt.step||'all',tag:opt.tag,best:true,fine:true,blocks:B.length,skip:thinned*skip,features:F,contours:g.K,note:[...notes],stats:{...R.stats,used,gdens:dens,ms:Date.now()-t0}});}
// what shows of the scan: points outside the slice count as noise for snapping and measuring, but not for the ground below. A photo shows it all
let slice=null;const outside=i=>{const s=slice,q=s.line,z=C.z[i];if(s.z0!=null&&z<s.z0||s.z1!=null&&z>s.z1)return true;if(s.boxes&&!s.boxes.some(b=>{const x=C.x[i]-b.x,y=C.y[i]-b.y,a=x*b.ux+y*b.uy,c=y*b.ux-x*b.uy;return a>=0&&a<=b.l&&c>=0&&c<=b.d;}))return true;if(!q)return false;const x=C.x[i]-q.x,y=C.y[i]-q.y,a=x*q.ux+y*q.uy;return a<0||a>q.l||Math.abs(y*q.ux-x*q.uy)>s.w/2;};
let hide=null;const part=d=>{const all=R?cls:()=>0,L=d.a&&d.a.o?d.a:d,s=slice&&L.at==null,h=hide&&L.at==null,K=C.K||C.C;return{c:C,all,cls:s||h?i=>s&&outside(i)||h&&hide[K[i]]?2:all(i):all,tiles:view.tiles,T:view.T};};
/* classes: what the file came with, and those the app makes, which are kept beside them in C.K. Extract topo does not read C.K: its own search for the ground is finer.
   A file this app wrote is taken the same way */
const tally=A=>{const h=new Array(256).fill(0);for(let i=0;i<C.n;i++)h[A[i]]++;return h;};let own=null,filed=false;
const kinds=()=>({state:own.state,made:!!C.K,filed,weak:C.K?C.weak:0,count:C.K?tally(C.K):own.count,hand:C.H?tally(C.H):null,ai:C.ai||''});
// the labels someone gave by hand win over what any network says
const keepHand=()=>{if(C.H&&C.K)for(let i=0;i<C.n;i++)if(C.H[i])C.K[i]=C.H[i];};
function classify(){const part=own.state==='ground',g=Eng.groundOf(C,part?'auto':'filter',say),r=Cls.run(C,g.b,(x,y)=>g.dem.bil(x,y),say),K=r.cls;let weak=0;filed=false;
  // the ground, water and bridges somebody already named stay as they are
  if(part)for(let i=0;i<C.n;i++){const k=C.C[i];if(k>1&&k!==12)K[i]=k===8?2:k;else if(K[i]===2)K[i]=1;}
  for(let i=0;i<C.n;i++)if(r.sure[i]<60)weak++;C.K=K;C.weak=weak/C.n;C.ai='';keepHand();}
async function classifyAI(){const part=own.state==='ground',o=runtime(),r=await Rl.classify(o,AI,C,say),K=r.cls;let weak=0;filed=false;
  if(part)for(let i=0;i<C.n;i++){const k=C.C[i];if(k>1&&k!==12)K[i]=k===8?2:k;}
  for(let i=0;i<C.n;i++)if(r.sure[i]<60)weak++;C.K=K;C.weak=weak/C.n;C.ai=AI.name+' ('+(AI.how==='webgpu'?'graphics chip':'processor')+`, ${r.runs} blocks)`;keepHand();}
const cmd={
  async classify(d){if(!C)return;const t=Date.now(),mine=C;if(d&&d.ai&&AI)await classifyAI();else classify();gen++;if(C===mine)post({m:'classed',gen,k:kinds(),ms:Date.now()-t});},
  /* a model file of their own, trained on their labels */
  async ai(d){if(!d.buf){AI=null;post({m:'ai',off:true});return;}try{const o=runtime();say('Opening your AI model',0);const M=await Rl.open(o,d.buf,say);AI={...M,name:d.name};post({m:'ai',ok:true,name:d.name,cfg:M.cfg,how:M.how});}catch(e){AI=null;post({m:'ai',ok:false,name:d.name,error:/importScripts|Failed to execute|NetworkError|load/i.test(e.message)?'ONNX Runtime, which runs the model, could not be fetched. It needs the internet the first time.':e.message});}},
  /* labels by hand, for training: what the box on the screen holds, the front points only when the depth picture comes with it */
  label(d){if(!C)return;if(!C.K)C.K=Uint8Array.from(C.C);if(!C.H)C.H=new Uint8Array(C.n);const u=Rl.label(C,C.K,C.H,d.s,slice?outside:null);if(u.i.length){labUndo.push(u);if(labUndo.length>30)labUndo.shift();}gen++;post({m:'labelled',gen,n:u.i.length,k:kinds(),can:labUndo.length>0});},
  unlabel(){if(!C||!labUndo.length)return;Rl.unlabel(C.K,C.H,labUndo.pop());gen++;post({m:'labelled',gen,n:-1,k:kinds(),can:labUndo.length>0});},
  unclass(){if(!C)return;C.K=null;gen++;post({m:'classed',gen,k:kinds(),ms:0});},
  /* one object on its own as LAZ: every point in a box and in a strip round it. A scan that was thinned on loading is read again for it, so nothing is missing */
  async object(d){const c=C,no=why=>post({m:'object',id:d.id,error:why});if(!c)return no('none');const{box:b,pad}=d,at=(x,y,p)=>{const X=x-b.x,Y=y-b.y,s=X*b.ux+Y*b.uy,t=Y*b.ux-X*b.uy;return s>=-p&&t>=-p&&s<=b.l+p&&t<=b.d+p;},most=3e6;let o=c;
    if(c.info.stride>1){if(!src)return no('none');const old=src.opt.clip;try{o=await readAll(src.files,{...src.opt,clip:(E,N)=>at(E-c.ox,N-c.oy,pad)&&(!old||old.length<3||Load.inside(old,E,N)),max:most,origin:[c.ox,c.oy]},true);}catch(e){if(!/No points fall/.test(e.message))throw e;o=null;}if(C!==c)return;if(!o)return no('none');if(o.info.full||o.info.stride>1)return no('big');}
    const L=[];let mine=0;for(let i=0;i<o.n;i++)if(at(o.x[i],o.y[i],pad)){L.push(i);if(at(o.x[i],o.y[i],0))mine++;if(L.length>most)return no('big');}if(!mine)return no('none');say('Writing the LAZ file');const q={n:L.length,ox:o.ox,oy:o.oy,rgb:null};for(const k of['x','y','z','I','C','NR'])q[k]=L.map(i=>o[k][i]);if(o.rgb){q.rgb=new Uint8Array(L.length*3);L.forEach((i,k)=>{for(let j=0;j<3;j++)q.rgb[k*3+j]=o.rgb[i*3+j];});}
    post({m:'object',id:d.id,n:q.n,mine,blob:new Blob(Laz.write(q,d.wkt,{...d.about,points:mine}),{type:'application/octet-stream'})});},
  las(d){if(C)post({m:'las',train:!!d.train,blob:new Blob(Load.write(C,C.K||C.C,d.wkt,say,!!C.K&&own.state!=='ground',d.train?C.H:null),{type:'application/octet-stream'})});},
  slice(d){slice=d.s;},
  measure(d){let r=null;try{if(C&&view){Sn=Sn||CSTPSnap();const S=part(d);r=d.mode==='high'?Sn.high(S,d.a):d.mode==='tilt'?Sn.tilt(S,d.a):Sn.between(S,d.a,d.b);}}finally{post({m:'measure',id:d.id,r});}},
  async load({files,opt}){R=null;C=null;Q=null;ses=null;src={files,opt};C=await readAll(files,opt);if(C.info.scheme!==undefined)src.opt={...opt,scheme:C.info.scheme};
    say('Preparing the view');const b=Eng.bounds(C),dens=Eng.density(C,b);view=Til.arrange(C,b);filed=!!C.info.made;if(filed){C.K=C.C;C.C=C.C.map(k=>k===7||k===18?k:0);C.weak=0;}{const h=tally(C.C);own={count:h,state:Cls.state(h)};}if(opt.classify&&!filed)classify();C.info.classes=kinds();const q=(a,p)=>{const s=[],k=Math.max(1,C.n/20000|0);for(let i=0;i<C.n;i+=k)s.push(a[i]);s.sort((x,y)=>x-y);return p.map(t=>s[Math.floor(t*(s.length-1))]);};gen++;
    const d={n:C.n,ox:C.ox,oy:C.oy,rgb:!!C.rgb,gen,...view,zr:q(C.z,[.01,.97]),ir:q(C.I,[.02,.98])};slice=hide=null;post({m:'cloud',d,b,stations:stand.map(({slice,...s})=>s),info:{...C.info,stations:undefined},n:C.n,dens});},
  /* Quick runs once over a thin copy of a big scan. Best uses every loaded point and the extra passes; on a full run of a big scan it shows the quick result first. */
  async extract({opt}){const big=C.n>QUICK,quick=()=>Q||(Q=Til.thin(C,Math.ceil(C.n/QUICK)));
    if(opt.fine&&!opt.groundOnly&&C.info.stride>1&&src){await fine(opt,big?quick():null);return;}
    if(!big||opt.best||opt.groundOnly){
      if(big&&opt.best&&!opt.step&&!opt.groundOnly){go(quick(),{...opt,best:false},true);ses=null;R=null;}Q=null;
      const at=s=>!opt.step||opt.step===s,cu=opt.curbs!==false&&at('curbs'),po=opt.posts!==false&&at('trees');
      if(opt.best&&!opt.groundOnly&&C.info.stride>1&&(cu||po)){const mine=C,o={...opt,thinBy:C.info.stride};if(opt.first&&!opt.step&&!big)go(C,{...opt,best:false},true);let r=null;if(cu){r=Eng.extract(C,{...o,step:'curbs'},say,ses);ses=r.ses;}const L=r&&r.features;if(po){r=Eng.extract(C,{...o,step:'trees',best:false},say,ses);ses=r.ses;}
        const got=await closer({...r,features:L||[]},cu,po);if(C!==mine)return;if(cu){ses.near=got.near;delete ses.memo.close;}if(po){ses.nearP=got.nearP;delete ses.memo.poles;delete ses.memo.trees;}}
      go(C,opt);}
    else go(quick(),opt);},
  view({need,gen:g}){if(!C||g!==gen)return;const list=[],b=[];for(const[t,l]of need){const d=Til.chunk(C,view,view.tiles[t],l,cls);list.push([t,d]);b.push(...bufs(d));}post({m:'points',gen,list},b);},
  // a curb the user clicked, and others like it; both work on the ground found by Extract topo
  trace(d){if(!R)return;const r=Eng.trace(R.c,R.S,d);post({m:'trace',id:d.id,r});},
  more(d){if(!R)return;say('Looking for more curbs like this',0);post({m:'more',h:d.h,r:Eng.more(R.c,R.S,d,say)});},
  // the points round one spot for its elevation view: all of them close in, thinned further out
  snip({x,y,near,far,id}){if(!C)return;const a=[],b=[],T=view.T,N=ses&&ses.nearP&&ses.nearP.at(x,y)?ses.nearP:null;
    if(N){const L=[],q=[];for(let i=0;i<N.n;i++){const d=Math.max(Math.abs(N.x[i]-x),Math.abs(N.y[i]-y));if(d<=far)(d<=near?L:q).push(i);}const thin=(L,m)=>{const k=Math.max(1,L.length/m),o=[];for(let i=0;i<L.length;i+=k)o.push(L[i|0]);return o;},K=thin(L,40000).concat(thin(q,20000)),e=[];
      for(let i=0;i<C.n;i++)if(Math.abs(C.x[i]-x)<=far&&Math.abs(C.y[i]-y)<=far&&!N.at(C.x[i],C.y[i]))e.push(i);const E=thin(e,20000),n=K.length+E.length,P=new Float32Array(n*3),c=new Uint8Array(n),col=C.rgb&&N.rgb,rgb=col?new Uint8Array(n*3):null,put=(s,p,i,k)=>{P[i*3]=s.x[p]-x;P[i*3+1]=s.y[p]-y;P[i*3+2]=s.z[p];c[i]=k;if(rgb)for(let j=0;j<3;j++)rgb[i*3+j]=s.rgb[p*3+j];};
      K.forEach((p,i)=>{const d=N.z[p]-R.S.dem.bil(N.x[p],N.y[p]);put(N,p,i,N.C[p]===7||N.C[p]===18||d<-3?2:d<.3?1:0);});E.forEach((p,i)=>put(C,p,K.length+i,cls(p)));post({m:'snip',id,P,c,rgb},[P.buffer,c.buffer].concat(rgb?[rgb.buffer]:[]));return;}
    for(const t of view.tiles){if(t.x0>x+far||t.x0+T<x-far||t.y0>y+far||t.y0+T<y-far)continue;for(let i=t.o,e=t.o+t.n;i<e;i++){const d=Math.max(Math.abs(C.x[i]-x),Math.abs(C.y[i]-y));if(d<=near)a.push(i);else if(d<=far)b.push(i);}}
    const cut=(L,m)=>{const k=Math.max(1,L.length/m),o=[];for(let i=0;i<L.length;i+=k)o.push(L[i|0]);return o;},L=cut(a,40000).concat(cut(b,30000)),n=L.length,P=new Float32Array(n*3),c=new Uint8Array(n),rgb=C.rgb?new Uint8Array(n*3):null;L.forEach((p,i)=>{P[i*3]=C.x[p]-x;P[i*3+1]=C.y[p]-y;P[i*3+2]=C.z[p];c[i]=cls(p);if(rgb)for(let j=0;j<3;j++)rgb[i*3+j]=C.rgb[p*3+j];});
    post({m:'snip',id,P,c,rgb},[P.buffer,c.buffer].concat(rgb?[rgb.buffer]:[]));},
  // photo view: one photo out of the file, the points seen from one spot, the scan point behind a click, and where a person would stand
  async photo({s,i,key}){const q=stand[s];try{const b=await Load.blob(q.slice,q.imgs[i]);post({m:'photo',key,i,b,type:q.imgs[i].type},[b.buffer]);}catch(e){post({m:'photo',key,bad:true});}},
  around(d){if(!C)return;const r=Pan.around(C,R?cls:null,d);post({m:'around',id:d.id,...r},[r.depth.buffer,r.rgba.buffer]);},
  ray(d){if(C)post({m:'ray',id:d.id,p:Pan.ray(C,R?cls:null,d)});},
  // the corner or edge of flat surfaces nearest to a line of sight. An answer always goes back, so no click is left waiting
  // all: what else is in reach, for the pointer to choose from. eye: the spot itself, for the round photo
  snap(d){let p=null,more=[],at=null;try{if(C&&view){Sn=Sn||CSTPSnap();const S=part(d);if(d.eye){at=Sn.spot(S,d);if(at)post({m:'snap',id:d.id,early:true,at});}if(d.from)p=Sn.square(S,d);
      if(!p||d.all){const r=d.round?Sn.solid(S,d):null,o=r&&(d.round==='both'||d.round===true||d.round===r.kind)?r:null,f=d.want&&(!o||d.all)?Sn.find(S,d):null;let L=[o,f];if(d.all&&d.want==='both'&&f&&f.kind==='corner')L.push(Sn.find(S,{...d,want:'edge'}));L=L.filter(Boolean);if(!p)p=L.shift()||null;if(d.all)more=L;}
      if(!p&&d.any)p=Sn.touch(S,d);if(d.eye&&p&&p.z!=null)at=[p.x,p.y,p.z];}}finally{post({m:'snap',id:d.id,p,more,at});}},
  hide(d){hide=null;if(d.L&&d.L.length){hide=new Uint8Array(256);for(const k of d.L)hide[k]=1;}},
  // building outline: one wall from two clicks on it, and the ground at spots along the walls
  wall(d){let r=null;try{if(C&&view){Sn=Sn||CSTPSnap();r=Sn.walls(part(d),d.a,d.b);}}finally{post({m:'wall',id:d.id,two:!!d.b,r});}},
  // the whole wall under the pointer, shown before a click
  face(d){let r=null;try{if(C&&view){Sn=Sn||CSTPSnap();r=Sn.facing(part(d),d.a);}}finally{post({m:'face',id:d.id,r});}},
  // a beam or column from a click, others like it, and how high things stand inside an outline
  member(d){let r={error:'none'};try{if(C&&view){Sn=Sn||CSTPSnap();const M=CSTPMember(Sn),S=part(d);r=M.find(S,d);if(d.like&&!r.error)r={list:M.similar(S,r,d)};}}finally{post({m:'member',id:d.id,like:!!d.like,r});}},
  // scan points in a thin slab, laid flat, beside a section of a part
  slab(d){let p=null;try{if(C&&view){Sn=Sn||CSTPSnap();p=CSTPMember(Sn).slab(part(d),d);}}finally{post({m:'slab',id:d.id,key:d.key,p});}},
  // doors and windows in the walls along a line
  openings(d){let r=null;try{if(C&&view){Sn=Sn||CSTPSnap();r=CSTPOpenings(Sn).find(part(d),d);}}finally{post({m:'openings',id:d.id,r});}},
  // boxes, round shapes and slopes fitted to a part of the scan and joined to one solid; and the shapes of a solid joined again
  async solid(d){let r=null;const c=C;try{if(C&&view){const S=part(d),So=CSTPSolid(getManifold),b=d.box,e=d.eye,K=C.K||C.C,on=b?(x,y)=>{const X=x-b.x,Y=y-b.y,s=X*b.ux+Y*b.uy,t=Y*b.ux-X*b.uy;return s>=0&&t>=0&&s<=b.l&&t<=b.d;}:(x,y,z)=>{const f=q=>q[0]*x+q[1]*y+q[2]*z+q[3],w=f(e.w);if(w<=.02)return false;const u=f(e.u)/w,v=f(e.v)/w;return u>=e.r[0]&&u<=e.r[1]&&v>=e.r[2]&&v<=e.r[3];};
    // what is hidden or cut off by the Box is left out, and so are plants, noise and the ground
    const g=So.gather(C,on,(i,low)=>K[i]===7||K[i]===18||(low?K[i]>=3&&K[i]<=5:K[i]>=2&&K[i]<=5||S.cls(i)===2),d.lo,d.hi,!!e);r=g.error?g:await So.fit(g.P,{floor:g.floor,under:g.under,detail:d.detail,form:d.form,one:!!e},say);if(C!==c)r=null;}}finally{post({m:'solid',id:d.id,r});}},
  /* an earlier scan of the same place is read, compared with this one and let go again */
  async watch(d){let r=null,o=null;try{if(!C)throw new Error('Open a scan first.');o=await readAll(d.files,{...src.opt,near:undefined,classify:false,scheme:undefined,legend:undefined,origin:[C.ox,C.oy]},true);if(!o)r={error:'place'};else{const skip=c=>[3,4,5,7,9,18,68,69].includes(c),K=C.K||C.C,L=o.C,now={n:C.n,x:C.x,y:C.y,z:C.z,use:i=>!skip(K[i])},was={n:o.n,x:o.x,y:o.y,z:o.z,use:i=>!skip(L[i])},B=d.steady||[],steady=(x,y)=>B.some(b=>{const X=x-b.x,Y=y-b.y,s=X*b.ux+Y*b.uy,t=Y*b.ux-X*b.uy;return s>=0&&t>=0&&s<=b.l&&t<=b.d;});
    r=CSTPMonitor().compare(now,was,{how:d.how,regError:d.err,steady},say);if(!r.error){const a=new Float32Array(r.L.length*10);r.L.forEach((q,i)=>a.set([...q.p,...q.n,q.d,q.e,q.lod,q.reg],i*10));r={...r,L:a,lie:undefined};}}}catch(e){r={error:/No points fall/.test(e.message)?'place':/memory|allocation|Invalid typed array length/i.test(e.message)?'There is not enough memory for both scans. Set a smaller area first.':String(e.message||e)};}finally{post({m:'watch',id:d.id,r},r&&r.L?[r.L.buffer]:[]);}},
  async join(d){let r=null;try{r=await CSTPSolid(getManifold).again(d.shapes,d.floor);}finally{post({m:'join',id:d.id,r});}},
  tall(d){let r=null;try{if(C&&view){Sn=Sn||CSTPSnap();r=CSTPMember(Sn).tall(part(d),d.P);}}finally{post({m:'tall',id:d.id,r});}},
  foot(d){let r={z:d.pts.map(()=>null)};try{if(C&&view){Sn=Sn||CSTPSnap();r=Sn.foot(part(d),d.pts,d.closed);}}finally{post({m:'foot',id:d.id,...r});}},
  // the height of the scan at each of a line's shots, where it lies: the q quantile of the points within r ft (high for a top of
  // curb, low for a flow line), leaving out what is well off the ground
  zs(d){const r=d.r||.35,q=d.q==null?.5:d.q,z=d.pts.map(()=>null);try{if(C&&view){const T=view.T;d.pts.forEach(([x,y],k)=>{const v=[];for(const t of view.tiles){if(t.x0>x+r||t.x0+T<x-r||t.y0>y+r||t.y0+T<y-r)continue;for(let i=t.o,e=t.o+t.n;i<e;i++){const dx=C.x[i]-x,dy=C.y[i]-y;if(dx*dx+dy*dy>r*r||cls(i)===2)continue;if(R&&Math.abs(C.z[i]-R.S.dem.bil(x,y))>1.5)continue;v.push(C.z[i]);}}
      if(v.length>=3){v.sort((a,b)=>a-b);z[k]=v[Math.min(v.length-1,Math.floor(q*(v.length-1)+.5))];}});}}finally{post({m:'zs',id:d.id,z});}},
  // the trunk of a tree at breast height, on every point there is near it
  trunk(d){let r=null;try{if(C&&view){Sn=Sn||CSTPSnap();const S={c:C,cls:R?cls:()=>0,tiles:view.tiles,T:view.T},g=R?R.S.dem.bil(d.x,d.y):Sn.foot(S,[[d.x,d.y]],false).z[0]??d.z;let P=Sn.around(S,d.x,d.y,g);const N=ses&&ses.nearP;if(N){const Q=[];for(let i=0;i<N.n;i++){const h=N.z[i]-g;if(h>3&&h<6.2&&Math.hypot(N.x[i]-d.x,N.y[i]-d.y)<7)Q.push([N.x[i],N.y[i],h]);}if(Q.length>P.length)P=Q;}r=CSTPTrunk().measure(P,d.x,d.y);}}finally{post({m:'trunk',id:d.id,f:d.f,r});}},
  // what the photos need to know about one item: which spots see it, and for a sign where its panel is
  sight(d){let see=null,p=null;try{if(C&&view){Sn=Sn||CSTPSnap();const S={c:C,cls:R?cls:()=>0,tiles:view.tiles,T:view.T};if(d.sign)p=Sn.panel(S,d.x,d.y,d.z,d.h||8);see=Sn.clear(S,d.eyes,p?p.p[0]:d.x,p?p.p[1]:d.y,p?[p.p[2]-p.h*.3,p.p[2],p.p[2]+p.h*.3]:d.zs);}}finally{post({m:'sight',id:d.id,see,panel:p});}},
  spot({x,y,id}){if(!C)return;const z=[];for(let r=3;r<40&&z.length<8;r*=2){z.length=0;for(let i=0;i<C.n;i++)if(Math.abs(C.x[i]-x)<r&&Math.abs(C.y[i]-y)<r)z.push(C.z[i]);}z.sort((a,b)=>a-b);post({m:'spot',id,x,y,z:z.length?z[z.length*.05|0]:null});},
  // points in a strip from a to b, w ft either side: [distance along, elevation, class]
  section({a,b,w,id}){if(!C)return;const L=Math.hypot(b[0]-a[0],b[1]-a[1])||1,ux=(b[0]-a[0])/L,uy=(b[1]-a[1])/L,o=[];for(let i=0;i<C.n;i++){const dx=C.x[i]-a[0],dy=C.y[i]-a[1],s=dx*ux+dy*uy;if(s<0||s>L||Math.abs(dx*uy-dy*ux)>w)continue;o.push(s,C.z[i],cls(i));if(o.length>90000)break;}post({m:'section',id,L,p:new Float32Array(o)});}
};
return async d=>{try{await cmd[d.m](d);}catch(e){post({m:'error',name:e&&e.name,t:/allocation|memory|invalid array length/i.test(e.message)?'The browser ran out of memory. Load fewer points, or set a smaller area first.':e.message});}};
}
if(typeof module!=='undefined')module.exports=CSTPWorker;
