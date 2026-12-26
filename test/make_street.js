// node test/make_street.js out.ply [seed] [degrees] [glass]   a city street as a scanner van sees it: walls with windows, columns, balconies and rooms behind the
// glass, trees, poles, signs and cars. Binary PLY in metres with a label for each point, laid out like the Toronto-3D files. Truth in out.ply.json
const fs=require('fs');let s=+(process.argv[3]||7);const ROT=+(process.argv[4]||0)*Math.PI/180,GLASS=process.argv[5]==='glass';const R=()=>{s=(s*1664525+1013904223)%4294967296;return s/4294967296;},G=()=>Math.sqrt(-2*Math.log(R()+1e-12))*Math.cos(6.2832*R()),P=[],T={trees:[],poles:[],signs:[],walls:[]};
const round=[];// what stands in the way of the scanner: [x,y,r,top]
const add=(x,y,z,l,see=true)=>{if(see&&l!==1&&l!==2){const vx=x+(R()-.5)*70,vz=8;for(const o of round){if(Math.hypot(o[0]-x,o[1]-y)<o[2]+.4)continue;const dx=x-vx,dy=y,L=dx*dx+dy*dy,t=((o[0]-vx)*dx+o[1]*dy)/L;if(t<=0||t>=1)continue;if(Math.hypot(vx+dx*t-o[0],dy*t-o[1])<o[2]&&vz+(z-vz)*t<o[3])return;}}P.push([x+G()*.03,y+G()*.03,z+G()*.03,l]);};
const LEN=300,W=45,gz=(x,y)=>.01*x+(Math.abs(y)>20?.5:-.015*Math.abs(y));
const tree=(x,y,h,r)=>{round.push([x,y,.6,h*.45]);T.trees.push([x,y]);},pole=(x,y,h)=>{round.push([x,y,.4,h]);T.poles.push([x,y]);};
for(const[x,y,h,r]of[[35,27,28,8],[80,26,34,10],[150,27,25,7],[215,-27,30,9],[260,-26,33,10],[120,-28,22,6]])tree(x,y,h,r);for(const[x,y,h]of[[60,22.5,32],[180,22.5,32],[60,-22.5,38],[160,-22.5,38],[285,22.5,32]])pole(x,y,h);
const cars=[[45,-15],[95,-15],[110,15],[200,15],[240,-15]];for(const c of cars)round.push([c[0],c[1],4,4.6]);
// ground
for(let i=0;i<260000;i++){const x=R()*LEN,y=(R()*2-1)*W;if(y>42&&x<88||y>40&&x>100&&x<170||y<-40&&x<70||y<-38&&x>200&&x<290||cars.some(c=>Math.abs(c[0]-x)<7.5&&Math.abs(c[1]-y)<3))continue;add(x,y,gz(x,y),Math.abs(y)<.25&&x%15<8?2:Math.abs(y)<33?1:0);}
for(let i=0;i<24000;i++){const x=R()*LEN,sg=R()<.5?-1:1;add(x,sg*20,gz(x,19.9*sg)+R()*.8,1);}
// a wall from a to b, with what a city wall has on it
const wall=(ax,ay,bx,by,h,o={})=>{T.walls.push([ax,ay,bx,by]);const L=Math.hypot(bx-ax,by-ay),ux=(bx-ax)/L,uy=(by-ay)/L,nx=-uy*(o.side||1),ny=ux*(o.side||1),n=L*h*(o.d||14),z0=.5;for(let i=0;i<n;i++){const t=R()*L,z=R()*h;let q=0,k=t%9,f=z%11;
    if((o.shop||GLASS)&&z<(GLASS?12:10)&&z>1.5&&t%16>1.6){if(R()<.2){const e=2+R()*18;add(ax+ux*t-nx*e,ay+uy*t-ny*e,z0+z*(.3+.7*R())+gz(ax,0),0);}continue;}      // glass: now and then a point from inside the shop
    if(o.win&&k>2.5&&k<6.5&&f>3&&f<8.5){if(R()<.12)q=-.5;else if(R()<.05)q=-(2+R()*12);else continue;}
    if(o.pil&&t%18<1.8)q=1;add(ax+ux*t+nx*q,ay+uy*t+ny*q,z0+z+gz(ax,0),4);}
  if(o.bal)for(let t=6;t<L-10;t+=20)for(let z=14;z<h-4;z+=11)for(let i=0;i<900;i++){const u=R()*8,v=R()*4.5,e=R();const[p,w,a]=e<.35?[u,v,0]:e<.75?[u,4.5,R()*3.4]:[R()<.5?0:8,v,R()*3.4];add(ax+ux*(t+p)+nx*w,ay+uy*(t+p)+ny*w,z0+z+a+gz(ax,0),4);}};
wall(0,42,88,42,46,{win:1,pil:1,side:-1});wall(88,42,88,58,40,{side:-1,d:7});wall(100,40,170,40,30,{shop:1,win:1,side:-1});wall(100,40,100,60,30,{d:7,side:1});wall(176,48,300,48,60,{win:1,bal:1,side:-1});
wall(0,-40,70,-40,24,{shop:1,side:1});wall(84,-46,190,-46,70,{win:1,pil:1,bal:1,side:1});wall(200,-38,290,-38,26,{win:1,side:1});
// a colonnade and the wall behind it: columns that belong to the building
for(let x=100;x<=170;x+=10){for(let i=0;i<1300;i++){const a=R()*6.28;add(x+Math.cos(a)*.8,36+Math.sin(a)*.8,.5+R()*13+gz(x,0),4);}}T.walls.push([100,36,170,36]);for(let i=0;i<9000;i++)add(100+R()*70,36+R()*4,14+(R()<.5?0:R()*1.5)+gz(100,0),4);
// rain pipes a little off the wall
for(const[x,y]of[[30,40.9],[150,-44.8],[250,-36.9]])for(let i=0;i<900;i++){const a=R()*6.28;add(x+Math.cos(a)*.2,y+Math.sin(a)*.2,.5+R()*24+gz(x,0),4);}
const D={35:[28,8],80:[34,10],150:[25,7],215:[30,9],260:[33,10],120:[22,6]};
for(const[x,y]of T.trees){const[h,r]=D[x];for(let i=0;i<1500;i++){const a=R()*6.28;add(x+Math.cos(a)*.5,y+Math.sin(a)*.5,.5+R()*h*.45+gz(x,0),3);}for(let i=0;i<r*r*130;i++){const a=R()*6.28,e=Math.acos(2*R()-1),q=.55+.45*Math.sqrt(R());add(x+r*q*Math.sin(e)*Math.cos(a),y+Math.max(-r,Math.min(r,r*q*Math.sin(e)*Math.sin(a))),h*.68+h*.32*q*Math.cos(e)+gz(x,0),3);}}
for(const[x,y]of T.poles){const h=y>0?32:38,sg=y>0?-1:1;for(let i=0;i<h*70;i++){const a=R()*6.28;add(x+Math.cos(a)*.35,y+Math.sin(a)*.35,.5+R()*h+gz(x,0),6);}if(y>0)for(let i=0;i<700;i++)add(x+G()*.08,y+sg*R()*8,h-.5+R()*.4+gz(x,0),6);else for(let i=0;i<500;i++)add(x+(R()-.5)*8,y,h-2+R()*.4+gz(x,0),6);}
for(let i=0;i<9000;i++){const t=R();add(60+100*t,-22.5+(R()<.5?3:-3)*0+(Math.floor(R()*3)-1)*3,36.5-8*t*(1-t)*.8+gz(60,0),5);}
for(const[x,y]of[[100,23],[205,23],[90,-23]]){T.signs.push([x,y]);for(let i=0;i<500;i++){const a=R()*6.28;add(x+Math.cos(a)*.1,y+Math.sin(a)*.1,.5+R()*8+gz(x,0),6);}for(let i=0;i<500;i++)add(x+(G()*.03),y+(R()-.5)*2.4,6.2+R()*2.4+gz(x,0),6);}
for(const[x,y]of cars)for(let i=0;i<7000;i++){const u=(R()-.5)*15,v=(R()-.5)*6,top=Math.abs(u)<4?4.8:3;const e=R();add(x+(e<.3?u:e<.65?u:Math.sign(u)*7.5),y+(e<.3?v:e<.65?Math.sign(v)*3:v),e<.3?top:.8+R()*(top-.8),7);}
const F=.3048006096,E0=627285+300,N0=4841948,b=Buffer.alloc(P.length*43);T.rot=ROT;P.forEach((q,i)=>{const o=i*43,p=[q[0]*Math.cos(ROT)-q[1]*Math.sin(ROT),q[0]*Math.sin(ROT)+q[1]*Math.cos(ROT),q[2],q[3]];b.writeDoubleLE(E0+p[0]*F,o);b.writeDoubleLE(N0+p[1]*F,o+8);b.writeDoubleLE(150+p[2]*F,o+16);const c={1:90,2:220,3:80,4:150}[p[3]]||120;b[o+24]=c;b[o+25]=p[3]===3?130:c;b[o+26]=c;b.writeFloatLE(p[3]===2?250:60+R()*20,o+27);b.writeFloatLE(i,o+31);b.writeFloatLE(0,o+35);b.writeFloatLE(p[3],o+39);});
fs.writeFileSync(process.argv[2],Buffer.concat([Buffer.from(`ply\nformat binary_little_endian 1.0\ncomment Created by CloudCompare v2.11 (Anoia)\nobj_info Generated by CloudCompare\nelement vertex ${P.length}\nproperty double x\nproperty double y\nproperty double z\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nproperty float scalar_Intensity\nproperty float scalar_GPSTime\nproperty float scalar_ScanAngleRank\nproperty float scalar_Label\nend_header\n`),b]));
fs.writeFileSync(process.argv[2]+'.json',JSON.stringify(T));console.log(P.length,'points');
