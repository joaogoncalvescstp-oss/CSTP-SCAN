/* The round photo beside the pointer: the scanner's own picture of the spot under it, close up. Move into it to pick there instead.
   Where no photo shows the spot, a loaded aerial map takes its place. */
function loupeTool(){
const c=$('loupe'),U_={on:(()=>{try{return JSON.parse(localStorage.getItem('cstp-snap')).photo!==false;}catch(_){return true;}})(),turn:0,v:null,off:0,why:''},SIZE=()=>innerWidth<=700?150:190,hyp3=v=>Math.hypot(...v);let last=null,dg=null;
const photos=()=>pho.state.S.some(s=>s.imgs.length),aerial=()=>!!(air.state.px&&air.state.cv),any=()=>photos()||aerial(),active=()=>!!(D&&U_.on&&!pho.state.on&&sn.works()&&any());
function hide(){U_.turn++;U_.v=null;dg=null;if(!c.hidden)c.hidden=true;}
/* what the pointer rests on: q in feet, p on the screen, touch: under a finger, so it goes above */
async function show(q,p,touch){if(!active()||!q){hide();return;}const t=++U_.turn,v=await photo(q,t);if(t!==U_.turn||!active())return;const n=v||(aerial()?{kind:'map',q}:null);if(!n){hide();U_.why='No photo shows that spot.';return;}
  n.zoom=U_.v?U_.v.zoom:1;n.q=q;U_.v=n;U_.p=p;U_.why='';place_(p,touch);aim();paint();}
async function photo(q,t){const L=pho.state.S.filter(s=>s.imgs.length&&(!s.imgs[0].file||s.set)).map(s=>{const e=s.imgs[0].file?s:s.imgs[0];return{s,E:[e.x,e.y,e.z],d:hyp(e.x-q[0],e.y-q[1],e.z-q[2])};}).filter(w=>w.d<200&&w.d>1.5).sort((a,b)=>a.d-b.d).slice(0,6);if(!L.length)return null;
  const m=await lk.ask({m:'sight',x:q[0],y:q[1],z:q[2],eyes:L.map(w=>w.E),zs:[q[2]+.1]});if(t!==U_.turn)return null;for(const w of L.filter((_,i)=>!m.see||m.see[i]>.5)){const k=lk.which(w.s,q.map((v,i)=>v-w.E[i]));if(k<0)continue;try{const bm=await lk.open(w.s,k);return{kind:'photo',bm,s:w.s,k,q_:w.s.imgs[k],E:w.E,d:w.d};}catch(_){}}return null;}
function place_(p,touch){const R=SIZE()/2,W=cv.clientWidth,H=cv.clientHeight,g=touch?30:22,fit=(v,m)=>Math.max(R+6,Math.min(m-R-6,v)),far=(x,y)=>hyp(x-p[0],y-p[1])>=R+10;let x,y;
  for(const[a,b]of touch?[[0,-1],[.8,-.6],[-.8,-.6]]:[[.71,-.71],[-.71,-.71],[.71,.71],[-.71,.71]]){x=fit(p[0]+a*(R+g),W);y=fit(p[1]+b*(R+g),H);if(far(x,y))break;}U_.at=[x,y];c.hidden=false;Object.assign(c.style,{left:x-R+'px',top:y-R+'px',width:2*R+'px',height:2*R+'px'});}
/* the way the photo is looked at: the spot in the middle, about 5 ft across, never finer than the photo itself by much */
function aim(){const v=U_.v;if(v.kind==='map')return;const d=v.q.map((a,i)=>a-v.E[i]),l=hyp3(d);v.F=d.map(a=>a/l);v.d=l;v.t0=Math.min(.9,Math.max(2.5/l,.012));}
function axes(v){const F=v.F,l=Math.hypot(F[0],F[1])||1e-6,R=[F[1]/l,-F[0]/l,0];return{F,R,U:[R[1]*F[2],-R[0]*F[2],R[0]*F[1]-R[1]*F[0]],t:Math.min(1.2,v.t0/v.zoom)};}
const dir=(A,a,b)=>A.F.map((f,i)=>f+a*A.t*A.R[i]+b*A.t*A.U[i]);
const span=v=>12/v.zoom;       // feet from the middle of an aerial one to its rim
function paint(){const v=U_.v;if(!v||c.hidden)return;const S=SIZE(),r=Math.min(2,devicePixelRatio||1),W=Math.round(S*r),g=c.getContext('2d');if(c.width!==W)c.width=c.height=W;const key=[v.kind,W,v.zoom,...v.q,...(v.F||[])].join();
  if(v.key!==key){v.key=key;if(v.kind==='photo'){const A=axes(v);v.im=lk.cut(v.bm,v.q_,v.s,W,W,(i,j)=>dir(A,2*i/W-1,1-2*j/W));}}
  g.setTransform(1,0,0,1,0,0);g.fillStyle='#05090f';g.fillRect(0,0,W,W);let to;
  if(v.kind==='photo'){if(v.im)g.putImageData(v.im,0,0);const A=axes(v),E=v.E;to=(x,y,z)=>{const a=[x-E[0],y-E[1],z-E[2]],f=a[0]*A.F[0]+a[1]*A.F[1]+a[2]*A.F[2];return f<.1?null:[S/2*(1+(a[0]*A.R[0]+a[1]*A.R[1])/f/A.t),S/2*(1-(a[0]*A.U[0]+a[1]*A.U[1]+a[2]*A.U[2])/f/A.t)];};}
  else{const A=air.state,h=span(v),q=v.q;g.imageSmoothingEnabled=true;g.drawImage(A.cv,(q[0]-h-A.x0)/A.res,(A.y1-q[1]-h)/A.res,2*h/A.res,2*h/A.res,0,0,W,W);to=(x,y)=>[S/2+(x-q[0])/h*S/2,S/2-(y-q[1])/h*S/2];}
  U_.to=to;g.setTransform(r,0,0,r,0,0);if(draft&&draft.v.length){g.strokeStyle='#f2b632';g.lineWidth=2;g.beginPath();let up=false;for(const p of draft.v){const q=to(p.x,p.y,p.z);if(!q){up=false;continue;}up?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]);up=true;}g.stroke();}
  sn.mark(g,to,true);const m=U_.over||[S/2,S/2];for(const[w,s]of[[3.6,'#000b'],[1.4,'#fff']]){g.beginPath();for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]]){g.moveTo(m[0]+a*5,m[1]+b*5);g.lineTo(m[0]+a*13,m[1]+b*13);}g.lineWidth=w;g.strokeStyle=s;g.stroke();}
  g.font='600 11px sans-serif';g.textAlign='center';g.lineWidth=3;g.strokeStyle='#000d';const t=v.kind==='photo'?`Photo, ${v.d.toFixed(0)} ft away`:'Aerial map';g.strokeText(t,S/2,S-14);g.fillStyle='#fff';g.fillText(t,S/2,S-14);g.textAlign='start';}
/* ---------- picking in it ---------- */
const at_=e=>{const r=c.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top];};
function sight(p){const v=U_.v,S=SIZE(),a=2*p[0]/S-1,b=1-2*p[1]/S;if(v.kind==='map'){const h=span(v);return{o:[v.q[0]+a*h,v.q[1]+b*h,1e4],d:[0,0,-1],r:Math.min(4,sn.reach()*2*h/S),plan:true,ground:$('gonly').checked,lens:true};}const A=axes(v),d=dir(A,a,b),l=hyp3(d);return{o:v.E,d:d.map(q=>q/l),r:sn.reach()*2*A.t/S*v.d,lens:true};}
c.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();c.setPointerCapture(e.pointerId);const p=at_(e);dg={s:p,p,moved:false};});
c.addEventListener('pointermove',e=>{e.stopPropagation();const p=at_(e),v=U_.v;if(!v)return;U_.over=p;
  if(dg){if(!dg.moved&&hyp(p[0]-dg.s[0],p[1]-dg.s[1])<5)return;dg.moved=true;const S=SIZE(),x=(p[0]-dg.p[0])*2/S,y=(p[1]-dg.p[1])*2/S;dg.p=p;if(v.kind==='map'){const h=span(v);v.q=[v.q[0]-x*h,v.q[1]+y*h,v.q[2]];}else{const d=dir(axes(v),-x,y),l=hyp3(d);v.F=d.map(q=>q/l);}paint();return;}
  if(sn.active())sn.hover(sight(p));paint();});
c.addEventListener('pointerup',e=>{e.stopPropagation();const g=dg;dg=null;if(!g||g.moved||e.button!==0||!U_.v)return;pick_(at_(e),e.shiftKey);});
c.addEventListener('pointercancel',()=>{dg=null;});c.addEventListener('pointerleave',()=>{U_.over=null;if(!dg)hide();sn.clear();draw();});
c.addEventListener('wheel',e=>{e.preventDefault();e.stopPropagation();if(!U_.v)return;U_.v.zoom=Math.max(.25,Math.min(8,U_.v.zoom*Math.exp(-e.deltaY*(e.deltaMode?.05:.0015))));paint();},{passive:false});
async function pick_(p,free){const L=sight(p),v=U_.v;if(sn.click(L,free))return;if(v.kind==='map'){place(L.o[0],L.o[1]);return;}
  const m=await lk.ask({m:'ray',x:v.E[0],y:v.E[1],z:v.E[2],d:L.d}),q=m.p;if(!sn.works())return;if(!q){sn.say('No scan points there. Try closer to the part.',true);return;}place(q.x,q.y,q.z);sn.say(`From the photo: Z ${q.z.toFixed(2)}.${q.off>.12?` The nearest scan point is ${q.off.toFixed(2)} ft from where you clicked.`:''}`,q.off>.25);}
/* the pointer moves over the drawing: it stays where it is while the pointer is on its way in */
function near(p){if(U_.v&&U_.at&&hyp(p[0]-U_.p[0],p[1]-U_.p[1])>SIZE()*1.15)hide();}
return{state:U_,show,hide,paint,near,active,any,photos,set(on){U_.on=on;if(!on)hide();},el:c};
}
