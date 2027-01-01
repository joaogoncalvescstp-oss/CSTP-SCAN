/* Coded features -> PNEZD CSV and DXF on the City of Saint Paul 2026 layers. */
function CSTPExport(STD){
'use strict';
const hyp=Math.hypot,codes=STD.codes,layers=STD.layers;
const layerOf=f=>{const c=codes[f.code]||{};return f.kind==='line'?(c.l||'V-MISC'):(c.nl||'V-NODE-TOPO-MRKR');};

/* ---------- curve geometry: same rule as FBK Checker ----------
   BC..EC takes one best-fit radius (a new one at each PCC / PRC) and every pair of shots is joined by
   an arc of that radius through both, so the line always passes exactly through the shots. */
function circle(P){let mx=0,my=0;const n=P.length;for(const p of P){mx+=p.x/n;my+=p.y/n;}let uu=0,vv=0,uv=0,a=0,b=0;for(const p of P){const u=p.x-mx,v=p.y-my,s=u*u+v*v;uu+=u*u;vv+=v*v;uv+=u*v;a+=u*s;b+=v*s;}
  const d=2*(uu*vv-uv*uv);if(n<3||Math.abs(d)<1e-9)return null;const x=(a*vv-b*uv)/d,y=(b*uu-a*uv)/d;return{x:x+mx,y:y+my,r:Math.sqrt(x*x+y*y+(uu+vv)/n)};}
// bulge (tan of a quarter of the sweep, + = counter-clockwise) for the segment leaving each vertex
function bulges(f){const V=f.v,B=new Array(V.length).fill(0);let s=-1;
  for(let i=0;i<V.length;i++){const t=V[i].t||[],cut=t.includes('PCC')||t.includes('PRC');
    if(s>=0&&(t.includes('EC')||cut)){const S=V.slice(s,i+1),c=circle(S);if(c)for(let k=s;k<i;k++){const a=V[k],b=V[k+1],h=hyp(b.x-a.x,b.y-a.y);if(h<1e-6||h>=2*c.r)continue;const sg=Math.sign((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x))||1;B[k]=sg*Math.tan(Math.asin(h/2/c.r)/2);}s=cut?i:-1;}
    if(t.includes('BC'))s=i;}
  return B;}
function path(f,step){const V=f.closed?f.v.concat([f.v[0]]):f.v,B=bulges(f),o=[];step=step||.17;
  for(let i=0;i<V.length;i++){o.push([V[i].x,V[i].y,V[i].z]);const b=B[i];if(!b||i===V.length-1)continue;const p=V[i],q=V[i+1],dx=q.x-p.x,dy=q.y-p.y,h=hyp(dx,dy),sw=4*Math.atan(b),r=h/2/Math.sin(sw/2),cx=(p.x+q.x)/2-dy/h*r*Math.cos(sw/2),cy=(p.y+q.y)/2+dx/h*r*Math.cos(sw/2),n=Math.ceil(Math.abs(sw)/step),a0=Math.atan2(p.y-cy,p.x-cx);
    for(let k=1;k<n;k++){const t=k/n;o.push([cx+Math.abs(r)*Math.cos(a0+sw*t),cy+Math.abs(r)*Math.sin(a0+sw*t),p.z+(q.z-p.z)*t]);}}
  return o;}

/* ---------- points ---------- */
/* The Saint Paul light standard plates (Public Works standard plates, Signals & Lighting 5000 series), with the height the
   plate gives: 5056 L10 single lantern 13 ft, 5058 L10 globe 13 ft (the same post and height: the scan does not tell a
   lantern from a globe), 5057 L14 single lantern 17 ft, 5059 2L14 twin lantern 17 ft, 5061A bent straw 22.5 ft and 5060A
   bent straw 32.5 ft with a 6 ft arm, 5062A bent straw twin arm 32.5 ft. A light standard is matched by its height to the
   top, its arm and how wide its head is; one that fits none is left without a number. */
const PLATES={'5056':['L10 single lantern (or 5058 L10 globe, same post)',13],'5057':['L14 single lantern',17],'5059':['2L14 twin lantern',17],'5060A':['Bent straw 32.5 ft single fixture',32.5],'5061A':['Bent straw 22.5 ft single fixture',22.5],'5062A':['Bent straw twin arm',32.5]};
function plateOf(f){if(!f||f.code!=='ULS')return null;const sh=f.shape||[],h=sh[0]||(f.info&&f.info.h)||0,reach=sh[2]||0,arm=sh[4]||0,wide=sh[5]||0,why=f.why||'';if(!h)return null;let no=null;
  if(arm>=4&&arm<9||/^(An arm|Two arms)/.test(why)){if(/^Two arms/.test(why)){if(h>=27&&h<38)no='5062A';}else if(h>=27&&h<38)no='5060A';else if(h>=18.5&&h<27)no='5061A';}
  else if(reach<2.8){if(wide>=2.6&&h>=15.5&&h<21.5)no='5059';else if(h>=11.5&&h<16)no='5056';else if(h>=16&&h<21.5)no='5057';}
  return no?{no,type:PLATES[no][0],h:PLATES[no][1]}:null;}
function ptDesc(f){let d=f.code;if(f.info&&f.info.dbh)d+=' '+Math.max(1,Math.round(f.info.dbh));
  // a light standard carries its plate number: ULS 5057
  if(f.code==='ULS'&&!(f.note&&/\b50\d\d[A-Z]?\b/.test(f.note))){const pl=plateOf(f);if(pl)d+=' '+pl.no;}
  if(f.note)d+=' '+f.note.trim();return d;}
/* A guy wire, and a guy pole, carry the rotation and the pole they are tied to, as FBK Checker's UGW→CPN writes them:
   "UGW 179.61 CPN11258". The rotation is the bearing from the point to its pole, counted from west the other way round
   (west 0, south 90, east 180, north 270), so Civil 3D turns the symbol by it and draws the line to point 11258.
   The pole is the one the guy was found on, wherever it is now; a guy added by hand takes the nearest pole, as FBK Checker does.
   A guy pole is tied to its power pole the same way (a rule of this app, so CAD draws power pole, guy pole, anchor). */
const GUY_POLES=['ULP','UPP','UGP'],LINE_POLES=['UPP','ULP'];
const fromWest=(dE,dN)=>(630-((Math.atan2(dE,dN)*180/Math.PI+360)%360))%360;
function tieGuys(out){const pole=out.filter(p=>p.f.kind==='point'&&GUY_POLES.includes(p.f.code));
  for(const p of out){const f=p.f;if(f.kind!=='point'||(f.code!=='UGW'&&f.code!=='UGP')||/\bCPN\S+/i.test(p.d))continue;const ok=f.code==='UGW'?GUY_POLES:LINE_POLES,to=f.info&&f.info.to;
    let best=null,bd=Infinity;for(const q of pole){if(q===p||!ok.includes(q.f.code))continue;const d=to&&to.x!==undefined&&!(to.x===0&&to.y===0)?Math.hypot(q.x-to.x,q.y-to.y):Math.hypot(q.x-p.x,q.y-p.y);if(d<bd){bd=d;best=q;}}
    // a guy pole added by hand with no power pole near is left alone
    if(!best||f.code==='UGP'&&!to&&bd>150)continue;p.d+=' '+fromWest(best.x-p.x,best.y-p.y).toFixed(2)+' CPN'+best.no;}
  return out;}
function points(feats,o){return tieGuys(points0(feats,o));}
function points0(feats,o){let no=o.start||1;const out=[],num={};
  for(const f of feats){if(!f.on)continue;
    // model lines are for CAD: they get no survey points of their own
    if(f.mem){f.name=f.mem.name+(f.mem.role==='sec'?' section '+(f.mem.i+1):f.mem.role==='edge'||f.mem.role==='rim'?' edge '+(f.mem.i+1):f.mem.role==='open'?' '+f.mem.what+' '+f.mem.no:' centerline');continue;}
    if(f.kind==='point'){out.push({no:no++,x:f.x,y:f.y,z:f.z,d:ptDesc(f),f});continue;}
    const n=num[f.code]=(num[f.code]||0)+1,name=f.code+n,L=f.v.length-1;f.name=name;
    f.v.forEach((v,i)=>{const t=v.t||[],w=[name];if(i===0)w.push('B');for(const k of['EC','PCC','PRC','OC','BC'])if(t.includes(k))w.push(k);if(i===L)w.push(f.closed?'CLS':'E');// a curb line carries its curb code (R624, L306…) on its first shot and where it changes, as FBK Checker reads it
      if(i===0&&f.curb)w.push(f.curb);else if(i>0&&v.cc)w.push(v.cc);if(i===0&&f.note)w.push(f.note.trim());out.push({no:no++,x:v.x,y:v.y,z:v.z,d:w.join(' '),f,i});});}
  return out;}
const q=s=>/[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
function csv(feats,org,o){const R=points(feats,o).map(p=>[p.no,(p.y+org.oy).toFixed(3),(p.x+org.ox).toFixed(3),p.z.toFixed(3),q(p.d)].join(','));if(o.header)R.unshift('Point,Northing,Easting,Elevation,Description');return R.join('\r\n')+'\r\n';}
/* ---------- power pole report ----------
   One row for each pole, light pole, light standard, guy pole and telephone pole: where it is, how tall, how it leans, what
   it is on its line, and each guy with its anchor point. The lean limit is a setting (1 ft at the top unless changed): the
   Navy's electric distribution maintenance manual (NAVFAC MO-322 vol. 2) has a pole straightened, and guyed if need be, when
   it leans more than 1 ft at the top. The guy checks are from RUS Bulletin 1724E-153: 45° or more between guy and pole
   (sec. 8.1), no lead under 15 ft (sec. 14.16), a dead-end guy in line with the wires, a line-angle guy on the bisector. */
const POLES=['UPP','ULP','ULS','UGP','UTPP'],compass=b=>['N','NE','E','SE','S','SW','W','NW'][Math.round(b/45)%8],angOff=(a,b)=>Math.abs(((a-b)%360+540)%360-180);
function poleRows(feats,org,o){const P=points(feats,o),lim=o.leanMax>0?o.leanMax:1,pole=P.filter(p=>p.f.kind==='point'&&POLES.includes(p.f.code)),guy=P.filter(p=>p.f.kind==='point'&&p.f.code==='UGW');
  const own=new Map(pole.map(p=>[p,[]]));for(const g of guy){const m=/CPN(\d+)/.exec(g.d),q=m&&pole.find(p=>String(p.no)===m[1]);if(q)own.get(q).push(g);}
  return pole.map(p=>{const f=p.f,i=f.info||{},L=i.lean,G=own.get(p),n=[];let over=false;
    if(L&&L.sure!=='none'){over=L.off>lim&&L.sure!=='Low';if(L.off>lim)n.push(`Leans ${L.off.toFixed(2)} ft at the top, more than the ${lim} ft limit`+(over?'':', but the scan shows too little of the pole to be sure'));
      if(L.off>.25&&(angOff(L.dir,L.seen)<35||angOff(L.dir,(L.seen+180)%360)<35))n.push('Leans towards or away from the scanner, which the scan tells less well');}
    const guys=G.map(g=>{const k=g.f.info||{},b=(Math.atan2(g.x-p.x,g.y-p.y)*180/Math.PI+360)%360,lead=Math.hypot(g.x-p.x,g.y-p.y),att=k.attach||0,toPole=att?Math.atan2(lead,att)*180/Math.PI:null,rot=/ (\d+\.\d+) CPN/.exec(g.d);
      if(toPole!==null&&toPole<45)n.push(`Guy to point ${g.no} is ${toPole.toFixed(0)}° from the pole, under the 45° RUS 1724E-153 prefers`);if(lead<15&&!(k.boom))n.push(`Guy to point ${g.no} has a ${lead.toFixed(1)} ft lead, under the 15 ft RUS 1724E-153 recommends`);
      return{no:g.no,b,lead,att,toPole,rot:rot?rot[1]:'',seen:k.seen,boom:k.boom,wires:k.wires||1};});
    const ln=i.line;if(ln&&ln.pull!==null&&(ln.end||ln.turn>=5)&&f.code!=='ULS'){const ok=guys.some(g=>angOff(g.b,ln.pull)<30)||(f.code==='UPP'&&feats.some(q=>q.code==='UGP'&&q.info&&q.info.to&&Math.hypot(q.info.to.x-f.x,q.info.to.y-f.y)<1));if(!ok)n.push((ln.end?'End of the line':`The line turns ${ln.turn}° here`)+`: no guy found towards ${compass(ln.pull)} (${ln.pull}°), where one would take the pull. The scan may not show it`);}
    if(f.code==='UGP'&&i.to){const t=pole.find(q=>Math.hypot(q.x-i.to.x,q.y-i.to.y)<1);if(t)n.push(`Guy pole for point ${t.no}`);}
    return{no:p.no,code:f.code,N:p.y+org.oy,E:p.x+org.ox,Z:p.z,h:i.h,L,over,role:ln?ln.end?'End of line':ln.turn>=5?`Line turns ${ln.turn}°`:'Straight run':'',guys,notes:n,q:f.manual?null:Math.round(f.q*100)};});}
/* the light standard report: every ULS with the plate it matches, its height against the plate's, and its lean */
function lightRows(feats,org,o){return points(feats,o).filter(p=>p.f.kind==='point'&&p.f.code==='ULS').map(p=>{const f=p.f,i=f.info||{},pl=plateOf(f),m=/\b(50\d\d[A-Z]?)\b/.exec(f.note||''),hand=m&&PLATES[m[1]]?{no:m[1],type:PLATES[m[1]][0],h:PLATES[m[1]][1]}:null,P=hand||pl,h=i.h||(f.shape&&f.shape[0]),n=[];
  if(!P)n.push('Fits no Saint Paul light standard plate by its height and shape: check it');else if(!hand)n.push('Plate matched from the scan by height and shape');else if(h&&Math.abs(h-P.h-1)>4)n.push(`Set by hand to ${P.no}, but it stands ${(+h).toFixed(0)} ft tall and the plate gives ${P.h} ft`);
  if(P&&P.no==='5056')n.push('An L10 lantern (5056) and an L10 globe (5058) stand on the same post at the same height, and the scan does not tell them apart');
  const L=i.lean;if(L&&L.sure!=='none'&&L.off>(o.leanMax>0?o.leanMax:1)&&L.sure!=='Low')n.push(`Leans ${L.off.toFixed(2)} ft at the top`);
  return{no:p.no,d:p.d,N:p.y+org.oy,E:p.x+org.ox,Z:p.z,h,plate:P,L,notes:n,q:f.manual?null:Math.round(f.q*100)};});}
function lightCsv(feats,org,o){const n=(v,d)=>v===undefined||v===null||Number.isNaN(+v)?'':(+v).toFixed(d),R=['Point,Description,Northing,Easting,Ground elevation,Height to top ft,Plate,Type,Plate height ft,Lean deg,Leans toward,Lean sure,Confidence %,Notes'];
  for(const r of lightRows(feats,org,o)){const L=r.L;R.push([r.no,q(r.d),n(r.N,3),n(r.E,3),n(r.Z,2),n(r.h,1),r.plate?r.plate.no:'',q(r.plate?r.plate.type:''),r.plate?r.plate.h:'',L?n(L.deg,2):'',L?compass(L.dir):'',L?L.sure:'none',r.q===null?'':r.q,q(r.notes.join('; '))].join(','));}
  return R.join('\r\n')+'\r\n';}
function lightHtml(feats,org,o){const rows=lightRows(feats,org,o),e=v=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;'),n=(v,d)=>v===undefined||v===null||Number.isNaN(+v)?'':(+v).toFixed(d),cnt={};for(const r of rows){const k=r.plate?r.plate.no:'none';cnt[k]=(cnt[k]||0)+1;}
  const sum=Object.keys(cnt).sort().map(k=>`<tr><td>${k==='none'?'No plate matched':e(k)}</td><td>${k==='none'?'':e(PLATES[k][0])}</td><td>${cnt[k]}</td></tr>`).join('');
  const tr=rows.map(r=>`<tr${r.plate?'':' class="none"'}><td>${r.no}</td><td>${e(r.d)}</td><td>${n(r.N,2)}<br>${n(r.E,2)}</td><td>${n(r.h,1)}</td><td>${r.plate?`<b>${e(r.plate.no)}</b> ${e(r.plate.type)}<br>${r.plate.h} ft on the plate`:'<b>none</b>'}</td><td>${r.L?`${n(r.L.deg,2)}° toward ${compass(r.L.dir)}, ${r.L.sure}`:'not measured'}</td><td>${r.notes.map(t=>e(t)).join('<br>')}</td></tr>`).join('');
  return`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Light standard report ${e(o.name||'')}</title><style>
body{font:13px/1.4 system-ui,Segoe UI,Arial,sans-serif;color:#111;margin:24px}header{background:#071D49;color:#fff;padding:14px 18px;border-bottom:5px solid #F1B434}header h1{margin:0;font-size:20px}header p{margin:4px 0 0;color:#dfe6f5}
table{border-collapse:collapse;width:100%;margin-top:14px}th,td{border:1px solid #9aa5b8;padding:5px 7px;vertical-align:top;text-align:left}th{background:#e8ecf4}tr.none td{background:#fff6dc}tr.none td:first-child{border-left:5px solid #071D49}
.sum{width:auto}.mut{color:#444;font-size:12px}@media print{body{margin:10mm}header{-webkit-print-color-adjust:exact;print-color-adjust:exact}tr{break-inside:avoid}}</style></head><body>
<header><h1>City of Saint Paul · Light standard report</h1><p>${e(o.name||'')} · ${rows.length} light standard${rows.length===1?'':'s'} · ${new Date().toLocaleDateString()}</p></header>
<table class="sum"><tr><th>Plate</th><th>Type</th><th>Count</th></tr>${sum}</table>
<table><tr><th>Point</th><th>Description</th><th>Northing<br>Easting</th><th>Height ft</th><th>Plate</th><th>Lean</th><th>Notes</th></tr>${tr}</table>
<p class="mut">Plates from City of Saint Paul Public Works standard plates, Signals &amp; Lighting 5000 series. A row with a thick left edge and no plate fits none of them. Plates are matched from the scan by height and shape: check them in the field. Write a plate number in a point's note to set it by hand.</p></body></html>`;}
function poleCsv(feats,org,o){const n=(v,d)=>v===undefined||v===null||Number.isNaN(v)?'':(+v).toFixed(d),R=['Point,Code,Northing,Easting,Ground elevation,Height ft,Lean deg,Leans toward deg,Leans toward,Top offset ft,Lean sure,Over lean limit,Seen from deg,On its line,Guys,Guy points,Guy rotations (FBK),Guy leads ft,Guy heights on pole ft,Guy angles from pole deg,Confidence %,Notes'];
  for(const r of poleRows(feats,org,o)){const L=r.L||{},g=r.guys;R.push([r.no,r.code,n(r.N,3),n(r.E,3),n(r.Z,2),n(r.h,1),r.L?n(L.deg,2):'',r.L?L.dir:'',r.L?compass(L.dir):'',r.L?n(L.off,2):'',r.L?L.sure:'none',r.over?'YES':'',r.L?L.seen:'',r.role,g.length,g.map(x=>x.no).join(' '),g.map(x=>x.rot).join(' '),g.map(x=>x.lead.toFixed(1)).join(' '),g.map(x=>x.att?x.att.toFixed(1):'').join(' '),g.map(x=>x.toPole===null?'':x.toPole.toFixed(0)).join(' '),r.q===null?'':r.q,q(r.notes.join('; '))].join(','));}
  return R.join('\r\n')+'\r\n';}
function poleHtml(feats,org,o){const rows=poleRows(feats,org,o),e=v=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;'),lim=o.leanMax>0?o.leanMax:1,over=rows.filter(r=>r.over).length,noted=rows.filter(r=>r.notes.length).length,n=(v,d)=>v===undefined||v===null?'':(+v).toFixed(d);
  const tr=rows.map(r=>{const L=r.L;return`<tr${r.over?' class="over"':''}><td>${r.no}</td><td>${e(r.code)}</td><td>${n(r.N,2)}<br>${n(r.E,2)}</td><td>${n(r.h,1)}</td><td>${L?`${n(L.deg,2)}° toward ${compass(L.dir)} (${L.dir}°)<br>${n(L.off,2)} ft at the top`:'not measured'}</td><td>${L?L.sure:'—'}${r.over?'<br><b>⚠ Over the limit</b>':''}</td><td>${e(r.role)}</td><td>${r.guys.map(g=>`Point ${g.no}: ${g.rot}° (FBK), lead ${g.lead.toFixed(1)} ft${g.att?`, ${g.att.toFixed(0)} ft up`:''}${g.toPole!==null?`, ${g.toPole.toFixed(0)}° from the pole`:''}${g.boom?', from an arm':''}`).join('<br>')||'none found'}</td><td>${r.notes.map(t=>'⚠ '+e(t)).join('<br>')}</td></tr>`;}).join('');
  return`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Pole report ${e(o.name||'')}</title><style>
body{font:13px/1.4 system-ui,Segoe UI,Arial,sans-serif;color:#111;margin:24px}header{background:#071D49;color:#fff;padding:14px 18px;border-bottom:5px solid #F1B434}header h1{margin:0;font-size:20px}header p{margin:4px 0 0;color:#dfe6f5}
table{border-collapse:collapse;width:100%;margin-top:14px}th,td{border:1px solid #9aa5b8;padding:5px 7px;vertical-align:top;text-align:left}th{background:#e8ecf4}tr.over td{background:#fff6dc}tr.over td:first-child{border-left:5px solid #071D49}
.sum{margin:12px 0;font-size:14px}.mut{color:#444;font-size:12px}@media print{body{margin:10mm}header{-webkit-print-color-adjust:exact;print-color-adjust:exact}tr{break-inside:avoid}}</style></head><body>
<header><h1>Saint Paul Public Works · Survey · Pole report</h1><p>${e(o.name||'')} · made by CSTP Scan from the scan, ${new Date().toLocaleDateString()}</p></header>
<p class="sum">${rows.length} poles. ${over} lean more than ${lim} ft at the top. ${noted} have notes to check.</p>
<table><thead><tr><th>Point</th><th>Code</th><th>Northing<br>Easting</th><th>Height ft</th><th>Lean</th><th>Lean sure</th><th>On its line</th><th>Guys</th><th>Notes</th></tr></thead><tbody>${tr}</tbody></table>
<p class="mut">Lean is the slope of the pole's centre line, fitted to circles through the side of the pole the scanner saw, in 2 ft slices from 2 ft up to below the crossarm. Good: 8 or more slices over 14 ft or more and a third of the way round. A lean towards or away from the scanner is told less well than one across its view. Rows over the limit have a bar at the left and the words ⚠ Over the limit.</p>
<p class="mut">The lean limit, ${lim} ft at the top, is a setting. 1 ft is where NAVFAC MO-322 vol. 2 (Electric distribution systems maintenance) has a pole straightened and, if need be, guyed. Guy checks follow RUS Bulletin 1724E-153: a guy 45° or more from the pole (sec. 8.1), a lead of 15 ft or more (sec. 14.16), dead-end guys in line with the wires, line-angle guys on the bisector (sec. 5.4). A guy rotation is the angle FBK Checker writes after UGW (west 0, south 90, east 180, north 270). This is a draft from a scan, to be checked in the field; it is not a pole inspection.</p></body></html>`;}
function report(feats,org,o){const by=new Map();for(const p of points(feats,o)){const e=by.get(p.f);if(e)e[1]=p.no;else by.set(p.f,[p.no,p.no]);}
  const R=['Points,Code,Layer,Confidence,Northing,Easting,Elevation,Height ft,Crown ft,Trunk in,Length ft,Curb or wall height ft,Bridged gap ft,Area sq ft,Source'];
  for(const f of feats){const e=by.get(f);if(!e)continue;const i=f.info||{},p=f.kind==='point'?f:f.v[0],n=(v,d)=>v==null||!isFinite(v)?'':(+v).toFixed(d);
    R.push([e[0]===e[1]?e[0]:e[0]+'-'+e[1],f.name||f.code,layerOf(f),f.manual?'':Math.round(f.q*100)+'%',n(p.y+org.oy,3),n(p.x+org.ox,3),n(p.z,3),['curb','wall'].includes(f.grp)?'':n(i.h,1),n(i.crown,0),n(i.dbh,1),n(i.len,1),['curb','wall'].includes(f.grp)?n(i.h,2):'',i.gap>5?n(i.gap,0):'',n(i.area,0),f.traced?'traced':f.manual?'drawn':f.edited?'edited':'extracted'].join(','));}
  return R.join('\r\n')+'\r\n';}

/* the plane of a model section, as AutoCAD wants it (arbitrary axis rule), and its circle when it is one. null when it is not flat */
const n6=v=>v.toFixed(6);
function flatIn(f){const V=f.v,m=['x','y','z'].map(k=>V.reduce((a,v)=>a+v[k],0)/V.length);let N=[0,0,0];for(let i=0;i<V.length;i++){const a=V[i],b=V[(i+1)%V.length],p=[a.x-m[0],a.y-m[1],a.z-m[2]],q=[b.x-m[0],b.y-m[1],b.z-m[2]];N=[N[0]+p[1]*q[2]-p[2]*q[1],N[1]+p[2]*q[0]-p[0]*q[2],N[2]+p[0]*q[1]-p[1]*q[0]];}const l=hyp(...N);if(l<1e-6)return null;N=N.map(v=>v/l);if(V.some(v=>Math.abs((v.x-m[0])*N[0]+(v.y-m[1])*N[1]+(v.z-m[2])*N[2])>.004))return null;
  const u=a=>{const k=hyp(...a);return a.map(v=>v/k);},x=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],ax=u(x(Math.abs(N[0])<1/64&&Math.abs(N[1])<1/64?[0,1,0]:[0,0,1],N)),R=V.map(v=>hyp(v.x-m[0],v.y-m[1],v.z-m[2])),r=R.reduce((a,b)=>a+b,0)/R.length;return{n:N,ax,ay:u(x(N,ax)),c:m,r:V.length>=20&&R.every(q=>Math.abs(q-r)<.002)?r:0};}

/* ---------- DXF (AutoCAD 2000, opens in every version since) ---------- */
const LT={HIDDEN:[.25,-.125],HIDDEN2:[.125,-.0625],DASHED:[.5,-.25],DASHED2:[.25,-.125],DASHED3:[.375,-.125],CENTER:[1.25,-.25,.25,-.25]};
function label(p,f){const c=codes[f.code]||{f:'$*'},raw=p.d.split(/\s+/),rest=raw.slice(1).join(' ');let s=c.f||'$*';if(/\$[1-9]/.test(s)&&!rest)return s.split('$')[0].trim();
  return s.replace(/\$\*/g,p.d).replace(/\$\+/g,rest).replace(/\$(\d)/g,(_,n)=>raw[+n]||'').replace(/\s+/g,' ').trim();}
function dxf(feats,contours,org,o){
  const S=o.scale||20,out=[],w=(...a)=>{for(let i=0;i<a.length;i+=2)out.push(a[i],a[i+1]);};let H=0x100;const h=()=>(H++).toString(16).toUpperCase(),n=v=>(Math.round(v*1e4)/1e4).toFixed(4),X=x=>n(x+org.ox),Y=y=>n(y+org.oy);
  const pts=points(feats,o),used=new Set(['0']),blk=new Set();for(const f of feats)if(f.on)used.add(layerOf(f));
  if(o.symbols!==false)for(const p of pts)if(p.f.kind==='point'||o.verts){const c=codes[p.f.code]||{};used.add(c.nl||'V-NODE-TOPO-MRKR');used.add(c.ll||'V-NODE-TOPO-LABL');if(p.f.kind==='point'&&c.b)blk.add(c.b);}
  const K=o.contours===false?[]:contours||[];if(K.length)for(const l of['C-SURF-EG-MAJR','C-SURF-EG-MINR','C-SURF-EG-MAJR-TEXT'])used.add(l);
  const bn=[...blk].filter(b=>STD.blocks[b]),T={vp:h(),lt:h(),la:h(),st:h(),vi:h(),uc:h(),ap:h(),di:h(),br:h()},ms=h(),psp=h(),brh={},dict=h(),grp=h();for(const b of bn)brh[b]=h();
  let e0=Infinity,n0=Infinity,e1=-Infinity,n1=-Infinity;for(const p of pts){if(p.x<e0)e0=p.x;if(p.x>e1)e1=p.x;if(p.y<n0)n0=p.y;if(p.y>n1)n1=p.y;}for(const f of feats)if(f.mem&&f.on)for(const p of f.v){e0=Math.min(e0,p.x);e1=Math.max(e1,p.x);n0=Math.min(n0,p.y);n1=Math.max(n1,p.y);}if(!isFinite(e0)){e0=n0=0;e1=n1=100;}
  const body=[];{const keep=out.length;
    const ent=(t,l,own,sub)=>w(0,t,5,h(),330,own||ms,100,'AcDbEntity',8,l,...(sub?[100,sub]:[]));
    // linework
    for(const f of feats){if(!f.on||f.kind!=='line'||f.v.length<2)continue;const l=layerOf(f);
      const own=f.mem&&(f.mem.role==='sec'||f.mem.role==='open')&&flatIn(f);if(own){// LOFT takes flat polylines and circles as cross-sections, but not 3D polylines
        const N=[210,own.n[0].toFixed(12),220,own.n[1].toFixed(12),230,own.n[2].toFixed(12)],T=(x,y,z)=>[own.ax,own.ay,own.n].map(a=>a[0]*(x+org.ox)+a[1]*(y+org.oy)+a[2]*z);if(own.r){const c=T(...own.c);ent('CIRCLE',l,0,'AcDbCircle');w(10,n6(c[0]),20,n6(c[1]),30,n6(c[2]),40,n6(own.r),...N);}
        else{const Q=f.v.map(v=>T(v.x,v.y,v.z));ent('LWPOLYLINE',l,0,'AcDbPolyline');w(90,Q.length,70,1,38,n6(Q.reduce((a,q)=>a+q[2],0)/Q.length));for(const q of Q)w(10,n6(q[0]),20,n6(q[1]));w(...N);}}
      else if(o.flat&&!f.mem){const B=bulges(f);ent('LWPOLYLINE',l,0,'AcDbPolyline');w(90,f.v.length,70,(f.closed?1:0)+128,38,n(0));f.v.forEach((v,i)=>{w(10,X(v.x),20,Y(v.y));if(B[i])w(42,B[i].toFixed(8));});}
      else{const P=path(f);if(f.closed)P.pop();const ph=h();w(0,'POLYLINE',5,ph,330,ms,100,'AcDbEntity',8,l,100,'AcDb3dPolyline',66,1,10,0,20,0,30,0,70,f.closed?9:8);
        for(const p of P)w(0,'VERTEX',5,h(),330,ph,100,'AcDbEntity',8,l,100,'AcDbVertex',100,'AcDb3dPolylineVertex',10,X(p[0]),20,Y(p[1]),30,n(p[2]),70,32);w(0,'SEQEND',5,h(),330,ph,100,'AcDbEntity',8,l);}}
    // surfaces of modelled parts, one mesh each
    for(const m of o.meshes||[]){used.add(m.layer);const ph=h();w(0,'POLYLINE',5,ph,330,ms,100,'AcDbEntity',8,m.layer,100,'AcDbPolyFaceMesh',66,1,10,0,20,0,30,0,70,64,71,m.v.length,72,m.f.length);for(const p of m.v)w(0,'VERTEX',5,h(),330,ph,100,'AcDbEntity',8,m.layer,100,'AcDbVertex',100,'AcDbPolyFaceMeshVertex',10,X(p[0]),20,Y(p[1]),30,n(p[2]),70,192);for(const f of m.f)w(0,'VERTEX',5,h(),330,ph,100,'AcDbEntity',8,m.layer,100,'AcDbFaceRecord',10,0,20,0,30,0,70,128,71,f[0]+1,72,f[1]+1,73,f[2]+1);w(0,'SEQEND',5,h(),330,ph,100,'AcDbEntity',8,m.layer);}
    const text=(l,x,y,z,s,ht,rot,mid)=>{ent('TEXT',l,0,'AcDbText');w(10,X(x),20,Y(y),30,n(z),40,n(ht),1,s,50,n(rot||0));if(mid)w(72,1,11,X(x),21,Y(y),31,n(z));w(100,'AcDbText');if(mid)w(73,2);};
    // symbols, node points, labels
    if(o.symbols!==false)for(const p of pts){const pt=p.f.kind==='point';if(!pt&&!o.verts)continue;const c=codes[p.f.code]||{},nl=c.nl||'V-NODE-TOPO-MRKR',ll=c.ll||nl;
      if(pt&&c.b&&brh[c.b]){ent('INSERT',nl,0,'AcDbBlockReference');w(2,c.b,10,X(p.x),20,Y(p.y),30,n(p.z),41,n(S),42,n(S),43,n(S));}else{ent('POINT',nl,0,'AcDbPoint');w(10,X(p.x),20,Y(p.y),30,n(p.z));}
      const ht=.08*S,dx=(pt&&c.b?.14:.06)*S,L=[];if(p.f.grp!=='tree'&&!/TREE/.test(nl))L.push(p.z.toFixed(2));if(p.f.code!=='TGS')L.push(label(p,p.f));if(o.numbers)L.unshift(String(p.no));
      if(pt)L.forEach((s,i)=>s&&text(ll,p.x+dx,p.y+(L.length-1)*.06*S-i*.12*S-ht/2,p.z,s,ht));}
    for(const k of K){const l=k.major?'C-SURF-EG-MAJR':'C-SURF-EG-MINR',P=k.closed?k.p.slice(0,-1):k.p;ent('LWPOLYLINE',l,0,'AcDbPolyline');w(90,P.length,70,(k.closed?1:0)+128,38,n(k.z));for(const p of P)w(10,X(p[0]),20,Y(p[1]));
      if(k.major&&k.len>60){const m=k.p.length>>1,a=k.p[Math.max(0,m-1)],b=k.p[Math.min(k.p.length-1,m+1)];let r=Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI;if(r>90)r-=180;if(r<=-90)r+=180;text('C-SURF-EG-MAJR-TEXT',k.p[m][0],k.p[m][1],k.z,String(+k.z.toFixed(2)),.08*S,r,true);}}
    for(let i=keep;i<out.length;i++)body.push(out[i]);out.length=keep;}
  const blocks=[];{const add=(name,rec,fn)=>{w(0,'BLOCK',5,h(),330,rec,100,'AcDbEntity',8,'0',100,'AcDbBlockBegin',2,name,70,0,10,0,20,0,30,0,3,name,1,'');fn&&fn();w(0,'ENDBLK',5,h(),330,rec,100,'AcDbEntity',8,'0',100,'AcDbBlockEnd');};
    add('*Model_Space',ms);add('*Paper_Space',psp);
    for(const b of bn)add(b,brh[b],()=>{for(const e of STD.blocks[b]){const own=brh[b];if(e[0]==='t'){w(0,'TEXT',5,h(),330,own,100,'AcDbEntity',8,'0',100,'AcDbText',10,n(e[1]),20,n(e[2]),30,0,40,e[3],1,e[4],100,'AcDbText');continue;}
      let c=e.slice(1).map(v=>+v),cl=c.length>5&&Math.abs(c[0]-c[c.length-2])<1e-6&&Math.abs(c[1]-c[c.length-1])<1e-6;if(cl)c=c.slice(0,-2);w(0,'LWPOLYLINE',5,h(),330,own,100,'AcDbEntity',8,'0',100,'AcDbPolyline',90,c.length/2,70,cl||e[0]==='f'?1:0);for(let i=0;i<c.length;i+=2)w(10,c[i].toFixed(5),20,c[i+1].toFixed(5));}});
    blocks.push(...out);out.length=0;}
  const tab=(name,th,cnt,fn)=>{w(0,'TABLE',2,name,5,th,330,0,100,'AcDbSymbolTable',70,cnt);if(name==='DIMSTYLE')w(100,'AcDbDimStyleTable');fn&&fn();w(0,'ENDTAB');},rec=(t,th,sub,name,...r)=>w(0,t,t==='DIMSTYLE'?105:5,h(),330,th,100,'AcDbSymbolTableRecord',100,sub,2,name,70,0,...r);
  const L=[...used].map(l=>[l,...(layers[l]||[7,'Continuous',1])]),lts=[...new Set(L.map(l=>l[2]))].filter(t=>t!=='Continuous');
  w(0,'SECTION',2,'HEADER',9,'$ACADVER',1,'AC1015',9,'$HANDSEED',5,'@@SEED',9,'$DWGCODEPAGE',3,'ANSI_1252',9,'$INSUNITS',70,2,9,'$MEASUREMENT',70,0,9,'$LTSCALE',40,S,9,'$PLINEGEN',70,1,9,'$PDMODE',70,3,9,'$PDSIZE',40,n(.05*S),
    9,'$EXTMIN',10,X(e0),20,Y(n0),30,0,9,'$EXTMAX',10,X(e1),20,Y(n1),30,0,0,'ENDSEC',0,'SECTION',2,'CLASSES',0,'ENDSEC',0,'SECTION',2,'TABLES');
  const cx=(e0+e1)/2,cy=(n0+n1)/2,vh=Math.max(n1-n0,(e1-e0)/1.6,50)*1.08;
  tab('VPORT',T.vp,1,()=>rec('VPORT',T.vp,'AcDbViewportTableRecord','*Active',10,0,20,0,11,1,21,1,12,X(cx),22,Y(cy),13,0,23,0,14,10,24,10,15,10,25,10,16,0,26,0,36,1,17,0,27,0,37,0,40,n(vh),41,1.6,42,50,43,0,44,0,50,0,51,0,71,0,72,1000,73,1,74,3,75,0,76,0,77,0,78,0));
  tab('LTYPE',T.lt,lts.length+3,()=>{for(const t of['ByBlock','ByLayer','Continuous'])rec('LTYPE',T.lt,'AcDbLinetypeTableRecord',t,3,'',72,65,73,0,40,0);
    // city linetypes with text or shapes come from the template; a plain dash stands in when the DXF is opened on its own
    for(const t of lts){const d=LT[t]||[.5,-.1,.1,-.1];rec('LTYPE',T.lt,'AcDbLinetypeTableRecord',t,3,LT[t]?'':'Stand-in, the city template has the real one',72,65,73,d.length,40,d.reduce((a,v)=>a+Math.abs(v),0),...d.flatMap(v=>[49,v,74,0]));}});
  tab('LAYER',T.la,L.length,()=>{for(const l of L)rec('LAYER',T.la,'AcDbLayerTableRecord',l[0],62,l[1],6,l[2],...(l[3]?[]:[290,0]),370,-3);});
  tab('STYLE',T.st,1,()=>rec('STYLE',T.st,'AcDbTextStyleTableRecord','Standard',40,0,41,1,50,0,71,0,42,1.6,3,'simplex.shx',4,''));tab('VIEW',T.vi,0);tab('UCS',T.uc,0);tab('APPID',T.ap,1,()=>rec('APPID',T.ap,'AcDbRegAppTableRecord','ACAD'));
  tab('DIMSTYLE',T.di,1,()=>rec('DIMSTYLE',T.di,'AcDbDimStyleTableRecord','Standard'));
  tab('BLOCK_RECORD',T.br,bn.length+2,()=>{for(const[b,k]of[['*Model_Space',ms],['*Paper_Space',psp],...bn.map(b=>[b,brh[b]])])w(0,'BLOCK_RECORD',5,k,330,T.br,100,'AcDbSymbolTableRecord',100,'AcDbBlockTableRecord',2,b);});
  w(0,'ENDSEC',0,'SECTION',2,'BLOCKS');const a=out.splice(0),tail=[];w(0,'ENDSEC',0,'SECTION',2,'ENTITIES');const b=out.splice(0);
  w(0,'ENDSEC',0,'SECTION',2,'OBJECTS',0,'DICTIONARY',5,dict,330,0,100,'AcDbDictionary',281,1,3,'ACAD_GROUP',350,grp,0,'DICTIONARY',5,grp,330,dict,100,'AcDbDictionary',281,1,0,'ENDSEC',0,'EOF');tail.push(...out);
  const seed=H.toString(16).toUpperCase(),join=A=>{const s=[];for(let i=0;i<A.length;i+=65536)s.push(A.slice(i,i+65536).join('\r\n'));return s.join('\r\n');};
  return[a,blocks,b,body,tail].filter(A=>A.length).map(join).join('\r\n').replace('@@SEED',seed)+'\r\n';}
/* ---------- LandXML 1.2: COGO points and coded 3D lines ---------- */
const x=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function landxml(feats,org,o){const P=points(feats,o),d=o.now||new Date(),iso=d.toISOString(),c=(a,b,z)=>(b+org.oy).toFixed(4)+' '+(a+org.ox).toFixed(4)+' '+z.toFixed(4),R=['<?xml version="1.0" encoding="UTF-8"?>',`<LandXML xmlns="http://www.landxml.org/schema/LandXML-1.2" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.landxml.org/schema/LandXML-1.2 http://www.landxml.org/schema/LandXML-1.2/LandXML-1.2.xsd" date="${iso.slice(0,10)}" time="${iso.slice(11,19)}" version="1.2" language="English" readOnly="false">`,
    '<Units><Imperial areaUnit="squareFoot" linearUnit="USSurveyFoot" volumeUnit="cubicYard" temperatureUnit="fahrenheit" pressureUnit="inchHG" diameterUnit="inch" angularUnit="decimal degrees" directionUnit="decimal degrees"/></Units>','<CoordinateSystem desc="Ramsey County, NAD83, US survey feet"/>','<Application name="CSTP Scan"/>','<CgPoints name="CSTP Scan">'];
  for(const p of P)R.push(`<CgPoint name="${p.no}" code="${x(p.d)}" desc="${x(p.d)}">${c(p.x,p.y,p.z)}</CgPoint>`);R.push('</CgPoints>');const L=feats.filter(f=>f.on&&f.kind==='line'&&f.v.length>1);
  if(L.length){R.push('<PlanFeatures name="CSTP Scan">');for(const f of L){const q=path(f);R.push(`<PlanFeature name="${x(f.name)}" desc="${x(layerOf(f))}"><CoordGeom>`);for(let i=1;i<q.length;i++)R.push(`<Line><Start>${c(...q[i-1])}</Start><End>${c(...q[i])}</End></Line>`);R.push('</CoordGeom></PlanFeature>');}R.push('</PlanFeatures>');}
  R.push('</LandXML>');return R.join('\r\n')+'\r\n';}

/* ---------- GeoJSON and KML in latitude / longitude; o.ll(E,N) -> [lon,lat] ---------- */
function geojson(feats,org,o){feats=feats.filter(f=>!f.mem);const no=new Map();for(const p of points(feats,o)){const e=no.get(p.f);if(e)e[1]=p.no;else no.set(p.f,[p.no,p.no]);}const g=(a,b)=>o.ll(a+org.ox,b+org.oy).map(v=>+v.toFixed(8)),F=[];
  for(const f of feats){if(!f.on)continue;const n=no.get(f),i=f.info||{},c=codes[f.code]||{},pr={code:f.code,name:c.n||'',layer:layerOf(f),point_from:n[0],point_to:n[1]};if(f.note)pr.note=f.note;if(!f.manual)pr.confidence=Math.round(f.q*100);if(i.h)pr.height_ft=+i.h.toFixed(2);if(i.dbh)pr.trunk_in=+i.dbh.toFixed(1);
    let ge;if(f.kind==='point'){pr.elevation_ft=+f.z.toFixed(3);ge={type:'Point',coordinates:g(f.x,f.y)};}else{let P=path(f).map(p=>g(p[0],p[1]));pr.figure=f.name;pr.elevations_ft=f.v.map(v=>+v.z.toFixed(2)).join(' ');
      if(f.closed){let a=0;for(let k=1;k<P.length;k++)a+=P[k-1][0]*P[k][1]-P[k][0]*P[k-1][1];if(a<0)P.reverse();ge={type:'Polygon',coordinates:[P]};}else ge={type:'LineString',coordinates:P};}
    F.push({type:'Feature',properties:pr,geometry:ge});}
  return JSON.stringify({type:'FeatureCollection',features:F});}
const ACI={1:'ff4b4b',2:'ffe94d',3:'4be36b',4:'4fe3e3',5:'6a8cff',6:'f066f0',7:'ffffff',8:'8f98a3',9:'c6ccd4'};
function kml(feats,org,o){feats=feats.filter(f=>!f.mem);const by=new Map(),N=points(feats,o),no=new Map();for(const p of N)if(!no.has(p.f))no.set(p.f,p);for(const f of feats)if(f.on){const l=layerOf(f);if(!by.has(l))by.set(l,[]);by.get(l).push(f);}const g=(a,b)=>o.ll(a+org.ox,b+org.oy).map(v=>v.toFixed(8)).join(',')+',0',R=['<?xml version="1.0" encoding="UTF-8"?>','<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>CSTP Scan</name>'],ls=[...by.keys()].sort();
  for(const l of ls){const k=ACI[(layers[l]||[7])[0]]||'dddddd',c='ff'+k.slice(4)+k.slice(2,4)+k.slice(0,2);R.push(`<Style id="${x(l)}"><LineStyle><color>${c}</color><width>2</width></LineStyle><IconStyle><color>${c}</color><scale>.5</scale><Icon><href>http://maps.google.com/mapfiles/kml/shapes/placemark_circle.png</href></Icon></IconStyle><LabelStyle><scale>${l==='V-NODE-TOPO-MRKR'?0:.7}</scale></LabelStyle></Style>`);}
  for(const l of ls){R.push(`<Folder><name>${x(l)}</name>`);for(const f of by.get(l)){const p=no.get(f),c=codes[f.code]||{};R.push(`<Placemark><name>${x(f.kind==='point'?p.d:f.name)}</name><description>${x((c.n||'')+(f.kind==='point'?', elevation '+f.z.toFixed(2)+' ft':'')+', point '+p.no)}</description><styleUrl>#${x(l)}</styleUrl>`+(f.kind==='point'?`<Point><coordinates>${g(f.x,f.y)}</coordinates></Point>`:`<LineString><tessellate>1</tessellate><coordinates>${path(f).map(q=>g(q[0],q[1])).join(' ')}</coordinates></LineString>`)+'</Placemark>');}R.push('</Folder>');}
  R.push('</Document></kml>');return R.join('\n')+'\n';}
return{layerOf,path,bulges,points,csv,report,dxf,landxml,geojson,kml,ptDesc,poleRows,poleCsv,poleHtml,fromWest,plateOf,lightRows,lightCsv,lightHtml};
}
if(typeof module!=='undefined')module.exports=CSTPExport;
