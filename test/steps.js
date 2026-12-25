// node test/steps.js cloud.laz  - each step run alone, in order, must give what one full run gives; a step run again must not change the others
const run=require('./run.js'),R=require('path').join(__dirname,'..'),E=require(R+'/src/engine.js')();(async()=>{let bad=0;const ck=(n,ok,t)=>{if(!ok)bad++;console.log((ok?'ok   ':'FAIL ')+n+'  '+(t??''));};
const all=await run(process.argv[2],{}),c=all.c,sig=F=>F.map(f=>JSON.stringify([f.code,+f.q.toFixed(4),(f.v||[f]).map(v=>[v.x,v.y,v.z,v.t])])).sort().join('\n'),of=s=>sig(all.features.filter(f=>E.stepOf(f.code)===s));
ck('every code belongs to a step',all.features.every(f=>E.stepOf(f.code)),[...new Set(all.features.filter(f=>!E.stepOf(f.code)).map(f=>f.code))]);
let ses=null,out={};for(const s of E.STEPS){const r=E.extract(c,{step:s},()=>{},ses);ses=r.ses;out[s]=r;console.log('     '+s+' '+r.features.length+' items '+r.stats.ms+' ms');}
// what a later step feeds back is found by running the earlier one again
for(const s of E.STEPS){const r=E.extract(c,{step:s},()=>{},ses);ck(s+' alone = full run',sig(r.features)===of(s),`${r.features.length} of ${all.features.filter(f=>E.stepOf(f.code)===s).length}, first time ${sig(out[s].features)===of(s)?'too':'not yet'}, again in ${r.stats.ms} ms`);}
{const r=E.extract(c,{step:'curbs',minCurb:60},()=>{},ses),q=E.extract(c,{step:'trees',minCurb:15},()=>{},ses);ck('a new setting changes its own step',r.features.length<out.curbs.features.length,out.curbs.features.length+' -> '+r.features.length);ck('and leaves the others',sig(q.features)===of('trees'));}
console.log(bad?bad+' checks failed':'all checks passed');process.exit(bad?1:0);})().catch(e=>{console.error(e);process.exit(1);});
