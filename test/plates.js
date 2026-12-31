// node test/plates.js  - street objects built to the sizes on the Saint Paul standard plates (5056 to 5062, 5122, 5301, 5011, D-12): how many get the right code, and look-alikes that must not. DENS=points per sq ft of surface, SEED=n
const E=require('../src/engine.js')();let s=+process.env.SEED||3;const R=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;},G=()=>Math.sqrt(-2*Math.log(R()+1e-12))*Math.cos(6.28318*R()),U=(a,b)=>a+R()*(b-a);
const D=+process.env.DENS||30,P=[],NO=.035,add=(x,y,z)=>P.push([x+G()*NO,y+G()*NO,z+G()*NO]),W=700,H=460,gz=(x,y)=>200+.01*x+.006*y;
// a surface is only seen when it faces the scanner's side (south, give or take)
const cyl=(x,y,z,r,h,r2=r)=>{for(let i=0,n=Math.PI*(r+r2)*h*D*.55;i<n;i++){const t=R(),a=Math.PI+R()*Math.PI,q=r+(r2-r)*t;add(x+q*Math.cos(a),y+q*Math.sin(a),z+t*h);}};
const bar=(x,y,z,a,l,r,rise=0)=>{for(let i=0,n=2*Math.PI*r*l*D*.6;i<n;i++){const t=R(),b=R()*6.283;add(x+Math.cos(a)*t*l-Math.sin(a)*r*Math.cos(b),y+Math.sin(a)*t*l+Math.cos(a)*r*Math.cos(b),z+rise*t+r*Math.sin(b));}};
const pan=(x,y,z,a,w,h)=>{for(let i=0;i<w*h*D;i++){const u=(R()-.5)*w;add(x+Math.cos(a)*u,y+Math.sin(a)*u,z+R()*h);}};
const box=(x,y,z,a,w,d,h)=>{const c=Math.cos(a),q=Math.sin(a);for(let i=0;i<w*h*D;i++){const u=(R()-.5)*w;add(x+c*u+q*d/2,y+q*u-c*d/2,z+R()*h);}for(let i=0;i<d*h*D*.7;i++){const v=(R()-.5)*d;add(x+c*w/2-q*v,y+q*w/2+c*v,z+R()*h);}for(let i=0;i<w*d*D*.4;i++){const u=(R()-.5)*w,v=(R()-.5)*d;add(x+c*u-q*v,y+q*u+c*v,z+h);}};
const blob=(x,y,z,r,rz,n)=>{for(let i=0;i<n;i++){const u=R()*6.283,v=Math.acos(2*R()-1),q=Math.cbrt(R());add(x+r*q*Math.sin(v)*Math.cos(u),y+r*q*Math.sin(v)*Math.sin(u),z+rz*q*Math.cos(v));}};
const MAKE={
 lant(x,y,z,H){box(x,y,z,.3,1.83,1.83,.5);cyl(x,y,z+.5,.75,1.4,.3);const t=H-1;cyl(x,y,z+1.9,.27,t-1.9-1.33,.17);cyl(x,y,z+t-1.33,.17,1.33,.42);cyl(x,y,z+t,.42,1.6,.75);cyl(x,y,z+t+1.6,.8,.9,.08);},
 'L10 lantern'(x,y,z){MAKE.lant(x,y,z,13);},'L14 lantern'(x,y,z){MAKE.lant(x,y,z,17);},
 'L10 globe'(x,y,z){box(x,y,z,.3,1.83,1.83,.5);cyl(x,y,z+.5,.75,1.4,.3);cyl(x,y,z+1.9,.27,8.2,.17);cyl(x,y,z+10.1,.17,1.33,.42);for(let i=0;i<7*D*.6;i++){const u=Math.PI+R()*Math.PI,v=2*R()-1,q=Math.sqrt(1-v*v)*.75;add(x+q*Math.cos(u),y+q*Math.sin(u),z+13+.75*v);}},
 '2L14 twin'(x,y,z){const a=R()*3.14;box(x,y,z,.3,1.83,1.83,.5);cyl(x,y,z+.5,.75,1.4,.3);cyl(x,y,z+1.9,.27,12.1,.17);cyl(x,y,z+14,.3,1.9);bar(x-Math.cos(a)*1.4,y-Math.sin(a)*1.4,z+15.4,a,2.8,.15);for(const g of[-1.4,1.4]){const X=x+Math.cos(a)*g,Y=y+Math.sin(a)*g;cyl(X,Y,z+15.6,.42,1.6,.75);cyl(X,Y,z+17.2,.8,.9,.08);cyl(X,Y,z+14.2,.1,1.3,.35);}},
 'straw 22.5'(x,y,z){const a=R()*6.28;box(x,y,z,a,1.29,1.29,1.67);cyl(x,y,z+1.67,.33,20.3,.2);bar(x,y,z+22,a,6,.15,.5);box(x+Math.cos(a)*6,y+Math.sin(a)*6,z+22.3,a,2,.9,.35);},
 'straw 32.5'(x,y,z){const a=R()*6.28;box(x,y,z,a,1.29,1.29,1.67);cyl(x,y,z+1.67,.33,30.3,.2);bar(x,y,z+32,a,6,.15,.5);box(x+Math.cos(a)*6,y+Math.sin(a)*6,z+32.3,a,2,.9,.35);},
 'straw twin'(x,y,z){const a=R()*6.28;box(x,y,z,a,1.29,1.29,1.67);cyl(x,y,z+1.67,.33,30.3,.2);for(const g of[a,a+3.1416]){bar(x,y,z+32,g,6,.15,.5);box(x+Math.cos(g)*6,y+Math.sin(g)*6,z+32.3,g,2,.9,.35);}},
 'mast arm'(x,y,z){const a=R()*6.28,l=U(20,42);box(x,y,z,a,1.69,1.69,2.17);cyl(x,y,z+2.17,.56,18.9,.49);bar(x,y,z+19.5,a,l,.35,.8);bar(x,y,z+17.6,a,l,.2,2.2);for(const q of[l-.5,l-11])box(x+Math.cos(a)*q,y+Math.sin(a)*q,z+17,a+1.57,1.1,.8,3.6);},
 'push button'(x,y,z){box(x,y,z,.3,1.2,1.2,.9);cyl(x,y,z+.9,.19,4.1);box(x,y-.25,z+3.2,0,.45,.25,1.1);},
 'feed cabinet'(x,y,z){box(x,y,z,U(0,3),2,1.5,4.17);},
 'water marker'(x,y,z){cyl(x,y,z,.14,U(3,4));}};
Object.assign(MAKE,{person(x,y,z){blob(x,y,z+3,.75,3,D*14);},shrub(x,y,z){blob(x,y,z+1.8,U(1.2,2),1.9,D*20);},'post in grass'(x,y,z){cyl(x,y,z,.15,U(4.2,5.8));blob(x,y,z+.3,.9,.45,D*3);},'mailbox'(x,y,z){cyl(x,y,z,.17,3.5);box(x,y-.3,z+3.4,U(-.4,.4),.65,1.7,.75);},'mail drop'(x,y,z){box(x,y,z+.3,U(0,3),1.7,1.7,3.6);}});
const ANS={'L10 lantern':'ULS','L14 lantern':'ULS','L10 globe':'ULS','2L14 twin':'ULS','straw 22.5':'ULS','straw 32.5':'ULS','straw twin':'ULS','mast arm':'UTS','push button':'UPED','feed cabinet':'UEBX','water marker':'TPST',person:'none',shrub:'none','post in grass':'TPST',mailbox:'MAIL','mail drop':'UBX'};
const kinds=Object.keys(ANS),T=[],N=11;let k=0;for(let r=0;r<N;r++)for(let q=0;q<kinds.length;q++){const x=30+(k%14)*47+U(-3,3),y=25+(k/14|0)*41+U(-4,4);k++;const code=kinds[q],n0=P.length;MAKE[code](x,y,gz(x,y));T.push({code,x,y,n:P.length-n0});}
for(let i=0;i<W*H*10;i++){const x=R()*W,y=R()*H;add(x,y,gz(x,y));}
// a chain link fence and its posts must not turn into a row of posts
for(let x=20;x<200;x+=10)cyl(x,8,gz(x,8),.1,4);for(let i=0;i<180*4*D*.6;i++){const x=20+R()*180;add(x,8,gz(x,8)+R()*4);}
const n=P.length,c={n,ox:554000,oy:153000,x:new Float32Array(n),y:new Float32Array(n),z:new Float32Array(n),I:new Uint16Array(n).fill(500),C:new Uint8Array(n),NR:new Uint8Array(n).fill(1)};P.forEach((p,i)=>{c.x[i]=p[0];c.y[i]=p[1];c.z[i]=p[2];});
const r=E.extract(c,{ground:'filter',step:'trees'},()=>{}),F=r.features.filter(f=>f.kind==='point'&&f.on),conf={};
for(const t of T){let b=null,d=2.2;for(const f of F){const e=Math.hypot(f.x-t.x,f.y-t.y);if(e<d){d=e;b=f;}}const g=b?b.code:'none';conf[t.code]=conf[t.code]||{};conf[t.code][g]=(conf[t.code][g]||0)+1;if(process.env.V&&ANS[t.code]!==g)console.log('  ',t.code,'->',g,t.n,b&&b.why||'',JSON.stringify(b&&b.shape));}
// the plate number written after ULS (ULS 5057), as the light standard report reads it
const X=require('../src/export.js')(require('../data/standard.json')),PL={'L10 lantern':'5056','L10 globe':'5056','L14 lantern':'5057','2L14 twin':'5059','straw 22.5':'5061A','straw 32.5':'5060A','straw twin':'5062A'};let pn=0,pok=0;const pc={};
for(const t of T){if(!PL[t.code])continue;let b=null,d=2.2;for(const f of F){const e=Math.hypot(f.x-t.x,f.y-t.y);if(e<d){d=e;b=f;}}if(!b||b.code!=='ULS')continue;pn++;const m=/^ULS (\S+)/.exec(X.ptDesc(b)),g=m?m[1]:'none';pc[t.code]=pc[t.code]||{};pc[t.code][g]=(pc[t.code][g]||0)+1;if(g===PL[t.code])pok++;else if(process.env.V)console.log('  plate',t.code,'->',g,JSON.stringify(b.shape),b.why);}
for(const[k,v]of Object.entries(pc))console.log('plate',k.padEnd(12),'should be',PL[k].padEnd(5),'|',Object.entries(v).map(([a,b])=>a+' '+b).join(', '));console.log(`light standards with the right plate number ${pok} of ${pn}`);
let ok=0,all=0;for(const[k,v]of Object.entries(conf)){ok+=v[ANS[k]]||0;all+=N;console.log(k.padEnd(13),'should be',ANS[k].padEnd(5),'|',Object.entries(v).map(([a,b])=>a+' '+b).join(', '));}console.log(`right ${ok} of ${all}`);
const min=+process.env.MIN||88,bad=100*ok/all<min||pok<.85*pn;console.log(bad?'FAIL':'all checks passed');process.exitCode=bad?1:0;
