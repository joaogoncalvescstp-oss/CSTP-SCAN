// node test/solid.js   best-fit solids on made scans of known size: what shapes come out, the volume, how close to the points. Runs each case in its own process, a few at a time
const Sol=require('../src/solid.js'),fs=require('fs'),path=require('path'),V=path.join(__dirname,'../vendor/');
const js=fs.readFileSync(V+'manifold.js','utf8');const getMani=()=>new Function('require','__dirname',js+';return createManifold')(require,V)({wasmBinary:fs.readFileSync(V+'manifold.wasm')});
let s=7;const R=()=>{s=(s*1664525+1013904223)%4294967296;return s/4294967296;},g=()=>(R()+R()+R()+R()-2)*.03;
/* points all over the surface of a thing given as inside(x,y,z), by shooting rays along each axis: what a perfect scan would see. hide(p,n) leaves points out */
function scan(inside,b,step,hide){const P=[],e=.02;for(let a=0;a<3;a++){const[u,v]=[0,1,2].filter(k=>k!==a);for(let i=b[u*2]+step*R();i<b[u*2+1];i+=step)for(let j=b[v*2]+step*R();j<b[v*2+1];j+=step){const p=[0,0,0];p[u]=i;p[v]=j;let was=false;for(let t=b[a*2]-.5;t<b[a*2+1]+.5;t+=.1){p[a]=t;const now=inside(...p);if(now!==was){let x=t-.1,y=t;for(let r=0;r<12;r++){p[a]=(x+y)/2;inside(...p)===now?y=p[a]:x=p[a];}const q=p.slice();q[a]=x;if(!hide||!hide(q,a,now?-1:1))P.push(q[0]+g(),q[1]+g(),q[2]+g());was=now;}}}}return P;}
const turn=(P,y)=>{const c=Math.cos(y),d=Math.sin(y),o=new Float64Array(P.length);for(let i=0;i<P.length;i+=3){o[i]=500+P[i]*c-P[i+1]*d;o[i+1]=900+P[i]*d+P[i+1]*c;o[i+2]=100+P[i+2];}return o;};
const I=(v,a,b)=>v>a&&v<b,none=(q,a,d)=>a===2&&d<0&&q[2]<.05;/* the underside is never seen */
const CASE={
  box:{in:(x,y,z)=>I(x,0,30)&&I(y,0,20)&&I(z,0,12),b:[0,30,0,20,0,12],vol:7200,want:'+box'},
  ell:{in:(x,y,z)=>I(z,0,10)&&(I(x,0,40)&&I(y,0,14)||I(x,0,15)&&I(y,0,36)),b:[0,40,0,36,0,10],vol:10*(560+15*22),want:'+box +box'},
  tank:{in:(x,y,z)=>I(z,0,16)&&(x-10)**2+(y-10)**2<100,b:[0,20,0,20,0,16],vol:Math.PI*1600,want:'+cyl'},
  dome:{in:(x,y,z)=>(x-10)**2+(y-10)**2+(z-8)**2<100&&z>0,b:[0,20,0,20,0,18],vol:Math.PI*(4000/3-4*(30-2)/3),want:'+ball'},
  pit:{in:(x,y,z)=>I(x,0,24)&&I(y,0,18)&&I(z,0,8)&&!(I(x,6,16)&&I(y,5,13)&&z>3),b:[0,24,0,18,0,8],vol:24*18*8-400,want:'+box -box'},
  pierhole:{in:(x,y,z)=>I(x,0,30)&&I(y,0,6)&&I(z,0,18)&&(x-15)**2+(z-9)**2>25,b:[0,30,0,6,0,18],vol:30*6*18-Math.PI*150,want:'+box -cyl'},
  arch:{in:(x,y,z)=>I(x,0,50)&&I(y,0,8)&&I(z,0,24)&&!(I(x,17,33)&&z<12)&&!((x-25)**2+(z-12)**2<64&&z>=12),b:[0,50,0,8,0,24],vol:8*(1200-192-Math.PI*32),want:'+box -box -cyl'},
  gable:{in:(x,y,z)=>I(x,0,40)&&I(y,0,24)&&z>0&&z<10+.5*Math.min(y,24-y),b:[0,40,0,24,0,16],vol:40*(240+72),want:'+box -wedge -wedge'},
  silo:{in:(x,y,z)=>I(x,0,30)&&I(y,0,20)&&I(z,0,12)||(x-36)**2+(y-10)**2<64&&I(z,0,25),b:[0,44,0,20,0,25],vol:0,want:'+box +cyl'},
  wing:{in:(x,y,z)=>{if(!I(z,0,10))return false;if(I(x,0,30)&&I(y,0,16))return true;const c=Math.SQRT1_2,a=(x-24)*c+(y-10)*c,b=(y-10)*c-(x-24)*c;return I(a,0,30)&&I(b,-6,6);},b:[0,52,0,40,0,10],vol:0,want:'+box +box'},
  back:{in:(x,y,z)=>I(x,0,30)&&I(y,0,20)&&I(z,0,12),b:[0,30,0,20,0,12],vol:7200,want:'+box',hide:(q,a,d)=>a===1&&d>0||a===2&&d<0,miss:'side'},
  air:{in:(x,y,z)=>I(x,0,40)&&I(y,0,5)&&I(z,12,16),b:[0,40,0,5,12,16],vol:800,want:'+box',air:true,hide:()=>false},
  shell:{in:(x,y,z)=>I(x,0,40)&&I(y,0,24)&&I(z,0,11)&&!(I(x,.8,39.2)&&I(y,.8,23.2)),b:[0,40,0,24,0,11],vol:40*24*11,want:'+box',miss:'top',hide:(q,a,d)=>none(q,a,d)||a===1&&I(q[0],18,21)&&q[2]<7}};
/* shapes that lean, taper or curve. ax: how far along an axis a point lies, and how far from it */
const ax=(c,d)=>{const l=Math.hypot(...d);d=d.map(v=>v/l);return(x,y,z)=>{const a=x-c[0],b=y-c[1],e=z-c[2],t=a*d[0]+b*d[1]+e*d[2];return[t,Math.sqrt(Math.max(0,a*a+b*b+e*e-t*t))];};},leg=ax([6,8,0],[.4,.1,1]),brace=ax([20,6,10],[1,0,1]),bore=ax([12,10,8],[1,.5,.3]),hub=ax([16,14,8],[.3,-.2,1]);
/* rock: a ball pushed in and out by waves of every size, each half as long and .6 as high as the last */
const bump=(x,y,z)=>{let s=0,f=.35,a=1.5;for(let i=0;i<5;i++){s+=a*Math.sin(f*x+i*1.3+Math.sin(f*z*.7))*Math.sin(f*y*1.1+i*2.1)*Math.cos(f*z*.9+i);f*=2;a*=.6;}return s;};
Object.assign(CASE,{
  lean:{in:(x,y,z)=>{const[t,r]=leg(x,y,z);return z>0&&t<24&&r<3;},b:[0,20,0,16,0,25],vol:0,want:'+cone'},
  cone:{in:(x,y,z)=>I(z,0,16)&&Math.hypot(x-10,y-10)<9-.35*z,b:[0,20,0,20,0,16],vol:0,want:'+cone'},
  tip:{in:(x,y,z)=>I(x,0,20)&&I(y,0,20)&&I(z,0,10)||z>=10&&Math.hypot(x-10,y-10)<8-.6*(z-10),b:[0,20,0,20,0,24],vol:0,want:'+box +cone'},
  knee:{in:(x,y,z)=>{if(I(x,0,6)&&I(y,0,12)&&I(z,0,30)||I(x,0,34)&&I(y,0,12)&&I(z,24,30))return true;const[t,r]=brace(x,y,z);return r<1.6&&z<25&&x>5;},b:[0,34,0,12,0,30],vol:0,want:'+box +box +cone'},
  bore:{in:(x,y,z)=>I(x,0,24)&&I(y,0,20)&&I(z,0,16)&&bore(x,y,z)[1]>4,b:[0,24,0,20,0,16],vol:0,want:'+box -cone'},
  ring:{in:(x,y,z)=>{const[t,r]=hub(x,y,z);return Math.hypot(r-10,t)<2.5;},b:[2,30,0,28,0,16],vol:2*Math.PI*Math.PI*10*6.25,want:'+ring',air:true,hide:()=>false},
  bend:{in:(x,y,z)=>x>0&&z>0&&Math.hypot(Math.hypot(x,z)-14,y-4)<3,b:[0,17,1,7,0,17],vol:Math.PI*9*14*Math.PI/2,want:'+ring',air:true,hide:()=>false},
  egg:{in:(x,y,z)=>{const a=(x-14)*.8+(z-10)*.6,b=(z-10)*.8-(x-14)*.6;return(a/12)**2+((y-9)/8)**2+(b/5)**2<1;},b:[1,27,0,18,0,20],vol:4/3*Math.PI*480,want:'+egg',air:true,hide:()=>false},
  round:{in:(x,y,z)=>((Math.abs((x-12)/12)**5+Math.abs((y-9)/9)**5)+Math.abs((z-6)/6)**5)<1,b:[0,24,0,18,0,12],vol:0,want:'+super',air:true,hide:()=>false},
  tower:{in:(x,y,z)=>I(z,0,40)&&Math.hypot(x-16,y-16)<9*Math.sqrt(1+((z-28)/22)**2),b:[0,32,0,32,0,40],vol:0,want:'+lathe'},
  rock:{in:(x,y,z)=>z>0&&Math.hypot(x-13,y-13,z-4)<10+bump(x,y,z),b:[0,26,0,26,0,18],vol:0,form:'free',want:'+free'}});
const one=async n=>{const c=CASE[n];let v=c.vol;if(!v){let k=0,b=c.b,m=0;for(let x=b[0]+.1;x<b[1];x+=.2)for(let y=b[2]+.1;y<b[3];y+=.2)for(let z=b[4]+.1;z<b[5];z+=.2){m++;if(c.in(x,y,z))k++;}v=k*.008;}const P=turn(scan(c.in,c.b,.35,c.hide||none),.37),t=Date.now(),S=Sol(getMani);if(process.argv[4])S.fit.log=console.log;const r=await S.fit(P,{floor:c.air?null:100,detail:process.argv[3]||'normal',form:c.form||'auto'});if(r.error)return console.log(`FAIL ${n}  ${r.error}`),1;
  const got=r.shapes.map(q=>(q.op>0?'+':'-')+q.k).sort().join(' '),want=c.want.split(' ').sort().join(' '),e=r.vol/v-1,E=new Map();for(const f of r.f)for(let i=0;i<3;i++){const k=f[i]+'_'+f[(i+1)%3];E.set(k,(E.get(k)||0)+1);}const tight=[...E].every(([k,m])=>m===1&&E.get(k.split('_').reverse().join('_'))===1),ok=got===want&&Math.abs(e)<.015&&tight&&r.half<(c.form?.12:.05)&&(!c.miss||r.miss.includes(c.miss));
  console.log(`${ok?'ok   ':'FAIL '}${n}  ${got}  volume ${(e*100).toFixed(2)}%  half ${r.half.toFixed(3)} most ${r.most.toFixed(3)}  ${r.f.length} faces ${r.e.length} edges ${tight?'':'NOT CLOSED '}${r.miss.join()} cell ${r.cell.toFixed(2)} gap ${r.gap.toFixed(1)} ${((Date.now()-t)/1000).toFixed(1)} s${r.rough?' roughness '+r.rough.D.toFixed(3):''}`);if(!ok||process.argv[4])console.log(r.shapes.map(q=>'      '+JSON.stringify(q,(k,v)=>k==='v'||k==='f'?v.length:typeof v==='number'?+v.toFixed(2):v)).join('\n'));return ok?0:1;};
if(process.argv[2]&&CASE[process.argv[2]])one(process.argv[2]).then(e=>process.exit(e));else{const Q=Object.keys(CASE);let bad=0;const next=()=>new Promise(ok=>{const n=Q.shift();if(!n)return ok();require('child_process').execFile(process.execPath,[__filename,n],(e,o,x)=>{if(e)bad++;process.stdout.write(o+(e&&!o?x:''));next().then(ok);});});Promise.all([1,2,3,4].map(next)).then(()=>{console.log(bad?bad+' cases failed':'all cases passed');process.exit(bad?1:0);});}
