/* The arithmetic of the photo view: what the points look like from one spot, which point a line of sight meets, and how far a photo is turned from the points.
   Directions are in county axes (x east, y north, z up). Pictures of all directions run left to right clockwise, with east in the middle and straight up at the top. */
function CSTPPano(){
'use strict';
const PI=Math.PI,TAU=2*PI;
function around(c,cls,{x,y,z}){const W=2048,H=1024,depth=new Float32Array(W*H).fill(1e9),who=new Int32Array(W*H).fill(-1);
  for(let i=0;i<c.n;i++){const dx=c.x[i]-x,dy=c.y[i]-y,dz=c.z[i]-z,d=Math.sqrt(dx*dx+dy*dy+dz*dz);if(d<.6||d>1500||cls&&cls(i)===2)continue;const u=(.5-Math.atan2(dy,dx)/TAU)*W|0,v=(.5-Math.asin(dz/d)/PI)*H|0,k=Math.min(H-1,v)*W+(u===W?0:u);if(d<depth[k]){depth[k]=d;who[k]=i;}}
  // small holes between points take the nearest neighbour, so near surfaces hide what is behind them
  for(let t=0;t<3;t++){const D=depth.slice(),Q=who.slice();for(let v=1;v<H-1;v++)for(let u=0;u<W;u++){const k=v*W+u;let n=0,b=1e9,w=-1;for(let a=-1;a<=1;a++)for(let e=-1;e<=1;e++){if(!a&&!e)continue;const q=(v+a)*W+(u+e+W)%W;if(Q[q]>=0){n++;if(D[q]<b){b=D[q];w=Q[q];}}}if(n<3||w<0)continue;if(Q[k]<0||n>=5&&D[k]>b*1.25+1&&t===0&&near(D,Q,k,W,b)){depth[k]=b;who[k]=w;}}}
  const rgba=new Uint8Array(W*H*4);let i0=0,i1=1,z0=0,z1=1;if(!c.rgb){const s=[],k=Math.max(1,c.n/20000|0);for(let i=0;i<c.n;i+=k)s.push(c.I[i]);s.sort((a,b)=>a-b);i0=s[s.length*.02|0];i1=s[s.length*.97|0];z0=z-20;z1=z+40;}const flat=!(i1>i0);
  for(let k=0;k<who.length;k++){const p=who[k];if(p<0)continue;const o=k*4;if(c.rgb){rgba[o]=c.rgb[p*3];rgba[o+1]=c.rgb[p*3+1];rgba[o+2]=c.rgb[p*3+2];}else{const t=flat?(c.z[p]-z0)/(z1-z0):(c.I[p]-i0)/(i1-i0),g=40+200*Math.sqrt(Math.max(0,Math.min(1,t)));rgba[o]=g;rgba[o+1]=g*.98;rgba[o+2]=g*.94;}rgba[o+3]=255;}
  return{w:W,h:H,depth,rgba};}
// most of the neighbours agree on a much nearer surface
function near(D,Q,k,W,b){let n=0;for(const q of[k-W-1,k-W,k-W+1,k-1,k+1,k+W-1,k+W,k+W+1])if(Q[q]>=0&&D[q]<b*1.12+.5)n++;return n>=5;}
/* the scan point on the nearest surface along a line of sight. The search starts narrow and widens only where the scan is thin */
function ray(c,cls,{x,y,z,d}){const lim=Math.tan(1.2*PI/180),T=[],A=[],J=[];for(let i=0;i<c.n;i++){const a=c.x[i]-x,b=c.y[i]-y,e=c.z[i]-z,t=a*d[0]+b*d[1]+e*d[2];if(t<.6)continue;const r2=a*a+b*b+e*e-t*t;if(r2>t*t*lim*lim||cls&&cls(i)===2)continue;T.push(t);A.push(Math.sqrt(Math.max(0,r2))/t);J.push(i);}
  for(const w of[.05,.1,.2,.4,.8,1.2]){const a=Math.tan(w*PI/180),L=[];for(let i=0;i<T.length;i++)if(A[i]<=a)L.push(i);const need=w<.4?3:w<.8?2:1;if(L.length<need)continue;L.sort((p,q)=>T[p]-T[q]);
    for(let i=0;i+need-1<L.length;i++){const t0=T[L[i]];if(T[L[i+need-1]]-t0>Math.max(.25,.012*t0))continue;let b=L[i];for(let k=i;k<L.length&&T[L[k]]-t0<=Math.max(.25,.012*t0);k++)if(A[L[k]]<A[b])b=L[k];const p=J[b];return{x:c.x[p],y:c.y[p],z:c.z[p],dist:T[b],off:A[b]*T[b]};}}
  return null;}
/* How far photo picture A has to turn (yaw, counterclockwise) and tip to match point picture B. Both are {w,h,v,ok} over the same band of height.
   It compares where the edges are, not the colours: laser intensity and daylight differ. sure is how far the best fit stands above all the others. */
function edges({w,h,v:v0,ok}){const v=new Float32Array(w*h);for(let j=0;j<h;j++)for(let i=0;i<w;i++){let s=0,n=0;for(let b=Math.max(0,j-1);b<=Math.min(h-1,j+1);b++)for(let a=-1;a<=1;a++){const k=b*w+(i+a+w)%w;if(ok[k]){s+=v0[k];n++;}}v[j*w+i]=n?s/n:0;}
  const g=new Float32Array(w*h),m=new Uint8Array(w*h);for(let j=1;j<h-1;j++)for(let i=0;i<w;i++){const k=j*w+i,l=j*w+(i+w-1)%w,r=j*w+(i+1)%w;if(!(ok[k]&&ok[l]&&ok[r]&&ok[k-w]&&ok[k+w]))continue;g[k]=Math.sqrt(Math.hypot(v[r]-v[l],v[k+w]-v[k-w]));m[k]=1;}// what is the same all the way round, such as the horizon, says nothing about the turn
  for(let j=0;j<h;j++){let s=0,n=0;for(let i=0;i<w;i++)if(m[j*w+i]){s+=g[j*w+i];n++;}for(let i=0;i<w;i++)if(m[j*w+i])g[j*w+i]-=s/n;}
  let n=0,s=0,q=0;for(let k=0;k<g.length;k++)if(m[k]){n++;s+=g[k];q+=g[k]*g[k];}const a=s/(n||1),e=Math.sqrt(Math.max(1e-9,q/(n||1)-a*a));for(let k=0;k<g.length;k++)g[k]=m[k]?(g[k]-a)/e:0;return{g,m,w,h,n};}
function fit(A,B,ys,ps){const{w,h}=A,o=[];for(const p of ps)for(const y of ys){let s=0,n=0;for(let j=Math.max(0,p);j<Math.min(h,h+p);j++)for(let i=0;i<w;i++){const k=j*w+i;if(!B.m[k])continue;const q=(j-p)*w+((i+y)%w+w)%w;if(!A.m[q])continue;s+=A.g[q]*B.g[k];n++;}o.push({y,p,s:n>200?s/n:-1});}return o;}
function lineup(coarse,fine){const A=edges(coarse[0]),B=edges(coarse[1]);if(B.n<800)return null;const w=A.w,all=fit(A,B,Array.from({length:w},(_,i)=>i),[-2,-1,0,1,2]),best=all.reduce((a,b)=>b.s>a.s?b:a),row=all.filter(o=>o.p===best.p),m=row.reduce((s,o)=>s+o.s,0)/w,sd=Math.sqrt(row.reduce((s,o)=>s+(o.s-m)**2,0)/w)||1,apart=o=>{const d=Math.abs(o.y-best.y);return Math.min(d,w-d)>w/60;},next=Math.max(...row.filter(apart).map(o=>o.s));
  const k=fine[0].w/w,F=edges(fine[0]),G=edges(fine[1]),ys=[],ps=[];for(let i=-k-1;i<=k+1;i++){ys.push(best.y*k+i);ps.push(best.p*k+i);}const all2=fit(F,G,ys,ps),f=all2.reduce((a,b)=>b.s>a.s?b:a),W=F.w,sub=(dy,dp)=>{const g=e=>(all2.find(o=>o.y===f.y+dy*e&&o.p===f.p+dp*e)||{s:-9}).s,a=g(-1),b=g(1);return a>-1&&b>-1&&a+b<2*f.s?(a-b)/(2*(a+b-2*f.s)):0;};let yaw=(f.y+sub(1,0))*TAU/W;if(yaw>PI)yaw-=TAU;return{yaw,tip:(f.p+sub(0,1))*TAU/W,sure:(best.s-m)/sd,lead:(best.s-next)/sd,score:f.s};}
return{around,ray,lineup};
}
if(typeof module!=='undefined')module.exports=CSTPPano;
