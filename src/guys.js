/* Guy wires, guy poles, and how a pole leans. H = helpers shared by engine.js. Pure computation, no DOM. Units: US survey feet.

   A down guy runs from high on a pole to an anchor in the ground, straight or drooping a little. A scan often holds only pieces
   of one, so a line is fitted through the pieces there are and carried on, up to the pole and down to the ground: the anchor is
   where it meets it. A guy can also come down from the tip of a short arm (a sidewalk guy), or run across from the top of a
   power pole to a guy pole, which has its own down guy.

   Guying practice it goes by, from RUS Bulletin 1724E-153 (USDA Rural Utilities Service):
   - a 1:1 lead to height (45°) is preferred, and the angle between guy and pole should be 45° or more (sec. 8.1, 12);
   - leads under 15 ft are not recommended (sec. 14.16);
   - a dead-end guy is in line with the conductors, on the far side; a line-angle guy is on the bisector (sec. 5.4.1, 5.4.4);
   - anchors are at least 5 ft apart in soil (sec. 13).
   A guy pole carries no conductors, only the span guy from the top of the line pole (Clark Public Utilities guying standard 0700). */
function CSTPGuys(H){
'use strict';
const{Index,med,clamp,circleLS}=H,hyp=Math.hypot,D2R=Math.PI/180,TAU=2*Math.PI;

/* survey bearing, 0 north, clockwise, degrees */
const bearing=(dx,dy)=>(Math.atan2(dx,dy)/D2R+360)%360;
const turn=(a,b)=>{const d=Math.abs(((a-b)%360+540)%360-180);return d;};

/* ---------- the lean of a pole, from the side of it the scanner saw ----------
   Slices 2 ft apart, from 2 ft up to below the crossarm. In each a circle is fitted to the arc that was scanned, usually a third
   to a half of the way round. The radius is then held to one that tapers evenly up the pole, which steadies a centre seen from
   one side only, and a straight axis is fitted through the centres. */
function axis(c,S,I,p){
  const hg=S.hg,top=Math.max(6,Math.min(p.H-4,p.H*.82)),C=[];let x0=p.x,y0=p.y,ax=0,ay=0;
  const fitAxis=()=>{let w=0,sh=0,shh=0,sx=0,sy=0,shx=0,shy=0;for(const s of C){const q=s.n*s.cov;w+=q;sh+=q*s.h;shh+=q*s.h*s.h;sx+=q*s.x;sy+=q*s.y;shx+=q*s.h*s.x;shy+=q*s.h*s.y;}
    const d=w*shh-sh*sh;if(C.length<2||d<1e-6){if(C.length){x0=sx/w;y0=sy/w;}return;}ax=(w*shx-sh*sx)/d;ay=(w*shy-sh*sy)/d;x0=(sx-ax*sh)/w;y0=(sy-ay*sh)/w;};
  for(let h=2;h<=top;h+=2){const px=x0+ax*h,py=y0+ay*h,sl=[];I.each(px,py,1.4,i=>{if(hg[i]>=h-.9&&hg[i]<h+.9)sl.push([c.x[i],c.y[i]]);});
    if(sl.length<8)continue;let f=null,s=sl;for(let it=0;it<4&&s.length>=8;it++){f=circleLS(s,0,s.length-1);if(!f)break;const e=s.map(q=>Math.abs(hyp(q[0]-f.x,q[1]-f.y)-f.r)),t=Math.max(.05,2.5*med(e));s=s.filter((_,i)=>e[i]<=t);}
    if(!f||f.r<.1||f.r>1.15||hyp(f.x-px,f.y-py)>1.2||s.length<8)continue;
    const a=s.map(q=>Math.atan2(q[1]-f.y,q[0]-f.x)).sort((u,v)=>u-v);let gap=a[0]+TAU-a[a.length-1];for(let i=1;i<a.length;i++)gap=Math.max(gap,a[i]-a[i-1]);const cov=(TAU-gap)/TAU;
    if(cov<.18)continue;
    // how far the middle of the arc bulges from the line between its ends: a pole bulges, a flat piece of wall does not
    const ia=s.map(q=>Math.atan2(q[1]-f.y,q[0]-f.x)),lo=s[ia.indexOf(Math.min(...ia))],hi=s[ia.indexOf(Math.max(...ia))],cl=hyp(hi[0]-lo[0],hi[1]-lo[1])||1,sg=s.map(q=>Math.abs((q[0]-lo[0])*(hi[1]-lo[1])-(q[1]-lo[1])*(hi[0]-lo[0]))/cl).sort((u,v)=>u-v)[Math.floor(s.length*.9)];
    C.push({h,x:f.x,y:f.y,r:f.r,n:s.length,cov,pts:s,sag:sg});if(C.length%3===0)fitAxis();}
  if(C.length<3)return null;
  // one radius that tapers evenly up the pole
  {const rs=C.map(s=>[s.h,s.r]),mh=rs.reduce((a,q)=>a+q[0],0)/rs.length,mr=med(rs.map(q=>q[1]));let num=0,den=0;for(const[h,r]of rs){num+=(h-mh)*(r-mr);den+=(h-mh)*(h-mh);}const k=clamp(den?num/den:0,-.02,0);
    for(const s of C){const r=clamp(mr+k*(s.h-mh),.1,1.15);let cx=s.x,cy=s.y;
      for(let it=0;it<6;it++){let gx=0,gy=0,n=0;for(const q of s.pts){const dx=cx-q[0],dy=cy-q[1],d=hyp(dx,dy)||1e-6,e=d-r;gx+=e*dx/d;gy+=e*dy/d;n++;}cx-=gx/n;cy-=gy/n;}
      s.x=cx;s.y=cy;s.r=r;s.e=Math.sqrt(s.pts.reduce((a,q)=>a+(hyp(q[0]-cx,q[1]-cy)-r)**2,0)/s.pts.length);}}
  fitAxis();
  // drop slices off the axis (a bracket, a sign, a guy) and fit again
  {const off=C.map(s=>hyp(s.x-x0-ax*s.h,s.y-y0-ay*s.h)),t=Math.max(.08,3*med(off));for(let i=C.length-1;i>=0;i--)if(off[i]>t)C.splice(i,1);if(C.length<3)return null;fitAxis();}
  const res=C.map(s=>hyp(s.x-x0-ax*s.h,s.y-y0-ay*s.h)),rms=Math.sqrt(res.reduce((a,v)=>a+v*v,0)/res.length),hs=C.map(s=>s.h),span=Math.max(...hs)-Math.min(...hs);
  const mh=hs.reduce((a,v)=>a+v,0)/hs.length,sxx=hs.reduce((a,v)=>a+(v-mh)**2,0),se=C.length>2&&sxx>0?rms/Math.sqrt(sxx)*Math.sqrt(C.length/(C.length-2)):1;
  // which side the scanner saw: from the centre towards the middle of the points
  let vx=0,vy=0;for(const s of C)for(const q of s.pts){vx+=q[0]-s.x;vy+=q[1]-s.y;}
  const t=hyp(ax,ay),cov=med(C.map(s=>s.cov));
  const sag=med(C.map(s=>s.sag)),flat=sag<.2&&sag<.35*med(C.map(s=>s.r));
  return{flat,sag,x:x0,y:y0,ax,ay,lean:Math.atan(t)/D2R,dir:t>1e-6?bearing(ax,ay):0,off:t*p.H,se:Math.atan(se)/D2R,rms,slices:C.length,span,cov,r:med(C.map(s=>s.r)),seen:bearing(vx,vy)};}

/* how sure the lean is: Good, Fair or Low. A lean towards or away from the scanner is told less well than one across its view */
function leanSure(a){if(!a)return'none';if(a.flat)return'Low';const s=a.slices>=8&&a.cov>=.3&&a.se<.35&&a.span>=14?'Good':a.slices>=5&&a.se<.8&&a.span>=8?'Fair':'Low';return s;}

/* ---------- guy wires ---------- */
function find(c,b,S,P,poles,say){
  const hg=S.hg,out={guys:[],stubs:[],axes:[]};if(!poles.length)return out;say('Looking for guy wires and how poles lean');
  // one point in each half-foot cell is enough to find a wire, and keeps a dense scan quick
  const seen=new Set(),one=[],all=[],K=(x,y,z)=>(Math.floor(z*2)*1e6+Math.floor((y-b.y0)*2))*1e5+Math.floor((x-b.x0)*2);
  for(const i of S.up){const h=hg[i];if(!(h>.2&&h<120)||S.roof[i]||(S.bldg&&S.bldg(c.x[i],c.y[i],h)===1))continue;all.push(i);const k=K(c.x[i],c.y[i],h);if(seen.has(k))continue;seen.add(k);one.push(i);}
  const I=new Index(c,b,4,one),IA=new Index(c,b,2,all),own=new Uint8Array(c.n),taken=new Uint8Array(c.n);
  // the pole itself is not a wire
  for(const p of poles){const a=axis(c,S,IA,p);out.axes.push(a);const x=a?a.x:p.x,y=a?a.y:p.y,r=(a?a.r:.6)+.45;I.each(x,y,r+3.5,i=>{const h=hg[i],cx=x+(a?a.ax*h:0),cy=y+(a?a.ay*h:0);if(hyp(c.x[i]-cx,c.y[i]-cy)<r&&h<p.H+1.5)own[i]=1;});if(p.is&&p.is.L)for(const i of p.is.L)own[i]=1;}
  const PHI=[];for(let a=14;a<=86;a+=4)PHI.push(Math.tan(a*D2R));const NP=PHI.length,NT=360;
  const cand=[];
  poles.forEach((p,pi)=>{const ax=out.axes[pi],px=ax?ax.x:p.x,py=ax?ax.y:p.y,Ht=p.H+3,R=Math.min(95,2.2*p.H+15),pts=[];if(ax&&ax.flat&&!(p.spans>0))return;
    I.each(px,py,R,(i,d)=>{if(own[i]||hg[i]>Ht)return;if(d<1)return;pts.push(i);});if(pts.length<5)return;
    const n=pts.length,PS=new Float32Array(n),PT=new Float32Array(n);for(let j=0;j<n;j++){const i=pts[j];PS[j]=hyp(c.x[i]-px,c.y[i]-py);PT[j]=Math.atan2(c.y[i]-py,c.x[i]-px);}
    // every point votes for the lines through it that come from the pole: which way, how steep, how high on the pole
    // a steep wire from the tip of an arm points far above the pole, so the height on the pole goes well past its top
    const NA=Math.ceil(Ht)+62,acc=new Uint16Array(NT*NP*NA);
    for(let j=0;j<n;j++){const r=PS[j];if(r<2.5)continue;const w=Math.asin(Math.min(1,.65/r)),t0=Math.floor((PT[j]-w)/TAU*NT),t1=Math.floor((PT[j]+w)/TAU*NT),h=hg[pts[j]];
      for(let k=0;k<NP;k++){const a=h+r*PHI[k];if(a<5||a>=NA-1)continue;const ai=Math.round(a);for(let t=t0;t<=t1;t++){const q=(((t%NT)+NT)%NT*NP+k)*NA+ai;if(acc[q]<65535)acc[q]++;}}}
    const peaks=[];for(let t=0;t<NT;t++)for(let k=0;k<NP;k++)for(let a=5;a<NA;a++){const v=acc[(t*NP+k)*NA+a];if(v<5)continue;let top=true;
        for(let dt=-1;dt<=1&&top;dt++)for(let dk=-1;dk<=1&&top;dk++)for(let da=-1;da<=1;da++){if(!dt&&!dk&&!da)continue;const tt=(t+dt+NT)%NT,kk=k+dk,aa=a+da;if(kk<0||kk>=NP||aa<0||aa>=NA)continue;const u=acc[(tt*NP+kk)*NA+aa];if(u>v||u===v&&(dt*NP*NA+dk*NA+da)>0){top=false;break;}}
        if(top)peaks.push([v,t,k,a]);}
    peaks.sort((u,v)=>v[0]-u[0]);
    for(const[,t,k,a]of peaks.slice(0,40)){const g=fit(c,S,P,p,px,py,pts,PS,(t+.5)/NT*TAU,PHI[k],a,taken,IA);if(!g)continue;g.pole=pi;for(const i of g.pts)taken[i]=1;cand.push(g);}});
  // the upper half of a sidewalk guy, from high on the pole down to the tip of its arm, has no anchor of its own
  for(const g of cand)if(g.boom)for(const u of cand){if(u===g||u.pole!==g.pole||u.boom||turn(u.az,g.az)>6)continue;const z=u.f(g.boom.s);if(Math.abs(z-g.boom.h)<1.4&&u.lo>g.boom.h-1)u.upper=g;}
  // two guys to one anchor make one anchor; so does a guy found from two poles
  // anchors of one pole are at least 5 ft apart (RUS 1724E-153 sec. 13), so two closer than that are one; where they differ the
  // wire seen nearest the ground says best where it goes in
  const kept=[];for(const g of cand.filter(g=>!g.upper).sort((u,v)=>v.q-u.q)){const o=kept.find(k=>hyp(k.x-g.x,k.y-g.y)<(k.pole===g.pole?4.5:2.5));
    if(o){o.wires++;o.more.push(g);if(g.lo<o.lo-1.5&&g.n>=6){for(const k of['x','y','lead','att','deg','boom','lo','f','path','n','len'])o[k]=g[k];o.cov=Math.max(o.cov,g.cov);}continue;}g.wires=1;g.more=[];kept.push(g);}
  out.guys=kept;out.cand=cand;out.upper=cand.filter(g=>g.upper);
  // a light on an arm off the pole, high up but below the wires, to one side: it makes a light pole of a pole with wires (the city's rule)
  poles.forEach((p,pi)=>{const a=out.axes[pi];out.arms=out.arms||[];out.arms[pi]=lightArm(c,S,I,own,taken,a?a.x:p.x,a?a.y:p.y,p,kept.filter(g=>g.pole===pi&&g.boom));});
  // a guy pole: no conductors of its own, a span guy across from the top of a line pole, and a down guy that carries the pull on
  poles.forEach((g,gi)=>{if(g.spans>1||g.row)return;const ga=out.axes[gi],gx=ga?ga.x:g.x,gy=ga?ga.y:g.y,down=kept.filter(k=>k.pole===gi);let best=null;
    poles.forEach((u,ui)=>{if(ui===gi)return;const ua=out.axes[ui],ux=ua?ua.x:u.x,uy=ua?ua.y:u.y,D=hyp(gx-ux,gy-uy);if(D<12||D>130)return;
      if(g.spans===1&&!g.linked?.includes(ui))return;
      // the guy pole carries the pull on with a down guy of its own, on the far side from the line pole
      const az=bearing(gx-ux,gy-uy),pull=down.filter(k=>turn(bearing(k.x-gx,k.y-gy),az)<40);if(D>80)return;
      // with no down guy seen, the span guy has to show well, the guy pole has to be the shorter, and it has to stand off the end
      // of the line the line pole carries (RUS 1724E-153: a dead-end guy is in line with the conductors)
      if(!pull.length){if(g.spans>1||g.H>u.H-4||!(u.spans>0)||g.is&&/^(ULP|ULS)$/.test(g.is.code)&&/lamp|lantern|globe/i.test(g.is.why||''))return;const nb=(u.linked||[]).filter(k=>k!==gi);if(nb.length!==1)return;const n=poles[nb[0]];if(turn(az,bearing(ux-n.x,uy-n.y))>30)return;}
      const s=span(c,S,I,own,taken,ux,uy,u.H,gx,gy,g.H,D);if(!s)return;if(!pull.length&&s.n<12)return;const sc=s.n+(pull.length?20:0)+(u.spans>0?5:0);if(!best||sc>best.sc)best={sc,ui,D,s,pull:pull.length,az};});
    if(best)out.stubs.push({pole:gi,to:best.ui,len:best.D,n:best.s.n,hi:best.s.hi,lo:best.s.lo,pull:best.pull});});
  // the span guy itself is not a down guy: on the line pole, a wire towards the guy pole whose line meets the ground near or past it
  if(out.stubs.length){const gone=new Set();for(const st of out.stubs){const u=poles[st.to],g=poles[st.pole],ua=out.axes[st.to],ux=ua?ua.x:u.x,uy=ua?ua.y:u.y,az=bearing(g.x-ux,g.y-uy);
      for(const k of out.guys){if(k.pole===st.to&&turn(bearing(k.x-ux,k.y-uy),az)<15&&k.lead>.5*st.len)gone.add(k);if(k.pole===st.pole&&turn(bearing(k.x-g.x,k.y-g.y),(az+180)%360)<15)gone.add(k);}}
    out.guys=out.guys.filter(k=>!gone.has(k));}
  return out;}

/* the wire that the peak (direction T, slope tan, height a on the pole) stands for: fitted, carried to the pole and the ground,
   and checked to be a thin wire with clear air round it. Returns null when it is not one. */
function fit(c,S,P,p,px,py,pts,PS,T,tan,a,taken){
  const hg=S.hg,ux=Math.cos(T),uy=Math.sin(T),Q=[];
  for(let j=0;j<pts.length;j++){const i=pts[j];if(taken[i])continue;const dx=c.x[i]-px,dy=c.y[i]-py,s=dx*ux+dy*uy,e=-dx*uy+dy*ux;if(s<.4||Math.abs(e)>1)continue;const z=hg[i];if(Math.abs(z-(a-s*tan))>1.6)continue;Q.push([s,e,z,i]);}
  if(Q.length<5)return null;
  // the best straight line through two of them, then a slight droop if that fits better
  let best=null;const tries=Math.min(140,Q.length*(Q.length-1)/2);let seed=Q.length*7919+Math.round(T*1e4);const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff;};
  for(let t=0;t<tries;t++){const A=Q[Math.floor(rnd()*Q.length)],B=Q[Math.floor(rnd()*Q.length)];const ds=B[0]-A[0];if(Math.abs(ds)<.8)continue;const m=(B[2]-A[2])/ds,me=(B[1]-A[1])/ds;if(m>-.2||m<-14)continue;
    const cs=1/Math.sqrt(1+m*m);let n=0;for(const q of Q){const r=hyp((q[2]-A[2]-m*(q[0]-A[0]))*cs,q[1]-A[1]-me*(q[0]-A[0]));if(r<.32)n++;}if(!best||n>best.n)best={n,A,m,me};}
  if(!best||best.n<5)return null;
  let L=Q.filter(q=>hyp((q[2]-best.A[2]-best.m*(q[0]-best.A[0]))/Math.sqrt(1+best.m*best.m),q[1]-best.A[1]-best.me*(q[0]-best.A[0]))<.32),f,g,cq=0;
  for(let it=0;it<3;it++){const z=ls(L.map(q=>q[0]),L.map(q=>q[2]),true),e=ls(L.map(q=>q[0]),L.map(q=>q[1]),false);if(!z||!e)return null;cq=z[2];f=s=>z[0]+z[1]*s+z[2]*s*s;g=s=>e[0]+e[1]*s;
    const sl=s=>Math.sqrt(1+(z[1]+2*z[2]*s)**2);L=Q.filter(q=>hyp((q[2]-f(q[0]))/sl(q[0]),q[1]-g(q[0]))<.3);if(L.length<5)return null;}
  const s0=Math.min(...L.map(q=>q[0])),s1=Math.max(...L.map(q=>q[0])),z0=f(s0),z1=f(s1),len=hyp(s1-s0,z1-z0);if(len<2.5)return null;
  const lo=Math.min(...L.map(q=>q[2])),hi=Math.max(...L.map(q=>q[2]));
  // a wire has clear air beside it, which a branch, a crown, a roof or a fence does not
  let side=0;for(const q of Q)if(q[0]>s0-1&&q[0]<s1+1){const r=hyp(q[2]-f(q[0]),q[1]-g(q[0]));if(r>=.45&&r<1.6)side++;}
  if(side>1.2*L.length+5)return null;
  // straight on along the end of the wire when the scan stops short
  const dz0=cq?(f(s0+.01)-z0)/.01:(f(s0+1)-z0),dz1=(z1-f(s1-.01))/.01,F=s=>s<s0?z0+dz0*(s-s0):s>s1?z1+dz1*(s-s1):f(s);
  const deg=Math.atan((z0-z1)/(s1-s0))/D2R;if(deg<30||deg>87)return null;
  // up to the pole, or to the tip of an arm off it
  let boom=null,att=F(.5);const reach=Math.abs(g(.5))<1.9&&att>=Math.max(7,.28*p.H)&&att<=p.H+3;
  if(!reach){boom=arm(c,S,pts,px,py,ux,uy,F,p,taken);if(!boom)return null;att=boom.h;}
  if(!boom&&deg>76)return null;
  // and down to where it meets the ground
  let sa=null;for(let s=Math.max(s1,boom?boom.s:0);s<s1+120;s+=.1)if(F(s)<=0){sa=s;break;}if(sa===null)return null;
  const lead=sa,ex=sa-s1;if(lead<1.5||lead>1.6*att+2||ex>Math.max(40,3*len))return null;
  const x=px+ux*sa-uy*g(sa),y=py+uy*sa+ux*g(sa);if(S.bmask&&S.bmask.at(x,y)>0)return null;
  const whole=hyp(sa-(boom?boom.s:.5),att),cov=clamp(len/whole,0,1),sag=cq>0?cq*(s1-s0)*(s1-s0)/4:0;
  const q=clamp(.3+.35*Math.min(1,cov*2.2)+.2*Math.min(1,L.length/25)-.25*Math.min(1,side/(L.length+3))+(boom?-.05:0),.15,.92);
  // the wire as drawn: from where it meets the pole (or the arm) down to the ground; each step says whether scan points were there
  const sT=boom?boom.s:.5,path=[],N=Math.max(8,Math.min(40,Math.round((sa-sT)/1.5)));for(let k=0;k<=N;k++){const sv=sT+(sa-sT)*k/N;path.push([px+ux*sv-uy*g(sv),py+uy*sv+ux*g(sv),Math.max(0,F(sv)),sv>=s0&&sv<=s1?1:0]);}
  for(const sv of[s0,s1]){let k=path.findIndex(q=>{const d=(q[0]-px)*ux+(q[1]-py)*uy;return d>sv;});if(k>0)path.splice(k,0,[px+ux*sv-uy*g(sv),py+uy*sv+ux*g(sv),F(sv),1]);}
  return{x,y,az:bearing(Math.cos(T),Math.sin(T)),T,lead,att,deg,cov,len,n:L.length,sag,lo,hi,boom,f:F,q,pts:L.map(q=>q[3]),path};}

/* a short level arm from the pole, in the same direction, at the height where the guy would meet it */
function arm(c,S,pts,px,py,ux,uy,F,p,taken){const hg=S.hg;let best=null;
  for(let h=6;h<=p.H-3;h+=.5){let sb=null;for(let s=1;s<14;s+=.1)if(F(s)<=h){sb=s;break;}if(sb===null||sb<2.5||sb>13)continue;
    const bins=new Uint8Array(Math.ceil(sb)+1);let n=0;for(const i of pts){if(taken[i])continue;const dx=c.x[i]-px,dy=c.y[i]-py,s=dx*ux+dy*uy,e=-dx*uy+dy*ux;if(Math.abs(e)>.7||s<.8||s>sb+.6||Math.abs(hg[i]-h)>.35)continue;bins[Math.min(bins.length-1,Math.floor(s))]=1;n++;}
    let k=0;for(let i=1;i<bins.length;i++)k+=bins[i];const cv=k/Math.max(1,bins.length-1);if(n>=6&&cv>=.6&&(!best||cv*n>best.v))best={h,s:sb,v:cv*n,n};}
  return best;}

/* a light arm: points strung out level from the pole on one side, 4 to 15 ft, between half way up and below the crossarm,
   with no guy from its tip (that would be the strut of a sidewalk guy) */
function lightArm(c,S,I,own,taken,px,py,p,booms){const hg=S.hg,Q=[];
  I.each(px,py,22,(i,d)=>{if(own[i]||taken[i])return;const h=hg[i];if(h<Math.max(12,.42*p.H)||h>p.H-5.5)return;const r=Math.sqrt(d);if(r<1.6)return;Q.push([c.x[i]-px,c.y[i]-py,h,r]);});
  let best=null;for(let k=0;k<72;k++){const t=k/72*TAU,ux=Math.cos(t),uy=Math.sin(t),q=[];for(const v of Q){const s=v[0]*ux+v[1]*uy,e=Math.abs(-v[0]*uy+v[1]*ux);if(s>0&&e<.6)q.push([s,v[2]]);}
    if(q.length<8)continue;const rs=q.map(v=>v[0]).sort((u,v)=>u-v);let L=rs[0];if(L>3)continue;for(const r of rs){if(r-L>2.5)break;L=r;}if(L<4||L>14)continue;
    // a wire goes on past the end; an arm stops at its light
    if(rs.filter(r=>r>L+1).length>2)continue;const hs=q.filter(v=>v[0]<=L).map(v=>v[1]),spread=Math.max(...hs)-Math.min(...hs);
    const one=new Uint8Array(Math.ceil(L));for(const r of rs)if(r<=L)one[Math.min(one.length-1,Math.floor(r))]=1;let n=0;for(let i=2;i<one.length;i++)n+=one[i];const cv=n/Math.max(1,one.length-2);
    if(cv<.6||spread>3.2)continue;const az=bearing(ux,uy);if(booms.some(g=>turn(g.az,az)<15))continue;if(!best||q.length*cv>best.v)best={v:q.length*cv,len:L,h:med(hs),az};}
  return best;}

/* least squares: z = a + b s (+ c s^2 when it droops, c >= 0) */
function ls(S,Z,droop){const n=S.length;if(n<2)return null;let s1=0,s2=0,s3=0,s4=0,z0=0,z1=0,z2=0;for(let i=0;i<n;i++){const s=S[i],z=Z[i];s1+=s;s2+=s*s;s3+=s*s*s;s4+=s*s*s*s;z0+=z;z1+=s*z;z2+=s*s*z;}
  const lin=()=>{const d=n*s2-s1*s1;if(Math.abs(d)<1e-9)return null;const b=(n*z1-s1*z0)/d;return[(z0-b*s1)/n,b,0];};
  if(!droop||n<8)return lin();
  const M=[[n,s1,s2],[s1,s2,s3],[s2,s3,s4]],v=[z0,z1,z2],det=m=>m[0][0]*(m[1][1]*m[2][2]-m[1][2]*m[2][1])-m[0][1]*(m[1][0]*m[2][2]-m[1][2]*m[2][0])+m[0][2]*(m[1][0]*m[2][1]-m[1][1]*m[2][0]),D=det(M);
  if(Math.abs(D)<1e-9)return lin();const r=[0,1,2].map(k=>det(M.map((row,i)=>row.map((x,j)=>j===k?v[i]:x)))/D);
  // a guy droops a little; it never bows up, and never sags like a slack span
  if(!(r[2]>0)||r[2]>.06)return lin();const l=lin();if(!l)return r;
  const e=(q)=>{let t=0;for(let i=0;i<n;i++)t+=(Z[i]-q[0]-q[1]*S[i]-q[2]*S[i]*S[i])**2;return t;};return e(r)<.8*e(l)?r:l;}

/* a span guy from high on the line pole u across to the top of the guy pole g */
function span(c,S,I,own,taken,ux,uy,uH,gx,gy,gH,D){const hg=S.hg,vx=(gx-ux)/D,vy=(gy-uy)/D,Q=[];
  I.each((ux+gx)/2,(uy+gy)/2,D/2+1,i=>{if(own[i]||taken[i])return;const dx=c.x[i]-ux,dy=c.y[i]-uy,s=dx*vx+dy*vy,e=-dx*vy+dy*vx;if(s<1.5||s>D-1.2||Math.abs(e)>.8)return;const z=hg[i];if(z<.4*Math.min(uH,gH)||z>uH+3)return;Q.push([s,z,e]);});
  if(Q.length<4)return null;let best=null;
  for(let a=0;a<Q.length;a++)for(let b=a+1;b<Q.length&&b<a+60;b++){const A=Q[a],B=Q[b],ds=B[0]-A[0];if(Math.abs(ds)<1)continue;const m=(B[1]-A[1])/ds;if(Math.abs(m)>1)continue;const z0=A[1]-m*A[0],zD=z0+m*D;
    if(z0<.45*uH||z0>uH+2||zD<.5*gH||zD>gH+2.5)continue;let n=0;for(const q of Q)if(Math.abs(q[1]-z0-m*q[0])<.35)n++;if(!best||n>best.n)best={n,z0,zD,m};}
  if(!best||best.n<4)return null;const L=Q.filter(q=>Math.abs(q[1]-best.z0-best.m*q[0])<.35),s=L.map(q=>q[0]);if(Math.max(...s)-Math.min(...s)<2)return null;
  let side=0;for(const q of Q){const r=Math.abs(q[1]-best.z0-best.m*q[0]);if(r>.45&&r<1.5)side++;}if(side>L.length+3)return null;
  return{n:L.length,hi:best.z0,lo:best.zD};}

/* ---------- what each pole is for on its line: the end, an angle, or a straight run ----------
   With the overhead lines found, a pole at the end of a line pulls one way and wants a guy in line with the wires, on the far
   side; a pole where the line turns wants one on the bisector, on the outside of the turn (RUS 1724E-153, sec. 5.4). */
function lineRole(poles,chains){const role=poles.map(()=>null);
  for(const ch of chains){for(let k=0;k<ch.length;k++){const p=poles[ch[k]],a=k>0?poles[ch[k-1]]:null,b=k<ch.length-1?poles[ch[k+1]]:null;
    if(!a||!b){const o=a||b;role[ch[k]]={end:true,turn:0,pull:bearing(p.x-o.x,p.y-o.y)};continue;}
    const ba=bearing(a.x-p.x,a.y-p.y),bb=bearing(b.x-p.x,b.y-p.y),t=180-turn(ba,bb);
    // the outside of the turn is opposite the bisector of the two wires
    const bx=Math.sin(ba*D2R)+Math.sin(bb*D2R),by=Math.cos(ba*D2R)+Math.cos(bb*D2R);role[ch[k]]={end:false,turn:t,pull:t>2?bearing(-bx,-by):null};}}
  return role;}

/* ---------- overhead lines carried through the trees ----------
   A conductor hangs in a parabola between its supports: midspan sag D = W S² / (8 T) (RUS Bulletin 1724E-152, sec. 2.3.1),
   so its height along the line is z = zv + C (s - sv)², with C = W / (2 T). The tension is about the same along a stringing
   section, so every span of one conductor has about the same C, and sag grows with the square of the span (sec. 2.3.1:
   D = Dr (S / Sr)²). From a piece of wire seen between the trees, its lowest point and its C say where it rises to the
   height it is fixed at on the poles: there are the supports, whether the poles show or not. Unguyed poles take a line
   angle of 5° at most (RUS Bulletin 1724E-150, sec. 1b), so the line runs straight from support to support.
   W = the wire points (an Index), poles = the poles found. Returns the lines, the supports they put at known poles, and
   supports where no pole was found, with what the scan shows there. */
function lines(c,b,S,W,poles,say){const hg=S.hg,out={runs:[],at:poles.map(()=>0),hidden:[]};if(!W||!W.o||W.o.length<40)return out;say('Following overhead lines through the trees');
  // one point per foot cube
  const seen=new Set(),P=[];for(const i of W.o){const h=hg[i];if(!(h>12&&h<90))continue;const k=(Math.floor(h)*1e6+Math.floor(c.y[i]-b.y0))*1e5+Math.floor(c.x[i]-b.x0);if(seen.has(k))continue;seen.add(k);P.push(i);}
  if(P.length<40)return out;
  const NT=180,RB=1.5,used=new Uint8Array(P.length),cx=(b.x0+b.x1)/2,cy=(b.y0+b.y1)/2,RM=Math.ceil(hyp(b.x1-b.x0,b.y1-b.y0)/2/RB)+2,ca=[],sa=[];for(let t=0;t<NT;t++){ca.push(Math.cos(t*Math.PI/NT));sa.push(Math.sin(t*Math.PI/NT));}
  for(let run=0;run<24;run++){const acc=new Uint16Array(NT*(2*RM+1));let bv=0,bk=-1;
    for(let j=0;j<P.length;j++){if(used[j])continue;const x=c.x[P[j]]-cx,y=c.y[P[j]]-cy;for(let t=0;t<NT;t++){const r=Math.round((x*ca[t]+y*sa[t])/RB)+RM,k=t*(2*RM+1)+r;if(++acc[k]>bv){bv=acc[k];bk=k;}}}
    if(bv<25)break;const t=Math.floor(bk/(2*RM+1)),rho=(bk%(2*RM+1)-RM)*RB,nx=ca[t],ny=sa[t],ux=-ny,uy=nx,L=[];
    for(let j=0;j<P.length;j++){if(used[j])continue;const x=c.x[P[j]]-cx,y=c.y[P[j]]-cy;if(Math.abs(x*nx+y*ny-rho)<RB*1.3){L.push(j);}}
    for(const j of L)used[j]=1;if(L.length<25)continue;
    const Q=L.map(j=>{const i=P[j],x=c.x[i]-cx,y=c.y[i]-cy;return[x*ux+y*uy,hg[i],c.z[i]];}).sort((p,q)=>p[0]-q[0]);
    const o={x:cx+nx*rho,y:cy+ny*rho},R={o,ux,uy,n:Q.length,s0:Q[0][0],s1:Q[Q.length-1][0],pieces:[]};out.runs.push(R);
    // known poles on this line, and the height above the ground the wire is fixed at on them
    const on=[];poles.forEach((p,pi)=>{const s=(p.x-o.x)*ux+(p.y-o.y)*uy,e=Math.abs(-(p.x-o.x)*uy+(p.y-o.y)*ux);if(e<4&&s>R.s0-40&&s<R.s1+40)on.push([s,pi,p]);});
    // a pole carries this line when the wire goes on from it, 10 to 40 ft along and no higher than its top (a light arm is
    // shorter, and reads as wire too; a line passing over a shorter pole is not on it)
    const att=[];for(const[s,pi,p]of on){const go=Q.filter(q=>{const d=Math.abs(q[0]-s);return d>=10&&d<=40&&q[1]<p.H+3&&q[1]>p.H-12;}).length;if(go>=4)out.at[pi]++;const z=Q.filter(q=>Math.abs(q[0]-s)<4).map(q=>q[1]);if(z.length>=2&&go>=4)att.push(med(z));}
    // pieces: a parabola that opens upward through the wire points, between gaps of more than the trees can hide
    let k0=0;for(let k=1;k<=Q.length;k++){if(k<Q.length&&Q[k][0]-Q[k-1][0]<15)continue;const seg=Q.slice(k0,k);k0=k;if(seg.length<8||seg[seg.length-1][0]-seg[0][0]<12)continue;
      // split at the supports already known, so each piece is one span
      const cuts=on.map(v=>v[0]).filter(s=>s>seg[0][0]+5&&s<seg[seg.length-1][0]-5).sort((a,b)=>a-b),parts=[];let a=0;for(const cs of cuts){const i=seg.findIndex(q=>q[0]>cs);if(i>a){parts.push(seg.slice(a,i));a=i;}}parts.push(seg.slice(a));
      for(const g of parts){if(g.length<8||g[g.length-1][0]-g[0][0]<12)continue;const f=fitSag(g);if(f){f.g=g;R.pieces.push(f);}}}
    if(!R.pieces.length)continue;
    const goodC=R.pieces.filter(f=>f.good).map(f=>f.C);if(!goodC.length)continue;const Cm=med(goodC),ha=att.length?med(att):med(R.pieces.map(f=>f.top));
    R.C=Cm;R.att=ha;
    // a piece that shows one side of its span only: the same C as the rest of the line, and its lowest point from that
    for(const f of R.pieces)if(!f.good){const q=ls(f.g.map(p=>p[0]),f.g.map(p=>p[1]-Cm*p[0]*p[0]),false);if(!q)continue;f.sv=-q[1]/(2*Cm);f.zv=q[0]-q[1]*q[1]/(4*Cm);f.fixed=true;}
    // A support is where two spans meet: the wire rises into it from both sides, so the curves of the pieces either side
    // of a gap cross there. Under a tree over the middle of a span the two pieces are one curve and do not cross.
    const ps=R.pieces.slice().sort((p,q)=>p.s0-q.s0),z=(f,s)=>f.zv+(f.good?f.C:Cm)*(s-f.sv)**2,dz=(f,s)=>2*(f.good?f.C:Cm)*(s-f.sv);
    const add=(s,votes,win,why,weak)=>{const x=o.x+ux*s,y=o.y+uy*s;if(x<b.x0||y<b.y0||x>b.x1||y>b.y1)return;if(poles.some(p=>p.H>ha-8&&hyp(p.x-x,p.y-y)<Math.max(10,win)))return;
      const h=out.hidden.find(h=>hyp(h.x-x,h.y-y)<Math.max(12,win));if(h){h.votes+=votes;h.at.push([x,y,votes,!!weak]);if(!weak&&h.weak){h.weak=false;h.win=win;h.lat=0;}return;}if(S.bmask&&S.bmask.at(x,y)>0)return;
      out.hidden.push({x,y,votes,win,why,run:out.runs.length-1,ux,uy,az:bearing(ux,uy),att:ha,at:[[x,y,votes,!!weak]],weak:!!weak});};
    // a pole found in the gap that stands well below the wire is the bottom of a pole under the leaves, or something else
    // under the line: it does not hold the line up as far as the scan shows, so the curves still decide
    for(let k=0;k+1<ps.length;k++){const A=ps[k],B=ps[k+1];if(B.s0-A.s1<10)continue;if(on.some(v=>v[0]>A.s1-5&&v[0]<B.s0+5&&v[2].H>ha-8))continue;
      let best=null;for(let s=A.s1-5;s<=B.s0+5;s+=.5){const d=Math.abs(z(A,s)-z(B,s));if(dz(A,s)>.01&&dz(B,s)<-.01&&(!best||d<best.d))best={s,d};}
      if(best&&best.d<1.5&&Math.abs(z(A,best.s)-ha)<8){
        add(best.s,2,12,'the wires either side rise into it');continue;}
      // A piece that shows little of its span sags too little to tell which way it slopes. When the piece on the other side
      // shows its whole curve and rises into the gap from a low point well back from it, the support is in the gap; only
      // kept where an upright stands there
      if(B.s0-A.s1>60||A.good===B.good)continue;const G=A.good?A:B,rise=A.good?dz(A,A.s1)>.004&&A.sv<A.s1-15:dz(B,B.s0)<-.004&&B.sv>B.s0+15;
      if(rise&&Math.abs(z(G,A.good?A.s1:B.s0)-ha)<10)add((A.s1+B.s0)/2,1,(B.s0-A.s1)/2+3,'the wire rises into a gap in the scan under the leaves',true);}
    // the end of the line as the scan sees it, still rising: the next support is ahead, where it reaches the height it is fixed at
    for(const f of[ps[0],ps[ps.length-1]]){const right=f===ps[ps.length-1],e=right?f.s1:f.s0,sl=dz(f,e)*(right?1:-1);if(sl<.04||ha-z(f,e)<.5)continue;
      if(on.some(v=>Math.abs(v[0]-e)<15))continue;const C=f.good?f.C:Cm,half=Math.sqrt(Math.max(0,ha-f.zv)/C),s=f.sv+(right?half:-half);if(!(Math.abs(s-e)<150))continue;add(s,1,30,'the wire is still rising where the scan loses it');}}
  // A line turns at a pole, so the run of wire ends on each side of a pole hidden at the turn, and the two runs meet there.
  // Where the two runs cross, and each shows wire up to 40 ft short of the crossing, is a support; only kept where an upright
  // stands there, since the crossarm puts each wire up to a few feet off the pole and so moves the crossing
  const RS=out.runs.filter(R=>R.pieces.length&&R.att);
  for(let i=0;i<RS.length;i++)for(let j=i+1;j<RS.length;j++){const A=RS[i],B=RS[j],cr=A.ux*B.uy-A.uy*B.ux,ang=Math.asin(Math.min(1,Math.abs(cr)))*180/Math.PI;if(ang<4||ang>60||Math.abs(A.att-B.att)>10)continue;
    const dx=B.o.x-A.o.x,dy=B.o.y-A.o.y,ta=(dx*B.uy-dy*B.ux)/cr,x=A.o.x+A.ux*ta,y=A.o.y+A.uy*ta,tb=((x-B.o.x)*B.ux+(y-B.o.y)*B.uy);
    if(x<b.x0||y<b.y0||x>b.x1||y>b.y1)continue;
    const end=(R,t)=>{let d=1e9;for(const f of R.pieces){if(t>f.s0+5&&t<f.s1-5)return -1;d=Math.min(d,Math.abs(t-f.s0),Math.abs(t-f.s1));}return d;},ea=end(A,ta),eb=end(B,tb);
    if(ea<0||eb<0||ea>40||eb>40)continue;const ha=(A.att+B.att)/2;if(poles.some(p=>p.H>ha-8&&hyp(p.x-x,p.y-y)<15))continue;if(S.bmask&&S.bmask.at(x,y)>0)continue;
    const h=out.hidden.find(h=>hyp(h.x-x,h.y-y)<20);if(h){h.votes+=1;h.at.push([x,y,1,true]);if(h.weak){h.lat=Math.max(h.lat||0,8);h.win=Math.max(h.win,20);}continue;}
    out.hidden.push({x,y,votes:1,win:20,lat:8,why:'two runs of wire meet here, where the line turns',ux:A.ux,uy:A.uy,az:bearing(A.ux,A.uy),att:ha,at:[[x,y,1,true]],weak:true});}
  // what stands at each support no pole was found at: a narrow upright under the leaves, as high as the scan sees it
  if(out.hidden.length){const ids=[];for(const i of S.up){const h=hg[i];if(h>.8&&h<14&&!S.roof[i])ids.push(i);}const I=new Index(c,b,2,ids);
    for(const h of out.hidden){// the wires on a crossarm sit either side of the pole: it stands in the middle of where they say
      {const A=h.weak?h.at:h.at.filter(a=>!a[3]);if(A.length>1){let w=0,sx=0,sy=0;for(const[x,y,v]of A){sx+=x*v;sy+=y*v;w+=v;}h.x=sx/w;h.y=sy/w;}}let best=null;const W2=Math.max(6,h.win);for(let a=-W2;a<=W2;a+=1)for(let e=-(h.lat||5);e<=(h.lat||5);e+=.5){const x=h.x+h.ux*a-h.uy*e,y=h.y+h.uy*a+h.ux*e;let n1=0,n2=0;const lv=new Set();I.each(x,y,2.5,(i,d)=>{if(d<.81){n1++;lv.add(Math.floor(hg[i]/2));}else n2++;});if(n1<10||lv.size<4)continue;const sc=lv.size*n1/(n1+n2)/(1+.15*Math.abs(a)+.3*Math.abs(e));if(!best||sc>best.sc)best={sc,x,y,n1,n2,lv:lv.size};}
      if(best){const col=[];I.each(best.x,best.y,.9,i=>col.push(i));h.px=med(col.map(i=>c.x[i]));h.py=med(col.map(i=>c.y[i]));h.seen=Math.max(...col.map(i=>hg[i]));h.n=best.n1;}}}
  return out;}
/* a parabola z = zv + C (s - sv)² through the points [s, height, z] of one piece of wire: least squares, then the points
   off it dropped and fitted again. Good when it opens upward by a sag of 0.5% to 6% of a 60 to 400 ft span */
function fitSag(g){let pts=g,f=null;for(let it=0;it<3;it++){const q=ls(pts.map(p=>p[0]),pts.map(p=>p[1]),false),S0=pts.map(p=>p[0]),m=S0.reduce((a,v)=>a+v,0)/S0.length;
    // full quadratic about the middle, so the numbers stay small
    let s1=0,s2=0,s3=0,s4=0,z0=0,z1=0,z2=0;const n=pts.length;for(const p of pts){const s=p[0]-m,z=p[1];s1+=s;s2+=s*s;s3+=s*s*s;s4+=s*s*s*s;z0+=z;z1+=s*z;z2+=s*s*z;}
    const M=[[n,s1,s2],[s1,s2,s3],[s2,s3,s4]],v=[z0,z1,z2],det=A=>A[0][0]*(A[1][1]*A[2][2]-A[1][2]*A[2][1])-A[0][1]*(A[1][0]*A[2][2]-A[1][2]*A[2][0])+A[0][2]*(A[1][0]*A[2][1]-A[1][1]*A[2][0]),D=det(M);if(Math.abs(D)<1e-9)return null;
    const r=[0,1,2].map(k=>det(M.map((row,i)=>row.map((x,j)=>j===k?v[i]:x)))/D);f={a:r[0],b:r[1],C:r[2],m};const e=pts.map(p=>Math.abs(p[1]-r[0]-r[1]*(p[0]-m)-r[2]*(p[0]-m)**2));const t=Math.max(.35,2.5*med(e));const np=pts.filter((p,i)=>e[i]<=t);if(np.length<10)return null;pts=np;if(!q)break;}
  const s0=pts[0][0],s1=pts[pts.length-1][0],sv=f.C>1e-6?f.m-f.b/(2*f.C):NaN,zv=f.C>1e-6?f.a-f.b*f.b/(4*f.C):NaN,len=s1-s0;
  // the lowest point has to be on the piece or near it, or the curve says too little
  const good=f.C>4e-5&&f.C<6e-3&&sv>s0-.6*len&&sv<s1+.6*len&&pts.length>=15;if(!(f.C>0))return null;
  return{C:f.C,sv,zv,s0,s1,n:pts.length,good,top:Math.max(...pts.map(p=>p[1]))};}

/* the rotation the FBK Checker writes after a guy wire, and that Civil 3D turns the symbol by: the bearing from the guy wire
   to its pole, counted from west and the other way round (west 0, south 90, east 180, north 270). The same formula as
   bearingFromWest in FBK Checker (build 61, checked there against a field book of the owner's). */
const fromWest=(dE,dN)=>(630-bearing(dE,dN))%360;

return{find,axis,leanSure,lineRole,fromWest,bearing,turn,lines,fitSag};
}
if(typeof module!=='undefined')module.exports=CSTPGuys;
