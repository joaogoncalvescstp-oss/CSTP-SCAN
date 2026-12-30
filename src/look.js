/* A piece of the scanner's photo round one item, for a quick look while reviewing. It also reads what kind of sign a photo shows,
   and measures tree trunks again when a code becomes a tree. */
function lookTool(){
const SG=CSTPSigns(),wait=new Map(),pics=new Map(),box=$('rvP');let n=0;
const L_={f:null,turn:0,who:[],at:0,zoom:1,msg:'',panel:null,pic:null,sign:null,busy:false},TREE=/^(TDTR|TCTR)$/;
/* one question to the background thread, answered as a promise */
const ask=d=>new Promise(ok=>{const id='k'+(++n);wait.set(id,ok);send({...d,id,key:id});});
function got(m){const k=m.key||m.id,f=wait.get(k);if(!f)return false;wait.delete(k);f(m);return true;}
/* ---------- photos ---------- */
const spots=()=>pho.state.S.filter(s=>s.imgs.length),ready=s=>!s.imgs[0].file||s.set,eye=s=>s.imgs[0].file?s:s.imgs[0];
/* one photo, opened. Only the last few are held, they are large */
function open(s,k){const q=s.imgs[k],old=pics.get(q);if(old){pics.delete(q);pics.set(q,old);return old;}
  const p=(async()=>{let b,type;if(q.file){b=new Uint8Array(await q.file.arrayBuffer());type=q.type;}else{const m=await ask({m:'photo',s:s.src,i:k});if(m.bad)throw 0;b=m.b;type=m.type;}const wh=pho.dims(b);if(!wh)throw 0;const z=Math.min(1,8192/Math.max(...wh)),bm=await createImageBitmap(new Blob([b],{type}),z<1?{resizeWidth:Math.round(wh[0]*z),resizeHeight:Math.round(wh[1]*z),resizeQuality:'high'}:{});pho.fit(q,wh);return bm;})();
  pics.set(q,p);p.catch(()=>pics.delete(q));while(pics.size>3){const[k0,v]=pics.entries().next().value;pics.delete(k0);v.then(b=>setTimeout(()=>b.close(),3000),()=>{});}return p;}
/* where a direction falls in a photo, 0 to 1 across and down */
function into(q,s){const{M,tip}=pho.turned(q,s);return d=>{const a=M[0]*d[0]+M[3]*d[1]+M[6]*d[2],b=M[1]*d[0]+M[4]*d[1]+M[7]*d[2],c=M[2]*d[0]+M[5]*d[1]+M[8]*d[2];
  if(q.kind==='pin')return c>-1e-4?null:[(q.cx+q.fl/q.pw*a/-c)/q.w,(q.cy-q.fl/q.ph*b/-c)/q.h];const l=Math.hypot(a,b,c)||1;return[.5-Math.atan2(b,a)/(q.w*q.pw),((q.top??q.h*q.ph/2)+tip-Math.asin(Math.max(-1,Math.min(1,c/l))))/(q.h*q.ph)];};}
/* the photo at this spot that has a direction nearest its middle */
function which(s,d){let best=-1,e=.5;s.imgs.forEach((q,k)=>{if(q.kind!=='pin'){if(best<0)best=k;return;}const u=into(q,s)(d);if(!u)return;const v=Math.max(Math.abs(u[0]-.5),Math.abs(u[1]-.5));if(v<e){e=v;best=k;}});return best;}
/* a picture W by H px whose spot i,j is seen in the direction dir(i,j) */
function cut(bm,q,s,W,H,dir){const at=into(q,s),full=q.kind!=='pin'&&q.w*q.pw>6.2,c=at(dir(W/2,H/2));if(!c)return null;const rel=d=>{const u=at(d);if(!u)return null;let x=u[0]-c[0];if(full)x-=Math.round(x);return[c[0]+x,u[1]];};
  let a=1e9,b=1e9,e=-1e9,f=-1e9;for(let j=0;j<=12;j++)for(let i=0;i<=12;i++){const u=rel(dir(i*W/12,j*H/12));if(u){a=Math.min(a,u[0]);e=Math.max(e,u[0]);b=Math.min(b,u[1]);f=Math.max(f,u[1]);}}
  if(!full){a=Math.max(0,a);e=Math.min(1,e);}b=Math.max(0,b);f=Math.min(1,f);if(!(e>a&&f>b))return null;const X0=a*bm.width-2,Y0=b*bm.height-2,w=(e-a)*bm.width+4,h=(f-b)*bm.height+4,k=Math.min(1,Math.max(2*W/w,2*H/h),1800/Math.max(w,h)),cw=Math.max(2,Math.ceil(w*k)),ch=Math.max(2,Math.ceil(h*k)),o=new OffscreenCanvas(cw,ch),g=o.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';
  for(const t of full?[-1,0,1]:[0]){const x=(t*bm.width-X0)*k;if(x<cw&&x+bm.width*k>0)g.drawImage(bm,x,-Y0*k,bm.width*k,bm.height*k);}
  const S=g.getImageData(0,0,cw,ch).data,out=new ImageData(W,H),D=out.data;for(let j=0;j<H;j++)for(let i=0;i<W;i++){const u=rel(dir(i+.5,j+.5));if(!u||u[1]<0||u[1]>1||!full&&(u[0]<0||u[0]>1))continue;const x=Math.max(0,Math.min(cw-1.001,(u[0]*bm.width-X0)*k-.5)),y=Math.max(0,Math.min(ch-1.001,(u[1]*bm.height-Y0)*k-.5)),I=x|0,J=y|0,p=x-I,r=y-J,z=(J*cw+I)*4,t=(j*W+i)*4;for(let v=0;v<3;v++)D[t+v]=(S[z+v]*(1-p)+S[z+4+v]*p)*(1-r)+(S[z+cw*4+v]*(1-p)+S[z+cw*4+4+v]*p)*r;D[t+3]=255;}
  return out;}
/* ---------- the scanner spots that see an item, best first ---------- */
async function seen(f){const p=f.kind==='line'?rev.spot(f):f,h=f.kind==='point'&&f.info&&f.info.h||0,all=spots().filter(ready).map(s=>({s,d:hyp(eye(s).x-p.x,eye(s).y-p.y)})).filter(q=>q.d<250&&q.d>1).sort((a,b)=>a.d-b.d).slice(0,8);if(!all.length)return{who:[],panel:null};
  const m=await ask({m:'sight',x:p.x,y:p.y,z:p.z,h,sign:f.code==='TSGN',eyes:all.map(q=>[eye(q.s).x,eye(q.s).y,eye(q.s).z]),zs:h>3?[p.z+h*.25,p.z+h*.5,p.z+h*.75]:[p.z+Math.max(.6,h*.6)]});all.forEach((q,i)=>q.see=m.see?m.see[i]:1);return{who:all.filter(q=>q.see>.5).concat(all.filter(q=>q.see<=.5)),panel:m.panel};}
/* the sign panel seen square on: a name for it, or null */
async function read(who,p){if(!p)return null;let best=null;for(const{s}of who.filter(q=>q.see>.5&&q.d<130).slice(0,4)){const E=eye(s),v=[p.p[0]-E.x,p.p[1]-E.y,p.p[2]-E.z],d=Math.hypot(...v),r=v[0]*p.u[1]-v[1]*p.u[0]>0?-1:1,u=[p.u[0]*r,p.u[1]*r],face=Math.abs(v[0]*p.u[1]-v[1]*p.u[0])/d;if(face<.35)continue;const k=which(s,v);if(k<0)continue;
    try{const bm=await open(s,k),q=s.imgs[k],px=Math.min(p.w*face,p.h)/d/(q.kind==='pin'?q.pw/q.fl:q.pw)*(bm.width/q.w);if(px<12)continue;const M=1.12,W=Math.max(24,Math.min(160,Math.round(110*Math.sqrt(p.w/p.h)))),H=Math.max(24,Math.min(160,Math.round(110*Math.sqrt(p.h/p.w)))),im=cut(bm,q,s,W,H,(i,j)=>{const a=(i/W-.5)*p.w*M,z=(.5-j/H)*p.h*M;return[v[0]+u[0]*a,v[1]+u[1]*a,v[2]+z];});if(!im)continue;const c=SG.classify(im,p.w,p.h);if(c){c.rank=c.q*Math.min(1,px/40)*(.5+.5*face);c.from=s.name;if(!best||c.rank>best.rank)best=c;}}catch(_){}}
  return best;}
/* ---------- the clip in the review panel ---------- */
const has=()=>spots().length>0;
function clear(){L_.turn++;L_.f=null;L_.who=[];L_.pic=null;L_.sign=null;L_.msg='';signRow();}
async function show(f){const t=++L_.turn,on=has();$('rvb').classList.toggle('pic',on);$('rvW').hidden=!on;Object.assign(L_,{f,who:[],at:0,zoom:1,panel:null,pic:null,sign:null,msg:''});signRow();if(!on||!f)return;if(!D){L_.msg='Open the scan to see its photos here.';paint_();return;}if(!spots().some(ready)){L_.msg='Open this photo once with PHOTO, so it is lined up with the scan.';paint_();return;}L_.msg='Opening the photo';paint_();
  const r=await seen(f);if(t!==L_.turn)return;L_.who=r.who;L_.panel=r.panel;if(!r.who.length){L_.msg='No scanner photo was taken near here.';paint_();return;}
  // a sign shows best from the side its face is on, so it is read before it is shown
  if(f.code==='TSGN'){const c=await read(r.who,r.panel);if(t!==L_.turn)return;L_.sign=c;if(c){const i=r.who.findIndex(q=>q.s.name===c.from);if(i>0)L_.at=i;}signRow();}
  load();}
async function load(){const t=L_.turn,w=L_.who[L_.at];if(!w)return;const at=L_.at,c=aim(w);L_.pic=null;const k=which(w.s,c.v);if(k<0){L_.msg='This photo does not show it.';paint_();return;}try{const bm=await open(w.s,k);if(t!==L_.turn||at!==L_.at)return;L_.pic={bm,q:w.s.imgs[k],s:w.s};L_.msg='';}catch(_){if(t!==L_.turn)return;L_.msg='That photo could not be opened.';}paint_();}
/* what to frame: the sign itself, a pole or tree over its height, or a few feet round a spot on a line */
function aim(w){const f=L_.f,p=f.kind==='line'?rev.spot(f):f,E=eye(w.s),h=f.kind==='point'&&f.info&&f.info.h||0,P=L_.panel;let c,span;if(P){c=P.p;span=Math.max(P.h,P.w)*2.4;}else if(h>1.5){c=[p.x,p.y,p.z+h/2];span=h*1.25;}else{c=[p.x,p.y,p.z+(f.kind==='line'?.3:h/2)];span=Math.max(5,rev.size()*1.3);}const v=[c[0]-E.x,c[1]-E.y,c[2]-E.z];return{v,d:Math.hypot(...v),span,E,p,h};}
function paint_(){const W=box.clientWidth,H=box.clientHeight,r=Math.min(2,devicePixelRatio||1);$('rvO').disabled=L_.who.length<2;$('rvO').textContent=L_.who.length>1?`Other photo (${L_.at+1} of ${L_.who.length})`:'Other photo';if(!W)return;box.width=W*r;box.height=H*r;const g=box.getContext('2d'),tag=(t,x,y)=>{g.font='11px sans-serif';const q=g.measureText(t).width;g.fillStyle='#05090fcc';g.fillRect(x-3,y-11,q+6,15);g.fillStyle='#e9eef5';g.fillText(t,x,y);};g.scale(r,r);
  if(!L_.pic||!L_.f){let y=20;g.font='11px sans-serif';g.fillStyle='#9fb0c4';let l='';for(const w of L_.msg.split(' ')){if(g.measureText(l+w).width>W-20){g.fillText(l,10,y);y+=15;l='';}l+=w+' ';}g.fillText(l,10,y);return;}
  const w=L_.who[L_.at],{v,d,span,E,p,h}=aim(w),l=Math.hypot(v[0],v[1])||1e-6,F_=v.map(e=>e/d),R=[v[1]/l,-v[0]/l,0],U=[R[1]*F_[2],-R[0]*F_[2],R[0]*F_[1]-R[1]*F_[0]],ty=Math.min(1.3,span/2/d)/L_.zoom,tx=ty*W/H,im=cut(L_.pic.bm,L_.pic.q,L_.pic.s,box.width,box.height,(i,j)=>{const a=(2*i/box.width-1)*tx,b=(1-2*j/box.height)*ty;return[0,1,2].map(k=>F_[k]+a*R[k]+b*U[k]);});
  if(im)g.putImageData(im,0,0);else tag('This photo does not show it',10,30);
  const to=(x,y,z)=>{const a=[x-E.x,y-E.y,z-E.z],f=a[0]*F_[0]+a[1]*F_[1]+a[2]*F_[2];return f<.1?null:[W/2*(1+(a[0]*R[0]+a[1]*R[1])/f/tx),H/2*(1-(a[0]*U[0]+a[1]*U[1]+a[2]*U[2])/f/ty)];},a=to(p.x,p.y,p.z),b=to(p.x,p.y,p.z+Math.max(h,.01));
  // the item's own mark stays beside it, so it does not cover what there is to see
  if(a){for(const[c,z]of[['#000a',4],['#f2b632',1.8]]){g.strokeStyle=c;g.lineWidth=z;g.beginPath();g.arc(a[0],a[1],5,0,7);g.stroke();if(b&&h>1.5){g.beginPath();g.moveTo(b[0]-7,b[1]);g.lineTo(b[0]+7,b[1]);g.stroke();}}}
  if(L_.f.kind==='line'){const Q=X.path(L_.f).map(q=>to(...q));g.setLineDash([5,4]);for(const[c,z]of[['#000a',4],['#f2b632',1.6]]){g.strokeStyle=c;g.lineWidth=z;g.beginPath();let up=false;for(const q of Q){if(!q){up=false;continue;}up?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]);up=true;}g.stroke();}g.setLineDash([]);}
  tag(`Photo, ${w.d.toFixed(0)} ft away${w.see>.5?'':', something may be in the way'}`,6,14);}
const zoom=k=>{L_.zoom=Math.max(.3,Math.min(12,L_.zoom*k));paint_();},other=()=>{if(L_.who.length<2)return;L_.at=(L_.at+1)%L_.who.length;load();};
$('rvO').onclick=other;$('rvZ').onclick=()=>zoom(1.4);$('rvY').onclick=()=>zoom(1/1.4);box.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0015));},{passive:false});new ResizeObserver(()=>{if(rev.state.on)paint_();}).observe(box);
/* ---------- sign types ---------- */
$('dlG').innerHTML=SG.TYPES.map(t=>`<option>${t}</option>`).join('');const pct=c=>Math.round(c.q*100)+'% sure';
function signRow(){const f=L_.f,on=!!f&&f.code==='TSGN',c=L_.sign;$('rvq').hidden=!on;if(!on)return;const own=f.note||'',use=!own&&c&&c.q>=.5;if($('rvj')!==document.activeElement)$('rvj').value=own||(use?c.type:'');$('rvqT').textContent=c?`The photo looks like ${c.type}, ${pct(c)}: ${c.why}.${use?' Keeping the code keeps this too.':''}`:has()&&L_.who.length?'The photos do not settle the type. Type it in if you can read it.':'';}
/* what stands in the type box goes on the sign when its code is kept */
function keepSign(f){if(f.code!=='TSGN'||f!==L_.f||$('rvq').hidden)return;const v=$('rvj').value.trim().toUpperCase().replace(/[\r\n]/g,' ');if(v!==(f.note||'')){f.note=v;f.edited=true;}}
/* every sign without a type, read in one go */
const bare=()=>F.filter(f=>f.code==='TSGN'&&!f.note&&f.on);
async function readAll(L){if(L_.busy||!D||!has())return;const one=!!L;L=L||bare();if(!L.length)return;L_.busy=true;const cur0=D,near=f=>{let b=0,d=1e9;spots().forEach((s,i)=>{const e=hyp(eye(s).x-f.x,eye(s).y-f.y);if(e<d){d=e;b=i;}});return b;},found=[];L=L.slice().sort((a,b)=>near(a)-near(b));
  try{for(let i=0;i<L.length;i++){if(D!==cur0)return;if(!one)$('rvGT').textContent=`Reading sign ${i+1} of ${L.length}`;const r=await seen(L[i]),c=await read(r.who,r.panel);if(c&&c.q>=.5)found.push([L[i].id,c]);}
    if(D!==cur0)return;const hit=found.map(([id,c])=>[F.find(f=>f.id===id&&f.code==='TSGN'&&!f.note),c]).filter(q=>q[0]);if(hit.length){if(!one)snap(`Sign types from the photos, ${hit.length}`);for(const[f,c]of hit){f.note=c.type;f.edited=true;f.from_=c.from;}changed();if(sel&&hit.some(q=>q[0]===sel))inspect();}if(!one)$('rvGT').textContent=`${hit.length} of ${L.length} signs got a type. Check them as you review.`;}
  finally{L_.busy=false;button();if(rev.state.on)signRow();}}
function button(){const n=bare().length;$('rvG').hidden=!has()||!n;$('rvG').disabled=L_.busy;$('rvG').textContent=`Read ${n} sign type${n===1?'':'s'} from photos`;}
$('rvG').onclick=()=>readAll();
/* ---------- a changed code ---------- */
const trunks=i=>i.trunks&&i.trunks.length>1?`${i.trunks.length} trunks, ${i.trunks.map(v=>v.toFixed(1)).join(' + ')} in`:'one trunk';
/* the trunk or trunks at breast height, 4.5 ft up, added together. Say tells how it went */
async function trunk(f,say=t=>note(t)){const id=f.id;if(!D){say('Open the scan to measure the trunk.',true);return;}const m=await ask({m:'trunk',x:f.x,y:f.y,z:f.z}),g=F.find(q=>q.id===id);if(!g||!TREE.test(g.code))return;const r=m.r;if(!r){say(`${g.code}: no clear trunk in the scan 4.5 ft above ground${g.info&&g.info.dbh?`, so the size stays ${g.info.dbh.toFixed(1)} in`:''}.`,true);return;}
  g.info={...g.info,dbh:r.d,trunks:r.trunks.length>1?r.trunks.map(t=>t.d):undefined};changed();if(g===sel)inspect();say(`${g.code} ${Math.max(1,Math.round(r.d))}: ${trunks(g.info)}, ${r.d.toFixed(1)} in at 4.5 ft above ground.`);}
/* after a code was changed, by review or by typing it: sizes and types that belong to the new code */
function recoded(f,say){if(f.kind!=='point')return;if(TREE.test(f.code))return trunk(f,say);if(f.info&&f.info.dbh&&f.code!=='TSTP'){f.info={...f.info};delete f.info.dbh;delete f.info.trunks;}if(f.code==='TSGN'&&!f.note)return readAll([f]);}
return{state:L_,ask,open,which,cut,got,show,clear,paint:paint_,keepSign,button,readAll,recoded,trunk,trunks,TREE,reset(){L_.turn++;wait.clear();pics.clear();L_.busy=false;}};
}
