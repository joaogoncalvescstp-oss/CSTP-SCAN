/* What sticks up from the ground: follows each thing from its foot upward, measures its shape, and names it from that.
   Needs a dense scan. Every item says why it got its code and what else it could be. */
function CSTPStand(H_){
'use strict';
const{Index,Grid,components,med,quant}=H_,hyp=Math.hypot;
const ALT={UPED:'TPST TSGN USLPD UPD',UEBX:'UBX UTBX UPD UFBX',UBX:'UEBX UTBX UPD UFBX',TSGN:'TPST UPED MAIL UTS',TPST:'TSGN UPED TFEN TSTP',WHYD:'TPST UPD WTNH UBX',UPD:'UBX WHYD TPST UTPD',MAIL:'TSGN UBX TPST',UTS:'UTSL USLPD ULP TSGN',UTSL:'UTS ULP UPP',USLPD:'UTS TSGN UPED ULP',ULP:'ULS UTSL UPP TFLG',UPP:'ULP UTPP UTSL UGP',TFLG:'ULP UPP UGP TPST'};
function measure(c,hg,L,x0,y0){const n=L.length,h=new Float32Array(n),dx=new Float32Array(n),dy=new Float32Array(n),d=new Float32Array(n);for(let i=0;i<n;i++){h[i]=hg[L[i]];dx[i]=c.x[L[i]]-x0;dy[i]=c.y[L[i]]-y0;d[i]=hyp(dx[i],dy[i]);}
  const m={n,h:quant(h,.998)},pick=f=>{const o=[];for(let i=0;i<n;i++)if(f(i))o.push(i);return o;},dist=(o,q)=>o.length>3?quant(o.map(i=>d[i]),q):0;
  // how wide it is at each foot of height
  const nb=Math.max(1,Math.ceil(m.h)),lev=Array.from({length:nb},()=>[]);for(let i=0;i<n;i++)lev[Math.min(nb-1,Math.max(0,h[i]|0))].push(d[i]);const w=lev.map(a=>a.length>3?quant(a,.9):0);
  let f=0;for(let k=1;k<nb;k++)if(lev[k].length)f++;m.cover=nb>1?f/(nb-1):1;m.stem=med(w.slice(1,Math.max(2,Math.min(nb,Math.ceil(m.h*.45)))).filter(v=>v>0))||w[0];m.w=w;m.reach=quant(d,.985);
  // crown: points well out from the stem, on most sides, through some depth
  const far=pick(i=>d[i]>2&&h[i]>2),sec=new Set(far.map(i=>Math.floor((Math.atan2(dy[i],dx[i])+Math.PI)/(Math.PI/6))%12)),fz=far.map(i=>h[i]);m.sides=sec.size;m.crown=far.length>.12*n&&sec.size>=7&&quant(fz,.9)-quant(fz,.1)>1.5;
  // flat panel: thin one way, wide the other
  const up=pick(i=>h[i]>Math.min(3.2,.45*m.h));let a=0,b=0,e=0,mx=0,my=0;for(const i of up){mx+=dx[i]/up.length;my+=dy[i]/up.length;}for(const i of up){const u=dx[i]-mx,v=dy[i]-my;a+=u*u;b+=v*v;e+=u*v;}const th=.5*Math.atan2(2*e,a-b),ux=Math.cos(th),uy=Math.sin(th),U=up.map(i=>(dx[i]-mx)*ux+(dy[i]-my)*uy),V=up.map(i=>(dy[i]-my)*ux-(dx[i]-mx)*uy);
  m.wide=up.length>8?quant(U,.97)-quant(U,.03):0;m.thick=up.length>8?quant(V,.95)-quant(V,.05):0;const wing=up.filter((i,k)=>Math.abs(U[k])>Math.max(.28,.3*m.wide));m.tall=wing.length>6?quant(wing.map(i=>h[i]),.95)-quant(wing.map(i=>h[i]),.05):0;m.wingAt=wing.length>6?med(wing.map(i=>h[i])):0;m.wings=wing.length/Math.max(1,up.length);
  // arm: points far from the stem high up, along one line
  const hi=pick(i=>d[i]>2.6&&h[i]>Math.max(9,.35*m.h));m.arm=0;m.heads=0;m.both=false;m.lamp=false;if(hi.length>8){let A=0,B=0,C=0;for(const i of hi){A+=dx[i]*dx[i];B+=dy[i]*dy[i];C+=dx[i]*dy[i];}const t=.5*Math.atan2(2*C,A-B),p=Math.cos(t),q=Math.sin(t),on=hi.filter(i=>Math.abs(dy[i]*p-dx[i]*q)<1.6);
    if(on.length>.7*hi.length){const s=on.map(i=>dx[i]*p+dy[i]*q),pos=s.filter(v=>v>0),neg=s.filter(v=>v<0),r=(v,g)=>v.length>5?Math.abs(quant(v,g)):0,R=r(pos,.98),N=r(neg,.02);m.arm=Math.max(R,N);m.both=Math.min(R,N)>.45*m.arm;const sg=R>=N?1:-1,bin=new Map();on.forEach((i,k)=>{const v=s[k]*sg;if(v>4){const z=Math.floor(v/1.2);bin.has(z)?bin.get(z).push(h[i]):bin.set(z,[h[i]]);}});
      // the arm itself is thin; signal heads hang from it or stand on it
      const zs=[...bin.values()].filter(v=>v.length>3).map(v=>[quant(v,.04),quant(v,.96)]),mid=med([...bin.values()].flat());m.armZ=mid||med(on.map(i=>h[i]));let run=0;for(const[,v]of[...bin].sort((a,b)=>a[0]-b[0])){if(v.length>5){const lowv=v.filter(z=>z<m.armZ+3.2);const t=lowv.length>5?quant(lowv,.96)-quant(lowv,.04):0;if(t>1.9&&t<6.5){if(!run)m.heads++;run=1;continue;}}run=0;}
      m.lamp=on.filter(i=>h[i]>m.armZ+4).length>5&&m.h>m.armZ+4;m.armN=zs.length;}}
  // a box or globe near the stem in the upper part
  const st=Math.max(.12,m.stem),out=pick(i=>d[i]>st+.28&&d[i]<=2.6&&h[i]>.5*m.h);m.bulge=out.length>Math.max(6,.03*n)?dist(out,.9):0;m.bulgeZ=m.bulge?quant(out.map(i=>h[i]),.95)-quant(out.map(i=>h[i]),.05):0;m.bulgeAt=m.bulge?med(out.map(i=>h[i])):0;
  // the top of a post against its middle: a lantern is wider, a flag pole is not
  {const a=w.slice(-3).filter(v=>v>0),b=w.slice(Math.floor(nb*.4),Math.ceil(nb*.72)).filter(v=>v>0);m.head=a.length?Math.max(...a):0;m.mid=b.length?med(b):m.stem;}
  // a push button post: a wide foot, a thin shaft, and the button box from 3 to 4 1/2 ft up on one side
  if(m.h>4.1&&m.h<6.2){const c0=pick(i=>h[i]>=1.3&&h[i]<2.9),X=c0.length?med(c0.map(i=>dx[i])):0,Y=c0.length?med(c0.map(i=>dy[i])):0,q=(a,b)=>{const o=pick(i=>h[i]>=a&&h[i]<b);return o.length>3?quant(o.map(i=>hyp(dx[i]-X,dy[i]-Y)),.9):0;};m.foot=q(.35,.85);m.foot2=q(.62,.85);m.shaft=q(1.3,2.9);const o=pick(i=>h[i]>=3.2&&h[i]<4.4),e=o.filter(i=>hyp(dx[i]-X,dy[i]-Y)>m.shaft+.05).length;m.button=e>3?e/o.length:0;}
  // a cabinet: upright sides at right angles, the same from bottom to top
  if(m.h>2.9&&m.h<6.6&&m.reach>.75&&m.reach<2.4)m.box=cabinet(dx,dy,h,m.h);
  return m;}
function cabinet(dx,dy,h,H){const I=[];for(let i=0;i<h.length;i++)if(h[i]>.5&&h[i]<H-.2)I.push(i);if(I.length<40)return null;let best=null;for(let k=0;k<30;k++){const t=k*Math.PI/60,p=Math.cos(t),q=Math.sin(t),U=I.map(i=>dx[i]*p+dy[i]*q),V=I.map(i=>dy[i]*p-dx[i]*q),a=quant(U,.015),b=quant(U,.985),c=quant(V,.015),d=quant(V,.985);let on=0;const sides=[0,0,0,0],lo=[0,0,0,0];for(let j=0;j<I.length;j++){const e=[Math.abs(U[j]-a),Math.abs(U[j]-b),Math.abs(V[j]-c),Math.abs(V[j]-d)];let s=0;for(let z=1;z<4;z++)if(e[z]<e[s])s=z;if(e[s]<.11){on++;sides[s]++;if(h[I[j]]<H/2)lo[s]++;}}const f=on/I.length;if(!best||f>best.f)best={f,l:Math.max(b-a,d-c),w:Math.min(b-a,d-c),sides,lo};}
  // two sides at a corner, each seen low and high
  const ok=s=>best.sides[s]>.12*I.length&&best.lo[s]>.2*best.sides[s]&&best.lo[s]<.8*best.sides[s];return best.f>.8&&(ok(0)||ok(1))&&(ok(2)||ok(3))?best:null;}
/* sizes from the Saint Paul standard plates: 5011 lighting cabinet, 5056 to 5059 lantern lights, 5060 to 5062 street lights, 5301 push button post */
/* the code that fits the shape, how sure, and why. null: not one of these */
function name(m){const ft=v=>v.toFixed(v<10?1:0)+' ft',r=(code,q,why)=>({code,q,why});if(m.crown)return r('TREE',0,'');
  if(m.box&&m.box.w>1&&m.box.w<3&&m.box.l>1.2&&m.box.l<4.2){const{l,w}=m.box,z=`A box ${ft(l)} by ${ft(w)}, ${ft(m.h)} tall`;return Math.abs(l-2)<.25&&Math.abs(w-1.5)<.25&&Math.abs(m.h-4.3)<.4?r('UEBX',.7,z+': the size of the city street lighting cabinet'):r('UBX',.5,z);}
  if(m.h<4){if(m.h<1.7||m.stem>1.15)return null;const w=m.w.slice(0,Math.max(1,Math.floor(m.h))).filter(v=>v>0),ra=Math.max(...w)/Math.max(.05,Math.min(...w));
    if(m.reach>1.5)return null;if(m.stem<.4&&Math.max(...w)<.42)return r('TPST',.6,'A plain post '+ft(m.h)+' tall');if(m.h>1.9&&m.h<3.7&&ra>1.28&&Math.max(...w)>.42&&Math.max(...w)<1)return r('WHYD',.6,'Short and stout, '+ft(m.h)+' tall, wider part way up like a hydrant');if(m.bulge&&m.h>3&&m.stem<.4)return r('MAIL',.45,'A box on a short post');if(ra<1.28&&m.h>1.9&&Math.max(...w)>=.42)return r('UPD',.4,'A box '+ft(m.h)+' tall with straight sides');return null;}
  if(m.stem>1.3)return null;
  if(m.button&&m.reach<1.1&&m.shaft<.36&&m.foot>m.shaft+.2&&m.button>.13)return r('UPED',.6,'A thin post '+ft(m.h)+' tall on a wide base, with a small box about 3 1/2 ft up');
  if(m.h>=12&&m.arm>=3){if(m.heads&&m.arm>6&&!m.both)return m.lamp?r('UTSL',.8,`An arm ${ft(m.arm)} long with ${m.heads} signal head${m.heads>1?'s':''} or signs on it, and a light above`):r('UTS',.8,`An arm ${ft(m.arm)} long with ${m.heads} signal head${m.heads>1?'s':''} or signs on it`);
    if(m.both&&!m.heads&&m.arm>5.5&&m.arm<8&&m.h-m.armZ<1.1&&m.h<36)return r('ULP',.65,`Two arms of ${ft(m.arm)} at the very top, like the city twin street light. A power pole stands up past its crossarm`);if(m.both&&m.arm<8&&m.h>24)return m.h-m.armZ<9?r('UPP',.65,'A crossarm near the top'):r('UPP',.45,'Arms on both sides');if(m.arm>17&&m.armZ<25&&!m.lamp)return r('UTS',.45,`An arm ${ft(m.arm)} long, but no clear signal heads`);
    // street light arms on the plates are 6 ft; one 15 ft or longer is a signal mast arm whose heads the scan missed
    if(m.arm>=15&&!m.both)return m.lamp?r('UTSL',.45,`An arm ${ft(m.arm)} long, too long for a light arm, and a light above: a signal mast arm whose heads the scan did not show`):r('UTS',.45,`An arm ${ft(m.arm)} long, too long for a light arm: a signal mast arm whose heads the scan did not show`);
    return r('ULP',.75,`An arm ${ft(m.arm)} long near the top with no signal heads`);}
  if(m.h<16&&m.wide>.7&&m.wide<9&&m.thick<Math.max(.42,.24*m.wide)&&m.tall>.6&&m.wings>.12&&m.stem<.36*m.wide)return r('TSGN',m.thick<.3?.85:.65,`A flat panel ${ft(m.wide)} wide, centred ${ft(m.wingAt)} up`);
  if(m.h<5.4&&m.bulge&&m.bulgeAt>.55*m.h&&m.reach<2.2)return r('MAIL',.55,'A box on a post, '+ft(m.h)+' tall');
  if(m.reach>3.2)return null;
  if(m.bulge&&m.bulgeAt>6){if(m.h<18&&m.bulgeZ>2.5)return r('UTS',.6,'A tall box beside or on a post, '+ft(m.bulgeZ)+' high');if(m.h<12.5&&m.bulgeZ>.8&&m.h-m.bulgeAt<3)return r('USLPD',.45,'A small box near the top of a post '+ft(m.h)+' tall');if(m.h>=10)return r('ULP',.6,'A lamp at the top of a pole '+ft(m.h)+' tall');}
  if(m.h>10&&m.h<21&&m.reach<1.8&&m.head>.42&&m.head>1.6*m.mid&&m.mid<.5)return r('ULP',.7,'A lantern or globe on a post '+ft(m.h)+' tall');
  if(m.reach<1.1&&m.thick<1.1){
    // seen from one side, a thin post's middle is guessed short of its axis and it reads wider than it is: how wide it is across tells
    const thin=m.wide>0&&m.wide<.6&&m.thick<.4;if(m.h<14&&m.stem>.45&&!thin)return null;
    // plate 5301: a 4 in. post about 5 ft tall on a square pedestal base. With the button on the far side it reads as a post
    if(m.h>4.1&&m.h<6.3&&(thin||m.shaft<.36)&&m.foot>Math.max(.45,m.shaft+.2)&&m.foot2>Math.max(.4,m.shaft+.15))return r('TPST',.6,'A plain post '+ft(m.h)+' tall on a wide base, the size of the city push button post (plate 5301)');
    if(m.h<14)return r('TPST',.6,'A plain post '+ft(m.h)+' tall');if(m.h>18&&m.stem<.5)return r('TFLG',.45,'A bare thin pole '+ft(m.h)+' tall: no arm, lamp or wires');return r('ULP',.4,'A bare pole '+ft(m.h)+' tall');}
  return null;}
function find(c,b,S,W,say){if(S.dens<4)return[];say('Looking at the shape of what sticks up');const hg=S.hg,wire=new Uint8Array(c.n),ids=[];for(const p of W.o)wire[p]=1;for(const i of S.up)if(hg[i]>.35&&hg[i]<110&&!S.roof[i]&&!(S.lab&&S.lab(i))&&!(S.bldg&&S.bldg(c.x[i],c.y[i],hg[i])===1)&&!(S.nb&&S.nb.at(c.x[i],c.y[i])<1.2))ids.push(i);if(ids.length<30)return[];
  // feet: small patches with points one above another in the first three feet
  const g=new Grid(b,.5),bin=new Uint8Array(g.v.length);if(g.v.length>40e6)return[];for(const i of ids)if(hg[i]<3.5)bin[g.k(c.x[i],c.y[i])]|=1<<Math.min(5,(hg[i]-.35)/.5|0);const m=new Uint8Array(bin.length);for(let k=0;k<bin.length;k++){let v=0;for(let e=bin[k];e;e&=e-1)v++;m[k]=v>=2?1:0;}
  const V=.8,near=new Index(c,b,1.6,ids),seen=new Uint32Array(c.n),out=[];let mark=0;
  for(const comp of components(m,g.nx,g.ny).out){if(comp.length>30)continue;let x=0,y=0;for(const k of comp){x+=g.cx(k%g.nx)/comp.length;y+=g.cy((k/g.nx)|0)/comp.length;}
    // settle on the middle of the stem between 1 and 3 ft up
    for(let t=0;t<3;t++){const a=[];near.each(x,y,1.3,p=>{if(hg[p]>.5&&hg[p]<3)a.push(p);});if(a.length<6)break;const X=a.map(p=>c.x[p]),Y=a.map(p=>c.y[p]);x=(quant(X,.05)+quant(X,.95))/2;y=(quant(Y,.05)+quant(Y,.95))/2;}
    if(out.some(o=>hyp(o.x-x,o.y-y)<1.8))continue;let ring=0,core=0;near.each(x,y,3,(p,d)=>{if(hg[p]<3&&hg[p]>.6)d>2.6?ring++:core++;});if(core<8||ring>.35*core)continue;
    // everything joined to it, going from point to point
    // a signal arm and a wire look alike up close; one that runs on past 46 ft is a wire, and then the wires are left out
    let L,big,far;for(const cut of[false,true]){mark++;L=[];big=far=false;const q=[];near.each(x,y,1.3,p=>{if(hg[p]<3&&seen[p]!==mark){seen[p]=mark;q.push(p);}});while(q.length){const p=q.pop();L.push(p);if(L.length>60000){big=true;break;}near.each(c.x[p],c.y[p],V*1.45,k=>{if(seen[k]===mark||cut&&wire[k]||Math.abs(hg[k]-hg[p])>V*1.7)return;if(hyp(c.x[k]-x,c.y[k]-y)>46){far=true;return;}seen[k]=mark;q.push(k);});}if(!far)break;}
    if(big||L.length<18)continue;const s=measure(c,hg,L,x,y);if(s.h>8&&s.cover<.6||s.h<=8&&s.cover<.75)continue;if(S.part&&s.h>5&&S.part(x,y))continue;const r=name(s);if(!r)continue;if(r.code==='TREE')continue;
    // too few points to trust a shape
    const q0=r.q*Math.min(1,.55+L.length/260);out.push({x,y,H:s.h,L,code:r.code,q:q0,why:r.why,alt:ALT[r.code].split(' '),shape:[s.h,s.stem,Math.min(s.reach,30),s.thick,s.arm,s.wide,s.heads,s.button||0,s.foot||0,s.shaft||0,s.foot2||0].map(v=>+v.toFixed(2))});}
  return out;}
return{find,ALT};
}
if(typeof module!=='undefined')module.exports=CSTPStand;
