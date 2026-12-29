/* What kind of sign a photo shows, from its colours and shape. The picture is the sign seen square on, with a narrow margin round it.
   It names only what colour and shape settle; it does not read words or numbers. */
function CSTPSigns(){
'use strict';
const TYPES=['STOP','YIELD','DO NOT ENTER','WRONG WAY','SPEED LIMIT','NO PARKING','NO TURN','ONE WAY','WARNING','SCHOOL CROSSING','PED CROSSING','ROAD WORK','STREET NAME','GUIDE','SERVICE','REGULATORY','PROHIBITION','PARKING','BUS STOP','HANDICAP PARKING','KEEP RIGHT','RAILROAD CROSSING','DEAD END','PARK','PRIVATE'];
/* a colour family for each spot. The sign's own light sets what counts as white and black */
function families(d,w,h){const n=w*h,o=new Uint8Array(n),V=[];for(let i=0;i<n;i++)V.push(Math.max(d[i*4],d[i*4+1],d[i*4+2]));const s=V.slice().sort((a,b)=>a-b),hi=Math.max(60,s[n*.97|0]);
  for(let i=0;i<n;i++){const r=d[i*4],g=d[i*4+1],b=d[i*4+2],M=V[i],m=Math.min(r,g,b),c=M-m,sat=M?c/M:0;if(!d[i*4+3])continue;const u=M===r?((g-b)/(c||1)*60+360)%360:M===g?120+(b-r)/(c||1)*60:240+(r-g)/(c||1)*60;
    if(M>.13*hi&&c>12&&(u<19||u>318)&&sat>.24)o[i]=1;else if(c>18&&M>.28*hi&&u>=19&&u<27&&sat>.45)o[i]=2;else if(c>18&&M>.25*hi&&u>=27&&u<64&&sat>.42)o[i]=3;else if(M>.5*hi&&u>=64&&u<88&&sat>.45)o[i]=4;else if(c>10&&u>=132&&u<186&&sat>.3)o[i]=5;else if(c>18&&u>=200&&u<245&&sat>.45)o[i]=6;
    else if(sat<.3&&M>.55*hi)o[i]=7;else if(M<.38*hi)o[i]=8;}
  return o;}
/* the pieces inside the sign that are not red, largest first: a area, x,y middle, len and long how stretched, fill how much of its own box it fills, dark how much of it is black */
function pieces(f,w,h){const seen=new Uint8Array(w*h),cx=w/2,cy=h/2,inn=i=>{const x=i%w,y=i/w|0;return((x-cx)/w)**2+((y-cy)/h)**2<.15;},out=[];for(let i=0;i<w*h;i++){if(seen[i]||f[i]===1||!inn(i))continue;const q=[i];seen[i]=1;let n=0,sx=0,sy=0,xx=0,yy=0,xy=0,dk=0;const C=[];while(q.length){const k=q.pop(),x=k%w,y=k/w|0;C.push([x,y]);n++;sx+=x;sy+=y;xx+=x*x;yy+=y*y;xy+=x*y;if(f[k]===8)dk++;for(const e of[k-1,k+1,k-w,k+w])if(e>=0&&e<w*h&&Math.abs(e%w-x)<2&&!seen[e]&&f[e]!==1&&inn(e)){seen[e]=1;q.push(e);}}
    if(n<.004*w*h)continue;const mx=sx/n,my=sy/n,t=.5*Math.atan2(2*(xy/n-mx*my),xx/n-mx*mx-yy/n+my*my),c=Math.cos(t),s=Math.sin(t);let a=1e9,b=-1e9,d=1e9,e=-1e9;for(const[x,y]of C){const u=x*c+y*s,v=y*c-x*s;a=Math.min(a,u);b=Math.max(b,u);d=Math.min(d,v);e=Math.max(e,v);}const L=b-a+1,H=e-d+1;out.push({a:n,x:mx,y:my,len:L,long:L/H,fill:n/L/H,dark:dk});}
  return out.sort((p,q)=>q.a-p.a);}
/* {type, q how sure, why} or null. W, H: the size of the sign in feet, when known */
function classify({data:d,width:w,height:h},W,H){const f=families(d,w,h),cx=w/2,cy=h/2,N=Array(9).fill(0);let n=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(((x-cx)/w)**2+((y-cy)/h)**2<.15){n++;N[f[y*w+x]]++;}const F=N.map(v=>v/n),wide=(W&&H?W/H:w/h),r=(type,q,why)=>({type,q:Math.min(.95,q),why});
  const share=(k,x0,x1,y0,y1)=>{let a=0,b=0;for(let y=Math.round(y0*h);y<y1*h;y++)for(let x=Math.round(x0*w);x<x1*w;x++){b++;if(f[y*w+x]===k)a++;}return b?a/b:0;};
  // a triangle, point down: red in the upper corners and nothing in the lower ones. An eight-sided sign has red in none, a plate in all
  const upC=Math.min(share(1,.08,.2,.07,.17),share(1,.8,.92,.07,.17)),loC=Math.max(share(1,.07,.2,.6,.93),share(1,.8,.93,.6,.93));if(F[1]>.09&&F[3]+F[2]<.3&&upC>.4&&loC<.12)return r('YIELD',.6+.3*upC,'a red and white triangle, point down');
  if(F[1]>.3&&F[3]+F[2]<.3){// the pale and dark pieces on the red: letters, one bar, or the two halves inside a ring
    const P=pieces(f,w,h),area=.471*w*h,[a,b]=[P[0]||{a:0},P[1]||{a:0}],bar=p=>p.a>.07*area&&p.long>2.6&&p.fill>.72&&p.len>.42*w&&Math.abs(p.x-cx)<.13*w&&Math.abs(p.y-cy)<.15*h;
    if(bar(a)||bar(b))return r('DO NOT ENTER',.6+.3*F[1],'red with a white bar');
    if(F[1]<.68&&a.a>.17*area&&b.a>.12*area&&a.fill>.45&&b.fill>.42||F[8]>.12&&F[1]<.6)return r('PROHIBITION',.6,'a red ring on white');
    if(F[1]>.42){if(wide>1.25&&upC>.5&&loC>.3)return r('WRONG WAY',.65,'a wide red plate');return r('STOP',.5+.5*F[1],'a red sign with white letters');}}
  if(F[1]>.09&&F[7]+F[0]+F[8]>.3&&F[3]+F[2]<.3){if(W&&W<1.35&&wide<.9)return r('PARKING',.5,'a small upright plate with red on white');
    // a ring: red on all four sides of a pale middle
    const ring=[share(1,.4,.6,.04,.24),share(1,.4,.6,.76,.96),share(1,.04,.24,.4,.6),share(1,.76,.96,.4,.6)];if(ring.filter(v=>v>.15).length>=3)return r('PROHIBITION',.7,'a red ring on white');}
  if(F[4]>.4)return r('SCHOOL CROSSING',.6,'bright yellow-green');if(F[2]>.4&&F[2]>1.6*F[3])return r('ROAD WORK',.55,'an orange sign');if(F[3]+F[2]>.38)return r('WARNING',.45+.5*(F[3]+F[2]),'a yellow sign');
  if(F[5]>.5)return wide>1.9?r('STREET NAME',.75,'a long green plate'):r('GUIDE',.5,'a green sign');if(F[6]>.5)return r('SERVICE',.5,'a blue sign');
  if(F[8]>.4&&F[7]>.12&&wide>2)return r('ONE WAY',.55,'a white arrow on a long black plate');if(F[7]>.45&&F[8]>.05&&F[8]<.45)return r('REGULATORY',.45,'black on white');return null;}
return{classify,families,pieces,TYPES};
}
if(typeof module!=='undefined')module.exports=CSTPSigns;
