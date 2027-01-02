/* BIM parts from the topo: poles, light standards, signal poles, guy wires, overhead wires, curbs, signs and posts, trees, and
   manhole covers and drains get a 3D body made from what the app measured (height, lean, guy path, wire sag, curb flow line and top),
   with typical sizes where the scan does not give one. The parts follow their items: change a code, move a point or edit a curb, and
   the part is made again. They show in 3D Modeling and go into the IFC4 export beside the modelled parts.
   Coordinates are the page's own (x, y from org, z elevation), like the 3D Modeling meshes. */
function bimTool(){
const B={on:false,k:{pole:true,guy:true,wire:true,curb:true,sign:true,tree:true,lid:true},wire:.5,open:false,memo:null,sig:''};
try{const s=JSON.parse(localStorage.getItem('cstp-bim')||'{}');if(s&&typeof s==='object'){if(typeof s.on==='boolean')B.on=s.on;if(s.k)Object.assign(B.k,s.k);if(s.wire>0)B.wire=+s.wire;}}catch(e){}
const keep=()=>{try{localStorage.setItem('cstp-bim',JSON.stringify({on:B.on,k:B.k,wire:B.wire}));}catch(e){}};
const KIND={pole:'Poles and lights',guy:'Guy wires',wire:'Overhead wires',curb:'Curbs',sign:'Signs and posts',tree:'Trees',lid:'Manhole covers and drains'};
// butt and top diameter, ft; height when the scan gives none, ft; what it is. Typical sizes: the scan measures the height and lean, not the thickness
const POLE={UPP:[1,.7,35,'Power pole'],UTPP:[1,.7,30,'Telephone pole'],UGP:[.9,.65,25,'Guy pole'],ULP:[.9,.6,30,'Light pole'],ULS:[.7,.4,25,'Light standard'],UTS:[1,.8,20,'Traffic signal pole'],UTSL:[1,.8,20,'Traffic signal pole'],TFLG:[.4,.2,25,'Flag pole']};
const POST={TPST:[.33,7,'Post'],UPED:[.33,5,'Push button post'],TSGN:[.2,7,'Sign']};
const CURB_FLOW=/^RCFL$/,CURB_TOP=/^(RBCB|RTOC|RLTC|RRTC|RBTC|RGTC)$/,LID=/MH$/,GRATE=/^(STCB|SGRT|SI)$/;
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l);};
/* ---------- shapes, all closed and facing out ---------- */
function out_(m){const c=m.v.reduce((a,p)=>add(a,p,1/m.v.length),[0,0,0]);let vol=0;for(const t of m.f){const[a,b,d]=t.map(i=>sub(m.v[i],c));vol+=dot(a,cross(b,d))/6;}if(vol<0)for(const t of m.f)t.reverse();m.vol=Math.abs(vol);return m;}
const frame=w=>{const e1=unit(cross(w,Math.abs(w[2])<.9?[0,0,1]:[1,0,0])),e2=cross(w,e1);return[e1,e2];};
function frustum(a,b,r0,r1,n=12){const w=unit(sub(b,a)),[e1,e2]=frame(w),v=[],f=[];for(const[c,r]of[[a,r0],[b,r1]])for(let i=0;i<n;i++){const t=2*Math.PI*i/n;v.push(add(add(c,e1,r*Math.cos(t)),e2,r*Math.sin(t)));}
  v.push(a,b);for(let i=0;i<n;i++){const j=(i+1)%n;f.push([i,j,j+n],[i,j+n,i+n],[2*n,j,i],[2*n+1,i+n,j+n]);}return out_({v,f});}
// a tube along a path: rings turned the least from one to the next, so it does not twist
function tube(P,r,n=6){P=P.filter((p,i)=>!i||Math.hypot(...sub(p,P[i-1]))>.01);if(P.length<2)return null;const v=[],f=[],k=P.length;let e1=frame(unit(sub(P[1],P[0])))[0];
  for(let i=0;i<k;i++){const t=unit(sub(P[Math.min(k-1,i+1)],P[Math.max(0,i-1)]));e1=unit(sub(e1,t.map(x=>x*dot(e1,t))));const e2=cross(t,e1);for(let j=0;j<n;j++){const a=2*Math.PI*j/n;v.push(add(add(P[i],e1,r*Math.cos(a)),e2,r*Math.sin(a)));}}
  v.push(P[0],P[k-1]);for(let i=0;i+1<k;i++)for(let j=0;j<n;j++){const a=i*n+j,b=i*n+(j+1)%n;f.push([a,b,b+n],[a,b+n,a+n]);}const c0=k*n,c1=k*n+1,L=(k-1)*n;for(let j=0;j<n;j++){const b=(j+1)%n;f.push([c0,b,j],[c1,L+j,L+b]);}return out_({v,f});}
function blob(c,rx,ry,rz,nu=12,nv=7){const v=[c.slice(),add(c,[0,0,0]).map((x,i)=>i===2?c[2]+rz:x)],f=[];v[0]=[c[0],c[1],c[2]-rz];for(let j=1;j<nv;j++){const p=Math.PI*j/nv-Math.PI/2;for(let i=0;i<nu;i++){const t=2*Math.PI*i/nu;v.push([c[0]+rx*Math.cos(p)*Math.cos(t),c[1]+ry*Math.cos(p)*Math.sin(t),c[2]+rz*Math.sin(p)]);}}
  const R=j=>2+(j-1)*nu;for(let i=0;i<nu;i++){const a=(i+1)%nu;f.push([0,R(1)+a,R(1)+i]);f.push([1,R(nv-1)+i,R(nv-1)+a]);for(let j=1;j+1<nv;j++)f.push([R(j)+i,R(j)+a,R(j+1)+a],[R(j)+i,R(j+1)+a,R(j+1)+i]);}return out_({v,f});}
function box(c,u,w,d,h){const n=[-u[1],u[0],0],v=[];for(const z of[0,h])for(const[s,t]of[[-1,-1],[1,-1],[1,1],[-1,1]])v.push([c[0]+u[0]*s*w/2+n[0]*t*d/2,c[1]+u[1]*s*w/2+n[1]*t*d/2,c[2]+z]);
  return out_({v,f:[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]]});}
// sections of the same number of corners, each convex, joined in order
function loft(S){const k=S[0].length,v=S.flat(),f=[];for(let i=0;i+1<S.length;i++)for(let j=0;j<k;j++){const a=i*k+j,b=i*k+(j+1)%k;f.push([a,b,b+k],[a,b+k,a+k]);}const o=(S.length-1)*k;for(let j=1;j+1<k;j++){f.push([0,j+1,j]);f.push([o,o+j,o+j+1]);}return out_({v,f});}
function join(L){const v=[],f=[];for(const m of L){if(!m)continue;const o=v.length;v.push(...m.v);for(const t of m.f)f.push(t.map(i=>i+o));}return v.length?out_({v,f}):null;}
/* ---------- the items ---------- */
const P3=q=>[q.x,q.y,q.z],live=f=>f.on&&!hidden.has(f.code)&&!f.mem,cn=c=>(STD.codes[c]||{}).n||c,r2=(v,k=2)=>v==null||!isFinite(v)?null:+(+v).toFixed(k);
const where=(f,p)=>({Northing:r2(p[1]+org.oy,3),Easting:r2(p[0]+org.ox,3),'Ground elevation':r2(p[2],3)});
// the nearest point on the curb lines, with the way they run there
function curbNear(L,x,y,reach){let best=null;for(const g of L){const V=g.v;for(let i=0;i+1<V.length;i++){const a=V[i],b=V[i+1],dx=b.x-a.x,dy=b.y-a.y,l2=dx*dx+dy*dy;if(!l2)continue;const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/l2)),px=a.x+dx*t,py=a.y+dy*t,d=Math.hypot(x-px,y-py);
  if(d<reach&&(!best||d<best.d))best={d,x:px,y:py,z:a.z+(b.z-a.z)*t,u:unit([dx,dy,0]),g};}}return best;}
function curbs(flow,tops){const out=[];for(const g of flow){const V=g.closed?g.v.concat(g.v[0]):g.v,st=[];
    // stations about every 2 ft along the flow line
    for(let i=0;i+1<V.length;i++){const a=P3(V[i]),b=P3(V[i+1]),l=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.ceil(l/2));for(let j=0;j<(i+2===V.length?n+1:n);j++)st.push(add(a,sub(b,a),j/n));}
    let run=[];const end=()=>{if(run.length>=2)out.push({g,S:run});run=[];};
    for(const p of st){const t=curbNear(tops,p[0],p[1],3);if(!t){end();continue;}const rise=t.z-p[2],s=t.d;if(rise<.15||rise>1.5||s<.05){end();continue;}
      const u=unit([t.x-p[0],t.y-p[1],0]),back=t.g.code==='RBCB',face=back?Math.max(.05,s-.5):s,bk=back?s:s+.5,zb=p[2]-1,at=(o,z)=>[p[0]+u[0]*o,p[1]+u[1]*o,z];
      // the section: flow line, top of the face, back of curb at the top, back at the bottom, under the flow line
      run.push([at(0,p[2]),at(face,t.z),at(bk,t.z),at(bk,zb),at(0,zb)]);}
    end();}
  return out.map(({g,S},i)=>({f:g,m:loft(S),n:S.length,reveal:S.reduce((a,s)=>a+s[1][2]-s[0][2],0)/S.length,w:S.reduce((a,s)=>a+Math.hypot(s[2][0]-s[1][0],s[2][1]-s[1][1]),0)/S.length,part:i}));}
function build(){const L=[],n={},name=w=>`${w} ${n[w]=(n[w]||0)+1}`,put=(f,kind,cls,what,m,props,key)=>{if(!m)return;L.push({key:'bim|'+(key||f.id),src:f,kind,name:name(what),group:KIND[kind],code:f.code,codeName:cn(f.code),layer:X.layerOf(f),cls,v:m.v,f:m.f,props:{'Volume (cu ft)':r2(m.vol,2),...props},m});};
  const F_=F.filter(live),tops=F_.filter(f=>f.kind==='line'&&CURB_TOP.test(f.code)&&f.v.length>1),flows=F_.filter(f=>f.kind==='line'&&CURB_FLOW.test(f.code)&&f.v.length>1),lines=tops.concat(flows);
  for(const f of F_){const i=f.info||{},b=[f.x,f.y,f.z];
    if(f.kind==='point'&&POLE[f.code]&&B.k.pole){const[d0,d1,h0,w]=POLE[f.code],h=i.h>3?i.h:h0,ln=i.lean&&i.lean.deg>0?i.lean:null,off=ln?h*Math.tan(ln.deg*Math.PI/180):0,a=ln?ln.dir*Math.PI/180:0,top=[b[0]+Math.sin(a)*off,b[1]+Math.cos(a)*off,b[2]+h];
      put(f,'pole',{c:'IfcMember',t:'USERDEFINED',o:w},w,frustum(b,top,d0/2,d1/2,14),{'Height (ft)':r2(h,1),'Height from':i.h>3?'the scan':'a typical size','Lean (deg)':ln?r2(ln.deg,2):0,'Leans toward (deg from north)':ln?Math.round(ln.dir):null,'Diameter at the ground (ft)':d0,'Diameter at the top (ft)':d1,'Diameters from':'typical sizes, not measured',...where(f,b)});}
    else if(f.kind==='point'&&POST[f.code]&&B.k.sign){const[d,h0,w]=POST[f.code],h=i.h>1.5&&i.h<20?i.h:h0,post=frustum(b,[b[0],b[1],b[2]+h],d/2,d/2,10);let m=post,props={'Height (ft)':r2(h,1),'Height from':i.h>1.5&&i.h<20?'the scan':'a typical size',...where(f,b)};
      if(f.code==='TSGN'){const c=curbNear(lines,f.x,f.y,40),u=c?c.u:[1,0,0];m=join([post,box([b[0],b[1],b[2]+h-2.5],u,2.5,.1,2.5)]);props={...props,Panel:`30 in square, typical size, turned to face along the ${c?'curb':'north'}: not measured`};}
      put(f,'sign',f.code==='TSGN'?{c:'IfcBuildingElementProxy',t:'USERDEFINED',o:'Sign'}:f.code==='TPST'?{c:'IfcMember',t:'POST',o:'Post'}:{c:'IfcMember',t:'USERDEFINED',o:w},w,m,props);}
    else if(f.kind==='point'&&/^(TDTR|TCTR|TSTP)$/.test(f.code)&&B.k.tree){const h=i.h>3?i.h:f.code==='TSTP'?1:25,r=Math.max(.25,(i.dbh>2?i.dbh:12)/24),cr=i.crown>2?i.crown/2:h*.25,w=f.code==='TCTR'?'Coniferous tree':f.code==='TSTP'?'Tree stump':'Deciduous tree';
      const m=f.code==='TSTP'?frustum(b,[b[0],b[1],b[2]+Math.min(h,2)],r,r,12):f.code==='TCTR'?join([frustum(b,[b[0],b[1],b[2]+h*.2],r,r,10),frustum([b[0],b[1],b[2]+h*.15],[b[0],b[1],b[2]+h],cr,.05,14)]):join([frustum(b,[b[0],b[1],b[2]+h*.45],r,r*.8,10),blob([b[0],b[1],b[2]+h*.675],cr,cr,h*.325)]);
      put(f,'tree',{c:'IfcGeographicElement',t:'USERDEFINED',o:w},w,m,{'Height (ft)':r2(h,1),'Crown diameter (ft)':r2(cr*2,1),'Trunk (in)':r2(r*24,0),'Sizes from':`${i.h>3?'height from the scan':'typical height'}, ${i.crown>2?'crown from the scan':'typical crown'}, ${i.dbh>2?'trunk from the scan':'typical trunk'}`,...where(f,b)});}
    else if(f.kind==='point'&&(LID.test(f.code)||GRATE.test(f.code))&&B.k.lid){const g=GRATE.test(f.code),c=g?curbNear(lines,f.x,f.y,10):null,m=g?box([b[0],b[1],b[2]-.3],c?c.u:[1,0,0],3,2,.3):frustum([b[0],b[1],b[2]-.3],b,1.1,1.1,16);
      put(f,'lid',g?{c:'IfcDistributionChamberElement',t:'USERDEFINED',o:'Catch basin'}:{c:'IfcDistributionChamberElement',t:'MANHOLE',o:cn(f.code)},g?'Drain grate':'Manhole cover',m,{Size:g?'2 ft by 3 ft, typical size':'2 ft 2 in across, typical size','Only the lid':'the structure below is not in the scan',...where(f,b)});}
    else if(f.code==='UGW'&&i.path&&i.path.length>1&&B.k.guy){const P=i.path.map(q=>[q[0],q[1],q[2]]),seen=i.path.filter(q=>q[3]).length;
      put(f,'guy',{c:'IfcMember',t:'USERDEFINED',o:'Guy wire'},'Guy wire',tube(P,B.wire/24,6),{'Length (ft)':r2(i.wlen,1),'Slope (deg)':r2(i.slope,1),'Seen in the scan':`${seen} of ${P.length} spots along it`,'Thickness':`${B.wire} in, as set in BIM parts`,...where(f,[f.x,f.y,f.z])});}
    else if(f.code==='UOHE'&&i.wires&&i.wires.length&&B.k.wire){i.wires.forEach((W,k)=>{const P=W.map(q=>[q[0],q[1],q[2]]),seen=W.filter(q=>q[3]).length;
      put(f,'wire',{c:'IfcCableSegment',t:'CONDUCTORSEGMENT',o:'Overhead wire'},'Overhead wire',tube(P,B.wire/24,6),{'Seen in the scan':seen?`${seen} of ${W.length} spots along it`:'not seen: drawn from the pole tops with a typical sag','Thickness':`${B.wire} in, as set in BIM parts`,Conductor:`${k+1} of ${i.wires.length}`},f.id+'|'+k);});}}
  if(B.k.curb)for(const c of curbs(flows,tops))put(c.f,'curb',{c:'IfcBuildingElementProxy',t:'USERDEFINED',o:'Curb'},'Curb',c.m,{'Reveal (ft)':r2(c.reveal,2),'Top width (ft)':r2(c.w,2),'Depth':'1 ft below the flow line, typical size','From':'the flow line and the top or back of curb beside it'},c.f.id+'|'+c.part);
  return L;}
// made again only when what they are made from changes
function sig(){let s=F.length+'|'+(B.on?1:0)+JSON.stringify(B.k)+B.wire+'|'+[...hidden].join();for(const f of F){if(f.mem)continue;s+=f.code+(f.on?1:0);if(f.kind==='point')s+=f.x.toFixed(2)+f.y.toFixed(2)+f.z.toFixed(2)+((f.info&&f.info.h)||'');else{s+=f.v.length;const a=f.v[0],b=f.v[f.v.length-1];if(a)s+=a.x.toFixed(2)+a.y.toFixed(2)+a.z.toFixed(2)+b.x.toFixed(2)+b.y.toFixed(2)+b.z.toFixed(2);}}return s;}
function parts(){if(!B.on)return[];const k=sig();if(k!==B.sig){B.sig=k;B.memo=build();}return B.memo;}
const ghost=()=>B.on?parts().map(q=>({p:{id:q.src===sel?'new':q.key},m:q.m})):[];
/* ---------- the panel ---------- */
function panel(){const p=$('p_bim');if(!B.open)return;const L=B.on?parts():[],c={};for(const q of L)c[q.kind]=(c[q.kind]||0)+1;
  p.innerHTML=`<h2>BIM parts from the topo</h2><p class="mut">Gives the topo items a 3D body, from the height, lean, guy path, wire sag and curb lines the scan measured. They go into <b>IFC4 for Revit</b> with the modelled parts, and follow their items when you change them.</p>
  <button id="bmO" class="${B.on?'':'main'}" aria-pressed="${B.on}" style="width:100%;margin:6px 0">${B.on?'Take the BIM parts off':'Make BIM parts'}</button>
  <ul>${Object.entries(KIND).map(([k,w])=>`<li><label style="display:flex;gap:8px;align-items:center;flex:1"><input type="checkbox" data-bk="${k}" ${B.k[k]?'checked':''}>${w}</label><b>${B.on&&B.k[k]?(c[k]||0):''}</b></li>`).join('')}</ul>
  <label class="mut" style="display:block;margin-top:8px">Wire thickness, inches<input id="bmW" type="number" min="0.1" max="6" step="0.1" value="${B.wire}"></label>
  <p class="mut" style="font-size:12px;margin-top:8px">Sizes the scan does not measure, such as pole thickness, sign panels and curb depth, are typical ones, and each part says which in its properties.</p>`;
  $('bmO').onclick=()=>{B.on=!B.on;keep();panel();draw();const n=B.on?parts().length:0;if(B.on)note(n?`Made ${n} BIM part${n>1?'s':''} from the topo. They show in 3D and go into IFC4 for Revit under Other formats.`:'No topo items to make BIM parts from yet. Extract topo first, or tick more kinds.',!n);};
  p.querySelectorAll('[data-bk]').forEach(e=>e.onchange=()=>{B.k[e.dataset.bk]=e.checked;keep();panel();draw();});$('bmW').onchange=e=>{const v=+e.target.value;if(v>0&&v<=6){B.wire=v;keep();panel();draw();}};}
function flip(){B.open=!B.open;$('p_bim').hidden=!B.open;$('bimB').setAttribute('aria-pressed',B.open);if(B.open)panel();}
$('bimB').onclick=flip;
return{state:B,parts,ghost,panel,flip,build,shapes:{frustum,tube,blob,box,loft}};
}
