/* Curb tools, under a selected curb line: change the curb type, connect it to the next piece of the same curb across a gap (a
   driveway or a curb drop the finder broke it at), and fit its heights to the scan. The line is never moved sideways: a
   connected top of curb keeps the same horizontal offset from its flow line as on either side of the gap, and only the
   heights are taken from the scan, so a drop shows as the top of curb coming down to the surface there. */
function curbTool(){
const TOP=['RTOC','RGTC','RBTC','RLTC','RRTC','RBCB'],FLOW='RCFL',STEP=2.5,REACH=80,Q=c=>c===FLOW?.2:.8;
let id=0;const wait=new Map();
function zs(pts,q,cb){if(!D||!pts.length){cb(pts.map(()=>null));return;}const k=++id;wait.set(k,cb);send({m:'zs',id:k,pts:pts.map(v=>[v.x,v.y]),q,r:.35});setTimeout(()=>{if(wait.has(k)){wait.delete(k);cb(pts.map(()=>null));}},15000);}
function got(m){const cb=wait.get(m.id);if(!cb)return;wait.delete(m.id);cb(m.z||[]);}
const isCurb=f=>f&&f.kind==='line'&&(f.grp==='curb'||TOP.includes(f.code)||f.code===FLOW),mate=f=>f.pair?F.find(q=>q!==f&&q.pair===f.pair&&q.kind==='line'):null;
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
function heights(line,from,to,done){const pts=line.v.slice(from,to);zs(pts,Q(line.code),z=>{let n=0;pts.forEach((v,k)=>{const w=z[k];if(w!=null&&Math.abs(w-v.z)<3){v.z=w;n++;}});done(n);});}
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
    if(rf&&rt){const fl=flowLine.v.slice(rf[0],rf[1]),tp=topLine.v.slice(rt[0],rt[1]),rev=tp.map((p,k)=>fl[k]?p.z-fl[k].z:null).filter(v=>v!=null);if(rev.length){const lo=Math.min(...rev);note(`Connected across ${m.d.toFixed(0)} ft. Across the gap the top of curb stands ${lo.toFixed(2)} ft over the flow line at its lowest${lo<.25?': a curb drop':''}; heights there come from the scan, and the lines did not move sideways.`);return;}}
    note(`Connected across ${m.d.toFixed(0)} ft. Heights across the gap come from the scan; the line did not move sideways.`);};
  if(rf)heights(flowLine,rf[0],rf[1],fin);if(rt)heights(topT,rt[0],rt[1],fin);}
function fit(f){snap('Fitted '+f.code+' heights to the scan');heights(f,0,f.v.length,n=>{f.edited=true;changed();inspect();note(`${n} of ${f.v.length} shots on ${f.code} now take their height from the scan. None moved sideways.`);});}
function type(f,c){if(c===f.code)return;snap(`${f.code} changed to ${c}`);f.was=f.was||f.code;f.code=c;f.edited=f.forced=f.on=true;changed();inspect();}
function inspect_(s,f){if(!isCurb(f))return;const d=document.createElement('div');const opts=(f.code===FLOW?[FLOW]:TOP).map(c=>`<option value="${c}" ${c===f.code?'selected':''}>${c} · ${esc((STD.codes[c]||{}).n||'')}</option>`).join('');
  d.innerHTML=`<h2>Curb</h2>${f.code===FLOW?'':`<label class="mut">Curb type<select id="cbT">${opts}</select></label>`}<div style="display:grid;gap:8px;margin-top:8px"><button id="cbC">Connect to the next ${esc(f.code)}</button><button id="cbF">Fit heights to the scan</button></div><p class="mut">Both keep the line where it is sideways and take only its heights from the scan, so a curb drop shows where the top of curb comes down. Connect also joins the flow line or top of curb that goes with it.</p>`;s.appendChild(d);
  if($('cbT'))$('cbT').onchange=e=>type(f,e.target.value);$('cbC').onclick=()=>connect(f);$('cbF').onclick=()=>fit(f);}
return{got,inspect:inspect_,connect,fit,partner};}
