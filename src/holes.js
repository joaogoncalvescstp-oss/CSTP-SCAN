/* Fill voids in the scan: ground the scanner did not see (behind cars, under people, in shadows) gets made-up ground points
   on the ground surface that Extract topo worked out, coloured from the aerial map, so the scan reads as whole.
   A hole is ground with no scan point within 0.75 ft, out to the scanned ground round it, and closed in by it: what runs out to the edge of the scan
   is left alone, and so are holes bigger than the limit and, if ticked, what lies inside a building outline.
   The made-up points are drawn with the scan and can be saved as their own LAS file, marked synthetic. The scan itself is not changed. */
function holeTool(){
const H={cells:null,col:null,key:'',n:0,area:0,holes:0,map:''};
const on=()=>$('hfOn').checked,max=()=>Math.max(1,num('hfMax',400)),inB=()=>$('hfB').checked;
// inside a closed building outline, by the cell's centre
function buildings(){return F.filter(f=>f.on&&f.kind==='line'&&f.closed&&f.v.length>2&&/^(BLD|BGCR|BCAN)$/.test(f.code)&&!f.mem).map(f=>{const x=f.v.map(v=>v.x),y=f.v.map(v=>v.y);return{f,x0:Math.min(...x),x1:Math.max(...x),y0:Math.min(...y),y1:Math.max(...y)};});}
const inside=(b,x,y)=>{if(x<b.x0||x>b.x1||y<b.y0||y>b.y1)return false;let r=false;const V=b.f.v;for(let i=0,j=V.length-1;i<V.length;j=i++)if(V[i].y>y!==V[j].y>y&&x<(V[j].x-V[i].x)*(y-V[i].y)/(V[j].y-V[i].y)+V[i].x)r=!r;return r;};
/* What stands on the ground stays as scanned. A car stands on its four tyres, with open space under its body, so the ground where it
   was parked is filled and its tyres are not. A pole, post, sign, hydrant or pedestal stands on the ground all round its base, so
   its base is not filled: no cell is filled where a scan point that is not ground lies less than 0.6 ft above the ground, and none
   near a vertical item in the drawing, even where the scan shows nothing of it. */
const UP=/^(UPP|UTPP|UGP|ULP|ULS|UTS|UTSL|USLPD|TFLG|TPST|TSGN|UPED|MAIL|TDTR|TCTR|TSTP|WHYD|WTNH|WYH|WPIV|UBX|UEBX|UFBX|UFPD|UPD|UTBX|UTPD|UTVBX|UTVPD|UEMTR|UMTR|UNGS|WMT)$/;
const reach=f=>/^(TDTR|TCTR|TSTP)$/.test(f.code)?Math.max(.5,((f.info&&f.info.dbh)||12)/24)+.5:/(BX|PD|MTR|^UNGS|^WMT)$/.test(f.code)?1.5:/^(WHYD|WTNH|WYH|WPIV)$/.test(f.code)?1:/^(TPST|TSGN|UPED|MAIL)$/.test(f.code)?.6:1;
function standing(g){const nx=g.nx,ny=g.ny,cs=g.cs,b=new Uint8Array(nx*ny);let n=0;
  if(D&&D.tiles)D.tiles.forEach((t,ti)=>{const lv=have[ti];if(!lv)return;const k=D.T/65535,q=Math.max(.01,t.z1-t.z0)/65535;for(const l of lv){const{X,Y,Z,g:G}=l;for(let i=0;i<l.n;i++){if(G[i]===1||G[i]===2)continue;const x=t.x0+X[i]*k,y=t.y0+Y[i]*k,ci=Math.floor((x-g.x0)/cs),cj=Math.floor((y-g.y0)/cs);if(ci<0||cj<0||ci>=nx||cj>=ny)continue;const c=cj*nx+ci,h=t.z0+Z[i]*q-g.v[c];if(h>-.3&&h<.6&&!b[c]){b[c]=1;n++;}}}});
  for(const f of F){if(!f.on||f.kind!=='point'||!UP.test(f.code))continue;const r=reach(f),i0=Math.floor((f.x-r-g.x0)/cs),i1=Math.floor((f.x+r-g.x0)/cs),j0=Math.floor((f.y-r-g.y0)/cs),j1=Math.floor((f.y+r-g.y0)/cs);
    for(let j=Math.max(0,j0);j<=Math.min(ny-1,j1);j++)for(let i=Math.max(0,i0);i<=Math.min(nx-1,i1);i++)if(Math.hypot(g.x0+(i+.5)*cs-f.x,g.y0+(j+.5)*cs-f.y)<=r&&!b[j*nx+i]){b[j*nx+i]=1;n++;}}
  return{b,n};}
function find(){const g=DEM,nx=g.nx,ny=g.ny,cs=g.cs,need=.75/cs,hole=new Uint8Array(nx*ny),S=standing(g);for(let k=0;k<hole.length;k++)if(away[k]>0&&isFinite(g.v[k])&&!S.b[k])hole[k]=away[k]>=need?2:1;
  const lab=new Int32Array(nx*ny),st=new Int32Array(nx*ny),keep=[],B=inB()?buildings():[],lim=max()/(cs*cs);let id=0,holes=0,area=0;
  for(let s=0;s<hole.length;s++){if(hole[s]!==2||lab[s])continue;id++;let n=0,top=0,edge=false;st[top++]=s;lab[s]=id;const mine=[];
    while(top){const k=st[--top],i=k%nx,j=(k-i)/nx;mine.push(k);n++;if(!i||!j||i===nx-1||j===ny-1)edge=true;
      for(const q of[i>0?k-1:-1,i<nx-1?k+1:-1,j>0?k-nx:-1,j<ny-1?k+nx:-1])if(q>=0&&hole[q]&&!lab[q]){lab[q]=id;st[top++]=q;}}
    // out to the edge of the scan, or too big to be a hole
    if(edge||n>lim)continue;let kept=0;for(const k of mine){const i=k%nx,j=(k-i)/nx,x=g.x0+(i+.5)*cs,y=g.y0+(j+.5)*cs;if(B.length&&B.some(b=>inside(b,x,y)))continue;keep.push(k);kept++;}if(kept){holes++;area+=kept*cs*cs;}}
  return{cells:Int32Array.from(keep),holes,area};}
// each made-up point takes the colour of the aerial map under it, when one is loaded
function colours(){const M=air.state,c=H.cells,col=new Uint32Array(c.length);if(!M.px){H.map='';return col;}const g=DEM,nx=g.nx;
  for(let a=0;a<c.length;a++){const k=c[a],i=k%nx,j=(k-i)/nx,x=g.x0+(i+.5)*g.cs,y=g.y0+(j+.5)*g.cs,e=(x-M.x0)/M.res|0,f=(M.y1-y)/M.res|0;col[a]=e>=0&&f>=0&&e<M.w&&f<M.h?M.px[f*M.w+e]:0;}H.map=M.name;return col;}
const sig=()=>[Math.round((typeof held==='number'?held:0)/50000),F.filter(f=>f.kind==='point'&&f.on&&UP.test(f.code)).length,D&&D.gen,DEM&&DEM.nx,DEM&&DEM.cs,max(),inB(),inB()?buildings().map(b=>b.f.id+':'+b.f.v.length).join():'',air.state.key].join('|');
function make(){if(!on()||!DEM||!away){H.cells=null;H.n=0;return;}const k=sig();if(k===H.key&&H.cells)return;H.key=k;const r=find();H.cells=r.cells;H.n=r.cells.length;H.holes=r.holes;H.area=r.area;H.col=colours();}
function say(){const t=$('hfT');if(!t)return;if(!on()){t.textContent='';return;}if(!DEM){t.textContent='Extract topo first: the holes are filled on the ground surface it works out.';return;}make();
  t.textContent=H.n?`${H.holes.toLocaleString()} void${H.holes>1?'s':''} filled, ${Math.round(H.area).toLocaleString()} sq ft, with ${H.n.toLocaleString()} made-up points${H.map?`, coloured from ${H.map}`:', coloured by elevation: load an aerial map to colour them from it'}.`:'No voids closed in by scanned ground were found.';$('hfS').disabled=!H.n;}
async function turn(){if(on()&&DEM&&!air.state.px&&D){// the fill is coloured from the map, so it is fetched if need be
  await air.load();}H.key='';say();cloudKey='';draw();}
/* drawn with the scan: behind anything scanned at the same spot, like the ground shading */
function paint(u,W,H_,mode,zbuf){if(!on()||!DEM||mode==='off'||mode==='shade'||mode==='dev'||mode==='chg')return;make();const c=H.cells;if(!c||!c.length)return;const g=DEM,nx=g.nx,cs=g.cs,v=g.v,L=lens(),s=sc()*dpr,M=mode==='air'&&air.state.px?air.state:null,per=O.per,pf=foc()*dpr,pn=pf*NEAR,pm=W/2,pq=H_/2,st=moving&&c.length>4e5?2:1,rf=cs*s*1.08,r0=Math.max(1,Math.min(14,Math.ceil(rf))),sl=ex.state.slice,lo=sl&&sl.z0!=null?sl.z0:-1e9,up=sl&&sl.z1!=null?sl.z1:1e9;
  ranges();const zc=look.scale(Math.max(zr[0],lo),Math.min(zr[1],up)),gc=PAL.cls&&PAL.cls[2]?(h=>(255<<24|parseInt(h.slice(5),16)<<16|parseInt(h.slice(3,5),16)<<8|parseInt(h.slice(1,3),16))>>>0)(PAL.cls[2]):0xff8a7a60;
  for(let a=0;a<c.length;a+=st){const k=c[a],i=k%nx,j=(k-i)/nx,x=g.x0+(i+.5)*cs,y=g.y0+(j+.5)*cs,z=v[k];if(z<lo||z>up)continue;const d=L.d0+x*L.dx+y*L.dy+z*L.dz;let p=L.a0+x*L.ax+y*L.ay,b=L.b0+x*L.bx+y*L.by+z*L.bz,r=r0;if(per){const w=pf-d*(O.s*dpr);if(w<pn)continue;const q=pf/w;p=pm+(p-pm)*q;b=pq+(b-pq)*q;r=Math.max(1,Math.min(30,Math.ceil(rf*q)));}p|=0;b|=0;if(p<0||b<0||p>=W||b>=H_)continue;
    let col;if(M){const e=(x-M.x0)/M.res|0,f=(M.y1-y)/M.res|0;col=e>=0&&f>=0&&e<M.w&&f<M.h?M.px[f*M.w+e]:0xff707070;}else if(mode==='c')col=gc;else if(mode==='i')col=0xff7a7a7a;else if(mode==='rgb'&&H.col[a])col=H.col[a];else col=ramp[Math.max(0,Math.min(255,zc(z)|0))];
    for(let q=0;q<r&&b+q<H_;q++)for(let t=0;t<r&&p+t<W;t++){const o=(b+q)*W+p+t;if(d>zbuf[o]){zbuf[o]=d;u[o]=col;}}}}
/* the made-up points as their own LAS 1.2 file: point format 2 with colour, class 2 ground, marked synthetic, in Ramsey County US survey feet */
function las(){make();const c=H.cells;if(!c||!c.length)return null;const g=DEM,nx=g.nx,n=c.length,len=26,off=227,sc_=.001,hd=new DataView(new ArrayBuffer(off)),str=(o,t)=>{for(let i=0;i<t.length;i++)hd.setUint8(o+i,t.charCodeAt(i));},P=new DataView(new ArrayBuffer(n*len)),m=[1e18,1e18,1e18,-1e18,-1e18,-1e18],now=new Date();
  for(let a=0;a<n;a++){const k=c[a],i=k%nx,j=(k-i)/nx,X=[g.x0+(i+.5)*g.cs,g.y0+(j+.5)*g.cs,g.v[k]],o=a*len,cl=H.col[a]||0;for(let q=0;q<3;q++){P.setInt32(o+q*4,Math.round(X[q]/sc_),true);m[q]=Math.min(m[q],X[q]);m[q+3]=Math.max(m[q+3],X[q]);}
    P.setUint16(o+12,0,true);P.setUint8(o+14,0b00001001);P.setUint8(o+15,2|32);P.setInt8(o+16,0);P.setUint8(o+17,0);P.setUint16(o+18,0,true);const rgb=cl?[cl&255,cl>>8&255,cl>>16&255]:[128,128,128];for(let q=0;q<3;q++)P.setUint16(o+20+q*2,rgb[q]*257,true);}
  str(0,'LASF');hd.setUint8(24,1);hd.setUint8(25,2);str(26,'CSTP Scan');str(58,'CSTP Scan filled holes');hd.setUint16(90,Math.floor((now-new Date(now.getFullYear(),0,0))/864e5),true);hd.setUint16(92,now.getFullYear(),true);hd.setUint16(94,off,true);hd.setUint32(96,off,true);hd.setUint32(100,0,true);hd.setUint8(104,2);hd.setUint16(105,len,true);hd.setUint32(107,n,true);hd.setUint32(111,n,true);
  const of=[org.ox,org.oy,0];for(let q=0;q<3;q++){hd.setFloat64(131+q*8,sc_,true);hd.setFloat64(155+q*8,of[q],true);hd.setFloat64(179+q*16,m[q+3]+of[q],true);hd.setFloat64(187+q*16,m[q]+of[q],true);}
  return new Blob([hd.buffer,P.buffer],{type:'application/octet-stream'});}
$('hfOn').onchange=turn;$('hfMax').onchange=()=>{H.key='';say();cloudKey='';draw();};$('hfB').onchange=$('hfMax').onchange;
$('hfS').onclick=()=>{const b=las();if(!b)return;const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=base()+'_void_fill.las';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);};
return{state:H,paint,say,turn,las,find,reset(){H.cells=null;H.key='';say();}};
}
