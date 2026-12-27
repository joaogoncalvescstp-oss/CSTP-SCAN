/* Background thread: holds the full cloud, runs the reader and the engine. */
/* pool, when there is one, searches the blocks of Ultra fine at the same time (cad/engine). */
function CSTPWorker(post,getLazPerf,pool){
const Crs=CSTPCrs(),Load=CSTPLoad(Crs,getLazPerf),Eng=CSTPEngine(),Til=CSTPTiles(),Pan=CSTPPano(),Fin=CSTPFine(Eng),QUICK=1500001;let stand=[],C=null,R=null,last=0,Q=null,ses=null,src=null,view=null,gen=0;
// d: numbers to show with it, such as how many curbs were found so far. One block's own counts would mislead, so only what was read is told there
let lead='';const say=(t,p,d)=>{if(t)t=lead+t;if(lead&&d&&!d.of){if(!t)return;d=undefined;}const n=Date.now();if(p===undefined||p===0||n-last>120){last=n;post({m:'say',t,p,d});}};
// ground, above ground or noise. A quick run only sorted some of the points; the rest follow from the ground it found
const cls=p=>{if(!R)return 0;if(R.c===C)return R.cls[p];const d=C.z[p]-R.S.dem.bil(C.x[p],C.y[p]);return C.C[p]===7||C.C[p]===18||d<-3?2:d<.6?1:0;};
const readAll=async(files,opt,near)=>{const parts=[];const list=[];
    // a short list of class names goes with the scan, it is not a scan
    {const rest=[];for(const f of files){const l=/\.txt$/i.test(f.name)&&f.size<20000?Load.legend(await f.text()):null;if(l)opt={...opt,legend:l};else if(files.length<2||!/\.(xml|json|md|pdf)$/i.test(f.name))rest.push(f);}if(!rest.length)throw new Error('This is a list of class names. Open it together with the scan it belongs to.');files=rest;}
    for(const f of files){say('Opening '+f.name,0);
      // peek first, so a set of large scans is never in memory all at once
      const h=new Uint8Array(await f.slice(0,4).arrayBuffer()),box=h[0]===0x50&&h[1]===0x4b||h[0]===0x1f&&h[1]===0x8b;if(box)list.push(...(await Load.unpack(await f.arrayBuffer(),f.name)).map((q,i)=>({...q,slice:async(a,b)=>(await(await Load.unpack(await f.arrayBuffer(),f.name))[i].read()).slice(a,b)})));else list.push({name:f.name,read:()=>h[0]===0x4c&&h[1]===0x41&&h[2]===0x53||h[0]===0x70&&h[1]===0x6c&&h[2]===0x79?{kind:h[0]===0x70?'ply':'las',size:f.size,slice:(a,b)=>f.slice(a,b).arrayBuffer()}:f.arrayBuffer(),slice:(a,b)=>f.slice(a,b).arrayBuffer()});}
    const sts=[];
    for(const f of list){say('Opening '+f.name,0);const o={...opt,max:near?Math.max(1,opt.max-parts.reduce((s,p)=>s+p.n,0)):Math.floor(opt.max/list.length)};if(parts[0])o.origin=[parts[0].ox,parts[0].oy];try{const p=await Load.read(await f.read(),f.name,o,say);parts.push(p);for(const s of p.info.stations||[])sts.push({...s,name:list.length>1?f.name.replace(/\.[^.]*$/,'')+(p.info.stations.length>1?' '+s.name:''):s.name,slice:f.slice});}catch(e){if(list.length>1&&/No points fall/.test(e.message))continue;throw list.length>1?new Error(f.name+': '+e.message):e;}}
    if(!parts.length){if(near)return null;throw new Error('No points fall inside the area.');}
    let c=parts[0];if(parts.length>1){const n=parts.reduce((s,p)=>s+p.n,0),j={...c,n};for(const k of['x','y','z','I','C','NR','rgb']){if(k==='rgb'&&!parts.every(p=>p.rgb)){j.rgb=null;continue;}const w=k==='rgb'?3:1,a=new c[k].constructor(n*w);let o=0;for(const p of parts){a.set(p[k].subarray(0,p.n*w),o);o+=p.n*w;}j[k]=a;}j.labels=parts.every(p=>p.labels);j.info={...c.info,name:list.length+' files',total:parts.reduce((s,p)=>s+p.info.total,0),stride:Math.max(...parts.map(p=>p.info.stride)),full:parts.some(p=>p.info.full)};c=j;}if(!near)stand=sts;return c;
};
/* an area with more points than there is room for: the reader stopped when it was full, so count them and read again, evenly thinned */
async function even(files,opt){let n=0,turn=0;const at=(E,N)=>Load.inside(opt.clip,E,N);try{await readAll(files,{...opt,clip:(E,N)=>{if(at(E,N))n++;return false;}},true);}catch(e){if(!/No points fall/.test(e.message))throw e;}
  const every=Math.max(1,Math.ceil(n/opt.max)),o=await readAll(files,{...opt,clip:(E,N)=>at(E,N)&&turn++%every===0},true);o.info.stride=every;o.info.total=n;o.info.full=false;return o;}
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
/* one block of Ultra fine: every point in it and its margin, read from the file and searched */
const EDGE=40;
async function piece(from,q,lim,org,opt){const old=from.opt.clip;let turn=0;const clip=(E,N)=>Fin.inside(q,E-org[0],N-org[1],EDGE)&&(!old||old.length<3||Load.inside(old,E,N))&&turn++%q.every===0,mine=C;
  const o=await readAll(from.files,{...from.opt,clip,max:lim,origin:org},true);if(!o||C!==mine)return null;const r=Eng.extract(o,{...opt,thinBy:q.every},say,null);return{used:o.n,gdens:r.stats.gdens,note:r.note,features:r.features,contours:r.contours};}
/* Ultra fine on a scan that was thinned on loading: block by block with every point in the file. The surface and the picture stay those of the loaded points. */
async function fine(opt,quick){const c=C,by=c.info.stride,lim=src.opt.near||8e6,skip=Fin.spare(c,by),B=Fin.blocks(c,by,.88*lim*skip,EDGE),wires=(!opt.step||opt.step==='trees'),part=!opt.step;
  // the loaded points give a first result, the ground for the page, and the overhead lines, which run from block to block
  if(part)go(quick||c,{...opt,best:false,fine:false},true);else if(!ses||!R)go(quick||c,{...opt,best:false,fine:false,groundOnly:true});
  let W=[];if(wires){if(!part||quick){const r=Eng.extract(c,{...opt,best:false,fine:false,step:'trees',thinBy:by},say,quick?null:ses);if(!quick)ses=r.ses;W=r.features;}else W=R.features;W=W.filter(f=>f.grp==='wire'||f.code==='UPP');}
  const keep=R,G=Fin.gather(),notes=new Set(),t0=Date.now();let used=0,dens=0,thinned=1;if(ses)for(const k of Object.keys(ses.memo))if(!['bld'].includes(k))delete ses.memo[k];
  for(const q of B)q.every*=skip;
  const add=(q,r)=>{if(!r)return;thinned=Math.max(thinned,q.every/skip);used+=r.used;dens=Math.max(dens,r.gdens);r.note.forEach(t=>notes.add(t.replace(/ Run Trees.*$/,'')));G.add(q,r.features,r.contours);};
  try{if(pool&&B.length>1){const all=await pool(B,q=>({m:'block',files:src.files,opt:src.opt,q,lim,org:[c.ox,c.oy],xo:opt}),src,(n,of,t)=>say(t>1?`Searching ${of} blocks, ${t} at a time`:`Searching ${of} blocks`,n/of));if(C!==c)return;B.forEach((q,i)=>add(q,all[i]));}
    else for(let i=0;i<B.length;i++){lead=`Block ${i+1} of ${B.length}: `;const r=await piece(src,B[i],lim,[c.ox,c.oy],opt);if(C!==c)return;add(B[i],r);}}
  finally{lead='';}
  say('Joining the blocks');const P={...Eng.DEFAULTS,...opt};for(const k in Eng.FINE)P[k]=Math.min(P[k],Eng.FINE[k]);const g=G.done(P,P);let F=g.F;
  if(wires){const pole=F.filter(f=>f.grp==='pole');for(const w of W){const at=p=>pole.reduce((a,f)=>{const d=Math.hypot(f.x-p.x,f.y-p.y);return d<a[0]?[d,f]:a;},[4,null])[1];
      if(w.kind==='line'){for(const v of w.v){const f=at(v);if(f){v.x=f.x;v.y=f.y;v.z=f.z;}}F.push(w);}else if(opt.poles!==false){const f=at(w);if(!f){F.push(w);pole.push(w);}else if(f.code==='ULP')Object.assign(f,{code:'UPP',why:w.why,alt:w.alt,q:Math.max(f.q,w.q)});}}}
  F.forEach((f,i)=>{f.id=i+1;f.on=f.q>=P.minQ;});if(thinned>1)notes.add(`The densest blocks were too full to hold, so 1 of every ${thinned*skip} points was used there.`);else if(skip>1)notes.add(`This scan has more points than help, so 1 of every ${skip} was used. That still leaves about 60 per sq ft or more.`);
  {const n=f=>F.filter(f).length,d={used};if(!opt.step||opt.step==='curbs'){d.curbs=n(f=>f.code==='RCFL');d.walls=n(f=>f.code==='TTW');}if(!opt.step||opt.step==='buildings')d.buildings=n(f=>f.code==='BLD');if(wires){d.trees=n(f=>f.grp==='tree');d.poles=n(f=>f.grp==='pole');}if(!opt.step||opt.step==='slopes')d.contours=g.K.length;say('',undefined,d);}
  R=keep;post({m:'done',step:opt.step||'all',tag:opt.tag,best:true,fine:true,blocks:B.length,skip:thinned*skip,features:F,contours:g.K,note:[...notes],stats:{...R.stats,used,gdens:dens,ms:Date.now()-t0}});}
const cmd={
  async load({files,opt}){R=null;C=null;Q=null;ses=null;src={files,opt};C=await readAll(files,opt);if(C.info.full&&opt.clip&&opt.clip.length>2){C=null;C=await even(files,opt);}if(C.info.scheme!==undefined)src.opt={...opt,scheme:C.info.scheme};
    say('Preparing the view');const b=Eng.bounds(C),dens=Eng.density(C,b);view=Til.arrange(C,b);const q=(a,p)=>{const s=[],k=Math.max(1,C.n/20000|0);for(let i=0;i<C.n;i+=k)s.push(a[i]);s.sort((x,y)=>x-y);return p.map(t=>s[Math.floor(t*(s.length-1))]);};gen++;
    const d={n:C.n,ox:C.ox,oy:C.oy,rgb:!!C.rgb,gen,...view,zr:q(C.z,[.01,.97]),ir:q(C.I,[.02,.98])};post({m:'cloud',d,b,stations:stand.map(({slice,...s})=>s),info:{...C.info,stations:undefined},n:C.n,dens});},
  /* Quick runs once over a thin copy of a big scan. Best uses every loaded point and the extra passes; on a full run of a big scan it shows the quick result first. */
  async extract({opt}){const big=C.n>QUICK,quick=()=>Q||(Q=Til.thin(C,Math.ceil(C.n/QUICK)));
    if(opt.fine&&!opt.groundOnly&&C.info.stride>1&&src){await fine(opt,big?quick():null);return;}
    if(!big||opt.best||opt.groundOnly){
      if(big&&opt.best&&!opt.step&&!opt.groundOnly&&!opt.noFirst){go(quick(),{...opt,best:false},true);ses=null;R=null;}Q=null;
      const at=s=>!opt.step||opt.step===s,cu=opt.curbs!==false&&at('curbs'),po=opt.posts!==false&&at('trees');
      if(opt.best&&!opt.groundOnly&&C.info.stride>1&&(cu||po)){const mine=C,o={...opt,thinBy:C.info.stride};if(opt.first&&!opt.step&&!big)go(C,{...opt,best:false},true);let r=null;if(cu){r=Eng.extract(C,{...o,step:'curbs'},say,ses);ses=r.ses;}const L=r&&r.features;if(po){r=Eng.extract(C,{...o,step:'trees',best:false},say,ses);ses=r.ses;}
        const got=await closer({...r,features:L||[]},cu,po);if(C!==mine)return;if(cu){ses.near=got.near;delete ses.memo.close;}if(po){ses.nearP=got.nearP;delete ses.memo.poles;delete ses.memo.trees;}}
      go(C,opt);}
    else go(quick(),opt);},
  // an even sample of the scan, for a picture of it
  sample({max}){const k=Math.max(1,C.n/max),n=Math.floor(C.n/k),P=new Float32Array(n*3),rgb=C.rgb?new Uint8Array(n*3):null;for(let i=0;i<n;i++){const p=Math.floor(i*k);P[i*3]=C.x[p];P[i*3+1]=C.y[p];P[i*3+2]=C.z[p];if(rgb)for(let j=0;j<3;j++)rgb[i*3+j]=C.rgb[p*3+j];}post({m:'sample',P,rgb},[P.buffer].concat(rgb?[rgb.buffer]:[]));},
  async block(d){post({m:'block',r:await piece({files:d.files,opt:d.opt},d.q,d.lim,d.org,d.xo)});},
  view({need,gen:g}){if(!C||g!==gen)return;const list=[],b=[];for(const[t,l]of need){const d=Til.chunk(C,view,view.tiles[t],l,cls);list.push([t,d]);b.push(...bufs(d));}post({m:'points',gen,list},b);},
  // a curb the user clicked, and others like it; both work on the ground found by Make topo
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
  spot({x,y,id}){if(!C)return;const z=[];for(let r=3;r<40&&z.length<8;r*=2){z.length=0;for(let i=0;i<C.n;i++)if(Math.abs(C.x[i]-x)<r&&Math.abs(C.y[i]-y)<r)z.push(C.z[i]);}z.sort((a,b)=>a-b);post({m:'spot',id,x,y,z:z.length?z[z.length*.05|0]:null});},
  // points in a strip from a to b, w ft either side: [distance along, elevation, class]
  section({a,b,w,id}){if(!C)return;const L=Math.hypot(b[0]-a[0],b[1]-a[1])||1,ux=(b[0]-a[0])/L,uy=(b[1]-a[1])/L,o=[];for(let i=0;i<C.n;i++){const dx=C.x[i]-a[0],dy=C.y[i]-a[1],s=dx*ux+dy*uy;if(s<0||s>L||Math.abs(dx*uy-dy*ux)>w)continue;o.push(s,C.z[i],cls(i));if(o.length>90000)break;}post({m:'section',id,L,p:new Float32Array(o)});}
};
return async d=>{try{await cmd[d.m](d);}catch(e){post({m:'error',t:/allocation|memory|invalid array length/i.test(e.message)?'The computer ran out of memory. Load fewer points, or set a smaller area first.':e.message});}};
}
if(typeof module!=='undefined')module.exports=CSTPWorker;
