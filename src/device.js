/* What this device can take. A phone browser closes a page that asks for too much memory, without a word, so phones and tablets get
   smaller bites: fewer points at once, and only the ground near curbs and poles read again in full. */
const DEV=(()=>{const n=navigator,q=s=>matchMedia(s).matches,ask=new URLSearchParams(location.search).get('device'),touch=n.maxTouchPoints>0&&q('(pointer:coarse)'),mem=n.deviceMemory||0,
  kind=['phone','tablet','pc'].includes(ask)?ask:window.chrome&&chrome.webview?'pc':(touch||n.userAgentData&&n.userAgentData.mobile)&&Math.min(screen.width,screen.height)<=600?'phone':touch?'tablet':'pc',
  get=k=>{try{return JSON.parse(localStorage.getItem(k));}catch(_){return null;}},set=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v));}catch(_){}};
  const D={kind,mem,get,set,light:Math.min(2,get('cstp-light')||0),was:null,name:{phone:'phone',tablet:'tablet',pc:'computer'}[kind]};
  // the mark is still there only when the page was closed in the middle of the work
  D.was=get('cstp-run');set('cstp-run',null);if(D.was){D.light=Math.min(2,D.light+1);set('cstp-light',D.light);}
  D.id=()=>NAT.on?'cad':kind;
  D.lim=()=>{const e=NAT.on&&NAT.info,b=e?[e.max,2,e.near/1e6]:kind==='phone'?(mem&&mem<=3?[1,.5,1.5]:[1.5,.5,2.5]):kind==='tablet'?[3,1,4]:[12,2,8],k=2**D.light;return{max:Math.max(.5,b[0]/k),vb:D.light&&b[1]>.5?b[1]/2:b[1],near:Math.max(1,b[2]/k)*1e6,best:D.light<2};};return D;})();
/* puts the limits into the settings; keep: never raise what the user set lower */
function limits(keep){const l=DEV.lim(),m=num('max',12);$('max').value=keep?Math.min(m,l.max):l.max;$('vb').value=String(l.vb);if(!l.best)$('qual').value='quick';devSay();}
function devSay(){const l=DEV.lim(),p=$('devN'),e=NAT.on&&NAT.info;p.hidden=$('devB').hidden=DEV.kind==='pc'&&!DEV.light;if(e)p.hidden=false;$('max').max=NAT.on?200:40;$('devB').hidden=!DEV.light;
  p.textContent=(e?`The engine beside AutoCAD does the work: ${e.cores} cores, ${e.ram} GB of memory, up to ${l.max} million points at a time. `:DEV.kind==='pc'?'':`This is a ${DEV.name}, so it works on ${l.max} million points at a time and reads the file again only near curbs and poles. `)+(DEV.light?`The limits are lower because the page ran out of room before${l.best?'':', and Quick is chosen instead of Best'}.`:'');}
$('devB').onclick=()=>{DEV.light=0;DEV.set('cstp-light',null);$('qual').value='best';limits();auto.work();};

/* ---------- while it works ---------- */
let job=null,after='',lock=null,tick=0;
function begin(d){if(!['load','extract','more'].includes(d.m))return;cad.begin(d);job={k:d.m,t:Date.now()};DEV.set('cstp-run',{t:job.t,k:d.m});}
function end(){job=null;DEV.set('cstp-run',null);}
// a page that is refreshed says so and is not one that was shut down; on a phone a long wait before the refresh counts as stuck
addEventListener('pagehide',()=>{if(job&&(DEV.kind==='pc'||Date.now()-job.t<45000))DEV.set('cstp-run',null);});
const awake=async on=>{try{if(on){if(!lock&&!document.hidden&&navigator.wakeLock){lock=await navigator.wakeLock.request('screen');lock.addEventListener('release',()=>{lock=null;});if($('busy').hidden&&lock)lock.release();}}else if(lock)lock.release();}catch(_){}};
addEventListener('visibilitychange',()=>{if(!document.hidden&&!$('busy').hidden)awake(true);});
function busyOn(on,part){const b=$('busy');if(on&&b.hidden){const t=Date.now(),say=()=>{const s=Math.round((Date.now()-t)/1000);$('bsub').textContent=s<4?'':`${s<60?s+' s':Math.floor(s/60)+' min '+s%60+' s'}${DEV.kind!=='pc'?'. Keep this page open.':''}`;};say();clearInterval(tick);tick=setInterval(say,1000);awake(true);}else if(!on){clearInterval(tick);awake(false);}
  b.hidden=!on;b.classList.toggle('part',!!part);$('stop').hidden=!wk;$('stop').textContent=part?'Stop and keep this':'Stop';}
/* ends the work at once by closing the background thread, then opens the scan again with what is on the screen kept */
function halt(msg){if(!wk)return;const k=job&&job.k;wk.terminate();end();boot();
  if(k==='load'||!D||!files.length){keepWork=false;D=null;DEM=null;shade=null;cloudKey='';$('run').disabled=$('reload').disabled=true;busy();$('info').textContent=F.length?'Work only. Open the scan again to go on with it.':'Nothing loaded yet.';$('empty').hidden=F.length>0;auto.on=F.length>0;lists();draw();note(msg||'Stopped. Open the scan again when you are ready.',!!msg);return;}
  after=msg||(F.length?'Stopped. What was found so far is kept.':'Stopped.');keepWork={view:{...V},ground:!!DEM,hidden:[...hidden],steps};load();}
$('stop').onclick=()=>halt();
function noRoom(){const low=DEV.light>=2;DEV.light=Math.min(2,DEV.light+1);DEV.set('cstp-light',DEV.light);limits(true);const t=`This ${DEV.name} ran out of memory. ${low?'Draw a smaller area with the Area tool, or do this scan on a computer.':'The limits are now lower. Press Make topo to try again.'}`;if(wk)halt(t);else fail(t);}
/* files that have to be held whole */
function tooBig(L){if(DEV.kind==='pc')return true;const f=[...L].find(f=>f.size>(/\.(las|ply)$/i.test(f.name)?4e9:DEV.kind==='phone'?250e6:600e6));return!f||confirm(`${f.name} is ${Math.round(f.size/1e6)} MB, which is a lot for a ${DEV.name}. It may run out of memory. A computer, or smaller LAZ tiles, will work better. Try anyway?`);}
