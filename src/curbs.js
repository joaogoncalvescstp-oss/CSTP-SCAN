/* Curb tools, under a selected curb line: change the curb type, connect it to the next piece of the same curb across a gap (a
   driveway or a curb drop the finder broke it at), and fit its heights to the scan. The line is never moved sideways: a
   connected top of curb keeps the same horizontal offset from its flow line as on either side of the gap, and only the
   heights are taken from the scan, so a drop shows as the top of curb coming down to the surface there. */
function curbTool(){
const TOP=['RTOC','RGTC','RBTC','RLTC','RRTC','RBCB'],FLOW='RCFL',STEP=2.5,REACH=80,Q=c=>c===FLOW?.2:c==='RTW'?.5:.8;
let id=0;const wait=new Map();
function zs(pts,q,cb,r){if(!D||!pts.length){cb(pts.map(()=>null));return;}const k=++id;wait.set(k,cb);send({m:'zs',id:k,pts:pts.map(v=>[v.x,v.y]),q,r:r||.35});setTimeout(()=>{if(wait.has(k)){wait.delete(k);cb(pts.map(()=>null));}},15000);}
function got(m){const cb=wait.get(m.id);if(!cb)return;wait.delete(m.id);cb(m.z||[]);}
const isCurb=f=>f&&f.kind==='line'&&(f.grp==='curb'||TOP.includes(f.code)||f.code===FLOW||(f.code==='RTW'&&f.v.length>1&&F.some(g=>g.code===FLOW&&g.kind==='line'&&g.v.length>1&&f.v.filter(v=>offTo(v,g.v)[0]<2.8).length>=.6*f.v.length))),mate=f=>f.pair?F.find(q=>q!==f&&q.pair===f.pair&&q.kind==='line'):null;
const dir=(a,b)=>{const l=Math.hypot(b.x-a.x,b.y-a.y)||1;return[(b.x-a.x)/l,(b.y-a.y)/l];};
// the best end-to-end match for f among lines of the same code: near, and going on the way f goes
function partner(f){let best=null;for(const g of F){if(g===f||g.kind!=='line'||g.code!==f.code||g.v.length<2)continue;
    for(const fe of[0,1])for(const ge of[0,1]){const A=fe?f.v[f.v.length-1]:f.v[0],A2=fe?f.v[Math.max(0,f.v.length-2)]:f.v[Math.min(1,f.v.length-1)],B=ge?g.v[g.v.length-1]:g.v[0],B2=ge?g.v[Math.max(0,g.v.length-2)]:g.v[Math.min(1,g.v.length-1)],d=Math.hypot(B.x-A.x,B.y-A.y);if(d<.3||d>REACH)continue;
      const out=dir(A2,A),gap=dir(A,B),inn=dir(B,B2),c1=out[0]*gap[0]+out[1]*gap[1],c2=gap[0]*inn[0]+gap[1]*inn[1];if(c1<Math.cos(35*Math.PI/180)||c2<Math.cos(35*Math.PI/180))continue;const sc=d*(2-c1-c2+1);if(!best||sc<best.sc)best={g,fe,ge,d,sc};}}
  return best;}
// f oriented so the join is at its end, g so the join is at its start
const orient=(v,atEnd)=>atEnd?v.slice():v.slice().reverse();
function gapPts(A,B){const n=Math.max(0,Math.floor(Math.hypot(B.x-A.x,B.y-A.y)/STEP)),o=[];for(let i=1;i<=n;i++){const t=i/(n+1);o.push({x:A.x+(B.x-A.x)*t,y:A.y+(B.y-A.y)*t,z:A.z+(B.z-A.z)*t,t:[]});}return o;}
// the side offset of a top of curb from its flow line at a shot: from the nearest flow line shot
function offAt(p,flow){let b=null,d=1e9;for(const v of flow){const e=Math.hypot(v.x-p.x,v.y-p.y);if(e<d){d=e;b=v;}}return b?[p.x-b.x,p.y-b.y]:[0,0];}
/* heights from the scan, smooth: each shot reads the scan within 0.6 ft, then readings far off the grade between the shots on
   either side (a car, a bush, a person) are dropped, a running median over 5 shots takes out single spikes, and a short mean
   evens the rest, so the line comes out as a smooth grade and not saw teeth. It never moves sideways. */
function smoothZ(raw,za,zb){const n=raw.length,g=k=>za!=null&&zb!=null?za+(zb-za)*(k+1)/(n+1):za!=null?za:zb!=null?zb:null;
  let z=raw.map((w,k)=>{const e=g(k);return w==null||(e!=null&&Math.abs(w-e)>.6)?null:w;});
  const med=z.map((w,k)=>{const a=z.slice(Math.max(0,k-2),k+3).filter(v=>v!=null).sort((x,y)=>x-y);return a.length?a[a.length>>1]:null;});
  for(let k=0;k<n;k++)if(med[k]==null){let i=k-1,j=k+1;while(i>=0&&med[i]==null)i--;while(j<n&&med[j]==null)j++;const lo=i>=0?med[i]:za,hi=j<n?med[j]:zb;med[k]=lo!=null&&hi!=null?lo+(hi-lo)*(k-i)/(j-i):lo!=null?lo:hi;}
  return med.map((w,k)=>{const a=[med[k-1]!=null?med[k-1]:(k===0?za:null),w,med[k+1]!=null?med[k+1]:(k===n-1?zb:null)].filter(v=>v!=null);return a.length?a.reduce((s,v)=>s+v,0)/a.length:w;});}
function heights(line,from,to,done){const pts=line.v.slice(from,to);zs(pts,Q(line.code),z=>{const za=from>0?line.v[from-1].z:null,zb=to<line.v.length?line.v[to].z:null,sm=smoothZ(pts.map((v,k)=>z[k]!=null&&Math.abs(z[k]-v.z)<3?z[k]:null),za,zb);let n=0;
  pts.forEach((v,k)=>{if(sm[k]!=null&&isFinite(sm[k])){v.z=sm[k];n++;}});done(n);},.6);}
function connect(f){const m=partner(f);if(!m){note(`No other ${f.code} line starts within ${REACH} ft of an end of this one, going the same way.`,true);return;}
  const g=m.g,fm=mate(f),gm=mate(g),both=fm&&gm&&fm.code===gm.code&&fm!==g&&gm!==f;snap('Connected two curb lines');
  const join=(a,b,ae,be)=>{const av=orient(a.v,ae),bv=orient(b.v,!be);return{av,bv};};
  const J=join(f,g,m.fe,m.ge);let jm=null;
  if(both){// the partners join at the ends nearest this join
    const A=J.av[J.av.length-1],near=(L,p)=>Math.hypot(L.v[0].x-p.x,L.v[0].y-p.y)<Math.hypot(L.v[L.v.length-1].x-p.x,L.v[L.v.length-1].y-p.y)?0:1;jm=join(fm,gm,near(fm,A),near(gm,J.bv[0]));}
  // the flow line is the guide: straight across the gap; a top of curb keeps its offset from it, eased from one side to the other
  const flowJ=f.code===FLOW?J:jm&&fm.code===FLOW?jm:null,topJ=flowJ===J?jm:J,flowLine=flowJ===J?f:fm,topLine=flowJ===J?fm:f;
  let gF=null,gT=null;if(flowJ){gF=gapPts(flowJ.av[flowJ.av.length-1],flowJ.bv[0]);if(topJ){const oa=offAt(topJ.av[topJ.av.length-1],flowJ.av),ob=offAt(topJ.bv[0],flowJ.bv),A=topJ.av[topJ.av.length-1],B=topJ.bv[0];
      gT=gF.map((p,k)=>{const t=(k+1)/(gF.length+1);return{x:p.x+oa[0]+(ob[0]-oa[0])*t,y:p.y+oa[1]+(ob[1]-oa[1])*t,z:A.z+(B.z-A.z)*t,t:[]};});}}
  else gT=gapPts(J.av[J.av.length-1],J.bv[0]);
  const put=(line,j,gp)=>{const a=j.av.length;line.v=j.av.concat(gp||[],j.bv);line.edited=true;return[a,a+(gp?gp.length:0)];};
  const gone=jm?[g,gm]:[g],topT=flowJ?topLine:f;let rf=null,rt=null;
  if(flowJ){rf=put(flowLine,flowJ,gF);if(topJ)rt=put(topLine,topJ,gT);}else rt=put(f,J,gT);
  kp.bury(gone.filter(Boolean));F=F.filter(q=>!gone.includes(q));sel=f;changed();inspect();
  // only the heights across the gap come from the scan; the line stays where it is
  let left=(rf?1:0)+(rt?1:0);const fin=()=>{if(--left>0)return;changed();inspect();
    if(rf&&rt){const fl=flowLine.v.slice(rf[0],rf[1]),tp=topLine.v.slice(rt[0],rt[1]),rev=tp.map((p,k)=>fl[k]?p.z-fl[k].z:null).filter(v=>v!=null);if(rev.length){const lo=Math.min(...rev);
      // a curb code on the line: the drop code across the gap, and the curb's own code again after it
      const Lc=coded(flowLine);if(Lc&&Lc.curb&&/^[LR]\d{3}$/.test(Lc.curb)&&lo*12<5.5&&Lc===flowLine){flowLine.v[rf[0]].cc=Lc.curb[0]+Math.max(0,Math.round(lo*12))+Lc.curb.slice(2);flowLine.v[Math.min(flowLine.v.length-1,rf[1])].cc=Lc.curb;}note(`Connected across ${m.d.toFixed(0)} ft. Across the gap the top of curb stands ${lo.toFixed(2)} ft over the flow line at its lowest${lo<.25?': a curb drop':''}; heights there come from the scan, and the lines did not move sideways.`);return;}}
    note(`Connected across ${m.d.toFixed(0)} ft. Heights across the gap come from the scan; the line did not move sideways.`);};
  if(rf)heights(flowLine,rf[0],rf[1],fin);if(rt)heights(topT,rt[0],rt[1],fin);}
function fit(f){snap('Fitted '+f.code+' heights to the scan');heights(f,0,f.v.length,n=>{f.edited=true;changed();inspect();note(`${n} of ${f.v.length} shots on ${f.code} now take their height from the scan. None moved sideways.`);});}

/* The connect wheel. "Connect: pick where" in the Curb box, then tap where the curb goes to: the end of another curb line, or a
   bare spot. A small wheel opens there with the ways to get across, and each way is drawn on the map as a dashed line with its
   number, before anything changes: 1 Straight, 2 Follow the curve (an arc that carries on the way this curb is bending),
   3 Meet both ends (a smooth curve that leaves this curb and meets the other one going their own ways; only when joining to a
   curb line). Slide or tap onto a way: it gets a thick solid line with a white edge and its wedge a tick, so the pick does not
   rest on colour. Then a card asks to connect. The path you pick is where the line goes sideways; a partner line (top of curb
   with its flow line) keeps its offset from it, and the heights across come from the scan. */
const C={f:null,tgt:null,ways:[],i:-1,el:null,card:null,at:null,hint:null};
const unit=(x,y)=>{const l=Math.hypot(x,y)||1;return[x/l,y/l];};
function sampleLine(A,B){const L=Math.hypot(B.x-A.x,B.y-A.y),n=Math.max(1,Math.ceil(L/STEP)),[tx,ty]=unit(B.x-A.x,B.y-A.y),o=[];for(let i=0;i<=n;i++){const t=i/n;o.push({x:A.x+(B.x-A.x)*t,y:A.y+(B.y-A.y)*t,tx,ty});}return o;}
function sampleArc(A,t,B){const cx=B.x-A.x,cy=B.y-A.y,L=Math.hypot(cx,cy),th=Math.atan2(t[0]*cy-t[1]*cx,t[0]*cx+t[1]*cy);if(Math.abs(th)<.03||Math.abs(th)>Math.PI*.9)return null;
  const R=L/(2*Math.sin(th)),nx=-t[1],ny=t[0],ox=A.x+R*nx,oy=A.y+R*ny,arc=Math.abs(2*th*R),n=Math.max(2,Math.ceil(arc/STEP)),o=[];
  for(let i=0;i<=n;i++){const a=2*th*i/n,c=Math.cos(a),sn=Math.sin(a),rx=A.x-ox,ry=A.y-oy;o.push({x:ox+rx*c-ry*sn,y:oy+rx*sn+ry*c,tx:t[0]*c-t[1]*sn,ty:t[0]*sn+t[1]*c});}return o;}
function sampleSmooth(A,ta,B,tb){const L=Math.hypot(B.x-A.x,B.y-A.y),h=L/3,P=[[A.x,A.y],[A.x+ta[0]*h,A.y+ta[1]*h],[B.x-tb[0]*h,B.y-tb[1]*h],[B.x,B.y]],n=Math.max(2,Math.ceil(L*1.2/STEP)),o=[];
  for(let i=0;i<=n;i++){const t=i/n,u=1-t,b=[u*u*u,3*u*u*t,3*u*t*t,t*t*t],d=[-3*u*u,3*u*u-6*u*t,6*u*t-3*t*t,3*t*t],x=b.reduce((s,w,k)=>s+w*P[k][0],0),y=b.reduce((s,w,k)=>s+w*P[k][1],0),[tx,ty]=unit(d.reduce((s,w,k)=>s+w*P[k][0],0),d.reduce((s,w,k)=>s+w*P[k][1],0));o.push({x,y,tx,ty});}return o;}
const plen=P=>P.reduce((s,v,k)=>k?s+Math.hypot(v.x-P[k-1].x,v.y-P[k-1].y):0,0);
// the end of f nearest the target, with the way the curb is going as it leaves that end
function endOf(f,pt){const d0=Math.hypot(f.v[0].x-pt.x,f.v[0].y-pt.y),d1=Math.hypot(f.v[f.v.length-1].x-pt.x,f.v[f.v.length-1].y-pt.y),atEnd=d1<=d0,v=orient(f.v,atEnd),A=v[v.length-1],A2=v[Math.max(0,v.length-2)];
  // the bend: the way it leaves, from the last two shots, and for "follow the curve" how it turns over the last few
  return{atEnd,A,t:bend(v,true)};}
// the way a line goes at its last shot (atEnd) or its first: the last chord turned by half the turn between the last two chords,
// which is the true tangent on a steady curve (the chord alone is off by half a step's turn); the turn is capped at 30 degrees
function bend(v,atEnd){const w=atEnd?v:v.slice().reverse(),n=w.length,A=w[n-1],A2=w[Math.max(0,n-2)],c2=unit(A.x-A2.x,A.y-A2.y);if(n<3)return atEnd?c2:[-c2[0],-c2[1]];
  const A3=w[n-3],c1=unit(A2.x-A3.x,A2.y-A3.y),turn=Math.max(-.52,Math.min(.52,Math.atan2(c1[0]*c2[1]-c1[1]*c2[0],c1[0]*c2[0]+c1[1]*c2[1])))/2,r=[c2[0]*Math.cos(turn)-c2[1]*Math.sin(turn),c2[0]*Math.sin(turn)+c2[1]*Math.cos(turn)];return atEnd?r:[-r[0],-r[1]];}
function ways(f,tgt){const E=endOf(f,tgt.B),o=[],st=sampleLine(E.A,tgt.B);o.push({k:'line',name:'Straight',P:st});
  // follow the curve: tangent from the way the curb turns over its last shots (a short look back smooths out one bad shot)
  const t=E.t;
  const ar=sampleArc(E.A,t,tgt.B);if(ar)o.push({k:'arc',name:'Follow the curve',P:ar});
  if(tgt.t){const sm=sampleSmooth(E.A,E.t,tgt.B,tgt.t);o.push({k:'smooth',name:'Meet both ends',P:sm});}
  o.forEach((w,i)=>{w.n=i+1;w.len=plen(w.P);});return{E,o};}
// what was tapped: an end of another curb line (it carries on from there), or a bare spot
function target(f,p,w){let best=null,bd=40;const mine=set(f);for(const g of F){if(mine.includes(g)||!isCurb(g)||g.v.length<2||hidden.has(g.code))continue;for(const ge of[0,1]){const B=ge?g.v[g.v.length-1]:g.v[0],q=px(B.x,B.y,B.z);if(q[2])continue;const d=Math.hypot(q[0]-p[0],q[1]-p[1])-(g.code===f.code?8:ROLE[g.code]===ROLE[f.code]?6:0);if(d<bd){bd=d;best={g,ge,B};}}}
  if(best){const bv=orient(best.g.v,!best.ge);return{g:best.g,ge:best.ge,B:best.B,t:bend(bv,false)};}
  const z=zAt(w[0],w[1]);return{g:null,B:{x:w[0],y:w[1],z:z==null?f.v[0].z:z},t:null};}
function aim(f){if(C.f===f&&!C.tgt){stop();note('Stopped connecting.');return;}stop();C.f=f;const m=partner(f);C.hint=m?{B:m.ge?m.g.v[m.g.v.length-1]:m.g.v[0],code:m.g.code}:null;if(typeof tab==='function')tab('');
  banner(`Connecting ${esc(set(f).map(q=>q.code).join(' + '))}: tap where it goes`);note(`Tap where this ${f.code} goes to: the end of another curb line${C.hint?' (the nearest one that carries on is marked "next")':''}, or a bare spot. Tap the button again to stop.`);draw();}
function banner(t){let b=$('cbban');if(!t){if(b)b.remove();return;}if(!b){b=document.createElement('div');b.id='cbban';b.style.cssText='position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:60;background:#0f1a2cf8;border:2px solid #f2b632;border-radius:10px;padding:8px 10px;display:flex;gap:10px;align-items:center;max-width:94vw;font-size:15px';document.body.appendChild(b);}b.innerHTML=`<span>${t}</span><button id="cbbanx" style="min-height:40px">Cancel</button>`;$('cbbanx').onclick=()=>{stop();note('Connect cancelled.');};}
function stop(){banner('');C.f=null;C.tgt=null;C.ways=[];C.i=-1;C.hint=null;if(C.el){C.el.remove();C.el=null;}if(C.card){C.card.remove();C.card=null;}draw();}
// a tap on the map while aiming: pick the target and open the wheel there
function tap(p,w){if(K.ring){ringClose();return tool==='sel';}if(!C.f)return false;if(C.el||C.card){stop();return true;}const f=C.f;if(!F.includes(f)){stop();return false;}const t=target(f,p,w);if(Math.hypot(t.B.x-endOf(f,t.B).A.x,t.B.y-endOf(f,t.B).A.y)<.5){note('That is the end of this curb: tap further along.',true);return true;}
  C.tgt=t;const W=ways(f,t);C.ways=W.o;C.i=-1;banner('Pick the shape on the wheel');wheel(p);draw();return true;}
const R0=30,R1=92;
wheel.css=()=>{if(!$('cbcss')){const s=document.createElement('style');s.id='cbcss';s.textContent=`#cbwh{position:absolute;width:${2*R1+24}px;height:${2*R1+24}px;margin:-${R1+12}px 0 0 -${R1+12}px;z-index:5;touch-action:none;animation:whIn .14s ease-out}#cbwh svg{width:100%;height:100%;overflow:visible}#cbwh .wg path{fill:#17243aee;stroke:#05090f;stroke-width:2;cursor:pointer}#cbwh .wg:nth-child(even) path{fill:#22334fee}#cbwh text{fill:#e9eef5;font:700 15px system-ui,sans-serif;text-anchor:middle;dominant-baseline:middle;pointer-events:none}#cbwh .nm{font:11.5px system-ui,sans-serif;fill:#c9d4e2}#cbwh .wg.hi path{fill:#f2b632;stroke:#fff;stroke-width:4}#cbwh .wg.hi text{fill:#111}#cbwh .mid circle{fill:#0b1422f4;stroke:#7cc0f5;stroke-width:2;cursor:pointer}#cbwh .mid.hi circle{stroke:#fff;stroke-width:5}`;document.head.appendChild(s);}};
function wheel(p){if(C.el)C.el.remove();ringClose();wheel.css();
  const n=C.ways.length,c=R1+12,pt=(r,a)=>[c+r*Math.cos(a),c+r*Math.sin(a)],wedge=k=>{const a0=-Math.PI/2+(k-.5)*2*Math.PI/n+.03,a1=-Math.PI/2+(k+.5)*2*Math.PI/n-.03,[x0,y0]=pt(R0+4,a0),[x1,y1]=pt(R1,a0),[x2,y2]=pt(R1,a1),[x3,y3]=pt(R0+4,a1),big=a1-a0>Math.PI?1:0;return`M${x0} ${y0}L${x1} ${y1}A${R1} ${R1} 0 ${big} 1 ${x2} ${y2}L${x3} ${y3}A${R0+4} ${R0+4} 0 ${big} 0 ${x0} ${y0}Z`;};
  const g=C.ways.map((w,k)=>{const a=-Math.PI/2+k*2*Math.PI/n,[x,y]=pt((R0+R1)/2+4,a);return`<g class="wg" data-k="${k}"><path d="${wedge(k)}"/><text x="${x}" y="${y-9}">${w.n}</text><text class="nm" x="${x}" y="${y+5}">${esc(w.name)}</text><text class="nm" x="${x}" y="${y+18}">${w.len.toFixed(0)} ft</text></g>`;}).join('');
  const e=document.createElement('div');e.id='cbwh';e.setAttribute('role','menu');e.setAttribute('aria-label','How to connect the curb');e.innerHTML=`<svg viewBox="0 0 ${2*c} ${2*c}">${g}<g class="mid"><circle cx="${c}" cy="${c}" r="${R0}"/><text class="nm" x="${c}" y="${c}">Cancel</text></g></svg>`;
  const XY=place(e,p);void XY;C.at=p;
  const under=ev=>{const r=e.getBoundingClientRect(),dx=ev.clientX-r.left-r.width/2,dy=ev.clientY-r.top-r.height/2,d=Math.hypot(dx,dy);if(d<R0)return -1;if(d>R1+20)return -2;let a=Math.atan2(dy,dx)+Math.PI/2;a=((a%(2*Math.PI))+2*Math.PI)%(2*Math.PI);return Math.round(a/(2*Math.PI/n))%n;};
  hook(e,ev=>hi(under(ev)),ev=>{const k=under(ev);if(k===-1||k===-2){stop();note('Connect cancelled.');return;}hi(k);ask();});
  document.body.appendChild(e);C.el=e;if(navigator.vibrate)try{navigator.vibrate(12);}catch(_){}}
function hi(k){if(k===C.i)return;C.i=k;if(C.el){for(const g of C.el.querySelectorAll('.wg'))g.classList.toggle('hi',+g.dataset.k===k);C.el.querySelector('.mid').classList.toggle('hi',k===-1);}draw();}
function ask(){const w=C.ways[C.i];if(!w)return;if(C.el){C.el.remove();C.el=null;}const t=C.tgt,c=document.createElement('div');c.id='whcard';c.setAttribute('role','dialog');
  c.innerHTML=`<p>Connect with <b>${w.n} ${esc(w.name)}</b>, ${w.len.toFixed(0)} ft${t.g?` to the ${esc(t.g.code)}`:''}?</p><p class="mut">The line goes where the thick line shows. ${mate(C.f)?'Its partner line keeps its offset from it. ':''}Heights across come from the scan.</p><div><button class="go" id="cbok">Connect</button><button id="cbno">Cancel</button></div>`;
  const m=cv.getBoundingClientRect(),X=m.left+C.at[0],Y=m.top+C.at[1];c.style.position='fixed';c.style.zIndex='60';c.style.left=Math.max(8,Math.min(innerWidth-320,X-150))+'px';c.style.top=Math.max(8,Math.min(innerHeight-150,Y+(Y>innerHeight/2?-170:40)))+'px';document.body.appendChild(c);C.card=c;
  $('cbno').onclick=()=>{stop();note('Connect cancelled.');};$('cbok').onclick=()=>{const f=C.f,tg=C.tgt,wy=w;stop();joinBy(f,tg,wy);};setTimeout(()=>$('cbok')&&$('cbok').focus(),0);}
// the partner line's side offset from the path at a shot near one end: signed, to the left of the way the path goes
const lat=(P,v,T)=>(P.x-v.x)*-T[1]+(P.y-v.y)*T[0];
function nearEnd(L,pt){const d0=Math.hypot(L.v[0].x-pt.x,L.v[0].y-pt.y),d1=Math.hypot(L.v[L.v.length-1].x-pt.x,L.v[L.v.length-1].y-pt.y);return d1<=d0?1:0;}
function joinBy(f,tg,w){const P=w.P,g=tg.g,E=endOf(f,tg.B),S=K.solo===f?[f]:set(f),Sg=g?(K.solo===f?[g]:set(g).filter(q=>!S.includes(q))):[];snap(`Connected the curb (${w.name.toLowerCase()})`);
  const mid=(g?P.slice(1,-1):P.slice(1)).map(p=>({x:p.x,y:p.y,z:0,t:[]})),A=P[0],B=P[P.length-1],zA=E.A.z,zB=tg.B.z;mid.forEach((v,k)=>{v.z=zA+(zB-zA)*(k+1)/(mid.length+1);});
  const fv=orient(f.v,E.atEnd),gv=g?orient(g.v,!tg.ge):[];const a0=fv.length;f.v=fv.concat(mid,gv);f.edited=true;if(g&&g.curb&&!f.curb)f.curb=g.curb;const gone=g?[g]:[],lines=[[f,[a0,a0+mid.length]]];
  // every other line of the curb goes across too, keeping its side offset from the path: from its own offset at this end to its partner's at the other
  for(const m of S){if(m===f)continue;const fe=nearEnd(m,A),mv=orient(m.v,!!fe),Ma=mv[mv.length-1],dA=lat(Ma,A,[A.tx,A.ty]);if(Math.abs(dA)>6)continue;
    const gm=Sg.find(q=>q!==g&&!gone.includes(q)&&ROLE[q.code]===ROLE[m.code]);let dB=dA,mg=[];
    if(gm){const ge=nearEnd(gm,B),gmv=orient(gm.v,!ge);dB=lat(gmv[0],B,[B.tx,B.ty]);if(Math.abs(dB)<6){mg=gmv;gone.push(gm);if(gm.curb&&!m.curb)m.curb=gm.curb;}else dB=dA;}
    const zMa=Ma.z,zMb=mg.length?mg[0].z:zB+(Ma.z-zA),mm=P.slice(1,-1).map((p,k)=>{const t=(k+1)/(P.length-1),d=dA+(dB-dA)*t;return{x:p.x-p.ty*d,y:p.y+p.tx*d,z:zMa+(zMb-zMa)*t,t:[]};});
    if(!mg.length)mm.push({x:B.x-B.ty*dB,y:B.y+B.tx*dB,z:zMb,t:[]});const m0=mv.length;m.v=mv.concat(mm,mg);m.edited=true;if(f.pair)m.pair=f.pair;lines.push([m,[m0,m0+mm.length]]);}
  kp.bury(gone);F=F.filter(q=>!gone.includes(q));sel=f;K.memOf=null;changed();inspect();
  let left=lines.length;const fin=()=>{if(--left>0)return;changed();inspect();const R=new Map(lines),fl=lines.map(x=>x[0]).find(L=>L.code===FLOW),tp=lines.map(x=>x[0]).find(L=>ROLE[L.code]==='top'||L.code==='RBCB');let extra='';
    if(fl&&tp){const rFl=R.get(fl),rTp=R.get(tp),a=fl.v.slice(rFl[0],rFl[1]),b=tp.v.slice(rTp[0],rTp[1]),rev=b.map((p,k)=>a[k]?p.z-a[k].z:null).filter(v=>v!=null);if(rev.length){const lo=Math.min(...rev);extra=` The top of curb stands ${lo.toFixed(2)} ft over the flow line at its lowest across${lo<.25?': a curb drop':''}.`;
      if(fl.curb&&/^[LR]\d{3}$/.test(fl.curb)&&lo*12<5.5&&rFl[1]>rFl[0]){fl.v[rFl[0]].cc=fl.curb[0]+Math.max(0,Math.round(lo*12))+fl.curb.slice(2);if(rFl[1]<fl.v.length)fl.v[rFl[1]].cc=fl.curb;}}}
    note(`Connected ${lines.map(x=>x[0].code).join(', ')} with ${w.n} ${w.name}, ${w.len.toFixed(0)} ft. The lines follow that path at their own offsets; heights across come from the scan.${extra}`);};
  for(const[L,r] of lines)if(r[1]>r[0])heights(L,r[0],r[1],fin);else fin();}
// the dashed paths on the map while picking, each with its number; the picked one thick and solid with a white edge
const DASH={line:[12,6],arc:[4,5],smooth:[12,4,2,4]};
function mark(c,px){if(!C.f)return;c.save();if(!C.tgt&&C.hint){const q=px(C.hint.B.x,C.hint.B.y,C.hint.B.z);if(!q[2]){c.strokeStyle='#fff';c.lineWidth=3;c.setLineDash([4,3]);c.beginPath();c.arc(q[0],q[1],13,0,7);c.stroke();c.setLineDash([]);c.font='700 12px sans-serif';c.lineWidth=3;c.strokeStyle='#000d';c.fillStyle='#fff';c.strokeText('next',q[0]+16,q[1]+4);c.fillText('next',q[0]+16,q[1]+4);}}
  if(C.tgt){const z=C.f.v[0].z;C.ways.forEach((w,k)=>{const Q=w.P.map(p=>px(p.x,p.y,z));const on=k===C.i;c.beginPath();Q.forEach((q,i)=>i?c.lineTo(q[0],q[1]):c.moveTo(q[0],q[1]));
      if(on){c.setLineDash([]);c.strokeStyle='#fff';c.lineWidth=8;c.stroke();c.strokeStyle='#f2b632';c.lineWidth=4;c.stroke();}else{c.setLineDash(DASH[w.k]);c.strokeStyle='#000c';c.lineWidth=4.5;c.stroke();c.strokeStyle='#e9eef5';c.lineWidth=2;c.stroke();}
      c.setLineDash([]);const q=Q[Math.floor(Q.length*(.35+.15*k))]||Q[0];c.beginPath();c.arc(q[0],q[1],10,0,7);c.fillStyle=on?'#f2b632':'#0b1422';c.fill();c.strokeStyle='#fff';c.lineWidth=2;c.stroke();c.fillStyle=on?'#111':'#fff';c.font='700 12px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(String(w.n),q[0],q[1]+.5);c.textAlign='start';c.textBaseline='alphabetic';});
    const q=px(C.tgt.B.x,C.tgt.B.y,C.tgt.B.z);c.strokeStyle='#fff';c.lineWidth=3;c.beginPath();c.moveTo(q[0]-9,q[1]-9);c.lineTo(q[0]+9,q[1]+9);c.moveTo(q[0]+9,q[1]-9);c.lineTo(q[0]-9,q[1]+9);c.stroke();}
  c.restore();}


/* A curb with a lip is four lines, as FBK Checker has it (its CURB_FL cross sections, from FieldEdit-Pro): back of curb (RBCB),
   top of curb (RTOC), flow line (RCFL) and edge of travel way (RTW, the lip of the gutter). The flow line is the guide; each
   code gives the others' H (ft, + to the right going along the flow line) and V (ft over the flow line). All four are one curb:
   picked, coded, connected and fitted together. Lines the scan found are kept; a code fills in the ones that are missing. */
const FBK_FL={L612:"H-0.67 V0.5 H-0.17 V0.5 H1 V0.06",R612:"H0.67 V0.5 H0.17 V0.5 H-1 V0.06",L624:"H-0.67 V0.5 H-0.17 V0.5 H2 V0.12",R624:"H0.67 V0.5 H0.17 V0.5 H-2 V0.12",L024:"H-0.67 V0.02 H-0.17 V0.02 H2 V0.12",R024:"H0.67 V0.02 H0.17 V0.02 H-2 V0.12",L124:"H-0.67 V0.08 H-0.17 V0.08 H2 V0.12",R124:"H0.67 V0.08 H0.17 V0.08 H-2 V0.12",L224:"H-0.67 V0.17 H-0.17 V0.17 H2 V0.12",R224:"H0.67 V0.17 H0.17 V0.17 H-2 V0.12",L324:"H-0.67 V0.25 H-0.17 V0.25 H2 V0.12",R324:"H0.67 V0.25 H0.17 V0.25 H-2 V0.12",L424:"H-0.67 V0.33 H-0.17 V0.33 H2 V0.12",R424:"H0.67 V0.33 H0.17 V0.33 H-2 V0.12",L524:"H-0.67 V0.42 H-0.17 V0.42 H2 V0.12",R524:"H0.67 V0.42 H0.17 V0.42 H-2 V0.12",LPARK:"H-1.17 V0.5 H-0.17 V0.5 H1 V0.06",RPARK:"H1.17 V0.5 H0.17 V0.5 H-1 V0.06",L606:"H-0.67 V0.5 H-0.17 V0.5 H0.5 V0.03",R606:"H0.67 V0.5 H0.17 V0.5 H-0.5 V0.03",LD418:"H-1 V0.33 H1.5 V0.09",RD418:"H1 V0.33 H-1.5 V0.09",R618:"H0.67 V0.5 H0.17 V0.5 H-1.51 V0.09",L618:"H-0.67 V0.5 H-0.17 V0.5 H1.51 V0.09",L812:"H-0.67 V0.67 H-0.17 V0.67 H1 V0.06",R812:"H0.67 V0.67 H0.17 V0.67 H-1 V0.06",R818:"H-0.67 V0.67 H-0.17 V0.67 H1.51 V0.09",L818:"H0.67 V0.67 H0.17 V0.67 H-1.51 V0.09",L824:"H-0.67 V0.67 H-0.17 V0.67 H2 V0.12",R824:"H0.67 V0.67 H0.17 V0.67 H-2 V0.12",RD:"H-0.5 V0",LD:"H0.5 V0",RDPRK:"H-0.5 V0",LDPRK:"H0.5 V0",L006:"H-0.67 V0.02 H-0.17 V0.02 H0.5 V0.03",R006:"H0.67 V0.02 H0.17 V0.02 H-0.5 V0.03",L106:"H-0.67 V0.08 H-0.17 V0.08 H0.5 V0.03",R106:"H0.67 V0.08 H0.17 V0.08 H-0.5 V0.03",L206:"H-0.67 V0.17 H-0.17 V0.17 H0.5 V0.03",R206:"H0.67 V0.17 H0.17 V0.17 H-0.5 V0.03",L306:"H-0.67 V0.25 H-0.17 V0.25 H0.5 V0.03",R306:"H0.67 V0.25 H0.17 V0.25 H-0.5 V0.03",L406:"H-0.67 V0.33 H-0.17 V0.33 H0.5 V0.03",R406:"H0.67 V0.33 H0.17 V0.33 H-0.5 V0.03",L506:"H-0.67 V0.42 H-0.17 V0.42 H0.5 V0.03",R506:"H0.67 V0.42 H0.17 V0.42 H-0.5 V0.03",L012:"H-0.67 V0.02 H-0.17 V0.02 H1 V0.06",R012:"H0.67 V0.02 H0.17 V0.02 H-1 V0.06",L112:"H-0.67 V0.08 H-0.17 V0.08 H1 V0.06",R112:"H0.67 V0.08 H0.17 V0.08 H-1 V0.06",L212:"H-0.67 V0.17 H-0.17 V0.17 H1 V0.06",R212:"H0.67 V0.17 H0.17 V0.17 H-1 V0.06",L312:"H-0.67 V0.25 H-0.17 V0.25 H1 V0.06",R312:"H0.67 V0.25 H0.17 V0.25 H-1 V0.06",L412:"H-0.67 V0.33 H-0.17 V0.33 H1 V0.06",R412:"H0.67 V0.33 H0.17 V0.33 H-1 V0.06",L512:"H-0.67 V0.42 H-0.17 V0.42 H1 V0.06",R512:"H0.67 V0.42 H0.17 V0.42 H-1 V0.06",L018:"H-0.67 V0.02 H-0.17 V0.02 H1.51 V0.09",R018:"H0.67 V0.02 H0.17 V0.02 H-1.51 V0.09",L118:"H-0.67 V0.08 H-0.17 V0.08 H1.51 V0.09",R118:"H0.67 V0.08 H0.17 V0.08 H-1.51 V0.09",L218:"H-0.67 V0.17 H-0.17 V0.17 H1.51 V0.09",R218:"H0.67 V0.17 H0.17 V0.17 H-1.51 V0.09",L318:"H-0.67 V0.25 H-0.17 V0.25 H1.51 V0.09",R318:"H0.67 V0.25 H0.17 V0.25 H-1.51 V0.09",L418:"H-0.67 V0.33 H-0.17 V0.33 H1.51 V0.09",R418:"H0.67 V0.33 H0.17 V0.33 H-1.51 V0.09",L518:"H-0.67 V0.42 H-0.17 V0.42 H1.51 V0.09",R518:"H0.67 V0.42 H0.17 V0.42 H-1.51 V0.09"}
;
const ROLE={RBCB:'back',RTOC:'top',RGTC:'top',RBTC:'top',RLTC:'top',RRTC:'top',RCFL:'flow',RTW:'edge'},ROLECODE={back:'RBCB',top:'RTOC',edge:'RTW'};
// the template as roles: the pairs on the far side of the street are back (the further one) and top, the pair on the street side is the edge
function parts(code){const t=FBK_FL[code];if(!t)return null;const P=[...t.matchAll(/H(-?[\d.]+)\s+V(-?[\d.]+)/g)].map(m=>({H:+m[1],V:+m[2]})),side=code[0]==='L'?1:-1,back=P.filter(q=>q.H*side<0).sort((a,b)=>Math.abs(b.H)-Math.abs(a.H)),o={};
  if(back[0])o.back=back[0];if(back[1])o.top=back[1];const e=P.find(q=>q.H*side>0);if(e)o.edge=e;return o;}
// distance from a point to a polyline, and the side: + to the right going along it
function offTo(p,v){let b=1e9,sd=0;for(let k=0;k+1<v.length;k++){const a=v[k],c=v[k+1],dx=c.x-a.x,dy=c.y-a.y,l2=dx*dx+dy*dy||1,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/l2)),qx=a.x+t*dx,qy=a.y+t*dy,d=Math.hypot(p.x-qx,p.y-qy);if(d<b){b=d;sd=Math.sign(dx*(p.y-a.y)-dy*(p.x-a.x))||1;}}return[b,-sd];}
// the lines of one curb: the flow line, and every back, top or edge line that runs along it within 3.5 ft for most of its length
function members(f){const base=f.pair?F.filter(q=>q.pair===f.pair&&q.kind==='line'):[f];let fl=base.find(q=>q.code===FLOW);
  if(!fl){let best=null,bd=3.5;for(const g of F){if(g.code!==FLOW||g.kind!=='line'||g.v.length<2)continue;const d=f.v.map(v=>offTo(v,g.v)[0]).sort((a,b)=>a-b)[f.v.length>>1];if(d<bd){bd=d;best=g;}}fl=best;}
  if(!fl)return base.filter(q=>ROLE[q.code]);const out=new Set(fl.pair?F.filter(q=>q.pair===fl.pair&&q.kind==='line'&&ROLE[q.code]):[fl]);out.add(fl);
  for(const g of F){if(out.has(g)||g.kind!=='line'||!ROLE[g.code]||g.v.length<2||ROLE[g.code]==='flow')continue;const lim=ROLE[g.code]==='edge'?2.8:2;let n=0;for(const v of g.v)if(offTo(v,fl.v)[0]<lim)n++;if(n>=.6*g.v.length)out.add(g);}
  return[...out];}
const flowOf=S=>S.find(q=>q.code===FLOW)||null;
// fill in the missing lines of the curb from its code: along the flow line at the code's H, at the flow line's height plus V
function build(f){const S=members(f),fl=flowOf(S);if(!fl||!fl.curb)return[];const P=parts(fl.curb);if(!P)return[];const have=new Set(S.map(q=>ROLE[q.code])),made=[];
  for(const role of['back','top','edge']){if(have.has(role)||!P[role])continue;const{H,V}=P[role],v=fl.v.map((p,k)=>{const a=fl.v[Math.max(0,k-1)],b=fl.v[Math.min(fl.v.length-1,k+1)],[tx,ty]=unit(b.x-a.x,b.y-a.y);return{x:p.x+ty*H,y:p.y-tx*H,z:p.z+V,t:[]};});
    const L={kind:'line',code:ROLECODE[role],grp:'curb',pair:fl.pair||('cb'+(Date.now()%1e6)),v,on:true,q:1,manual:true,id:nid++,info:{},made:true};if(!fl.pair)fl.pair=L.pair;F.push(L);made.push(L);}
  return made;}
/* One curb, one object. The lines that make one curb (flow line, top or back of curb) share a pair and go together: a tap on
   one picks the set and opens the curb wheel right there, a dragged shot moves the partner line's shot with it, and connect,
   fit and the curb code work on the set. "Edit this line alone" on the wheel breaks the link for that line until another
   line is picked, for the times one line needs fixing by itself. */
const K={solo:null,ring:null};
const set=f=>{if(!isCurb(f))return[f];const S=members(f);return S.includes(f)?S:[f].concat(S);};
function linkedSel(f){if(!sel||f===sel||K.solo===sel||!isCurb(sel))return false;if(K.memOf!==sel||K.memN!==F.length){K.memOf=sel;K.memN=F.length;K.mem=new Set(set(sel));}return K.mem.has(f);}
// the partner shot that goes with a dragged shot: the nearest shot of each linked line, within 4 ft
function buddy(f,v){if(K.solo===f||!isCurb(f))return[];const o=[];for(const g of set(f)){if(g===f)continue;let b=null,d=4;for(const w of g.v){const e=Math.hypot(w.x-v.x,w.y-v.y);if(e<d){d=e;b=w;}}if(b)o.push({g,w:b,dx:b.x-v.x,dy:b.y-v.y,dz:b.z-v.z});}return o;}
function follow(B,v){for(const b of B){b.w.x=v.x+b.dx;b.w.y=v.y+b.dy;b.w.z=v.z+b.dz;b.g.edited=true;}}

// put a ring at canvas point p, fixed in the page so no panel can cover it or shift it
function place(e,p){const m=cv.getBoundingClientRect(),X=Math.max(R1+12,Math.min(innerWidth-R1-12,m.left+p[0])),Y=Math.max(R1+12,Math.min(innerHeight-R1-12,m.top+p[1]));e.style.position='fixed';e.style.left=X+'px';e.style.top=Y+'px';e.style.zIndex='60';return[X,Y];}
// touch, pen and mouse: slide to highlight, let go to pick; a plain click also picks, in case a phone sends only that
function hook(e,move,go){let down=false,done=false;const fin=ev=>{if(done)return;done=true;go(ev);};
  e.addEventListener('pointerdown',ev=>{ev.stopPropagation();ev.preventDefault();down=true;try{e.setPointerCapture(ev.pointerId);}catch(_){}move(ev);});
  e.addEventListener('pointermove',ev=>{ev.stopPropagation();move(ev);});
  e.addEventListener('pointerup',ev=>{ev.stopPropagation();if(down)fin(ev);});
  e.addEventListener('pointercancel',()=>{down=false;});
  const born=Date.now();e.addEventListener('click',ev=>{ev.stopPropagation();if(window.PointerEvent||Date.now()-born<450)return;fin(ev);});}
function ringClose(){if(K.ring){K.ring.remove();K.ring=null;}}
// a small ring of actions round the finger; slide or tap onto one and let go; the middle closes it
function ring(p,items,pick,midTxt){ringClose();if(C.el){C.el.remove();C.el=null;}wheel.css();const n=items.length,c=R1+12,pt=(r,a)=>[c+r*Math.cos(a),c+r*Math.sin(a)],wedge=k=>{const a0=-Math.PI/2+(k-.5)*2*Math.PI/n+.03,a1=-Math.PI/2+(k+.5)*2*Math.PI/n-.03,[x0,y0]=pt(R0+4,a0),[x1,y1]=pt(R1,a0),[x2,y2]=pt(R1,a1),[x3,y3]=pt(R0+4,a1),big=a1-a0>Math.PI?1:0;return`M${x0} ${y0}L${x1} ${y1}A${R1} ${R1} 0 ${big} 1 ${x2} ${y2}L${x3} ${y3}A${R0+4} ${R0+4} 0 ${big} 0 ${x0} ${y0}Z`;};
  const g=items.map((it,k)=>{const a=-Math.PI/2+k*2*Math.PI/n,[x,y]=pt((R0+R1)/2+4,a);return`<g class="wg" data-k="${k}"><path d="${wedge(k)}"/><text x="${x}" y="${y-(it[1]?7:0)}">${esc(it[0])}</text>${it[1]?`<text class="nm" x="${x}" y="${y+8}">${esc(it[1])}</text>`:''}</g>`;}).join('');
  const e=document.createElement('div');e.id='cbwh';e.setAttribute('role','menu');e.setAttribute('aria-label','Curb');e.innerHTML=`<svg viewBox="0 0 ${2*c} ${2*c}">${g}<g class="mid"><circle cx="${c}" cy="${c}" r="${R0}"/><text class="nm" x="${c}" y="${c}">${esc(midTxt||'Close')}</text></g></svg>`;
  const X=place(e,p),Y=X[1];X.length=1;
  let cur=-3;const under=ev=>{const r=e.getBoundingClientRect(),dx=ev.clientX-r.left-r.width/2,dy=ev.clientY-r.top-r.height/2,d=Math.hypot(dx,dy);if(d<R0)return -1;if(d>R1+20)return -2;let a=Math.atan2(dy,dx)+Math.PI/2;a=((a%(2*Math.PI))+2*Math.PI)%(2*Math.PI);return Math.round(a/(2*Math.PI/n))%n;},
    hl=k=>{if(k===cur)return;cur=k;for(const q of e.querySelectorAll('.wg'))q.classList.toggle('hi',+q.dataset.k===k);e.querySelector('.mid').classList.toggle('hi',k===-1);};
  const go=ev=>{const k=under(ev);ringClose();if(k>=0)pick(k,p);};hook(e,k=>hl(under(k)),go);
  document.body.appendChild(e);K.ring=e;if(navigator.vibrate)try{navigator.vibrate(12);}catch(_){}}

/* Close round an island, by hand: the same as the finder does, a little looser (ends within 4 ft, or stopping short by up to
   15 ft), on every line of the curb together. Each line is trimmed where its own ends cross and closed. */
function loop(f,tol,gapMax){const v=f.v,n=v.length;if(n<4)return null;const arc=[0];for(let k=1;k<n;k++)arc.push(arc[k-1]+Math.hypot(v[k].x-v[k-1].x,v[k].y-v[k-1].y));const L=arc[n-1];if(L<20)return null;
  let best=null;for(let i=0;i<n&&arc[i]<=.35*L;i++)for(let j=n-1;j>i&&arc[j]>=.65*L;j--){if(arc[j]-arc[i]<.5*L)continue;const d=Math.hypot(v[j].x-v[i].x,v[j].y-v[i].y);if(!best||d<best.d)best={i,j,d};}
  if(!best)return null;let area=0;for(let k=best.i;k<=best.j;k++){const a=v[k],b=v[k===best.j?best.i:k+1];area+=a.x*b.y-b.x*a.y;}if(Math.abs(area)/2<.02*L*L)return null;
  if(best.d<=tol&&(best.i>0||best.j<n-1))return{v:v.slice(best.i,best.d<1?best.j:best.j+1),cut:L-(arc[best.j]-arc[best.i])};
  const gap=Math.hypot(v[n-1].x-v[0].x,v[n-1].y-v[0].y);if(gap<=gapMax)return{v:v.slice(),cut:0};return null;}
function island(f){const S=K.solo===f?[f]:set(f),done=[];snap('Closed the curb round the island');for(const L of S){if(L.closed)continue;const r=loop(L,4,15);if(!r)continue;L.v=r.v;for(const v of L.v)v.t=(v.t||[]).filter(t=>t!=='B'&&t!=='E');L.closed=true;L.edited=true;done.push(L.code+(r.cut>.5?` (${r.cut.toFixed(0)} ft of overlap cut)`:''));}
  K.memOf=null;changed();inspect();note(done.length?`Closed ${done.join(', ')} as closed lines round the island.`:'These curb lines do not come back round to where they start, so there is nothing to close.',!done.length);}
// delete the whole curb (or the one line being edited alone); Undo brings it back
function remove(f){const S=K.solo===f?[f]:set(f);snap(`Deleted ${S.map(q=>q.code).join(', ')}`);kp.bury(S);F=F.filter(q=>!S.includes(q));sel=null;K.solo=null;K.memOf=null;changed();inspect();note(`Deleted ${S.map(q=>q.code).join(', ')}. Undo brings ${S.length>1?'them':'it'} back.`);}
function confirm(p,text,btn,go){if(C.card)C.card.remove();const c=document.createElement('div');c.id='whcard';c.setAttribute('role','dialog');c.innerHTML=`<p>${text}</p><div><button class="go" id="cbok">${esc(btn)}</button><button id="cbno">Cancel</button></div>`;
  const m=cv.getBoundingClientRect(),X=m.left+p[0],Y=m.top+p[1];c.style.position='fixed';c.style.zIndex='60';c.style.left=Math.max(8,Math.min(innerWidth-320,X-150))+'px';c.style.top=Math.max(8,Math.min(innerHeight-150,Y+(Y>innerHeight/2?-170:40)))+'px';document.body.appendChild(c);C.card=c;
  $('cbno').onclick=()=>{c.remove();C.card=null;};$('cbok').onclick=()=>{c.remove();C.card=null;go();};}
const CODES=[['624','6 in. · 24'],['618','6 in. · 18'],['612','6 in. · 12'],['606','6 in. · 6'],['824','8 in. · 24'],['812','8 in. · 12'],['Drop','height from scan'],['More','all codes']];
function codeRing(f,p){K.lastP=p;const L=coded(f),cur=L&&L.curb||'',gut=/^[LR]\d(\d\d)$/.test(cur)?cur.slice(-2):'24';ring(p,CODES,k=>{const c=CODES[k][0];if(c==='More'){if(typeof tab==='function')tab('R');return;}type(f,c==='Drop'?'x'+gut:c);},'Back');}
// a tap that picked a curb line: the wheel opens there, unless the line is being edited alone
function chosen(f,p){K.lastP=p;if(!isCurb(f)){ringClose();if(K.solo&&K.solo!==f)K.solo=null;return;}if(K.solo&&K.solo!==f)K.solo=null;if(K.solo===f)return;
  const S=set(f),items=[['Connect','pick where'],['Curb code',(coded(f)&&coded(f).curb)||'pick type'],['Fit','heights to scan'],['Island','close round'],['Edit alone','this line only'],['Delete',S.length>1&&K.solo!==f?'the whole curb':'this line'],['Panel','all curb tools']];
  ring(p,items,(k,q)=>{if(k===0)aim(f);else if(k===1)codeRing(f,q);else if(k===2)fitSet(f);else if(k===3)island(f);else if(k===5){const D_=K.solo===f?[f]:set(f);confirm(q,`Delete <b>${esc(D_.map(x=>x.code).join(', '))}</b>? Undo brings ${D_.length>1?'them':'it'} back.`,'Delete',()=>remove(f));}else if(k===4){K.solo=f;changed();inspect();note(`Editing this ${f.code} on its own: drag its shots and the partner line stays where it is. Tap another line to link them again.`);}else if(typeof tab==='function')tab('R');},S.length>1?`${S.length} lines`:'Close');}
function fitSet(f){const S=K.solo===f?[f]:set(f);snap('Fitted curb heights to the scan');let left=S.length,tot=0,all=0;for(const L of S)heights(L,0,L.v.length,n=>{tot+=n;all+=L.v.length;L.edited=true;if(--left)return;changed();inspect();note(`${tot} of ${all} shots on ${S.map(q=>q.code).join(' and ')} now take their height from the scan. None moved sideways.`);});}
/* FBK Checker's curb codes (its curb cross-section database, from FieldEdit-Pro): L or R, then the type. L when the street is on
   the right going along the line, R when it is on the left (FBK Checker: L templates offset to the right of travel). The drop
   types 006 to 524 give the curb height in inches first, then the gutter width. Only RBCB and RCFL lines take a curb code. */
const FAM=[['624','624 · 6 in. curb, 24 in. gutter'],['618','618 · 6 in. curb, 18 in. gutter'],['612','612 · 6 in. curb, 12 in. gutter'],['606','606 · 6 in. curb, 6 in. gutter'],['824','824 · 8 in. curb, 24 in. gutter'],['818','818 · 8 in. curb, 18 in. gutter'],['812','812 · 8 in. curb, 12 in. gutter'],['D418','D418'],['PARK','PARK · parking curb'],['D','D'],['DPRK','DPRK'],['x24','Drop, 24 in. gutter (024 to 524)'],['x18','Drop, 18 in. gutter (018 to 518)'],['x12','Drop, 12 in. gutter (012 to 512)'],['x06','Drop, 6 in. gutter (006 to 506)']];
const coded=f=>{if(f.code==='RCFL'||f.code==='RBCB')return f;const S=members(f);return flowOf(S)||S.find(q=>q.code==='RBCB')||null;};
const other=f=>members(f).find(q=>q!==f&&(f.code===FLOW?ROLE[q.code]==='top'||ROLE[q.code]==='back':q.code===FLOW))||null;
// which side the street is on, going along the line: from where its partner line is
function side(f){// which side the street is on, going along f: from where the curb's other lines lie (the back and top away from the street, the flow line and the lip towards it)
  const S=members(f).filter(q=>q!==f);let vote=0;for(const m of S){const r=ROLE[m.code];if(!r)continue;let s=0;for(const v of m.v){const[d,sd]=offTo(v,f.v);if(d<3)s+=sd;}if(!s)continue;
    const toStreet=f.code===FLOW?(r==='edge'?1:-1):(r==='back'?-1:1);vote+=Math.sign(s)*toStreet*(r==='top'||r==='edge'?2:1);}
  if(!vote)return null;return vote>0?'L':'R';}
// how high the curb stands over the flow line, in inches, along the pair
function reveal(f){const m=other(f);if(!m)return null;const fl=f.code==='RCFL'?f:m,tp=f.code==='RCFL'?m:f,d=[];for(const v of fl.v){let q=null,e=1e9;for(const w of tp.v){const h=Math.hypot(w.x-v.x,w.y-v.y);if(h<e){e=h;q=w;}}if(q&&e<4)d.push((q.z-v.z)*12);}if(!d.length)return null;d.sort((a,b)=>a-b);return d[d.length>>1];}
function codeFor(f,fam){const L=coded(f);if(!L)return null;const sd=side(L);if(!sd)return null;if(fam[0]!=='x')return sd+fam;const r=reveal(L);if(r==null)return null;return sd+Math.max(0,Math.min(5,Math.round(r)))+fam.slice(1);}
function type(f,fam){const L=coded(f);if(!L){note('A curb code goes on a back of curb (RBCB) or flow line (RCFL), and this line has neither.',true);return;}const c=codeFor(f,fam);
  if(!c){if(!side(L)&&K.lastP){ring(K.lastP,[['Street','on the right'],['Street','on the left']],k=>{const sd=k?'R':'L',r=reveal(L),cc=fam[0]!=='x'?sd+fam:r==null?null:sd+Math.max(0,Math.min(5,Math.round(r)))+fam.slice(1);if(!cc){note('A drop code needs the top of curb to read its height from.',true);return;}apply(L,cc,fam);},'Back');note('Which side is the street on, going along the line? The app could not tell from the other curb lines.');return;}
    note('A drop code needs the top or back of curb beside the flow line to read the curb height from.',true);return;}
  apply(L,c,fam);}
function apply(L,c,fam){
  snap(`Curb code ${c} on ${L.code}`);L.curb=c;L.edited=true;const fl=flowOf(members(L));if(fl&&fl!==L)fl.curb=c;const made=build(L);K.memOf=null;changed();inspect();if(made.length){note(`Curb code ${c}: added ${made.map(q=>q.code).join(', ')} from FBK Checker's cross section for ${c}, along the flow line. Fit takes their heights from the scan.`);return;}const r=reveal(L);note(`${L.code} gets ${c}: ${c[0]==='L'?'the street is on the right':'the street is on the left'} going along the line${fam[0]==='x'&&r!=null?`, and the curb stands ${r.toFixed(1)} in. over the flow line`:''}.`);}
function inspect_(s,f){if(!isCurb(f))return;const d=document.createElement('div'),L=coded(f),cur=L&&L.curb||'',fam=cur?(FAM.find(([k])=>k[0]!=='x'&&cur.slice(1)===k)||FAM.find(([k])=>k[0]==='x'&&/^[LR]\d\d\d$/.test(cur)&&cur.slice(2)===k.slice(1))||[''])[0]:'',
    opts=`<option value="">${cur?'':'Pick the curb type'}</option>`+FAM.map(([k,t])=>`<option value="${k}" ${k===fam?'selected':''}>${esc(t)}</option>`).join('');
  d.innerHTML=`<h2>Curb</h2>${L?`<label class="mut">Curb code${cur?` <b style="color:var(--go)">${esc(cur)}</b> on ${esc(L.code)}`:''}<select id="cbT">${opts}</select></label><p class="mut">Pick the type; the app puts L or R from which side the street is on, and for a drop the curb height in inches from the scan. It goes on the ${esc(L.code)} line's shots in the export, as FBK Checker reads it.</p>`:''}<div style="display:grid;gap:8px;margin-top:8px"><button id="cbW">Connect: pick where, then the shape</button><button id="cbC">Connect to the next ${esc(f.code)}</button><button id="cbF">Fit heights to the scan</button>${K.solo===f?'<button id="cbL">Link the curb lines again</button>':''}</div><p class="mut">Both keep the line where it is sideways and take only its heights from the scan, so a curb drop shows where the top of curb comes down. Connect also joins the flow line or top of curb that goes with it.</p>`;// right under the item's name, so it is the first thing in the panel and not at the bottom
  d.id='cbX';d.style.cssText='border:2px solid var(--go);border-radius:8px;padding:6px 10px;margin:8px 0';const h=s.querySelector('h2');if(h)h.after(d);else s.appendChild(d);
  if($('cbT'))$('cbT').onchange=e=>{if(e.target.value)type(f,e.target.value);};$('cbC').onclick=()=>connect(f);$('cbW').onclick=()=>aim(f);$('cbF').onclick=()=>fitSet(f);if($('cbL'))$('cbL').onclick=()=>{K.solo=null;changed();inspect();note('The curb lines go together again.');};}
return{chosen,linkedSel,buddy,follow,ringClose,get solo(){return K.solo;},got,inspect:inspect_,connect,fit,partner,codeFor,side,reveal,aim,tap,mark,stop,ways,target,joinBy,get aiming(){return C.f;}};}
