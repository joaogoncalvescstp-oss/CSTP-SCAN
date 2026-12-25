(()=>{'use strict';
const $=i=>document.getElementById(i),STD=CSTP_STD,X=CSTPExport(STD),hyp=Math.hypot,esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let D=null,B=null,org={ox:0,oy:0},F=[],K=[],DEM=null,away=null,files=[],clip=null,sel=null,tool='sel',draft=null,undo=[],hidden=new Set(),minQ=.3,shade=null,nid=1,secReq=0,dirty=false;
const V={s:1,x:0,y:0};let cv=$('v'),cx=cv.getContext('2d'),off=document.createElement('canvas'),img=null,cloudKey='',moving=0,dpr=1;

/* ---------- background thread ---------- */
const b64=s=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;};
let send;const boot=()=>{const go=(post)=>CSTPWorker(post,(()=>{let p;return()=>p=p||createLazPerf({wasmBinary:b64(LAZ_WASM)});})());
  const src='const LAZ_WASM='+JSON.stringify(LAZ_WASM)+';\n'+LAZ_JS+'\n'+[CSTPCrs,CSTPLoad,CSTPLines,CSTPEngine,CSTPWorker].map(String).join('\n')+'\n'+b64+'';
  const inline=()=>{let h;send=async d=>{if(!h){if(!window.createLazPerf){(0,eval)(LAZ_JS+';window.createLazPerf=createLazPerf');}h=go(m=>on(m));}await new Promise(r=>setTimeout(r,30));h(d);};};
  try{const w=new Worker(URL.createObjectURL(new Blob([src.replace(/\nb64$/,'')+';const b64='+b64+';let P;const H=CSTPWorker((m,t)=>postMessage(m,t||[]),()=>P=P||createLazPerf({wasmBinary:b64(LAZ_WASM)}));onmessage=e=>H(e.data);'],{type:'text/javascript'})));
    let alive=false;w.onmessage=e=>{alive=true;on(e.data);};w.onerror=e=>{if(!alive){w.terminate();inline();if(pendingMsg)send(pendingMsg);}else fail(e.message);};send=d=>{pendingMsg=d;w.postMessage(d);};}catch(e){inline();}};
let pendingMsg=null;
const busy=(t,p)=>{$('busy').hidden=!t;if(t){$('btxt').textContent=t+(p>0?' '+Math.round(p*100)+'%':'');if(p>0)$('bar').value=p;else $('bar').removeAttribute('value');}};
const note=(t,bad)=>{$('msg').innerHTML=t?`<div class="warn${bad?' err':''}" role="status">${esc(t)}</div>`:'';};
const fail=t=>{busy();note(t,true);tab('R');};
function on(m){
  if(m.m==='say')busy(m.t,m.p);else if(m.m==='error'){fail(m.t);if(!D)$('empty').hidden=false;}
  else if(m.m==='cloud'){busy();D=m.d;B=m.b;org={ox:D.ox,oy:D.oy};if(!keepWork){F=[];K=[];undo=[];sel=null;}keepWork=false;DEM=null;shade=null;hidden.clear();$('empty').hidden=true;const i=m.info;
    $('info').innerHTML=`<p><b style="color:var(--ink)">${esc(i.name)}</b><br>${m.n.toLocaleString()} points${i.stride>1?` (every ${i.stride} of ${i.total.toLocaleString()})`:''}<br>${Math.round(B.x1-B.x0)} × ${Math.round(B.y1-B.y0)} ft, ${m.dens.toFixed(1)} points per sq ft<br>${esc(i.crs||'No coordinate system in the file')}<br>${esc(i.xfName)}</p>`;
    const c=[(B.x0+B.x1)/2+org.ox,(B.y0+B.y1)/2+org.oy],ram=c[0]>380000&&c[0]<720000&&c[1]>60000&&c[1]<300000;
    note(i.unsupported?`This file uses ${i.unsupported}, which the app cannot convert. The numbers were used as they are, so check the position.`:ram?'':'These coordinates are outside Ramsey County. Check Position and size before you rely on the location.');
    $('color').querySelector('[value=rgb]').disabled=!D.rgb;if(D.rgb)$('color').value='rgb';else if(['rgb','shade'].includes($('color').value))$('color').value='z';$('color').querySelector('[value=shade]').disabled=true;$('gl').hidden=true;$('gonly').checked=false;
    $('run').disabled=$('reload').disabled=false;fit();lists();}
  else if(m.m==='done'){busy();const mine=F.filter(f=>f.manual);DEM=m.dem;away=m.away;D=m.d;F=m.features;nid=F.length+1;for(const f of mine){f.id=nid++;F.push(f);}K=m.contours;undo=[];sel=null;shade=null;dirty=true;applyQ();$('color').querySelector('[value=shade]').disabled=false;if($('color').value==='z')$('color').value='shade';$('gl').hidden=false;
    note(m.note.join(' '));lists();draw();}
  else if(m.m==='section'&&m.id===secReq)drawSection(m);}

/* ---------- settings ---------- */
const WHAT=[['curbs','Curbs and walls','RBCB, RCFL, RTOC, RBTC, RAMP, TTW, TBW'],['surface','Pavement, drives and walks','RBIT, RCED, RBRK, RGED, RDRA, RDRC, RDRB, RDRG, RWLK, RWBK, RMONO, TGDN, center lines'],['marks','Paint marks','UEL, UGAS, UTEL, WML, SANL, WIRL, RTW'],['fences','Fences, rails and plants','TFNC, RGR, BHR, THDG, TBSH, TRL'],['structures','Steps, decks, bridges, track, water','RSTP, BDEC, BCAN, BGCR, OBDK, OABT, OPRP, OPIR, OCOL, RR, TWE, TPLTR'],['breaks','Slope breaks','TOP, TMS, TOE, TGB'],['buildings','Buildings','BLD'],['trees','Trees','TDTR, TCTR'],['poles','Poles','UPP, ULP'],['wires','Overhead lines','UOHE, UOHT']];
$('what').innerHTML=WHAT.map(w=>`<label class="chk"><input type="checkbox" id="w_${w[0]}" checked><span>${w[1]} <span class="mut">${w[2]}</span></span></label>`).join('')+'<div class="row"><label for="t_shotGrid">Ground shots every, ft <span class="mut">TGS</span></label><input id="t_shotGrid" type="number" min="0" value="25"></div><div class="row"><label for="t_contour">Contour interval, ft</label><input id="t_contour" type="number" min="0" step=".5" value="1"></div>';
const TUNE=[['curbTop','Curb top width, ft',.5,.05],['curbMin','Lowest curb face, ft',.22,.01],['wallMin','A wall starts at, ft',1.1,.1],['minCurb','Shortest curb, ft',15,1],['bridge','Bridge openings up to, ft',30,1],['tol','Line fit, ft',.12,.01],['maxShot','Longest gap between shots, ft',50,5],['bldgMinA','Smallest building, sq ft',120,10],['bldgMinH','Lowest roof, ft',7,.5],['treeMinH','Shortest tree, ft',10,1],['poleMinH','Shortest pole, ft',14,1],['breakSlope','Slope that counts as a bank',.22,.01],['maxBldg','Widest building, ft',120,10]];
$('tune').innerHTML='<label class="mut" for="ground">Ground points</label><select id="ground"><option value="auto">Use class 2 if the file has it</option><option value="filter">Find the ground from scratch</option><option value="class">Only class 2</option></select>'+TUNE.map(t=>`<div class="row"><label for="t_${t[0]}">${t[1]}</label><input id="t_${t[0]}" type="number" min="0" step="${t[3]}" value="${t[2]}"></div>`).join('');
const num=(i,d)=>{const v=parseFloat($(i).value);return Number.isFinite(v)?v:d;};
const opts=()=>{const o={ground:$('ground').value,shotGrid:num('t_shotGrid',0),contour:num('t_contour',0),minQ};for(const w of WHAT)o[w[0]]=$('w_'+w[0]).checked;for(const t of TUNE)o[t[0]]=num('t_'+t[0],t[2]);if(o.shotGrid)o.shotGrid=Math.max(2,o.shotGrid);if(o.contour)o.contour=Math.max(.1,o.contour);o.tol=Math.max(.02,o.tol);o.maxShot=Math.max(3,o.maxShot);return o;};
let keepWork=false;
function load(fs){if(fs)files=[...fs];if(!files.length)return;$('empty').hidden=true;note('');busy('Opening the file');send({m:'load',files,opt:{max:Math.max(.2,Math.min(40,num('max',12)))*1e6,xf:$('xf').value,dE:num('dE',0),dN:num('dN',0),dZ:num('dZ',0),clip}});}
const safe=()=>!dirty||!F.length||confirm('This clears the current topo. Save work first if you need it. Continue?');
$('file').onchange=e=>{if(e.target.files.length&&safe()){clip=null;load(e.target.files);}e.target.value='';};$('reload').onclick=()=>{if(safe())load();};
document.querySelectorAll('label.btn[tabindex]').forEach(l=>l.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();l.querySelector('input').click();}});
addEventListener('dragover',e=>e.preventDefault());addEventListener('drop',e=>{e.preventDefault();if(e.dataTransfer.files.length&&safe()){clip=null;load(e.dataTransfer.files);}});
$('run').onclick=()=>{if(F.some(f=>f.edited&&!f.manual)&&!confirm('Your changes to extracted items will be replaced. Lines and points you drew are kept. Continue?'))return;cancel();busy('Starting');send({m:'extract',opt:opts()});};

/* ---------- view ---------- */
const aci=(()=>{const base={1:'#ff4b4b',2:'#ffe94d',3:'#4be36b',4:'#4fe3e3',5:'#6a8cff',6:'#f066f0',7:'#ffffff',8:'#8f98a3',9:'#c6ccd4'};return n=>{if(base[n])return base[n];if(n>=250)return'#aab2bd';const h=((n/10|0)-1)*15,l=[62,75,52,62,44,56,40,50,36,44][n%10]||60;return`hsl(${h} 85% ${l+6}%)`;};})();
const colorOf=f=>f.code==='RCFL'?'#5fd4ff':aci((STD.layers[X.layerOf(f)]||[7])[0]);     // flow line drawn blue on screen to tell it from the back of curb
const px=(x,y)=>[(x*V.s+V.x),(-y*V.s+V.y)],wx=(a,b)=>[(a-V.x)/V.s,-(b-V.y)/V.s];
function size(){const r=cv.parentElement.getBoundingClientRect();dpr=Math.min(2,devicePixelRatio||1);cv.width=Math.max(1,r.width*dpr);cv.height=Math.max(1,r.height*dpr);cloudKey='';draw();}new ResizeObserver(size).observe(cv.parentElement);
function fit(){if(!B)return;const w=cv.width/dpr,H=cv.height/dpr,top=document.querySelector('.bar').offsetHeight+12,h=H-top;V.s=Math.min(w/(B.x1-B.x0+1),h/(B.y1-B.y0+1))*.94;V.x=w/2-(B.x0+B.x1)/2*V.s;V.y=top+h/2+(B.y0+B.y1)/2*V.s;draw();}$('fit').onclick=fit;
const ramp=(()=>{const st=[[40,60,150],[40,150,170],[70,180,90],[220,210,80],[230,130,50],[240,235,230]],o=new Uint32Array(256);for(let i=0;i<256;i++){const t=i/255*5,k=Math.min(4,t|0),f=t-k,c=st[k].map((v,q)=>v+(st[k+1][q]-v)*f);o[i]=255<<24|c[2]<<16|c[1]<<8|c[0];}return o;})();
const CLS={2:0xff4a7aa8,3:0xff6fd08a,4:0xff4cb850,5:0xff2f8a38,6:0xff5c6ce0,7:0xffd050ff,9:0xffff9a40,11:0xff9a9a9a,14:0xff50e8ff,18:0xffd050ff};
let zr=null,ir=null;function ranges(){if(!D||zr&&zr.d===D)return;const q=(a,p)=>{const s=[];for(let i=0;i<D.n;i+=Math.max(1,D.n/20000|0))s.push(a[i]);s.sort((x,y)=>x-y);return p.map(t=>s[Math.floor(t*(s.length-1))]);};zr=q(D.z,[.01,.97]);zr.d=D;ir=q(D.I,[.02,.98]);}
function cloud(){const mode=$('color').value,go=$('gonly').checked,key=[V.s,V.x,V.y,mode,go,cv.width,cv.height,moving,D&&D.n].join();if(key===cloudKey&&cloudKey)return;cloudKey=key;const W=cv.width,H=cv.height;if(off.width!==W||off.height!==H||!img){off.width=W;off.height=H;img=off.getContext('2d').createImageData(W,H);}
  const u=new Uint32Array(img.data.buffer);u.fill(0);if(D&&mode!=='off'&&mode!=='shade'){ranges();const s=V.s*dpr,ax=V.x*dpr,ay=V.y*dpr,st=moving?Math.max(1,Math.ceil(D.n/7e5)):1,{x,y,z,I,C,g,rgb}=D,z0=zr[0],zk=255/Math.max(.1,zr[1]-z0),i0=ir[0],ik=235/Math.max(1,ir[1]-i0);
    // points grow when zoomed in so the surface reads as solid
    const pr=Math.max(1,Math.min(5,Math.round(s*.55/Math.sqrt(D.n/((B.x1-B.x0)*(B.y1-B.y0)+1)))));
    for(let i=0;i<D.n;i+=st){if(go&&g[i]!==1||g[i]===2)continue;const a=(x[i]*s+ax)|0,b=(ay-y[i]*s)|0;if(a<0||b<0||a>=W||b>=H)continue;let c;if(mode==='z')c=ramp[Math.max(0,Math.min(255,(z[i]-z0)*zk|0))];else if(mode==='i'){const v=20+Math.max(0,Math.min(235,(I[i]-i0)*ik|0));c=255<<24|v<<16|v<<8|v;}else if(mode==='rgb')c=255<<24|rgb[i*3+2]<<16|rgb[i*3+1]<<8|rgb[i*3];else c=CLS[C[i]]||0xffb0b0b0;
      if(pr===1)u[b*W+a]=c;else for(let q=0;q<pr&&b+q<H;q++)for(let p=0;p<pr&&a+p<W;p++)u[(b+q)*W+a+p]=c;}}
  off.getContext('2d').putImageData(img,0,0);}
function mkShade(){const k=Math.max(1,Math.ceil(Math.max(DEM.nx,DEM.ny)/3500)),w=Math.floor(DEM.nx/k),h=Math.floor(DEM.ny/k),c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d'),im=g.createImageData(w,h),u=new Uint32Array(im.data.buffer),v=DEM.v,nx=DEM.nx,cs=DEM.cs*k*2,ex=1.6;
  for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){const o=j*k*nx+i*k,far=away[o]>8,p=(v[o+k]-v[o-k])/cs*ex,q=(v[o+k*nx]-v[o-k*nx])/cs*ex,l=(.55*p*-1+.55*q*1*-1*-1+.62)/Math.sqrt(1+p*p+q*q);let s=Math.max(0,Math.min(255,30+l*230));if(far)s*=.45;u[(h-1-j)*w+i]=255<<24|(s*1.02>255?255:s*1.02)<<16|s<<8|s*.96;}
  g.putImageData(im,0,0);shade={c,k,w,h};}
let raf=0;function draw(){if(!raf)raf=requestAnimationFrame(paint);}
function sym(b,x,y,s){for(const e of STD.blocks[b]||[]){if(e[0]==='t'){cx.font=`600 ${Math.max(6,e[3]*s)}px sans-serif`;cx.fillText(e[4],x+e[1]*s,y-e[2]*s);continue;}cx.beginPath();for(let i=1;i<e.length;i+=2)i===1?cx.moveTo(x+e[i]*s,y-e[i+1]*s):cx.lineTo(x+e[i]*s,y-e[i+1]*s);e[0]==='f'?cx.fill():cx.stroke();}}
function paint(){raf=0;const W=cv.width/dpr,H=cv.height/dpr;cx.setTransform(1,0,0,1,0,0);cx.fillStyle='#05090f';cx.fillRect(0,0,cv.width,cv.height);
  if($('color').value==='shade'&&DEM){if(!shade)mkShade();const z=DEM.cs*V.s*shade.k,[a,b]=px(DEM.x0,DEM.y0+shade.h*shade.k*DEM.cs);cx.setTransform(dpr,0,0,dpr,0,0);cx.imageSmoothingEnabled=true;cx.drawImage(shade.c,a,b,shade.w*z,shade.h*z);}else{cloud();cx.drawImage(off,0,0);}
  cx.setTransform(dpr,0,0,dpr,0,0);cx.lineJoin='round';const [vx0,vy1]=wx(0,0),[vx1,vy0]=wx(W,H),pad=10/V.s;
  if(!hidden.has('contour')){for(const k of K){cx.strokeStyle=k.major?'#d98e5a':'#9a7355';cx.lineWidth=k.major?1.1:.6;cx.globalAlpha=.75;cx.beginPath();k.p.forEach((p,i)=>{const q=px(p[0],p[1]);i?cx.lineTo(q[0],q[1]):cx.moveTo(q[0],q[1]);});cx.stroke();}cx.globalAlpha=1;}
  const ss=Math.max(46,num('scale',20)*V.s);
  for(const f of F){if(hidden.has(f.code))continue;const s=f===sel,c=s?'#ffffff':colorOf(f);cx.globalAlpha=f.on?1:.4;cx.strokeStyle=cx.fillStyle=c;
    if(f.kind==='line'){let a=1e9,b=1e9,d=-1e9,e=-1e9;for(const v of f.v){a=Math.min(a,v.x);d=Math.max(d,v.x);b=Math.min(b,v.y);e=Math.max(e,v.y);}if(d<vx0-pad||a>vx1+pad||e<vy0-pad||b>vy1+pad)continue;
      const P=X.path(f);cx.beginPath();P.forEach((p,i)=>{const q=px(p[0],p[1]);i?cx.lineTo(q[0],q[1]):cx.moveTo(q[0],q[1]);});cx.setLineDash(f.on?(f.code==='UOHE'?[10,4,2,4]:[]):[4,5]);if(s){cx.strokeStyle='#f2b632';cx.lineWidth=6;cx.stroke();cx.strokeStyle=c;}else{cx.strokeStyle='#000a';cx.lineWidth=3.6;cx.stroke();cx.strokeStyle=c;}cx.lineWidth=1.8;cx.stroke();cx.setLineDash([]);
      if(s||V.s>9)for(const v of f.v){const q=px(v.x,v.y);cx.fillRect(q[0]-2.5,q[1]-2.5,5,5);if(s&&V.s>3){const t=(v===f.v[0]?['B']:[]).concat(v.t||[],v===f.v[f.v.length-1]?[f.closed?'CLS':'E']:[]).join(' ');if(t){cx.font='600 11px sans-serif';cx.lineWidth=3;cx.strokeStyle='#000c';cx.strokeText(t,q[0]+6,q[1]-6);cx.fillText(t,q[0]+6,q[1]-6);cx.strokeStyle=c;}}}}
    else{if(f.x<vx0-pad||f.x>vx1+pad||f.y<vy0-pad||f.y>vy1+pad)continue;const q=px(f.x,f.y),b=(STD.codes[f.code]||{}).b;if(s){cx.beginPath();cx.arc(q[0],q[1],15,0,7);cx.strokeStyle='#f2b632';cx.lineWidth=3;cx.stroke();cx.strokeStyle=c;}
      if(b){cx.lineWidth=4;cx.strokeStyle='#000a';sym(b,q[0],q[1],ss);cx.lineWidth=1.5;cx.strokeStyle=c;sym(b,q[0],q[1],ss);}else{cx.lineWidth=1.2;cx.beginPath();cx.moveTo(q[0]-3,q[1]-3);cx.lineTo(q[0]+3,q[1]+3);cx.moveTo(q[0]+3,q[1]-3);cx.lineTo(q[0]-3,q[1]+3);cx.stroke();}
      if(V.s>4&&f.code==='TGS'){cx.font='11px sans-serif';cx.fillText(f.z.toFixed(2),q[0]+5,q[1]+4);}}}
  cx.globalAlpha=1;const poly=(P,c,close)=>{cx.strokeStyle=c;cx.lineWidth=2;cx.beginPath();P.forEach((p,i)=>{const q=px(p[0],p[1]);i?cx.lineTo(q[0],q[1]):cx.moveTo(q[0],q[1]);});if(close)cx.closePath();cx.stroke();};
  if(draft){if(tool==='line'){const f={kind:'line',v:draft.v,closed:false};poly(X.path(f),'#f2b632');}else poly(draft.v.map(v=>[v.x,v.y]),'#f2b632',draft.v.length>2);cx.fillStyle='#f2b632';for(const v of draft.v){const q=px(v.x,v.y);cx.fillRect(q[0]-3,q[1]-3,6,6);}if(hover&&draft.v.length){const l=draft.v[draft.v.length-1];cx.setLineDash([5,5]);poly([[l.x,l.y],hover],'#f2b632');cx.setLineDash([]);}}
  if(B&&D){const t=[1,2,5,10,20,50,100,200,500,1000].find(v=>v*V.s>60)||1000;cx.fillStyle='#e9eef5';cx.fillRect(12,H-14,t*V.s,2);cx.font='12px sans-serif';cx.fillText(t+' ft',12,H-20);}}
$('color').onchange=draw;$('gonly').onchange=draw;$('scale').onchange=draw;
const zAt=(x,y)=>{if(!DEM)return null;const u=(x-DEM.x0)/DEM.cs-.5,v=(y-DEM.y0)/DEM.cs-.5;if(!(u>=0&&v>=0&&u<DEM.nx-1&&v<DEM.ny-1))return null;const i=u|0,j=v|0,a=u-i,b=v-j,o=j*DEM.nx+i,z=DEM.v;return z[o]*(1-a)*(1-b)+z[o+1]*a*(1-b)+z[o+DEM.nx]*(1-a)*b+z[o+DEM.nx+1]*a*b;};

/* ---------- pointer ---------- */
let hover=null,ptr=new Map(),drag=null;
const at=e=>{const r=cv.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top];};
function pick(a,b){let best=null,bd=14;for(const f of F){if(hidden.has(f.code))continue;if(f.kind==='point'){const q=px(f.x,f.y),d=hyp(q[0]-a,q[1]-b)-(f.code==='TGS'?0:4);if(d<bd){bd=d;best=f;}}else{const P=X.path(f);for(let i=1;i<P.length;i++){const p=px(P[i-1][0],P[i-1][1]),q=px(P[i][0],P[i][1]),dx=q[0]-p[0],dy=q[1]-p[1],t=Math.max(0,Math.min(1,((a-p[0])*dx+(b-p[1])*dy)/(dx*dx+dy*dy||1))),d=hyp(p[0]+t*dx-a,p[1]+t*dy-b)+2;if(d<bd){bd=d;best=f;}}}}return best;}
function settle(){clearTimeout(settle.t);settle.t=setTimeout(()=>{moving=0;draw();},140);}
cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);const p=at(e);ptr.set(e.pointerId,p);if(ptr.size===2){const[a,b]=[...ptr.values()];drag={pinch:hyp(a[0]-b[0],a[1]-b[1]),m:[(a[0]+b[0])/2,(a[1]+b[1])/2],moved:true};return;}
  drag={p,s:p,moved:false};if(tool==='sel'&&sel&&e.button===0){const L=sel.kind==='line'?sel.v:[sel],i=L.findIndex(v=>{const q=px(v.x,v.y);return hyp(q[0]-p[0],q[1]-p[1])<11;});if(i>=0)drag.v=L[i];}};
cv.onpointermove=e=>{const p=at(e);const w=wx(...p);if(D){const z=zAt(...w);$('pos').textContent=`N ${(w[1]+org.oy).toFixed(2)}  E ${(w[0]+org.ox).toFixed(2)}${z==null?'':'  Z '+z.toFixed(2)}`;}hover=w;
  if(!ptr.has(e.pointerId)){if(draft)draw();return;}ptr.set(e.pointerId,p);if(!drag)return;
  if(drag.pinch){if(ptr.size<2)return;const[a,b]=[...ptr.values()],d=hyp(a[0]-b[0],a[1]-b[1]),m=[(a[0]+b[0])/2,(a[1]+b[1])/2];V.x+=m[0]-drag.m[0];V.y+=m[1]-drag.m[1];zoom(m,d/drag.pinch);drag.pinch=d;drag.m=m;return;}
  if(!drag.moved&&hyp(p[0]-drag.s[0],p[1]-drag.s[1])<5)return;if(!drag.moved&&drag.v)snap();drag.moved=true;
  if(drag.v){const v=drag.v;v.x=w[0];v.y=w[1];const z=zAt(...w);if(z!=null)v.z=z;sel.edited=true;draw();}else{V.x+=p[0]-drag.p[0];V.y+=p[1]-drag.p[1];drag.p=p;moving=1;settle();draw();}};
const up=e=>{const was=drag;ptr.delete(e.pointerId);if(ptr.size)return;drag=null;if(!was||was.moved||e.type==='pointercancel'){if(was&&was.v)inspect();return;}if(e.button===0)click(at(e));};cv.onpointerup=up;cv.onpointercancel=up;
function zoom(m,k){k=Math.max(.02/V.s,Math.min(400/V.s,k));V.x=m[0]-(m[0]-V.x)*k;V.y=m[1]-(m[1]-V.y)*k;moving=1;settle();draw();}
cv.addEventListener('wheel',e=>{e.preventDefault();zoom(at(e),Math.exp(-e.deltaY*(e.deltaMode?.05:.0015)));},{passive:false});
function click(p){const w=wx(...p);if(tool==='sel'){sel=pick(...p);inspect();draw();return;}if(!D)return;
  if(tool==='pt'){const c=codeIn('P');if(!c)return;const z=zAt(...w);snap();F.push(sel={kind:'point',code:c,x:w[0],y:w[1],z:z==null?0:z,on:true,q:1,manual:true,id:nid++,info:{},grp:'manual'});changed();inspect();return;}
  if(!draft)draft={v:[],bc:false};const n=draft.v.length;
  // a click on an existing shot takes its exact position
  let x=w[0],y=w[1],z=zAt(x,y);if(tool==='line'){let bd=9;for(const f of F){if(hidden.has(f.code))continue;for(const v of f.kind==='line'?f.v:[f]){const q=px(v.x,v.y),d=hyp(q[0]-p[0],q[1]-p[1]);if(d<bd){bd=d;x=v.x;y=v.y;z=v.z;}}}}
  if(n&&hyp(draft.v[n-1].x-x,draft.v[n-1].y-y)<.05)return;draft.v.push({x,y,z:z==null?(n?draft.v[n-1].z:0):z,t:[]});hintUp();draw();}
cv.ondblclick=()=>{if(draft&&draft.v.length>1)finish(false);};
addEventListener('keydown',e=>{if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;if(e.key==='Escape')cancel();else if(e.key==='Enter'&&draft&&e.target.tagName!=='BUTTON'){e.preventDefault();finish(false);}else if(e.key==='Backspace'&&draft){e.preventDefault();draft.v.pop();draw();}else if((e.key==='Delete'||e.key==='Backspace')&&sel){del();}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();back();}else if(e.key.toLowerCase()==='c'&&draft&&tool==='line'&&!e.ctrlKey)curve();});

/* ---------- drawing tools ---------- */
const lastCode={L:'RWLK',P:'MISC'};
function setTool(t){tool=t;draft=null;document.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tool===t));hintUp();draw();}
document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>{if(b.dataset.tool==='line'&&D&&!DEM)note('Run Make topo first. New lines take their elevation from the ground it finds.');setTool(b.dataset.tool);});
const cancel=()=>setTool('sel');
function codeIn(k){const v=($('hc')||{value:lastCode[k]}).value.trim().toUpperCase(),c=STD.codes[v];if(!c||(k==='L')!==!!c.l){note(`${v||'That'} is not a St Paul ${k==='L'?'line':'point'} code.`,true);tab('R');return null;}lastCode[k]=v;note('');return v;}
function hintUp(){const h=$('hint');h.hidden=tool==='sel';if(tool==='sel')return;const k=tool==='pt'?'P':'L',n=draft?draft.v.length:0;
  if(tool==='area'){h.innerHTML=`<span>${n<3?'Click the corners of the area.':'Area ready.'}</span><button id="hgo" ${n<3?'disabled':''}>Load only this area</button>${clip?'<button id="hall">Load everything</button>':''}<button id="hx">Cancel</button>`;$('hgo').onclick=()=>{if(!safe())return;clip=draft.v.map(v=>[v.x+org.ox,v.y+org.oy]);setTool('sel');load();};if(clip)$('hall').onclick=()=>{if(!safe())return;clip=null;setTool('sel');load();};}
  else{const old=$('hc')?$('hc').value:lastCode[k];h.innerHTML=`<label>Code <input id="hc" list="dl${k}" style="width:110px;text-transform:uppercase" value="${esc(STD.codes[old.toUpperCase()]&&(k==='L')===!!STD.codes[old.toUpperCase()].l?old:lastCode[k])}"></label>`+(k==='L'?`<button id="hc1" ${n?'':'disabled'} aria-pressed="${!!(draft&&draft.bc)}">${draft&&draft.bc?'End curve (EC)':'Begin curve (BC)'}</button><button id="he" ${n>1?'':'disabled'}>End (E)</button><button id="hcl" ${n>2?'':'disabled'}>Close (CLS)</button>`:'<span>Click to place.</span>')+'<button id="hx">Done</button>';if(k==='L'){$('hc1').onclick=curve;$('he').onclick=()=>finish(false);$('hcl').onclick=()=>finish(true);}}
  $('hx').onclick=cancel;}
function curve(){if(!draft||!draft.v.length)return;const t=draft.v[draft.v.length-1].t;if(draft.bc){if(t.includes('BC'))t.splice(t.indexOf('BC'),1);else t.push('EC');draft.bc=false;}else{t.push('BC');draft.bc=true;}hintUp();draw();}
function finish(cl){if(tool!=='line'||!draft)return;const L=draft.v[draft.v.length-1];if(draft.v.length<2)return;const c=codeIn('L');if(!c)return;if(draft.bc){if(L.t.includes('BC'))L.t=[];else L.t.push('EC');}snap();F.push(sel={kind:'line',code:c,v:draft.v,closed:cl,on:true,q:1,manual:true,id:nid++,info:{},grp:'manual'});draft=null;changed();inspect();hintUp();}

/* ---------- edits ---------- */
const snap=()=>{undo.push(JSON.stringify(F));if(undo.length>40)undo.shift();$('undo').disabled=false;};
function back(){if(!undo.length)return;F=JSON.parse(undo.pop());sel=null;$('undo').disabled=!undo.length;changed();inspect();}$('undo').onclick=back;
function changed(){dirty=true;lists();draw();}
function del(){if(!sel)return;snap();F=F.filter(f=>f!==sel);sel=null;changed();inspect();}
function applyQ(){for(const f of F)if(!f.manual&&!f.forced)f.on=f.q>=minQ;}
$('minq').oninput=e=>{minQ=e.target.value/100;$('qv').textContent=e.target.value+'%';applyQ();changed();};
let weakI=0;$('weak').onclick=()=>{const L=F.filter(f=>f.on&&!f.manual&&!f.forced&&f.code!=='TGS').sort((a,b)=>a.q-b.q);if(!L.length){note('Nothing left to check.');return;}sel=L[weakI++%L.length];const p=sel.kind==='line'?sel.v[sel.v.length>>1]:sel;V.s=Math.max(V.s,6);V.x=cv.width/dpr/2-p.x*V.s;V.y=cv.height/dpr/2+p.y*V.s;inspect();draw();};
function lists(){const n={};for(const f of F){const e=n[f.code]||(n[f.code]=[0,0,f]);e[0]++;if(f.on)e[1]++;}const ks=Object.keys(n).sort();$('qbox').hidden=!F.length;for(const i of['xcsv','xdxf','xrep','save'])$(i).disabled=!F.length;$('undo').disabled=!undo.length;
  if(!ks.length&&!K.length){$('lays').textContent='Layers show here after Make topo.';return;}
  const row=(k,c,t,l,m)=>`<label class="lay"><input type="checkbox" data-l="${k}" ${hidden.has(k)?'':'checked'}><i style="background:${c}"></i><div><b>${t}</b><span>${l}</span></div><em>${m}</em></label>`;
  $('lays').className='';$('lays').innerHTML=ks.map(k=>row(k,colorOf(n[k][2]),`${k} · ${esc((STD.codes[k]||{n:k}).n)}`,X.layerOf(n[k][2]),n[k][1]===n[k][0]?n[k][0]:n[k][1]+' of '+n[k][0])).join('')+(K.length?row('contour','#d98e5a','Contours','C-SURF-EG-MAJR, C-SURF-EG-MINR',K.length):'')+'<p class="mut" style="margin-top:6px">Unticked layers are hidden and left out of the export.</p>';
  $('lays').querySelectorAll('[data-l]').forEach(i=>i.onchange=()=>{i.checked?hidden.delete(i.dataset.l):hidden.add(i.dataset.l);draw();});}
function inspect(){const s=$('insp');s.hidden=!sel;document.querySelector('[data-t=R]').textContent=sel?'Item: '+sel.code:'Layers';if(!sel)return;$('R').scrollTop=0;const f=sel,i=f.info||{},k=f.kind==='line'?'L':'P',c=STD.codes[f.code]||{},R=[];const add=(a,b)=>R.push(`<div class="row" style="margin:3px 0"><span class="mut">${a}</span><span style="text-align:right">${b}</span></div>`);
  if(!f.manual)add('Confidence',Math.round(f.q*100)+'%');if(k==='P')add('Elevation',f.z.toFixed(2));if(i.h)add(['curb','wall'].includes(f.grp)?'Face height':'Height',i.h.toFixed(['curb','wall'].includes(f.grp)?2:0)+' ft');if(i.dbh)add('Trunk',i.dbh.toFixed(1)+' in');if(i.crown)add('Crown',i.crown.toFixed(0)+' ft');if(i.len)add('Length',i.len.toFixed(0)+' ft');if(i.w)add('Width',i.w.toFixed(1)+' ft');if(i.paint)add('Paint',i.paint);if(i.gap>5)add('Longest gap bridged',i.gap.toFixed(0)+' ft');if(i.area)add('Area',i.area.toFixed(0)+' sq ft');if(k==='L')add('Shots',f.v.length);
  const also={UTEL:'Orange paint also marks fiber (UFO) and cable TV (UCATV). Change the code if that is what it is.',SANL:'Green paint also marks storm sewer (STL). Change the code if that is what it is.',UEL:'From red paint on the ground. The elevation is the ground, not the line.',UGAS:'From yellow paint on the ground. The elevation is the ground, not the line.',WML:'From blue paint on the ground. The elevation is the ground, not the line.',RTOC:'Change to RLTC, RRTC or RGTC if you code curb tops by side or by granite.',TFNC:f.q<.4?'From an aerial scan a fence and a narrow hedge look alike.':'',BGCR:'A small, low building near a larger one. Change to BLD if it is not a garage.'}[f.code];s.innerHTML=`<h2>${esc(f.code)} · ${esc(c.n||'')}</h2><p class="mut">${X.layerOf(f)}</p><label class="mut">Code<input id="ic" list="dl${k}" value="${esc(f.code)}" style="text-transform:uppercase"></label><label class="mut" style="display:block;margin-top:8px">Note<input id="in" value="${esc(f.note||'')}" placeholder="Added after the code"></label>${R.join('')}${also?`<p class="mut">${also}</p>`:''}<canvas id="sec"></canvas><p class="mut" id="secT"></p><label class="chk"><input type="checkbox" id="io" ${f.on?'checked':''}>Include in the export</label><div class="g2">${k==='L'?'<button id="ir">Reverse</button>':''}<button id="idl">Delete</button></div>`;
  $('ic').onchange=e=>{const v=e.target.value.trim().toUpperCase(),n=STD.codes[v];if(!n||(k==='L')!==!!n.l){e.target.value=f.code;note(`${v} is not a St Paul ${k==='L'?'line':'point'} code.`,true);return;}note('');snap();sel=f;f.code=v;f.edited=f.forced=f.on=true;changed();inspect();};
  $('in').onchange=e=>{snap();f.note=e.target.value.replace(/[\r\n]/g,' ');f.edited=true;changed();};$('io').onchange=e=>{snap();f.on=e.target.checked;f.forced=true;changed();};$('idl').onclick=del;
  if(k==='L')$('ir').onclick=()=>{snap();f.v.reverse();for(const v of f.v)v.t=(v.t||[]).map(t=>t==='BC'?'EC':t==='EC'?'BC':t);f.edited=true;changed();inspect();};
  // look at the points themselves: side view of a pole or tree, cut across a line
  let a,b,w,t;if(k==='P'){const r=f.grp==='tree'?Math.max(12,(i.crown||24)*.6):f.grp==='ground'?6:12;a=[f.x-r,f.y];b=[f.x+r,f.y];w=f.grp==='tree'?4:f.grp==='ground'?2:3;t='Side view, looking north';}else{const m=Math.max(1,f.v.length>>1),p=f.v[m-1],q=f.v[m],h=hyp(q.x-p.x,q.y-p.y)||1,r=f.grp==='building'?14:f.grp==='slope'?20:f.grp==='bridge'?30:f.grp==='plant'?12:6,X0=(p.x+q.x)/2,Y0=(p.y+q.y)/2;a=[X0+(q.y-p.y)/h*-r,Y0+(q.x-p.x)/h*r];b=[X0-(q.y-p.y)/h*-r,Y0-(q.x-p.x)/h*r];w=Math.min(h/2,f.grp==='curb'?3:4);t='Cut across the line, at mid length';}
  $('secT').textContent=t;if(D&&D.n)send({m:'section',a,b,w,id:++secReq});}
function drawSection(m){const c=$('sec');if(!c)return;const W=c.clientWidth,H=c.clientHeight,r=Math.min(2,devicePixelRatio||1);c.width=W*r;c.height=H*r;const g=c.getContext('2d');g.scale(r,r);const P=m.p;g.font='11px sans-serif';g.fillStyle='#9fb0c4';if(!P.length){g.fillText('No points here',10,20);return;}
  let z0=1e9,z1=-1e9;for(let i=0;i<P.length;i+=3){if(P[i+2]===2)continue;z0=Math.min(z0,P[i+1]);z1=Math.max(z1,P[i+1]);}const pad=.06*(z1-z0)+.1;z0-=pad;z1+=pad;let s=(W-44)/m.L,v=H/(z1-z0);if(v<s)s=v;else v=Math.min(v,s*4);const x0=40+((W-44)-m.L*s)/2;
  for(let i=0;i<P.length;i+=3){if(P[i+2]===2)continue;g.fillStyle=P[i+2]===1?'#d9a066':'#6fd08a';g.fillRect(x0+P[i]*s,H-(P[i+1]-z0)*v,1.6,1.6);}g.strokeStyle='#f2b63266';g.beginPath();g.moveTo(x0+m.L*s/2,0);g.lineTo(x0+m.L*s/2,H);g.stroke();
  g.fillStyle='#9fb0c4';g.fillText((z0+H/v).toFixed(1),4,12);g.fillText(z0.toFixed(1),4,H-4);g.textAlign='right';g.fillText(m.L.toFixed(0)+' ft wide'+(v>s*1.05?', height ×'+(v/s).toFixed(1):''),W-4,12);}

/* ---------- files out ---------- */
const base=()=>((files[0]&&files[0].name)||workName||'topo').replace(/\.[a-z]+$/i,'').replace(/[^\w.-]+/g,'_');let workName='';
function out(t,n,ty){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([t],{type:ty}));a.download=n;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);}
const live=()=>F.filter(f=>f.on&&!hidden.has(f.code)),eo=()=>({start:Math.max(1,Math.round(num('start',1000))),scale:num('scale',20),flat:$('oflat').checked,symbols:$('osym').checked,numbers:$('onum').checked,verts:$('overt').checked,header:$('ohead').checked,contours:!hidden.has('contour')});
$('xcsv').onclick=()=>out(X.csv(live(),org,eo()),base()+'_PNEZD.csv','text/csv');$('xdxf').onclick=()=>out(X.dxf(live(),K,org,eo()),base()+'_topo.dxf','application/dxf');$('xrep').onclick=()=>out(X.report(live(),org,eo()),base()+'_report.csv','text/csv');
$('save').onclick=()=>{out(JSON.stringify({app:'cstp-scan',v:1,name:base(),org,b:B,features:F,contours:K}),base()+'_work.json','application/json');dirty=false;};
$('wfile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f||!safe())return;try{const w=JSON.parse(await f.text());if(w.app!=='cstp-scan')throw 0;const same=D&&w.org.ox===org.ox&&w.org.oy===org.oy;if(!same){D=null;DEM=null;shade=null;files=[];$('run').disabled=$('reload').disabled=true;$('info').textContent='Work file only. No cloud loaded.';}workName=w.name;org=w.org;F=w.features;K=w.contours||[];B=same?B:w.b;nid=F.reduce((m,q)=>Math.max(m,q.id||0),0)+1;undo=[];sel=null;hidden.clear();$('empty').hidden=true;note('');inspect();lists();fit();dirty=false;}catch(_){note('That is not a CSTP Scan work file.',true);}};
addEventListener('beforeunload',e=>{if(dirty&&F.length)e.preventDefault();});
function tab(t){document.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===t));$('L').classList.toggle('on',t==='L');$('R').classList.toggle('on',t==='R');}document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>tab(b.dataset.t));
for(const[c,v]of Object.entries(STD.codes))$(v.l?'dlL':'dlP').insertAdjacentHTML('beforeend',`<option value="${c}">${esc(v.n)}</option>`);
boot();window.CSTP={get features(){return F;},get view(){return V;},get org(){return org;}};
})();
