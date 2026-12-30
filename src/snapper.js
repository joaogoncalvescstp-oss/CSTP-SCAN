/* The page's side of corner, edge and round snapping: the switches, the marker that shows where a click would go, and clicks and drags that take the exact spot. */
function snapTool(){
const N={corner:false,edge:false,round:false,id:0,hov:null,text:'',bad:false},WORKS=['line','pt','inv'],REACH=16,wait=new Map();let timer=0,next=null,after=null;
const flat=()=>N.corner&&N.edge?'both':N.corner?'corner':N.edge?'edge':'',want=()=>flat()||(N.round?'round':''),name=()=>[N.corner&&'corner',N.edge&&'edge',N.round&&'round object'].filter(Boolean).join(' or '),with_=L=>({...L,want:flat(),round:N.round});
const active=()=>!!(D&&want()&&WORKS.includes(tool)&&!ex.other());
/* lines of sight: from straight above in plan, along the view in 3D, from the scanner in a photo */
function onMap(p){const s=sc();if(!O.on){const w=wx(...p);return{o:[w[0],w[1],1e4],d:[0,0,-1],r:REACH/s,plan:true,ground:$('gonly').checked};}
  if(O.per){const R=ray(...p),w=hitP(...p),d=[R.d[0],R.d[1],R.d[2]/O.ve],l=hyp(...d);return{o:[R.o[0],R.o[1],O.cz+R.o[2]/O.ve],d:d.map(q=>q/l),r:REACH/R.F*cam(...w)[2]/O.s};}
  const[A,S,C,E]=trig(),m=mid(),x=(p[0]-m[0]-O.ox)/s,k=-(p[1]-m[1]-O.oy)/s,v=[S*C,-A*C,E/O.ve],l=hyp(...v),d=v.map(q=>-q/l),at=[O.cx+x*A-k*S*E,O.cy+x*S+k*A*E,O.cz+k*C/O.ve];return{o:at.map((q,i)=>q-d[i]*5e3),d,r:REACH/s};}
const same=(a,b)=>a&&b&&a.want===b.want&&a.round===b.round&&Math.max(...a.o.map((v,i)=>Math.abs(v-b.o[i])),...a.d.map((v,i)=>1e3*Math.abs(v-b.d[i])))<1e-6;
const ask=(L,job)=>{const id=++N.id;wait.set(id,job);send({m:'snap',id,...L});};
function say(t,bad){N.text=t;N.bad=!!bad;bar();if(pho.state.on&&t)pho.say(t,bad);}
function bar(){const h=$('hint');if(tool==='sel'&&want()){h.hidden=false;h.innerHTML=`<span>Snap to ${name()} is on. Pick DRAW, POINT or INV, or drag a shot of the selected item.</span><button id="snX">Turn off</button>`;$('snX').onclick=()=>{N.corner=N.edge=N.round=false;show();cv.focus();};}else if(!active())return;
  h.insertAdjacentHTML('beforeend',`<span id="snT" role="status" class="${N.bad?'late':'mut'}" style="flex-basis:100%">${esc(N.text||(tool==='sel'?'':`${N.round&&!flat()?'Click on a pole, column, trunk, pipe or ball.':`Click near a ${want()==='edge'&&!N.round?'surface edge':name()}.`} Shift-click places without snapping.`))}</span>`);}
function show(){for(const k of['corner','edge','round'])$('sn_'+k).setAttribute('aria-pressed',N[k]);N.text='';N.bad=false;clear();hintUp();draw();if(pho.state.on)pho.redraw();}
function toggle(k){N[k]=!N[k];show();}
function clear(){clearTimeout(timer);next=null;N.hov=null;}
/* a new tool, or the scan went away: what is still on its way is not wanted any more */
function reset(){clear();wait.clear();after=null;N.text='';N.bad=false;}
const clicks=()=>[...wait.values()].some(j=>j.k!=='hover');
const thin=()=>pho.state.thin>1?` Only 1 in ${pho.state.thin} scan points is loaded: set an AREA to load them all.`:'';
const none=()=>`No ${name()} in the scan close to that spot.${thin()}`;
const tell=(p,z)=>p.r?`${p.kind==='ball'?'Ball':'Cylinder'}: diameter ${feet(2*p.r)}, ${p.kind==='ball'?'its centre':p.ground?'its centre at the ground':p.up?'its centre at the lowest part in the scan':'the middle of it'}, Z ${z.toFixed(2)}. The points lie within ${Math.max(.01,p.rms).toFixed(2)} ft of round.`:`${p.kind==='corner'?'Corner':'Edge'}: ${p.why.toLowerCase()}, Z ${z.toFixed(2)}. The points lie within ${Math.max(.01,p.rms).toFixed(2)} ft of flat.${p.other?' This edge belongs to the surface across from your click, so check the elevation.':''}`;
function put(p){const z=p.z??zAt(p.x,p.y);if(z==null){say('Only the position on the map is known there, not the elevation. Run Make topo first, or click it in 3D.',true);return null;}
  const n=F.length;place(p.x,p.y,z);N.hov=null;// marked, so that only these can be exported
  if(tool==='pt'&&F.length>n){sel.snapped=true;if(p.r)size_(sel,p);inspect();auto.work();}else if(tool==='line'&&draft)draft.v.at(-1).sn=1;if(tool==='pt'&&F.length===n)return null;say(tell(p,z),p.other);return z;}
/* a round thing gives a point its diameter, and a tree its trunk size */
function size_(f,p){if(/^(TDTR|TCTR)$/.test(f.code))f.info={...f.info,dbh:24*p.r};else f.info={...f.info,dia:2*p.r};}
const idle=()=>{if(!clicks()&&after){const f=after;after=null;f();}};
/* true when the click is dealt with here. free: Shift was down */
function click(L,free,done){if(!active()||free)return false;if(!L){say(none(),true);return true;}if(job){say('The scan is being worked on. Snapping works again when that is done. Shift-click places without it.',true);return true;}
  L=with_(L);clearTimeout(timer);next=null;if(N.hov&&same(N.hov.L,L)&&!clicks()){const p=N.hov,z=put(p);if(z!=null&&done)done({...p,z});return true;}say('Finding the '+name());ask(L,{k:'click',done});return true;}
/* a shot that was dragged goes to the corner or edge it was dropped by */
function drop(L,v,free){if(!D||!want()||free||job)return;clear();ask(with_(L),{k:'drag',v,f:sel});}
/* shows where a click would go, once the pointer rests */
function hover(L){if(!D||!want()||job||!L){N.hov=null;return;}L=with_(L);next=L;clearTimeout(timer);timer=setTimeout(fire,70);}
function fire(){if(!next||wait.size||job)return;const L=next;next=null;ask(L,{k:'hover',L});}
function got(m){const j=wait.get(m.id);if(!j)return;wait.delete(m.id);const p=m.p;
  if(j.k==='hover'){N.hov=p?{...p,L:j.L}:null;draw();if(pho.state.on)pho.redraw();}
  else if(j.k==='click'){if(!p)say(none(),true);else{const z=put(p);if(z!=null&&j.done)j.done({...p,z});}draw();if(pho.state.on)pho.redraw();}
  else if(sel===j.f&&(sel.kind==='line'?sel.v:[sel]).includes(j.v)){if(p){j.v.x=p.x;j.v.y=p.y;j.v.z=p.z??zAt(p.x,p.y)??j.v.z;sel.edited=sel.snapped=true;if(p.r&&sel.kind==='point')size_(sel,p);changed();inspect();say(tell(p,j.v.z));}else say(none()+' The shot stays where you dropped it.',true);}
  idle();if(next){clearTimeout(timer);timer=setTimeout(fire,10);}}
/* square: a corner. Triangle, with its line: an edge. to: feet to the picture */
function mark(g,to){const h=N.hov;if(!h)return;const z=h.z??zAt(h.x,h.y),q=to(h.x,h.y,z??0);if(!q)return;g.save();g.lineJoin='round';const line=(P,c)=>{for(const[w,s]of[[c?5:4.5,'#000b'],[2.2,PAL.spot]]){g.beginPath();P.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));if(c)g.closePath();g.lineWidth=w;g.strokeStyle=s;g.stroke();}};
  if(h.show)surfaces(g,to,h);if(h.r){roundMark(g,to,h);g.restore();return;}
  if(h.seg){const s=h.seg.map(p=>to(p[0],p[1],h.z==null?z??0:p[2]));if(s.every(Boolean)){const[a,b]=h.seg,d=b.map((v,i)=>v-a[i]),l=Math.hypot(...d)||1;seg3(g,(...p)=>p,s[0],s[1],PAL.axis[axisColors([d.map(v=>v/l)])[0]],3);}}const[x,y]=q;line(h.kind==='corner'?[[x-7,y-7],[x+7,y-7],[x+7,y+7],[x-7,y+7]]:[[x,y-8],[x+8,y+6],[x-8,y+6]],true);g.restore();}
for(const k of['corner','edge','round'])$('sn_'+k).onclick=()=>{toggle(k);(pho.state.on?$('pho'):cv).focus({preventScroll:true});};
return{state:N,active,want,onMap,click,drop,hover,got,mark,bar,reset,clear,toggle,later(f){if(!clicks())return false;after=f;return true;},busy:()=>wait.size>0};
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
