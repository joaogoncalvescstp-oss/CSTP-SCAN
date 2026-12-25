/* Background thread: holds the full cloud, runs the reader and the engine. */
function CSTPWorker(post,getLazPerf){
const Crs=CSTPCrs(),Load=CSTPLoad(Crs,getLazPerf),Eng=CSTPEngine();let C=null,R=null,last=0;
const say=(t,p)=>{const n=Date.now();if(p===undefined||p===0||n-last>120){last=n;post({m:'say',t,p});}};
function show(max){const n=C.n,k=Math.max(1,Math.ceil(n/max)),m=Math.ceil(n/k),d={n:m,ox:C.ox,oy:C.oy,x:new Float32Array(m),y:new Float32Array(m),z:new Float32Array(m),I:new Uint16Array(m),C:new Uint8Array(m),rgb:C.rgb?new Uint8Array(m*3):null,g:new Uint8Array(m),every:k};
  // low to high, so tree tops and roofs draw over the ground
  const id=new Uint32Array(m);for(let i=0;i<m;i++)id[i]=i*k;const z=C.z;id.sort((a,b)=>z[a]-z[b]);
  for(let i=0;i<m;i++){const p=id[i];d.x[i]=C.x[p];d.y[i]=C.y[p];d.z[i]=z[p];d.I[i]=C.I[p];d.C[i]=C.C[p];d.g[i]=R?R.cls[p]:0;if(d.rgb){d.rgb[i*3]=C.rgb[p*3];d.rgb[i*3+1]=C.rgb[p*3+1];d.rgb[i*3+2]=C.rgb[p*3+2];}}
  return d;}
const bufs=o=>Object.values(o).filter(v=>v&&v.buffer).map(v=>v.buffer);
const cmd={
  async load({files,opt}){R=null;C=null;const parts=[];
    const list=[];for(const f of files){say('Opening '+f.name,0);
      // peek first, so a set of large scans is never in memory all at once
      const h=new Uint8Array(await f.slice(0,4).arrayBuffer()),box=h[0]===0x50&&h[1]===0x4b||h[0]===0x1f&&h[1]===0x8b;if(box)list.push(...await Load.unpack(await f.arrayBuffer(),f.name));else list.push({name:f.name,read:()=>f.arrayBuffer()});}
    for(const f of list){say('Opening '+f.name,0);const o={...opt,max:Math.floor(opt.max/list.length)};if(parts[0])o.origin=[parts[0].ox,parts[0].oy];try{parts.push(await Load.read(await f.read(),f.name,o,say));}catch(e){if(list.length>1&&/No points fall/.test(e.message))continue;throw list.length>1?new Error(f.name+': '+e.message):e;}}
    if(!parts.length)throw new Error('No points fall inside the area.');
    C=parts[0];if(parts.length>1){const n=parts.reduce((s,p)=>s+p.n,0),j={...C,n};for(const k of['x','y','z','I','C','NR','rgb']){if(k==='rgb'&&!parts.every(p=>p.rgb)){j.rgb=null;continue;}const w=k==='rgb'?3:1,a=new C[k].constructor(n*w);let o=0;for(const p of parts){a.set(p[k].subarray(0,p.n*w),o);o+=p.n*w;}j[k]=a;}j.info={...C.info,name:list.length+' files',total:parts.reduce((s,p)=>s+p.info.total,0),stride:Math.max(...parts.map(p=>p.info.stride))};C=j;}
    say('Preparing the view');const b=Eng.bounds(C),d=show(3e6);post({m:'cloud',d,b,info:C.info,n:C.n,dens:Eng.density(C,b)},bufs(d));},
  extract({opt}){const r=Eng.extract(C,opt,say);R=r;const g=r.S.dem,dem={x0:g.x0,y0:g.y0,cs:g.cs,nx:g.nx,ny:g.ny,v:g.v.slice()},away=r.S.away.v.slice(),d=show(3e6);post({m:opt.groundOnly?'ground':'done',features:r.features,contours:r.contours,note:r.note,stats:r.stats,dem,away,d},[dem.v.buffer,away.buffer,...bufs(d)]);},
  // a curb the user clicked, and others like it; both work on the ground found by Make topo
  trace(d){if(!R)return;const r=Eng.trace(C,R.S,d);post({m:'trace',id:d.id,r});},
  more(d){if(!R)return;say('Looking for more curbs like this',0);post({m:'more',h:d.h,r:Eng.more(C,R.S,d,say)});},
  // points in a strip from a to b, w ft either side: [distance along, elevation, class]
  section({a,b,w,id}){if(!C)return;const L=Math.hypot(b[0]-a[0],b[1]-a[1])||1,ux=(b[0]-a[0])/L,uy=(b[1]-a[1])/L,o=[];for(let i=0;i<C.n;i++){const dx=C.x[i]-a[0],dy=C.y[i]-a[1],s=dx*ux+dy*uy;if(s<0||s>L||Math.abs(dx*uy-dy*ux)>w)continue;o.push(s,C.z[i],R?R.cls[i]:0);if(o.length>90000)break;}post({m:'section',id,L,p:new Float32Array(o)});}
};
return async d=>{try{await cmd[d.m](d);}catch(e){post({m:'error',t:/allocation|memory|invalid array length/i.test(e.message)?'The browser ran out of memory. Load fewer points, or set a smaller area first.':e.message});}};
}
