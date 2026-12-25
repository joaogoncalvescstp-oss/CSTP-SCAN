// node test/run.js file.laz [out.json]  - load + extract, print a summary
const fs=require('fs'),path=require('path'),R=path.join(__dirname,'..');
const Crs=require(R+'/src/crs.js')(),create=require('./laz-perf-node.js');
const Load=require(R+'/src/load.js')(Crs,()=>create({wasmBinary:fs.readFileSync(R+'/vendor/laz-perf.wasm')})),E=require(R+'/src/engine.js')();
module.exports=async(f,o,opt)=>{const b=fs.readFileSync(f),c=await Load.read(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),f,{max:12e6,...o},()=>{});let t=Date.now(),last='';const r=E.extract(c,opt||{},s=>{if(last&&process.env.V)console.log(last,Date.now()-t);last=s;t=Date.now();});r.c=c;return r;};
if(require.main===module)(async()=>{const r=await module.exports(process.argv[2],{});console.log(r.c.info,r.c.ox,r.c.oy,r.stats,r.note);const n={};r.features.forEach(f=>{n[f.code]=(n[f.code]||0)+1;});console.log(n,'contours',r.contours.length);
  if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify({ox:r.c.ox,oy:r.c.oy,features:r.features,contours:r.contours}));})().catch(e=>{console.error(e);process.exit(1);});
