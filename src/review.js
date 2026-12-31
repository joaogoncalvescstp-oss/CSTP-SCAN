/* Review: one item at a time, with a small piece of the scan round it drawn in elevation, and the codes it could be. */
function reviewTool(){
const COMPASS=['north','northeast','east','southeast','south','southwest','west','northwest'];
const PICK={casting:'UMH STMH SNMH STCB SGRT SCBMH UTMH UEMH WGV CHK',tree:'TDTR TCTR TSHRB TSTP UPP ULP TSGN TPST UTSL',pole:'UPP ULP UTPP UTSL UTS TSGN TFLG TPST UGP TDTR',ground:'TGS CHK STCB STMH SNMH WHYD WTNH WGV TSGN'};
const LINE=[['curbs','RCFL RBCB RTOC TTW TBW'],['surface','RBIT RCED RWLK RDRC RDRA RMONO TGDN RBCL RWCL'],['buildings','BLD BGCR BDEC BCAN RSTP TPLTR'],['trees','UOHE UOHT'],['fences','TFNC RGR BHR THDG TBSH TRL'],['slopes','TOP TOE TMS TGB']];
const R={on:false,q:[],i:0,az:0,snip:null,id:0,done:0,at:0};
const get=()=>F.find(f=>f.id===R.q[R.i]);
const spot=f=>f.kind==='line'?f.v[Math.min(f.v.length-1,R.at)]:f;
const sort={pts:f=>f.kind==='point'&&f.code!=='TGS',lines:f=>f.kind==='line'&&f.grp!=='wire',tgs:f=>f.code==='TGS',all:f=>f.grp!=='wire'};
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
  $('rvk').innerHTML=choices(f).map((k,i)=>`<button data-c="${k}" aria-pressed="${k===f.code}" title="${esc(STD.codes[k].n)} (${i+1})"><b>${i+1} ${k}</b><span>${esc(STD.codes[k].n)}</span></button>`).join('');$('rvk').querySelectorAll('button').forEach(b=>b.onclick=()=>code(b.dataset.c));
  $('rvi').value='';$('rvi').setAttribute('list',f.kind==='line'?'dlL':'dlP');$('rvs').hidden=f.kind!=='line';}
const size=()=>+$('rvz').value;
function ask(){const f=get();if(!f)return;const p=spot(f);R.wait=true;paintBoth();if(D)send({m:'snip',id:++R.id,x:p.x,y:p.y,near:size()*.75,far:Math.max(size()*.75,20)});}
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
function paintBoth(){const f=get(),a=$('rvA'),b=$('rvB');if(!R.on)return;const look='looking '+COMPASS[((Math.round(R.az/(Math.PI/4))%8)+8)%8];$('rvl').textContent=look;const z=f?spot(f).z:0,w=size();elevation(a,w,w/2,z-w*.14,w+' ft');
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
new ResizeObserver(()=>paintBoth()).observe($('rvA'));
$('rvj').onkeydown=e=>{if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();e.stopPropagation();$('rev').focus({preventScroll:true});if(e.key==='Enter')right();}};
return{open,close,got,key,state:R,get,spot,size,
  // after undo the same items are looked up again; after a new cloud there is nothing to review
  refresh(){$('review').disabled=!F.length;if(!R.on)return;if(!F.length)close();else if(!get()&&R.i<R.q.length)queue();else text();},
  // undo goes back to the item it undid, redo goes on past the one it did again
  undone(){if(!R.on)return;const now=okd(),i=R.q.findIndex(id=>R.okd.has(id)&&!now.has(id)),j=R.q.findIndex(id=>!R.okd.has(id)&&now.has(id));if(i>=0){R.i=i;R.done=Math.max(0,R.done-1);$('rvt').textContent='Undone.';}else if(j>=0){R.i=j+1;R.done++;}R.pick=0;show();}};
}
