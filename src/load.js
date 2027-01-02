/* Point cloud reading: LAS 1.0-1.4 (formats 0-10) and LAZ / COPC (laz-perf) here, everything else through formats.js. */
function CSTPLoad(Crs,getLazPerf){
'use strict';
const Fmt=(typeof CSTPFormats!=='undefined'?CSTPFormats:require('./formats.js'))(Crs);
const NAMES={file:"file's own coordinate system → Ramsey County ft",utm15:'UTM zone 15N metres → Ramsey County ft',utm17:'UTM zone 17N metres (Toronto) → Ramsey County ft',asis:'used as is (already in feet)',m2us:'metres → US survey ft (scale only)'};
// where the numbers belong when the file does not say
function guess(crs,m,metric){if(crs&&crs.proj)return'file';
  // the Toronto-3D street scan: UTM numbers do not say their zone, and this one is not in Minnesota
  if(m.minX>626000&&m.maxX<629000&&m.minY>4840000&&m.maxY<4844000)return'utm17';
  if(m.minX>100000&&m.maxX<900000&&m.minY>4700000&&m.maxY<5500000)return'utm15';
  // some programs write survey feet into formats that are metres by definition
  if(metric&&!(m.minX>380000&&m.maxX<720000&&m.minY>60000&&m.maxY<300000))return'm2us';return'asis';}
function transform(crs,xf){const F=Crs.US_FT,via=(proj,u)=>(x,y)=>{const[a,b]=proj.inv(x*u,y*u);return Crs.llToSurvey(a,b);};
  if(xf==='file'&&crs&&crs.proj)return{f:via(crs.proj,crs.hU),z:crs.vU/F};
  if(xf==='utm15')return{f:via(Crs.utmProj(15),1),z:1/F};
  if(xf==='utm17')return{f:via(Crs.utmProj(17),1),z:1/F};
  const k=xf==='m2us'?1/F:1;return{f:(x,y)=>[x*k,y*k],z:k};}
/* Projections are smooth, so points are placed by interpolating between exactly converted grid
   nodes 100 units apart (error well under 0.001 ft) instead of running the full formula on each one. */
function fastXf(f,m){const cs=100,x0=m.minX-1,y0=m.minY-1,nx=Math.ceil((m.maxX-x0)/cs)+2,ny=Math.ceil((m.maxY-y0)/cs)+2;if(!(nx*ny<4e6))return f;const T=new Float64Array(nx*ny*2).fill(NaN);
  const node=(i,j)=>{const k=2*(j*nx+i);if(T[k]!==T[k]){const r=f(x0+i*cs,y0+j*cs);T[k]=r[0];T[k+1]=r[1];}return k;};
  return(x,y)=>{const u=(x-x0)/cs,v=(y-y0)/cs,i=Math.floor(u),j=Math.floor(v);if(!(i>=0&&j>=0&&i<nx-1&&j<ny-1))return f(x,y);const a=u-i,b=v-j,p=node(i,j),q=node(i+1,j),r=node(i,j+1),s=node(i+1,j+1),A=(1-a)*(1-b),B=a*(1-b),C=(1-a)*b,D=a*b;
    return[T[p]*A+T[q]*B+T[r]*C+T[s]*D,T[p+1]*A+T[q+1]*B+T[r+1]*C+T[s+1]*D];};}
function alloc(cap,rgb){return{n:0,x:new Float32Array(cap),y:new Float32Array(cap),z:new Float32Array(cap),I:new Uint16Array(cap),C:new Uint8Array(cap),NR:new Uint8Array(cap),rgb:rgb?new Uint8Array(cap*3):null};}
function finish(c){const cut=k=>{if(c[k]&&c[k].length>c.n*(k==='rgb'?3:1))c[k]=c[k].slice(0,c.n*(k==='rgb'?3:1));};['x','y','z','I','C','NR','rgb'].forEach(cut);return c;}
/* o: {max, xf:'auto'|..., dE, dN, dZ, clip:[[E,N]...]} */
async function read(buf,name,o,say){
  if(buf.byteLength===undefined)return buf.kind==='ply'?other('ply',buf,name,o,say):las(buf,name,o,say);const k=Fmt.detect(buf,name);return k==='las'?las(buf,name,o,say):other(k,buf,name,o,say);}
const area=P=>typeof P==='function'||P&&P.length>2;
function inside(P,x,y){if(typeof P==='function')return P(x,y);let r=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const a=P[i],b=P[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])r=!r;}return r;}
function sink(c,T,o,mx){let set=false;const f=fastXf(T.f,mx),cl=area(o.clip)?o.clip:null;return(x,y,z)=>{const p=f(x,y),E=p[0]+(o.dE||0),N=p[1]+(o.dN||0);if(cl&&!inside(cl,E,N))return-1;
  if(!set){set=true;if(o.origin)[c.ox,c.oy]=o.origin;else{c.ox=Math.round(E/1000)*1000;c.oy=Math.round(N/1000)*1000;}}
  const k=c.n++;c.x[k]=E-c.ox;c.y[k]=N-c.oy;c.z[k]=z*T.z+(o.dZ||0);return k;};}
/* A LAS or LAZ file is read a piece at a time, never as a whole: a phone does not have room for the file and its points together.
   buf is the file's bytes, or {size, slice} to get them from. */
const PIECE=8<<20;
async function lasHead(f){const a=new DataView(await f.slice(0,Math.min(f.size,375)));if(a.byteLength<227)return a.buffer;const off=a.getUint32(96,true),H=new Uint8Array(await f.slice(0,Math.min(f.size,Math.max(375,off))));
  // a coordinate system kept behind the points is brought along
  if(a.byteLength>=375&&a.getUint8(25)>=4&&a.getUint16(94,true)>=375){const e=Number(a.getBigUint64(235,true)),n=a.getUint32(243,true);if(n&&e>=off&&e<f.size&&f.size-e<16e6){const E=new Uint8Array(await f.slice(e,f.size)),J=new Uint8Array(H.length+E.length);J.set(H);J.set(E,H.length);new DataView(J.buffer).setBigUint64(235,BigInt(H.length),true);return J.buffer;}}
  return H.buffer;}
async function las(src,name,o,say){
  const buf=src.slice&&src.byteLength===undefined?src:{size:src.byteLength,slice:async(a,b)=>src.slice(a,b)},h=Crs.lasHeader(await lasHead(buf));if(!h.count)throw new Error('The file has no points.');if(h.fmt>10)throw new Error('LAS point format '+h.fmt+' is not supported.');
  const xf=o.xf&&o.xf!=='auto'?o.xf:guess(h.crs,h.mx),T=transform(h.crs,xf),L=Crs.lasLayout(h.fmt),ext=h.fmt>=6;
  let total=h.count;if(!h.compressed)total=Math.min(total,Math.floor((buf.size-h.dataOff)/h.recLen));
  const stride=o.clip?1:Math.max(1,Math.ceil(total/o.max)),cap=Math.min(o.max,Math.ceil(total/stride)),c=alloc(cap,L.rgb>=0),put=sink(c,T,o,h.mx);let rgb8=true,full=false;
  const rec=(dv,p)=>{if(c.n>=cap){full=true;return;}const k=put(dv.getInt32(p,true)*h.sc[0]+h.of[0],dv.getInt32(p+4,true)*h.sc[1]+h.of[1],dv.getInt32(p+8,true)*h.sc[2]+h.of[2]);if(k<0)return;
    c.I[k]=dv.getUint16(p+12,true);c.C[k]=dv.getUint8(p+L.cls)&L.clsMask;const r=dv.getUint8(p+14);c.NR[k]=ext?r>>4:(r>>3)&7;
    if(c.rgb){const a=dv.getUint16(p+L.rgb,true),b=dv.getUint16(p+L.rgb+2,true),d=dv.getUint16(p+L.rgb+4,true);if(rgb8&&(a>255||b>255||d>255)){if(rgb8){for(let q=0;q<k*3;q++)c.rgb[q]>>=8;}rgb8=false;}
      c.rgb[k*3]=rgb8?a:a>>8;c.rgb[k*3+1]=rgb8?b:b>>8;c.rgb[k*3+2]=rgb8?d:d>>8;}};
  if(!h.compressed){const per=Math.max(1,Math.floor(PIECE/h.recLen));for(let s=0,i=0;s<total&&!full;s+=per){const e=Math.min(total,s+per),dv=new DataView(await buf.slice(h.dataOff+s*h.recLen,h.dataOff+e*h.recLen));say('Reading points',s/total);for(;i<e&&!full;i+=stride)rec(dv,(i-s)*h.recLen);}}
  else{say('Starting the LAZ decoder',0);const lp=await getLazPerf(),fp=lp._malloc(buf.size);if(!fp)throw new Error('This LAZ file is too large for the browser. Split it into tiles first.');for(let a=0;a<buf.size;a+=PIECE)lp.HEAPU8.set(new Uint8Array(await buf.slice(a,Math.min(buf.size,a+PIECE))),fp+a);
    const z=new lp.LASZip(),pt=lp._malloc(h.recLen);try{z.open(fp,buf.size);let dv=new DataView(lp.HEAPU8.buffer);
      for(let i=0;i<total&&!full;i++){z.getPoint(pt);if(i%stride)continue;if(dv.buffer!==lp.HEAPU8.buffer)dv=new DataView(lp.HEAPU8.buffer);rec(dv,pt);if(i%262144<stride)say('Unpacking LAZ',i/total);}}
    finally{z.delete();lp._free(pt);lp._free(fp);}}
  if(!c.n)throw new Error('No points fall inside the area.');
  finish(c);c.info={made:h.gen===MADE,name,total,stride,full,xf,xfName:NAMES[xf],crs:h.crs?h.crs.name:null,unsupported:h.crs&&h.crs.unsupported||null,version:h.version,fmt:h.fmt};return c;}
/* every other format: points arrive one at a time, in the file's own numbers and order */
async function other(kind,buf,name,o,say){let h=null,n=0,px,py,pz,I,rgb,C,cap=0,every=1;const m={minX:1e99,minY:1e99,maxX:-1e99,maxY:-1e99};let seen=0;
  const clip=area(o.clip);let T=null;
  const grow=k=>{const g=(a,w)=>{const b=new a.constructor(k*w);b.set(a.subarray(0,n*w));return b;};px=g(px,1);py=g(py,1);pz=g(pz,1);I=g(I,1);C=g(C,1);if(rgb)rgb=g(rgb,3);cap=k;};
  // too many points: keep every other one and carry on, which leaves the scan evenly thinned
  const halve=()=>{let k=0;for(let i=0;i<n;i+=2,k++){px[k]=px[i];py[k]=py[i];pz[k]=pz[i];I[k]=I[i];C[k]=C[i];if(rgb)for(let q=0;q<3;q++)rgb[k*3+q]=rgb[i*3+q];}n=k;every*=2;};
  const start=q=>{h=q;cap=Math.min(o.max,Math.max(1024,q.guess?Math.ceil(q.total*1.1):q.total));if(!clip&&!q.guess&&q.total>o.max)every=Math.ceil(q.total/o.max);px=new Float64Array(cap);py=new Float64Array(cap);pz=new Float32Array(cap);I=new Float32Array(cap);C=new Uint8Array(cap);rgb=q.rgb?new Uint8Array(cap*3):null;};
  const c8=v=>v>255?255:v>0?v+.5:0;let have=0;
  const pt=(x,y,z,i,r,g,b,k)=>{if(!(Number.isFinite(x)&&Number.isFinite(y)&&Number.isFinite(z)))return;const s=seen++;if(x<m.minX)m.minX=x;if(x>m.maxX)m.maxX=x;if(y<m.minY)m.minY=y;if(y>m.maxY)m.maxY=y;
    if(clip){if(!T){const w=o.xf&&o.xf!=='auto'?o.xf:guess(h.crs,m,h.metric);T=transform(h.crs,w);}const e=T.f(x,y);if(!inside(o.clip,e[0]+(o.dE||0),e[1]+(o.dN||0)))return;have++;if((have-1)%every)return;}else if(s%every)return;
    if(n>=cap){if(cap<o.max)grow(Math.min(o.max,cap*2));else{halve();if((clip?have-1:s)%every)return;}}
    px[n]=x;py[n]=y;pz[n]=z;I[n]=i||0;C[n]=k>0&&k<256?k:0;if(rgb){rgb[n*3]=c8(r);rgb[n*3+1]=c8(g);rgb[n*3+2]=c8(b);}n++;};
  await Fmt.readers[kind](buf,say,start,pt,name);if(!seen)throw new Error('The file has no points.');if(!n)throw new Error('No points fall inside the area.');
  let sch=null;if(h.labels){sch=o.legend||(o.scheme!==undefined?o.scheme:Fmt.scheme(C,n,h.labels));if(sch!==null)Fmt.relabel(C,n,sch);}
  const xf=o.xf&&o.xf!=='auto'?(o.xf==='file'&&!(h.crs&&h.crs.proj)?guess(null,m,h.metric):o.xf):guess(h.crs,m,h.metric);say('Placing the points');
  const c=alloc(n,!!rgb),put=sink(c,transform(h.crs,xf),{...o,clip:null},m);let i0=Infinity,i1=-Infinity;for(let k=0;k<n;k++){if(I[k]<i0)i0=I[k];if(I[k]>i1)i1=I[k];}
  const keep=i0>=0&&i1<=65535&&i1>64,ik=keep?1:i1>i0?65535/(i1-i0):0,ib=keep?0:i0;
  for(let k=0;k<n;k++){const q=put(px[k],py[k],pz[k]);c.I[q]=(I[k]-ib)*ik;c.C[q]=C[k];c.NR[q]=1;}if(rgb)c.rgb.set(rgb.subarray(0,n*3));
  finish(c);const loc=!(h.crs&&h.crs.proj)&&!h.metric&&xf==='asis'&&Math.max(Math.abs(m.minX),Math.abs(m.maxX),Math.abs(m.minY),Math.abs(m.maxY))<60000;
  // stations go to the same county feet as the points; w turns the instrument's directions into them
  const TT=transform(h.crs,xf),sts=(h.stations||[]).map(s=>{const go=(t,R)=>{const a=TT.f(t[0],t[1]),b=TT.f(t[0]+100,t[1]),q=Math.atan2(b[1]-a[1],b[0]-a[0]),C=Math.cos(q),S=Math.sin(q);return{x:a[0]+(o.dE||0)-c.ox,y:a[1]+(o.dN||0)-c.oy,z:t[2]*TT.z+(o.dZ||0),R:[C*R[0]-S*R[3],C*R[1]-S*R[4],C*R[2]-S*R[5],S*R[0]+C*R[3],S*R[1]+C*R[4],S*R[2]+C*R[5],R[6],R[7],R[8]]};};return{name:s.name,...go(s.t,s.R),imgs:s.imgs.map(i=>({...i,...go(i.t,i.R),t:undefined}))};});
  c.labels=!!sch;c.info={name,scheme:sch,stations:sts,total:seen,stride:every,xf,xfName:NAMES[xf],crs:h.crs?h.crs.name:null,unsupported:h.crs&&h.crs.unsupported||null,version:h.type,fmt:'',units:loc?'unknown':''};return c;}
// written into the file, so that classes the app made itself are known for that when it is opened again
const MADE='CSTP Scan classes';
/* the points as a LAS 1.4 file in county feet, with the classes K: pieces for a Blob, so that there is never a second whole copy */
function write(c,K,wkt,say,made,U){const rgb=!!c.rgb,len=rgb?36:30,w=wkt?new TextEncoder().encode(wkt+'\0'):null,off=375+(w?54+w.length:0),H=new DataView(new ArrayBuffer(off)),str=(o,t)=>{for(let i=0;i<t.length;i++)H.setUint8(o+i,t.charCodeAt(i));};let m=[1e18,1e18,1e18,-1e18,-1e18,-1e18];const D=new Date(),day=Math.floor((D-new Date(D.getFullYear(),0,0))/864e5);
  const X=[c.x,c.y,c.z],of=[c.ox,c.oy,0],sc=.001;for(let k=0;k<3;k++)for(let i=0;i<c.n;i++){const v=X[k][i];if(v<m[k])m[k]=v;if(v>m[k+3])m[k+3]=v;}
  str(0,'LASF');H.setUint16(6,16,true);H.setUint8(24,1);H.setUint8(25,4);str(26,'CSTP Scan');str(58,made?MADE:'CSTP Scan');H.setUint16(90,day,true);H.setUint16(92,D.getFullYear(),true);H.setUint16(94,375,true);H.setUint32(96,off,true);H.setUint32(100,w?1:0,true);H.setUint8(104,rgb?7:6);H.setUint16(105,len,true);
  for(let k=0;k<3;k++){H.setFloat64(131+k*8,sc,true);H.setFloat64(155+k*8,of[k],true);H.setFloat64(179+k*16,Math.round(m[k+3]/sc)*sc+of[k],true);H.setFloat64(187+k*16,Math.round(m[k]/sc)*sc+of[k],true);}
  H.setBigUint64(247,BigInt(c.n),true);if(w){str(377,'LASF_Projection');H.setUint16(393,2112,true);H.setUint16(395,w.length,true);str(397,'WKT');new Uint8Array(H.buffer).set(w,429);}
  // the reader keeps how many echoes a pulse had, not which one a point was: the first is written for each
  H.setBigUint64(255,BigInt(c.n),true);const out=[H.buffer],per=200000;for(let s=0;s<c.n;s+=per){say('Writing the LAS file',s/c.n);const e=Math.min(c.n,s+per),d=new DataView(new ArrayBuffer((e-s)*len));for(let i=s,p=0;i<e;i++,p+=len){for(let k=0;k<3;k++)d.setInt32(p+k*4,Math.round(X[k][i]/sc),true);d.setUint16(p+12,c.I[i],true);d.setUint8(p+14,1|Math.max(1,Math.min(15,c.NR[i]))<<4);d.setUint8(p+16,K[i]);if(U&&U[i])d.setUint8(p+17,1);if(rgb)for(let k=0;k<3;k++)d.setUint16(p+30+k*2,c.rgb[i*3+k]*257,true);}out.push(d.buffer);}
  return out;}
return{write,read,inside,unpack:Fmt.unpack,blob:Fmt.blob,legend:Fmt.legend,NAMES};
}
if(typeof module!=='undefined')module.exports=CSTPLoad;
