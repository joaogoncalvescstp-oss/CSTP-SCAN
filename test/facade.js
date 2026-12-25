// Street-level scan: three walls of a building, no roof. Must give three BLD lines and nothing else.
const E=require('../src/engine.js')();let q=5;const R=()=>{q=(q+0x6D2B79F5)|0;let t=Math.imul(q^(q>>>15),1|q);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;},A=[],n=()=>(R()+R()+R()-1.5)*.03,add=(x,y,z)=>A.push([x+n(),y+n(),z+n()]);
for(let i=0;i<120*100*16;i++){const x=R()*120,y=R()*100;if(x>30&&x<90&&y>40&&y<70)continue;add(x,y,900);}for(let i=0;i<90000;i++){const z=900+R()*20;R()<.5?add(30+R()*60,40,z):R()<.5?add(30,40+R()*30,z):add(90,40+R()*30,z);}
const N=A.length,c={n:N,ox:0,oy:0,x:Float32Array.from(A,p=>p[0]),y:Float32Array.from(A,p=>p[1]),z:Float32Array.from(A,p=>p[2]),C:new Uint8Array(N),NR:new Uint8Array(N).fill(1)};
const F=E.extract(c,{}).features.filter(f=>f.on&&f.code!=='TGS'),bad=F.filter(f=>f.code!=='BLD').map(f=>f.code),off=Math.max(...F.filter(f=>f.v).flatMap(f=>f.v).map(v=>Math.min(Math.abs(v.y-40),Math.abs(v.x-30),Math.abs(v.x-90)))),ok=!bad.length&&F.length===3&&off<.1;
console.log(ok?'ok  ':'FAIL','walls',F.length,'false',bad.join(' ')||'none','worst offset',off.toFixed(3),'ft');process.exit(ok?0:1);
