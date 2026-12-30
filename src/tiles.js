/* Points on screen by distance: the background thread keeps the scan in square tiles, the page holds only what the view needs.
   Inside a tile the points are spread so that its first n points are an even sample of all of them. Level 0 is a thin
   overview, and each level doubles it, so near tiles hold every point and far ones a few. */
function CSTPTiles(){
'use strict';
const KEYS=['x','y','z','I','C','NR'];
/* puts the points of c in tile order (no second copy is kept) and describes the tiles */
function arrange(c,b,base){const n=c.n,W=Math.max(1,b.x1-b.x0),H=Math.max(1,b.y1-b.y0);let T=Math.max(15,Math.sqrt(W*H/Math.max(1,n/16000)));while((Math.floor(W/T)+1)*(Math.floor(H/T)+1)>2500)T*=1.2;
  const nx=Math.floor(W/T)+1,ny=Math.floor(H/T)+1,at=i=>Math.min(ny-1,(c.y[i]-b.y0)/T|0)*nx+Math.min(nx-1,(c.x[i]-b.x0)/T|0),num=new Uint32Array(nx*ny);for(let i=0;i<n;i++)num[at(i)]++;
  const pos=new Uint32Array(nx*ny);for(let k=1;k<num.length;k++)pos[k]=pos[k-1]+num[k-1];const o=pos.slice(),ord=new Uint32Array(n);
  // stepping through the file by a step that shares no factor with n visits every point once, far from the last one
  let st=Math.max(1,Math.floor(n*.6180339887));const g=(a,d)=>d?g(d,a%d):a;while(g(st,n)!==1)st++;for(let i=0,p=0;i<n;i++){ord[pos[at(p)]++]=p;p+=st;if(p>=n)p-=n;}
  for(const k of KEYS){const a=c[k],q=new a.constructor(n);for(let i=0;i<n;i++)q[i]=a[ord[i]];c[k]=q;}if(c.rgb){const a=c.rgb,q=new Uint8Array(n*3);for(let i=0;i<n;i++){const p=ord[i]*3;q[i*3]=a[p];q[i*3+1]=a[p+1];q[i*3+2]=a[p+2];}c.rgb=q;}
  const tiles=[];for(let k=0;k<num.length;k++){if(!num[k])continue;const x0=b.x0+(k%nx)*T,y0=b.y0+((k/nx)|0)*T,seen=new Uint8Array(64);let z0=1e9,z1=-1e9,m=0;for(let i=o[k],e=o[k]+num[k];i<e;i++){const z=c.z[i];if(z<z0)z0=z;if(z>z1)z1=z;const q=Math.min(7,(c.y[i]-y0)/T*8|0)*8+Math.min(7,(c.x[i]-x0)/T*8|0);if(!seen[q]){seen[q]=1;m++;}}
    tiles.push({o:o[k],n:num[k],x0,y0,z0,z1,a:T*T*m/64});}
  const tot=Math.min(n,base||250000);for(const t of tiles)t.b=Math.max(1,Math.min(t.n,Math.ceil(tot*t.n/n)));return{T,tiles};}
const upto=(t,l)=>Math.min(t.n,t.b*2**l),top=t=>Math.max(0,Math.ceil(Math.log2(t.n/t.b)));
/* one level of one tile, packed small: 2 bytes for each of x, y, z */
function chunk(c,S,t,l,cls){const K=c.K||c.C,from=l?upto(t,l-1):0,n=upto(t,l)-from,d={l,n,X:new Uint16Array(n),Y:new Uint16Array(n),Z:new Uint16Array(n),I:new Uint16Array(n),C:new Uint8Array(n),g:new Uint8Array(n),rgb:c.rgb?new Uint8Array(n*3):null},k=65535/S.T,q=65535/Math.max(.01,t.z1-t.z0);
  for(let i=0,p=t.o+from;i<n;i++,p++){d.X[i]=(c.x[p]-t.x0)*k;d.Y[i]=(c.y[p]-t.y0)*k;d.Z[i]=(c.z[p]-t.z0)*q;d.I[i]=c.I[p];d.C[i]=K[p];d.g[i]=cls?cls(p):0;if(d.rgb){d.rgb[i*3]=c.rgb[p*3];d.rgb[i*3+1]=c.rgb[p*3+1];d.rgb[i*3+2]=c.rgb[p*3+2];}}return d;}
/* the level each tile should have. v: {x,y the spot looked at, range ft, s pixels per ft, seen(tile), max points, and in perspective dist(tile) in ft and grow(tile), its size against that at the spot}. Full detail inside the range, then less with distance. */
function plan(S,v){const L=new Uint8Array(S.tiles.length),D=S.tiles.map(t=>v.dist?v.dist(t):Math.hypot(Math.max(t.x0-v.x,0,v.x-t.x0-S.T),Math.max(t.y0-v.y,0,v.y-t.y0-S.T))),on=S.tiles.map(t=>v.seen(t)),G=S.tiles.map(t=>v.grow?v.grow(t)**2:1);let k=1,n=0;
  for(let i=0;i<40;i++){n=0;S.tiles.forEach((t,j)=>{let l=0;if(on[j]&&v.max>0){const far=D[j]>v.range?(v.range/D[j])**2:1,want=Math.min(t.n,t.a*v.s*v.s*2*G[j])*far*k;l=Math.min(top(t),Math.max(0,Math.ceil(Math.log2(want/t.b)-.15)));}L[j]=l;n+=upto(t,l);});if(n<=v.max||!(v.max>0))break;k*=.7;}
  return{L,n,D};}
/* every k-th point, for a quick first look */
function thin(c,k){const n=Math.ceil(c.n/k),o={...c,n};for(const q of KEYS){const a=c[q],w=o[q]=new a.constructor(n);for(let i=0;i<n;i++)w[i]=a[i*k];}if(c.rgb){o.rgb=new Uint8Array(n*3);for(let i=0;i<n;i++)for(let j=0;j<3;j++)o.rgb[i*3+j]=c.rgb[i*k*3+j];}return o;}
return{arrange,chunk,plan,thin,upto,top};
}
if(typeof module!=='undefined')module.exports=CSTPTiles;
