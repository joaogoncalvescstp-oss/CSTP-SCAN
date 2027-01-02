/* The page's side of corner, edge and round snapping: the switches, the marker that shows where a click would go, and clicks and drags that take the exact spot. */
function snapTool(){
const N={corner:false,edge:false,cyl:false,ball:false,perp:false,any:false,get round(){return N.cyl||N.ball;},id:0,hov:null,set:[],text:'',bad:false},WORKS=['line','pt','inv'],KINDS=['corner','edge','cyl','ball','perp','any'],mem=(()=>{try{return JSON.parse(localStorage.getItem('cstp-snap'))||{};}catch(_){return{};}})(),wait=new Map();let timer=0,next=null,after=null;
const flat=()=>N.corner&&N.edge?'both':N.corner?'corner':N.edge?'edge':'',round_=()=>N.cyl&&N.ball?'both':N.cyl?'cylinder':N.ball?'ball':'',
  // square from the last shot of the line or measurement, or from the point placed last
  from=()=>{if(!N.perp)return null;const v=draft&&draft.v.length&&!(tool==='inv'&&draft.v.length>1)?draft.v.at(-1):tool==='pt'&&sel&&sel.kind==='point'?sel:null;return v?[v.x,v.y,v.z]:null;},
  want=()=>flat()||(N.round?'round':N.perp?'perp':N.any?'any':''),name=()=>[N.corner&&'corner',N.edge&&'edge',N.cyl&&N.ball?'round object':N.cyl?'cylinder':N.ball&&'ball',N.any&&'scan point'].filter(Boolean).join(' or ')||'edge or wall',with_=L=>{const f=from();return{...L,want:flat(),round:round_(),any:N.any,...(f?{from:f}:{})};};
let REACH=Math.max(8,Math.min(40,+mem.reach||16));const works=()=>!!(D&&WORKS.includes(tool)&&!ex.other()),keep=()=>{try{localStorage.setItem('cstp-snap',JSON.stringify({reach:REACH,photo:lp.state.on}));}catch(_){}};
const active=()=>works()&&!!(flat()||N.round||N.any||from()),watch=()=>active()||lp.active();
/* lines of sight: from straight above in plan, along the view in 3D, from the scanner in a photo */
function onMap(p){const s=sc();if(!O.on){const w=wx(...p);return{o:[w[0],w[1],1e4],d:[0,0,-1],r:REACH/s,plan:true,ground:$('gonly').checked};}
  if(O.per){const R=ray(...p),w=hitP(...p),d=[R.d[0],R.d[1],R.d[2]/O.ve],l=hyp(...d);return{o:[R.o[0],R.o[1],O.cz+R.o[2]/O.ve],d:d.map(q=>q/l),r:REACH/R.F*cam(...w)[2]/O.s};}
  const[A,S,C,E]=trig(),m=mid(),x=(p[0]-m[0]-O.ox)/s,k=-(p[1]-m[1]-O.oy)/s,v=[S*C,-A*C,E/O.ve],l=hyp(...v),d=v.map(q=>-q/l),at=[O.cx+x*A-k*S*E,O.cy+x*S+k*A*E,O.cz+k*C/O.ve];return{o:at.map((q,i)=>q-d[i]*5e3),d,r:REACH/s};}
const same=(a,b)=>a&&b&&a.want===b.want&&a.round===b.round&&a.any===b.any&&String(a.from)===String(b.from)&&Math.max(...a.o.map((v,i)=>Math.abs(v-b.o[i])),...a.d.map((v,i)=>1e3*Math.abs(v-b.d[i])))<1e-6;
const ask=(L,job)=>{const id=++N.id;wait.set(id,job);send({m:'snap',id,...L});};
function say(t,bad){N.text=t;N.bad=!!bad;bar();if(pho.state.on&&t)pho.say(t,bad);}
function bar(){const h=$('hint');if(tool==='sel'&&want()){h.hidden=false;h.innerHTML=`<span>Snap to ${name()} is on. Pick DRAW, POINT or INV, or drag a shot of the selected item.</span><button id="snX">Turn off</button>`;$('snX').onclick=()=>{off();cv.focus();};}else if(!(want()&&works())&&!N.text)return;
  h.insertAdjacentHTML('beforeend',`<span id="snT" role="status" class="${N.bad?'late':'mut'}" style="flex-basis:100%">${esc(N.text||(tool==='sel'?'':N.perp&&!from()&&!flat()&&!N.round&&!N.any?'Place the first shot. The next ones go square from it.':`${N.round&&!flat()&&!N.perp&&!N.any?N.cyl&&N.ball?'Click on a pole, column, trunk, pipe or ball.':N.cyl?'Click on a pole, column, trunk or pipe.':'Click on a ball.':`Click near a ${want()==='edge'&&!N.round&&!N.perp&&!N.any?'surface edge':name()}.`}${from()?' An edge, wall or line that the last shot can meet square is taken square.':''} Shift-click places without snapping.`))}</span>`);}
function show(){for(const k of KINDS)$(ID(k)).setAttribute('aria-pressed',N[k]);$('snapB').classList.toggle('on_',KINDS.some(k=>N[k]));N.text='';N.bad=false;clear();hintUp();draw();if(pho.state.on)pho.redraw();}
let met=false;   // the switches were used, so opening the palette leaves them alone
function toggle(k){met=true;if(k==='round'){const v=!(N.cyl&&N.ball);N.cyl=N.ball=v;}else N[k]=!N[k];show();}
function off(){met=true;for(const k of KINDS)N[k]=false;show();}
const ID=k=>'sn_'+(k==='cyl'?'round':k);
function clear(){clearTimeout(timer);timer=0;next=null;N.hov=null;N.set=[];}
/* a new tool, or the scan went away: what is still on its way is not wanted any more */
function reset(){clear();lp.hide();wait.clear();after=null;N.text='';N.bad=false;}
const clicks=()=>[...wait.values()].some(j=>j.k!=='hover');
const thin=()=>pho.state.thin>1?` Only 1 in ${pho.state.thin} scan points is loaded: set an AREA to load them all.`:'';
const none=()=>from()&&!flat()&&!N.round&&!N.any?`Nothing there that the last shot meets square.${thin()}`:`No ${name()} in the scan close to that spot.${thin()}`;
const tell=(p,z)=>p.kind==='spot'?`Scan point, Z ${z.toFixed(2)}.`:p.kind==='perp'?`${p.why}: ${feet(Math.hypot(p.x-p.from[0],p.y-p.from[1],p.to==='surface'?z-p.from[2]:0))} from the last shot${p.to==='surface'?'':', level'}, Z ${z.toFixed(2)}.`:p.r?`${p.kind==='ball'?'Ball':'Cylinder'}: diameter ${feet(2*p.r)}, ${p.kind==='ball'?'its centre':p.ground?'its centre at the ground':p.up?'its centre at the lowest part in the scan':'the middle of it'}, Z ${z.toFixed(2)}. The points lie within ${Math.max(.01,p.rms).toFixed(2)} ft of round.`:`${p.kind==='corner'?'Corner':'Edge'}: ${p.why.toLowerCase()}, Z ${z.toFixed(2)}. The points lie within ${Math.max(.01,p.rms).toFixed(2)} ft of flat.${p.other?' This edge belongs to the surface across from your click, so check the elevation.':''}`;
function put(p){const z=p.z??zAt(p.x,p.y);if(z==null){say('Only the position on the map is known there, not the elevation. Run Extract topo first, or click it in 3D.',true);return null;}
  const n=F.length;place(p.x,p.y,z);N.hov=null;N.set=[];// marked, so that only these can be exported
  if(tool==='pt'&&F.length>n){sel.snapped=true;if(p.r)size_(sel,p);inspect();auto.work();}else if(tool==='line'&&draft)draft.v.at(-1).sn=1;if(tool==='pt'&&F.length===n)return null;say(tell(p,z),p.other);return z;}
/* a round thing gives a point its diameter, and a tree its trunk size */
function size_(f,p){if(/^(TDTR|TCTR)$/.test(f.code))f.info={...f.info,dbh:24*p.r};else f.info={...f.info,dia:2*p.r};}
const idle=()=>{if(!clicks()&&after){const f=after;after=null;f();}};
/* true when the click is dealt with here. free: Shift was down */
function click(L,free,done){if(!active()||free){N.text='';return false;}if(!L){say(none(),true);return true;}if(job){say('The scan is being worked on. Snapping works again when that is done. Shift-click places without it.',true);return true;}
  L=with_(L);clearTimeout(timer);timer=0;next=null;const c=!clicks()&&(choose(L)||drawn(L));if(c){const z=put(c);if(z!=null&&done)done({...c,z});return true;}if(N.hov&&same(N.hov.L,L)&&!clicks()){const p=N.hov,z=put(p);if(z!=null&&done)done({...p,z});return true;}say('Finding the '+name());ask(L,{k:'click',done});return true;}
/* a shot that was dragged goes to the corner or edge it was dropped by */
function drop(L,v,free){if(!D||!want()||free||job)return;clear();ask(with_(L),{k:'drag',v,f:sel});}
/* shows where a click would go, once the pointer rests */
function hover(L,p,touch){if(!D||!L||job||!(active()||lp.active())){N.hov=null;N.set=[];return;}const lens=L.lens;L=with_(L);L.all=true;L.eye=!lens&&lp.active();
  // straight to one that shows already, and along an edge without asking again
  const c=choose(L)||drawn(L);if(c){N.hov={...c,L};draw();lp.paint();if(!L.eye){clearTimeout(timer);next=null;return;}}
  next=L;next.p=p;next.touch=touch;next.held=!!c;if(touch&&timer)return;clearTimeout(timer);timer=setTimeout(fire,70);}
/* how far a spot is from the look, in pixels on the screen */
const px_=(q,L)=>{const d=L.d,a=[q[0]-L.o[0],q[1]-L.o[1],q[2]-L.o[2]],t=a[0]*d[0]+a[1]*d[1]+a[2]*d[2];return Math.sqrt(Math.max(0,a[0]*a[0]+a[1]*a[1]+a[2]*a[2]-t*t))/L.r*REACH;};
/* one of the spots shown, when the pointer is right on it */
function choose(L){let b=null,bd=11;for(const c of N.set){if(c.kind==='spot'||c.kind==='edge'||c.kind==='perp')continue;const d=px_([c.x,c.y,c.z??zAt(c.x,c.y)??0],L);if(d<bd){bd=d;b=c;}}
  if(!b&&!L.from)for(const c of N.set)if(c.kind==='edge'&&c.seg&&c.z!=null){const e=slide(c,L);if(e&&e.px<6)b=e;}return b;}
/* the spot on an edge that is nearest the look, inside the piece of it that was fitted */
function slide(c,L){const[a,b]=c.seg,u=b.map((v,i)=>v-a[i]),l=Math.hypot(...u);if(l<.2)return null;for(let i=0;i<3;i++)u[i]/=l;const d=L.d,w=a.map((v,i)=>v-L.o[i]),dot=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2],k=dot(u,d),q=1-k*k;if(q<.05)return null;const t=(k*dot(d,w)-dot(u,w))/q;if(t<0||t>l)return null;const p=a.map((v,i)=>v+u[i]*t);return{...c,x:p[0],y:p[1],z:p[2],px:px_(p,L)};}
/* square to a line that was drawn already */
function drawn(L){const a=L.from;if(!a)return null;let b=null,bd=9;for(const f of F){if(f.kind!=='line'||hidden.has(f.code)||!f.on)continue;const P=X.path(f);for(let i=1;i<P.length;i++){const p=P[i-1],q=P[i],h=(q[0]-p[0])**2+(q[1]-p[1])**2;if(h<1e-4)continue;const e=slide({seg:[p,q]},L);if(!e||e.px>bd)continue;const t=((a[0]-p[0])*(q[0]-p[0])+(a[1]-p[1])*(q[1]-p[1]))/h;if(t<0||t>1)continue;const z=p[2]+(q[2]-p[2])*t,x=p[0]+(q[0]-p[0])*t,y=p[1]+(q[1]-p[1])*t;if(hyp(x-a[0],y-a[1])<.05)continue;bd=e.px;b={x,y,z,kind:'perp',to:'line',why:'Perpendicular to the '+f.code+' line',from:a,seg:[p,q]};}}return b;}
function fire(){timer=0;if(!next||wait.size||job)return;const{p,touch,held,...L}=next;next=null;ask(L,{k:'hover',L,p,touch,held});}
function got(m){const j=wait.get(m.id);if(!j)return;if(m.early){if(works())lp.show(m.at,j.p,j.touch);return;}wait.delete(m.id);const p=m.p;
  if(j.k==='hover'){if(!works())return;if(!j.held){N.hov=p?{...p,L:j.L}:null;const k=c=>c.kind+Math.round(c.x*5)+','+Math.round(c.y*5),seen=new Set();N.set=[p,...(m.more||[])].filter(c=>c&&!seen.has(k(c))&&seen.add(k(c)));}if(j.L.eye)lp.show(m.at,j.p,j.touch);lp.paint();draw();if(pho.state.on)pho.redraw();}
  else if(j.k==='click'){if(!p)say(none(),true);else{const z=put(p);if(z!=null&&j.done)j.done({...p,z});}draw();if(pho.state.on)pho.redraw();}
  else if(sel===j.f&&(sel.kind==='line'?sel.v:[sel]).includes(j.v)){if(p){j.v.x=p.x;j.v.y=p.y;j.v.z=p.z??zAt(p.x,p.y)??j.v.z;sel.edited=sel.snapped=true;if(p.r&&sel.kind==='point')size_(sel,p);changed();inspect();say(tell(p,j.v.z));}else say(none()+' The shot stays where you dropped it.',true);}
  idle();if(next){clearTimeout(timer);timer=setTimeout(fire,10);}}
const WORD={corner:'Corner',edge:'Edge',cylinder:'Cylinder',ball:'Sphere',perp:'Perpendicular',spot:'Node'};
/* square: a corner. Triangle, with its line: an edge. to: feet to the picture */
function mark(g,to,lens){const h=N.hov;if(!h)return;shape(g,to,lens);if(lens)return;const q=to(h.x,h.y,h.z??zAt(h.x,h.y)??0);if(q&&!q[2])tag(g,q,WORD[h.kind]||'','#fff');}
function tag(g,q,t,c,low){g.save();g.font='600 11.5px sans-serif';g.lineJoin='round';g.lineWidth=3.5;g.strokeStyle='#000d';const y=q[1]+(low?20:-11);g.strokeText(t,q[0]+13,y);g.fillStyle=c;g.fillText(t,q[0]+13,y);g.restore();}
function shape(g,to,lens){const h=N.hov;
  const at0=to(h.x,h.y,h.z??zAt(h.x,h.y)??0);
  // what else a move of the pointer would take
  if(!lens)for(const c of N.set){if(c.kind===h.kind&&hyp(c.x-h.x,c.y-h.y)<.3)continue;const q=to(c.x,c.y,c.z??zAt(c.x,c.y)??0);if(!q||q[2])continue;g.save();g.beginPath();g.arc(q[0],q[1],5.5,0,7);g.lineWidth=4;g.strokeStyle='#000b';g.stroke();g.lineWidth=1.8;g.strokeStyle=PAL.axis[1];g.stroke();tag(g,q,WORD[c.kind],PAL.axis[1],at0&&hyp(q[0]-at0[0],q[1]-at0[1])<60);g.restore();}
  const z=h.z??zAt(h.x,h.y),q=to(h.x,h.y,z??0);if(!q||q[2])return;g.save();g.lineJoin='round';const line=(P,c)=>{for(const[w,s]of[[c?5:4.5,'#000b'],[2.2,PAL.spot]]){g.beginPath();P.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));if(c)g.closePath();g.lineWidth=w;g.strokeStyle=s;g.stroke();}};
  if(h.show)surfaces(g,to,h);if(h.r){roundMark(g,to,h);g.restore();return;}
  if(h.seg){const s=h.seg.map(p=>to(p[0],p[1],h.z==null?z??0:p[2]));if(s.every(Boolean)){const[a,b]=h.seg,d=b.map((v,i)=>v-a[i]),l=Math.hypot(...d)||1;seg3(g,(...p)=>p,s[0],s[1],PAL.axis[axisColors([d.map(v=>v/l)])[0]],3);}}const[x,y]=q;if(h.kind==='spot'){for(const[w,s]of[[5,'#000b'],[2.4,PAL.spot]]){g.beginPath();g.arc(x,y,6,0,7);g.lineWidth=w;g.strokeStyle=s;g.stroke();}g.restore();return;}
  if(h.kind==='perp'){const f=to(...h.from);if(f&&!f[2])seg3(g,(...p)=>p,f,q,PAL.spot,2.4);line([[x-8,y-8],[x-8,y+8],[x+8,y+8]]);line([[x-8,y],[x,y],[x,y+8]]);g.restore();return;}
  line(h.kind==='corner'?[[x-7,y-7],[x+7,y-7],[x+7,y+7],[x-7,y+7]]:[[x,y-8],[x+8,y+6],[x-8,y+6]],true);g.restore();}
/* ---------- the palette ---------- */
const pal=$('p_snap');function open(on){pal.hidden=!on;$('snapB').setAttribute('aria-pressed',on);if(on)sayPhoto();}
const sayPhoto=()=>{$('snP').textContent=lp.photos()?matchMedia('(pointer:coarse)').matches?'Shows the scanner’s photo above your finger while you hold.':'Shows the scanner’s photo of the spot under the pointer. Move into it to pick there; the wheel zooms it.':lp.any()?'No scanner photos here, so it shows the aerial map.':'This scan has no photos. Add them under PHOTO, or load the aerial map.';};
$('snapB').onclick=()=>{const on=pal.hidden;open(on);if(on&&D){if(!met&&!KINDS.some(k=>N[k])){N.corner=N.edge=N.cyl=N.ball=met=true;if(['sel','pan','win'].includes(tool))setTool('pt');}show();}cv.focus({preventScroll:true});};
$('snZ').onclick=()=>{off();cv.focus({preventScroll:true});};$('snL').checked=mem.photo!==false;$('snL').onchange=e=>{lp.set(e.target.checked);keep();};
$('snR').value=REACH;$('snV').textContent=REACH;$('snR').oninput=e=>{REACH=+e.target.value;$('snV').textContent=REACH;clear();keep();};
for(const k of KINDS)$(ID(k)).onclick=()=>{toggle(k);(pho.state.on?$('pho'):cv).focus({preventScroll:true});};
return{state:N,active,works,watch,reach:()=>REACH,say,off,photoSay:sayPhoto,want,onMap,click,drop,hover,got,mark,bar,reset,clear,toggle,later(f){if(!clicks())return false;after=f;return true;},busy:()=>wait.size>0};
}
/* ---------- showing what was found: red and yellow are the two level directions, blue is up, orange marks the spot.
   No green anywhere on the screen: these four stay apart on black for every kind of colour vision ---------- */
/* which colour each direction gets: the steepest is blue when it is steep, the others red then yellow */
function axisColors(U){const up=U.reduce((b,u,i)=>Math.abs(u[2]||0)>.7&&(b<0||Math.abs(u[2])>Math.abs(U[b][2]))?i:b,-1);let k=0;return U.map((_,i)=>i===up?2:Math.min(1,k++));}
function seg3(g,to,a,b,c,w){const p=to(...a),q=to(...b);if(!p||!q)return;for(const[e,s]of[[w+3,'#000b'],[w,c]]){g.beginPath();g.moveTo(p[0],p[1]);g.lineTo(q[0],q[1]);g.lineWidth=e;g.strokeStyle=s;g.stroke();}}
function quad(g,to,P){const Q=P.map(p=>to(...p));if(!Q.every(Boolean))return;Q.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));g.closePath();}
/* flat surfaces, tinted where they have scan points, and the lines where they meet */
function surfaces(g,to,h){const F=h.show.faces,C=axisColors(F.map(f=>f.n));g.save();g.lineCap='round';F.forEach((f,i)=>{g.beginPath();for(const c of f.cells)quad(g,to,c);g.fillStyle=PAL.axis[C[i]]+'4d';g.fill('nonzero');});
  if(h.kind==='corner'){const X=h.show.axes,K=axisColors(X.map(x=>x.u));X.forEach((x,i)=>seg3(g,to,x.seg[0],x.seg[1],PAL.axis[K[i]],3));}g.restore();}
/* a ball as three rings, a cylinder as rings along it with its axis */
function roundMark(g,to,h){const ring=(c,a,b,r,s,w)=>{const Q=[];for(let i=0;i<=40;i++){const t=i*Math.PI/20,q=to(...[0,1,2].map(k=>c[k]+r*(a[k]*Math.cos(t)+b[k]*Math.sin(t))));if(!q)return;Q.push(q);}for(const[e,o]of[[w+2.5,'#000a'],[w,s]]){g.beginPath();Q.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));g.lineWidth=e;g.strokeStyle=o;g.stroke();}};
  const X=[1,0,0],Y=[0,1,0],Z=[0,0,1];if(h.ball){const{c,r}=h.ball;ring(c,Y,Z,r,PAL.axis[0],2);ring(c,X,Z,r,PAL.axis[1],2);ring(c,X,Y,r,PAL.axis[2],2);}
  else{const{a,b,r}=h.tube,d=[0,1,2].map(k=>b[k]-a[k]),l=Math.hypot(...d)||1,u=d.map(v=>v/l),w=Math.abs(u[2])<.8?Z:X,x=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]],n=Math.hypot(...x),e=x.map(v=>v/n),f=[u[1]*e[2]-u[2]*e[1],u[2]*e[0]-u[0]*e[2],u[0]*e[1]-u[1]*e[0]],N=Math.max(1,Math.min(8,Math.round(l/Math.max(1,2*r))));for(let i=0;i<=N;i++)ring(a.map((v,k)=>v+d[k]*i/N),e,f,r,PAL.spot,i&&i<N?1.6:2.6);seg3(g,to,a,b,PAL.axis[Math.abs(u[2])>.7?2:0],2.4);}
  const q=to(h.x,h.y,h.z);if(q){for(const[w,s]of[[4.5,'#000b'],[2,'#fff']]){g.beginPath();g.moveTo(q[0]-8,q[1]);g.lineTo(q[0]+8,q[1]);g.moveTo(q[0],q[1]-8);g.lineTo(q[0],q[1]+8);g.lineWidth=w;g.strokeStyle=s;g.stroke();}}}
/* a whole wall: its face in orange, its foot in red, and at each corner the wall that turns in yellow and the corner line in blue */
function wallFace(g,to,f,text){if(f.arc){const A=f.arc,n=Math.max(2,Math.ceil((A.a1-A.a0)/.12)),P=Array.from({length:n+1},(_,i)=>{const a=A.a0+(A.a1-A.a0)*i/n;return[A.c[0]+A.r*Math.cos(a),A.c[1]+A.r*Math.sin(a),f.z0];}),up=p=>[p[0],p[1],f.z1];g.save();g.lineCap='round';g.beginPath();for(let i=0;i<n;i++)quad(g,to,[P[i],P[i+1],up(P[i+1]),up(P[i])]);g.fillStyle=PAL.spot+'48';g.fill('nonzero');
    for(const[Q,c,w]of[[P.map(up),PAL.axis[0]+'aa',1.5],[P,PAL.axis[0],3.4]])for(const[e,s]of[[w+3,'#000b'],[w,c]]){g.beginPath();let on=false;for(const p of Q){const q=to(...p);if(!q){on=false;continue;}on?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]);on=true;}g.lineWidth=e;g.strokeStyle=s;g.stroke();}if(!A.full)for(const p of[P[0],P[n]])seg3(g,to,p,up(p),PAL.axis[2],3);dotText(g,to,f,text);g.restore();return;}
  const a=[...f.a.slice(0,2),f.z0],b=[...f.b.slice(0,2),f.z0],up=p=>[p[0],p[1],f.z1];g.save();g.lineCap='round';if(!f.roof){g.beginPath();quad(g,to,[a,b,up(b),up(a)]);g.fillStyle=PAL.spot+'48';g.fill();seg3(g,to,up(a),up(b),PAL.axis[0]+'aa',1.5);}seg3(g,to,a,b,PAL.axis[0],3.4);
  for(const[c,p]of[[f.ca,a],[f.cb,b]]){if(!c)continue;const L=Math.min(4,hyp(b[0]-a[0],b[1]-a[1])*.4);seg3(g,to,p,[p[0]+c.u[0]*L,p[1]+c.u[1]*L,p[2]],PAL.axis[1],3);seg3(g,to,p,up(p),PAL.axis[2],3);const q=to(...p);if(q){g.beginPath();g.rect(q[0]-6,q[1]-6,12,12);g.lineWidth=4;g.strokeStyle='#000b';g.stroke();g.lineWidth=2;g.strokeStyle='#fff';g.stroke();}}
  dotText(g,to,f,text);g.restore();}
function dotText(g,to,f,text){const m=to(f.p[0],f.p[1],f.z??f.z0);if(m){g.beginPath();g.arc(m[0],m[1],4.5,0,7);g.fillStyle='#fff';g.strokeStyle='#0b1422';g.lineWidth=2;g.fill();g.stroke();g.font='600 12px sans-serif';g.lineJoin='round';g.lineWidth=4;g.strokeStyle='#000d';const w=g.measureText(text).width,x=m[0]+14+w>(g.canvas.clientWidth||1e9)-6?m[0]-14-w:m[0]+14;g.strokeText(text,x,m[1]-14);g.fillStyle='#fff';g.fillText(text,x,m[1]-14);}}
