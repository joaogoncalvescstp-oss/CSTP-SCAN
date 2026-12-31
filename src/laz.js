/* Writes LAZ, the packed form of LAS. The LAZ library that comes with the app can only read. This follows LASzip's own coding of plain points and of colour (version 2, in chunks), so any program that opens LAZ opens it. */
function CSTPLaz(){
'use strict';
const PER=50000,MIN=0x1000000;
/* ---------- the arithmetic coder ---------- */
class Out{constructor(){this.b=new Uint8Array(1<<16);this.n=0;}byte(v){if(this.n===this.b.length){const g=new Uint8Array(this.n*2);g.set(this.b);this.b=g;}this.b[this.n++]=v;}all(a){for(const v of a)this.byte(v);}}
class Bit{constructor(){this.c0=1;this.n=2;this.p=1<<12;this.cycle=this.left=4;}
  update(){if((this.n+=this.cycle)>8192){this.n=(this.n+1)>>1;this.c0=(this.c0+1)>>1;if(this.c0===this.n)this.n++;}this.p=Math.floor(this.c0*Math.floor(0x80000000/this.n)/262144);this.cycle=Math.min(64,(5*this.cycle)>>2);this.left=this.cycle;}}
class Sym{constructor(k){this.k=k;this.d=new Uint32Array(k+1);this.c=new Uint32Array(k).fill(1);this.t=0;this.cycle=k;this.update();this.d[k]=32768;this.left=this.cycle=(k+6)>>1;}
  update(){const{k,c,d}=this;if((this.t+=this.cycle)>32768){this.t=0;for(let i=0;i<k;i++)this.t+=c[i]=(c[i]+1)>>1;}const s=Math.floor(0x80000000/this.t);for(let i=0,q=0;i<k;i++){d[i]=Math.floor(s*q/65536);q+=c[i];}this.cycle=Math.min((5*this.cycle)>>2,(k+6)<<3);this.left=this.cycle;}}
class Enc{constructor(out){this.o=out;this.lo=0;this.len=0xffffffff;}
  add(x){const s=this.lo+x;if(s>0xffffffff){this.lo=s-4294967296;let i=this.o.n-1;while(this.o.b[i]===255)this.o.b[i--]=0;this.o.b[i]++;}else this.lo=s;}
  norm(){while(this.len<MIN){this.o.byte(this.lo>>>24);this.lo=(this.lo<<8)>>>0;this.len=(this.len<<8)>>>0;}}
  bit(m,s){const x=m.p*(this.len>>>13);if(s){this.add(x);this.len-=x;}else{this.len=x;m.c0++;}this.norm();if(!--m.left)m.update();}
  sym(m,s){const l=this.len>>>15,x=m.d[s]*l;this.len=s===m.k-1?this.len-x:m.d[s+1]*l-x;this.add(x);this.norm();m.c[s]++;if(!--m.left)m.update();}
  bits(k,v){if(k>19){this.raw(16,v&65535);v>>>=16;k-=16;}this.raw(k,v);}
  raw(k,v){this.len>>>=k;this.add(v*this.len);this.norm();}
  done(){const more=this.len>2*MIN;if(more){this.add(MIN);this.len=MIN>>>1;}else{this.add(MIN>>>1);this.len=MIN>>>9;}this.norm();this.o.byte(0);this.o.byte(0);if(more)this.o.byte(0);}}
/* a whole number told by how far it is from a guess */
class Int{constructor(e,bits,ctx){this.e=e;this.w=bits;this.k=0;this.m=Array.from({length:ctx},()=>new Sym(bits+1));this.z=new Bit();this.f=[];}
  put(guess,v,ctx=0){let c=v-guess;if(this.w===32)c|=0;else c=(c<<16)>>16;let k=0,a=c<=0?-c:c-1;while(a){a=Math.floor(a/2);k++;}this.k=k;this.e.sym(this.m[ctx],k);if(!k){this.e.bit(this.z,c);return;}if(k>=32)return;
    c=c<0?c+2**k-1:c-1;const m=this.f[k]||(this.f[k]=new Sym(1<<Math.min(k,8)));if(k<=8)this.e.sym(m,c);else{const r=k-8;this.e.sym(m,c>>>r);this.e.bits(r,c&(2**r-1));}}}
/* the middle one of the last five steps */
class Mid{constructor(){this.v=[0,0,0,0,0];this.up=true;}
  add(x){const v=this.v;if(this.up){if(x<v[2]){v[4]=v[3];v[3]=v[2];if(x<v[0]){v[2]=v[1];v[1]=v[0];v[0]=x;}else if(x<v[1]){v[2]=v[1];v[1]=x;}else v[2]=x;}else{if(x<v[3]){v[4]=v[3];v[3]=x;}else v[4]=x;this.up=false;}}
    else if(v[2]<x){v[0]=v[1];v[1]=v[2];if(v[4]<x){v[2]=v[3];v[3]=v[4];v[4]=x;}else if(v[3]<x){v[2]=v[3];v[3]=x;}else v[2]=x;}else{if(v[1]<x){v[0]=v[1];v[1]=x;}else v[0]=x;this.up=true;}}}
/* ---------- one chunk: points s to e. at gives a point: x, y, z, strength, echoes, class, and red, green, blue ---------- */
const CTX=[14,0,1,3,6,10,10,9],clamp=v=>v<0?0:v>255?255:v,even=(k,top)=>k<top?k&~1:top;
function chunk(out,at,s,e,rgb){const p=at(s),h=new DataView(new ArrayBuffer(rgb?26:20)),flag=n=>1|n<<3;for(let k=0;k<3;k++)h.setInt32(k*4,p[k],true);h.setUint16(12,p[3],true);h.setUint8(14,flag(p[4]));h.setUint8(15,p[5]);if(rgb)for(let k=0;k<3;k++)h.setUint16(20+k*2,p[6+k]*257,true);out.all(new Uint8Array(h.buffer));
  const E=new Enc(out),what=new Sym(64),fl={},cl={},I=new Int(E,16,4),X=new Int(E,32,2),Y=new Int(E,32,22),Z=new Int(E,32,20),mx=Array.from({length:16},()=>new Mid()),my=mx.map(()=>new Mid()),lz=new Int32Array(8),li=new Int32Array(16),used=new Sym(128),cd=Array.from({length:6},()=>new Sym(256)),of=(o,k)=>o[k]||(o[k]=new Sym(256));let L=p.slice();
  for(let i=s+1;i<e;i++){const q=at(i),n=q[4],m=CTX[n],one=n===1?1:0,a=q[4]!==L[4],b=li[m]!==q[3],c=q[5]!==L[5];E.sym(what,a<<5|b<<4|c<<3);if(a)E.sym(of(fl,flag(L[4])),flag(n));if(b){I.put(li[m],q[3],Math.min(m,3));li[m]=q[3];}if(c)E.sym(of(cl,L[5]),q[5]);
    const dx=q[0]-L[0]|0,dy=q[1]-L[1]|0;X.put(mx[m].v[2],dx,one);mx[m].add(dx);Y.put(my[m].v[2],dy,one+even(X.k,20));my[m].add(dy);Z.put(lz[n-1],q[2],one+even((X.k+Y.k)>>1,18));lz[n-1]=q[2];
    // the app holds 8 bits of each colour; both halves of the 16 in the file are the same
    if(rgb){const[r,g,u]=[q[6],q[7],q[8]],[R,G,U]=[L[6],L[7],L[8]],grey=r===g&&r===u;E.sym(used,(r!==R?3:0)|(g!==G?12:0)|(u!==U?48:0)|(grey?0:64));let d=r-R;if(d){E.sym(cd[0],d&255);E.sym(cd[1],d&255);}
      if(!grey){const v=clamp(d+G),w=clamp(Math.trunc((d+g-G)/2)+U);if(g!==G)E.sym(cd[2],g-v&255);if(u!==U)E.sym(cd[4],u-w&255);if(g!==G)E.sym(cd[3],g-v&255);if(u!==U)E.sym(cd[5],u-w&255);}}
    L=q.slice();}
  E.done();}
/* ---------- the file: LAS 1.4, points of kind 0, or 2 with colour ---------- */
/* c: a cloud as the reader gives it. about is kept in the file in words of its own, see README */
function write(c,wkt,about){const rgb=!!c.rgb,T=new TextEncoder(),sc=.001,X=[c.x,c.y,c.z],of=[c.ox,c.oy,0],size=rgb?26:20,V=[];
  {const d=new DataView(new ArrayBuffer(rgb?46:40));d.setUint16(0,2,true);d.setUint8(4,2);d.setUint8(5,2);d.setUint32(12,PER,true);d.setBigInt64(16,-1n,true);d.setBigInt64(24,-1n,true);d.setUint16(32,rgb?2:1,true);[6,20,2].concat(rgb?[8,6,2]:[]).forEach((v,i)=>d.setUint16(34+i*2,v,true));V.push(['laszip encoded',22204,new Uint8Array(d.buffer),'LASzip']);}
  if(wkt)V.push(['LASF_Projection',2112,T.encode(wkt+'\0'),'WKT']);if(about)V.push(['CSTP Scan',1,T.encode(JSON.stringify(about)),'Object for training']);
  const off=375+V.reduce((s,v)=>s+54+v[2].length,0),out=new Out(),H=new DataView(new ArrayBuffer(off)),str=(o,t)=>{for(let i=0;i<t.length;i++)H.setUint8(o+i,t.charCodeAt(i));},D=new Date(),day=Math.floor((D-new Date(D.getFullYear(),0,0))/864e5),m=[1e18,1e18,1e18,-1e18,-1e18,-1e18],echo=new Uint32Array(8),en=i=>Math.max(1,Math.min(7,c.NR[i]));
  for(let i=0;i<c.n;i++){echo[en(i)]++;for(let k=0;k<3;k++){const v=Math.round(X[k][i]/sc);if(v<m[k])m[k]=v;if(v>m[k+3])m[k+3]=v;}}
  str(0,'LASF');H.setUint16(6,wkt?16:0,true);H.setUint8(24,1);H.setUint8(25,4);str(26,'CSTP Scan');str(58,'CSTP Scan object');H.setUint16(90,day,true);H.setUint16(92,D.getFullYear(),true);H.setUint16(94,375,true);H.setUint32(96,off,true);H.setUint32(100,V.length,true);H.setUint8(104,(rgb?2:0)|128);H.setUint16(105,size,true);H.setUint32(107,c.n,true);H.setUint32(111,c.n,true);H.setBigUint64(247,BigInt(c.n),true);H.setBigUint64(255,BigInt(c.n),true);
  for(let k=0;k<3;k++){H.setFloat64(131+k*8,sc,true);H.setFloat64(155+k*8,of[k],true);H.setFloat64(179+k*16,m[k+3]*sc+of[k],true);H.setFloat64(187+k*16,m[k]*sc+of[k],true);}
  let o=375;for(const[u,id,b,t]of V){str(o+2,u);H.setUint16(o+18,id,true);H.setUint16(o+20,b.length,true);str(o+22,t);new Uint8Array(H.buffer).set(b,o+54);o+=54+b.length;}
  const at=i=>{const q=[Math.round(X[0][i]/sc),Math.round(X[1][i]/sc),Math.round(X[2][i]/sc),c.I[i],en(i),c.C[i]&31];if(rgb)q.push(c.rgb[i*3],c.rgb[i*3+1],c.rgb[i*3+2]);return q;};
  // the points, with where the list of chunks is put in front and the list itself behind
  for(let i=0;i<8;i++)out.byte(0);const L=[];for(let s=0;s<c.n;s+=PER){const a=out.n;chunk(out,at,s,Math.min(c.n,s+PER),rgb);L.push(out.n-a);}
  const tab=out.n,h=new DataView(new ArrayBuffer(8));h.setUint32(4,L.length,true);out.all(new Uint8Array(h.buffer));const E=new Enc(out),I=new Int(E,32,2);L.forEach((v,i)=>I.put(i?L[i-1]:0,v,1));E.done();new DataView(out.b.buffer).setBigInt64(0,BigInt(off+tab),true);return[H.buffer,out.b.slice(0,out.n)];}
return{write};
}
if(typeof module!=='undefined')module.exports=CSTPLaz;
