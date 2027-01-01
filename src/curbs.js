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
    if(rf&&rt){const fl=flowLine.v.slice(rf[0],rf[1]),tp=topLine.v.slice(rt[0],rt[1]),rev=tp.map((p,k)=>fl[k]?p.z-fl[k].z:null).filter(v=>v!=null);if(rev.length){const lo=Math.min(...rev);
      // a curb code on the line: the drop code across the gap, and the curb's own code again after it
      const Lc=coded(flowLine);if(Lc&&Lc.curb&&/^[LR]\d{3}$/.test(Lc.curb)&&lo*12<5.5&&Lc===flowLine){flowLine.v[rf[0]].cc=Lc.curb[0]+Math.max(0,Math.round(lo*12))+Lc.curb.slice(2);flowLine.v[Math.min(flowLine.v.length-1,rf[1])].cc=Lc.curb;}note(`Connected across ${m.d.toFixed(0)} ft. Across the gap the top of curb stands ${lo.toFixed(2)} ft over the flow line at its lowest${lo<.25?': a curb drop':''}; heights there come from the scan, and the lines did not move sideways.`);return;}}
    note(`Connected across ${m.d.toFixed(0)} ft. Heights across the gap come from the scan; the line did not move sideways.`);};
  if(rf)heights(flowLine,rf[0],rf[1],fin);if(rt)heights(topT,rt[0],rt[1],fin);}
function fit(f){snap('Fitted '+f.code+' heights to the scan');heights(f,0,f.v.length,n=>{f.edited=true;changed();inspect();note(`${n} of ${f.v.length} shots on ${f.code} now take their height from the scan. None moved sideways.`);});}
/* FBK Checker's curb codes (its curb cross-section database, from FieldEdit-Pro): L or R, then the type. L when the street is on
   the right going along the line, R when it is on the left (FBK Checker: L templates offset to the right of travel). The drop
   types 006 to 524 give the curb height in inches first, then the gutter width. Only RBCB and RCFL lines take a curb code. */
const FAM=[['624','624 · 6 in. curb, 24 in. gutter'],['618','618 · 6 in. curb, 18 in. gutter'],['612','612 · 6 in. curb, 12 in. gutter'],['606','606 · 6 in. curb, 6 in. gutter'],['824','824 · 8 in. curb, 24 in. gutter'],['818','818 · 8 in. curb, 18 in. gutter'],['812','812 · 8 in. curb, 12 in. gutter'],['D418','D418'],['PARK','PARK · parking curb'],['D','D'],['DPRK','DPRK'],['x24','Drop, 24 in. gutter (024 to 524)'],['x18','Drop, 18 in. gutter (018 to 518)'],['x12','Drop, 12 in. gutter (012 to 512)'],['x06','Drop, 6 in. gutter (006 to 506)']];
const coded=f=>f.code==='RCFL'||f.code==='RBCB'?f:(()=>{const m=mate(f);return m&&(m.code==='RCFL'||m.code==='RBCB')?m:null;})();
// which side the street is on, going along the line: from where its partner line is
function side(f){const m=mate(f);if(!m)return null;let s=0;for(let k=0;k+1<f.v.length;k++){const a=f.v[k],b=f.v[k+1],mx=(a.x+b.x)/2,my=(a.y+b.y)/2;let q=null,d=1e9;for(const v of m.v){const e=Math.hypot(v.x-mx,v.y-my);if(e<d){d=e;q=v;}}if(!q||d>6)continue;s+=Math.sign((b.x-a.x)*(q.y-my)-(b.y-a.y)*(q.x-mx));}
  if(!s)return null;const partnerLeft=s>0;return f.code==='RCFL'?(partnerLeft?'L':'R'):(partnerLeft?'R':'L');}
// how high the curb stands over the flow line, in inches, along the pair
function reveal(f){const m=mate(f);if(!m)return null;const fl=f.code==='RCFL'?f:m,tp=f.code==='RCFL'?m:f,d=[];for(const v of fl.v){let q=null,e=1e9;for(const w of tp.v){const h=Math.hypot(w.x-v.x,w.y-v.y);if(h<e){e=h;q=w;}}if(q&&e<4)d.push((q.z-v.z)*12);}if(!d.length)return null;d.sort((a,b)=>a-b);return d[d.length>>1];}
function codeFor(f,fam){const L=coded(f);if(!L)return null;const sd=side(L);if(!sd)return null;if(fam[0]!=='x')return sd+fam;const r=reveal(L);if(r==null)return null;return sd+Math.max(0,Math.min(5,Math.round(r)))+fam.slice(1);}
function type(f,fam){const L=coded(f);if(!L){note('A curb code goes on a back of curb (RBCB) or flow line (RCFL), and this line has neither.',true);return;}const c=codeFor(f,fam);
  if(!c){note('The app could not tell which side the street is on, or how high the curb stands: it needs the flow line and the top or back of curb as a pair.',true);return;}
  snap(`Curb code ${c} on ${L.code}`);L.curb=c;L.edited=true;changed();inspect();const r=reveal(L);note(`${L.code} gets ${c}: ${c[0]==='L'?'the street is on the right':'the street is on the left'} going along the line${fam[0]==='x'&&r!=null?`, and the curb stands ${r.toFixed(1)} in. over the flow line`:''}.`);}
function inspect_(s,f){if(!isCurb(f))return;const d=document.createElement('div'),L=coded(f),cur=L&&L.curb||'',fam=cur?(FAM.find(([k])=>k[0]!=='x'&&cur.slice(1)===k)||FAM.find(([k])=>k[0]==='x'&&/^[LR]\d\d\d$/.test(cur)&&cur.slice(2)===k.slice(1))||[''])[0]:'',
    opts=`<option value="">${cur?'':'Pick the curb type'}</option>`+FAM.map(([k,t])=>`<option value="${k}" ${k===fam?'selected':''}>${esc(t)}</option>`).join('');
  d.innerHTML=`<h2>Curb</h2>${L?`<label class="mut">Curb code${cur?` <b style="color:var(--go)">${esc(cur)}</b> on ${esc(L.code)}`:''}<select id="cbT">${opts}</select></label><p class="mut">Pick the type; the app puts L or R from which side the street is on, and for a drop the curb height in inches from the scan. It goes on the ${esc(L.code)} line's shots in the export, as FBK Checker reads it.</p>`:''}<div style="display:grid;gap:8px;margin-top:8px"><button id="cbC">Connect to the next ${esc(f.code)}</button><button id="cbF">Fit heights to the scan</button></div><p class="mut">Both keep the line where it is sideways and take only its heights from the scan, so a curb drop shows where the top of curb comes down. Connect also joins the flow line or top of curb that goes with it.</p>`;// right under the item's name, so it is the first thing in the panel and not at the bottom
  d.id='cbX';d.style.cssText='border:2px solid var(--go);border-radius:8px;padding:6px 10px;margin:8px 0';const h=s.querySelector('h2');if(h)h.after(d);else s.appendChild(d);
  if($('cbT'))$('cbT').onchange=e=>{if(e.target.value)type(f,e.target.value);};$('cbC').onclick=()=>connect(f);$('cbF').onclick=()=>fit(f);}
return{got,inspect:inspect_,connect,fit,partner,codeFor,side,reveal};}
