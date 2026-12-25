/* Point cloud reading: LAS 1.0-1.4 (formats 0-10), LAZ (laz-perf), and plain text (XYZ / CSV / PTS). */
function CSTPLoad(Crs,getLazPerf){
'use strict';
const NAMES={file:"file's own coordinate system → Ramsey County ft",utm15:'UTM zone 15N metres → Ramsey County ft',asis:'used as is (already in feet)',m2us:'metres → US survey ft (scale only)'};
// where the numbers belong when the file does not say
function guess(crs,m){if(crs&&crs.proj)return'file';
  if(m.minX>100000&&m.maxX<900000&&m.minY>4700000&&m.maxY<5500000)return'utm15';return'asis';}
function transform(crs,xf){const F=Crs.US_FT,via=(proj,u)=>(x,y)=>{const[a,b]=proj.inv(x*u,y*u);return Crs.llToSurvey(a,b);};
  if(xf==='file'&&crs&&crs.proj)return{f:via(crs.proj,crs.hU),z:crs.vU/F};
  if(xf==='utm15')return{f:via(Crs.utmProj(15),1),z:1/F};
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
  const sig=buf.byteLength>4?String.fromCharCode(...new Uint8Array(buf,0,4)):'';
  if(sig==='LASF')return las(buf,name,o,say);
  if(/\.(xyz|txt|csv|pts|asc)$/i.test(name))return text(buf,name,o,say);
  throw new Error('This file is not LAS, LAZ, XYZ, CSV or PTS. Export the scan as .laz or .las (ReCap, Trimble Business Center and CloudCompare all can) and load that.');}
function inside(P,x,y){let r=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const a=P[i],b=P[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])r=!r;}return r;}
function sink(c,T,o,mx){let set=false;const f=fastXf(T.f,mx),cl=o.clip&&o.clip.length>2?o.clip:null;return(x,y,z)=>{const p=f(x,y),E=p[0]+(o.dE||0),N=p[1]+(o.dN||0);if(cl&&!inside(cl,E,N))return-1;
  if(!set){set=true;if(o.origin)[c.ox,c.oy]=o.origin;else{c.ox=Math.round(E/1000)*1000;c.oy=Math.round(N/1000)*1000;}}
  const k=c.n++;c.x[k]=E-c.ox;c.y[k]=N-c.oy;c.z[k]=z*T.z+(o.dZ||0);return k;};}
async function las(buf,name,o,say){
  const h=Crs.lasHeader(buf);if(!h.count)throw new Error('The file has no points.');if(h.fmt>10)throw new Error('LAS point format '+h.fmt+' is not supported.');
  const xf=o.xf&&o.xf!=='auto'?o.xf:guess(h.crs,h.mx),T=transform(h.crs,xf),L=Crs.lasLayout(h.fmt),ext=h.fmt>=6;
  let total=h.count;if(!h.compressed)total=Math.min(total,Math.floor((buf.byteLength-h.dataOff)/h.recLen));
  const stride=o.clip?1:Math.max(1,Math.ceil(total/o.max)),cap=Math.min(o.max,Math.ceil(total/stride)),c=alloc(cap,L.rgb>=0),put=sink(c,T,o,h.mx);let rgb8=true,full=false;
  const rec=(dv,p)=>{if(c.n>=cap){full=true;return;}const k=put(dv.getInt32(p,true)*h.sc[0]+h.of[0],dv.getInt32(p+4,true)*h.sc[1]+h.of[1],dv.getInt32(p+8,true)*h.sc[2]+h.of[2]);if(k<0)return;
    c.I[k]=dv.getUint16(p+12,true);c.C[k]=dv.getUint8(p+L.cls)&L.clsMask;const r=dv.getUint8(p+14);c.NR[k]=ext?r>>4:(r>>3)&7;
    if(c.rgb){const a=dv.getUint16(p+L.rgb,true),b=dv.getUint16(p+L.rgb+2,true),d=dv.getUint16(p+L.rgb+4,true);if(rgb8&&(a>255||b>255||d>255)){if(rgb8){for(let q=0;q<k*3;q++)c.rgb[q]>>=8;}rgb8=false;}
      c.rgb[k*3]=rgb8?a:a>>8;c.rgb[k*3+1]=rgb8?b:b>>8;c.rgb[k*3+2]=rgb8?d:d>>8;}};
  if(!h.compressed){const dv=new DataView(buf);for(let i=0;i<total&&!full;i+=stride){rec(dv,h.dataOff+i*h.recLen);if(i%(stride*262144)===0)say('Reading points',i/total);}}
  else{say('Starting the LAZ decoder',0);const lp=await getLazPerf(),fp=lp._malloc(buf.byteLength);if(!fp)throw new Error('This LAZ file is too large for the browser. Split it into tiles first.');lp.HEAPU8.set(new Uint8Array(buf),fp);
    const z=new lp.LASZip(),pt=lp._malloc(h.recLen);try{z.open(fp,buf.byteLength);let dv=new DataView(lp.HEAPU8.buffer);
      for(let i=0;i<total&&!full;i++){z.getPoint(pt);if(i%stride)continue;if(dv.buffer!==lp.HEAPU8.buffer)dv=new DataView(lp.HEAPU8.buffer);rec(dv,pt);if(i%262144<stride)say('Unpacking LAZ',i/total);}}
    finally{z.delete();lp._free(pt);lp._free(fp);}}
  if(!c.n)throw new Error('No points fall inside the area.');
  finish(c);c.info={name,total,stride,full,xf,xfName:NAMES[xf],crs:h.crs?h.crs.name:null,unsupported:h.crs&&h.crs.unsupported||null,version:h.version,fmt:h.fmt};return c;}
async function text(buf,name,o,say){
  const U=new Uint8Array(buf),dec=new TextDecoder(),lines=[];const chunk=1<<24,pts=[];let tail='',ord=null,hdr=null,m={minX:1e99,minY:1e99,maxX:-1e99,maxY:-1e99};
  const X=[],Y=[],Z=[],Q=[];                                              // order: X Y Z [I] [R G B]; a header naming N before E swaps it
  let cols=0;for(let p=0;p<U.length;p+=chunk){const s=tail+dec.decode(U.subarray(p,p+chunk),{stream:true}),L=s.split(/\r?\n/);tail=p+chunk<U.length?L.pop():'';
    for(const l of L){if(!l)continue;const v=l.trim().split(/[\s,;]+/);if(ord===null){const nums=v.map(Number);if(v.length>=3&&nums.slice(0,3).every(Number.isFinite)){ord=[0,1,2];if(hdr){const h=hdr.map(q=>q.toLowerCase().replace(/[^a-z]/g,'')),f=(...a)=>h.findIndex(q=>a.includes(q)),e=f('x','e','easting','east'),n=f('y','n','northing','north'),z=f('z','elev','elevation','height');if(e>=0&&n>=0&&z>=0)ord=[e,n,z];}cols=v.length;}else{if(v.length>=3)hdr=v;continue;}}
      const x=+v[ord[0]],y=+v[ord[1]],z=+v[ord[2]];if(!(Number.isFinite(x)&&Number.isFinite(y)&&Number.isFinite(z)))continue;X.push(x);Y.push(y);Z.push(z);if(cols>=6)Q.push(v.length>=7?+v[3]:0,+v[v.length-3],+v[v.length-2],+v[v.length-1]);
      if(x<m.minX)m.minX=x;if(x>m.maxX)m.maxX=x;if(y<m.minY)m.minY=y;if(y>m.maxY)m.maxY=y;}say('Reading text',p/U.length);}
  if(!X.length)throw new Error('No X Y Z rows were found in this text file.');
  const xf=o.xf&&o.xf!=='auto'?o.xf==='file'?'asis':o.xf:guess(null,m),T=transform(null,xf),stride=o.clip?1:Math.max(1,Math.ceil(X.length/o.max)),hasRgb=Q.length>=X.length*4,c=alloc(Math.min(o.max,Math.ceil(X.length/stride)),hasRgb),put=sink(c,T,o,m);
  for(let i=0;i<X.length&&c.n<c.x.length;i+=stride){const k=put(X[i],Y[i],Z[i]);if(k<0)continue;c.NR[k]=1;if(hasRgb){c.I[k]=Math.abs(Q[i*4])||0;c.rgb[k*3]=Q[i*4+1];c.rgb[k*3+1]=Q[i*4+2];c.rgb[k*3+2]=Q[i*4+3];}}
  if(!c.n)throw new Error('No points fall inside the area.');finish(c);c.info={name,total:X.length,stride,xf,xfName:NAMES[xf],crs:null,version:'text',fmt:''};return c;}
return{read,NAMES};
}
if(typeof module!=='undefined')module.exports=CSTPLoad;
