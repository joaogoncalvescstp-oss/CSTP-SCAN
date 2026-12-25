// node test/trace.js - clicks on a known street: the traced curb must land on the true face, also where the automatic search finds nothing
const E=require('../src/engine.js')();let s=11;const R=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;},G=()=>Math.sqrt(-2*Math.log(R()+1e-12))*Math.cos(6.28318*R());
const D=+process.env.DENS||12,P=[],add=(x,y,z)=>P.push([x+G()*.02,y+G()*.02,z+G()*.02]);
// A: full 0.5 ft curb with an open driveway and a 30 ft hole (parked truck). B: worn 0.16 ft curb, C: 2 ft wall
const step=(d,h)=>d<=0?0:d<.08?h*d/.08:h+.02*(d-.08);
const gz=(x,y)=>{let z=200+.01*x;{const d=20-y,e=Math.max(0,Math.min(1,Math.max(60-x,x-74)/3));z+=d<=0?0:e*step(d,.5)+(1-e)*Math.min(.52,.04+.045*d);}z+=step(y-160,.16);if(y>195)z+=2;return z;};
for(let i=0;i<260*220*D;i++){const x=R()*260,y=R()*220;if(x>120&&x<150&&y>12&&y<30)continue;add(x,y,gz(x,y));}
const n=P.length,c={n,ox:0,oy:0,x:new Float32Array(n),y:new Float32Array(n),z:new Float32Array(n),I:new Uint16Array(n).fill(500),C:new Uint8Array(n),NR:new Uint8Array(n).fill(1)};P.forEach((p,i)=>{c.x[i]=p[0];c.y[i]=p[1];c.z[i]=p[2];});
const r=E.extract(c,{ground:'filter',trees:false,poles:false,wires:false},()=>{});let bad=0;const ck=(n,ok,t)=>{if(!ok)bad++;console.log((ok?'ok   ':'FAIL ')+n+'  '+t);},of=(F,k)=>F.filter(f=>f.code===k),ex=f=>[Math.min(...f.v.map(v=>v.x)),Math.max(...f.v.map(v=>v.x))].map(v=>+v.toFixed(1));
console.log(n+' points; found on its own:',r.features.filter(f=>['curb','wall'].includes(f.grp)).map(f=>f.code+' '+ex(f)+' h '+f.info.h.toFixed(2)).join(' | '));
const go=(name,pts,o,y,off,h,x0,x1)=>{const t=Date.now(),q=E.trace(c,r.S,{pts,r:3,...o});if(q.error){ck(name,false,q.error);return;}const w=(k,at)=>{const f=of(q.feats,k)[0];return f?Math.max(...f.v.map(v=>Math.abs(v.y-at))):99;},e=ex(q.feats[0]),lo=q.wall?'TBW':'RCFL',hi=q.wall?'TTW':'RBCB',a=w(lo,y-off*(q.wall?.15:.1)),b=w(hi,y+off*(q.wall?.15:.6));
  const f=of(q.feats,lo)[0],zz=Math.max(...f.v.map(v=>Math.abs(v.z-(200+.01*v.x+(name.includes('wall')?gz(100,190)-201:0)))));
  ck(name,a<(D>5?.2:.35)&&b<(D>5?.2:.35)&&Math.abs(q.h-h)<.07&&Math.abs(e[0]-x0)<6&&Math.abs(e[1]-x1)<6&&zz<.15,`${lo} off ${a.toFixed(2)}, ${hi} off ${b.toFixed(2)}, z off ${zz.toFixed(2)}, face ${q.h.toFixed(2)}, x ${e}, gap ${q.gap}, ${q.feats.map(f=>f.code)}, ${Date.now()-t} ms`);return q;};
go('one click, over driveway and hole',[[30,21.5]],{},20,-1,.5,0,258);go('one click on the worn curb',[[100,161]],{},160,1,.16,0,260);
go('two clicks, no further',[[40,20],[200,19]],{past:false},20,-1,.5,40,200);go('two clicks across the hole only',[[110,21],[160,19]],{past:false},20,-1,.5,110,160);go('clicks in reverse',[[200,160],[50,161]],{past:false},160,1,.16,50,200);go('one click on a wall',[[100,195]],{},195,1,2,0,260);
const m=E.trace(c,r.S,{pts:[[100,60]],r:3});ck('flat ground says so',!!m.error,m.error||'');
const t=Date.now(),q=E.more(c,r.S,{h:.16},()=>{}),w=of(q.feats,'RCFL'),W=w.filter(f=>f.v.every(v=>Math.abs(v.y-159.9)<.3)).reduce((s,f)=>s+f.info.len,0);ck('more like the worn curb',W>220&&w.filter(f=>!f.v.every(v=>Math.abs(v.y-160)<1||Math.abs(v.y-20)<1)).reduce((s,f)=>s+f.info.len,0)<40,`${W.toFixed(0)} ft found, ${w.map(f=>ex(f)+' y '+f.v[0].y.toFixed(1)+' h '+f.info.h.toFixed(2)+' q '+f.q.toFixed(2)).join('; ')}, ${Date.now()-t} ms`);
console.log(bad?bad+' checks failed':'all checks passed');process.exitCode=bad?1:0;
