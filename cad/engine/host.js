/* The engine: the reader and the topo search in a 64-bit program of its own beside AutoCAD, with the computer's memory and all its cores.
   The panel is only the screen for it. It runs the same src/ files as the page.
     node host.js folder      requests come in on stdin and answers go out on stdout, one JSON line each; points and long answers go into files in the folder
   Three kinds of thread: this one passes messages on and is always free, one holds the scan and works, and Ultra fine adds one for each block being searched. */
'use strict';
const fs=require('fs'),os=require('os'),path=require('path'),{Worker,isMainThread,parentPort,workerData}=require('worker_threads');
const SRC=fs.existsSync(path.join(__dirname,'src'))?__dirname:path.join(__dirname,'../..');
const GB=1073741824,PT=150;      // bytes a loaded point can come to while it is worked on; about 60 on open ground, more among trees and walls

/* what this computer can take */
function limits(){if(process.env.CSTP_LIMITS)return{...real(),...JSON.parse(process.env.CSTP_LIMITS)};return real();}      // the tests set small ones
function real(){const ram=os.totalmem(),cores=Math.max(1,os.availableParallelism?os.availableParallelism():os.cpus().length),near=8e6;
  // half the memory at most: Civil 3D is running too
  const room=Math.min(ram*.5,Math.max(ram*.2,os.freemem()*.75)),max=Math.max(4,Math.min(60,Math.floor(room/PT/1e6)));return{ram:Math.round(ram/GB),cores,near,max,room,threads:Math.max(1,Math.min(cores-1||1,24))};}

/* ---------- messages: JSON, with typed arrays and long texts in a file ---------- */
const KIND=['Float32Array','Float64Array','Uint8Array','Uint8ClampedArray','Uint16Array','Uint32Array','Int8Array','Int16Array','Int32Array'];
function pack(m){const B=[];let at=0;const s=JSON.stringify(m,(k,v)=>{if(typeof v==='number'&&!Number.isFinite(v))return{$n:String(v)};if(ArrayBuffer.isView(v)){const t=KIND.indexOf(v.constructor.name),o=at;if(t<0)throw new Error('Cannot send '+v.constructor.name);B.push([o,v]);at=Math.ceil((at+v.byteLength)/8)*8;return{$b:[t,o,v.length]};}return v;});return{s,B,size:at};}
function file(name,{s,B,size}){const j=Buffer.from(s),head=Math.ceil((8+j.length)/8)*8,f=fs.openSync(name,'w');const put=(b,at)=>{let o=0;while(o<b.length)o+=fs.writeSync(f,b,o,Math.min(b.length-o,1<<30),at+o);};
  try{const h=Buffer.alloc(head,32);h.writeUInt32LE(j.length,0);h.writeUInt32LE(head,4);j.copy(h,8);put(h,0);for(const[o,v]of B)put(Buffer.from(v.buffer,v.byteOffset,v.byteLength),head+o);fs.ftruncateSync(f,head+size);}finally{fs.closeSync(f);}}

/* a file on disk, read in pieces, with the few things the reader asks of a browser's File */
class Disk{constructor(p){this.path=p;this.name=path.basename(p);try{this.size=fs.statSync(p).size;}catch(e){throw new Error(e.code==='ENOENT'?`${this.name} is not at ${path.dirname(p)} any more. Open the scan again.`:`${this.name} could not be opened: ${e.message}`);}}
  read(a,b){a=Math.max(0,a);b=Math.min(this.size,b);const n=Math.max(0,b-a),U=new Uint8Array(n),f=fs.openSync(this.path,'r');try{let o=0;while(o<n){const k=fs.readSync(f,U,o,Math.min(n-o,1<<30),a+o);if(!k)throw new Error(this.name+' ended early while it was read.');o+=k;}}finally{fs.closeSync(f);}return U.buffer;}
  async arrayBuffer(){return this.read(0,this.size);}
  async text(){return new TextDecoder().decode(this.read(0,this.size));}
  slice(a=0,b=this.size){return{arrayBuffer:async()=>this.read(a,b)};}}

function engine(post,pool){const q=f=>require(path.join(SRC,'src',f));
  Object.assign(globalThis,{CSTPCrs:q('crs.js'),CSTPFormats:q('formats.js'),CSTPLoad:q('load.js'),CSTPLines:q('lines.js'),CSTPStand:q('stand.js'),CSTPEngine:q('engine.js'),CSTPFine:q('fine.js'),CSTPTiles:q('tiles.js'),CSTPPano:q('pano.js')});
  const laz=fs.existsSync(path.join(__dirname,'laz-perf-node.js'))?path.join(__dirname,'laz-perf-node.js'):path.join(SRC,'test/laz-perf-node.js');
  return q('worker.js')(post,()=>require(laz)({wasmBinary:fs.readFileSync(path.join(SRC,'vendor/laz-perf.wasm'))}),pool);}
const files=d=>d.files?{...d,files:d.files.map(f=>new Disk(f.path))}:d;

/* ---------- one block of Ultra fine ---------- */
if(!isMainThread&&workerData.kind==='block'){
  const H=engine(m=>{if(m.m==='block')parentPort.postMessage({r:m.r});else if(m.m==='error')parentPort.postMessage({bad:m.t});});
  parentPort.on('message',d=>{let f;try{f=files(d);}catch(e){parentPort.postMessage({bad:e.message});return;}H(f);});
}
/* ---------- the thread that holds the scan ---------- */
else if(!isMainThread){
  const{dir,g,lim}=workerData;let n=0;
  const post=workerData.raw?(m,t)=>parentPort.postMessage({r:m},t||[]):m=>{const p=pack(m);if(!p.B.length&&p.s.length<16000){parentPort.postMessage({s:`{"g":${g},"d":${p.s}}`});return;}const f=`${process.pid}-${g}-${++n}.bin`;file(path.join(dir,f),p);parentPort.postMessage({s:JSON.stringify({g,f})});};
  /* blocks at the same time, as many as there are cores and memory for; the answers come back in the order of the blocks */
  const pool=async(L,make,src,said)=>{let bytes=0;for(const f of src.files)if(/\.(las|ply)$/i.test(f.name)===false)bytes+=f.size;      // these are held whole while they are read
    const per=Math.max(...L.map(q=>q.n/q.every))*PT+bytes+3e8,T=Math.max(1,Math.min(L.length,lim.threads,Math.floor(Math.max(lim.ram*GB*.2,os.freemem()*.8)/per))),out=new Array(L.length),W=[];let next=0,done=0;said(0,L.length,T);
    try{await Promise.all(Array.from({length:T},()=>new Promise((ok,no)=>{const w=new Worker(__filename,{workerData:{kind:'block'},resourceLimits:{maxOldGenerationSizeMb:4096}});W.push(w);let i;const go=()=>{if(next>=L.length){ok();return;}i=next++;const m=make(L[i]);w.postMessage({...m,files:m.files.map(f=>({path:f.path}))});};
      w.on('message',m=>{if(m.bad){no(new Error(m.bad));return;}out[i]=m.r;said(++done,L.length,T);go();});w.on('error',e=>no(e.code==='ERR_WORKER_OUT_OF_MEMORY'?new Error('Out of memory'):e));go();})));}
    finally{for(const w of W)w.terminate();}return out;};
  const H=engine(post,pool);
  parentPort.on('message',d=>{let f;try{f=files(d);}catch(e){post({m:'error',t:e.message});return;}H(f);});
}
/* ---------- the thread that talks ---------- */
else{
  const dir=path.resolve(process.argv[2]||'.');fs.mkdirSync(dir,{recursive:true});const lim=limits(),mine=f=>f.startsWith(process.pid+'-');let W=null,G=0,nb=0;
  const line=s=>process.stdout.write(s+'\n'),drop=t=>{let L=[];try{L=fs.readdirSync(dir);}catch(_){}for(const f of L)if(/^\d+-.*\.(bin|json)$/.test(f)&&t(f))try{fs.unlinkSync(path.join(dir,f));}catch(_){}};
  const lives=p=>{try{process.kill(p,0);return true;}catch(e){return e.code==='EPERM';}};drop(f=>mine(f)||!lives(parseInt(f,10)));      // left by an engine that was cut off
  try{os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);}catch(_){}      // Civil 3D stays quick while this works
  const start=g=>{const w=W=new Worker(__filename,{workerData:{kind:'scan',dir,g,lim},resourceLimits:{maxOldGenerationSizeMb:Math.max(2048,Math.floor(lim.room/1048576))}});G=g;w.on('message',m=>{if(w===W)line(m.s);});
    w.on('error',e=>{if(w!==W)return;W=null;line(JSON.stringify({g,d:{m:'error',t:e.code==='ERR_WORKER_OUT_OF_MEMORY'||/memory|allocation/i.test(e.message)?'The engine ran out of memory. Load fewer points, or set a smaller area first.':'The engine stopped: '+e.message}}));});};
  const quit=()=>{drop(mine);process.exit(0);};
  // the panel sends one line for each request; when AutoCAD goes away, so does this
  let rest='';process.stdin.setEncoding('utf8');process.stdin.on('data',s=>{const L=(rest+s).split('\n');rest=L.pop();for(const l of L)if(l.trim())take(l);});process.stdin.on('end',quit);process.stdin.on('error',quit);process.stdout.on('error',quit);
  // AutoCAD's own commands: a job kept on this thread, with a thread of its own for the scan
  let job=null;const cad=d=>{if(!job)job=require('./session.js')({q:f=>require(path.join(SRC,'src',f)),STD:JSON.parse(fs.readFileSync(path.join(SRC,'data/standard.json'),'utf8')),dir,lim,line,spawn:(got,lost)=>{const w=new Worker(__filename,{workerData:{kind:'scan',raw:true,dir,g:0,lim},resourceLimits:{maxOldGenerationSizeMb:Math.max(2048,Math.floor(lim.room/1048576))}});let on=true;w.on('message',m=>{if(on)got(m.r);});w.on('error',e=>{if(on){on=false;lost(e.code==='ERR_WORKER_OUT_OF_MEMORY'?'Out of memory':e.message);}});return{postMessage:d=>w.postMessage(d),terminate(){on=false;w.terminate();}};}});job(d);};
  function take(l){let q;try{q=JSON.parse(l.replace(/^\uFEFF/,''));}catch(_){return;}
    if(q.m==='cad'){cad(q);return;}
    if(q.m==='reset'){const w=W;W=null;G=q.g;if(w)w.terminate().then(()=>{drop(f=>mine(f)&&parseInt(f.split('-')[1],10)<q.g);});}
    else if(q.m==='got'){if(/^\d+-[\w-]+\.bin$/.test(q.f)&&mine(q.f))try{fs.unlinkSync(path.join(dir,q.f));}catch(_){}}
    // a photo the page wants to show
    else if(q.m==='bytes'){const f=`${process.pid}-p-${++nb}.bin`;try{fs.copyFileSync(q.path,path.join(dir,f));line(JSON.stringify({m:'bytes',id:q.id,f}));}catch(e){line(JSON.stringify({m:'bytes',id:q.id}));}}
    else if(q.m==='do'){if(q.g<G)return;if(!W||q.g>G){if(W)W.terminate();start(q.g);}W.postMessage(q.d);}}
  line(JSON.stringify({m:'up',cores:lim.cores,ram:lim.ram,max:lim.max,near:lim.near,threads:lim.threads}));
}
