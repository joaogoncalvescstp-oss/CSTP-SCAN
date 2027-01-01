/* The code wheel: press and hold on a point (or on empty ground to add one) and a ring of codes opens round the finger,
   the code it is now, or the best guess for a new point, in the middle and the other likely ones round it. Slide towards a
   code: its wedge grows and gets a thick outline and a tick, so the pick does not rest on colour. Let go on it and a small
   card asks to save the change; let go in the middle to keep the code (a reviewed item), or outside the ring to cancel. */
function wheelTool(){
const GROUP={pole:'UPP ULP ULS UTS UTSL UGP UTPP TSGN TPST UPED TFLG',tree:'TDTR TCTR TSHRB TSTP UPP ULS TPST',casting:'UMH STMH SNMH STCB SGRT SCBMH WGV CHK',ground:'TGS CHK STCB STMH SNMH WHYD WGV TSGN',manual:'TGS TPST TSGN UPED ULS UPP UMH WHYD'};
const NEW='TGS TPST TSGN UPED ULS UPP UMH WHYD STCB'.split(' '),R0=34,R1=104,N=8,HOLD=450;
const W={on:false,el:null,card:null,f:null,at:null,w:null,list:[],i:-1,t:0};
const ok=c=>{const n=STD.codes[c];return n&&!n.l;},uniq=a=>[...new Set(a)].filter(ok);
// codes for an item: its own, what the finder said it could also be, then the usual ones for its kind
function forItem(f){const g=GROUP[f.grp]||GROUP.manual;return uniq([f.code].concat(f.alt||[],g.split(' ')));}
// codes for a new point: what was found near, what was added last, then the usual ones
function forSpot(w){const near=F.filter(f=>f.kind==='point'&&Math.hypot(f.x-w[0],f.y-w[1])<30).sort((a,b)=>Math.hypot(a.x-w[0],a.y-w[1])-Math.hypot(b.x-w[0],b.y-w[1])).map(f=>f.code);return uniq([lastCode.P].concat(near,NEW));}
function css(){if($('whcss'))return;const s=document.createElement('style');s.id='whcss';s.textContent=`#wheel{position:absolute;width:${2*R1+24}px;height:${2*R1+24}px;margin:-${R1+12}px 0 0 -${R1+12}px;z-index:5;pointer-events:none;touch-action:none;animation:whIn .14s ease-out}@keyframes whIn{from{transform:scale(.55);opacity:0}to{transform:none;opacity:1}}
#wheel svg{width:100%;height:100%;overflow:visible}#wheel .wg path{fill:#17243aee;stroke:#05090f;stroke-width:2;transition:transform .12s ease-out;transform-origin:${R1+12}px ${R1+12}px}#wheel .wg:nth-child(even) path{fill:#22334fee}
#wheel .wg text{fill:#e9eef5;font:600 14px system-ui,sans-serif;text-anchor:middle;dominant-baseline:middle;pointer-events:none}#wheel .wg .nm{font:11px system-ui,sans-serif;fill:#9fb0c4}
#wheel .wg.hi path{fill:#f2b632;stroke:#fff;stroke-width:4;transform:scale(1.1)}#wheel .wg.hi text{fill:#111;font-size:17px}#wheel .wg.hi .nm{fill:#111}
#wheel .mid circle{fill:#0b1422f4;stroke:#7cc0f5;stroke-width:2;transition:stroke-width .12s}#wheel .mid.hi circle{stroke:#f2b632;stroke-width:5}#wheel .mid text{fill:#e9eef5;font:700 15px system-ui,sans-serif;text-anchor:middle;dominant-baseline:middle}#wheel .mid .nm{font:11px system-ui,sans-serif;fill:#9fb0c4}
#whcard{position:absolute;z-index:6;background:#0f1a2cf8;border:2px solid #f2b632;border-radius:10px;padding:10px 12px;max-width:min(86vw,320px);box-shadow:0 6px 24px #000a}#whcard p{margin:0 0 8px;font-size:15px}#whcard .mut{font-size:12.5px}#whcard div{display:flex;gap:8px}#whcard button{flex:1;min-height:44px;font-size:15px;justify-content:center}#whcard button.go{background:#f2b632;color:#111;font-weight:700;border-color:#f2b632}`;document.head.appendChild(s);}
const nm=c=>{const n=(STD.codes[c]||{}).n||'';return n.length>16?n.slice(0,15)+'…':n;},esc_=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
// open the wheel at screen point p: on the item f, or on map spot w for a new point
function open(p,f,w){close();css();W.on=true;W.f=f;W.w=w;W.at=p;W.i=-1;const all=f?forItem(f):forSpot(w);W.mid=all[0];W.list=f?all.slice(1,N).concat(['DEL']):all.slice(1,1+N);
  const n=W.list.length||1,c=R1+12,wedge=(k)=>{const a0=-Math.PI/2+(k-.5)*2*Math.PI/n+.02,a1=-Math.PI/2+(k+.5)*2*Math.PI/n-.02,pt=(r,a)=>[c+r*Math.cos(a),c+r*Math.sin(a)],[x0,y0]=pt(R0+4,a0),[x1,y1]=pt(R1,a0),[x2,y2]=pt(R1,a1),[x3,y3]=pt(R0+4,a1),big=a1-a0>Math.PI?1:0;
    return`M${x0} ${y0}L${x1} ${y1}A${R1} ${R1} 0 ${big} 1 ${x2} ${y2}L${x3} ${y3}A${R0+4} ${R0+4} 0 ${big} 0 ${x0} ${y0}Z`;};
  const g=W.list.map((code,k)=>{const a=-Math.PI/2+k*2*Math.PI/n,r=(R0+R1)/2+4;return`<g class="wg" data-k="${k}"><path d="${wedge(k)}"/><text x="${c+r*Math.cos(a)}" y="${c+r*Math.sin(a)-6}">${code==='DEL'?'Delete':esc_(code)}</text><text class="nm" x="${c+r*Math.cos(a)}" y="${c+r*Math.sin(a)+9}">${code==='DEL'?'Undo brings it back':esc_(nm(code))}</text></g>`;}).join('');
  const e=document.createElement('div');e.id='wheel';e.setAttribute('role','menu');e.setAttribute('aria-label','Pick a code');e.innerHTML=`<svg viewBox="0 0 ${2*c} ${2*c}">${g}<g class="mid"><circle cx="${c}" cy="${c}" r="${R0}"/><text x="${c}" y="${c-6}">${esc_(W.mid||'')}</text><text class="nm" x="${c}" y="${c+10}">${f?'keep':'add'}</text></g></svg>`;
  const m=cv.getBoundingClientRect();e.style.position='fixed';e.style.zIndex='60';e.style.left=(m.left+Math.max(R1+12,Math.min(m.width-R1-12,p[0])))+'px';e.style.top=(m.top+Math.max(R1+12,Math.min(m.height-R1-12,p[1])))+'px';W.cx=Math.max(R1+12,Math.min(m.width-R1-12,p[0]));W.cy=Math.max(R1+12,Math.min(m.height-R1-12,p[1]));
  document.body.appendChild(e);W.el=e;if(navigator.vibrate)try{navigator.vibrate(12);}catch(_){}hi(-1);}
// which wedge is under the finger: -1 the middle, -2 outside the ring
function under(p){const dx=p[0]-W.cx,dy=p[1]-W.cy,r=Math.hypot(dx,dy);if(r<R0)return -1;if(r>R1+40||!W.list.length)return -2;const n=W.list.length;let a=Math.atan2(dy,dx)+Math.PI/2;a=((a%(2*Math.PI))+2*Math.PI)%(2*Math.PI);return Math.round(a/(2*Math.PI/n))%n;}
function hi(k){W.i=k;if(!W.el)return;for(const g of W.el.querySelectorAll('.wg'))g.classList.toggle('hi',+g.dataset.k===k);W.el.querySelector('.mid').classList.toggle('hi',k===-1);}
function move(p){if(!W.on)return;const k=under(p);if(k!==W.i){hi(k);if(k>=0&&navigator.vibrate)try{navigator.vibrate(6);}catch(_){}}}

// one tap on a point opens the wheel and leaves it open: the wheel takes the next touch itself, slide or tap onto a code and let
// go, and the card asks to save it. A tap on the map outside the wheel closes it.
function openTap(p,f){open(p,f,null);const e=W.el;if(!e)return;e.style.pointerEvents='auto';W.tap=true;let down=false;
  const at=ev=>{const r=e.getBoundingClientRect();return[W.cx+ev.clientX-(r.left+r.width/2),W.cy+ev.clientY-(r.top+r.height/2)];};
  e.addEventListener('pointerdown',ev=>{ev.stopPropagation();ev.preventDefault();down=true;try{e.setPointerCapture(ev.pointerId);}catch(_){}move(at(ev));});
  e.addEventListener('pointermove',ev=>{ev.stopPropagation();move(at(ev));});
  e.addEventListener('pointerup',ev=>{ev.stopPropagation();if(!down)return;down=false;const q=at(ev);if(under(q)===-2){close();return;}up(q);});
  e.addEventListener('pointercancel',()=>{down=false;});}
function close(){W.tap=false;W.on=false;if(W.el){W.el.remove();W.el=null;}}
function cardClose(){if(W.card){W.card.remove();W.card=null;}}
// let go: ask before anything changes
function up(p){if(!W.on)return false;const k=under(p),f=W.f,w=W.w,code=k>=0?W.list[k]:k===-1?W.mid:null;close();if(!code)return true;
  if(code==='DEL'&&f){cardClose();const c=document.createElement('div');c.id='whcard';c.setAttribute('role','dialog');c.innerHTML=`<p>Delete this <b>${esc_(f.code)}</b>?</p><p class="mut">Undo brings it back.</p><div><button class="go" id="whok">Delete it</button><button id="whno">Cancel</button></div>`;
    const m=cv.getBoundingClientRect();c.style.position='fixed';c.style.zIndex='60';c.style.left=Math.max(8,Math.min(innerWidth-320,m.left+W.cx-150))+'px';c.style.top=Math.max(8,Math.min(innerHeight-150,m.top+W.cy+(W.cy>m.height/2?-160:40)))+'px';document.body.appendChild(c);W.card=c;
    $('whno').onclick=cardClose;$('whok').onclick=()=>{cardClose();snap('Deleted '+f.code);kp.bury([f]);F=F.filter(q=>q!==f);if(sel===f)sel=null;multi.clear();changed();inspect();note(`Deleted ${f.code}. Undo brings it back.`);};return true;}
  const same=f&&code===f.code,txt=f?(same?`Keep <b>${esc_(f.code)}</b>? It counts as checked.`:`Change <b>${esc_(f.code)}</b> to <b>${esc_(code)}</b>?`):`Add a <b>${esc_(code)}</b> point here?`;
  cardClose();const c=document.createElement('div');c.id='whcard';c.setAttribute('role','dialog');c.innerHTML=`<p>${txt}</p><p class="mut">${esc_((STD.codes[code]||{}).n||'')}</p><div><button class="go" id="whok">${f?(same?'Keep it':'Change it'):'Add it'}</button><button id="whno">Cancel</button></div>`;
  const m=cv.getBoundingClientRect();c.style.position='fixed';c.style.zIndex='60';c.style.left=Math.max(8,Math.min(innerWidth-320,m.left+W.cx-150))+'px';c.style.top=Math.max(8,Math.min(innerHeight-150,m.top+W.cy+(W.cy>m.height/2?-160:40)))+'px';document.body.appendChild(c);W.card=c;
  $('whno').onclick=cardClose;$('whok').onclick=()=>{cardClose();save(f,w,code);};setTimeout(()=>$('whok')&&$('whok').focus(),0);return true;}
function save(f,w,code){if(f){if(code===f.code){snap('Checked '+f.code);delete f.check;f.was=f.was||f.code;f.ok=f.forced=f.on=true;}
    else{snap(`${f.code} changed to ${code}`);f.was=f.was||f.code;f.code=code;f.edited=f.forced=f.on=f.ok=true;lk.recoded(f);}sel=f;}
  else{const z=zAt(...w);snap('Added '+code);lastCode.P=code;F.push(sel={kind:'point',code,x:w[0],y:w[1],z:z==null?0:z,on:true,q:1,manual:true,id:nid++,info:{},grp:'manual'});}
  multi.clear();changed();inspect();}
return{open,openTap,move,up,close,cardClose,get on(){return W.on;},get tap(){return W.on&&W.tap;},HOLD};}
