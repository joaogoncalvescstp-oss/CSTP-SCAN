/* What the user did by hand stays: items drawn, items changed, and items deleted. A new search works round them, and they are
   remembered for each scan, so they come back when that scan is opened again. */
function keepTool(){
const mem=new Map(),hand=f=>!f.manual&&!!(f.edited||f.ok||f.forced),own=f=>f.was||f.code,st=f=>ENG.stepOf(own(f)),edge=f=>f.grp==='curb'||f.grp==='wall';
// before a shot is moved: where the search had the item, so that it is not added there a second time
function touch(f){if(!f.manual&&!f.from)f.from=place(f);}
const place=f=>f.kind==='point'?[[f.x,f.y]]:X.path(f).map(p=>[p[0],p[1]]);
/* what stays through a search: everything changed by hand, and the other line of the same curb or wall */
function held(){const H=F.filter(hand),P=new Set(H.map(f=>f.pair).filter(Boolean));return F.filter(f=>!f.manual&&(hand(f)||f.pair&&P.has(f.pair)));}
function bury(L){for(const f of L)if(!f.manual)gone.push({code:own(f),kind:f.kind,grp:f.grp,pair:f.pair||0,p:f.from||place(f)});}
const segs=P=>{const S=[];for(let i=1;i<P.length;i++){const a=P[i-1],b=P[i],l=hyp(b[0]-a[0],b[1]-a[1]);if(l>1e-6)S.push([a[0],a[1],(b[0]-a[0])/l,(b[1]-a[1])/l,l]);}return S;};
// is there a line within d beside this spot that runs the same way
const by=(S,x,y,ux,uy,d)=>S.some(s=>{const a=x-s[0],b=y-s[1];if(Math.abs(ux*s[2]+uy*s[3])<.9)return false;const t=Math.max(0,Math.min(s[4],a*s[2]+b*s[3]));return hyp(a-t*s[2],b-t*s[3])<d;});
const share=(A,S,d)=>{let n=0,m=0;for(const s of A){const k=Math.max(1,Math.round(s[4]));for(let j=0;j<k;j++){const t=s[4]*(j+.5)/k;m+=s[4]/k;if(by(S,s[0]+s[2]*t,s[1]+s[3]*t,s[2],s[3],d))n+=s[4]/k;}}return m?n/m:0;};
const boxOf=P=>{const b=[1e9,1e9,-1e9,-1e9];for(const p of P){b[0]=Math.min(b[0],p[0]);b[1]=Math.min(b[1],p[1]);b[2]=Math.max(b[2],p[0]);b[3]=Math.max(b[3],p[1]);}return b;},meet=(a,b,d)=>a[0]<b[2]+d&&a[2]>b[0]-d&&a[1]<b[3]+d&&a[3]>b[1]-d;
/* the parts of an open line that have nothing of L beside them. A curve is kept or dropped whole */
function rest(f,S,d){const V=f.v,out=[];let run=[],inC=false,cut=false;const close=()=>{if(run.length>1)out.push(run);run=[];},add=(a,b)=>{if(!run.length)run.push(a);run.push(b);},clean=v=>({...v,t:(v.t||[]).filter(t=>t!=='BC'&&t!=='EC')});
  for(let i=0;i<V.length-1;){let j=i+1;if((V[i].t||[]).includes('BC')){while(j<V.length-1&&!(V[j].t||[]).includes('EC'))j++;}
    const P=V.slice(i,j+1),A=segs(j>i+1?X.path({kind:'line',v:P}):P.map(v=>[v.x,v.y]));
    if(j>i+1){if(share(A,S,d)>.5){cut=true;close();}else for(let k=i;k<j;k++)add(V[k],V[k+1]);}
    else if(A.length){const s=A[0],k=Math.max(1,Math.ceil(s[4])),on=[];for(let q=0;q<k;q++){const t=s[4]*(q+.5)/k;on.push(!by(S,s[0]+s[2]*t,s[1]+s[3]*t,s[2],s[3],d));}
      const at=q=>q<=0?V[i]:q>=k?V[j]:{x:V[i].x+(V[j].x-V[i].x)*q/k,y:V[i].y+(V[j].y-V[i].y)*q/k,z:V[i].z+(V[j].z-V[i].z)*q/k,t:[]};
      for(let q=0;q<k;){let e=q;while(e<k&&on[e]===on[q])e++;if(on[q])add(at(q),at(e));else{cut=true;close();}q=e;}}
    i=j;}
  close();if(!cut)return null;const len=R=>{let l=0;for(let i=1;i<R.length;i++)l+=hyp(R[i].x-R[i-1].x,R[i].y-R[i-1].y);return l;};
  return out.map(R=>{let open=false;const v=R.map(q=>({...q,t:[...(q.t||[])]}));/* a curve that lost its start or end becomes straight there */const a=v[0],z=v[v.length-1];a.t=a.t.filter(t=>t!=='EC');z.t=z.t.filter(t=>t!=='BC');return{v,len:len(v)};}).filter(r=>r.len>=10);}
/* new results N, without what the user has already dealt with */
function merge(N){const H=held(),G=gone;let back=0;if(!H.length&&!G.length)return{N,back};
  const near=(f,P,d)=>P.some(p=>hyp(p[0]-f.x,p[1]-f.y)<d),HP=H.filter(f=>f.kind==='point'),GP=G.filter(g=>g.kind==='point');
  const line=(code,grp,step,P,g)=>{const S=segs(P);return{code,grp,step,S,b:boxOf(P),g};},whole=new Map();for(const g of G)if(g.pair){if(!whole.has(g.pair))whole.set(g.pair,new Set());whole.get(g.pair).add(g.code);}
  const L=[];for(const f of H)if(f.kind==='line'){L.push(line(own(f),f.grp,st(f),place(f),0));if(f.from)L.push(line(own(f),f.grp,st(f),f.from,0));}for(const g of G)if(g.kind==='line')L.push(line(g.code,g.grp,ENG.stepOf(g.code),g.p,g.pair&&whole.get(g.pair).size>1?2:1));
  const out=[],pairs=new Map(),D=1.5;let nid=0;
  const hits=f=>{const b=boxOf(place(f)),s=ENG.stepOf(f.code);return L.filter(l=>l.step===s&&meet(b,l.b,D)&&(edge(f)?edge(l)&&(l.g!==1||l.code===f.code):l.code===f.code||l.grp===f.grp));};
  for(const f of N){
    if(f.kind==='point'){const s=ENG.stepOf(f.code);if(HP.some(h=>st(h)===s&&(hyp(h.x-f.x,h.y-f.y)<4||h.from&&near(f,h.from,4))))continue;if(GP.some(g=>ENG.stepOf(g.code)===s&&near(f,g.p,g.grp===f.grp?4:1.5))){back++;continue;}out.push(f);continue;}
    if(f.pair&&edge(f)){if(!pairs.has(f.pair))pairs.set(f.pair,[]);pairs.get(f.pair).push(f);continue;}
    const M=hits(f);if(!M.length){out.push(f);continue;}const S=M.flatMap(l=>l.S);
    if(f.closed||M.some(l=>l.S.length&&f.grp==='building')){const A=segs(place(f)),c=Math.max(share(A,S,D),...M.map(l=>share(l.S,A,D)));if(c>=.5){if(M.some(l=>l.g))back++;}else out.push(f);continue;}
    const R=rest(f,S,D);if(!R){out.push(f);continue;}if(M.some(l=>l.g))back++;for(const r of R)out.push({...f,v:r.v,info:{...f.info,...(f.info&&f.info.len!==undefined?{len:r.len}:{})}});}
  // both lines of a curb or wall are cut at the same places
  for(const[k,P]of pairs){const long=f=>segs(place(f)).reduce((n,s)=>n+s[4],0);if(P.length>2)P.sort((a,b)=>long(b)-long(a));const M=P.map(hits),cutAll=[...new Set(M.flat().filter(l=>l.g!==1))],S=cutAll.flatMap(l=>l.S),W=S.length?P.map(f=>rest(f,S,D)):P.map(()=>null);let T=[P];
    if(W.some(Boolean)){if(cutAll.some(l=>l.g))back++;const Q=P.map((f,i)=>W[i]||[{v:f.v,len:(f.info||{}).len}]),m=r=>r.v[r.v.length>>1];T=[];const used=P.map(()=>new Set());for(const r of Q[0]){const row=[r];for(let i=1;i<P.length;i++){let b=null,bd=15;for(const q of Q[i]){const d=used[i].has(q)?1e9:Math.max(hyp(q.v[0].x-r.v[0].x,q.v[0].y-r.v[0].y),hyp(q.v.at(-1).x-r.v.at(-1).x,q.v.at(-1).y-r.v.at(-1).y));if(d<bd){bd=d;b=q;}}if(b)used[i].add(b);row.push(b);}
        if(P.length<2||row.filter(Boolean).length>1)T.push(row.map((r,i)=>r&&{...P[i],v:r.v,info:{...P[i].info,len:r.len}}).filter(Boolean));}}
    for(const t of T){const id=k+(T.length>1?'.'+ ++nid:'');for(const f of t){f.pair=id;const o=L.filter(l=>l.g===1&&l.code===f.code&&meet(boxOf(place(f)),l.b,D));if(o.length&&share(segs(place(f)),o.flatMap(l=>l.S),D)>.5){back++;continue;}out.push(f);}}}
  return{N:out,back};}
/* pair names are made new for every search, so a kept curb is never tied to a new one */
let runs=0;const fresh=L=>{const k='r'+Date.now().toString(36)+(runs++)+'_';for(const f of L)if(f.pair)f.pair=k+f.pair;return L;};
const plural=(n,a)=>`${n.toLocaleString()} ${a}`,count=()=>{const one=L=>new Set(L.map((f,i)=>f.pair||'i'+i)).size;return{drawn:one(F.filter(f=>f.manual)),changed:one(F.filter(hand)),gone:one(gone)};};
function box(){const c=count(),b=$('keepB');b.hidden=!(c.drawn||c.changed||c.gone);if(b.hidden)return;$('keepT').textContent=`${plural(c.drawn,'drawn')}, ${plural(c.changed,'changed or reviewed')}, ${plural(c.gone,'deleted')}. They stay as you left them when Make topo runs again, and come back when you open this scan again in this browser.`;$('keepD').hidden=!c.gone;$('keepC').hidden=!c.changed;}
$('keepD').onclick=()=>{snap('Let deleted items come back');const n=count().gone;gone=[];changed();note(`The next Make topo may find the ${n===1?'deleted item':n+' deleted items'} again. Undo takes this back.`);};
$('keepC').onclick=()=>{snap('Let changed items be redone');for(const f of F)if(hand(f))for(const k of['edited','ok','forced','from'])delete f[k];changed();inspect();note('The next Make topo will replace the items you changed or reviewed. What you drew stays. Undo takes this back.');};
/* ---- one memory for each scan: the files by name and size, and the coordinate setting */
const keyOf=()=>files.map(f=>f.name+':'+f.size).sort().join('|')+'|'+$('xf').value;
const source=()=>({key:keyOf(),dE:num('dE',0),dN:num('dN',0),dZ:num('dZ',0)});
function pack(){if(!cur)return null;const L=F.filter(f=>f.manual).concat(held());return{at:Date.now(),...cur,org,features:L,gone};}
const empty=r=>!r||!r.features.length&&!r.gone.length;
function stash(){const r=pack();if(r)mem.set(cur.key,structuredClone(r));}
/* moves items to another origin, and by a changed shift */
function move(L,G,C,from,to,s){const x=from.ox-to.ox+(s?s.dE:0),y=from.oy-to.oy+(s?s.dN:0),z=s?s.dZ:0;if(!x&&!y&&!z)return;for(const f of L){const lift=f.outline==='zero'?0:z;for(const v of f.kind==='line'?f.v:[f]){v.x+=x;v.y+=y;v.z+=lift;}if(f.from)f.from=f.from.map(p=>[p[0]+x,p[1]+y]);}for(const g of G)g.p=g.p.map(p=>[p[0]+x,p[1]+y]);for(const k of C||[]){k.p=k.p.map(p=>[p[0]+x,p[1]+y]);k.z+=z;}}
async function recall(){const me=cur;let r=mem.get(me.key);if(!r)try{r=await auto.run('readonly',s=>s.get('edits:'+me.key));}catch(_){}if(cur!==me||empty(r))return 0;r=structuredClone(r);move(r.features,r.gone,null,r.org,org,{dE:me.dE-r.dE,dN:me.dN-r.dN,dZ:me.dZ-r.dZ});
  nid=Math.max(nid,...F.map(f=>f.id||0))+1;for(const f of r.features)f.id=nid++;F=F.concat(r.features);gone=gone.concat(r.gone);const c=count();lists();draw();return[c.drawn&&c.drawn+' drawn',c.changed&&c.changed+' changed',c.gone&&c.gone+' deleted'].filter(Boolean).join(', ');}
/* does the work on the screen lie where the scan is */
function fits(b,o){const P=F.flatMap(f=>f.kind==='line'?f.v.map(v=>[v.x,v.y]):[[f.x,f.y]]);if(!P.length)return true;const a=boxOf(P),x=org.ox-o.ox,y=org.oy-o.oy;return meet([a[0]+x,a[1]+y,a[2]+x,a[3]+y],[b.x0,b.y0,b.x1,b.y1],0);}
return{hand,held,touch,bury,merge,fresh,box,source,pack,empty,stash,recall,move,fits,count};
}
