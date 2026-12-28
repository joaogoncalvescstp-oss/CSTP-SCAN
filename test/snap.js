// node test/snap.js [points per sq ft] [noise ft] [out.xyz]   corners and edges of made-up buildings and curbs of known size; with a file name it only writes the scan, for test/snapui.js
const R=__dirname+'/../src/',Snap=require(R+'snap.js')(),Tiles=require(R+'tiles.js')(),DENS=+(process.argv[2]||60),NOISE=+(process.argv[3]||.02);let s=5;const rnd=()=>{s=(s*1664525+1013904223)%4294967296;return s/4294967296;},G=()=>Math.sqrt(-2*Math.log(rnd()+1e-12))*Math.cos(6.2832*rnd());
const A=.37,ca=Math.cos(A),sa=Math.sin(A),W=(x,y,z)=>[1000+x*ca-y*sa,2000+x*sa+y*ca,z],P=[],gz=(x,y)=>100+.02*x+(y<0?0:.5);
// a flat piece from p along u and v
const patch=(p,u,v,not)=>{const l=(a)=>Math.hypot(...a),n=l(u)*l(v)*DENS;for(let i=0;i<n;i++){const a=rnd(),b=rnd(),q=[0,1,2].map(k=>p[k]+u[k]*a+v[k]*b);if(not&&not(q))continue;P.push(W(...q).map(e=>e+G()*NOISE));}};
patch([-10,-20,99.8],[80,0,1.6],[0,20,0]);patch([-10,0,99.8],[80,0,1.6],[0,0,.5]);patch([-10,0,100.3],[80,0,1.6],[0,50,0],q=>q[0]>20&&q[0]<50&&q[1]>12&&q[1]<32);         // road, 0.5 ft curb, lawn
const buried=q=>q[2]<gz(q[0],q[1]);const box=(x0,y0,x1,y1,b,t)=>{patch([x0,y0,b],[x1-x0,0,0],[0,0,t-b],buried);patch([x0,y1,b],[x1-x0,0,0],[0,0,t-b],buried);patch([x0,y0,b],[0,y1-y0,0],[0,0,t-b],buried);patch([x1,y0,b],[0,y1-y0,0],[0,0,t-b],buried);};box(20,12,50,32,100.9,112);patch([18.5,10.5,112],[33,0,0],[0,23,0]);  // walls, and a roof 1.5 ft past them
patch([-5,20,103],[4,0,0],[0,4,0]);patch([-5,20,100.4],[4,0,0],[0,0,2.6]);patch([-5,20,100.4],[0,4,0],[0,0,2.6]);patch([-1,20,100.4],[0,4,0],[0,0,2.6]);patch([-5,24,100.4],[4,0,0],[0,0,2.6]);                                                               // a 4 ft box
for(let i=0;i<DENS*60;i++)P.push(W(60+G()*2,20+G()*2,105+G()*2));                                                                                                                                                 // a bush
if(process.argv[4]){require('fs').writeFileSync(process.argv[4],P.map(p=>p.map(v=>v.toFixed(4)).join(' ')+' 100').join('\n')+'\n');console.log(P.length,'points');process.exit(0);}
const n=P.length,c={n,x:Float64Array.from(P,p=>p[0]),y:Float64Array.from(P,p=>p[1]),z:Float32Array.from(P,p=>p[2]),I:new Uint16Array(n),C:new Uint8Array(n),NR:new Uint8Array(n)},b={x0:960,y0:1960,x1:1090,y1:2090},t=Tiles.arrange(c,b),S={c,cls:()=>0,tiles:t.tiles,T:t.T};
let bad=0,worst=0;const ok=(v,t)=>{if(!v)bad++;console.log((v?'ok   ':'FAIL ')+t);},LIM=Math.max(.05,2.5*NOISE,.55/Math.sqrt(DENS));
const plan=(x,y,r,want,o)=>{const q=W(x,y,0);return Snap.find(S,{o:[q[0],q[1],500],d:[0,0,-1],r,want,plan:true,...o});},eye=(from,at,r,want)=>{const a=W(...from),q=W(...at),d=q.map((v,i)=>v-a[i]),l=Math.hypot(...d);return Snap.find(S,{o:a,d:d.map(v=>v/l),r,want});};
const local=p=>p&&[(p.x-1000)*ca+(p.y-2000)*sa,-(p.x-1000)*sa+(p.y-2000)*ca,p.z];
const is=(name,f,kind,want)=>{const t=Date.now(),p=f(),ms=Date.now()-t,q=local(p);worst=Math.max(worst,ms);const e=q?want.map((v,i)=>v==null?0:q[i]==null?9:q[i]-v):null,off=e?Math.hypot(...e):NaN;ok(p&&p.kind===kind&&off<LIM,`${name}: ${p?p.kind+', '+off.toFixed(3)+' ft off'+(process.env.V?JSON.stringify(e.map(v=>+v.toFixed(3))):'')+', '+p.why:'nothing'}, ${ms} ms`);};
console.log(`${n} points, ${DENS} per sq ft, noise ${NOISE} ft, allowed ${LIM.toFixed(3)} ft`);
is('plan, building corner under the eave',()=>plan(20.3,12.25,.6,'corner'),'corner',[20,12,gz(20,12)]);
if(DENS>=15)is('plan, roof corner',()=>plan(18.8,10.7,.5,'corner'),'corner',[18.5,10.5,112]);
if(DENS>=15)is('plan, roof edge',()=>plan(30,10.3,.5,'edge'),'edge',[null,10.5,112]);
is('plan, foot of a wall',()=>plan(35,12.3,.6,'edge'),'edge',[null,12,gz(35,12)]);
is('plan, corner of the wall with ground only',()=>plan(50.2,31.8,.6,'corner',{ground:true}),'corner',[50,32,gz(50,32)]);
for(const x of[2,31])if(DENS>=15)for(const y of[-.25,.25])is(`plan, curb at ${x} from the ${y<0?'road, its foot':'lawn, its top'}`,()=>plan(x,y,.5,'edge'),'edge',[null,0,99.8+.02*(x+10)+(y<0?0:.5)]);
is('plan, corner beats edge when both are on',()=>plan(20.3,12.2,.8,'both'),'corner',[20,12,gz(20,12)]);
is('plan, edge when both are on and no corner is near',()=>plan(35,12.3,.6,'both'),'edge',[null,12,gz(35,12)]);
is('sight, top corner of a box',()=>eye([-15,5,106],[-4.8,20.1,103],.5,'corner'),'corner',[-5,20,103]);
is('sight, top edge of a box',()=>eye([-15,5,106],[-3,20,102.85],.4,'edge'),'edge',[null,20,103]);
is('sight, upright edge of a box',()=>eye([-15,5,106],[-4.8,20,101.6],.4,'edge'),'edge',[-5,20,null]);
is('sight, foot of the box',()=>eye([-15,5,106],[-3,20,100.55],.4,'edge'),'edge',[null,20,gz(-3,20)]);
is('sight, corner of wall and soffit',()=>eye([35,-15,105],[20.2,12,111.8],.6,'corner'),'corner',[20,12,112]);
{const p=eye([-15,5,106],[-1,24,100.4],.4,'corner'),q=local(p);ok(!q||Math.hypot(q[0]+1,q[1]-24,q[2]-gz(-1,24))>.3,'sight, a corner hidden behind the box is not taken');}
ok(!plan(5,30,.5,'both'),'open lawn gives nothing');ok(!plan(35,-10,.5,'both'),'open road gives nothing');ok(!plan(60.5,-60,.5,'both'),'no points, nothing');
// the same from many places: how often it answers, and how often the answer is right
const many=(name,N,least,f)=>{let told=0,hit=0,good=0,ms=0;const E=[];for(let i=0;i<N;i++){const t=Date.now(),[p,w]=f();ms+=Date.now()-t;const q=local(p);if(!q)continue;if(p.other&&w[2]!=null){told++;continue;}hit++;const e=Math.hypot(...w.map((v,k)=>v==null?0:q[k]==null?9:q[k]-v));E.push(e);if(e<LIM*1.5)good++;}E.sort((a,b)=>a-b);ok(good>=least*N&&hit-good<=.1*N,`${name}: ${N} clicks, ${hit} answered, ${good} right${told?', '+told+' more said to check the elevation':''}, middle error ${(E[E.length>>1]||0).toFixed(3)}, ${Math.round(ms/N)} ms each`);},j=r=>(rnd()*2-1)*r,one=a=>a[rnd()*a.length|0];
const M=16,thin=DENS<15;
many('building corners',M,.8,()=>{const x=one([20,50]),y=one([12,32]);return[plan(x+j(.3),y+j(.3),.6,'corner'),[x,y,gz(x,y)]];});
many('wall lines',M,.8,()=>{const x=23+rnd()*24;return[plan(x,32+j(.3),.6,'edge'),[null,32,gz(x,32)]];});
if(!thin)many('roof corners',M,.7,()=>{const x=one([18.5,51.5]),y=one([10.5,33.5]);return[plan(x+j(.3),y+j(.3),.6,'corner'),[x,y,112]];});
many('roof edges',M,thin?.4:.7,()=>[plan(21+rnd()*28,10.5+j(.3),.6,'edge'),[null,10.5,112]]);
if(!thin)many('curbs',M,.7,()=>[plan(-5+rnd()*70,j(.25),.5,'edge'),[null,0,null]]);
if(!thin)many('curb elevation, by the side clicked',M*3,.8,()=>{const x=-5+rnd()*70,u=i=>rnd()*.2+.1,y=rnd()<.5?-u():u();return[plan(x,y,.5,'edge'),[null,0,gz(x,y)]];});
{let n=0;for(let i=0;i<100;i++)if(plan(60+G()*2,20+G()*2,.5,i%2?'corner':'both'))n++;ok(n<=8,`a bush: ${n} of 100 clicks gave something`);}
{let n=0;for(let i=0;i<M;i++)if(plan(-4+rnd()*60,(i%2?-14:40)+j(3),.5,'both'))n++;ok(n<=1,`open ground: ${n} of ${M} clicks gave something`);}
console.log('slowest',worst,'ms');console.log(bad?bad+' checks failed':'all checks passed');process.exit(bad?1:0);
