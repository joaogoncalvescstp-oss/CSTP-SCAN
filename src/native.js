/* The engine that runs beside AutoCAD (cad/engine) in place of the page's own background thread. It takes the same requests and gives the same
   answers, but reads scans from the disk by their path. The plugin passes the lines on; long answers are fetched from files it shares with the page.
   In an ordinary browser, or when the engine cannot start, the page's own thread does the work. */
const NAT=(()=>{const W=window.chrome&&window.chrome.webview,N={on:!!(W&&window.CSTP_ENGINE),info:null,g:Date.now()},BASE='https://cstp-engine.example/',ask=new Map();if(!N.on)return N;
  const KIND=[Float32Array,Float64Array,Uint8Array,Uint8ClampedArray,Uint16Array,Uint32Array,Int8Array,Int16Array,Int32Array],tell=m=>W.postMessage({m:'engine',text:JSON.stringify(m)});
  // text first, then the arrays it names, each at its own place
  const open=b=>{const h=new DataView(b),n=h.getUint32(0,true),at=h.getUint32(4,true);return JSON.parse(new TextDecoder().decode(new Uint8Array(b,8,n)),fix(b,at));},fix=(b,at)=>(k,v)=>{if(v&&typeof v==='object'){if(v.$b){const[t,o,l]=v.$b;return new KIND[t](b,at+o,l);}if(v.$n)return Number(v.$n);}return v;};
  const get=async f=>{let b;try{const r=await fetch(BASE+f);if(!r.ok)throw 0;b=await r.arrayBuffer();}catch(_){throw Object.assign(new Error('The panel could not read the engine\'s answer.'),{shut:true});}tell({m:'got',f});return b;};
  let line=Promise.resolve();      // answers are taken in the order they came
  const off=(why,t)=>{tell({m:'reset',g:++N.g});N.on=false;clearTimeout(wait);end();busy();keepWork=false;files=[];if(!D&&!F.length)$('empty').hidden=false;boot();limits();note((t||'The engine beside AutoCAD did not start')+', so the panel does the work itself, with its smaller limits. '+(why||''),true);};
  const wait=setTimeout(()=>{if(!N.info&&N.on)off('It gave no answer.');},45000);
  W.addEventListener('message',e=>{const m=e.data;if(!N.on)return;
    if(m.m==='files'){take(m.hs||[]);return;}
    if(m.m!=='engine')return;const q=JSON.parse(m.text,fix(null,0));
    if(q.m==='up'){clearTimeout(wait);const was=N.info;N.info=q;if(!was&&!D&&!F.length)limits();else devSay();}
    else if(q.m==='gone'){if(!N.info){off(q.t);return;}if(job){noRoom();return;}if(D)halt('The engine stopped and was started again.');}
    else if(q.m==='bytes'){const f=ask.get(q.id);ask.delete(q.id);if(f)f(q.f?get(q.f).catch(()=>null):null);}
    else line=line.then(async()=>{if(q.g!==N.g)return;let d=q.d;if(q.f){const b=await get(q.f);if(q.g!==N.g)return;d=open(b);}on(d);}).catch(x=>{if(q.g!==N.g)return;if(x.shut)off('Open the scan again.','The panel cannot reach the engine\'s files');else{end();fail(x.message);}});});
  /* stands in for the Worker */
  // the number tells one start from the next, also after the page was opened again; what an earlier one held is let go
  N.boot=()=>{const g=++N.g;tell({m:'reset',g});return{postMessage:d=>{if(g===N.g)tell({m:'do',g,d:d.files?{...d,files:d.files.map(f=>({path:f.path}))}:d});},terminate(){if(g===N.g)tell({m:'reset',g:++N.g});}};};
  N.browse=()=>W.postMessage({m:'browse'});
  // paths the user picked in the file window, as "size|path"
  let no=0;const take=async L=>{const F2=L.map(s=>{const i=s.indexOf('|'),path=s.slice(i+1);return{path,name:path.split(/[\\/]/).pop(),size:+s.slice(0,i)};}),pic=f=>/\.(jpe?g|png)$/i.test(f.name),S=F2.filter(f=>!pic(f)),P=[];if(!F2.length||S.length&&!safe())return;
    for(const f of F2.filter(pic)){const b=await new Promise(ok=>{const id=++no;ask.set(id,ok);tell({m:'bytes',id,path:f.path});});if(b)P.push(new File([b],f.name,{type:/png$/i.test(f.name)?'image/png':'image/jpeg'}));else note(f.name+' could not be opened.',true);}
    if(S.length)clip=null;if(P.length||S.length)load(P.concat(S));};
  $('file').addEventListener('click',e=>{if(N.on){e.preventDefault();N.browse();}});
  return N;})();
/* the engine needs to know where a scan is on the disk; the page's own thread needs the file itself */
const usable=L=>[...L].every(f=>NAT.on?!!f.path:typeof f.slice==='function');
