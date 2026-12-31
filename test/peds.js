// node test/peds.js  - pedestrian push button posts at signalized intersections, built to Saint Paul plate 5301 (a 4 in. post
// about 5 ft tall on a square pedestal base, the button at 42 in., 3 in. reflective bands above and below it) and placed by
// MnDOT's APS rules (1.5 to 10 ft back of the curb, two buttons on a corner 10 ft apart, 6 ft on an island). Buttons on the
// far side of the post from the scanner do not show. Look-alikes away from the signals must stay posts. SEED=n, DENS=n, V=1
'use strict';
const E=require('../src/engine.js')(),X=require('../src/export.js')(require('../data/standard.json'));let s=+process.env.SEED||7;
const R=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;},G=()=>Math.sqrt(-2*Math.log(R()+1e-12))*Math.cos(6.28318*R()),U=(a,b)=>a+R()*(b-a);
const D=+process.env.DENS||25,P=[],I=[],NO=.03,add=(x,y,z,i=500)=>{P.push([x+G()*NO,y+G()*NO,z+G()*NO]);I.push(i);},gz=(x,y)=>200+.008*x+.004*y;
// each object is seen from the scanner's side, the half turned towards it
let SX=0,SY=0;const face=(x,y)=>Math.atan2(SY-y,SX-x);
const cyl=(x,y,z,r,h,r2=r,band)=>{const f=face(x,y);for(let i=0,n=Math.PI*(r+r2)*h*D*.55;i<n;i++){const t=R(),a=f+(R()-.5)*Math.PI,q=r+(r2-r)*t,zz=t*h;add(x+q*Math.cos(a),y+q*Math.sin(a),z+zz,band&&band(zz)?3200:500);}};
const box=(x,y,z,a,w,d,h)=>{const c=Math.cos(a),q=Math.sin(a);for(let i=0;i<w*h*D;i++){const u=(R()-.5)*w;add(x+c*u+q*d/2,y+q*u-c*d/2,z+R()*h);}for(let i=0;i<d*h*D*.7;i++){const v=(R()-.5)*d;add(x+c*w/2-q*v,y+q*w/2+c*v,z+R()*h);}for(let i=0;i<w*d*D*.4;i++){const u=(R()-.5)*w,v=(R()-.5)*d;add(x+c*u-q*v,y+q*u+c*v,z+h);}};
const bar=(x,y,z,a,l,r,rise=0)=>{for(let i=0,n=2*Math.PI*r*l*D*.6;i<n;i++){const t=R(),b=R()*6.283;add(x+Math.cos(a)*t*l-Math.sin(a)*r*Math.cos(b),y+Math.sin(a)*t*l+Math.cos(a)*r*Math.cos(b),z+rise*t+r*Math.sin(b));}};
// plate 5301: pedestal base, 4 in. post, button unit at 42 in. facing the crosswalk, cap; refl: the 3 in. bands show bright
const button=(x,y,z,a,refl)=>{box(x,y,z,0,1.2,1.2,1.1);const top=3.5+1.5+U(-.1,.15);cyl(x,y,z+1.1,.19,top-1.1,.19,refl?(zz=>Math.abs(zz+1.1-3.05)<.13||Math.abs(zz+1.1-top+.25)<.13):null);
  // the unit shows only when it is on the scanner's side of the post
  const toS=face(x,y),side=Math.abs(((a-toS)%6.283+9.425)%6.283-3.1416)<1.6;if(side)box(x+Math.cos(a)*.3,y+Math.sin(a)*.3,z+3.15,a+1.5708,.42,.25,1.15);};
const signal=(x,y,z,a)=>{const h=U(18,22),l=U(20,36);cyl(x,y,z,.5,h,.35);bar(x,y,z+h-1.5,a,l,.25,1);for(let q=l-1;q>9;q-=U(9,12))box(x+Math.cos(a)*q,y+Math.sin(a)*q,z+h-3.6,a+1.57,1,.8,3.4);};
const T=[];let k=0;
for(let n=0;n<3;n++){const cx=150+n*400,cy=150,W=U(36,48)/2,med=n===1;SX=cx-W-30;SY=cy-W-12;   // scanner on one corner, looking in
  // the four corners: a signal on each, two push buttons 10 ft apart, 1.5 to 10 ft back of the curb, by the crosswalks
  for(const[sx,sy]of[[1,1],[-1,1],[1,-1],[-1,-1]]){const kx=cx+sx*W,ky=cy+sy*W;signal(kx+sx*U(11,15),ky+sy*U(11,15),gz(kx,ky),Math.atan2(-sy,-sx));
    // one button for each crosswalk, beside it and 1.5 to 10 ft back of the curb, facing along it
    for(const[ax,ay]of[[1,0],[0,1]]){const x=kx+sx*(ax?U(1.5,6):U(7,10)),y=ky+sy*(ay?U(1.5,6):U(7,10));button(x,y,gz(x,y),ax?Math.atan2(0,-sx):Math.atan2(-sy,0),R()<.5);T.push({x,y,code:'UPED',where:'corner'});}}
  // a median island on the middle road: two buttons 6 ft apart
  if(med){for(const d of[-3,3]){const x=cx+d,y=cy+W+30;button(x,y,gz(x,y),Math.PI/2,R()<.5);T.push({x,y,code:'UPED',where:'island'});}box(cx,cy+W+30,gz(cx,cy+W+30)-.4,0,14,6,.5);}}
// look-alikes away from the signals: a 5 ft post, a bollard, a sign post with no panel seen, posts in a row
const far=(x,y)=>({x,y});for(let i=0;i<8;i++){const x=U(30,1100),y=U(320,420),z=gz(x,y);SX=x;SY=y-30;const kind=i%4;
  if(kind===0){cyl(x,y,z,.19,U(4.6,5.3));T.push({x,y,code:'TPST',where:'far'});}else if(kind===1){cyl(x,y,z,.33,U(3,3.8));T.push({x,y,code:'TPST',where:'far'});}
  else if(kind===2){cyl(x,y,z,.12,U(7,9));T.push({x,y,code:'TPST',where:'far'});}else{box(x,y,z,0,1.2,1.2,1.1);cyl(x,y,z+1.1,.19,3.9);T.push({x,y,code:'TPST',where:'far'});}}
for(let i=0;i<1300*500*5;i++){const x=R()*1300,y=R()*500;add(x,y,gz(x,y));}
const n=P.length,c={n,ox:554000,oy:153000,x:new Float32Array(n),y:new Float32Array(n),z:new Float32Array(n),I:new Uint16Array(I),C:new Uint8Array(n),NR:new Uint8Array(n).fill(1)};P.forEach((p,i)=>{c.x[i]=p[0];c.y[i]=p[1];c.z[i]=p[2];});
const r=E.extract(c,{ground:'filter',step:'trees'},()=>{}),F=r.features.filter(f=>f.kind==='point'&&f.on);
const tally={};let ok=0,bad=0,far0=0;
for(const t of T){let b=null,d=1.5;for(const f of F){const e=Math.hypot(f.x-t.x,f.y-t.y);if(e<d){d=e;b=f;}}const g=b?b.code:'none',key=t.where+' '+t.code;tally[key]=tally[key]||{};tally[key][g]=(tally[key][g]||0)+1;
  if(t.code==='UPED'){if(g==='UPED')ok++;else if(process.env.V){console.log('  missed',t.where,'->',g,b&&b.why,JSON.stringify(b&&b.shape));if(!b){let np=0,zs=[];for(let i=0;i<n;i++)if(Math.hypot(c.x[i]-t.x,c.y[i]-t.y)<.5){np++;zs.push(c.z[i]-gz(t.x,t.y));}zs.sort((a,b)=>a-b);console.log('     pts',np,zs.length?zs[0].toFixed(1)+'..'+zs[zs.length-1].toFixed(1):'',t.x.toFixed(0),t.y.toFixed(0));}if(!b)for(const f of r.features)if(f.kind==='point'&&Math.hypot(f.x-t.x,f.y-t.y)<6)console.log('     near',f.code,f.on,f.q.toFixed(2),Math.hypot(f.x-t.x,f.y-t.y).toFixed(1),(f.why||'').slice(0,80));}}else{far0++;if(g==='UPED'){bad++;if(process.env.V)console.log('  extra',b.why);}}}
for(const[k,v]of Object.entries(tally))console.log(k.padEnd(16),'|',Object.entries(v).map(([a,b])=>a+' '+b).join(', '));
const nb=T.filter(t=>t.code==='UPED').length;console.log(`push buttons found ${ok} of ${nb}; look-alikes away from signals taken for one ${bad} of ${far0}`);
const fail=ok<.85*nb||bad>1;console.log(fail?'FAIL':'all checks passed');process.exitCode=fail?1:0;
