// Dense simulated scan with known positions: measures how far each extracted feature is from the truth.
const E=require('../src/engine.js')();let s=7;const R=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;},G=()=>Math.sqrt(-2*Math.log(R()+1e-12))*Math.cos(6.28318*R());
const P=[],NOISE=.02,add=(x,y,z)=>P.push([x+G()*NOISE,y+G()*NOISE,z+G()*NOISE]);
const face=(x,y)=>{if(y<0)return-20-y;if(x<=80)return y>40?Math.min(y-20,100-x):y-20;if(y>=40)return 100-x;return 20-Math.hypot(x-80,y-40);};      // + = behind the curb
const WALL=y=>y>=95;
const gz=(x,y)=>{const d=face(x,y);let z=200+.01*x;if(d<=0){const a=-d;z+=a<2?.06*a:.12+.02*(Math.min(a,20)-2);}else z+=(d<.08?.5*d/.08:.5+.02*(d-.08));if(y>0&&x<95&&WALL(y))z+=3;return z;};
const T={bld:[[20,50],[60,50],[60,80],[45,80],[45,70],[20,70]],trees:[[10,30,8],[40,32,12],[70,34,16]],poles:[[5,-26],[95,-26],[185,-26]],light:[[140,-27]]};
const inB=(x,y)=>x>20&&x<60&&y>50&&y<(x>45?80:70);
const D=+process.env.DENS||16;
for(let i=0;i<200*165*D;i++){const x=R()*200,y=-45+R()*165;if(inB(x,y)){if(R()<.5)add(x,y,gz(20,50)+18+.3*Math.min(y-50,80-y));continue;}add(x,y,gz(x,y));}
for(let x=0;x<95;x+=.12)for(let h=.1;h<3;h+=.15)add(x,95,gz(x,94)+h);                                       // wall face
T.trees.forEach(([x,y,d])=>{const g=gz(x,y),r=d/24;for(let i=0;i<2500;i++){const a=R()*6.283;add(x+r*Math.cos(a),y+r*Math.sin(a),g+R()*14);}for(let i=0;i<9000;i++){const u=R()*6.283,v=Math.acos(2*R()-1),q=12*Math.cbrt(R());add(x+q*Math.sin(v)*Math.cos(u),y+q*Math.sin(v)*Math.sin(u),g+22+q*Math.cos(v));}});
T.poles.concat(T.light).forEach(([x,y],i)=>{const g=gz(x,y),H=i<3?38:26;for(let k=0;k<1800;k++){const a=R()*6.283;add(x+.45*Math.cos(a),y+.45*Math.sin(a),g+R()*H);}if(i<3)for(let k=0;k<300;k++)add(x,y-4+8*R(),g+35);else for(let k=0;k<200;k++)add(x,y+6*R(),g+26);});
for(let i=0;i<2;i++){const[a,b]=[T.poles[i],T.poles[i+1]];for(const o of[-3.5,0,3.5])for(let t=0;t<=1;t+=.004)add(a[0]+(b[0]-a[0])*t,a[1]+o,gz(a[0]+(b[0]-a[0])*t,-26)+35-8*t*(1-t));}
for(const cx of[30,120])for(let i=0;i<3000;i++)add(cx+15*R(),-13+6*R(),gz(cx,-10)+4.5*R());                              // parked cars
const n=P.length,c={n,ox:554000,oy:153000,x:new Float32Array(n),y:new Float32Array(n),z:new Float32Array(n),C:new Uint8Array(n),NR:new Uint8Array(n).fill(1)};P.forEach((p,i)=>{c.x[i]=p[0];c.y[i]=p[1];c.z[i]=p[2];});
const r=E.extract(c,{ground:'filter'},m=>process.env.V&&console.log(m)),F=r.features.filter(f=>f.on);if(module.parent){module.exports=r;return;}
const seg=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p.x-a[0])*dx+(p.y-a[1])*dy)/(dx*dx+dy*dy)));return Math.hypot(p.x-a[0]-t*dx,p.y-a[1]-t*dy);};
// true gutter / back-of-curb elevation on the grade under a shot
const tz=(code,p)=>200+.01*p.x+(code==='RCFL'?0:.51);let bad=0;const chk=(n,v,lim)=>{const ok=v<=lim;if(!ok)bad++;console.log((ok?'ok   ':'FAIL ')+n+': '+v.toFixed(3)+' ft (limit '+lim+')');},max=a=>a.length?Math.max(...a):99;
console.log(n,'points',r.stats.ms+' ms',F.map(f=>f.code+(f.v?'['+f.v.map(v=>v.t.join('')||'.').join(' ')+']':'')).filter(t=>t!=='TGS').join(' '));
for(const[code,off]of[['RCFL',-.05],['RBCB',.58]]){const v=F.filter(f=>f.code===code).flatMap(f=>f.v);chk(code+' position, worst shot',max(v.map(p=>Math.abs(face(p.x,p.y)-off))),D>10?.15:.2);chk(code+' elevation, worst shot',max(v.map(p=>Math.abs(p.z-tz(code,p)))),.08);
  const L=F.filter(f=>f.code===code).reduce((s,f)=>s+f.info.len,0);chk(code+' length missed',Math.max(0,200+80+31.4+80-L),40);}
const B=F.filter(f=>f.code==='BLD');chk('buildings found minus 1',Math.abs(B.length-1),0);chk('BLD corner, worst',max(T.bld.map(q=>Math.min(...B.flatMap(f=>f.v).map(p=>Math.hypot(p.x-q[0],p.y-q[1]))))),.6);chk('BLD extra corners',B[0]?B[0].v.length-6:99,0);
const Tr=F.filter(f=>f.grp==='tree');chk('trees found minus 3',Math.abs(Tr.length-3),0);T.trees.forEach(t=>{const m=Tr.reduce((a,f)=>Math.hypot(f.x-t[0],f.y-t[1])<Math.hypot(a.x-t[0],a.y-t[1])?f:a,{x:1e9,y:0,info:{}});chk(t[2]+'" tree position',Math.hypot(m.x-t[0],m.y-t[1]),.15);chk(t[2]+'" trunk size error (in)',Math.abs((m.info.dbh||0)-t[2]),1.2);});
const Po=F.filter(f=>f.code==='UPP'),Li=F.filter(f=>f.code==='ULS');chk('power poles minus 3',Math.abs(Po.length-3),0);chk('light standards minus 1',Math.abs(Li.length-1),0);T.poles.forEach((t,i)=>chk('pole '+(i+1)+' position',Math.min(...Po.map(f=>Math.hypot(f.x-t[0],f.y-t[1])).concat(99)),.15));
const w=F.filter(f=>f.code==='UOHE');chk('overhead line runs minus 1',Math.abs(w.length-1),0);
for(const code of['TTW','TBW']){const v=F.filter(f=>f.code===code).flatMap(f=>f.v);chk(code+' position, worst shot',max(v.map(p=>Math.min(Math.abs(p.y-95),p.y>95?Math.abs(p.x-95):99))),.45);}
const gs=F.filter(f=>f.code==='TGS');chk('ground shot elevation, worst of '+gs.length,max(gs.map(p=>Math.abs(p.z-gz(p.x,p.y)))),.08);
process.exitCode=bad?1:0;console.log(bad?bad+' checks failed':'all checks passed');
if(process.env.V){for(const f of F.filter(f=>f.grp==='wall'))console.log('   wall',f.code,f.v.map(v=>v.x.toFixed(1)+','+v.y.toFixed(1)).join(' '));for(const f of F.filter(f=>f.grp==='curb'))for(const v of f.v){const e=face(v.x,v.y)-(f.code==='RCFL'?-.05:.58);if(Math.abs(e)>.1||Math.abs(v.z-tz(f.code,v))>.06)console.log('   off',f.code,v.x.toFixed(1),v.y.toFixed(1),e.toFixed(2),(v.z-tz(f.code,v)).toFixed(2),v.t.join(' '));}}
if(process.env.V)for(const f of r.features)if(f.code!=='TGS')console.log(f.code,f.q.toFixed(2),JSON.stringify(f.info,(k,v)=>typeof v==='number'?+v.toFixed(2):v),(f.v?[f.v[0],f.v[f.v.length-1]]:[f]).map(p=>p.x.toFixed(1)+','+p.y.toFixed(1)).join(' -> '));
