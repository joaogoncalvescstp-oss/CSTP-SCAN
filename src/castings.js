/* Iron set flush in the street: manhole covers and drain grates. A small network looks at a picture of the ground made from the points.
   Trained by tools/castings.py on SUD-ROAD (Santiago Urban Dataset, CC BY 4.0), where 124 covers and 109 drains were marked by hand.
   What a cover carries (storm, sanitary, water) cannot be told from above, so it is coded as an unknown manhole. Pure computation, no DOM. */
function CSTPCastings(H,NET){
'use strict';
const hyp=Math.hypot,CELL=.2,MIN=15;
/* what the points carry: laser brightness where the file has it, else colour as grey */
function channel(c){const n=c.n,st=Math.max(1,Math.floor(n/4000)),spread=f=>{const s=new Set();let lo=1e9,hi=-1e9;for(let i=0;i<n;i+=st){const v=f(i);s.add(v);if(v<lo)lo=v;if(v>hi)hi=v;}return hi>lo?s.size:0;};if(c.I&&spread(i=>c.I[i])>12)return{name:'laser',at:i=>c.I[i]};const g=i=>c.rgb[3*i]*.3+c.rgb[3*i+1]*.59+c.rgb[3*i+2]*.11;return c.rgb&&spread(g)>12?{name:'colour',at:g}:null;}
/* flat ground, with brightness as steps above or below the bare pavement near by: the darker part of what lies within a few feet, as paint is brighter */
function flat(c,b,S,C,most){const id=[],dz=[],dem=S.dem,every=Math.max(1,S.dens/(most||250));let turn=0;for(let i=0;i<c.n;i++){if(c.C[i]===7||c.C[i]===18||S.roof&&S.roof[i])continue;const h=c.z[i]-dem.bil(c.x[i],c.y[i]);if(!(h<.2&&h>-.6))continue;if(++turn<every)continue;turn-=every;id.push(i);dz.push(h);}
  const G=3,K=60,nx=Math.ceil((b.x1-b.x0)/G)+1,ny=Math.ceil((b.y1-b.y0)/G)+1,B=new Float32Array(nx*ny*K),cnt=new Uint32Array(nx*ny),n=id.length,x=new Float32Array(n),y=new Float32Array(n),V=new Float32Array(n);
  for(let q=0;q<n;q++){const i=id[q];x[q]=c.x[i]-b.x0;y[q]=c.y[i]-b.y0;V[q]=C.at(i);const k=(y[q]/G|0)*nx+(x[q]/G|0),m=cnt[k]++;if(m<K)B[k*K+m]=V[q];else if(m%7===0)B[k*K+(m/7|0)%K]=V[q];}
  const M=new Float32Array(nx*ny).fill(NaN),D=new Float32Array(nx*ny);for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){if(!cnt[j*nx+i])continue;const a=[];for(let v=-1;v<2;v++)for(let u=-1;u<2;u++){const X=i+u,Y=j+v;if(X<0||Y<0||X>=nx||Y>=ny)continue;const k=Y*nx+X,m=Math.min(K,cnt[k]);for(let t=0;t<m;t++)a.push(B[k*K+t]);}if(a.length<20)continue;const s=Float32Array.from(a).sort(),q=p=>s[Math.min(s.length-1,Math.floor(p*s.length))],lo=q(.12),mm=q(.4);M[j*nx+i]=mm;D[j*nx+i]=Math.max((mm-lo)/.92,(q(.9)-lo)*.08,Math.abs(mm)*.004,1e-6);}
  for(let q=0;q<n;q++){const X=Math.max(0,Math.min(nx-1.001,x[q]/G-.5)),Y=Math.max(0,Math.min(ny-1.001,y[q]/G-.5)),i=X|0,j=Y|0;let s=0,d=0,w=0;for(let v=0;v<2;v++)for(let u=0;u<2;u++){const t=Math.min(ny-1,j+v)*nx+Math.min(nx-1,i+u);if(M[t]!==M[t])continue;const g=(u?X-i:1-X+i)*(v?Y-j:1-Y+j);s+=g*M[t];d+=g*D[t];w+=g;}V[q]=w>.01?Math.max(-5,Math.min(3,(V[q]-s/w)/(d/w))):0;}
  return{n,x,y,V,dz:Float32Array.from(dz)};}
/* ---------- the network ---------- */
const b64=s=>{if(typeof atob==='undefined')return new Int8Array(Buffer.from(s,'base64'));const t=atob(s),u=new Int8Array(t.length);for(let i=0;i<t.length;i++)u[i]=t.charCodeAt(i);return u;};
let nets=null;const load=()=>nets||(nets=NET.nets.map(L=>L.map(l=>{const q=b64(l.w),w=new Float32Array(q.length),e=l.m*l.k*l.k;for(let i=0;i<w.length;i++)w[i]=q[i]*l.s[i/e|0];return{...l,w};})));
function conv(A,na,l,step,last){const k=l.k,n=Math.floor((na-k)/step)+1,O=new Float32Array(l.n*n*n),W=l.w;for(let o=0;o<l.n;o++){const at=o*n*n;O.fill(l.b[o],at,at+n*n);
    for(let m=0;m<l.m;m++){const c=(o*l.m+m)*k*k,A0=m*na*na;if(k===3){const a=W[c],b=W[c+1],d=W[c+2],e=W[c+3],f=W[c+4],g=W[c+5],h=W[c+6],q=W[c+7],r=W[c+8];for(let j=0;j<n;j++){let p=A0+j*na,u=p+na,v=u+na,t=at+j*n;for(const z=t+n;t<z;t++,p++,u++,v++)O[t]+=a*A[p]+b*A[p+1]+d*A[p+2]+e*A[u]+f*A[u+1]+g*A[u+2]+h*A[v]+q*A[v+1]+r*A[v+2];}}
      else if(k===1){const w=W[c];for(let i=0;i<n*n;i++)O[at+i]+=w*A[A0+i];}
      else for(let v=0;v<k;v++){const a=W[c+v*k],b=W[c+v*k+1],d=W[c+v*k+2],e=W[c+v*k+3],f=W[c+v*k+4];for(let j=0;j<n;j++){let p=A0+(j*step+v)*na,t=at+j*n;for(const z=t+n;t<z;t++,p+=step)O[t]+=a*A[p]+b*A[p+1]+d*A[p+2]+e*A[p+3]+f*A[p+4];}}}
    if(!last)for(let i=at;i<at+n*n;i++)if(O[i]<0)O[i]*=.1;}return[O,n];}
function think(I,na0){let R=null,n=0;for(const net of load()){let A=I,na=na0;net.forEach((l,q)=>{[A,na]=conv(A,na,l,q?1:2,q===net.length-1);});n=na;R=R||new Float32Array(A.length);for(let k=0;k<A.length;k++)R[k]+=1/(1+Math.exp(-A[k]))/nets.length;}return[R,n];}
/* the four pictures it sees, one cell .2 ft: brightness, speckle, how many points against the 5 ft round it, height */
const M=12,T=300;function picture(P,F,x0,y0){const w=T+2*M,N=new Float32Array(w*w),V=new Float32Array(w*w),A=new Float32Array(w*w),Z=new Float32Array(w*w);for(const q of P){const i=Math.floor((F.x[q]-x0)/CELL)+M,j=Math.floor((F.y[q]-y0)/CELL)+M;if(i<0||j<0||i>=w||j>=w)continue;const k=j*w+i;N[k]++;V[k]+=F.V[q];A[k]+=Math.abs(F.V[q]);Z[k]+=F.dz[q];}
  const C=new Float64Array((w+1)*(w+1));for(let j=0;j<w;j++)for(let i=0;i<w;i++)C[(j+1)*(w+1)+i+1]=N[j*w+i]+C[j*(w+1)+i+1]+C[(j+1)*(w+1)+i]-C[j*(w+1)+i];
  const O=new Float32Array(4*T*T);for(let j=0;j<T;j++)for(let i=0;i<T;i++){const k=(j+M)*w+i+M,n=N[k];if(!n)continue;const o=j*T+i,s=2*M+1,L=(C[(j+s)*(w+1)+i+s]-C[j*(w+1)+i+s]-C[(j+s)*(w+1)+i]+C[j*(w+1)+i])/(s*s);O[o]=V[k]/n/2;O[T*T+o]=A[k]/n/2;O[2*T*T+o]=Math.min(2,n/(L+.05))/2;O[3*T*T+o]=Math.max(-1,Math.min(1,Z[k]/n*8));}return O;}
/* the whole scan, tile by tile: spots as {x, y, t: 0 cover or 1 grate, p} */
function spots(F,b,least,say){const out=[],step=(T-20)*CELL,B=20,nx=Math.ceil((b.x1-b.x0)/B)+1,ny=Math.ceil((b.y1-b.y0)/B)+1,cnt=new Uint32Array(nx*ny+1),at=q=>(F.y[q]/B|0)*nx+(F.x[q]/B|0);for(let q=0;q<F.n;q++)cnt[at(q)+1]++;for(let k=0;k<nx*ny;k++)cnt[k+1]+=cnt[k];const L=new Uint32Array(F.n),f=cnt.slice();for(let q=0;q<F.n;q++)L[f[at(q)]++]=q;
  const tx=Math.ceil((b.x1-b.x0+4)/step),ty=Math.ceil((b.y1-b.y0+4)/step),e=(M+1)*CELL;for(let j=0;j<ty;j++)for(let i=0;i<tx;i++){const x0=i*step-2,y0=j*step-2,P=[];for(let v=Math.max(0,Math.floor((y0-e)/B));v<=Math.min(ny-1,Math.floor((y0+T*CELL+e)/B));v++)for(let u=Math.max(0,Math.floor((x0-e)/B));u<=Math.min(nx-1,Math.floor((x0+T*CELL+e)/B));u++)for(let q=cnt[v*nx+u];q<cnt[v*nx+u+1];q++)P.push(L[q]);if(P.length<400)continue;if(say)say('Looking for manhole covers and drains',(j*tx+i)/(tx*ty));
    const old=out.length,[R,n]=think(picture(P,F,x0,y0),T);
    for(let t=0;t<2;t++)for(let v=0;v<n;v++)for(let u=0;u<n;u++){const p=R[(t*n+v)*n+u];if(p<least)continue;let top=true;for(let a=Math.max(0,v-3);a<=Math.min(n-1,v+3)&&top;a++)for(let d=Math.max(0,u-3);d<=Math.min(n-1,u+3);d++)if(R[(t*n+a)*n+d]>p){top=false;break;}if(!top)continue;
      // the middle of the bright part of the answer
      let sx=0,sy=0,s=0;for(let a=Math.max(0,v-2);a<=Math.min(n-1,v+2);a++)for(let d=Math.max(0,u-2);d<=Math.min(n-1,u+2);d++){const w=R[(t*n+a)*n+d]**2;s+=w;sx+=w*d;sy+=w*a;}out.push({x:b.x0+x0+(2*sx/s+10.5)*CELL,y:b.y0+y0+(2*sy/s+10.5)*CELL,t,p});}
    // where the scan is only a few rings of points, a shape cannot be told
    if(out.length>old){const g=new Uint16Array(4096);for(const q of P){const i=Math.floor(F.x[q]-x0)+1,j=Math.floor(F.y[q]-y0)+1;if(i>=0&&j>=0&&i<64&&j<64)g[j*64+i]++;}for(let k=out.length-1;k>=old;k--){const i=Math.floor(out[k].x-b.x0-x0)+1,j=Math.floor(out[k].y-b.y0-y0)+1;let m=0;for(let v=-2;v<3;v++)for(let u=-2;u<3;u++)m+=g[(j+v)*64+i+u]||0;if(m<25*9)out.splice(k,1);else out[k].d=m/25;}}}
  out.sort((a,b)=>b.p-a.p);const K=[];for(const o of out)if(!K.some(k=>hyp(k.x-o.x,k.y-o.y)<1.9))K.push(o);return K;}
return{channel,flat,picture,think,spots,CELL,MIN};
}
if(typeof module!=='undefined')module.exports=CSTPCastings;
