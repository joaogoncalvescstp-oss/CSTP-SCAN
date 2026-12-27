/* The job as AutoCAD's own commands see it, with no page in between: the scan that is open, the items found in it and the ground under them.
   The plugin sends one request at a time, {m:'cad', id, do, ...}, and each answer carries its id. This runs on the thread that talks, so an
   elevation or an export is answered at once while the scan is being searched, and Stop loses nothing but the search. */
'use strict';
const fs=require('fs'),path=require('path');
module.exports=({q,STD,dir,lim,spawn,line})=>{
const X=q('export.js')(STD),E=q('engine.js')(),S=q('shared.js')(STD,X,E),{STEP,CAT,zOf}=S,hyp=Math.hypot,big=v=>Math.round(v).toLocaleString('en-US');
let W=null,loaded=false,ground=false,cur=null,files=[],lo=null,set='',F=[],K=[],DEM=null,away=null,org={ox:0,oy:0},B=null,info=null,n=0,of=new Map(),made=new Set(),nid=1,no=0,job=0;
const send=a=>{const s=JSON.stringify({m:'cad',...a});if(s.length<16000){line(s);return;}const f=`${process.pid}-c-${++no}.json`;fs.writeFileSync(path.join(dir,f),s);line(JSON.stringify({m:'cad',id:a.id,f}));};
const OPEN='Open a scan first, with CSTPOPEN.',GROUND='The ground is not known yet. Wait until the scan is ready, or run CSTPTOPO.',need=(ok,t)=>{if(!ok)throw new Error(t);};

/* ---------- the progress window ---------- */
const secs=s=>s<9.95?s.toFixed(1)+' s':s<60?Math.floor(s)+' s':Math.floor(s/60)+' min '+Math.floor(s%60)+' s';
const FACT=[['ground','Ground points'],['curbs','Curbs'],['walls','Walls'],['buildings','Buildings'],['poles','Poles and signs'],['trees','Trees'],['contours','Contours']];
const J={};
function tell(on,text,bad){J.sent=Date.now();const d=J.d,r=[['Scan',set]];if(d.of)r.push(['Points read',big(d.read)+' of '+big(d.of)]);if(loaded){r.push(['Points used',big(d.used||n)]);r.push(['Size',big(B.x1-B.x0)+' x '+big(B.y1-B.y0)+' ft']);}for(const[k,t]of FACT)if(d[k]!==undefined)r.push([t,big(d[k])]);
  send({what:'work',work:{job:J.id,on,name:J.title,text,part:J.part,sec:(Date.now()-J.t0)/1000,rows:r.map(([a,b])=>a+'|'+String(b).replace(/\|/g,' ')),done:J.done.slice(-8),stop:true,bad:!!bad}});}
const over=()=>{if(J.step&&J.step!=='Starting')J.done.push(J.step+'|'+secs((Date.now()-J.ts)/1000));};
const begin=t=>{Object.assign(J,{id:++job,title:t,step:'Starting',part:-1,t0:Date.now(),ts:Date.now(),done:[],d:{},sent:0});tell(true,'Starting');};
function step(m){if(m.d)Object.assign(J.d,m.d);if(!m.t)return;const fresh=m.t!==J.step;if(fresh){over();J.step=m.t;J.ts=Date.now();}J.part=m.p>0?m.p:-1;if(fresh||Date.now()-J.sent>150)tell(true,m.t);}
const finish=(text,bad)=>{if(!bad)over();J.step='';J.part=-1;tell(false,text,bad);};

/* ---------- the thread that holds the scan ---------- */
function got(m){if(m.m==='say'){if(cur&&cur.show)step(m);return;}if(m.dem){DEM=m.dem;away=m.away;ground=true;}if(!cur)return;const c=cur;if(m.m==='error'){cur=null;c.no(new Error(m.t));}else if(m.m===c.till&&!m.part){cur=null;c.ok(m);}}
const lost=t=>{W=null;loaded=ground=false;const c=cur;cur=null;if(c)c.no(new Error(t));};
const ask=(d,till,show=true)=>new Promise((ok,no)=>{cur={ok,no,till,show};if(!W)W=spawn(got,lost);W.postMessage(d);});
function halt(){const w=W;if(w){W=null;w.terminate();}loaded=ground=false;const c=cur;cur=null;if(c)c.no(Object.assign(new Error('Stopped.'),{cut:true}));}
async function scan(show){if(loaded)return;need(files.length,OPEN);const m=await ask({m:'load',files,opt:lo},'cloud',show);loaded=true;info=m.info;n=m.n;B=m.b;org={ox:m.d.ox,oy:m.d.oy};return m;}
async function under(o){if(!ground)await ask({m:'extract',opt:{...find(o),groundOnly:true,best:true}},'ground');}
const find=o=>({ground:o.ground||'auto',minQ:o.minQ,contour:o.contour>0?Math.max(.1,o.contour):0,shotGrid:o.shots>0?Math.max(2,o.shots):0});

/* ---------- items ---------- */
/* what the user drew here and then took back with AutoCAD's Undo is not drawn again */
function sync(d){if(!d.dwg||!d.have)return;const H=new Set(d.have);F=F.filter(f=>!(f.manual&&f.dwg===d.dwg&&f.hs&&!f.hs.some(h=>H.has(h))));}
/* Each name says the code and, with a star, that a person made it. So what an earlier session put into the drawing is known for what it is:
   it stays, unless this search looked for the same kind of thing and a person did not make it. */
const stay=(d,c)=>(d.have||[]).filter(h=>{if(made.has(h))return false;const m=/:([^*]*)(\*?)$/.exec(h);if(!c||m&&m[2])return true;if(!c.step)return false;return!m||(m[1]==='contour'?!(c.step==='slopes'&&(!c.sub||c.key==='contours')):!c.has(m[1]));});
function pic(d,cat){const o=d.o,r=S.drawing({L:F.filter(f=>f.on),K,org,cogo:!!o.cogo,feature:!!o.feature,verts:!!o.verts,scale:o.scale||20});of=new Map();const I=new Map(F.map(f=>[f.id,f]));for(const i of r.msg.items){const f=I.get(r.map.get(i.h));i.h+=':'+(f?f.code:'contour')+(f&&(f.manual||f.edited&&f.ok)?'*':'');if(f)of.has(f.id)?of.get(f.id).push(i.h):of.set(f.id,[i.h]);}
  const hs=stay(d,cat);for(const i of r.msg.items)made.add(i.h);for(const f of F)if(f.manual&&f.on){f.hs=of.get(f.id)||null;f.dwg=d.dwg;}return{...r.msg,m:'draw',set,hs,again:!!d.again};}
/* a new result takes the place of what the same search found before; what the user drew, traced or checked stays */
function merge(m,cat){const c=CAT[cat]||CAT[''],s=c.step,mine=x=>!s||c.has(x),K0=F.filter(f=>f.ok&&f.kind==='point'&&!f.manual),out=f=>!f.manual&&!K0.includes(f)&&mine(f.was||f.code),own=F.filter(f=>f.manual&&f.traced);
  let N=S.beside(s?m.features.filter(f=>mine(f.code)):m.features,K0);if(c.sub&&s==='trees'){const P=F.filter(f=>f.grp==='pole'&&!out(f));N=N.filter(f=>f.grp!=='pole'||!P.some(p=>hyp(p.x-f.x,p.y-f.y)<3));}
  if(own.length)N=S.dropCovered(N,own);for(const f of N){f.id=nid++;}F=F.filter(f=>!out(f)).concat(N);if(!s||s==='slopes'&&(!c.sub||c.key==='contours'))K=m.contours;return N;}
const isLine=c=>!!(STD.codes[c]&&STD.codes[c].l),code=(c,ln)=>{c=String(c||'').trim().toUpperCase();if(!STD.codes[c]||isLine(c)!==ln)throw new Error(`${c||'That'} is not a St Paul ${ln?'line':'point'} code.`);return c;};
const level=(x,y,z)=>{if(z!=null&&Math.abs(z)>1e-3)return z;const g=zOf(DEM,x-org.ox,y-org.oy);need(g!=null,DEM?'That spot is outside the ground of the scan.':GROUND);return g;};
const put=(f)=>{F.push(Object.assign(f,{id:nid++,on:true,q:1,manual:true,info:f.info||{},grp:'manual'}));return f;};
const live=d=>{const G=new Set(d.gone||[]);return F.filter(f=>{if(!f.on)return false;const h=of.get(f.id);return!(h&&h.length&&h.every(k=>G.has(k)));});};

/* ---------- requests that use the scan: one after another, with the progress window ---------- */
const LONG={
  async open(d){const L=d.files.slice().sort((a,b)=>/\.txt$/i.test(a)-/\.txt$/i.test(b));halt();files=L.map(p=>({path:p,name:path.basename(p)}));F=[];K=[];DEM=away=null;of=new Map();made=new Set();set=files[0].name.replace(/(\.copc)?\.[a-z0-9]+(\.gz)?$/i,'').replace(/[^\w.-]+/g,'_');begin('Opening the scan');return show(d,null);},
  async area(d){need(files.length,OPEN);const base=set.replace(/_area_\d+_\d+$/,'');halt();F=[];K=[];DEM=away=null;of=new Map();made=new Set();
    // the same area has the same name again another day, and another area never takes its place
    set=d.clip?base+'_area_'+[0,1].map(k=>Math.abs(Math.round(d.clip.reduce((a,p)=>a+p[k],0)/d.clip.length))).join('_'):base;begin(d.clip?'Opening the area':'Opening the whole scan');return show(d,d.clip||null);},
  async topo(d){const o=d.o,c=CAT[d.cat||''];need(c,'There is no such category.');need(files.length,OPEN);const Q=d.q||o.quality||'best';begin((c.step?c.name:'Make topo')+(Q==='fine'?', Ultra fine':Q==='best'?', Best quality':', Quick'));sync(d);await scan();
    const x={...find(o),best:Q!=='quick',fine:Q==='fine',tag:d.cat||'',noFirst:true};if(c.step){x.step=c.step;if(c.sub){x[c.on]=true;if(c.key==='shots'&&!x.shotGrid)x.shotGrid=25;if(c.key==='contours'&&!x.contour)x.contour=1;}}
    const m=await ask({m:'extract',opt:x},'done');J.d.used=m.stats&&m.stats.used||n;const N=merge(m,d.cat),by={};for(const f of N)if(f.on)by[f.code]=(by[f.code]||0)+1;const con=c.key==='contours'||!c.step||c.step==='slopes'&&!c.sub?K.length:0;
    const weak=F.filter(f=>f.on&&!f.manual&&!f.ok&&f.check).length,text=`${big(N.filter(f=>f.on).length)} items${con?' and '+big(con)+' contours':''}`;finish(text+' found.');
    return{what:'draw',draw:pic(d,c),end:true,text:[text+' found: '+(Object.entries(by).sort((a,b)=>b[1]-a[1]).map(([k,v])=>k+' '+v).join(', ')||'nothing new')+'.',...m.note,...(weak?[`${weak} of them disagree with something near them. CSTPREVIEW goes through them.`]:[])].join('\n')};},
  async trace(d){need(files.length,OPEN);const calm=loaded&&ground;if(!calm){begin('Getting the scan back');await scan();await under(d.o);finish('Ready.');}
    const m=await ask({m:'trace',id:d.id,pts:order(d.pts).map(p=>[p[0]-org.ox,p[1]-org.oy]),r:Math.max(1.2,Math.min(5,d.r||3)),past:true},'trace',false);if(m.r.error)throw new Error(m.r.error);LONG.held=m.r.feats;
    return{what:'trace',end:true,lines:m.r.feats.map(f=>X.path(f).flatMap(p=>[p[0]+org.ox,p[1]+org.oy,p[2]])),text:`${m.r.wall?'Wall':'Curb'} ${m.r.h.toFixed(2)} ft high, ${Math.round(m.r.len)} ft long.`};}
};
// a click goes in where it lengthens the row of clicks least, so a miss in the middle can be put right
function order(P){const v=[],d=(a,b)=>hyp(a[0]-b[0],a[1]-b[1]);for(const q of P){if(v.some(a=>d(a,q)<.5))continue;let k=v.length,best=v.length?d(v[v.length-1],q):0;if(v.length&&d(v[0],q)<best){best=d(v[0],q);k=0;}for(let i=1;i<v.length;i++){const e=d(v[i-1],q)+d(v[i],q)-d(v[i-1],v[i]);if(e<best){best=e;k=i;}}v.splice(k,0,q);}return v;}
async function show(d,clip){const o=d.o;lo={max:Math.max(.2,Math.min(200,o.max>0?o.max:lim.max))*1e6,near:lim.near,xf:o.xf||'auto',dE:o.dE||0,dN:o.dN||0,dZ:o.dZ||0,clip};const m=await scan();step({t:'Preparing the picture'});
  const s=await ask({m:'sample',max:Math.max(1e4,Math.min(4e6,(o.view||1)*1e6))},'sample'),f=`${process.pid}-c-${++no}.bin`,h=Buffer.alloc(32),k=s.P.length/3;h.writeInt32LE(k,0);h.writeInt32LE(s.rgb?1:0,4);h.writeDoubleLE(org.ox,8);h.writeDoubleLE(org.oy,16);h.writeFloatLE(m.d.zr[0],24);h.writeFloatLE(m.d.zr[1],28);
  {const g=fs.openSync(path.join(dir,f),'w');try{for(const b of[h,Buffer.from(s.P.buffer),...(s.rgb?[Buffer.from(s.rgb.buffer)]:[])])fs.writeSync(g,b);}finally{fs.closeSync(g);}}
  const i=info,c=[(B.x0+B.x1)/2+org.ox,(B.y0+B.y1)/2+org.oy],in2=c[0]>380000&&c[0]<720000&&c[1]>60000&&c[1]<300000;
  const warn=i.unsupported?`This file uses ${i.unsupported}, which cannot be converted. The numbers were used as they are, so check the position.`:i.units==='unknown'?'This file does not say its units or position. The numbers were used as feet. If they are metres, set Coordinates in CSTPSETTINGS and open it again.':in2?'':'These coordinates are outside Ramsey County. Check Coordinates in CSTPSETTINGS before you rely on the location.';
  send({id:d.id,what:'cloud',set,f2:f,box:[B.x0+org.ox,B.y0+org.oy,B.x1+org.ox,B.y1+org.oy],text:`${i.name}: ${big(n)} points${i.stride>1?` (every ${i.stride} of ${big(i.total)})`:''}, ${Math.round(B.x1-B.x0)} x ${Math.round(B.y1-B.y0)} ft, ${i.xfName}.`,warn});
  // with the ground known, clicks have an elevation at once, and Make topo does not have to look for it again
  await under(o);finish(big(n)+' points loaded.');return{what:'ready',end:true,text:'The scan is ready. CSTPTOPO finds and draws everything, CSTPFIND one kind of item, CSTPCURB follows a curb you click.'};}

/* ---------- requests answered at once ---------- */
const SHORT={
  z:d=>{const v=level(d.x,d.y,d.z);return{z:v};},
  code:d=>{const c=code(d.code,d.line);return{name:c,text:STD.codes[c].n};},
  draw:d=>{sync(d);need(F.length||K.length,'Nothing to draw yet. Run CSTPTOPO first.');return{draw:pic(d)};},
  point:d=>{sync(d);const c=code(d.code,false);put({kind:'point',code:c,x:d.x-org.ox,y:d.y-org.oy,z:level(d.x,d.y,d.z)});return{draw:pic(d)};},
  // v: x, y, z for each shot; tags: BC, EC or nothing for each
  line:d=>{sync(d);const c=code(d.code,true),v=[];for(let i=0;i+2<d.v.length;i+=3)v.push({x:d.v[i]-org.ox,y:d.v[i+1]-org.oy,z:level(d.v[i],d.v[i+1],d.v[i+2]),t:d.tags&&d.tags[i/3]?d.tags[i/3].split(' '):[]});need(v.length>1,'A line needs two shots.');put({kind:'line',code:c,v,closed:!!d.closed});return{draw:pic(d)};},
  keep:d=>{sync(d);const L=LONG.held;need(L,'Nothing to keep.');LONG.held=null;const k='u'+nid;F=S.dropCovered(F,L.map(f=>Object.assign(f,{id:nid++,pair:k,manual:true,traced:true,on:true}))).concat(L);return{draw:pic(d)};},
  surface:d=>{need(DEM,GROUND);return{draw:{m:'surface',name:set+' EG',pts:S.shots(DEM,away,org,.08),lines:S.breaks(live(d),org)}};},
  review:d=>{const L=live(d).filter(f=>!f.manual&&!f.ok&&f.grp!=='wire'&&(d.kind==='shots'?f.code==='TGS':f.code!=='TGS')&&(d.kind==='lines'?f.kind==='line':d.kind==='points'?f.kind==='point':true)).sort((a,b)=>!!b.check-!!a.check||a.q-b.q).slice(0,500);
    return{set,items:L.map(f=>{const V=f.kind==='line'?f.v:[f],x=V.map(v=>v.x),y=V.map(v=>v.y),a=[Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)];return{id:f.id,code:f.code,name:STD.codes[f.code]?STD.codes[f.code].n:'',q:Math.round(f.q*100),why:f.check||'',alt:S.choices(f).filter(c=>c!==f.code),x:(a[0]+a[2])/2+org.ox,y:(a[1]+a[3])/2+org.oy,r:Math.max(12,(a[3]-a[1])*.6,(a[2]-a[0])*.6),hs:of.get(f.id)||[]};})};},
  // k: keep, drop, back, or a code
  mark:d=>{const f=F.find(f=>f.id===d.item);need(f,'That item is gone.');if(d.k==='keep')f.ok=true;else if(d.k==='drop'){f.ok=true;f.on=false;}else if(d.k==='back'){f.ok=false;f.on=true;if(f.was){f.code=f.was;delete f.was;f.edited=false;}}else{const c=code(d.k,f.kind==='line');f.was=f.was||f.code;f.code=c;f.ok=f.edited=true;}return{text:f.code};},
  save:d=>{const L=live(d);need(L.length,'Nothing to save yet. Run CSTPTOPO first.');const eo={start:d.o.start||1000,scale:d.o.scale||20,verts:true,header:false};fs.writeFileSync(d.path,d.kind==='xml'?X.landxml(L,org,eo):d.kind==='report'?X.report(L,org,eo):X.csv(L,org,eo));const G=new Set(d.gone||[]),old=(d.have||[]).filter(h=>!made.has(h)&&!G.has(h)&&!/:contour/.test(h)).length;return{text:`${big(L.length)} items saved to ${d.path}`+(old?`. ${big(old)} more in the drawing are from an earlier session and are not in the file.`:'')};},
};
let at=null;
return async function take(d){const id=d.id;
  if(d.do==='stop'){if(at)halt();return;}
  try{if(SHORT[d.do]){send({id,end:true,...SHORT[d.do](d)});return;}
    need(LONG[d.do],'Unknown request '+d.do);if(at)throw new Error(`Still working: ${J.title}. Wait for it, or press Stop in its window.`);at=d;J.on=false;const t=job;
    try{send({id,...await LONG[d.do](d)});}
    catch(e){at=null;let t2=e.message;if(/out of memory|allocation|invalid array length/i.test(t2)){lim.max=Math.max(1,lim.max/2);halt();t2=`The computer ran out of memory. Up to ${lim.max} million points are used from now on. Try again, or open a smaller part with CSTPAREA.`;}
      if(job!==t){tell(false,e.cut?'Stopped. The drawing was not changed.':t2,!e.cut);}
      // a scan whose opening failed or was stopped is not open
      if((d.do==='open'||d.do==='area')&&!loaded)files=[];send({id,end:true,what:'end',error:t2,cut:!!e.cut});}
  }catch(e){send({id,end:true,what:'end',error:e.message});}finally{if(at===d)at=null;}};
};
