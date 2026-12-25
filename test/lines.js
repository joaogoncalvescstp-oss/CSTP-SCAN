// Known scenes for the full set of line codes: each code must be found, close to its true place, without strays.
const E=require('../src/engine.js')();let s=11;const R=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;},G=()=>Math.sqrt(-2*Math.log(R()+1e-12))*Math.cos(6.28318*R());
const COL={asph:[70,70,74],conc:[168,166,160],brick:[150,82,62],grav:[158,142,118],grass:[92,132,62],soil:[88,66,48],white:[235,235,232],yellow:[230,200,30],red:[225,40,45],orange:[240,125,30],blue:[40,95,215],green:[30,190,80],purple:[150,60,200],steel:[120,115,110],leaf:[50,95,40],wood:[140,115,85]};
function scene(){const P=[];return{P,add(x,y,z,k,nr){const c=COL[k];const d=G()*6;P.push([x+G()*.015,y+G()*.015,z+G()*.015,c[0]+d+G()*5,c[1]+d+G()*5,c[2]+d+G()*5,nr||1]);},
  cloud(rgb){const n=P.length,c={n,ox:560000,oy:160000,x:new Float32Array(n),y:new Float32Array(n),z:new Float32Array(n),I:new Uint16Array(n),C:new Uint8Array(n),NR:new Uint8Array(n),rgb:rgb?new Uint8Array(n*3):null};const cl=v=>Math.max(0,Math.min(255,v));P.forEach((p,i)=>{c.x[i]=p[0];c.y[i]=p[1];c.z[i]=p[2];c.NR[i]=p[6];const g=p[4]>p[3]&&p[4]>p[5]*1.3;c.I[i]=1000+100*cl((g?230:(p[3]+p[4]+p[5])/3)+G()*8);if(rgb)for(let q=0;q<3;q++)c.rgb[i*3+q]=cl(p[3+q]);});return c;}};}
const seg=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((p.x-a[0])*dx+(p.y-a[1])*dy)/(dx*dx+dy*dy||1)));return Math.hypot(p.x-a[0]-t*dx,p.y-a[1]-t*dy);};
let bad=0;const want=(F,code,truth,lim,o={})=>{const L=F.filter(f=>f.code===code),V=L.flatMap(f=>f.v),d=(p)=>Math.min(...truth.map(t=>{let m=1e9;for(let i=1;i<t.length;i++)m=Math.min(m,seg(p,t[i-1],t[i]));return m;})),w=V.length?Math.max(...V.map(d)):99;
  // how much of the true line is covered
  let n=0,h=0;for(const t of truth)for(let i=1;i<t.length;i++){const K=Math.hypot(t[i][0]-t[i-1][0],t[i][1]-t[i-1][1]);for(let q=1;q<K;q+=2){const p={x:t[i-1][0]+(t[i][0]-t[i-1][0])*q/K,y:t[i-1][1]+(t[i][1]-t[i-1][1])*q/K};n++;if(L.some(f=>{const v=f.closed?f.v.concat([f.v[0]]):f.v;for(let j=1;j<v.length;j++)if(seg(p,[v[j-1].x,v[j-1].y],[v[j].x,v[j].y])<Math.max(1,lim*1.5))return true;return false;}))h++;}}
  const cov=h/n,ok=(w<=lim||o.any)&&cov>=(o.cov||.8);if(!ok)bad++;console.log((ok?'ok   ':'FAIL ')+code.padEnd(6)+' worst '+w.toFixed(2)+' ft (limit '+lim+')  covered '+Math.round(cov*100)+'%  lines '+L.length);if(!ok&&process.env.V)for(const f of L)console.log('      ',f.v.map(v=>v.x.toFixed(1)+','+v.y.toFixed(1)).join(' ').slice(0,300),JSON.stringify(f.info));};
const none=(F,codes)=>{for(const c of codes){const n=F.filter(f=>f.code===c&&f.on);if(n.length){bad++;console.log('FAIL  stray '+c+' ×'+n.length);if(process.env.V)for(const f of n)console.log('      ',(f.v||[f]).map(v=>v.x.toFixed(1)+','+v.y.toFixed(1)).join(' ').slice(0,300),JSON.stringify(f.info));}}};
const box=(a,b,c,d)=>[[a,b],[c,b],[c,d],[a,d],[a,b]],D=+process.env.DENS||16,which=process.argv[2];
const go=(name,c,opt)=>{const r=E.extract(c,{ground:'filter',...opt});console.log('--- '+name+': '+c.n+' points, '+r.stats.ms+' ms, '+(r.note.join(' ')||'no notes'));const n={};r.features.forEach(f=>{n[f.code]=(n[f.code]||0)+1;});console.log(JSON.stringify(n));return r.features;};

// 1. a street with no curb: pavement, walks, drives, brick, garden, paint, fence, hedge, house, garage, deck
if(!which||which[0]==='1'){const A=scene(),pav=(x,y)=>{
    if(y>40&&y<70){if(Math.abs(y-55)<.17&&x%40<30)return'yellow';if(Math.abs(y-43)<.17)return'white';
      if(x>100&&x<220&&Math.abs(y-48)<.12&&x%9<2.5)return'red';if(x>40&&x<220&&Math.abs(y-62)<.12&&x%9<2.5)return'blue';if(x>60&&x<220&&Math.abs(y-66)<.12&&x%9<2.5)return'orange';if(Math.abs(x-90)<.12&&y>41&&y<69&&y%6<2.2)return'green';return'asph';}
    if(x>60&&x<72&&y>=70&&y<120)return'conc';if(x>150&&x<161&&y>=70&&y<118)return'asph';if(x>200&&x<211&&y>=70&&y<118)return'grav';
    if(y>78&&y<83)return'conc';if(y>25&&y<30)return'brick';if(x>100&&x<130&&y>92&&y<98)return'soil';if(y>8&&y<14&&x>100&&x<220&&Math.abs(y-10)<.12&&x%9<2.5)return'yellow';if(x>20&&x<90&&Math.abs(y-12)<.12&&x%9<2.5)return'purple';return'grass';};
  const H=[90,98,140,130],gar=[166,122,188,144],dk=[100,130,118,142];
  for(let i=0;i<240*170*D;i++){const x=R()*240,y=R()*170;if(x>H[0]&&x<H[2]&&y>H[1]&&y<H[3]){if(R()<.5)A.add(x,y,918+.3*Math.min(y-98,130-y),'wood');continue;}if(x>gar[0]&&x<gar[2]&&y>gar[1]&&y<gar[3]){if(R()<.5)A.add(x,y,910.5,'wood');continue;}if(x>dk[0]&&x<dk[2]&&y>dk[1]&&y<dk[3]){A.add(x,y,903.2,'wood');continue;}A.add(x,y,900,pav(x,y));}
  const fence=(a,b,h,k)=>{const L=Math.hypot(b[0]-a[0],b[1]-a[1]);for(let i=0;i<L*h*14;i++){const t=R();A.add(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,900+R()*h,k);}};fence([10,160],[80,160],5,'wood');fence([80,160],[80,110],5,'wood');
  for(let i=0;i<90*3*60;i++){const x=130+R()*80;A.add(x,152+3*R(),900+Math.sqrt(R())*4,'leaf',R()<.3?2:1);}
  for(let i=0;i<3*9000;i++){const a=R()*6.283,q=Math.sqrt(R());A.add(30+13*q*Math.cos(a),134+10*q*Math.sin(a),900+R()*(3+4*(1-q)),'leaf',R()<.4?2:1);}
  const rgb=which!=='1i',F=go('street without curbs'+(rgb?'':' (intensity only)'),A.cloud(rgb));
  const ln=(x0,y0,x1,y1)=>[[x0,y0],[x1,y1]],drv=(a,y1,c)=>[ln(a,70,a,y1),ln(c,70,c,y1),ln(a,y1,c,y1)];
  want(F,'RBIT',[ln(0,40,240,40),ln(0,70,240,70)],.8,{cov:.8});want(F,'RDRC',drv(60,120,72).concat(rgb?[]:drv(200,118,211)),1.3,{cov:.8});want(F,'RDRA',drv(150,118,161),1.3,{cov:.8});
  want(F,'RWLK',[ln(0,78,240,78),ln(0,83,240,83)],.8,{cov:.75});want(F,'RBCL',[ln(0,55,240,55)],.7);want(F,'RWCL',[ln(0,80.5,240,80.5)].concat(rgb?[ln(0,27.5,240,27.5)]:[]),.8,{cov:.4});
  want(F,'BGCR',[box(...gar)],.9);want(F,'BDEC',[box(...dk)],1);want(F,'TFNC',[[[10,160],[80,160],[80,110]]],.7);want(F,'THDG',[ln(130,153.5,210,153.5)],1);want(F,'TBSH',[Array.from({length:33},(_,i)=>[30+13*Math.cos(i*.19635),134+10*Math.sin(i*.19635)])],2.5);
  want(F,'RTW',[ln(0,43,240,43)],.4);
  if(rgb){want(F,'RWBK',[ln(0,25,240,25),ln(0,30,240,30)],.8);want(F,'RDRG',drv(200,118,211),1.3,{cov:.8});want(F,'TGDN',[box(100,92,130,98)],1.6);want(F,'UEL',[ln(100,48,220,48)],.4);want(F,'WML',[ln(40,62,220,62)],.4);want(F,'UTEL',[ln(60,66,220,66)],.4);want(F,'SANL',[ln(90,41,90,69)],.4,{cov:.7});want(F,'UGAS',[ln(100,10,220,10)],.4);want(F,'WIRL',[ln(20,12,90,12)],.4);}
  none(F,['RCFL','RBCB','TTW','TBW','TOP','TOE','RSTP','RR','TWE','OBDK','RGR','BHR','TPLTR','TGB','RAMP','RBRK','RCED'].concat(rgb?[]:['TGDN']));}

// 2. curbed street with ramp, steps with rail, guard rail, track, pond, canopy, planter
if(!which||which==='2'){const A=scene(),face=y=>y-50;const rampAt=x=>x>70&&x<76,z0=(x,y)=>{let z=900;const d=face(y);if(d>0){let h=.5;if(x>66&&x<80&&d<6){const u=x<70?(70-x)/4:x>76?(x-76)/4:0,r=Math.min(.5,.02+.08*d);h=r+(.5-r)*Math.min(1,u);}z+=d<.06?h*d/.06:h;}return z;};
  const st=[160,60,172],pond=(x,y)=>((x-60)/38)**2+((y-130)/24)**2;const pl=[110,64,118,70],can=[30,64,60,84];
  for(let i=0;i<240*175*D;i++){const x=R()*240,y=R()*175;let z=z0(x,y),k=y<50?'asph':y<61?'conc':'grass';if(y>50&&y<51)k='conc';if(x>100&&x<130&&y>55&&y<76)k='conc';
    const p=pond(x,y);if(y>92){if(p<1)continue;if(x<120&&p<2)z=898.6+1.9*Math.min(1,(p-1));}
    if(x>pl[0]&&x<pl[2]&&y>pl[1]&&y<pl[3]){z=902.2;k='soil';}
    if(x>145&&y>=60){const n=x>st[0]&&x<st[2]?Math.min(6,Math.floor((y-60)/1)+1)*.5:Math.min(3,Math.max(0,(y-60)*.3));z=900.5+n;if(x>st[0]&&x<st[2]&&y<66)k='conc';}
    A.add(x,y,z,k);}
  for(let i=0;i<30*20*12;i++)A.add(can[0]+30*R(),can[1]+20*R(),911,'steel');
  const rail=(a,b,h0,h1,k,z)=>{const L=Math.hypot(b[0]-a[0],b[1]-a[1]);for(let i=0;i<L*(h1-h0)*40;i++){const t=R();A.add(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,(z?z(t):900)+h0+R()*(h1-h0),k);}};
  rail([20,46.5],[130,46.5],1.6,2.5,'steel');for(let x=20;x<130;x+=6.25)rail([x,46.3],[x,46.8],0,2.5,'steel');
  rail([161,59],[161,67],2.6,2.95,'steel',t=>900.5+Math.max(0,Math.min(3,t*8-1)*.5*1));for(const y of[59.2,62.5,66.8])rail([161,y],[161,y+.15],0,2.9,'steel',()=>900.5+Math.max(0,Math.min(3,(y-60)*.5)));
  for(const y of[150,154.9])for(let i=0;i<110*130;i++){A.add(147+91*R(),y+(R()-.5)*.24,901.0+(R()<.7?.55+.0:R()*.55)+2.5-0,'steel');}
  const F=go('curbed street',A.cloud(true));const ln=(a,b,c,d)=>[[a,b],[c,d]];
  want(F,'RTOC',[ln(0,50.1,240,50.1)],.4);want(F,'RAMP',[box(68.5,50.4,77.5,57)],1.6,{cov:.6});want(F,'RSTP',[0,1,2,3,4,5].map(i=>ln(160,60+i,172,60+i)),.7);want(F,'RGR',[ln(20,46.5,130,46.5)],.6);want(F,'BHR',[ln(161,59,161,67)],1.2,{cov:.6});want(F,'RR',[ln(147,150,238,150),ln(147,154.9,238,154.9)],2);
  want(F,'TWE',[Array.from({length:65},(_,i)=>[60+38*Math.cos(i*.09817),130+24*Math.sin(i*.09817)])],1.6);want(F,'BCAN',[box(...can)],.8);want(F,'TPLTR',[box(...pl)],.7);none(F,['BLD','OBDK','TFNC','THDG','UEL','UGAS','WML','SANL','UTEL','WIRL','RTW']);}

// 3. a bridge over a creek, two wire levels on one pole line, a wood, a tall bank with its middle, a gentle grade break
if(!which||which==='3'){const A=scene(),zg=(x,y)=>{if(y<90){const d=Math.abs(x-100);return d<25?885:d<55?885+(d-25)*.5:900;}let z=900;if(y>230)z=900+Math.min(14,(y-230)*.4);return z;};const zz=(x,y)=>{let z=y<90?zg(x,y):y<130?900-(1-(y-90)/40)*(900-zg(x,89)):zg(x,y);if(y>130&&x>120)z+=(x-120)*.13*Math.min(1,(y-130)/40);return z;};
  const wood=(x,y)=>x>10&&x<100&&y>140&&y<225;const onD=(x,y)=>x>48&&x<152&&y>30&&y<62,Dn=+process.env.DENS||9;
  for(let i=0;i<220*300*Dn;i++){const x=R()*220,y=R()*300;if(onD(x,y)){A.add(x,y,900,'conc');if(R()<.35)A.add(x,y,zz(x,y),'grass');continue;}if(wood(x,y)&&R()<.5)continue;A.add(x,y,zz(x,y),y>30&&y<62&&(x<48||x>152)?'asph':'grass');}
  for(const y of[30.4,61.6])for(let i=0;i<104*3*20;i++)A.add(48+104*R(),y+(R()-.5)*.8,900+3*R(),'conc');for(let i=0;i<9000;i++){const q=R()*70,o=q<30?[98.5,31+q]:q<35?[98.5+3*(q-30)/5,61]:q<65?[101.5,31+q-35]:[98.5+3*(q-65)/5,31];A.add(o[0],o[1],885+R()*13.5,'conc');}
  for(let a=0;a<4;a++)for(let d=0;d<4;d++){const X=22+a*22,Y=150+d*20;for(let i=0;i<4500;i++){const u=R()*6.283,v=Math.acos(2*R()-1),q=12.5*Math.cbrt(R());A.add(X+q*Math.sin(v)*Math.cos(u),Y+q*Math.sin(v)*Math.sin(u),924+q*Math.cos(v),'leaf',2);}for(let i=0;i<600;i++){const u=R()*6.283;A.add(X+.5*Math.cos(u),Y+.5*Math.sin(u),900+R()*13,'wood');}}
  const po=[[10,112],[110,112],[210,112]];const zp=p=>zz(p[0],p[1]);for(const p of po){for(let k=0;k<1800;k++){const a=R()*6.283;A.add(p[0]+.45*Math.cos(a),p[1]+.45*Math.sin(a),zp(p)+R()*38,'wood');}for(let k=0;k<300;k++)A.add(p[0],p[1]-4+8*R(),zp(p)+36,'wood');}
  for(let i=0;i<2;i++)for(const[o,h]of[[-3.5,36],[0,36],[3.5,36],[.6,24]])for(let t=0;t<=1;t+=.004){const a=po[i],b=po[i+1];A.add(a[0]+(b[0]-a[0])*t,a[1]+o,zp(a)+(zp(b)-zp(a))*t+h-8*t*(1-t),'steel');}
  const F=go('bridge, wires, wood, bank',A.cloud(true),{maxBldg:120});const ln=(a,b,c,d)=>[[a,b],[c,d]];
  want(F,'OBDK',[box(48,30,152,62)],2.5);want(F,'OABT',[ln(48,30,48,62),ln(152,30,152,62)],2.5);want(F,'OPRP',[ln(48,30.4,152,30.4),ln(48,61.6,152,61.6)],2.5);want(F,'OPIR',[box(98.5,31,101.5,61)],1);want(F,'UOHE',[po],.3);want(F,'UOHT',[po],.3);want(F,'TRL',[box(11,139,99,221)],7,{cov:.7});want(F,'TMS',[ln(0,247.5,118,247.5)].concat([60,140].flatMap(x=>[-1,1].map(q=>ln(x+q*3,0,x+q*3,88)))),6,{cov:.6,any:true});want(F,'TGB',[ln(120,165,120,226)],6,{any:true,cov:.6});none(F,['BLD','BDEC','TWE','RSTP','RR','TFNC','THDG']);}

// 4. concrete, brick and gravel roads, a brick drive, and a curbed street with asphalt curb on one side and an outwalk on the other
if(!which||which==='4'){const A=scene();for(let i=0;i<220*200*D;i++){const x=R()*220,y=R()*200;let k='grass',z=900;if(y>10&&y<34)k='conc';if(y>55&&y<79)k='brick';if(y>100&&y<124){k='grav';z+=G()*.04;}if(x>90&&x<101&&y>=79&&y<92)k='brick';
    if(y>150&&y<180)k='asph';else if(y>=180){z+=Math.min(.5,(y-180)*8);if(y<186)k='conc';}else if(y<=150&&y>140){z+=Math.min(.5,(150-y)*8);if(y>149.3)k='asph';}else if(y>130&&y<=140)z+=.5*(y-130)/10;A.add(x,y,z,k);}
  const F=go('other road surfaces',A.cloud(true)),ln=(y)=>[[0,y],[220,y]];
  want(F,'RCED',[ln(10),ln(34)],.8);want(F,'RBRK',[ln(55),ln(79)],.8);want(F,'RGED',[ln(100),ln(124)],.8);want(F,'RCCL',[ln(22)],.6);want(F,'RPCL',[ln(67)],.6);want(F,'RGCL',[ln(112)],.6);want(F,'RBCL',[ln(165)],.6);want(F,'RDRB',[[[90,79],[90,92],[101,92],[101,79]]],1.3);want(F,'RMONO',[ln(186)],.8);want(F,'RTOC',[ln(180.1)],.4);want(F,'RBTC',[ln(149.9)],.4);none(F,['TOP','BDEC','TFNC','RSTP','RR','UEL','UTEL','UGAS']);}
process.exitCode=bad?1:0;console.log(bad?bad+' checks failed':'all checks passed');
