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
    if(!f||f.r<.18||f.r>1.15||hyp(f.x-px,f.y-py)>1.2||s.length<8)continue;
    const a=s.map(q=>Math.atan2(q[1]-f.y,q[0]-f.x)).sort((u,v)=>u-v);let gap=a[0]+TAU-a[a.length-1];for(let i=1;i<a.length;i++)gap=Math.max(gap,a[i]-a[i-1]);const cov=(TAU-gap)/TAU;
    if(cov<.18)continue;
    // how far the middle of the arc bulges from the line between its ends: a pole bulges, a flat piece of wall does not
    const ia=s.map(q=>Math.atan2(q[1]-f.y,q[0]-f.x)),lo=s[ia.indexOf(Math.min(...ia))],hi=s[ia.indexOf(Math.max(...ia))],cl=hyp(hi[0]-lo[0],hi[1]-lo[1])||1,sg=s.map(q=>Math.abs((q[0]-lo[0])*(hi[1]-lo[1])-(q[1]-lo[1])*(hi[0]-lo[0]))/cl).sort((u,v)=>u-v)[Math.floor(s.length*.9)];
    C.push({h,x:f.x,y:f.y,r:f.r,n:s.length,cov,pts:s,sag:sg});if(C.length%3===0)fitAxis();}
  if(C.length<3)return null;
  // one radius that tapers evenly up the pole
  {const rs=C.map(s=>[s.h,s.r]),mh=rs.reduce((a,q)=>a+q[0],0)/rs.length,mr=med(rs.map(q=>q[1]));let num=0,den=0;for(const[h,r]of rs){num+=(h-mh)*(r-mr);den+=(h-mh)*(h-mh);}const k=clamp(den?num/den:0,-.02,0);
    for(const s of C){const r=clamp(mr+k*(s.h-mh),.18,1.15);let cx=s.x,cy=s.y;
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
    if(o){o.wires++;o.more.push(g);if(g.lo<o.lo-1.5&&g.n>=6){for(const k of['x','y','lead','att','deg','boom','lo','f'])o[k]=g[k];o.cov=Math.max(o.cov,g.cov);}continue;}g.wires=1;g.more=[];kept.push(g);}
  out.guys=kept;out.cand=cand;out.upper=cand.filter(g=>g.upper);
  // a light on an arm off the pole, high up but below the wires, to one side: it makes a light pole of a pole with wires (the city's rule)
  poles.forEach((p,pi)=>{const a=out.axes[pi];out.arms=out.arms||[];out.arms[pi]=lightArm(c,S,I,own,taken,a?a.x:p.x,a?a.y:p.y,p,kept.filter(g=>g.pole===pi&&g.boom));});
  // a guy pole: no conductors of its own, a span guy across from the top of a line pole, and a down guy that carries the pull on
  poles.forEach((g,gi)=>{if(g.spans>1||g.row)return;const ga=out.axes[gi],gx=ga?ga.x:g.x,gy=ga?ga.y:g.y,down=kept.filter(k=>k.pole===gi);let best=null;
    poles.forEach((u,ui)=>{if(ui===gi)return;const ua=out.axes[ui],ux=ua?ua.x:u.x,uy=ua?ua.y:u.y,D=hyp(gx-ux,gy-uy);if(D<12||D>130)return;
      if(g.spans===1&&!g.linked?.includes(ui))return;
      // the guy pole carries the pull on with a down guy of its own, on the far side from the line pole
      const az=bearing(gx-ux,gy-uy),pull=down.filter(k=>turn(bearing(k.x-gx,k.y-gy),az)<40);if(!pull.length||D>80)return;
      const s=span(c,S,I,own,taken,ux,uy,u.H,gx,gy,g.H,D);if(!s)return;if(!pull.length&&s.n<8)return;const sc=s.n+(pull.length?20:0)+(u.spans>0?5:0);if(!best||sc>best.sc)best={sc,ui,D,s,pull:pull.length,az};});
    if(best)out.stubs.push({pole:gi,to:best.ui,len:best.D,n:best.s.n,hi:best.s.hi,lo:best.s.lo,pull:best.pull});});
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
  return{x,y,az:bearing(Math.cos(T),Math.sin(T)),T,lead,att,deg,cov,len,n:L.length,sag,lo,hi,boom,f:F,q,pts:L.map(q=>q[3])};}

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
  for(let a=0;a<Q.length;a++)for(let b=a+1;b<Q.length&&b<a+60;b++){const A=Q[a],B=Q[b],ds=B[0]-A[0];if(Math.abs(ds)<1)continue;const m=(B[1]-A[1])/ds;if(Math.abs(m)>.6)continue;const z0=A[1]-m*A[0],zD=z0+m*D;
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

/* the rotation the FBK Checker writes after a guy wire, and that Civil 3D turns the symbol by: the bearing from the guy wire
   to its pole, counted from west and the other way round (west 0, south 90, east 180, north 270). The same formula as
   bearingFromWest in FBK Checker (build 61, checked there against a field book of the owner's). */
const fromWest=(dE,dN)=>(630-bearing(dE,dN))%360;

return{find,axis,leanSure,lineRole,fromWest,bearing,turn};
}
if(typeof module!=='undefined')module.exports=CSTPGuys;
