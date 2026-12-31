// node test/guys.js [scenes] [first seed]  - guy wires on made-up streets (test/make_guys.js): how many anchors are found and how far off,
// the rotation written after UGW as FBK Checker writes it, guy poles, sidewalk guys, pole codes and lean. V=1 lists what went wrong.
// The finder was tuned on seeds 1 to 8; the default seeds, from 101, are scenes it was not tuned on.
'use strict';
const E=require('../src/engine.js')(),X=require('../src/export.js')(require('../data/standard.json')),make=require('./make_guys.js');
const [,,N='6',S0='101']=process.argv,V=process.env.V;
const fw=(dE,dN)=>(630-((Math.atan2(dE,dN)*180/Math.PI+360)%360))%360,ad=(a,b)=>Math.abs(((a-b)%360+540)%360-180);
let cn=0,cf=0,cok=0,vis=0,vfound=0,det=0,tg=0,fg=0,xg=0,er=[],rot=[],tp=0,okp=0,ts=0,fs=0,xs=0,tb=0,fb=0,ln=[],lnN=0,lt=0,lok=0,wl=0,wbad=0,ms=0,cpn=0,cpnOk=0;
for(let k=0;k<+N;k++){const seed=+S0+k,{P,T}=make(seed),n=P.length,c={n,ox:554000,oy:153000,x:new Float32Array(n),y:new Float32Array(n),z:new Float32Array(n),I:new Uint16Array(n).fill(500),C:new Uint8Array(n),NR:new Uint8Array(n).fill(1)};
  P.forEach((p,i)=>{c.x[i]=p[0];c.y[i]=p[1];c.z[i]=p[2];});const t0=Date.now(),r=E.extract(c,{ground:'filter',step:'trees'},()=>{});ms+=Date.now()-t0;
  const F=r.features.filter(f=>f.kind==='point'&&f.on),U=F.filter(f=>f.code==='UGW'),PO=F.filter(f=>/^(UPP|ULP|UGP|ULS|UTPP)$/.test(f.code)),used=new Set();
  const near=(L,x,y,d)=>{let b=null;for(const f of L){const e=Math.hypot(f.x-x,f.y-y);if(e<d){d=e;b=f;}}return b;};
  for(const p of T.poles){tp++;const f=near(PO,p.x,p.y,3);if(f)det++;if(p.canopy){cn++;if(f)cf++;if(f&&f.code===p.code)cok++;}if(f&&f.code===p.code)okp++;else if(V)console.log('  seed',seed,'pole',p.code,'->',f?f.code:'none',f&&f.why||'');
    if(f&&f.info.lean&&f.info.lean.sure!=='Low'){lnN++;const dx=Math.sin(p.dir*Math.PI/180)*Math.tan(p.lean*Math.PI/180)-Math.sin(f.info.lean.dir*Math.PI/180)*Math.tan(f.info.lean.deg*Math.PI/180),dy=Math.cos(p.dir*Math.PI/180)*Math.tan(p.lean*Math.PI/180)-Math.cos(f.info.lean.dir*Math.PI/180)*Math.tan(f.info.lean.deg*Math.PI/180);ln.push(Math.atan(Math.hypot(dx,dy))*180/Math.PI);}}
  for(const l of T.lights){lt++;const f=near(PO.concat(F.filter(f=>f.grp==='pole')),l.x,l.y,2.5);if(f&&f.code==='ULS')lok++;else if(V)console.log('  seed',seed,'light standard',l.type,'->',f?f.code:'none');}
  for(const w of T.walls||[]){wl++;const f=near(PO,w.x,w.y,3);if(f){wbad++;if(V)console.log('  seed',seed,'wall piece',w.h.toFixed(0),'ft ->',f.code,f.why);}}
  for(const g of T.guys){tg++;if(g.kind==='sidewalk')tb++;const f=near(U,g.x,g.y,4),pf=near(PO,T.poles[g.pole].x,T.poles[g.pole].y,3),v=pf&&(g.seen||0)>=.25;if(v){vis++;if(f)vfound++;}if(!f){if(V){const o=near(U,g.x,g.y,40);console.log('  seed',seed,'missed',g.kind,'guy, seen',Math.round(100*(g.seen||0))+'%, lead',g.lead.toFixed(1),'att',g.att.toFixed(1),g.second?'two wires':'','nearest UGW',o?Math.hypot(o.x-g.x,o.y-g.y).toFixed(1)+' ft, lead '+o.info.lead+' att '+o.info.attach:'none');}continue;}used.add(f);fg++;if(g.kind==='sidewalk')fb++;er.push(Math.hypot(f.x-g.x,f.y-g.y));
    const pole=near(PO,f.info.to.x,f.info.to.y,.01)||near(PO,T.poles[g.pole].x,T.poles[g.pole].y,3);if(pole)rot.push(ad(fw(pole.x-f.x,pole.y-f.y),g.rot));}
  for(const f of U)if(!used.has(f)){xg++;if(V)console.log('  seed',seed,'extra UGW',f.why);}
  for(const s of T.stubs){ts++;const p=T.poles[s.pole],f=near(PO,p.x,p.y,3);if(f&&f.code==='UGP'&&f.info.to)fs++;}xs+=PO.filter(f=>f.code==='UGP').length-T.stubs.length>0?1:0;
  // what goes out in the CSV: UGW <rotation> CPN<pole number>, as FBK Checker writes it, and the guy pole tied to its power pole
  const rows=X.csv(F,{ox:0,oy:0},{start:1}).trim().split(/\r?\n/).map(l=>l.split(',')),no=new Map(rows.map(r=>[r[0],r]));
  for(const r of rows){const m=/^(UGW|UGP) (\d+\.\d\d) CPN(\d+)$/.exec(r[4]);if(r[4].startsWith('UGW')||r[4].startsWith('UGP')&&m)cpn++;if(!m)continue;const t=no.get(m[3]);if(!t)continue;const a=fw(+t[2]-+r[2],+t[1]-+r[1]);if(Math.abs(a-+m[2])<.03&&(m[1]==='UGW'?/^(UPP|ULP|UGP)/:/^(UPP|ULP)/).test(t[4]))cpnOk++;else if(V)console.log('  seed',seed,'CPN',r[4],'->',t[4],a.toFixed(2));}
  console.log('seed',seed,(n/1e6).toFixed(2)+'M points,',U.length,'UGW,',T.guys.length,'true anchors,',(Date.now()-t0)+' ms');}
er.sort((a,b)=>a-b);rot.sort((a,b)=>a-b);ln.sort((a,b)=>a-b);const q=(a,f)=>a.length?a[Math.min(a.length-1,Math.floor(a.length*f))].toFixed(2):'-';
console.log(`guy anchors found ${fg} of ${tg} (${(100*fg/tg).toFixed(0)}%); of those on a pole that was found and with a quarter or more of the wire in the scan, ${vfound} of ${vis} (${(100*vfound/Math.max(1,vis)).toFixed(0)}%), sidewalk ${fb} of ${tb}, extra ${xg}; anchor off by median ${q(er,.5)} ft, 90% within ${q(er,.9)} ft; rotation off by median ${q(rot,.5)}°, 90% within ${q(rot,.9)}°`);
console.log(`guy poles ${fs} of ${ts}, scenes with an extra one ${xs}; poles found ${det} of ${tp}, right code ${okp}; light standards ${lok} of ${lt}; wall pieces taken for a pole ${wbad} of ${wl}`);
console.log(`poles under tree canopy found ${cf} of ${cn}, right code ${cok}`);
console.log(`lean of ${lnN} poles rated Good or Fair: off by median ${q(ln,.5)}°, 90% within ${q(ln,.9)}°; UGW/UGP written with rotation and CPN ${cpnOk} of ${cpn} right`);
const bad=vfound<.75*vis||xg>.2*tg||cpnOk<cpn||okp<.7*det;console.log(bad?'FAIL':'all checks passed');process.exitCode=bad?1:0;
