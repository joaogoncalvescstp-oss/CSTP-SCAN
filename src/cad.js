/* The page as a docked panel in AutoCAD or Civil 3D. The plugin in cad/plugin hosts it and draws what it is sent.
   In an ordinary browser there is no host, and nothing here shows or runs. */
function cadLink(){
const W=window.chrome&&window.chrome.webview;if(!W)return{on:false,touch(){},pick(){},tool(){},begin(){},work(){},data(){}};
const C={on:true,civil:false,dwg:null,home:null,map:new Map(),of:new Map(),wait:false,again:false,n:0,gone:0,shown:0,quiet:false,picking:'',force:false};
const r4=v=>Math.round(v*1e4)/1e4,post=m=>W.postMessage(m),say=(t,bad)=>{const s=$('cadS');s.textContent=t;s.className=bad?'late':'mut';};
// two 32-bit hashes of the content side by side: the same thing drawn twice is seen as already there
const hash=s=>{let a=0x811c9dc5,b=0x1b873593;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,0x01000193);b=Math.imul(b^c,0x5bd1e995);b^=b>>>13;}return(a>>>0).toString(36)+(b>>>0).toString(36);};
const opt=()=>({cogo:C.civil&&$('cadP').checked,feature:C.civil&&$('cadF').checked,verts:$('cadV').checked,scale:num('scale',20)});

/* everything that is on, as the objects it becomes in the drawing */
function items(){const o=opt(),E=org.ox,N=org.oy,L=live(),I=[],used=new Set(),blk=new Set(),seen=new Map(),fin=v=>v.every(isFinite);C.map=new Map();C.of=new Map();
  const put=(i,f,extra)=>{const s=JSON.stringify(i)+extra,c=seen.get(s)||0;seen.set(s,c+1);i.h=i.k+hash(s)+(c?'.'+c:'');used.add(i.l);if(i.ll)used.add(i.ll);I.push(i);if(f){C.map.set(i.h,f.id);const a=C.of.get(f.id);a?a.push(i.h):C.of.set(f.id,[i.h]);}};
  for(const f of L){if(f.kind!=='line'||f.v.length<2)continue;const P=X.path(f);if(f.closed)P.pop();const p=P.flatMap(q=>[r4(q[0]+E),r4(q[1]+N),r4(q[2])]);if(fin(p))put({k:'L',l:X.layerOf(f),c:!!f.closed,p},f,o.feature?'F':'');}
  for(const p of X.points(L,{start:1})){const pt=p.f.kind==='point';if(!pt&&!o.verts)continue;const c=STD.codes[p.f.code]||{},i={k:'P',l:c.nl||'V-NODE-TOPO-MRKR',x:r4(p.x+E),y:r4(p.y+N),z:r4(p.z),d:p.d};if(!fin([i.x,i.y,i.z]))continue;
    if(!o.cogo){i.ll=c.ll||i.l;i.t=[p.f.grp==='tree'?'':p.z.toFixed(2),p.f.code==='TGS'?'':X.label(p,p.f)].filter(Boolean).join(' ');if(pt&&c.b&&STD.blocks[c.b]){i.b=c.b;blk.add(c.b);}}
    put(i,p.f,o.cogo?'G':'s'+o.scale);}
  if(!hidden.has('contour'))for(const k of K){const c=k.p.length>3&&hyp(k.p[0][0]-k.p.at(-1)[0],k.p[0][1]-k.p.at(-1)[1])<1e-6,p=(c?k.p.slice(0,-1):k.p).flatMap(q=>[r4(q[0]+E),r4(q[1]+N)]);if(p.length>3&&fin(p))put({k:'C',l:k.major?'C-SURF-EG-MAJR':'C-SURF-EG-MINR',c,z:r4(k.z),p},null,'');}
  return{items:I,layers:[...used].map(n=>{const l=STD.layers[n]||[7,'Continuous',1];return{n,c:l[0],lt:l[1],plot:!!l[2]};}),blocks:[...blk].map(n=>({n,e:STD.blocks[n].map(e=>e[0]==='t'?{t:'t',p:e.slice(1,4).map(Number),s:String(e[4])}:{t:e[0],p:e.slice(1).map(Number)})})),cogo:o.cogo,feature:o.feature,scale:o.scale};}

function draw2(again){if(C.dwg==null){say('Open a drawing first.',true);return;}if(C.wait){C.again=true;return;}const m=items();if(!m.items.length){say('Nothing to draw yet. Open a scan and run Make topo.',true);return;}
  C.wait=true;C.set=base();C.home=C.dwg;$('cadD').disabled=true;say(`Drawing ${m.items.length} objects`);post({m:'draw',set:C.set,again:!!again,...m});}

/* ground shots for a surface: a coarse grid everywhere, and finer shots only where the ground is not flat between them */
function shots(tol){const g=DEM,z=(i,j)=>g.v[j*g.nx+i],far=6/g.cs,ok=(i,j)=>i>=0&&j>=0&&i<g.nx&&j<g.ny&&(!away||away[j*g.nx+i]<=far)&&isFinite(z(i,j)),o=[],put=(i,j)=>o.push(r4(g.x0+(i+.5)*g.cs+org.ox),r4(g.y0+(j+.5)*g.cs+org.oy),r4(z(i,j)));
  let S=1;while(S*2*g.cs<=26)S*=2;const step=Math.max(1,Math.round(1.5/g.cs));
  for(let j=0;j<g.ny;j+=S)for(let i=0;i<g.nx;i+=S)if(ok(i,j))put(i,j);
  for(let s=S/2;s>=step;s/=2)for(let j=0;j<g.ny;j+=s)for(let i=0;i<g.nx;i+=s){const a=(i/s)%2,b=(j/s)%2;if(!a&&!b||!ok(i,j))continue;
    const C4=a&&b?[[i-s,j-s],[i+s,j-s],[i-s,j+s],[i+s,j+s]]:a?[[i-s,j],[i+s,j]]:[[i,j-s],[i,j+s]];let t=0,n=0;for(const c of C4)if(ok(...c)){t+=z(...c);n++;}if(n<C4.length||Math.abs(t/n-z(i,j))>tol)put(i,j);}
  return o;}
const BREAK=new Set(['curb','wall','surface','slope','water']);
function surface(){if(!DEM){say('Run Make topo first. The surface is made from the ground it finds.',true);return;}
  const lines=live().filter(f=>f.kind==='line'&&f.v.length>1&&(BREAK.has(f.grp)||f.manual&&BREAK.has(grpOf(f.code)))).map(f=>X.path(f).flatMap(q=>[r4(q[0]+org.ox),r4(q[1]+org.oy),r4(q[2])])),pts=shots(.08);
  $('cadT').disabled=true;say(`Making a surface from ${(pts.length/3).toLocaleString()} ground shots and ${lines.length} breaklines`);post({m:'surface',name:base()+' EG',pts,lines});}
const grpOf=c=>{const s=ENG.stepOf(c);return s==='curbs'?'curb':s==='surface'?'surface':s==='slopes'?'slope':'';};

/* the progress window: a job is one thing the user asked for. All there is to show goes along each time, so the plugin only has to show it */
const J={id:0,on:false,title:'',step:'',part:-1,t0:0,ts:0,done:[],d:{},sent:0,k:''},secs=s=>s<9.95?s.toFixed(1)+' s':s<60?Math.floor(s)+' s':Math.floor(s/60)+' min '+Math.floor(s%60)+' s',big=v=>Math.round(v).toLocaleString('en-US');
const FACT=[['ground','Ground points'],['curbs','Curbs'],['walls','Walls'],['buildings','Buildings'],['poles','Poles and signs'],['trees','Trees'],['contours','Contours']];
function rows(){const d=J.d,o=[['Scan',base()]];if(d.of)o.push(['Points read',big(d.read)+' of '+big(d.of)]);if(J.k!=='load'&&D){o.push(['Points used',big(d.used||D.n)]);if(B)o.push(['Size',big(B.x1-B.x0)+' x '+big(B.y1-B.y0)+' ft']);}for(const[k,n]of FACT)if(d[k]!==undefined)o.push([n,big(d[k])]);return o.map(r=>String(r[0])+'|'+String(r[1]).replace(/\|/g,' '));}
const report=(on,text,bad)=>{J.sent=Date.now();post({m:'work',job:J.id,on,name:J.title,text,part:J.part,sec:(Date.now()-J.t0)/1000,rows:rows(),done:J.done.slice(-8),stop:!!wk,bad:!!bad});};
const stepOver=()=>{if(J.step&&J.step!=='Starting')J.done.push(J.step+'|'+secs((Date.now()-J.ts)/1000));J.step='';};
let jend=0;
function open2(title,k){J.id++;Object.assign(J,{on:true,title,k,step:'',part:-1,t0:Date.now(),ts:Date.now(),done:[],d:{}});}
// what was sent to the background thread names the job
function begin2(d){const o=d.opt||{},title=d.m==='load'?'Opening the scan':d.m==='more'?'Looking for more curbs':o.groundOnly?'Finding the ground':(o.step?(CAT[o.tag]&&CAT[o.tag].sub?CAT[o.tag].name:STEP[o.step]):'Make topo')+(o.fine?', Ultra fine':o.best?', Best quality':', Quick');clearTimeout(jend);C.bad='';if(J.on&&J.title===''){J.title=title;J.k=d.m;}else open2(title,d.m);report(true,J.step||'Starting');}
function work(t,p){if(!t){if(!J.on)return;clearTimeout(jend);
    // the page is up to date a moment later, and then the result can be told
    const id=J.id;jend=setTimeout(()=>{if(!J.on||J.id!==id)return;if(!C.bad)stepOver();J.on=false;J.part=-1;if(J.title)report(false,C.bad||(J.k==='load'?D?big(D.n)+' points loaded.':'Stopped.':J.k==='extract'?big(F.length)+' items and '+big(K.length)+' contours.':'Done.'),C.bad);C.bad='';},60);return;}
  clearTimeout(jend);if(!J.on)open2('','');const q=t!==J.step;if(q){stepOver();J.step=t;J.ts=Date.now();}J.part=p>0?p:-1;if(J.title&&(q||Date.now()-J.sent>150))report(true,t);}
function data(d){Object.assign(J.d,d);}

let t=0;
/* called whenever the work changed */
function touch(){$('cadD').disabled=!F.length||C.wait;$('cadT').disabled=!C.civil||!DEM;if(!$('cadL').checked||C.home==null)return;clearTimeout(t);t=setTimeout(()=>{if($('cadL').checked&&live().length)draw2();},900);}
/* the item in hand is shown in the drawing too */
function pick(){if(C.quiet||!sel||!$('cadO').checked||C.home!==C.dwg||C.home==null||C.shown===sel.id)return;const hs=C.of.get(sel.id);if(!hs)return;C.shown=sel.id;let x0=1e18,y0=1e18,x1=-1e18,y1=-1e18;for(const v of sel.kind==='line'?sel.v:[sel]){x0=Math.min(x0,v.x);x1=Math.max(x1,v.x);y0=Math.min(y0,v.y);y1=Math.max(y1,v.y);}
  post({m:'look',set:C.set,hs,x:(x0+x1)/2+org.ox,y:(y0+y1)/2+org.oy,r:Math.max(25,(y1-y0)*.6,(x1-x0)*.4)});}
/* the drawing tools take their clicks from the drawing when that is ticked */
function tool2(k){const draws=['line','pt','trace','inv'].includes(k);if(!draws)C.force=false;const want=draws&&($('cadK').checked||C.force)?k:'';if(want===C.picking)return;C.picking=want;post(want?{m:'pick',name:want}:{m:'unpick'});}

// Enter in the drawing keeps the curb once the last click has been followed; the tool then waits for the next one
function keepTrace(n=0){if(tool!=='trace')return;if(tr.wait&&n<100){setTimeout(()=>keepTrace(n+1),100);return;}if(!traceKeep())setTool('sel');}
/* the words the line and point commands take besides a click */
function word(k,t){const kind=tool==='pt'?'P':'L';if(k==='code'){const c=STD.codes[t];if(!c||(kind==='L')!==!!c.l){const s=`${t} is not a St Paul ${kind==='L'?'line':'point'} code.`;say(s,true);post({m:'tell',name:s});return;}$('hc').value=lastCode[kind]=t;post({m:'tell',name:`${t}: ${c.n}`});}
  else if(tool!=='line')return;else if(k==='curve'){const on=!(draft&&draft.bc);curve();if(draft&&draft.v.length)post({m:'tell',name:on?'Curve begins at the last shot.':'Curve ends at the last shot.'});}else if(k==='close'){if(draft&&draft.v.length>2)finish(true);else post({m:'tell',name:'A closed line needs three shots.'});}else if(k==='undo'&&draft){draft.v.pop();hintUp();draw();}}
/* the ribbon buttons and typed commands */
const need=(ok,t)=>{if(!ok)say(t,true);return ok;},OPEN='Open a scan first.',TOPO='Run Make topo first.',live2=()=>{post({m:'live',on:$('cadL').checked});if($('cadL').checked)draw2();};
const start=k=>{if(!need(D,OPEN)||(k==='trace'||k==='line')&&!need(DEM,TOPO))return;if(rev.state.on)rev.close();if(pho.state.on)pho.close();tab('');C.force=true;setTool(k);};
const DO={stop(){halt();},topo(){if(need(D,OPEN))runCat('',$('qual').value);},fine(k){if(need(D,OPEN)){if(CAT[k])runCat(k,'fine');}},draw(){draw2();},live(){$('cadL').checked=!$('cadL').checked;live2();},surface(){if(need(C.civil,'Surfaces need Civil 3D.'))surface();},restore(){if(need(C.gone,'Nothing is missing. Press Draw in CAD first if you just erased something.'))draw2(true);},
  trace(){start('trace');},line(){start('line');},pt(){start('pt');},inv(){start('inv');},csv(){if(need(F.length,TOPO))$('xcsv').click();},xml(){if(need(F.length,TOPO)){$('xmore').value='xml';$('xmore').dispatchEvent(new Event('change'));}}};
W.addEventListener('message',e=>{const m=e.data;
  if(m.m==='hello'){C.civil=!!m.civil;const other=C.dwg!=null&&m.name!==C.dwg;C.dwg=m.name||null;$('cadN').textContent=(m.name||'No drawing open')+(m.product?', '+(C.civil?'Civil 3D':m.product):'');for(const i of['cadP','cadF'])$(i).disabled=!C.civil;$('cadC').hidden=C.civil;
    // another drawing came to the front: nothing goes into it by itself
    if(other&&$('cadL').checked){$('cadL').checked=false;post({m:'live',on:false});say('You changed drawings, so automatic updates are off. Tick it again to draw in this one.');}else if(m.warn)say(m.warn,true);
    if(other)C.home=null;touch();}
  else if(m.m==='drew'){C.wait=false;$('cadD').disabled=!F.length;if(m.error){$('cadL').checked=false;post({m:'live',on:false});C.again=false;say(m.error,true);return;}C.n++;C.gone=(m.hs||[]).length;$('cadB').hidden=!C.gone;const a=[m.added?m.added+' drawn':'',m.removed?m.removed+' taken out':'',m.kept?m.kept+' already there':''].filter(Boolean).join(', ')||'Nothing to change';
    say(a+'.'+(C.gone?` ${C.gone} you erased in the drawing stay out.`:'')+(m.warn?' '+m.warn:''),!!m.warn);if(C.again){C.again=false;touch();}}
  else if(m.m==='surface'){$('cadT').disabled=false;say(m.error||`Surface "${m.name}" made: ${m.added.toLocaleString()} ground shots, ${m.kept} breaklines${m.removed?', '+m.removed+' breaklines not accepted':''}.${m.warn?' '+m.warn:''}`,!!(m.error||m.warn));}
  else if(m.m==='sel'){const f=F.filter(q=>m.hs.some(h=>C.map.get(h)===q.id));if(!f.length||f.length===1&&f[0]===sel||rev.state.on||tool!=='sel')return;C.quiet=true;multi.clear();if(f.length>1){sel=null;for(const q of f)multi.add(q);}else{sel=f[0];C.shown=sel.id;}const q=f[0];goTo(q.kind==='line'?q.v[q.v.length>>1]:q);inspect();draw();C.quiet=false;}
  else if(m.m==='picked'){if(m.what!=='sel'&&m.what!==C.picking)return;const x=m.x-org.ox,y=m.y-org.oy;
    if(!m.end&&m.name){word(m.name,m.text||'');return;}
    if(m.end){C.picking='';if(m.name==='enter'&&tool==='trace'&&draft)keepTrace();else if(m.name==='enter'&&tool==='line'&&draft&&draft.v.length>1){finish(false);tool2(tool);}else setTool('sel');return;}
    if(!D){say('Open the scan first.',true);return;}goTo({x,y,z:zAt(x,y)??0});place(x,y,null,null);}
  else if(m.m==='cmd'){if(DO[m.name])DO[m.name](m.text||'');else if(m.name==='review'){if(F.length)rev.state.on||rev.open();else say('Nothing to review yet. Open a scan and run Make topo.',true);}
    else if(m.name==='photo'){const S=pho.state.S||[];if(!S.length){say('This scan has no photos. Add them in Photo view.',true);return;}let k=0,b=1e18;S.forEach((s,i)=>{const d=hyp(s.x+org.ox-m.x,s.y+org.oy-m.y);if(d<b){b=d;k=i;}});pho.open(k);}}});

$('cad').hidden=false;document.body.classList.add('incad');
$('cadD').onclick=()=>draw2();$('cadB').onclick=()=>draw2(true);$('cadT').onclick=surface;$('cadL').onchange=live2;for(const i of['cadP','cadF','cadV'])$(i).onchange=()=>{if($('cadL').checked)draw2();};$('cadK').onchange=()=>tool2(tool);
post({m:'ready'});
return Object.assign(C,{touch,pick,tool:tool2,begin:begin2,work,data,items,shots,ground:()=>({...DEM,away})});}
