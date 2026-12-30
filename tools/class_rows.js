// node tools/class_rows.js outdir weights.json|- scene.bin ...   training rows for tools/train_classes.py: what the app measures round each cell, and its true class.
// scene.bin: uint32 n, then x, y, z (ft, float32 each), number of returns and class (uint8 each). Classes 0 to 6 as OUT in src/classify.js, 255 unknown.
// With weights of the first network the rows also hold what it said nearby, for training the second.
const fs=require('fs'),path=require('path'),Eng=require('../src/engine.js')(),[,,dir,wf,...files]=process.argv,M=wf==='-'?null:JSON.parse(fs.readFileSync(wf)),C=require('../src/classify.js')(Eng,M),n1=M&&C.net(C.unpack(M)[0]),NF=C.NF+(M?C.CTX:0);
let s=1;const R=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^(s>>>15),1|s);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;},G=()=>Math.sqrt(-2*Math.log(R()+1e-12))*Math.cos(6.28318*R());
for(const f of files){const b=fs.readFileSync(f),n=b.readUInt32LE(0),fl=k=>new Float32Array(b.buffer.slice(b.byteOffset+4+k*4*n,b.byteOffset+4+(k+1)*4*n)),x=fl(0),y=fl(1),z=fl(2),nr=b.subarray(4+12*n,4+13*n),lab=b.subarray(4+13*n,4+14*n),name=path.basename(f,'.bin'),air=/^[ont]_/.test(name);
  s=[...name].reduce((a,c)=>a*31+c.charCodeAt(0)|0,7);let W=0,H=0;for(let i=0;i<n;i++){if(x[i]>W)W=x[i];if(y[i]>H)H=y[i];}
  // the scan as it is, and thinned as the app thins large files
  for(const keep of air?[1,.3]:[1,.2,.04]){const P=[[],[],[],[],[]],add=(a,b,c,d,e)=>{P[0].push(a);P[1].push(b);P[2].push(c);P[3].push(d);P[4].push(e);};for(let i=0;i<n;i++)if(keep===1||R()<keep)add(x[i],y[i],z[i],nr[i],lab[i]);
    const mk=()=>{const m=P[0].length;return{n:m,x:Float32Array.from(P[0]),y:Float32Array.from(P[1]),z:Float32Array.from(P[2]),C:new Uint8Array(m),NR:Uint8Array.from(P[3])};};let c=mk(),g=Eng.groundOf(c);
    // few labelled scans name their wires, so sagging lines are hung in every scene
    const runs=Math.max(2,Math.round(W*H/40000));for(let r=0;r<runs;r++){const a=R()*Math.PI,ux=Math.cos(a),uy=Math.sin(a),cx=R()*W,cy=R()*H,len=80+R()*140,h=18+R()*27,sag=1+R()*4,k=1+Math.floor(R()*4),step=(air?.8+R()*3:.03+R()*.25)/Math.max(.15,keep),no=.02+R()*.1,gx=g.dem.bil(cx,cy);
      for(let q=0;q<k;q++){const flat=R()<.5,o=flat?q*(1.5+R()*2):0,up=flat?0:q*(1+R()*2);for(let t=0;t<len;t+=step*(.4+1.2*R())){const X=cx+ux*(t-len/2)-uy*o,Y=cy+uy*(t-len/2)+ux*o;if(X<0||Y<0||X>W||Y>H)continue;add(X+G()*no,Y+G()*no,gx+h+up-4*sag*(t/len)*(1-t/len)+G()*no,1,6);}}}
    c=mk();if(name.length%2===0&&keep<1||!air)c.NR.fill(1);g=Eng.groundOf(c);const Q=C.measure(c,g.b,(a,b)=>g.dem.bil(a,b),()=>{}),m=Q.m,v=new Uint16Array(m*8);
    for(let i=0;i<c.n;i++)if(Q.cell[i]>=0){const l=P[4][i];v[Q.cell[i]*8+(l>6?7:l)]++;}
    const T=new Uint8Array(m).fill(255),num=new Uint32Array(7);for(let j=0;j<m;j++){let k=0,t=0;for(let i=0;i<8;i++){t+=v[j*8+i];if(v[j*8+i]>v[j*8+k])k=i;}if(k<7&&v[j*8+k]>=.7*t){T[j]=k;num[k]++;}}
    let ctx=null;if(M){const Pr=new Float32Array(m*C.NC),X=new Float32Array(C.NF);for(let j=0;j<m;j++){C.row(Q,j,X,0);n1(X,Pr,j*C.NC);}ctx=C.context(Q,Pr);}
    const most=5000,rows=[],o=new Float32Array(NF+2);for(let j=0;j<m;j++){const t=T[j];if(t===255||R()>most/num[t])continue;C.row(Q,j,o,0);if(ctx)ctx(j,o,C.NF);o[NF]=t;o[NF+1]=Math.max(1,num[t]/most);rows.push(Buffer.from(o.buffer.slice(0)));}
    fs.writeFileSync(path.join(dir,`${name}_${keep}.f32`),Buffer.concat(rows));console.log(name,keep,'cells',m,'of',c.n,'points; rows',rows.length,[...num].join(' '));}}
