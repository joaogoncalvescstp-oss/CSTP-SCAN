// node test/posts.js  - signs, signals, lights, poles, hydrants, posts and trees of random size, seen from one side: how many get the right code. DENS=points per sq ft of surface, SEED=n
const E=require('../src/engine.js')();let s=+process.env.SEED||3;const R=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;},G=()=>Math.sqrt(-2*Math.log(R()+1e-12))*Math.cos(6.28318*R()),U=(a,b)=>a+R()*(b-a);
const D=+process.env.DENS||30,P=[],NO=.035,add=(x,y,z)=>P.push([x+G()*NO,y+G()*NO,z+G()*NO]),W=700,H=460,gz=(x,y)=>200+.01*x+.006*y;
// a surface is only seen when it faces the scanner's side (south, give or take)
const cyl=(x,y,z,r,h,r2=r)=>{for(let i=0,n=Math.PI*(r+r2)*h*D*.55;i<n;i++){const t=R(),a=Math.PI+R()*Math.PI,q=r+(r2-r)*t;add(x+q*Math.cos(a),y+q*Math.sin(a),z+t*h);}};
const bar=(x,y,z,a,l,r,rise=0)=>{for(let i=0,n=2*Math.PI*r*l*D*.6;i<n;i++){const t=R(),b=R()*6.283;add(x+Math.cos(a)*t*l-Math.sin(a)*r*Math.cos(b),y+Math.sin(a)*t*l+Math.cos(a)*r*Math.cos(b),z+rise*t+r*Math.sin(b));}};
const pan=(x,y,z,a,w,h)=>{for(let i=0;i<w*h*D;i++){const u=(R()-.5)*w;add(x+Math.cos(a)*u,y+Math.sin(a)*u,z+R()*h);}};
const box=(x,y,z,a,w,d,h)=>{const c=Math.cos(a),q=Math.sin(a);for(let i=0;i<w*h*D;i++){const u=(R()-.5)*w;add(x+c*u+q*d/2,y+q*u-c*d/2,z+R()*h);}for(let i=0;i<d*h*D*.7;i++){const v=(R()-.5)*d;add(x+c*w/2-q*v,y+q*w/2+c*v,z+R()*h);}for(let i=0;i<w*d*D*.4;i++){const u=(R()-.5)*w,v=(R()-.5)*d;add(x+c*u-q*v,y+q*u+c*v,z+h);}};
const blob=(x,y,z,r,rz,n)=>{for(let i=0;i<n;i++){const u=R()*6.283,v=Math.acos(2*R()-1),q=Math.cbrt(R());add(x+r*q*Math.sin(v)*Math.cos(u),y+r*q*Math.sin(v)*Math.sin(u),z+rz*q*Math.cos(v));}};
const MAKE={TSGN(x,y,z){const h=U(6.5,10),w=U(1,3),a=U(-.7,.7);cyl(x,y,z,.1,h);pan(x-Math.sin(a)*-.0,y-.12,z+h-w*U(.9,1.2),a,w,w);},
  TPST(x,y,z){cyl(x,y,z,U(.1,.33),U(3,7));},
  WHYD(x,y,z){const h=U(2.2,3);cyl(x,y,z,.3,h*.55);cyl(x,y,z+h*.55,.52,h*.18);cyl(x,y,z+h*.73,.36,h*.27,.12);box(x+.5,y,z+h*.55,0,.35,.35,.35);},
  ULP(x,y,z){const h=U(18,36),a=U(0,6.28),l=U(4,10);cyl(x,y,z,.4,h,.22);if(R()<.7){bar(x,y,z+h-1,a,l,.12,1);box(x+Math.cos(a)*l,y+Math.sin(a)*l,z+h-.3,a,2,.9,.45);}else blob(x,y,z+h,.9,.8,D*8);},
  UTS(x,y,z){const h=U(18,22),a=U(0,6.28),l=U(18,38);cyl(x,y,z,.5,h,.35);bar(x,y,z+h-1.5,a,l,.25,1);for(let q=l-1;q>9;q-=U(9,12))box(x+Math.cos(a)*q,y+Math.sin(a)*q,z+h-3.6,a+1.57,1,.8,3.4);},
  UTSL(x,y,z){const h=U(28,34),t=U(18,21),a=U(0,6.28),l=U(18,36),g=a+U(-.2,.2);cyl(x,y,z,.5,h,.25);bar(x,y,z+t-1.5,a,l,.25,1);for(let q=l-1;q>9;q-=U(9,12))box(x+Math.cos(a)*q,y+Math.sin(a)*q,z+t-3.6,a+1.57,1,.8,3.4);bar(x,y,z+h-1,g,9,.12,1);box(x+Math.cos(g)*9,y+Math.sin(g)*9,z+h-.2,g,2,.9,.45);},
  UPP(x,y,z){const h=U(32,44),a=U(0,3.14);cyl(x,y,z,.55,h,.35);bar(x-Math.cos(a)*4,y-Math.sin(a)*4,z+h-1.5,a,8,.17);if(R()<.5)cyl(x+.9,y,z+h-9,.6,3);},
  TFLG(x,y,z){cyl(x,y,z,.28,U(22,38),.12);},
  MAIL(x,y,z){cyl(x,y,z,.17,3.5);box(x,y-.3,z+3.4,U(-.4,.4),.65,1.7,.75);},
  TDTR(x,y,z){const d=U(.25,.9),h=U(20,45),r=U(6,13);cyl(x,y,z,d,h*.4);blob(x,y,z+h*.68,r,h*.32,r*r*D*1.6);for(let k=0;k<5;k++)bar(x,y,z+h*.35,R()*6.28,r*.6,.12,h*.2);},
  TCTR(x,y,z){const h=U(22,50),r=U(5,9);cyl(x,y,z,.45,5);for(let i=0;i<r*r*D*2.4;i++){const t=1-Math.sqrt(R()),q=r*(1-t)*Math.sqrt(R()),a=R()*6.283;add(x+q*Math.cos(a),y+q*Math.sin(a),z+3+t*(h-3));}},
  car(x,y,z){box(x,y,z+.7,U(0,3),15,6,2.4);box(x,y,z+3,0,8,5,1.8);},shrub(x,y,z){blob(x,y,z+1.6,U(1.6,3),1.7,D*25);},person(x,y,z){blob(x,y,z+3,.75,3,D*14);}};
const kinds=Object.keys(MAKE),T=[],N=11;let k=0;for(let r=0;r<N;r++)for(let q=0;q<kinds.length;q++){const x=30+(k%14)*47+U(-3,3),y=25+(k/14|0)*41+U(-4,4);k++;const code=kinds[q],n0=P.length;MAKE[code](x,y,gz(x,y));T.push({code,x,y,n:P.length-n0});}
for(let i=0;i<W*H*10;i++){const x=R()*W,y=R()*H;add(x,y,gz(x,y));}
// a chain link fence and its posts must not turn into a row of posts
for(let x=20;x<200;x+=10)cyl(x,8,gz(x,8),.1,4);for(let i=0;i<180*4*D*.6;i++){const x=20+R()*180;add(x,8,gz(x,8)+R()*4);}
if(process.env.OUT){const fs=require('fs');fs.writeFileSync(process.env.OUT,P.map(p=>(p[0]+554000).toFixed(2)+' '+(p[1]+153000).toFixed(2)+' '+p[2].toFixed(2)).join('\n'));fs.writeFileSync(process.env.OUT+'.json',JSON.stringify(T));process.exit(0);}   // only write the scene
const n=P.length,c={n,ox:554000,oy:153000,x:new Float32Array(n),y:new Float32Array(n),z:new Float32Array(n),I:new Uint16Array(n).fill(500),C:new Uint8Array(n),NR:new Uint8Array(n).fill(1)};P.forEach((p,i)=>{c.x[i]=p[0];c.y[i]=p[1];c.z[i]=p[2];});
const r=E.extract(c,{ground:'filter',step:'trees'},()=>{}),F=r.features.filter(f=>f.kind==='point'&&f.on),used=new Set(),conf={},miss=[];let off=[];
for(const t of T){let b=null,d=t.code[0]==='T'&&'TDTRTCTR'.includes(t.code)?5:2.2;for(const f of F){const e=Math.hypot(f.x-t.x,f.y-t.y);if(e<d){d=e;b=f;}}if(b){used.add(b);if(b.code===t.code)off.push(d);}const g=b?b.code:'-';conf[t.code]=conf[t.code]||{};conf[t.code][g]=(conf[t.code][g]||0)+1;if(process.env.V&&g!==t.code&&kinds.indexOf(t.code)<11)console.log('  ',t.code,'->',g,t.n,b&&b.why||'',JSON.stringify(b&&b.shape));}
let ok=0,all=0;for(const[k,v]of Object.entries(conf)){const real=kinds.indexOf(k)<11;if(real){ok+=v[k]||0;all+=N;}console.log(k.padEnd(7),Object.entries(v).map(([a,b])=>a+' '+b).join(', '));}off.sort((a,b)=>a-b);
const extra=F.filter(f=>!used.has(f)),e2={};for(const k of['car','shrub','person'])for(const[a,v]of Object.entries(conf[k]))if(a!=='-')e2[a]=(e2[a]||0)+v;extra.forEach(f=>e2[f.code]=(e2[f.code]||0)+1);console.log(`right ${ok} of ${all} (${(100*ok/all).toFixed(0)}%), extra ${JSON.stringify(e2)}, 90% within ${off[off.length*.9|0].toFixed(2)} ft, ${r.stats.ms} ms`);
const min=+process.env.MIN||85,bad=100*ok/all<min||Object.values(e2).reduce((a,b)=>a+b,0)>6;console.log(bad?'FAIL':'all checks passed');process.exitCode=bad?1:0;
