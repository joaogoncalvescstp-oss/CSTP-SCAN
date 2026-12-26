/* Readers for E57, PLY, PCD, PTX and plain text, plus zip / gzip unpacking.
   Each reader calls start({total,rgb,metric,crs,type}) and then pt(x,y,z,I,r,g,b,cls) per point; I is raw, colour is 0-255. */
function CSTPFormats(Crs){
'use strict';
const str=(U,a,b)=>{let s='';for(let i=a;i<b;i++)s+=String.fromCharCode(U[i]);return s;},yieldNow=()=>new Promise(r=>setTimeout(r,0));

/* ---------- containers ---------- */
async function inflate(U,kind){if(typeof DecompressionStream==='undefined')throw new Error('This browser cannot unzip files. Unzip it first.');const r=new Response(new Blob([U]).stream().pipeThrough(new DecompressionStream(kind)));try{return await r.arrayBuffer();}catch(e){throw new Error('The compressed file is damaged or cut short.');}}
const CLOUD=/\.(las|laz|e57|ply|pcd|ptx|pts|xyz|xyzrgb|xyzi|txt|csv|asc|neu)$/i;
// one file in, the scans inside it out: [{name, read()}]
async function unpack(buf,name){const U=new Uint8Array(buf),dv=new DataView(buf);
  if(U[0]===0x1f&&U[1]===0x8b)return[{name:name.replace(/\.gz$/i,''),read:()=>inflate(U,'gzip')}];
  if(!(U[0]===0x50&&U[1]===0x4b&&U[2]===3&&U[3]===4))return[{name,read:async()=>buf}];
  let e=-1;for(let i=U.length-22;i>=Math.max(0,U.length-66000);i--)if(dv.getUint32(i,true)===0x06054b50){e=i;break;}if(e<0)throw new Error('The zip file is damaged or cut short.');
  const n=dv.getUint16(e+10,true);let p=dv.getUint32(e+16,true);const out=[],skipped=[];if(p===0xffffffff)throw new Error('This zip is too large to open here. Unzip it first.');
  for(let i=0;i<n&&dv.getUint32(p,true)===0x02014b50;i++){const flag=dv.getUint16(p+8,true),how=dv.getUint16(p+10,true),cs=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),lo=dv.getUint32(p+42,true),nm=new TextDecoder().decode(U.subarray(p+46,p+46+nl));p+=46+nl+xl+cl;
    if(/\/$|(^|\/)(__MACOSX|\.)/.test(nm))continue;if(!CLOUD.test(nm)){skipped.push(nm);continue;}if(flag&1)throw new Error('The zip has a password. Unzip it first.');if(how!==0&&how!==8)throw new Error('This zip uses a compression the browser cannot open. Unzip it first.');
    const a=lo+30+dv.getUint16(lo+26,true)+dv.getUint16(lo+28,true),D=U.subarray(a,a+cs);out.push({name:nm.split('/').pop(),read:async()=>how?inflate(D,'deflate-raw'):D.slice().buffer});}
  // readme and metadata text travels with scans in a zip; a .txt counts only when nothing better is there
  const real=out.filter(o=>!/\.(txt|csv|asc)$/i.test(o.name)),use=real.length?real:out;if(!use.length)throw new Error('There is no scan in this zip'+(skipped.length?' (found '+skipped.slice(0,3).join(', ')+').':'.'));return use;}

/* ---------- where the scanner stood, and the photos it took ----------
   A station is {name, t:[x,y,z], R (3 by 3, rows, instrument to file axes), imgs}. A photo stays in the file; off, len and page say where. */
const quat=r=>{if(!r)return null;let w=num(kid(r,'w'),1),x=num(kid(r,'x'),0),y=num(kid(r,'y'),0),z=num(kid(r,'z'),0);const l=Math.hypot(w,x,y,z)||1;w/=l;x/=l;y/=l;z/=l;return[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)];};
const ONE=[1,0,0,0,1,0,0,0,1],place=e=>{const p=kid(e,'pose'),t=p&&kid(p,'translation');return p?{t:[num(kid(t,'x'),0),num(kid(t,'y'),0),num(kid(t,'z'),0)],R:quat(kid(p,'rotation'))||ONE}:null;},says=(e,n)=>{const k=kid(e,n);return k?k.t.trim():'';};
function stations(root,scans,page){const L=scans.map((s,i)=>({name:says(s,'name')||'Scan '+(i+1),id:says(s,'guid'),imgs:[],...(place(s)||{t:[0,0,0],R:ONE})}));
  for(const e of(kid(root,'images2D')||{c:[]}).c){const sp=kid(e,'sphericalRepresentation'),pi=kid(e,'pinholeRepresentation'),r=sp||pi,b=r&&(kid(r,'jpegImage')||kid(r,'pngImage'));if(!b||!(+b.a.length>0))continue;
    const g=says(e,'associatedData3DGuid'),own=place(e),near=(a,q)=>Math.hypot(a[0]-q[0],a[1]-q[1],a[2]-q[2]);let s=g&&L.find(s=>s.id===g)||own&&L.find(s=>near(s.t,own.t)<.5);const at=own||s||{t:[0,0,0],R:ONE};if(!s){s={name:says(e,'name')||'Photo '+(L.length+1),imgs:[],t:at.t,R:at.R};L.push(s);}
    const n=(k,d)=>num(kid(r,k),d),q={name:says(e,'name'),type:kid(r,'jpegImage')?'image/jpeg':'image/png',off:+b.a.fileOffset,len:+b.a.length,page,kind:sp?'sph':'pin',w:n('imageWidth'),h:n('imageHeight'),pw:n('pixelWidth'),ph:n('pixelHeight'),R:at.R,t:at.t};if(pi){q.fl=n('focalLength');q.cx=n('principalPointX');q.cy=n('principalPointY');}if(q.pw>0&&q.ph>0)s.imgs.push(q);}
  return L.filter(s=>s.imgs.length||scans.length&&s.t.some(v=>v));}
// a photo out of an E57: the file is cut in pages that each end in a 4 byte check
async function blob(slice,q){const use=q.page-4,l0=Math.floor(q.off/q.page)*use+q.off%q.page+16,p0=Math.floor(l0/use),p1=Math.floor((l0+q.len-1)/use),U=new Uint8Array(await slice(p0*q.page,(p1+1)*q.page)),o=new Uint8Array(q.len);let k=0,l=l0;while(k<q.len){const r=l%use,a=(Math.floor(l/use)-p0)*q.page+r,n=Math.min(use-r,q.len-k);o.set(U.subarray(a,a+n),k);k+=n;l+=n;}return o;}
/* ---------- E57 (ASTM E2807) ---------- */
function xml(s){const root={n:'',a:{},c:[],t:''},st=[root],re=/<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<\/([^>]+)>|<([^\s\/>]+)((?:\s+[^\s=>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;let m;
  while((m=re.exec(s))){const top=st[st.length-1];if(m[1]!==undefined)top.t+=m[1];else if(m[2]){if(st.length>1)st.pop();}else if(m[3]){const e={n:m[3].replace(/^.*:/,''),a:{},c:[],t:''};for(const q of m[4].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g))e.a[q[1]]=q[2]??q[3];top.c.push(e);if(!m[5])st.push(e);}else if(m[6])top.t+=m[6];}return root;}
const kid=(e,...p)=>{for(const n of p){e=e&&e.c.find(q=>q.n===n);}return e;},num=(e,d)=>{if(!e)return d;const v=parseFloat(e.t);return Number.isFinite(v)?v:d===undefined?0:e.t.trim()===''?0:d;};
async function e57(buf,say,start,pt){const U=new Uint8Array(buf),dv=new DataView(buf),u64=(d,o)=>d.getUint32(o,true)+d.getUint32(o+4,true)*4294967296,page=u64(dv,40)||1024,use=page-4;
  const log=p=>Math.floor(p/page)*use+p%page,rd=(o,len)=>{const R=new Uint8Array(len);let k=0;while(k<len){const q=Math.floor((o+k)/use),r=(o+k)%use,n=Math.min(len-k,use-r),a=q*page+r;if(a+n>U.length)throw new Error('The E57 file is cut short.');R.set(U.subarray(a,a+n),k);k+=n;}return R;};
  const root=kid(xml(new TextDecoder().decode(rd(log(u64(dv,24)),u64(dv,32)))),'e57Root'),scans=((kid(root,'data3D')||{c:[]}).c).filter(s=>kid(s,'points')&&+kid(s,'points').a.recordCount>0);if(!scans.length)throw new Error('This E57 has no scan points (it may hold only photos).');
  const total=scans.reduce((s,e)=>s+ +kid(e,'points').a.recordCount,0),wk=kid(root,'coordinateMetadata'),crs=wk&&wk.t.trim()?Crs.crsFromWKT(wk.t.trim()):null,has=(s,n)=>!!kid(s,'points','prototype',n);
  start({total,rgb:scans.some(s=>has(s,'colorRed')),metric:true,crs,type:'E57'+(scans.length>1?', '+scans.length+' scans':''),stations:stations(root,scans,page)});let done=0;
  for(const s of scans){const P=kid(s,'points'),n=+P.a.recordCount,pose=kid(s,'pose'),t=pose&&kid(pose,'translation'),r=pose&&kid(pose,'rotation'),T=[num(kid(t,'x'),0),num(kid(t,'y'),0),num(kid(t,'z'),0)];let R=null;
    if(r){let w=num(kid(r,'w'),1),x=num(kid(r,'x'),0),y=num(kid(r,'y'),0),z=num(kid(r,'z'),0);const l=Math.hypot(w,x,y,z)||1;w/=l;x/=l;y/=l;z/=l;R=[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)];}
    const fl=kid(P,'prototype').c.map(f=>{const ty=f.a.type,o={n:f.n,q:new Uint8Array(0),bit:0,v:[],at:0};if(ty==='Float'){o.w=f.a.precision==='single'?32:64;o.f=true;}else{const lo=f.a.minimum===undefined?-(2n**63n):BigInt(f.a.minimum),hi=f.a.maximum===undefined?2n**63n-1n:BigInt(f.a.maximum);let b=0,d=hi-lo;while(d>0n){b++;d>>=1n;}o.w=b;o.lo=Number(lo);o.L=lo;o.sc=ty==='ScaledInteger'?+(f.a.scale??1):1;o.of=ty==='ScaledInteger'?+(f.a.offset??0):0;}return o;}),by=k=>fl.findIndex(f=>f.n===k);
    const ix=['cartesianX','cartesianY','cartesianZ'].map(by),sp=['sphericalRange','sphericalAzimuth','sphericalElevation'].map(by),cart=ix.every(i=>i>=0);if(!cart&&!sp.every(i=>i>=0))throw new Error('This E57 scan has no X Y Z or range values.');const bad=by(cart?'cartesianInvalidState':'sphericalInvalidState'),iI=by('intensity'),iC=['colorRed','colorGreen','colorBlue'].map(by),iK=by('classification');
    const cl=kid(s,'colorLimits'),cs=['Red','Green','Blue'].map((k,i)=>{const f=kid(P,'prototype','color'+k),lo=num(kid(cl,'color'+k+'Minimum'),f&&f.a.minimum!==undefined?+f.a.minimum:0),hi=num(kid(cl,'color'+k+'Maximum'),f&&f.a.maximum!==undefined?+f.a.maximum:255);return[lo,255/((hi-lo)||255)];});
    const il=kid(s,'intensityLimits'),fi=kid(P,'prototype','intensity'),i0=il?num(kid(il,'intensityMinimum'),0):fi&&fi.a.type!=='Float'&&fi.a.minimum!==undefined?+fi.a.minimum*(+(fi.a.scale??1)):null,i1=il?num(kid(il,'intensityMaximum'),1):fi&&fi.a.type!=='Float'&&fi.a.maximum!==undefined?+fi.a.maximum*(+(fi.a.scale??1)):null,ik=i0!==null&&i1>i0?65535/(i1-i0):0;
    const sec=rd(log(+P.a.fileOffset),32),sv=new DataView(sec.buffer);if(sec[0]!==1)throw new Error('The E57 point data is damaged.');let o=log(u64(sv,16)),got=0,tick=0;const end=log(+P.a.fileOffset)+u64(sv,8);
    while(got<n){if(o>=end)throw new Error('The E57 point data ends early.');const h=rd(o,6),len=(h[2]|h[3]<<8)+1;if(h[0]!==1){o+=h[0]===0||h[0]===2?len:4;continue;}const K=rd(o,len),kv=new DataView(K.buffer),m=h[4]|h[5]<<8;o+=len;let p=6+2*m;
      for(let i=0;i<m&&i<fl.length;i++){const L=kv.getUint16(6+2*i,true),f=fl[i];if(!f.w){p+=L;continue;}const left=f.q.length-(f.bit>>3),B=new Uint8Array(left+L);B.set(f.q.subarray(f.bit>>3));B.set(K.subarray(p,p+L),left);p+=L;f.bit&=7;f.q=B;const avail=B.length*8-f.bit,N=Math.min(Math.floor(avail/f.w),n-got-(f.v.length-f.at)),V=new Array(N);
        if(f.f){const d=new DataView(B.buffer);let q=f.bit>>3;for(let k=0;k<N;k++,q+=f.w>>3)V[k]=f.w===32?d.getFloat32(q,true):d.getFloat64(q,true);}
        else for(let k=0,b=f.bit;k<N;k++,b+=f.w){let q=b>>3,v;const sh=b&7;if(f.w<=45){let mul=1,got2=8-sh;v=B[q]>>sh;mul=2**got2;while(got2<f.w){v+=B[++q]*mul;mul*=256;got2+=8;}v=v%(2**f.w);v=(v+f.lo)*f.sc+f.of;}else{let g=0n;for(let z=0;z<9&&q+z<B.length;z++)g|=BigInt(B[q+z])<<BigInt(8*z);g=(g>>BigInt(sh))&((1n<<BigInt(f.w))-1n);v=Number(g+f.L)*f.sc+f.of;}V[k]=v;}
        f.bit+=N*f.w;f.v=f.at<f.v.length?f.v.slice(f.at).concat(V):V;f.at=0;}
      let r=n-got;for(const f of fl)if(f.w)r=Math.min(r,f.v.length);const g=(i,k)=>{const f=fl[i];return f.w?f.v[k]:f.lo*f.sc+f.of;};
      for(let k=0;k<r;k++){if(bad>=0&&g(bad,k)){pt(NaN);continue;}let x,y,z;if(cart){x=g(ix[0],k);y=g(ix[1],k);z=g(ix[2],k);}else{const d=g(sp[0],k),a=g(sp[1],k),e=g(sp[2],k),c=d*Math.cos(e);x=c*Math.cos(a);y=c*Math.sin(a);z=d*Math.sin(e);if(!d){pt(NaN);continue;}}
        if(R){const X=x,Y=y,Z=z;x=R[0]*X+R[1]*Y+R[2]*Z;y=R[3]*X+R[4]*Y+R[5]*Z;z=R[6]*X+R[7]*Y+R[8]*Z;}let I=iI>=0?g(iI,k):0;if(ik)I=(I-i0)*ik;
        if(iC[0]>=0&&iC[1]>=0&&iC[2]>=0)pt(x+T[0],y+T[1],z+T[2],I,(g(iC[0],k)-cs[0][0])*cs[0][1],(g(iC[1],k)-cs[1][0])*cs[1][1],(g(iC[2],k)-cs[2][0])*cs[2][1],iK>=0?g(iK,k):0);else pt(x+T[0],y+T[1],z+T[2],I,0,0,0,iK>=0?g(iK,k):0);}
      for(const f of fl)if(f.w)f.at=r;got+=r;done+=r;if(!fl.some(f=>f.w)){break;}if(++tick%40===0)say('Reading E57',done/total,{read:done,of:total});}
  }}

/* ---------- PLY and PCD: a table of typed columns ---------- */
const plain=s=>s.toLowerCase().replace(/^(scalar|diffuse|vertex)_/,'').replace(/[^a-z]/g,''),NAME={x:['x','easting','east','e'],y:['y','northing','north','n'],z:['z','elevation','elev','height'],I:['intensity','i','reflectance','reflectivity','remission','amplitude'],r:['red','r'],g:['green','g'],b:['blue','b'],c:['classification','class','label']};
const pick=h=>{const o={};for(const k in NAME){o[k]=-1;for(const n of NAME[k]){const i=h.indexOf(n);if(i>=0){o[k]=i;break;}}}return o;};
const TY={char:[1,'getInt8'],int8:[1,'getInt8'],uchar:[1,'getUint8'],uint8:[1,'getUint8'],short:[2,'getInt16'],int16:[2,'getInt16'],ushort:[2,'getUint16'],uint16:[2,'getUint16'],int:[4,'getInt32'],int32:[4,'getInt32'],uint:[4,'getUint32'],uint32:[4,'getUint32'],float:[4,'getFloat32'],float32:[4,'getFloat32'],double:[8,'getFloat64'],float64:[8,'getFloat64']};
// lines of a text body, without holding the whole file as one string
function*lines(U,at){const dec=new TextDecoder(),chunk=1<<22;let tail='';for(let p=at;p<U.length;p+=chunk){const L=(tail+dec.decode(U.subarray(p,p+chunk),{stream:true})).split(/\r\n|\n|\r/);tail=L.pop();for(const l of L)yield[l,p/U.length];}if(tail)yield[tail,1];}
/* Labels are not LAS classes: 6 is a building in a LAS file, and a pole in the Toronto-3D street scans. What the numbers mean comes from a class list
   opened with the scan (one name and number a line), or is told from how often each one is used. They become LAS classes where one fits, and otherwise
   65 fence, 66 building seen from the street, 67 pole or sign, 68 plants. */
const TORONTO={0:'Unclassified',1:'Ground',2:'Road markings',3:'Natural',4:'Building',5:'Utility line',6:'Pole',7:'Car',8:'Fence'};
const MEANS=[[/mark|road|ground|street|pave|walk|terrain|curb|soil/i,1],[/build|wall|facade|house|roof/i,66],[/pole|sign|light|lamp|signal|post/i,67],[/tree|natur|veg|plant|shrub|bush|hedge/i,68],[/wire|cable|utility|power|line/i,14],[/car|vehic|truck|bus|bike|person|pedes/i,7],[/fence|barrier|rail/i,65]];
function legend(t){const o={};let n=0;for(const l of t.split(/\r?\n/)){if(!l.trim())continue;const m=/^\s*([A-Za-z][\w \-\/]*?)[\s,:;=]+(\d{1,3})\s*$/.exec(l)||/^\s*(\d{1,3})[\s,:;=]+([A-Za-z][\w \-\/]*?)\s*$/.exec(l);if(!m)return null;const a=/^\d/.test(m[1]);o[+m[a?1:2]]=m[a?2:1].replace(/_/g,' ');n++;}return n>1?o:null;}
// the names for the numbers in C, null to leave them as LAS classes, or 0 when nobody can tell what they mean
function scheme(C,n,col){const h=new Uint32Array(256);for(let i=0;i<n;i++)h[C[i]]++;let top=0,k=0;h.forEach((v,i)=>{if(v){top=i;k++;}});if(col!=='label')return null;if(top<=8&&k>=4&&h[1]&&h[2]<.5*h[1])return TORONTO;return k<2||h[2]>.05*n&&top<=22?null:0;}
function relabel(C,n,s){const M=new Uint8Array(256).fill(1);if(s)for(const k in s){const e=MEANS.find(e=>e[0].test(s[k]));M[k]=e?e[1]:1;}for(let i=0;i<n;i++)C[i]=M[C[i]];}
// a file in memory, or one read a piece at a time
const from=b=>b.byteLength===undefined?b:{size:b.byteLength,slice:async(a,e)=>b.slice(a,e)};
async function*pieces(f,at,step=1<<23){for(let p=at;p<f.size;p+=step)yield[new Uint8Array(await f.slice(p,Math.min(f.size,p+step))),p/f.size];}
async function ply(src,say,start,pt){const file=from(src),top=new Uint8Array(await file.slice(0,Math.min(file.size,65536))),head=str(top,0,top.length),m=/end_header\r?\n/.exec(head);if(!m)throw new Error('The PLY header is damaged.');const H=head.slice(0,m.index).split(/\r?\n/),el=[];let fmt='ascii';
  for(const l of H){const w=l.trim().split(/\s+/);if(w[0]==='format')fmt=w[1];else if(w[0]==='element')el.push({n:w[1],c:+w[2],p:[]});else if(w[0]==='property')el[el.length-1].p.push(w[1]==='list'?{list:[w[2],w[3]],n:w[4]}:{t:w[1],n:w[2]});}
  const vi=el.findIndex(e=>e.n==='vertex'),V=el[vi];if(!V||!V.c)throw new Error('This PLY has no points.');if(V.p.some(p=>p.list))throw new Error('This PLY has a layout the app cannot read. Save it again from CloudCompare.');
  const K=pick(V.p.map(p=>plain(p.n)));if(K.x<0||K.y<0||K.z<0)throw new Error('This PLY has no X Y Z.');const rgb=K.r>=0&&K.g>=0&&K.b>=0,ct=rgb?V.p[K.r].t:'',cm=/float|double/.test(ct)?255:/short|16/.test(ct)?1/257:1;start({total:V.c,rgb,type:'PLY',labels:K.c>=0?plain(V.p[K.c].n):''});
  const put=g=>pt(g(K.x),g(K.y),g(K.z),K.I>=0?g(K.I):0,rgb?g(K.r)*cm:0,rgb?g(K.g)*cm:0,rgb?g(K.b)*cm:0,K.c>=0?g(K.c):0),at=m.index+m[0].length;
  if(fmt==='ascii'){let skip=el.slice(0,vi).reduce((s,e)=>s+e.c,0),n=0;const dec=new TextDecoder();let tail='';const row=(l,f)=>{if(!l.trim())return;if(skip){skip--;return;}if(n>=V.c)return;const v=l.trim().split(/\s+/);put(i=>+v[i]);if(++n%200000===0)say('Reading PLY',f,{read:n,of:V.c});};for await(const[u,f]of pieces(file,at,1<<22)){const L=(tail+dec.decode(u,{stream:true})).split(/\r\n|\n|\r/);tail=L.pop();for(const l of L)row(l,f);}row(tail,1);return;}
  const le=fmt!=='binary_big_endian',fixed=!el.slice(0,vi).some(e=>e.p.some(p=>p.list));let dv=fixed?null:new DataView(await file.slice(0,file.size)),o=at;const size=t=>{if(!TY[t])throw new Error('Unknown PLY value type '+t+'.');return TY[t][0];};
  if(fixed)for(const e of el.slice(0,vi))o+=e.c*e.p.reduce((s,p)=>s+size(p.t),0);else for(const e of el.slice(0,vi))for(let i=0;i<e.c;i++)for(const p of e.p)if(p.list){const n=dv[TY[p.list[0]][1]](o,le);o+=size(p.list[0])+n*size(p.list[1]);}else o+=size(p.t);
  let w=0;const of=V.p.map(p=>{const q=w;w+=size(p.t);return q;}),gt=V.p.map(p=>TY[p.t][1]);if(o+w*V.c>file.size)throw new Error('The PLY file is cut short.');let b=0;const g=i=>dv[gt[i]](b+of[i],le);const per=Math.max(1,Math.floor((1<<23)/w));for(let s=0;s<V.c;s+=per){const e=Math.min(V.c,s+per);dv=new DataView(await file.slice(o+s*w,o+e*w));say('Reading PLY',s/V.c,{read:s,of:V.c});for(let i=s;i<e;i++){b=(i-s)*w;put(g);}}}
function lzf(I,n){const O=new Uint8Array(n);let i=0,o=0;while(i<I.length){let c=I[i++];if(c<32){c++;O.set(I.subarray(i,i+c),o);i+=c;o+=c;}else{let l=c>>5;if(l===7)l+=I[i++];let r=o-((c&31)<<8)-I[i++]-1;if(r<0||o+l+2>n)throw new Error('The PCD data is damaged.');for(l+=2;l--;)O[o++]=O[r++];}}return O;}
async function pcd(buf,say,start,pt){let U=new Uint8Array(buf);const head=str(U,0,Math.min(U.length,8192)),m=/^DATA\s+(\S+)\s*?\r?\n/m.exec(head);if(!m)throw new Error('The PCD header is damaged.');const h={};for(const l of head.slice(0,m.index).split(/\r?\n/)){const w=l.trim().split(/\s+/);if(w[0]&&w[0][0]!=='#')h[w[0]]=w.slice(1);}
  const F=h.FIELDS||h.COLUMNS,sz=h.SIZE.map(Number),cn=(h.COUNT||F.map(()=>1)).map(Number),n=+(h.POINTS?h.POINTS[0]:h.WIDTH[0]*h.HEIGHT[0]),K=pick(F.map(plain)),pk=F.findIndex(f=>/^rgba?$/i.test(f));if(K.x<0||K.y<0||K.z<0)throw new Error('This PCD has no X Y Z.');const rgb=pk>=0||K.r>=0&&K.g>=0&&K.b>=0;start({total:n,rgb,type:'PCD',labels:K.c>=0?plain(F[K.c]):''});
  const cs=new DataView(new ArrayBuffer(4)),put=(g,raw)=>{let r=0,e=0,b=0;if(pk>=0){const v=raw(pk);r=v>>>16&255;e=v>>>8&255;b=v&255;}else if(rgb){r=g(K.r);e=g(K.g);b=g(K.b);}pt(g(K.x),g(K.y),g(K.z),K.I>=0?g(K.I):0,r,e,b,K.c>=0?g(K.c):0);};let at=m.index+m[0].length;
  if(m[1]==='ascii'){const ix=[];let q=0;cn.forEach((c,i)=>{ix[i]=q;q+=c;});let k=0;for(const[l,f]of lines(U,at)){if(!l.trim())continue;if(k>=n)break;const v=l.trim().split(/\s+/);put(i=>+v[ix[i]],i=>{if(h.TYPE[i]==='F'){cs.setFloat32(0,+v[ix[i]]);return cs.getUint32(0);}return+v[ix[i]];});if(++k%200000===0)say('Reading PCD',f);}return;}
  const G=h.TYPE.map((t,i)=>t==='F'?sz[i]===8?'getFloat64':'getFloat32':(t==='U'?'getUint':'getInt')+sz[i]*8);let soa=false;if(m[1]==='binary_compressed'){const d=new DataView(buf),a=d.getUint32(at,true),b=d.getUint32(at+4,true);say('Unpacking PCD',0);U=lzf(U.subarray(at+8,at+8+a),b);at=0;soa=true;}else if(m[1]!=='binary')throw new Error('Unknown PCD data type '+m[1]+'.');
  const dv=new DataView(U.buffer),w=sz.map((s,i)=>s*cn[i]),row=w.reduce((a,b)=>a+b,0),of=[];let q=0;w.forEach((s,i)=>{of[i]=q;q+=soa?s*n:s;});if(at+row*n>U.length)throw new Error('The PCD file is cut short.');let k=0;const ad=i=>at+of[i]+k*(soa?w[i]:row),big=i=>/64/.test(G[i])&&!/Float/.test(G[i]),g=i=>big(i)?Number(dv[G[i].replace('get','getBig')](ad(i),true)):dv[G[i]](ad(i),true),raw=i=>dv.getUint32(ad(i),true);
  for(;k<n;k++){put(g,raw);if(k%400000===0)say('Reading PCD',k/n);}}

/* ---------- PTX: one or more scans, each with its own position ---------- */
async function ptx(buf,say,start,pt){const U=new Uint8Array(buf);const sts=[];let left=0,h=[],M=null,scans=0,begun=false,k=0;const rows=U.length/40|0;
  for(const[l,f]of lines(U,0)){const s=l.trim();if(!s)continue;const v=s.split(/\s+/).map(Number);
    if(!left){h.push(v);if(h.length===10){if(h[0].length!==1||h[1].length!==1||h.slice(2,6).some(q=>q.length!==3)||h.slice(6).some(q=>q.length!==4))throw new Error('The PTX header is damaged.');left=h[0][0]*h[1][0];M=h.slice(6);sts.push({name:'Scan '+(sts.length+1),imgs:[],t:M[3].slice(0,3),R:[M[0][0],M[1][0],M[2][0],M[0][1],M[1][1],M[2][1],M[0][2],M[1][2],M[2][2]]});h=[];scans++;}continue;}
    left--;if(!begun){begun=true;start({total:rows,guess:true,rgb:v.length>=7,metric:true,type:'PTX',stations:sts});}if(!v[0]&&!v[1]&&!v[2]){pt(NaN);continue;}const[x,y,z]=v;pt(x*M[0][0]+y*M[1][0]+z*M[2][0]+M[3][0],x*M[0][1]+y*M[1][1]+z*M[2][1]+M[3][1],x*M[0][2]+y*M[1][2]+z*M[2][2]+M[3][2],v[3]||0,v[4]||0,v[5]||0,v[6]||0,0);if(++k%200000===0)say('Reading PTX',f);}
  if(!begun)throw new Error('This PTX has no points.');}

/* ---------- plain text ---------- */
async function text(buf,say,start,pt,name){const U=new Uint8Array(buf);let K=null,hdr=null,k=0,scale=1;const first=[];
  const row=v=>pt(+v[K.x],+v[K.y],+v[K.z],K.I>=0?+v[K.I]:0,K.r>=0?+v[K.r]*scale:0,K.g>=0?+v[K.g]*scale:0,K.b>=0?+v[K.b]*scale:0,K.c>=0?+v[K.c]:0);
  const decide=()=>{const w=Math.min(...first.map(v=>v.length)),rng=i=>first.every(v=>+v[i]>=0&&+v[i]<=255&&Number.isInteger(+v[i])),flt=i=>first.every(v=>+v[i]>=0&&+v[i]<=1);const o=hdr&&hdr.length>=3?pick(hdr.map(plain)):null;
    if(o&&o.x>=0&&o.y>=0&&o.z>=0)K=o;else{K={x:0,y:1,z:2,I:-1,r:-1,g:-1,b:-1,c:-1};const set=(i,r)=>{K.I=i;if(r>=0){K.r=r;K.g=r+1;K.b=r+2;}},col=a=>[0,1,2].every(q=>rng(a+q))||[0,1,2].every(q=>flt(a+q));
      // X Y Z, then intensity, colour, or both in either order
      if(w>=7&&col(4))set(3,4);else if(w>=7&&col(3))set(6,3);else if(w>=6&&col(3))set(-1,3);else if(w>=4)set(3,-1);}
    const rgb=K.r>=0&&K.g>=0&&K.b>=0;if(rgb&&first.every(v=>+v[K.r]<=1&&+v[K.g]<=1&&+v[K.b]<=1)&&first.some(v=>+v[K.r]%1||+v[K.g]%1||+v[K.b]%1))scale=255;
    start({total:Math.max(first.length,Math.ceil(U.length/bytes*first.length)),guess:true,rgb,type:'text'});first.forEach(row);};let bytes=0;
  for(const[l,f]of lines(U,0)){const s=l.trim();if(!s)continue;const v=s.replace(/^\/\/\s*|^#\s*/,'').split(/[\s,;]+/);if(v.length<3)continue;if(!K&&!first.length&&!(Number.isFinite(+v[0])&&Number.isFinite(+v[1])&&Number.isFinite(+v[2]))){hdr=v;continue;}
    if(!K){first.push(v);bytes+=l.length+1;if(first.length>=300)decide();continue;}row(v);if(++k%200000===0)say('Reading text',f);}
  if(!K){if(!first.length)throw new Error('No X Y Z rows were found in this text file.');decide();}}

/* ---------- which one is it? ---------- */
const VENDOR=[[/\.(rcp|rcs)$/i,'ReCap','In ReCap, export the project as E57 or PTS.'],[/\.(fls|fws|lsproj)$/i,'FARO','In FARO SCENE, export the scans as E57.'],[/\.(lgs|lgsx|imp|ptg|ptb|b2g|blk)$/i,'Leica','In Cyclone or Register 360, export as E57 or PTX.'],[/\.(zfs|zfprj)$/i,'Z+F','In LaserControl, export as E57.'],[/\.(tzf|tzs|rwp|rwcx)$/i,'Trimble','In RealWorks or Trimble Business Center, export as E57 or LAZ.'],[/\.(pod)$/i,'Bentley Pointools','Export as E57 or LAZ.'],[/\.(rdb|rdbx|rxp|3dd)$/i,'RIEGL','In RiSCAN PRO, export as LAZ or E57.'],[/\.bin$/i,'CloudCompare','In CloudCompare, save as LAZ or E57.'],[/\.(obj|stl|fbx|glb|gltf|dae)$/i,'3D mesh','This is a surface model, not a scan. Open it in CloudCompare, use Sample points, and save as LAZ.']];
function detect(buf,name){const U=new Uint8Array(buf,0,Math.min(buf.byteLength,2048)),s=str(U,0,Math.min(U.length,16));if(s.startsWith('LASF'))return'las';if(s.startsWith('ASTM-E57'))return'e57';if(/^ply\r?\n/.test(s))return'ply';if(/^#?\s*\.PCD|^VERSION/.test(s)&&/FIELDS|COLUMNS/.test(str(U,0,U.length)))return'pcd';
  const v=VENDOR.find(q=>q[0].test(name));if(v)throw new Error((v[1]==='3D mesh'?'':'This is a '+v[1]+' file, which only its own software can open. ')+v[2]);
  let bad=0;for(const c of U)if(c<9||c>13&&c<32)bad++;if(!bad&&U.length){if(/\.ptx$/i.test(name))return'ptx';if(/\.(xyz|xyzrgb|xyzi|txt|csv|pts|asc|neu)$/i.test(name)||/^[\s\S]*?-?\d[\d.]*[\s,;]+-?\d[\d.]*[\s,;]+-?\d/.test(str(U,0,U.length)))return'text';}
  throw new Error('This file is not a scan the app can read. It opens LAS, LAZ, COPC, E57, PLY, PCD, PTX, PTS, XYZ, CSV and TXT, and any of those in a zip.');}
return{unpack,detect,blob,legend,scheme,relabel,readers:{e57,ply,pcd,ptx,text}};
}
if(typeof module!=='undefined')module.exports=CSTPFormats;
