/* BIM toolkit: the 3D Modeling tools in the order the work goes, plus what makes a model one that can be relied on:
   - Check against the scan: for every modelled part, how far the scan points lie from its surface (95 percent within, average
     offset, how much of the surface the scan shows), graded by the USIBD Level of Accuracy (LOA, at 95 percent confidence):
     LOA50 0-1 mm, LOA40 1-5 mm, LOA30 5-15 mm, LOA20 15 mm-5 cm, LOA10 over 5 cm. This is the represented accuracy of the
     model against the scan, not the scan's own accuracy against control.
   - The BIM data of a part: its IFC class, type name, mark, material, condition and notes, written into the IFC file.
   - Exact moves: a part moved by typed distances east, north and up.
   Coordinates are the page's (x, y from org, z elevation), like the 3D Modeling meshes. */
function kitTool(){
const K={open:false,tol:.05,band:.3,last:null,busy:false};
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],len=a=>Math.hypot(a[0],a[1],a[2]),unit=a=>{const l=len(a)||1;return a.map(v=>v/l);};
const FT_M=1200/3937,mm=v=>v*FT_M*1000;
const CLASSES=[['','From its city code'],['IfcWall','Wall'],['IfcColumn','Column'],['IfcBeam','Beam'],['IfcSlab','Slab or deck'],['IfcFooting','Footing'],['IfcPile','Pile'],['IfcMember','Member, post or brace'],['IfcPlate','Plate'],['IfcRailing','Railing'],['IfcStair','Stair'],['IfcRoof','Roof'],['IfcCovering','Covering'],['IfcChimney','Chimney'],['IfcBuildingElementProxy','Other (proxy)']];
const loa=p95=>{const m=mm(p95);return m<=1?'LOA50':m<=5?'LOA40':m<=15?'LOA30':m<=50?'LOA20':'LOA10';};
// the parts as 3D Modeling shows them, each with its surface
const parts=()=>md.parts().filter(p=>!hidden.has(p.code)&&p.all.some(f=>f.on)).map(p=>({p,m:md.mesh(p)})).filter(q=>q.m&&q.m.f.length);
const sigOf=m=>{let s=m.v.length*31+m.f.length;for(const v of m.v)s+=v[0]*.37+v[1]*.59+v[2]*.71;return s.toFixed(3);};
/* the nearest point of a triangle (Ericson, Real-Time Collision Detection 5.1.5) */
function closest(p,a,b,c){const ab=sub(b,a),ac=sub(c,a),ap=sub(p,a),d1=dot(ab,ap),d2=dot(ac,ap);if(d1<=0&&d2<=0)return a;const bp=sub(p,b),d3=dot(ab,bp),d4=dot(ac,bp);if(d3>=0&&d4<=d3)return b;const vc=d1*d4-d3*d2;if(vc<=0&&d1>=0&&d3<=0)return add(a,ab,d1/(d1-d3));
  const cp=sub(p,c),d5=dot(ab,cp),d6=dot(ac,cp);if(d6>=0&&d5<=d6)return c;const vb=d5*d2-d1*d6;if(vb<=0&&d2>=0&&d6<=0)return add(a,ac,d2/(d2-d6));const va=d3*d6-d5*d4;if(va<=0&&d4-d3>=0&&d5-d6>=0)return add(b,sub(c,b),(d4-d3)/((d4-d3)+(d5-d6)));const den=1/(va+vb+vc);return add(add(a,ab,vb*den),ac,vc*den);}
// each part's triangles in a grid of cells, so a point only looks at the faces near it
function index(m,band){const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(const v of m.v)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],v[k]-band);hi[k]=Math.max(hi[k],v[k]+band);}
  const s=Math.max(band*2,Math.max(...hi.map((v,k)=>v-lo[k]))/40,.2),n=hi.map((v,k)=>Math.floor((v-lo[k])/s)+1),C=new Map(),T=[];
  m.f.forEach((f,ti)=>{const[a,b,c]=f.map(i=>m.v[i]),N=cross(sub(b,a),sub(c,a)),ar=len(N)/2;if(ar<1e-9)return;T.push({a,b,c,N:unit(N),ar,ti});const t=T.length-1,l=[0,1,2].map(k=>Math.max(0,Math.floor((Math.min(a[k],b[k],c[k])-band-lo[k])/s))),h=[0,1,2].map(k=>Math.min(n[k]-1,Math.floor((Math.max(a[k],b[k],c[k])+band-lo[k])/s)));
    for(let i=l[0];i<=h[0];i++)for(let j=l[1];j<=h[1];j++)for(let k=l[2];k<=h[2];k++){const q=(i*n[1]+j)*n[2]+k;let L=C.get(q);if(!L)C.set(q,L=[]);L.push(t);}});
  return{lo,hi,s,n,C,T};}
function dist(I,p){if(p[0]<I.lo[0]||p[1]<I.lo[1]||p[2]<I.lo[2]||p[0]>I.hi[0]||p[1]>I.hi[1]||p[2]>I.hi[2])return null;const L=I.C.get((Math.floor((p[0]-I.lo[0])/I.s)*I.n[1]+Math.floor((p[1]-I.lo[1])/I.s))*I.n[2]+Math.floor((p[2]-I.lo[2])/I.s));if(!L)return null;
  let best=null;for(const t of L){const T=I.T[t],q=closest(p,T.a,T.b,T.c),e=sub(p,q),d=len(e);
    // the side: in front of the face that is nearest; at an edge the face the point stands most in front of
    if(!best||d<best.d-1e-9||Math.abs(d-best.d)<1e-9&&Math.abs(dot(e,T.N))>Math.abs(best.f)){best={d,f:dot(e,T.N),t};}}return best;}
/* ---------- check every part against the scan points held for the view ---------- */
function check(){if(!D){note('Open a scan first.',true);return null;}const P=parts();if(!P.length){note('Nothing is modelled yet. Model a part first, then check it.',true);return null;}
  const band=K.band,I=P.map(q=>index(q.m,band)),R=P.map(()=>({d:[],s:0,hit:new Set()}));let used=0,held=0;
  D.tiles.forEach((t,ti)=>{const lv=have[ti];if(!lv||!lv.length)return;const k=D.T/65535,q=Math.max(.01,t.z1-t.z0)/65535,near=I.map((x,i)=>x.lo[0]<t.x0+D.T&&x.hi[0]>t.x0&&x.lo[1]<t.y0+D.T&&x.hi[1]>t.y0&&x.lo[2]<t.z1&&x.hi[2]>t.z0?i:-1).filter(i=>i>=0);
    for(const l of lv){held+=l.n;if(!near.length)continue;const{n,X,Y,Z,g}=l;for(let i=0;i<n;i++){if(g[i]===2||g[i]===1)continue;const p=[t.x0+X[i]*k,t.y0+Y[i]*k,t.z0+Z[i]*q];let bi=-1,b=null;
      for(const j of near){const r=dist(I[j],p);if(r&&r.d<=band&&(!b||r.d<b.d)){b=r;bi=j;}}if(bi<0)continue;used++;const S=R[bi];S.d.push(b.f>=0?b.d:-b.d);S.hit.add(Math.floor(p[0]/.5)+','+Math.floor(p[1]/.5)+','+Math.floor(p[2]/.5));}}});
  const out=P.map(({p,m},i)=>{const S=R[i],n=S.d.length,A=Float64Array.from(S.d.map(Math.abs)).sort(),at=f=>A[Math.min(n-1,Math.floor(f*(n-1)+.5))],mean=n?S.d.reduce((a,b)=>a+b,0)/n:0,rms=n?Math.sqrt(S.d.reduce((a,b)=>a+b*b,0)/n):0;
      // how much of the surface has scan points on it: samples about every half foot over each face
      let all=0,seen=0;const T=I[i].T,tot=T.reduce((a,t)=>a+t.ar,0),step=Math.max(.5,Math.sqrt(tot/20000));for(const t of T){const k=Math.max(1,Math.ceil(Math.sqrt(t.ar*2)/step));for(let u=0;u<k;u++)for(let v=0;v+u<k;v++){const w=[(u+1/3)/k,(v+1/3)/k],q=add(add(t.a,sub(t.b,t.a),w[0]),sub(t.c,t.a),w[1]);all++;let ok=false;
        for(let a=-1;a<=1&&!ok;a++)for(let b=-1;b<=1&&!ok;b++)for(let c=-1;c<=1&&!ok;c++)if(S.hit.has((Math.floor(q[0]/.5)+a)+','+(Math.floor(q[1]/.5)+b)+','+(Math.floor(q[2]/.5)+c)))ok=true;if(ok)seen++;}}
      const r={n,p50:n?at(.5):null,p95:n?at(.95):null,max:n?A[n-1]:null,bias:mean,rms,seen:all?seen/all:0,loa:n>=30?loa(at(.95)):null,tol:K.tol,band,sig:sigOf(m),at:new Date().toISOString().slice(0,16).replace('T',' ')};r.ok=r.loa?r.p95<=K.tol:null;
      for(const f of p.all)f.mem.acc=r;return{p,r};});
  K.last={out,used,held,full:held>=D.n*.98};return K.last;}
/* ---------- the part that is picked ---------- */
const picked=()=>sel&&sel.mem?md.parts().find(p=>p.id===sel.mem.id):null;
function move(p,dx,dy,dz){if(!dx&&!dy&&!dz)return;snap(`Moved ${p.mem.name}`);for(const f of p.all)for(const v of f.v){v.x+=dx;v.y+=dy;v.z+=dz;}md.sync();changed();}
function setData(p,k,v){snap(`${p.mem.name}: ${k}`);for(const f of p.all){f.mem.bim={...(f.mem.bim||{}),[k]:v};}changed();}
/* ---------- the panel ---------- */
const btn=(id,t,sel_)=>`<button data-go="${sel_}" id="${id}">${t}</button>`;
function panel(){const b=$('p_kit');if(!K.open)return;const p=picked(),e=p&&p.mem,d=e&&e.bim||{},a=e&&e.acc,L=K.last,st=a&&a.sig===(p&&md.mesh(p)?sigOf(md.mesh(p)):'');
  const row=r=>r.loa?`${feet(r.p95,3)} (${mm(r.p95).toFixed(0)} mm), ${r.loa}, ${r.ok?'within':'over'} tolerance`:`${r.n} scan points: too few to grade`;
  b.innerHTML=`<h2>BIM toolkit</h2><p class="mut">Model on the scan, check each part against it, give it its BIM data, and export IFC4 for Revit.</p>
  <h3>1. Clip to the part</h3><div class="g2">${btn('ktI','Clip','#panelB')}${btn('ktX','Box clip','[data-tool=box]')}</div>
  <h3>2. Object snap and inverse</h3><div class="g2">${btn('ktS','Object snap','#snapB')}${btn('ktM','Inverse','[data-tool=inv]')}</div>
  <h3>3. Model (fit to the scan)</h3><div class="g2">${btn('kt1','Fit solids to scan','[data-tool=solid]')}${btn('kt2','Structural member','[data-tool=member]')}${btn('kt3','Walls and openings','[data-tool=walls]')}${btn('kt4','Massing','[data-tool=mass]')}${btn('kt5','BIM parts from topo','#bimB')}${btn('kt6','List of parts','#modelB')}</div>
  <h3>4. Deviation check (QA/QC)</h3><div class="row"><label for="ktT">Tolerance, 95% of points within, ft</label><input id="ktT" type="number" min=".003" max="1" step=".005" value="${K.tol}"></div><div class="row"><label for="ktB">Search distance, ft</label><input id="ktB" type="number" min=".05" max="2" step=".05" value="${K.band}"></div>
  <button id="ktC" class="main" style="width:100%;margin-top:6px">Check every part</button>${L?`<p class="mut" style="margin:6px 0">${L.used.toLocaleString()} scan points used.${L.full?'':' Only the points loaded for the view were used: zoom in on the parts, or load every point, and check again for the full count.'}</p><ul>${L.out.map(({p,r})=>`<li><button data-part="${esc(p.id)}"><span>${esc(p.mem.name)}</span><b>${r.loa?r.loa+(r.ok?'':' over'):'few points'}</b></button></li>`).join('')}</ul>`:''}
  <button id="ktV" style="width:100%;margin-top:6px">Deviation heat map</button>
  <h3>5. Selected part: BIM data</h3>${p?`<p><b>${esc(e.name)}</b> <span class="mut">${esc(p.code)}</span></p>${a?`<p class="mut">${st?'':'Changed since it was checked: check again. '}Checked ${esc(a.at)}: ${row(a)}. Half the points within ${a.p50!=null?feet(a.p50,3):'-'}; on average the model is ${a.bias>=0?'inside':'outside'} the scan by ${feet(Math.abs(a.bias),3)}; the scan shows ${Math.round(a.seen*100)}% of its surface.</p>`:'<p class="mut">Not checked yet.</p>'}
    <label class="mut" style="display:block">IFC class<select id="ktK">${CLASSES.map(([c,n])=>`<option value="${c}" ${(d.cls||'')===c?'selected':''}>${n}</option>`).join('')}</select></label>
    <label class="mut" style="display:block;margin-top:6px">Type name<input id="ktY" value="${esc(d.type||'')}" placeholder="Such as Pier cap 3 ft"></label>
    <div class="g2" style="margin-top:6px"><label class="mut">Mark<input id="ktA" value="${esc(d.mark||'')}" placeholder="Such as P-3"></label><label class="mut">Material<input id="ktL" value="${esc(d.mat||'')}" placeholder="Such as Concrete"></label></div>
    <label class="mut" style="display:block;margin-top:6px">Condition<select id="ktO">${['','Good','Fair','Poor','Failed','Not seen'].map(c=>`<option ${(d.cond||'')===c?'selected':''}>${c}</option>`).join('')}</select></label>
    <label class="mut" style="display:block;margin-top:6px">Notes<input id="ktN" value="${esc(d.note||'')}"></label>
    <p class="mut" style="margin:10px 0 4px">Translate, ft</p><div class="g3"><label class="mut">ΔE<input id="ktE" type="number" step=".001" value="0"></label><label class="mut">ΔN<input id="ktH" type="number" step=".001" value="0"></label><label class="mut">ΔZ<input id="ktU" type="number" step=".001" value="0"></label></div><button id="ktG" style="width:100%;margin-top:6px">Translate</button>`:'<p class="mut">Pick a modelled part to give it its BIM data or move it.</p>'}
  <h3>6. Export</h3><button id="ktF" style="width:100%">IFC4 for Revit</button><p class="mut" style="margin-top:6px">The check, the grade and the BIM data go into each part's properties.</p>`;
  b.querySelectorAll('[data-go]').forEach(x=>x.onclick=()=>{const t=document.querySelector(x.dataset.go);if(!t)return;if(t.dataset.tool&&t.dataset.tool===tool)cancel();else t.click();});
  $('ktT').onchange=ev=>{const v=+ev.target.value;if(v>0&&v<=1){K.tol=v;if(K.last)for(const{p,r}of K.last.out){if(r.loa)r.ok=r.p95<=v;r.tol=v;}panel();}};$('ktB').onchange=ev=>{const v=+ev.target.value;if(v>=.05&&v<=2)K.band=v;};
  $('ktC').onclick=()=>{const r=check();if(!r)return;const L=r.out.filter(q=>q.r.loa),bad=L.filter(q=>!q.r.ok);panel();note(L.length?`${L.length} part${L.length>1?'s':''} checked: ${bad.length?`${bad.length} over the ${feet(K.tol,3)} tolerance`:`all within the ${feet(K.tol,3)} tolerance`}.${r.out.length>L.length?` ${r.out.length-L.length} had too few scan points to grade.`:''}`:'The scan has too few points on the parts to grade them. Zoom in on them, or load every point, and check again.',!L.length||bad.length>0);};
  b.querySelectorAll('[data-part]').forEach(x=>x.onclick=()=>{const p=md.parts().find(q=>q.id===x.dataset.part);if(!p)return;sel=p.sec[0]||p.axis||p.all[0];multi.clear();inspect();draw();});
  $('ktV').onclick=()=>{const c=$('color');if(c.querySelector('[value=dev]').disabled){note('Model a part first.',true);return;}c.value=c.value==='dev'?(D&&D.rgb?'rgb':'z'):'dev';c.onchange();};
  $('ktF').onclick=()=>{const s=$('xmore');s.disabled=false;s.value='ifc';s.onchange({target:s});};
  if(p){const on=(id,k)=>$(id).onchange=ev=>setData(p,k,ev.target.value.trim().slice(0,80));on('ktK','cls');on('ktY','type');on('ktA','mark');on('ktL','mat');on('ktO','cond');on('ktN','note');
    $('ktG').onclick=()=>{const v=i=>{const x=+$(i).value;return isFinite(x)?x:0;},dx=v('ktE'),dy=v('ktH'),dz=v('ktU');if(Math.abs(dx)>500||Math.abs(dy)>500||Math.abs(dz)>500){note('That moves it over 500 ft. Check the numbers.',true);return;}move(p,dx,dy,dz);note(`Moved ${p.mem.name} ${feet(dx,3)} east, ${feet(dy,3)} north, ${feet(dz,3)} up. Undo puts it back.`);panel();};}}
function flip(){K.open=!K.open;$('p_kit').hidden=!K.open;$('kitB').setAttribute('aria-pressed',K.open);if(K.open)panel();}
$('kitB').onclick=flip;
return{state:K,check,panel,flip,move,loa,closest,sigOf,picked,refresh(){if(K.open)panel();}};
}
