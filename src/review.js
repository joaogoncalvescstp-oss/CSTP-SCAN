/* Review: one item at a time, with a small piece of the scan round it drawn in elevation, and the codes it could be. */
function reviewTool(){
const COMPASS=['north','northeast','east','southeast','south','southwest','west','northwest'];
const PICK={casting:'UMH STMH SNMH STCB SGRT SCBMH UTMH UEMH WGV CHK',tree:'TDTR TCTR TSHRB TSTP UPP ULP TSGN TPST UTSL',pole:'UPP ULP UTPP UTSL UTS TSGN TFLG TPST UGP TDTR',ground:'TGS CHK STCB STMH SNMH WHYD WTNH WGV TSGN'};
const LINE=[['curbs','RCFL RBCB RTOC TTW TBW'],['surface','RBIT RCED RWLK RDRC RDRA RMONO TGDN RBCL RWCL'],['buildings','BLD BGCR BDEC BCAN RSTP TPLTR'],['trees','UOHE UOHT'],['fences','TFNC RGR BHR THDG TBSH TRL'],['slopes','TOP TOE TMS TGB']];
const R={on:false,q:[],i:0,az:0,snip:null,id:0,done:0,at:0};
const get=()=>F.find(f=>f.id===R.q[R.i]);
const spot=f=>f.kind==='line'?f.v[Math.min(f.v.length-1,R.at)]:f;
const sort={pts:f=>f.kind==='point'&&f.code!=='TGS',lines:f=>f.kind==='line'&&f.grp!=='wire',tgs:f=>f.code==='TGS',all:f=>f.grp!=='wire'};
// the app's first guess is the code it found (or was found before a change), its second the next it thought of
const guess=f=>{const first=f.manual?null:(f.found||f.was||f.code),second=(f.alt||[]).find(c=>c!==first&&STD.codes[c]);return{first,second};};
const choices=f=>{const s=ENG.stepOf(f.was||f.code),l=f.kind==='line'?(LINE.find(q=>q[0]===s)||LINE[0])[1]:PICK[f.grp]||PICK.pole;return[...new Set([f.code,...(f.was&&f.was!==f.code?[f.was]:[]),...(f.alt||[]),...l.split(' ')])].filter(c=>STD.codes[c]).slice(0,9);};
function queue(first){const w=$('rvw').value,out=$('rvo').checked,again=$('rva').checked;const L=F.filter(f=>sort[w](f)&&(!f.manual||f===first)&&(f.on||out)&&(!f.ok||again)&&!hidden.has(f.code));
  // least certain first; the curb lines that share one face are reviewed once each
  L.sort((a,b)=>(a===first?-1:b===first?1:0)||!!b.check-!!a.check||a.q-b.q);R.q=L.map(f=>f.id);R.i=0;R.done=0;show();}
function open(){if(!F.length)return;mo.set('rev');if(pho.state.on)pho.close();const s=sel;if(s)$('rvw').value=s.code==='TGS'?'tgs':s.kind==='line'?'lines':'pts';cancel();R.on=true;$('rev').hidden=false;$('review').setAttribute('aria-pressed',true);if(s){if(!s.on)$('rvo').checked=true;if(s.ok)$('rva').checked=true;}tab('');mo.up();queue(s);$('rev').focus({preventScroll:true});}
function close(){R.on=false;lk.clear();$('rev').hidden=true;$('review').setAttribute('aria-pressed',false);mo.up();draw();cv.focus({preventScroll:true});}
const okd=()=>new Set(F.filter(f=>f.ok).map(f=>f.id));
function show(){const f=get();R.okd=okd();R.snip=null;$('rvm').hidden=!!f;$('rvb').hidden=!f;if(!f){$('rvn').textContent='';$('rvm').textContent=R.q.length?'That was the last one.':'Nothing here left to review. Change what to show, or tick Already reviewed.';lk.clear();paintBoth();return;}
  if(f.kind==='line')R.at=R.pick===f.id?R.at:f.v.length>>1;R.pick=f.id;multi.clear();sel=f;const p=spot(f);
  if(f.kind==='line'){const a=f.v[Math.max(0,R.at-1)],b=f.v[Math.min(f.v.length-1,R.at+1)];R.az=Math.atan2(b.x-a.x,b.y-a.y);}else R.az=0;
  lk.button();lk.show(f);goTo(p);pan(0,-Math.min($('rev').offsetHeight/2,cv.clientHeight*.32));inspect();draw();text();ask();}
function text(){const f=get();if(!f)return;const c=STD.codes[f.code]||{},left=R.q.length;$('rvn').textContent=`${R.i+1} of ${left}`;
  $('rvc').innerHTML=`<b>${esc(f.code)}</b> ${esc(c.n||'')} <span class="mut">${X.layerOf(f)}${f.manual?'':', '+Math.round(f.q*100)+'% sure'}${f.info&&f.info.h?', '+f.info.h.toFixed(f.info.h<8?2:0)+' ft '+(f.kind==='line'?'face':'tall'):''}${f.on?'':', left out'}${f.ok?', reviewed':''}</span>${f.why&&!f.edited?`<br><span class="mut">Why: ${esc(f.why)}.</span>`:''}${f.check?`<br><span class="late">${esc(f.check)}</span>`:''}`;
  // the code in use is bright, with a thick outline and a tick; the app's first and second guesses and your own choice are
  // labelled, so none of it rests on colour
  const G=guess(f),mine=f.edited&&f.code!==G.first,lab=k=>(k===f.code?'<i>✓ now</i>':'')+(k===G.first?'<i>1st guess</i>':k===G.second?'<i>2nd guess</i>':'')+(mine&&k===f.code?'<i>your choice</i>':'');
  const L=choices(f),all=R.all?Object.keys(STD.codes).filter(k=>(f.kind==='line')===!!STD.codes[k].l&&!L.includes(k)).sort():[];
  $('rvk').classList.toggle('many',!!R.all);$('rvk').innerHTML=L.map((k,i)=>`<button data-c="${k}" aria-pressed="${k===f.code}" title="${esc(STD.codes[k].n)} (${i+1})"><b>${i+1} ${k}</b>${lab(k)}<span>${esc(STD.codes[k].n)}</span></button>`).join('')
    +`<button class="all" id="rvK" aria-pressed="false">${R.all?'Fewer codes':'All codes'}</button>`+all.map(k=>`<button data-c="${k}" aria-pressed="${k===f.code}" title="${esc(STD.codes[k].n)}"><b>${k}</b>${lab(k)}<span>${esc(STD.codes[k].n)}</span></button>`).join('');
  $('rvk').querySelectorAll('button[data-c]').forEach(b=>b.onclick=()=>code(b.dataset.c));$('rvK').onclick=()=>{R.all=!R.all;text();};
  $('rvi').value='';$('rvi').setAttribute('list',f.kind==='line'?'dlL':'dlP');$('rvs').hidden=f.kind!=='line';}
const size=()=>+$('rvz').value;
function ask(){const f=get();if(!f)return;const p=spot(f);R.wait=true;paintBoth();if(D)send({m:'snip',id:++R.id,x:p.x,y:p.y,near:size()*.75,far:Math.max(size()*.75,20,R.vS?+$('rvSD').value+25:0)});}
function got(m){if(m.id!==R.id||!R.on)return;R.wait=false;R.snip=m;paintBoth();}
/* one elevation: w ft across, looking along R.az, only what lies within deep ft of the item */
function elevation(cv,w,deep,z0,name){const W=cv.clientWidth,H=cv.clientHeight,r=Math.min(2,devicePixelRatio||1);if(!W)return;cv.width=W*r;cv.height=H*r;const g=cv.getContext('2d');g.scale(r,r);g.font='11px sans-serif';const f=get();if(!f)return;const say=t=>{g.fillStyle='#9fb0c4';g.fillText(t,10,20);};
  if(!D){say('Open the scan to see its points here.');return;}if(!R.snip){say('Reading the points');return;}
  const p=spot(f),s=W/w,X0=W/2,rx=Math.cos(R.az),ry=-Math.sin(R.az),lx=Math.sin(R.az),ly=Math.cos(R.az),Y=z=>H-(z-z0)*s,st=[.5,1,2,5,10,20,50].find(k=>k*s>17)||100;
  g.lineWidth=1;for(let z=Math.ceil(z0/st)*st;Y(z)>0;z+=st){g.strokeStyle='#1b2a41';g.beginPath();g.moveTo(0,Y(z)+.5);g.lineTo(W,Y(z)+.5);g.stroke();g.fillStyle='#7f92aa';if(Y(z)>30&&Y(z)<H-18)g.fillText(z.toFixed(st<1?1:0),3,Y(z)-2);}
  const{P,c,rgb}=R.snip,o=[],n=c.length;for(let i=0;i<n;i++){if(c[i]===2)continue;const x=P[i*3],y=P[i*3+1],u=x*rx+y*ry,d=x*lx+y*ly;if(Math.abs(u)<=w/2&&Math.abs(d)<=deep)o.push([d,u,P[i*3+2],i]);}
  // far points first, and dimmer, so what stands in front is on top
  o.sort((a,b)=>b[0]-a[0]);const k=Math.max(1.4,Math.min(4,s*.045));for(const[d,u,z,i]of o){const y=Y(z);if(y<0||y>H)continue;g.globalAlpha=.55+.45*(1-(d+deep)/(2*deep));g.fillStyle=rgb?`rgb(${rgb[i*3]},${rgb[i*3+1]},${rgb[i*3+2]})`:c[i]===1?PAL.cut[0]:PAL.cut[1];g.fillRect(X0+u*s-k/2,y-k/2,k,k);}g.globalAlpha=1;
  // the item itself
  g.strokeStyle='#f2b632';g.lineWidth=1.5;const y0=Y(p.z),top=f.kind==='point'&&f.info&&f.info.h?Y(p.z+f.info.h):y0-26;g.setLineDash([5,4]);g.beginPath();g.moveTo(X0,y0);g.lineTo(X0,Math.max(0,top));g.stroke();g.setLineDash([]);g.beginPath();g.arc(X0,y0,4.5,0,7);g.stroke();
  const tag=(t,x,y,a)=>{g.textAlign=a||'left';const q=g.measureText(t).width;g.fillStyle='#05090fcc';g.fillRect(a==='right'?x-q-3:x-3,y-11,q+6,15);g.fillStyle='#e9eef5';g.fillText(t,x,y);g.textAlign='left';};
  tag(f.code,X0+9,y0-7);tag(name,6,14);g.strokeStyle='#e9eef5';g.lineWidth=2;const bar=[1,2,5,10,20].filter(k=>k*s<W*.35).pop()||1;g.beginPath();g.moveTo(W-10-bar*s,H-8);g.lineTo(W-10,H-8);g.stroke();tag(bar+' ft',W-10,H-14,'right');if(!o.length)tag('No points here',W/2-35,H/2);}
/* street view: the scan in perspective from eye height, standing back from the item and looking at it along R.az */
function street(cv){const W=cv.clientWidth,H=cv.clientHeight,r=Math.min(2,devicePixelRatio||1);if(!W||cv.hidden)return;cv.width=W*r;cv.height=H*r;const g=cv.getContext('2d');g.scale(r,r);g.font='11px sans-serif';const f=get();if(!f)return;
  const say=t=>{g.fillStyle='#9fb0c4';g.fillText(t,10,20);};if(!D){say('Open the scan to see its points here.');return;}if(!R.snip){say('Reading the points');return;}
  const p=spot(f),back=+$('rvSD').value,lx=Math.sin(R.az),ly=Math.cos(R.az),rx=Math.cos(R.az),ry=-Math.sin(R.az),cx=-lx*back,cy=-ly*back,{P,c,rgb}=R.snip,n=c.length;
  // the eye is 5.5 ft over the ground where you stand: the lowest points near there say where that is
  let gz=p.z;{const z=[];for(let i=0;i<n;i++)if(c[i]===1&&Math.hypot(P[i*3]-cx,P[i*3+1]-cy)<5)z.push(P[i*3+2]);if(z.length>3){z.sort((a,b)=>a-b);gz=z[z.length>>1];}}
  // how tall the item is, so all of it fits: the view is shifted up, as an architect's camera is, not tipped
  let t=f.kind==='point'&&f.info&&f.info.h||0;if(!t){for(let i=0;i<n;i++)if(c[i]!==2&&Math.hypot(P[i*3],P[i*3+1])<4)t=Math.max(t,P[i*3+2]-p.z);}t=Math.max(8,t);
  const ez=gz+5.5,Fl=Math.min(W/(2*Math.tan(35*Math.PI/180)),.78*H*back/t),y0=H*.88+(p.z-ez)/back*Fl,o=[];
  for(let i=0;i<n;i++){const dx=P[i*3]-cx,dy=P[i*3+1]-cy,d=dx*lx+dy*ly;if(d<1)continue;const u=dx*rx+dy*ry,x=W/2+u/d*Fl,y=y0-(P[i*3+2]-ez)/d*Fl;if(x<-4||x>W+4||y<-4||y>H+4)continue;o.push([d,x,y,i]);}
  o.sort((a,b)=>b[0]-a[0]);for(const[d,x,y,i]of o){const k=Math.max(1.2,Math.min(6,Fl*.05/d));g.globalAlpha=Math.max(.35,Math.min(1,1.25-d/(back*3)));g.fillStyle=rgb?`rgb(${rgb[i*3]},${rgb[i*3+1]},${rgb[i*3+2]})`:c[i]===1?PAL.cut[0]:c[i]===2?'#3a4a60':PAL.cut[1];g.fillRect(x-k/2,y-k/2,k,k);}g.globalAlpha=1;
  // the item: a gold ring at its foot and its code over it
  const d=back,X0=W/2,Yb=y0-(p.z-ez)/d*Fl,top=y0-(p.z+t-ez)/d*Fl;g.strokeStyle='#f2b632';g.lineWidth=2.5;g.setLineDash([6,4]);g.beginPath();g.moveTo(X0,Yb);g.lineTo(X0,Math.max(4,top));g.stroke();g.setLineDash([]);g.beginPath();g.ellipse(X0,Yb,14,6,0,0,7);g.stroke();
  const tag=(t,x,y)=>{const q=g.measureText(t).width;g.fillStyle='#05090fcc';g.fillRect(x-3,y-11,q+6,15);g.fillStyle='#e9eef5';g.fillText(t,x,y);};g.font='600 12px sans-serif';tag(f.code,X0+10,Math.max(16,Math.min(H-8,top)));g.font='11px sans-serif';tag(`The scan from eye height, ${back} ft back`,6,14);if(!o.length)tag('No points in view',W/2-45,H/2);}
function paintBoth(){const f=get(),a=$('rvA'),b=$('rvB');if(!R.on)return;street($('rvS'));const look='looking '+COMPASS[((Math.round(R.az/(Math.PI/4))%8)+8)%8];$('rvl').textContent=look;const z=f?spot(f).z:0,w=size();elevation(a,w,w/2,z-w*.14,w+' ft');
  let t=f&&f.kind==='point'&&f.info&&f.info.h||0;if(R.snip&&f&&!t){const{P,c}=R.snip;for(let i=0;i<c.length;i++)if(c[i]!==2&&Math.hypot(P[i*3],P[i*3+1])<4)t=Math.max(t,P[i*3+2]-z);}t=Math.max(8,Math.min(130,t))*1.12;const wb=Math.max(t*(b.clientWidth/(b.clientHeight||1))*1.08,12);elevation(b,wb,Math.min(20,Math.max(w/2,8)),z-t*.05,'Whole height');}
const next=n=>{if(!R.q.length)return;R.i=Math.max(0,Math.min(R.q.length,R.i+n));R.pick=0;show();};
function mark(f,on){for(const q of f.kind==='line'&&f.pair&&f.check?F.filter(q=>q.pair===f.pair):[f])delete q.check;f.was=f.was||f.code;f.ok=f.forced=true;f.on=on;}
function code(c){const f=get();if(!f)return;c=c.trim().toUpperCase();const n=STD.codes[c];if(!n||(f.kind==='line')!==!!n.l){$('rvt').textContent=`${c||'That'} is not a St Paul ${f.kind==='line'?'line':'point'} code.`;return;}snap('Reviewed '+f.code);mark(f,true);const other=c!==f.code;if(other){f.code=c;f.edited=true;hidden.delete(c);}else lk.keepSign(f);step(f,'coded '+c);
  // a tree is measured at once, and what it comes to is said beside the count
  if(other)lk.recoded(f,t=>{$('rvt').textContent=`${t} ${R.done} reviewed.`;});}
function right(){const f=get();if(!f)return;snap('Reviewed '+f.code);mark(f,true);lk.keepSign(f);step(f,(f.code+' '+(f.code==='TSGN'&&f.note||'')).trim()+' kept');}
function wrong(){const f=get();if(!f)return;snap('Review: '+f.code+' is not there');mark(f,false);step(f,f.code+' left out');}
function step(f,t){R.done++;$('rvt').textContent=`Last one ${t}. ${R.done} reviewed.`;changed();next(1);}
function turn(a){R.az+=a;paintBoth();}
/* true when the key was used here */
function key(e,k){if(!R.on||e.ctrlKey||e.metaKey||e.altKey)return false;const btn=e.target.tagName==='BUTTON'&&(k==='enter'||k===' ');if(btn)return true;
  if(k==='escape')close();else if(k==='enter')right();else if(k==='x')wrong();else if(k==='arrowright')next(1);else if(k==='arrowleft')next(-1);else if(k>='1'&&k<='9'){const c=get()&&choices(get())[k-1];if(c)code(c);}else return false;e.preventDefault();return true;}
$('review').onclick=()=>R.on?close():open();$('rvx').onclick=close;$('rvy').onclick=right;$('rvd').onclick=wrong;$('rvp').onclick=()=>next(-1);$('rvf').onclick=()=>next(1);$('rvL').onclick=()=>turn(-Math.PI/4);$('rvR').onclick=()=>turn(Math.PI/4);
$('rvz').onchange=ask;for(const i of['rvw','rvo','rva'])$(i).onchange=()=>queue();$('rvi').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();code(e.target.value);$('rev').focus({preventScroll:true});}else if(e.key==='Escape'){e.target.value='';$('rev').focus({preventScroll:true});}};$('rvg').onclick=()=>code($('rvi').value);
$('rvs').onclick=()=>{const f=get();if(f){R.at=(R.at+1)%f.v.length;show();}};
for(const c of[$('rvA'),$('rvB')]){let x=null;c.onpointerdown=e=>{x=e.clientX;c.setPointerCapture(e.pointerId);};c.onpointermove=e=>{if(x!=null){turn((e.clientX-x)*.012);x=e.clientX;}};c.onpointerup=c.onpointercancel=()=>{x=null;};}
/* Google Street View at the item, as FBK Checker does it: with no key, Google Maps' own keyless Street View link in a new tab,
   standing back from the item and facing it; with a Maps JavaScript key typed into Settings (kept in this browser only), a live
   panorama in the app, turned to face the item from wherever Google's nearest panorama is, with the item marked */
const gkey=()=>{try{return localStorage.getItem('cstp-gkey')||'';}catch(_){return'';}};$('gkey').value=gkey();$('gkey').onchange=e=>{try{const v=e.target.value.trim();v?localStorage.setItem('cstp-gkey',v):localStorage.removeItem('cstp-gkey');}catch(_){}};
const bear=(la1,lo1,la2,lo2)=>{const r=Math.PI/180,y=Math.sin((lo2-lo1)*r)*Math.cos(la2*r),x=Math.cos(la1*r)*Math.sin(la2*r)-Math.sin(la1*r)*Math.cos(la2*r)*Math.cos((lo2-lo1)*r);return(Math.atan2(y,x)/r+360)%360;};
let gPano=null,gMarks=[],gAt=null;
/* FBK Checker's fix for Street View drawn with its colours inverted: a plain layer laid over the panorama (never inside it) that
   inverts what is under it with mix-blend-mode:difference on white, on by default; it follows the panorama into full screen,
   where only what is inside the full-screen element is drawn */
let gInv=true;const invSync=()=>{$('gsvI').classList.toggle('on',gInv);$('gsvV').checked=gInv;};$('gsvV').onchange=e=>{gInv=e.target.checked;invSync();};invSync();
const invFull=()=>{const ov=$('gsvI'),pd=$('gsvP'),w=$('gsvW'),fs=document.fullscreenElement||document.webkitFullscreenElement||null,inSv=fs&&(fs===pd||pd.contains(fs)||fs.contains(pd));
  if(inSv){fs.appendChild(ov);ov.style.position='fixed';ov.style.zIndex='2147483647';ov.style.display=gInv?'block':'none';}else{w.appendChild(ov);ov.style.position='absolute';ov.style.zIndex='';ov.style.display='';}};
document.addEventListener('fullscreenchange',invFull);document.addEventListener('webkitfullscreenchange',invFull);
function gsvURL(lat,lon,h){return`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat.toFixed(6)},${lon.toFixed(6)}&heading=${h.toFixed(1)}&pitch=0&fov=90`;}
// the points of the drawing near the item, as labelled markers in the panorama: the item as a pin, the rest as dots with their code
function gMarkers(f,E,N){for(const m of gMarks)m.setMap(null);gMarks=[];const near=F.filter(q=>q.kind==='point'&&q!==f&&(q.on||q===sel)&&!hidden.has(q.code)&&Math.hypot(q.x+org.ox-E,q.y+org.oy-N)<200).sort((a,b)=>Math.hypot(a.x+org.ox-E,a.y+org.oy-N)-Math.hypot(b.x+org.ox-E,b.y+org.oy-N)).slice(0,80);
  const ll=q=>{const[a,b]=LL.surveyToLL(q.x+org.ox,q.y+org.oy);return new google.maps.LatLng(a,b);};
  for(const q of near)gMarks.push(new google.maps.Marker({position:ll(q),map:gPano,title:q.code+(q.note?' '+q.note:''),label:{text:q.code,color:'#111',fontSize:'11px',fontWeight:'700'},icon:{path:google.maps.SymbolPath.CIRCLE,scale:9,fillColor:'#e9eef5',fillOpacity:.95,strokeColor:'#111',strokeWeight:2}}));
  const p=f.kind==='line'?(f===get()?spot(f):f.v[f.v.length>>1]):f;gMarks.push(new google.maps.Marker({position:ll(p),map:gPano,title:f.code,zIndex:999,label:{text:f.code,color:'#111',fontSize:'13px',fontWeight:'800'},icon:{path:google.maps.SymbolPath.BACKWARD_CLOSED_ARROW,scale:8,fillColor:'#f2b632',fillOpacity:1,strokeColor:'#fff',strokeWeight:3,labelOrigin:new google.maps.Point(0,-4)}}));}
function keyForm(){$('gsvW').classList.remove('pano');$('gsvP').innerHTML=`<div style="max-width:420px;line-height:1.5"><p style="margin:0 0 8px">To show Street View here with the scan's points in it, paste your Google Maps JavaScript key once. It stays in this browser only, and is not saved in work files or exports.</p><input id="gsvK" type="password" autocomplete="off" spellcheck="false" placeholder="Google Maps key" style="width:100%;min-height:40px"><div style="display:flex;gap:8px;margin-top:8px"><button id="gsvS" class="main" style="flex:1;justify-content:center">Save and show</button><button id="gsvN" style="flex:1;justify-content:center">Open in Google Maps ↗</button></div></div>`;
  $('gsvS').onclick=()=>{const v=$('gsvK').value.trim();if(!v)return;try{localStorage.setItem('cstp-gkey',v);}catch(_){}$('gkey').value=v;streetView(gAt&&gAt.f);};$('gsvN').onclick=()=>{if(gAt)window.open(gAt.url,'_blank','noopener');};}
function streetView(f){f=f||get()||sel;if(!f)return;const p=f.kind==='line'?(f===get()?spot(f):f.v[f.v.length>>1]):f,E=p.x+org.ox,N=p.y+org.oy;
  if(!onEarth(E,N)){note('Street View needs to know where the scan is. Set its position first.',true);return;}
  const back=+$('rvSD').value||25,lx=Math.sin(R.az),ly=Math.cos(R.az),[la,lo]=LL.surveyToLL(E,N),[sla,slo]=LL.surveyToLL(E-lx*back,N-ly*back),h=((R.az*180/Math.PI)%360+360)%360,url=gsvURL(sla,slo,h);gAt={la,lo,url,code:f.code,f};
  $('gsv').hidden=false;$('gsvT').textContent=f.code+' · '+((STD.codes[f.code]||{}).n||'');const k=gkey();if(!k){keyForm();return;}
  const go=()=>{if(!gPano||!$('gsvP').contains(gPano.getDiv&&gPano.getDiv())){$('gsvP').textContent='';const m=new google.maps.Map($('gsvP'),{center:new google.maps.LatLng(la,lo),zoom:19,streetViewControl:false});gPano=m.getStreetView();gPano.setOptions({addressControl:false,showRoadLabels:false,linksControl:true,panControl:true,zoomControl:true,fullscreenControl:true});
      // face the item from wherever the panorama lands
      gPano.addListener('position_changed',()=>{const q=gPano.getPosition();if(q&&gAt)gPano.setPov({heading:bear(q.lat(),q.lng(),gAt.la,gAt.lo),pitch:5});});}
    gPano.setPosition(new google.maps.LatLng(sla,slo));gPano.setVisible(true);gMarkers(f,E,N);$('gsvW').classList.add('pano');invSync();};
  if(window.google&&google.maps&&google.maps.StreetViewPanorama){go();return;}
  $('gsvP').textContent='Loading Street View';if(!$('gsvJS')){const sc=document.createElement('script');sc.id='gsvJS';sc.async=true;sc.src='https://maps.googleapis.com/maps/api/js?key='+encodeURIComponent(k)+'&v=weekly&loading=async';document.head.appendChild(sc);}
  let n=0;const wait=()=>{if(window.google&&google.maps&&google.maps.StreetViewPanorama){go();return;}if(++n>120){$('gsvW').classList.remove('pano');$('gsvP').innerHTML=`Street View did not load in the app. Check that the key is right and allowed on this page's web address, and the network. <a href="${url}" target="_blank" rel="noopener" style="color:#f2b632">Open it in Google Maps ↗</a> <button id="gsvC">Change the key</button>`;$('gsvC').onclick=()=>{try{localStorage.removeItem('cstp-gkey');}catch(_){}$('gkey').value='';const o=$('gsvJS');if(o)o.remove();keyForm();};return;}setTimeout(wait,150);};wait();}
$('rvGV').onclick=()=>streetView();$('gsvX').onclick=()=>{$('gsv').hidden=true;};$('gsvO').onclick=()=>{if(gAt)window.open(gAt.url,'_blank','noopener');};
new ResizeObserver(()=>paintBoth()).observe($('rvA'));new ResizeObserver(()=>paintBoth()).observe($('rvS'));
// which views show, how far back the street view stands, and a bigger window
R.vS=true;const vw=(id,cvId)=>{$(id).onclick=()=>{const on=$(id).getAttribute('aria-pressed')!=='true';if(!on&&[...document.querySelectorAll('#rvV button[id^=rvV][aria-pressed=true]')].length<2)return;$(id).setAttribute('aria-pressed',on);$(cvId).hidden=!on;if(cvId==='rvS'){R.vS=on;ask();}else paintBoth();};};vw('rvVS','rvS');vw('rvVA','rvA');vw('rvVB','rvB');
$('rvSD').onchange=ask;$('rvE').onclick=()=>{const on=!$('rev').classList.contains('big');$('rev').classList.toggle('big',on);$('rvE').setAttribute('aria-pressed',on);$('rvE').textContent=on?'Smaller window':'Bigger window';setTimeout(paintBoth,30);};
for(const c of[$('rvS')]){let x=null;c.onpointerdown=e=>{x=e.clientX;c.setPointerCapture(e.pointerId);};c.onpointermove=e=>{if(x!=null){turn((e.clientX-x)*.006);x=e.clientX;}};c.onpointerup=c.onpointercancel=()=>{x=null;};}
$('rvj').onkeydown=e=>{if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();e.stopPropagation();$('rev').focus({preventScroll:true});if(e.key==='Enter')right();}};
return{open,close,got,key,state:R,get,spot,size,streetView,
  // after undo the same items are looked up again; after a new cloud there is nothing to review
  refresh(){$('review').disabled=!F.length;if(!R.on)return;if(!F.length)close();else if(!get()&&R.i<R.q.length)queue();else text();},
  // undo goes back to the item it undid, redo goes on past the one it did again
  undone(){if(!R.on)return;const now=okd(),i=R.q.findIndex(id=>R.okd.has(id)&&!now.has(id)),j=R.q.findIndex(id=>!R.okd.has(id)&&now.has(id));if(i>=0){R.i=i;R.done=Math.max(0,R.done-1);$('rvt').textContent='Undone.';}else if(j>=0){R.i=j+1;R.done++;}R.pick=0;show();}};
}
