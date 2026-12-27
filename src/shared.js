/* What the page and the engine beside AutoCAD both need: the categories, how a new result takes the place of an old one, and what the items
   become in the drawing. */
function CSTPShared(STD,X,ENG){
'use strict';
const hyp=Math.hypot,r4=v=>Math.round(v*1e4)/1e4;
const STEP={buildings:'Buildings and structures',curbs:'Curbs and walls',trees:'Trees, poles and wires',surface:'Pavement, walks and paint',fences:'Fences and plants',slopes:'Slopes, shots and contours'};
/* one category at a time: a whole step, or one kind of item in it. A part runs its step, and takes over only its own codes */
const CAT={'':{name:'Everything'}};{const all=s=>ENG.CODES[s].split(' '),less=(s,...o)=>all(s).filter(c=>!o.flat().includes(c)),add=(s,...P)=>{CAT[s]={name:STEP[s],step:s,has:c=>ENG.stepOf(c)===s};for(const[key,name,codes,on]of P){const k=new Set(codes);CAT[s+':'+key]={name,step:s,sub:true,key,on:on||key,has:c=>k.has(c)};}},sp=t=>t.split(' ');
  const paint=sp('UEL UGAS UTEL WML SANL WIRL RTW'),posts=less('trees',sp('TDTR TCTR UPP ULP UOHE UOHT'));
  add('buildings',['buildings','Buildings and their walls',['BLD']],['structures','Steps, decks, bridges, track, water',less('buildings',['BLD'])]);
  add('curbs',['curbs','Curbs, gutters and ramps',less('curbs',['TTW','TBW'])],['walls','Retaining walls',['TTW','TBW'],'curbs']);
  add('trees',['trees','Trees',['TDTR','TCTR']],['poles','Power and light poles',['UPP','ULP']],['posts','Signs, signals, hydrants, posts',posts],['wires','Overhead lines',['UOHE','UOHT']]);
  add('surface',['surface','Pavement, drives and walks',less('surface',paint)],['marks','Paint marks',paint]);
  add('fences',['fences','Fences and rails',less('fences',sp('THDG TBSH TRL'))],['plants','Hedges, brush and tree lines',sp('THDG TBSH TRL'),'fences']);
  add('slopes',['breaks','Slope and grade breaks',sp('TOP TMS TOE TGB')],['shots','Ground shots',['TGS']],['contours','Contours',[]]);}
const beside=(N,K)=>K.length?N.filter(f=>f.kind!=='point'||!K.some(k=>ENG.stepOf(k.was||k.code)===ENG.stepOf(f.code)&&hyp(k.x-f.x,k.y-f.y)<4)):N;
const isEdge=f=>f.kind==='line'&&(f.grp==='curb'||f.grp==='wall')&&f.code!=='RAMP';
// share of line f that runs within d ft of any of the lines in L
function covered(f,L,d){const b=[1e9,1e9,-1e9,-1e9];for(const v of f.v){b[0]=Math.min(b[0],v.x);b[1]=Math.min(b[1],v.y);b[2]=Math.max(b[2],v.x);b[3]=Math.max(b[3],v.y);}const S=[];for(const o of L){if(o===f)continue;const P=X.path(o);for(let i=1;i<P.length;i++){const p=P[i-1],q=P[i];if(Math.max(p[0],q[0])<b[0]-d||Math.min(p[0],q[0])>b[2]+d||Math.max(p[1],q[1])<b[1]-d||Math.min(p[1],q[1])>b[3]+d)continue;S.push([p[0],p[1],q[0]-p[0],q[1]-p[1]]);}}if(!S.length)return 0;
  let n=0,m=0;const P=X.path(f);for(let i=1;i<P.length;i++){const p=P[i-1],q=P[i],h=hyp(q[0]-p[0],q[1]-p[1]),k=Math.max(1,Math.round(h/2));for(let j=0;j<k;j++){const x=p[0]+(q[0]-p[0])*(j+.5)/k,y=p[1]+(q[1]-p[1])*(j+.5)/k;m+=h/k;if(S.some(s=>{const t=Math.max(0,Math.min(1,((x-s[0])*s[2]+(y-s[1])*s[3])/(s[2]*s[2]+s[3]*s[3]||1)));return hyp(x-s[0]-t*s[2],y-s[1]-t*s[3])<d;}))n+=h/k;}}return m?n/m:0;}
// the user's own curb takes the place of what the search had along it
function dropCovered(list,mine){const L=mine.filter(isEdge),gone=new Set();for(const f of list)if(!f.manual&&!f.traced&&isEdge(f)&&covered(f,L,1.3)>.5)gone.add(f.pair||f);return list.filter(f=>!(isEdge(f)&&!f.manual&&!f.traced&&(gone.has(f)||f.pair&&gone.has(f.pair))));}
// the elevation of the ground g at a spot, or null off its edge
const zOf=(g,x,y)=>{if(!g)return null;const u=(x-g.x0)/g.cs-.5,v=(y-g.y0)/g.cs-.5;if(!(u>=0&&v>=0&&u<g.nx-1&&v<g.ny-1))return null;const i=u|0,j=v|0,a=u-i,b=v-j,o=j*g.nx+i,z=g.v;return z[o]*(1-a)*(1-b)+z[o+1]*a*(1-b)+z[o+g.nx]*(1-a)*b+z[o+g.nx+1]*a*b;};
/* ---------- the codes an item could be ---------- */
const PICK={tree:'TDTR TCTR TSHRB TSTP UPP ULP TSGN TPST UTSL',pole:'UPP ULP UTPP UTSL UTS TSGN TFLG TPST UGP TDTR',ground:'TGS CHK STCB STMH SNMH WHYD WTNH WGV TSGN'};
const LINE=[['curbs','RCFL RBCB RTOC TTW TBW'],['surface','RBIT RCED RWLK RDRC RDRA RMONO TGDN RBCL RWCL'],['buildings','BLD BGCR BDEC BCAN RSTP TPLTR'],['trees','UOHE UOHT'],['fences','TFNC RGR BHR THDG TBSH TRL'],['slopes','TOP TOE TMS TGB']];
const choices=f=>{const s=ENG.stepOf(f.was||f.code),l=f.kind==='line'?(LINE.find(q=>q[0]===s)||LINE[0])[1]:PICK[f.grp]||PICK.pole;return[...new Set([f.code,...(f.was&&f.was!==f.code?[f.was]:[]),...(f.alt||[]),...l.split(' ')])].filter(c=>STD.codes[c]).slice(0,9);};

/* ---------- in the drawing ---------- */
// two 32-bit hashes of the content side by side: the same thing drawn twice is seen as already there
const hash=s=>{let a=0x811c9dc5,b=0x1b873593;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,0x01000193);b=Math.imul(b^c,0x5bd1e995);b^=b>>>13;}return(a>>>0).toString(36)+(b>>>0).toString(36);};
/* everything that is on, as the objects it becomes in the drawing */
function drawing({L,K,org,...o}){const E=org.ox,N=org.oy,I=[],used=new Set(),blk=new Set(),seen=new Map(),fin=v=>v.every(isFinite);const map=new Map(),of=new Map();
  const put=(i,f,extra)=>{const s=JSON.stringify(i)+extra,c=seen.get(s)||0;seen.set(s,c+1);i.h=i.k+hash(s)+(c?'.'+c:'');used.add(i.l);if(i.ll)used.add(i.ll);I.push(i);if(f){map.set(i.h,f.id);const a=of.get(f.id);a?a.push(i.h):of.set(f.id,[i.h]);if(i.k==='L')i.d=f.code;}};
  for(const f of L){if(f.kind!=='line'||f.v.length<2)continue;const P=X.path(f);if(f.closed)P.pop();const p=P.flatMap(q=>[r4(q[0]+E),r4(q[1]+N),r4(q[2])]);if(fin(p))put({k:'L',l:X.layerOf(f),c:!!f.closed,p},f,o.feature?'F':'');}
  for(const p of X.points(L,{start:1})){const pt=p.f.kind==='point';if(!pt&&!o.verts)continue;const c=STD.codes[p.f.code]||{},i={k:'P',l:c.nl||'V-NODE-TOPO-MRKR',x:r4(p.x+E),y:r4(p.y+N),z:r4(p.z),d:p.d};if(!fin([i.x,i.y,i.z]))continue;
    if(!o.cogo){i.ll=c.ll||i.l;i.t=[p.f.grp==='tree'?'':p.z.toFixed(2),p.f.code==='TGS'?'':X.label(p,p.f)].filter(Boolean).join(' ');if(pt&&c.b&&STD.blocks[c.b]){i.b=c.b;blk.add(c.b);}}
    put(i,p.f,o.cogo?'G':'s'+o.scale);}
  for(const k of K||[]){const c=k.p.length>3&&hyp(k.p[0][0]-k.p.at(-1)[0],k.p[0][1]-k.p.at(-1)[1])<1e-6,p=(c?k.p.slice(0,-1):k.p).flatMap(q=>[r4(q[0]+E),r4(q[1]+N)]);if(p.length>3&&fin(p))put({k:'C',l:k.major?'C-SURF-EG-MAJR':'C-SURF-EG-MINR',c,z:r4(k.z),p},null,'');}
  return{map,of,msg:{items:I,layers:[...used].map(n=>{const l=STD.layers[n]||[7,'Continuous',1];return{n,c:l[0],lt:l[1],plot:!!l[2]};}),blocks:[...blk].map(n=>({n,e:STD.blocks[n].map(e=>e[0]==='t'?{t:'t',p:e.slice(1,4).map(Number),s:String(e[4])}:{t:e[0],p:e.slice(1).map(Number)})})),cogo:o.cogo,feature:o.feature,scale:o.scale}};}

/* ground shots for a surface: a coarse grid everywhere, and finer shots only where the ground is not flat between them */
function shots(g,away,org,tol){const z=(i,j)=>g.v[j*g.nx+i],far=6/g.cs,ok=(i,j)=>i>=0&&j>=0&&i<g.nx&&j<g.ny&&(!away||away[j*g.nx+i]<=far)&&isFinite(z(i,j)),o=[],put=(i,j)=>o.push(r4(g.x0+(i+.5)*g.cs+org.ox),r4(g.y0+(j+.5)*g.cs+org.oy),r4(z(i,j)));
  let S=1;while(S*2*g.cs<=26)S*=2;const step=Math.max(1,Math.round(1.5/g.cs));
  for(let j=0;j<g.ny;j+=S)for(let i=0;i<g.nx;i+=S)if(ok(i,j))put(i,j);
  for(let s=S/2;s>=step;s/=2)for(let j=0;j<g.ny;j+=s)for(let i=0;i<g.nx;i+=s){const a=(i/s)%2,b=(j/s)%2;if(!a&&!b||!ok(i,j))continue;
    const C4=a&&b?[[i-s,j-s],[i+s,j-s],[i-s,j+s],[i+s,j+s]]:a?[[i-s,j],[i+s,j]]:[[i,j-s],[i,j+s]];let t=0,n=0;for(const c of C4)if(ok(...c)){t+=z(...c);n++;}if(n<C4.length||Math.abs(t/n-z(i,j))>tol)put(i,j);}
  return o;}
const BREAK=new Set(['curb','wall','surface','slope','water']);
const grpOf=c=>{const s=ENG.stepOf(c);return s==='curbs'?'curb':s==='surface'?'surface':s==='slopes'?'slope':'';};
const breaks=(L,org)=>L.filter(f=>f.kind==='line'&&f.v.length>1&&(BREAK.has(f.grp)||f.manual&&BREAK.has(grpOf(f.code)))).map(f=>X.path(f).flatMap(q=>[r4(q[0]+org.ox),r4(q[1]+org.oy),r4(q[2])]));
return{STEP,CAT,beside,isEdge,covered,dropCovered,zOf,choices,drawing,shots,breaks};
}
if(typeof module!=='undefined')module.exports=CSTPShared;
