/* Tree trunks at breast height: 4.5 ft above the ground, as foresters measure them. A tree with several trunks gets the sum of them all.
   P: points round one tree, [x, y, height above ground]. x,y: where the tree is. */
function CSTPTrunk(){
'use strict';
const BH=4.5,hyp=Math.hypot,med=a=>{const s=a.slice().sort((p,q)=>p-q);return s[s.length>>1];};
/* least squares circle, from a first guess */
function round(L,c){let[x,y,r]=c;for(let t=0;t<12;t++){let A=0,B=0,C=0,D=0,E=0,F=0,G=0,H=0,I=0;for(const p of L){const dx=p[0]-x,dy=p[1]-y,d=hyp(dx,dy)||1e-6,a=dx/d,b=dy/d,e=d-r;A+=a*a;B+=a*b;C+=a;D+=b*b;E+=b;F+=1;G+=a*e;H+=b*e;I+=e;}
    const det=A*(D*F-E*E)-B*(B*F-E*C)+C*(B*E-D*C);if(Math.abs(det)<1e-9)return null;const X=(G*(D*F-E*E)-B*(H*F-E*I)+C*(H*E-D*I))/det,Y=(A*(H*F-E*I)-G*(B*F-E*C)+C*(B*I-H*C))/det,R=(A*(D*I-H*E)-B*(B*I-H*C)+G*(B*E-D*C))/det;x+=X;y+=Y;r+=R;if(!(r>.03&&r<4))return null;if(Math.abs(X)+Math.abs(Y)+Math.abs(R)<1e-5)break;}return[x,y,r];}
const turn=(L,x,y)=>{const s=new Set();for(const p of L)s.add(Math.floor((Math.atan2(p[1]-y,p[0]-x)+Math.PI)/6.28319*24)%24);return s.size;};
function circles(P){let near=[],h=.5;for(;h<1.3;h+=.3){near=P.filter(p=>Math.abs(p[2]-BH)<=h);if(near.length>=120)break;}if(near.length<12)return[];const k=Math.ceil(near.length/4000);near=near.filter((_,i)=>i%k===0);
  let s=17;const rnd=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;},out=[];
  for(let n=0;n<8&&near.length>=12;n++){let best=null,bs=0;for(let t=0;t<700;t++){const a=near[rnd()*near.length|0];let b=null,c=null;for(let q=0;q<12&&!c;q++){const w=near[rnd()*near.length|0],d=hyp(w[0]-a[0],w[1]-a[1]);if(d<.08||d>3)continue;if(!b)b=w;else if(hyp(w[0]-b[0],w[1]-b[1])>.08)c=w;}if(!c)continue;
      const ax=b[0]-a[0],ay=b[1]-a[1],bx=c[0]-a[0],by=c[1]-a[1],d=2*(ax*by-ay*bx);if(Math.abs(d)<1e-6)continue;const x=(by*(ax*ax+ay*ay)-ay*(bx*bx+by*by))/d,y=(ax*(bx*bx+by*by)-bx*(ax*ax+ay*ay))/d,r=hyp(x,y);if(r<.1||r>2.6)continue;const X=a[0]+x,Y=a[1]+y,tol=Math.max(.04,Math.min(.1,.09*r));let m=0,inn=0,sec=0;for(const p of near){const e=hyp(p[0]-X,p[1]-Y);if(Math.abs(e-r)<tol){m++;sec|=1<<(Math.floor((Math.atan2(p[1]-Y,p[0]-X)+Math.PI)/6.28319*24)%24);}else if(e<r-tol)inn++;}
      let g=0;for(let q=sec;q;q&=q-1)g++;if(m<8||g<5||g<7&&m<20||inn>.25*m)continue;const v=m*Math.min(1,g/12)-1.5*inn;if(v>bs){bs=v;best=[X,Y,r];}}
    if(!best)break;let L=[];for(let t=0;t<4&&best;t++){const[x,y,r]=best,tol=Math.max(.05,Math.min(.12,.1*r));L=near.filter(p=>Math.abs(hyp(p[0]-x,p[1]-y)-r)<tol);best=L.length<8?null:round(L,best);}
    if(!best)break;const[x,y,r]=best,g=turn(L,x,y);near=near.filter(p=>hyp(p[0]-x,p[1]-y)>r+.12);
    // a trunk goes on above and below the slice, and leaves do not make a clean ring
    const up=P.filter(p=>p[2]>5&&hyp(p[0]-x,p[1]-y)<r+.35).length,lo=P.filter(p=>p[2]<4&&hyp(p[0]-x,p[1]-y)<r+.35).length,rms=Math.sqrt(L.reduce((a,p)=>a+(hyp(p[0]-x,p[1]-y)-r)**2,0)/L.length);// a trunk half hidden by another shows only a narrow piece, which has to be clean
    if(r<.1||r>2.6||g<5||g<7&&(L.length<20||r>1.2||rms>.035)||up<3||lo<3||rms>.06*r+.03)continue;out.push({x,y,r,n:L.length});}
  return out;}
/* the trunk or trunks of the tree at x,y: {d inches in all, trunks:[{x,y,d}], x, y}, or null. Trunks less than gap ft apart, bark to bark, are one tree */
function measure(P,x,y,reach=4,gap=1.5){const C=circles(P).map(c=>({...c,e:Math.max(0,hyp(c.x-x,c.y-y)-c.r)})).sort((a,b)=>a.e-b.e);if(!C.length||C[0].e>reach)return null;const G=[C[0]];for(let more=true;more;){more=false;for(const c of C)if(!G.includes(c)&&hyp(c.x-C[0].x,c.y-C[0].y)<5&&G.some(g=>hyp(g.x-c.x,g.y-c.y)-g.r-c.r<gap)){G.push(c);more=true;}}
  G.sort((a,b)=>b.r-a.r);const w=G.reduce((s,g)=>s+g.r,0);return{d:24*w,trunks:G.map(g=>({x:g.x,y:g.y,d:24*g.r})),x:G.reduce((s,g)=>s+g.x*g.r,0)/w,y:G.reduce((s,g)=>s+g.y*g.r,0)/w};}
return{measure,BH};
}
if(typeof module!=='undefined')module.exports=CSTPTrunk;
