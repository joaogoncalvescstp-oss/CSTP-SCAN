// node test/castings.js  - a made street with manhole covers, drain grates and things that look a little like them. DENS=points per sq ft, SEED=n
// node test/castings.js part.bin marks.json  - a piece of a real marked scan (see tools/castings.py): how many covers and drains are found
const fs=require('fs'),E=require('../src/engine.js')();let s=+process.env.SEED||3;const R=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;},G=()=>Math.sqrt(-2*Math.log(R()+1e-12))*Math.cos(6.28318*R()),U=(a,b)=>a+R()*(b-a),hyp=Math.hypot;
let c,T,least=null;
if(process.argv[2]){const B=fs.readFileSync(process.argv[2]),n=B.readInt32LE(0),A=B.buffer.slice(B.byteOffset,B.byteOffset+B.length),f=k=>new Float32Array(A,4+4*n*k,n),M=JSON.parse(fs.readFileSync(process.argv[3]));c={n,x:f(0),y:f(1),z:f(2),I:f(3)};T=[...M[35].map(p=>({k:'UMH',x:p[0],y:p[1],w:Math.max(p[2],p[3])})),...M[36].map(p=>({k:'STCB',x:p[0],y:p[1],w:Math.max(p[2],p[3])}))].filter(t=>t.w<4.2);}
else{const D=+process.env.DENS||40,W=300,H=60,P=[];T=[];
  for(let k=0;k<12;k++)T.push({k:'UMH',x:18+k*24+U(-3,3),y:U(20,40),r:U(.99,1.08),how:k%4});for(let k=0;k<8;k++)T.push({k:'STCB',x:26+k*35+U(-3,3),y:k%2?47.9:12.1,l:2.94,d:1.48});
  const O=[];for(let k=0;k<10;k++)O.push({how:['oil','oil','patch','square'][k%4],x:30+k*27,y:U(16,44),r:U(.5,1.9),a:U(0,3)});
  const clear=o=>T.every(t=>hyp(t.x-o.x,t.y-o.y)>5),bad=O.filter(clear),paint=(x,y)=>Math.abs(y-30)<.17&&x%40<10||x>140&&x<152&&y>14&&y<46&&y%4<2||Math.abs(x-136)<.5&&y<30;
  for(let i=0;i<W*H*D;i++){let x=R()*W,y=R()*H,z=100+.01*x-.02*Math.abs(y-30),I=2400,road=y>11.3&&y<48.7;if(!road){z+=.5;I=3000;}else if(y<13.3||y>46.7)I=2900;let e=.07;if(road&&paint(x,y)){I=3600;e=.04;}
    if(road){for(const o of bad){const d=hyp(x-o.x,y-o.y);if(o.how==='oil'&&d<o.r*(1+.3*Math.sin(3*Math.atan2(y-o.y,x-o.x)+o.a)))I*=.85+.15*d/o.r/1.3;else if(o.how==='patch'&&Math.abs(x-o.x)<4&&Math.abs(y-o.y)<2.5)I*=.86;else if(o.how==='square'&&Math.abs(x-o.x)<.25&&Math.abs(y-o.y)<.25)I*=.6;}
      let gone=false;for(const t of T){const u=x-t.x,v=y-t.y;if(t.k==='UMH'){const d=hyp(u,v);if(d>t.r+.12)continue;if(d>t.r){z-=.03;I*=.7;continue;}e=.17;I=t.how===3?2900:1900+(Math.sin(u*14)*Math.sin(v*14)>.3?500:0)+(t.how===1&&d>t.r-.2?700:0);z+=G()*.012;if(R()<.12)gone=true;}
        else if(Math.abs(u)<t.l/2&&Math.abs(v)<t.d/2){const slot=((u+20)%.29)<.15&&Math.abs(Math.abs(v)-.37)<.27;I=2000;e=.14;if(slot){if(R()<.55)gone=true;z-=U(.15,1.2);I=1700;}}}if(gone)continue;}
    P.push(x,y,z+G()*.012,I*(1+G()*e));}
  const n=P.length/4,f=k=>Float32Array.from({length:n},(_,i)=>P[4*i+k]);c={n,x:f(0),y:f(1),z:f(2),I:f(3)};least={UMH:.7,STCB:.25};}
Object.assign(c,{ox:0,oy:0,C:new Uint8Array(c.n),NR:new Uint8Array(c.n).fill(1)});if(process.argv[2])c.C.fill(2);
const t0=Date.now(),r=E.extract(c,{step:'surface',buildings:false},()=>{}),L=r.features.filter(f=>f.grp==='casting');let bad=0;
for(const k of['UMH','STCB']){const w=T.filter(t=>t.k===k),F=L.filter(f=>f.code===k),line=F0=>{const used=new Set();let no=0,off=[];for(const f of F0){let d=9,j=-1;w.forEach((t,i)=>{const e=hyp(t.x-f.x,t.y-f.y);if(e<d){d=e;j=i;}});if(d<1.6){used.add(j);off.push(d);}else if(d>3)no++;}off.sort((a,b)=>a-b);return{hit:used.size,no,off:off[off.length*.9|0]};},a=line(F.filter(f=>f.on)),b=line(F);
  console.log(`${k}: ${a.hit} of ${w.length} found, ${a.no} wrong, 90% within ${(a.off||0).toFixed(2)} ft; with the weak ones ${b.hit} found, ${b.no} wrong`);if(least&&(a.hit<least[k]*w.length||a.no>4))bad++;}
console.log(r.stats.gdens.toFixed(0)+' points per sq ft, '+r.note.join(' ')+' '+(Date.now()-t0)+' ms');if(least){console.log(bad?'FAIL':'all checks passed');process.exitCode=bad?1:0;}
