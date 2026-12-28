/* The page's side of corner and edge snapping: the two switches, the marker that shows where a click would go, and clicks and drags that take the exact spot. */
function snapTool(){
const N={corner:false,edge:false,id:0,hov:null,text:'',bad:false},WORKS=['line','pt','inv'],REACH=16,wait=new Map();let timer=0,next=null,after=null;
const want=()=>N.corner&&N.edge?'both':N.corner?'corner':N.edge?'edge':'',name=()=>({both:'corner or edge',corner:'corner',edge:'edge'})[want()];
const active=()=>!!(D&&want()&&WORKS.includes(tool));
/* lines of sight: from straight above in plan, along the view in 3D, from the scanner in a photo */
function onMap(p){const s=sc();if(!O.on){const w=wx(...p);return{o:[w[0],w[1],1e4],d:[0,0,-1],r:REACH/s,plan:true,ground:$('gonly').checked};}
  const[A,S,C,E]=trig(),m=mid(),x=(p[0]-m[0]-O.ox)/s,k=-(p[1]-m[1]-O.oy)/s,v=[S*C,-A*C,E/O.ve],l=hyp(...v),d=v.map(q=>-q/l),at=[O.cx+x*A-k*S*E,O.cy+x*S+k*A*E,O.cz+k*C/O.ve];return{o:at.map((q,i)=>q-d[i]*5e3),d,r:REACH/s};}
const same=(a,b)=>a&&b&&a.want===b.want&&Math.max(...a.o.map((v,i)=>Math.abs(v-b.o[i])),...a.d.map((v,i)=>1e3*Math.abs(v-b.d[i])))<1e-6;
const ask=(L,job)=>{const id=++N.id;wait.set(id,job);send({m:'snap',id,...L});};
function say(t,bad){N.text=t;N.bad=!!bad;bar();if(pho.state.on&&t)pho.say(t,bad);}
function bar(){const h=$('hint');if(tool==='sel'&&want()){h.hidden=false;h.innerHTML=`<span>Snap to ${name()} is on. Pick DRAW, POINT or INV, or drag a shot of the selected item.</span><button id="snX">Turn off</button>`;$('snX').onclick=()=>{N.corner=N.edge=false;show();cv.focus();};}else if(!active())return;
  h.insertAdjacentHTML('beforeend',`<span id="snT" role="status" class="${N.bad?'late':'mut'}" style="flex-basis:100%">${esc(N.text||(tool==='sel'?'':`Click near a ${want()==='edge'?'surface edge':name()}. Shift-click places without snapping.`))}</span>`);}
function show(){for(const k of['corner','edge'])$('sn_'+k).setAttribute('aria-pressed',N[k]);N.text='';N.bad=false;clear();hintUp();draw();if(pho.state.on)pho.redraw();}
function toggle(k){N[k]=!N[k];show();}
function clear(){clearTimeout(timer);next=null;N.hov=null;}
/* a new tool, or the scan went away: what is still on its way is not wanted any more */
function reset(){clear();wait.clear();after=null;N.text='';N.bad=false;}
const clicks=()=>[...wait.values()].some(j=>j.k!=='hover');
const thin=()=>pho.state.thin>1?` Only 1 in ${pho.state.thin} scan points is loaded: set an AREA to load them all.`:'';
const none=()=>`No ${name()} in the scan close to that spot.${thin()}`;
const tell=(p,z)=>`${p.kind==='corner'?'Corner':'Edge'}: ${p.why.toLowerCase()}, Z ${z.toFixed(2)}. The points lie within ${Math.max(.01,p.rms).toFixed(2)} ft of flat.${p.other?' This edge belongs to the surface across from your click, so check the elevation.':''}`;
function put(p){const z=p.z??zAt(p.x,p.y);if(z==null){say('Only the position on the map is known there, not the elevation. Run Make topo first, or click it in 3D.',true);return null;}
  const n=F.length;place(p.x,p.y,z);N.hov=null;if(tool==='pt'&&F.length===n)return null;say(tell(p,z),p.other);return z;}
const idle=()=>{if(!clicks()&&after){const f=after;after=null;f();}};
/* true when the click is dealt with here. free: Shift was down */
function click(L,free,done){if(!active()||free)return false;if(!L){say(none(),true);return true;}if(job){say('The scan is being worked on. Snapping works again when that is done. Shift-click places without it.',true);return true;}
  L={...L,want:want()};clearTimeout(timer);next=null;if(N.hov&&same(N.hov.L,L)&&!clicks()){const p=N.hov,z=put(p);if(z!=null&&done)done({...p,z});return true;}say('Finding the '+name());ask(L,{k:'click',done});return true;}
/* a shot that was dragged goes to the corner or edge it was dropped by */
function drop(L,v,free){if(!D||!want()||free||job)return;clear();ask({...L,want:want()},{k:'drag',v,f:sel});}
/* shows where a click would go, once the pointer rests */
function hover(L){if(!D||!want()||job||!L){N.hov=null;return;}L={...L,want:want()};next=L;clearTimeout(timer);timer=setTimeout(fire,70);}
function fire(){if(!next||wait.size||job)return;const L=next;next=null;ask(L,{k:'hover',L});}
function got(m){const j=wait.get(m.id);if(!j)return;wait.delete(m.id);const p=m.p;
  if(j.k==='hover'){N.hov=p?{...p,L:j.L}:null;draw();if(pho.state.on)pho.redraw();}
  else if(j.k==='click'){if(!p)say(none(),true);else{const z=put(p);if(z!=null&&j.done)j.done({...p,z});}draw();if(pho.state.on)pho.redraw();}
  else if(sel===j.f&&(sel.kind==='line'?sel.v:[sel]).includes(j.v)){if(p){j.v.x=p.x;j.v.y=p.y;j.v.z=p.z??zAt(p.x,p.y)??j.v.z;sel.edited=true;changed();inspect();say(tell(p,j.v.z));}else say(none()+' The shot stays where you dropped it.',true);}
  idle();if(next){clearTimeout(timer);timer=setTimeout(fire,10);}}
/* square: a corner. Triangle, with its line: an edge. to: feet to the picture */
function mark(g,to){const h=N.hov;if(!h)return;const z=h.z??zAt(h.x,h.y),q=to(h.x,h.y,z??0);if(!q)return;g.save();g.lineJoin='round';const line=(P,c)=>{for(const[w,s]of[[c?5:4.5,'#000b'],[2.2,'#4ff0c8']]){g.beginPath();P.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));if(c)g.closePath();g.lineWidth=w;g.strokeStyle=s;g.stroke();}};
  if(h.seg){const s=h.seg.map(p=>to(p[0],p[1],h.z==null?z??0:p[2]));if(s.every(Boolean))line(s);}const[x,y]=q;line(h.kind==='corner'?[[x-7,y-7],[x+7,y-7],[x+7,y+7],[x-7,y+7]]:[[x,y-8],[x+8,y+6],[x-8,y+6]],true);g.restore();}
for(const k of['corner','edge'])$('sn_'+k).onclick=()=>{toggle(k);(pho.state.on?$('pho'):cv).focus({preventScroll:true});};
return{state:N,active,want,onMap,click,drop,hover,got,mark,bar,reset,clear,toggle,later(f){if(!clicks())return false;after=f;return true;},busy:()=>wait.size>0};
}
