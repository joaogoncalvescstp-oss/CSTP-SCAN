/* Building outline: two clicks on each wall. Every wall is fitted to the scan between its clicks, and walls next to each other are
   extended until they meet, so corners are sharp. Done makes two lines: one flat at elevation 0, one along the foot of the walls. */
function outlineTool(){
const O_={walls:[],id:0,text:'',bad:false,making:0,every:5,hov:null},wait=new Map();let after=null,timer=0,next=null,looking=0;
const reset=()=>{O_.walls=[];O_.text='';O_.bad=false;O_.making=0;wait.clear();after=null;clear();};
/* the wall under the pointer, before a click. Only one look at a time is on its way, and a click goes first */
function clear(){clearTimeout(timer);next=null;looking=0;if(O_.hov)O_.hov=null;}
function hover(L){if(!D||job||O_.making||!L){if(O_.hov){clear();redo();}return;}next=L;clearTimeout(timer);timer=setTimeout(peek,60);}
function peek(){if(!next||looking||wait.size||job||tool!=='wall')return;const a=next;next=null;looking=++O_.id;send({m:'face',id:looking,a});}
function face(m){if(m.id!==looking)return;looking=0;O_.hov=m.r;redo();if(next){clearTimeout(timer);timer=setTimeout(peek,10);}}
const redo=()=>{draw();if(pho.state.on)pho.redraw();},about=f=>f?f.roof?'Roof edge, no wall in the scan':`Wall, ${hyp(f.b[0]-f.a[0],f.b[1]-f.a[1]).toFixed(1)} ft${f.off>.5?`, ${f.off.toFixed(1)} ft from the pointer`:''}`:'';
const full=()=>O_.walls.filter(w=>w.fit),say=(t,bad)=>{O_.text=t;O_.bad=!!bad;if(tool==='wall')hintUp();if(pho.state.on&&t)pho.say(t,bad);};
const meet=(a,b)=>{const c=a.u[0]*b.u[1]-a.u[1]*b.u[0];if(Math.abs(c)<.17)return null;const t=((b.p[0]-a.p[0])*b.u[1]-(b.p[1]-a.p[1])*b.u[0])/c;return[a.p[0]+a.u[0]*t,a.p[1]+a.u[1]*t];};
/* the outline so far. closed: the last wall is taken round to the first */
function shape(closed){const W=full().map(w=>w.fit),V=[];if(!W.length)return V;const last=W.length-1;for(let i=0;i<last;i++)V.push(meet(W[i],W[i+1]));if(closed)V.unshift(meet(W[last],W[0]));else{V.unshift(W[0].a);V.push(W[last].b);}return V;}
function up(){draft=O_.walls.length?{v:shape(false).map(p=>({x:p[0],y:p[1],z:full()[0].fit.z,t:[]}))}:null;hintUp();draw();if(pho.state.on)pho.redraw();}
function ask(w){const id=++O_.id;wait.set(id,w);send({m:'wall',id,a:w.a,b:w.b});}
function click(L){if(O_.making)return;if(job){say('The scan is being worked on. Try again when that is done.',true);return;}if(!L){say('No scan points there. Click on the wall itself.',true);return;}
  let w=O_.walls.at(-1);if(!w||w.b){w={a:L};O_.walls.push(w);}else w.b=L;O_.text='';O_.bad=false;ask(w);up();}
function got(m){const w=wait.get(m.id);if(!w)return;wait.delete(m.id);if(!O_.walls.includes(w)){idle();return;}const r=m.r,drop=(t)=>{if(m.two)delete w.b;else O_.walls.splice(O_.walls.indexOf(w),1);after=null;say(t,true);};
  if(!r||r.error)drop(r&&r.error==='near'?'Those two spots are too close together. Click the second one further along the wall.':'No scan points there. Click on the wall itself.');
  else if(!m.two){const f=r.face;w.pa=f?[f.p[0],f.p[1],r.pa[2]]:r.pa;if(f)O_.hov=f;}
  else{w.pa=r.pa;w.pb=r.pb;const k=O_.walls.indexOf(w),old=O_.walls[k-1];if(old&&old.fit&&!meet(old.fit,r)){O_.walls.splice(k,1);after=null;say('That wall runs the same way as the one before it, so they make no corner. Pick two spots on the wall that turns, even if it is short.',true);}
    else{w.fit=r;w.pa=[...r.a,r.pa[2]];w.pb=[...r.b,r.pb[2]];const far=r.away>.5?` It stands ${r.away.toFixed(1)} ft from your clicks${r.roof?'':', as under a roof that hangs over it'}.`:'';say(r.roof?`Wall ${k+1}: the scan shows no wall there, so this is the edge of the roof, within ${Math.max(.01,r.rms).toFixed(2)} ft. The wall itself may stand further in.${far}`:r.fit?`Wall ${k+1}: snapped. The scan points lie within ${Math.max(.01,r.rms).toFixed(2)} ft of flat.${far}`:`Wall ${k+1}: too few scan points on it, so it runs straight through your two clicks. Check it.`,!r.fit);}}
  up();idle();}
const idle=()=>{if(!wait.size&&after){const f=after;after=null;f();}};
function undo1(){if(O_.making)return;const w=O_.walls.at(-1);if(!w)return;after=null;O_.text='';O_.bad=false;if(w.b){delete w.b;delete w.pb;delete w.fit;}else O_.walls.pop();up();}
/* stations: every corner, and every few feet from it */
function done(closed){if(O_.making)return;if(wait.size){after=()=>done(closed);return;}const n=full().length;if(!n){say('Pick two spots on a wall first.',true);return;}if(O_.walls.length>n){say('The last wall has one spot only. Click its second spot, or undo the click.',true);return;}
  if(closed&&n<3){say('Closing takes at least three walls.',true);return;}const C=shape(closed);if(C.some(p=>!p)){say('The last wall runs the same way as the first, so they make no corner. Add the wall between them.',true);return;}
  const S=[],e=O_.every,K=closed?C.length:C.length-1;for(let i=0;i<C.length;i++){S.push(C[i]);if(i>=K)break;const a=C[i],b=C[(i+1)%C.length],l=hyp(b[0]-a[0],b[1]-a[1]);for(let t=e;t<l-.25;t+=e)S.push([a[0]+(b[0]-a[0])*t/l,a[1]+(b[1]-a[1])*t/l]);}
  O_.making=++O_.id;O_.job={C,S,closed};say('Finding the ground along the walls');send({m:'foot',id:O_.making,pts:S,closed});}
function foot(m){if(m.id!==O_.making)return;const{C,S,closed}=O_.job;O_.making=0;let Z=m.z.slice(),guess=0;
  // under a bush the lowest scan point is still in the air: the ground surface knows better
  Z=Z.map((z,i)=>{const g=zAt(...S[i]);if(g!=null&&(z==null||z>g+1)){guess++;return g;}return z;});const ok=Z.map((z,i)=>z==null?-1:i).filter(i=>i>=0);if(!ok.length){say('No ground was found along these walls.',true);return;}
  Z=Z.map((z,i)=>{if(z!=null)return z;guess++;const n=Z.length,near=d=>{for(let k=1;k<n;k++){let j=i+d*k;if(closed)j=(j+n)%n;if(j<0||j>=n)return null;if(Z[j]!=null)return[Z[j],k];}return null;},a=near(-1),b=near(1);return a&&b?(a[0]*b[1]+b[0]*a[1])/(a[1]+b[1]):(a||b)[0];});
  guess+=m.raised||0;snap('Building outline');const mk=(P,z,kind)=>({kind:'line',code:'BLD',v:P.map((p,i)=>({x:p[0],y:p[1],z:z(i),t:[]})),closed,on:true,q:1,manual:true,id:nid++,info:{},grp:'building',outline:kind,...(full().some(w=>w.fit.fit)?{snapped:true}:{})});
  // the ground line comes first, so a click where both lie takes that one
  const g=mk(S,i=>Z[i],'ground'),zero=mk(C,()=>0,'zero'),was=F.length;F.push(g,zero);F=clearBuilt(F);const gone=was+2-F.length;hidden.delete('BLD');setTool('wall');sel=g;changed();inspect();
  say(`Two BLD lines made: one at elevation 0 with ${C.length} shots, one on the ground with ${S.length}, Z ${Math.min(...Z).toFixed(2)} to ${Math.max(...Z).toFixed(2)}.${guess?` At ${guess} shot${guess>1?'s':''} the foot of the wall does not show, so the elevation there comes from what is beside it.`:''}${gone?` ${gone} line${gone>1?'s':''} the search had there ${gone>1?'were':'was'} replaced.`:''}`,guess>0);}
/* the spots that were clicked */
function mark(g,to){if(tool!=='wall')return;if(O_.hov)wallFace(g,to,O_.hov,about(O_.hov));for(const w of O_.walls)for(const p of[w.pa,w.pb]){const q=p&&to(p[0],p[1],p[2]);if(!q)continue;g.beginPath();g.arc(q[0],q[1],4.5,0,7);g.fillStyle=w.fit?PAL.axis[2]:PAL.spot;g.strokeStyle='#0b1422';g.lineWidth=2;g.fill();g.stroke();}}
function bar(h){const n=full().length,half=O_.walls.length&&!O_.walls.at(-1).b;h.innerHTML=`<span>${n?`<b>${n} wall${n>1?'s':''}</b>. `:''}${half?'Click a second spot on the same wall.':n?'Click two spots on the next wall round the corner, or finish.':'Click two spots on a wall, then two on the next wall round the corner.'}</span><label>Ground shots every, ft <input id="olE" type="number" min="1" max="100" step="1" value="${O_.every}" style="width:64px"></label><button id="olD" class="main" ${n&&!half?'':'disabled'}>Finish</button><button id="olC" ${n>2&&!half?'':'disabled'}>Close and finish</button><button id="olU" ${O_.walls.length?'':'disabled'}>Undo click</button><button id="hx">Cancel</button>${O_.text?`<span id="olT" role="status" class="${O_.bad?'late':'mut'}" style="flex-basis:100%">${esc(O_.text)}</span>`:''}`;
  $('olE').onchange=e=>{O_.every=Math.max(1,Math.min(100,+e.target.value||5));e.target.value=O_.every;};$('olD').onclick=()=>{done(false);cv.focus();};$('olC').onclick=()=>{done(true);cv.focus();};$('olU').onclick=()=>{undo1();cv.focus();};$('hx').onclick=cancel;}
return{state:O_,about,hover,face,clear(){if(!O_.hov&&!next)return;clear();redo();},click,got,foot,done,undo:undo1,mark,bar,reset,busy:()=>wait.size>0||O_.making>0};
}
// buildings the search found where the user has made an outline
function clearBuilt(L){const mine=F.filter(f=>f.outline);return mine.length?L.filter(f=>f.manual||f.kind!=='line'||f.code!=='BLD'||covered(f,mine,1.5)<.6):L;}
