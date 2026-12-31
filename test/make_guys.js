// Made-up streets of power poles and their guy wires, the training set for the guy wire finder.
//   node test/make_guys.js outdir [scenes] [seed]   writes scene_N.xyz (E N Z), scene_N.json (what is really there) and scene_N.bin
//   (points with their classes, for tools/class_rows.js). Used by test/guys.js, which scores the finder on scenes it was not tuned on.
// What is in them, at random sizes and in random places:
// - power poles in a line with three conductors between them; a light pole in the line (wires and a light arm); light standards
//   along the street with no wires at all; the light standards on the Saint Paul plates (5056 to 5062) as test/plates.js builds them
// - down guys: in line with the wires on the far side at the ends of the line, on the bisector where the line turns, and some
//   anywhere; one to four to a pole, two from different heights to one anchor; straight or drooping up to about a foot; a yellow
//   guard on some near the ground; the anchor rod standing a few inches up
// - sidewalk guys: a short arm (strut) off the pole, a guy from high on the pole to its tip and one from its tip to the anchor
// - span guys: from the top of the end pole across to a shorter guy pole, which has its own down guy
// - poles that lean a few degrees, scanned from one side only: a third to a half of the way round, from the street
// - wires caught only in pieces: a scan sees anything from about a tenth to nine tenths of a guy, in short runs with gaps
// - things that must not become guy wires: trees beside the poles, a stair rail, cars, a building, a fence, a leaning post
// Units: US survey feet. The scanner drives along y = 0, so surfaces facing south (towards it) are what it sees.
'use strict';
function make(seed,o={}){
  let s=seed|0||1;const R=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;},G=()=>Math.sqrt(-2*Math.log(R()+1e-12))*Math.cos(6.28318*R()),U=(a,b)=>a+R()*(b-a);
  const D=o.dens||U(14,40),NO=o.noise||U(.02,.045),P=[],L=[],W=o.W||720,H=o.H||220,gz=(x,y)=>200+.008*x+.012*y+.3*Math.sin(x/37)*Math.cos(y/29);
  const add=(x,y,z,l)=>{P.push([x+G()*NO,y+G()*NO,z+G()*NO]);L.push(l);};
  // which way the scanner is from a spot: straight south, to the street
  const facing=(x,y,a)=>{const sx=x+(R()-.5)*60,sy=-5,va=Math.atan2(sy-y,sx-x);let d=Math.abs(((a-va)%(2*Math.PI)+3*Math.PI)%(2*Math.PI)-Math.PI);return d;};
  // an upright cylinder seen from one side (cov = share of the way round), tapering from r to r2, leaning by (lx, ly) ft per ft
  const cyl=(x,y,z,r,h,r2,l,cov=U(.33,.5),lx=0,ly=0)=>{const n=Math.PI*(r+r2)*h*D*cov;for(let i=0;i<n;i++){const t=R(),q=r+(r2-r)*t,va=Math.atan2(-5-y,(R()-.5)*30),a=va+(R()-.5)*2*Math.PI*cov,zz=t*h;add(x+lx*zz+q*Math.cos(a),y+ly*zz+q*Math.sin(a),z+zz,l);}};
  // a rod from p to q, radius r, seen from one side
  const rod=(p,q,r,l,dens=D)=>{const dx=q[0]-p[0],dy=q[1]-p[1],dz=q[2]-p[2],len=Math.hypot(dx,dy,dz),n=Math.PI*r*len*dens*.8+len*3;for(let i=0;i<n;i++){const t=R(),b=R()*6.283;add(p[0]+dx*t+r*Math.cos(b)*.7,p[1]+dy*t+r*Math.sin(b)*.7,p[2]+dz*t+r*Math.sin(b+1)*.7,l);}};
  // a wire caught in pieces: what share of it shows, in runs of 1 to 10 ft, as points every so often along it
  const wire=(f,len,l,share)=>{share=share===undefined?U(.1,.9):share;const step=U(.05,.3)*30/D;let on=R()<share,run=U(1,10),t=0;const got=[];while(t<len){if(on)got.push(t);t+=step*(.4+1.2*R());run-=step;if(run<=0){on=R()<share;run=on?U(1,10):U(1,10)*(1-share)/Math.max(.1,share);}}for(const t of got){const p=f(t/len);add(p[0],p[1],p[2],l);}return got.length*step/len;};
  const box=(x,y,z,a,w,d,h,l)=>{const c=Math.cos(a),q=Math.sin(a);for(let i=0;i<w*h*D*.8;i++){const u=(R()-.5)*w;add(x+c*u+q*d/2,y+q*u-c*d/2,z+R()*h,l);}for(let i=0;i<w*d*D*.4;i++){const u=(R()-.5)*w,v=(R()-.5)*d;add(x+c*u-q*v,y+q*u+c*v,z+h,l);}};
  const blob=(x,y,z,r,rz,n,l)=>{for(let i=0;i<n;i++){const u=R()*6.283,v=Math.acos(2*R()-1),q=Math.cbrt(R());add(x+r*q*Math.sin(v)*Math.cos(u),y+r*q*Math.sin(v)*Math.sin(u),z+rz*q*Math.cos(v),l);}};
  const T={poles:[],guys:[],stubs:[],lights:[],dens:D};const C={ground:0,plants:1,building:2,vehicle:3,pole:4,fence:5,wire:6};
  // ---- the pole line: along y = Y0, bending once part way
  const Y0=U(35,60),bend=U(-.35,.35),nP=Math.max(3,Math.floor((W-80)/140)),line=[];
  for(let k=0;k<nP;k++){const x=40+k*(W-80)/(nP-1)+U(-8,8),past=Math.max(0,x-W/2),y=Y0+past*Math.tan(bend)+U(-1,1);line.push([x,y]);}
  const lightAt=1+Math.floor(R()*(nP-2));
  line.forEach(([x,y],k)=>{const light=k===lightAt,Ht=light?U(30,38):U(32,45),lean=R()<.6?U(0,4):U(0,1),ld=R()*6.283,lx=Math.tan(lean*Math.PI/180)*Math.sin(ld),ly=Math.tan(lean*Math.PI/180)*Math.cos(ld),z=gz(x,y);
    cyl(x,y,z,.55,Ht,.36,C.pole,undefined,lx,ly);const tx=x+lx*Ht,ty=y+ly*Ht;
    // crossarm square to the line
    const a=k<nP-1?Math.atan2(line[k+1][1]-y,line[k+1][0]-x):Math.atan2(y-line[k-1][1],x-line[k-1][0]);rod([tx-Math.sin(a)*4,ty+Math.cos(a)*4,z+Ht-1.5],[tx+Math.sin(a)*4,ty-Math.cos(a)*4,z+Ht-1.5],.17,C.pole);
    if(light){const la=a+Math.PI/2*(R()<.5?1:-1),l=U(6,12);rod([x+lx*(Ht-8),y+ly*(Ht-8),z+Ht-8],[x+Math.cos(la)*l,y+Math.sin(la)*l,z+Ht-7],.13,C.pole);box(x+Math.cos(la)*l,y+Math.sin(la)*l,z+Ht-7.3,la,2,.9,.4,C.pole);}
    T.poles.push({x,y,H:Ht,code:light?'ULP':'UPP',lean,dir:(ld*180/Math.PI+360)%360,top:[tx,ty,z+Ht],a});});
  // three conductors between neighbours
  for(let k=0;k+1<nP;k++){const A=T.poles[k],B=T.poles[k+1];for(const o of[-3,0,3]){const n=[-Math.sin(A.a),Math.cos(A.a)],p=[A.top[0]+n[0]*o,A.top[1]+n[1]*o,A.top[2]-1.3],q=[B.top[0]+n[0]*o,B.top[1]+n[1]*o,B.top[2]-1.3],sag=U(1.5,4);
    wire(t=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t-4*sag*t*(1-t)],Math.hypot(q[0]-p[0],q[1]-p[1]),C.wire,U(.6,.98));}}
  // ---- guys
  const fromWest=(dE,dN)=>(630-((Math.atan2(dE,dN)*180/Math.PI+360)%360))%360;
  const downGuy=(pi,az,opt={})=>{const p=T.poles[pi],z0=gz(p.x,p.y),att=opt.att||p.H-U(1,5),lead=opt.lead||att*U(.45,1.15),ux=Math.sin(az),uy=Math.cos(az),top=[p.x+p.top[0]-p.x-(p.top[0]-p.x)*(1-att/p.H)+ux*.5,p.y+(p.top[1]-p.y)*att/p.H+uy*.5,z0+att];
    // the anchor rod comes out of the ground in line with the guy, so the guy carried on meets the ground where the rod does
    const ax=p.x+ux*lead,ay=p.y+uy*lead,az0=gz(ax,ay),sag=R()<.5?U(0,1.1):0,len=Math.hypot(lead,att),k=.6/att,ex=ax-(ax-top[0])*k,ey=ay-(ay-top[1])*k,ez=az0+.6;
    const share=opt.share===undefined?undefined:opt.share,seen=wire(t=>[top[0]+(ex-top[0])*t,top[1]+(ey-top[1])*t,top[2]+(ez-top[2])*t-4*sag*t*(1-t)],len,C.wire,share);
    if(R()<.6)rod([ex,ey,ez],[ex+(top[0]-ex)*8/len,ey+(top[1]-ey)*8/len,ez+(top[2]-ez)*8/len],.06,C.wire);   // guard
    rod([ax,ay,az0],[ex,ey,ez],.05,C.wire);                                                                  // anchor rod
    if(opt.second){const a2=att-U(4,7);wire(t=>[top[0]+(ax-top[0])*t,top[1]+(ay-top[1])*t,z0+a2+(az0+.5-z0-a2)*t],Math.hypot(lead,a2),C.wire);}
    T.guys.push({pole:pi,x:ax,y:ay,z:az0,kind:opt.kind||'down',att,lead,seen,sag,rot:fromWest(p.x-ax,p.y-ay),second:!!opt.second});};
  const sidewalk=pi=>{const p=T.poles[pi],z0=gz(p.x,p.y),az=R()*6.283,ux=Math.sin(az),uy=Math.cos(az),hb=U(9,14),bl=U(4,9),tip=[p.x+ux*bl,p.y+uy*bl,z0+hb];
    rod([p.x+ux*.5,p.y+uy*.5,z0+hb],tip,.12,C.pole);const att=p.H-U(1,4);wire(t=>[p.x+ux*.5+(tip[0]-p.x-ux*.5)*t,p.y+uy*.5+(tip[1]-p.y-uy*.5)*t,z0+att+(hb-att)*t],Math.hypot(bl,att-hb),C.wire);
    const lead=bl+U(.3,2.5),ax=p.x+ux*lead,ay=p.y+uy*lead,az0=gz(ax,ay),k=.6/hb,ex=ax-(ax-tip[0])*k,ey=ay-(ay-tip[1])*k;const seen=wire(t=>[tip[0]+(ex-tip[0])*t,tip[1]+(ey-tip[1])*t,tip[2]+(az0+.6-tip[2])*t],Math.hypot(lead-bl,hb),C.wire,U(.3,.9));rod([ax,ay,az0],[ex,ey,az0+.6],.05,C.wire);
    T.guys.push({pole:pi,x:ax,y:ay,z:az0,kind:'sidewalk',att:hb,lead,boom:bl,seen,rot:fromWest(p.x-ax,p.y-ay)});};
  const bear=(dx,dy)=>Math.atan2(dx,dy);
  // the ends of the line: in line with the wires on the far side; one end has a span guy to a guy pole instead
  const span=R()<.75,ends=[0,nP-1];
  ends.forEach((pi,e)=>{const p=T.poles[pi],o=T.poles[e?pi-1:1],away=bear(p.x-o.x,p.y-o.y)+U(-.08,.08);
    if(e===1&&span){const Dl=U(25,60),gx=p.x+Math.sin(away)*Dl,gy=p.y+Math.cos(away)*Dl,gH=U(18,27),z=gz(gx,gy);cyl(gx,gy,z,.42,gH,.33,C.pole);const gi=T.poles.length;T.poles.push({x:gx,y:gy,H:gH,code:'UGP',lean:0,dir:0,top:[gx,gy,z+gH],a:0,to:pi});
      wire(t=>[p.top[0]+(gx-p.top[0])*t,p.top[1]+(gy-p.top[1])*t,p.top[2]-2+(z+gH-.8-p.top[2]+2)*t-1.2*t*(1-t)],Dl,C.wire,U(.3,.9));T.stubs.push({pole:gi,to:pi});downGuy(gi,away+U(-.1,.1),{att:gH-1,kind:'stub'});}
    else downGuy(pi,away,{second:R()<.3});});
  // where the line bends: on the bisector, outside the turn
  for(let k=1;k<nP-1;k++){const p=T.poles[k],a=T.poles[k-1],b=T.poles[k+1],ba=bear(a.x-p.x,a.y-p.y),bb=bear(b.x-p.x,b.y-p.y),bx=Math.sin(ba)+Math.sin(bb),by=Math.cos(ba)+Math.cos(bb);
    if(Math.hypot(bx,by)>.12&&k!==lightAt)downGuy(k,bear(-bx,-by));else if(R()<.35)downGuy(k,R()*6.283);
    if(R()<.25)sidewalk(k);else if(R()<.2)downGuy(k,R()*6.283);}
  // ---- light standards along the street, no wires: the plate shapes, and plain ones at other heights
  const LS=[['lantern 13',13],['lantern 17',17],['globe 13',13],['twin 17',17.5],['arm 22.5',22.5],['arm 32.5',32.5],['twin arm 32.5',32.5]];
  for(let x=60;x<W-40;x+=U(70,120)){const y=U(12,20),z=gz(x,y),[nm,h]=LS[Math.floor(R()*LS.length)],a=R()*6.283;box(x,y,z,.3,1.6,1.6,1.7,C.pole);cyl(x,y,z+1.7,.3,h-1.7,.18,C.pole);
    if(/arm/.test(nm)){for(const g of /twin/.test(nm)?[a,a+Math.PI]:[a]){rod([x,y,z+h-.5],[x+Math.cos(g)*6,y+Math.sin(g)*6,z+h],.15,C.pole);box(x+Math.cos(g)*6,y+Math.sin(g)*6,z+h,g,2,.9,.35,C.pole);}}
    else blob(x,y,z+h+.6,.7,.8,D*7,C.pole);T.lights.push({x,y,H:h,code:'ULS',type:nm});}
  // ---- tree canopy over the line: a crown over a pole top and one over a span. What is behind the leaves is not scanned,
  // so the pole shows only below the crown and the wires only in pieces either side
  const occ=[];if(o.canopy!==false){const inner=[...Array(nP).keys()].slice(1,-1).filter(k=>k!==lightAt);
    for(const k of inner.slice(0,1+Math.floor(R()*Math.min(2,inner.length)))){const p=T.poles[k],r=U(11,16),z=gz(p.x,p.y),h=p.H+U(-2,5),cx=p.x+U(-4,4),cy=p.y+U(-4,4),base=U(13,18);
      occ.push([cx,cy,z+(base+h)/2,r,(h-base)/2+2]);blob(cx,cy,z+(base+h)/2,r,(h-base)/2+1,r*r*D*1.2,C.plants);cyl(cx+U(-2,2)+6,cy+U(-2,2),z,.6,base,.4,C.plants);p.canopy=true;}
    if(nP>2){const k=Math.floor(R()*(nP-1)),A=T.poles[k],B=T.poles[k+1],t=U(.3,.7),cx=A.x+(B.x-A.x)*t,cy=A.y+(B.y-A.y)*t,z=gz(cx,cy),r=U(14,22);occ.push([cx,cy,z+30,r,14]);blob(cx,cy,z+30,r,13,r*r*D*1.2,C.plants);cyl(cx+8,cy+3,z,.7,17,.5,C.plants);}}
  if(occ.length){const keep=[],kl=[];for(let i=0;i<P.length;i++){const q=P[i],l=L[i];if((l===C.pole||l===C.wire)&&occ.some(([x,y,z,r,rz])=>((q[0]-x)/r)**2+((q[1]-y)/r)**2+((q[2]-z)/rz)**2<1)&&R()<.97)continue;keep.push(q);kl.push(l);}P.length=0;L.length=0;P.push(...keep);L.push(...kl);}
  // ---- what must not be taken for a guy wire
  for(const p of T.poles.slice(0,nP))if(R()<.45){const a=R()*6.283,d=U(9,22),x=p.x+Math.cos(a)*d,y=p.y+Math.sin(a)*d,z=gz(x,y),h=U(22,40),r=U(7,12);cyl(x,y,z,U(.4,.8),h*.4,.4,C.plants);blob(x,y,z+h*.65,r,h*.33,r*r*D*1.2,C.plants);for(let k=0;k<5;k++){const b=R()*6.283,l=r*.7;rod([x,y,z+h*.35],[x+Math.cos(b)*l,y+Math.sin(b)*l,z+h*.35+U(2,9)],.12,C.plants);}}
  {const x=U(100,W-100),y=U(120,180),z=gz(x,y);box(x,y,z,0,40,30,22,C.building);const sx=x-10,sy=y-16;rod([sx,sy,z+3],[sx+8,sy,z+3+5.6],.06,C.fence);rod([sx,sy-3,z+3],[sx+8,sy-3,z+3+5.6],.06,C.fence);}
  for(let k=0;k<6;k++){const x=U(20,W-20),y=U(4,10),z=gz(x,y);box(x,y,z+.7,U(-.2,.2),15,6,2.4,C.vehicle);box(x,y,z+3,0,8,5,1.8,C.vehicle);}
  for(let x=20;x<200;x+=10)cyl(x,H-12,gz(x,H-12),.1,4,.1,C.fence);for(let i=0;i<180*4*D*.5;i++){const x=20+R()*180;add(x,H-12,gz(x,H-12)+R()*4,C.fence);}
  {const x=U(80,W-80),y=U(70,100),z=gz(x,y);rod([x,y,z],[x+3,y+.5,z+8],.25,C.fence);}   // a leaning post
  // short pieces of wall, a corner and a square column, caught from one side: they are not poles
  for(let k=0;k<4;k++){const x=U(40,W-40),y=U(65,110),z=gz(x,y),a=R()*6.283,w=U(1.5,5),h=U(8,26);if(k===1){box(x,y,z,a,w,.1,h,C.building);box(x+Math.cos(a)*w/2,y+Math.sin(a)*w/2,z,a+Math.PI/2,U(1,3),.1,h,C.building);}else if(k===2)box(x,y,z,a,1.2,1.2,h,C.building);else box(x,y,z,a,w,.1,h,C.building);T.walls=(T.walls||[]).concat([{x,y,h}]);}
  // the ground runs on past the street, so a guy pole beyond the end of the line stands on scanned ground
  for(let i=0,n=(W+160)*(H+160)*Math.min(5,D*.25);i<n;i++){const x=R()*(W+160)-80,y=R()*(H+160)-80;add(x,y,gz(x,y),C.ground);}
  return{P,L,T,W,H};}
if(require.main===module){const fs=require('fs'),path=require('path'),[,,dir='guys',N='8',S='1']=process.argv;fs.mkdirSync(dir,{recursive:true});
  for(let k=0;k<+N;k++){const seed=+S+k,{P,L,T}=make(seed),n=P.length,b=Buffer.alloc(4+14*n);b.writeUInt32LE(n,0);
    for(let i=0;i<n;i++){b.writeFloatLE(P[i][0],4+i*4);b.writeFloatLE(P[i][1],4+4*n+i*4);b.writeFloatLE(P[i][2],4+8*n+i*4);b[4+12*n+i]=1;b[4+13*n+i]=L[i];}
    const nm=path.join(dir,'guys_'+seed);fs.writeFileSync(nm+'.bin',b);fs.writeFileSync(nm+'.xyz',P.map(p=>(p[0]+554000).toFixed(3)+' '+(p[1]+153000).toFixed(3)+' '+p[2].toFixed(3)).join('\n'));fs.writeFileSync(nm+'.json',JSON.stringify(T));
    console.log(nm,n,'points,',T.poles.length,'poles,',T.guys.length,'guy anchors,',T.stubs.length,'guy poles');}}
module.exports=make;
