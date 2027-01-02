/* IFC4 Reference View writer, for Revit 2026 first (Link IFC, IFC Origin to Survey Point), also Civil 3D, TBC and Trimble Access.
   Each modelled part goes out as one BIM object with its triangles (IfcTriangulatedFaceSet), a class picked from its city code,
   and a property set CSTP_Scan with the code, layer, group, volume and how well it fits the scan.
   Geometry is written near 0,0,0 from an origin at the middle of the scan, rounded to the foot; that origin's Ramsey County
   easting, northing and elevation go in IfcMapConversion and in IfcSite, and the app shows them for Revit's Survey Point.
   Units: US survey feet throughout, so the map conversion needs no scale. Plain text (STEP), no library. */
function CSTPIfc(){
'use strict';
const US_FT=1200/3937;
/* ---------- STEP text ---------- */
const S=v=>{if(v==null||v==='')return'$';let o="'";for(const ch of String(v)){const c=ch.codePointAt(0);if(ch==="'")o+="''";else if(ch==='\\')o+='\\\\';else if(c>=32&&c<127)o+=ch;else if(c<32)o+=' ';else if(c<0x10000)o+='\\X2\\'+c.toString(16).toUpperCase().padStart(4,'0')+'\\X0\\';else o+='\\X4\\'+c.toString(16).toUpperCase().padStart(8,'0')+'\\X0\\';}return o+"'";};
const R=x=>{if(!isFinite(x))x=0;let s=(Math.abs(x)<5e-7?0:+(+x).toFixed(6)).toString();if(/e/i.test(s)){const[m,e]=s.split(/e/i);s=(/\./.test(m)?m:m+'.')+'E'+e;}else if(!/\./.test(s))s+='.';return s;};
const L=a=>'('+a.join(',')+')';
/* ---------- IFC GlobalId: 128 bits from a key, the same key gives the same id, so Revit keeps its tags when the file is linked again ---------- */
const B64='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
function hash128(key){let h=[0x811c9dc5,0x01000193^0x9e3779b9,0x85ebca6b,0xc2b2ae35];for(let r=0;r<2;r++)for(let i=0;i<key.length;i++){const c=key.charCodeAt(i);for(let k=0;k<4;k++){h[k]^=c+k*131+r*7;h[k]=Math.imul(h[k],0x01000193+k*2+r*16)>>>0;h[k]^=h[(k+1)%4]>>>13;}}
  for(let k=0;k<4;k++){let x=h[k];x^=x>>>16;x=Math.imul(x,0x85ebca6b)>>>0;x^=x>>>13;x=Math.imul(x,0xc2b2ae35)>>>0;x^=x>>>16;h[k]=x>>>0;}return h;}
function guid(key){const h=hash128(key);let n=0n;for(const x of h)n=(n<<32n)|BigInt(x);let o='';for(let i=0;i<22;i++){o=B64[Number(n&63n)]+o;n>>=6n;}
  // the first character holds only 2 bits
  return B64[B64.indexOf(o[0])&3]+o.slice(1);}
/* ---------- what each city code is in IFC4 ---------- */
// [class, predefined type, ObjectType when USERDEFINED]
const P=(c,t,o)=>({c,t,o});
function classOf(code,kind,what){
  if(what==='door')return P('IfcDoor','DOOR','Door');if(what==='window')return P('IfcWindow','WINDOW','Window');if(what)return null;
  const wall=kind==='wall';
  switch(code){
    case'OCOL':return P('IfcColumn','COLUMN');
    case'OPIR':return wall?P('IfcWall','USERDEFINED','Pier wall'):P('IfcColumn','USERDEFINED','Pier');
    case'OCAP':return P('IfcBeam','USERDEFINED','Pier cap');
    case'OBEM':return P('IfcBeam','BEAM');
    case'OGRD':return P('IfcBeam','USERDEFINED','Girder');
    case'OPIL':return P('IfcPile','NOTDEFINED');
    case'OFTG':return P('IfcFooting','USERDEFINED','Footing');
    case'OBDK':return P('IfcSlab','USERDEFINED','Bridge deck');
    case'OABT':return wall?P('IfcWall','USERDEFINED','Abutment'):P('IfcBuildingElementProxy','USERDEFINED','Abutment');
    case'OWW':return P('IfcWall','USERDEFINED','Wing wall');
    case'OPRP':return P('IfcWall','PARAPET');
    case'TBW':case'TTW':return P('IfcWall','USERDEFINED','Retaining wall');
    case'BLD':return wall?P('IfcWall','USERDEFINED','Building wall'):P('IfcBuildingElementProxy','USERDEFINED',kind==='solid'?'Building solid':'Building mass');
    default:return P('IfcBuildingElementProxy','USERDEFINED',null);}}
// grey for concrete and structure, a warm tone for buildings, blue glass, brown doors
const TONE={IfcWall:[.72,.72,.70],IfcColumn:[.66,.67,.69],IfcBeam:[.60,.62,.66],IfcSlab:[.70,.70,.68],IfcFooting:[.58,.57,.55],IfcPile:[.55,.55,.55],IfcBuildingElementProxy:[.74,.70,.62],IfcDoor:[.55,.40,.28],IfcWindow:[.55,.75,.90],IfcMember:[.50,.42,.34],IfcCableSegment:[.20,.20,.22],IfcGeographicElement:[.42,.55,.36],IfcDistributionChamberElement:[.35,.35,.38]};
/* ---------- the file ----------
   parts: [{key,name,group,code,codeName,layer,kind,what,cls:{c,t,o} to set the class,v:[[x,y,z] local to the origin],f:[[a,b,c] from 0],props:{name:value}}]
   o: {project,building,key,origin:{E,N,H},crs:{name,desc},latlon:[lat,lon]|null,time:Date,app} */
function write(parts,o){
  const out=[];let id=0;const e=s=>{out.push(`#${++id}=${s};`);return'#'+id;};
  const G=k=>S(guid((o.key||'scan')+'|'+k));
  // units: US survey feet, radians
  const dim=e('IFCDIMENSIONALEXPONENTS(1,0,0,0,0,0,0)'),m=e('IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)'),ftM=e(`IFCMEASUREWITHUNIT(IFCLENGTHMEASURE(${US_FT.toPrecision(15)}),${m})`);
  const ft=e(`IFCCONVERSIONBASEDUNIT(${dim},.LENGTHUNIT.,'FOOT',${ftM})`),usft=e(`IFCCONVERSIONBASEDUNIT(${dim},.LENGTHUNIT.,'US SURVEY FOOT',${ftM})`);
  const ar=e('IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)'),vo=e('IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)'),rad=e('IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)');
  const units=e(`IFCUNITASSIGNMENT((${ft},${ar},${vo},${rad}))`);
  const p0=e('IFCCARTESIANPOINT((0.,0.,0.))'),zd=e('IFCDIRECTION((0.,0.,1.))'),xd=e('IFCDIRECTION((1.,0.,0.))'),ax=e(`IFCAXIS2PLACEMENT3D(${p0},${zd},${xd})`),north=e('IFCDIRECTION((0.,1.))');
  const ctx=e(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,${ax},${north})`),body=e(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,${ctx},$,.MODEL_VIEW.,$)`);
  const O=o.origin,proj=e(`IFCPROJECT(${G('project')},$,${S(o.project)},${S(`CSTP Scan model. Origin at Ramsey County E ${O.E.toFixed(3)}, N ${O.N.toFixed(3)}, elevation ${O.H.toFixed(3)} US survey ft. In Revit 2026 set the Survey Point to these and link with IFC Origin to Survey Point.`)},$,$,$,(${ctx}),${units})`);
  if(o.crs){const crs=e(`IFCPROJECTEDCRS(${S(o.crs.name)},${S(o.crs.desc)},${S(o.crs.datum||'NAD83')},$,${S(o.crs.proj||'Lambert Conformal Conic')},${S(o.crs.zone||'Ramsey County')},${usft})`);
    e(`IFCMAPCONVERSION(${ctx},${crs},${R(O.E)},${R(O.N)},${R(O.H)},1.,0.,$)`);}
  // the site carries its place as latitude and longitude too, so Revit's Location shows it
  const dms=d=>{const s=Math.sign(d)||1,u=Math.round(Math.abs(d)*3600e6),D=Math.floor(u/3600e6),mi=Math.floor(u%3600e6/60e6),se=Math.floor(u%60e6/1e6),mu=u%1e6;return'('+[D,mi,se,mu].map(v=>s*v).join(',')+')';};
  const sPl=e(`IFCLOCALPLACEMENT($,${ax})`),bPl=e(`IFCLOCALPLACEMENT(${sPl},${ax})`),lPl=e(`IFCLOCALPLACEMENT(${bPl},${ax})`);
  const site=e(`IFCSITE(${G('site')},$,'Site',${S(o.crs?'Ramsey County coordinates, US survey feet':'Scan coordinates, no known position')},$,${sPl},$,$,.ELEMENT.,${o.latlon?dms(o.latlon[0]):'$'},${o.latlon?dms(o.latlon[1]):'$'},${R(O.H)},$,$)`);
  const bld=e(`IFCBUILDING(${G('building')},$,${S(o.building)},'Modelled from the scan in CSTP Scan',$,${bPl},$,$,.ELEMENT.,$,$,$)`);
  const lvl=e(`IFCBUILDINGSTOREY(${G('level')},$,'Level 0',${S(`Elevation ${O.H.toFixed(2)} ft`)},$,${lPl},$,$,.ELEMENT.,0.)`);
  e(`IFCRELAGGREGATES(${G('rel-project')},$,$,$,${proj},(${site}))`);e(`IFCRELAGGREGATES(${G('rel-site')},$,$,$,${site},(${bld}))`);e(`IFCRELAGGREGATES(${G('rel-building')},$,$,$,${bld},(${lvl}))`);
  const style={},tone=c=>{if(style[c])return style[c];const t=TONE[c]||[.7,.7,.7],col=e(`IFCCOLOURRGB($,${t.map(R).join(',')})`),sh=e(`IFCSURFACESTYLESHADING(${col},0.)`);return style[c]=e(`IFCSURFACESTYLE(${S(c.replace(/^Ifc/,''))},.BOTH.,(${sh}))`);};
  const els=[],skipped=[],by={},mats={};
  for(const q of parts){const k=q.cls||classOf(q.code,q.kind,q.what);if(!k){skipped.push(q.name);continue;}
    // drop triangles that fold to a line, keep the points they use
    const F=q.f.filter(t=>t[0]!==t[1]&&t[1]!==t[2]&&t[0]!==t[2]);if(!F.length||q.v.length<3){skipped.push(q.name);continue;}
    const used=new Map(),V=[];const ix=i=>{let j=used.get(i);if(j==null){j=V.length+1;used.set(i,j);V.push(q.v[i]);}return j;};const T=F.map(t=>t.map(ix));
    // closed when every edge is shared by exactly two triangles, running opposite ways
    const ed=new Map();for(const t of T)for(let i=0;i<3;i++){const a=t[i],b=t[(i+1)%3],kk=a<b?a+'_'+b:b+'_'+a,s=ed.get(kk)||[0,0];s[a<b?0:1]++;ed.set(kk,s);}const closed=[...ed.values()].every(s=>s[0]===1&&s[1]===1);
    const pl=e(`IFCCARTESIANPOINTLIST3D((${V.map(p=>'('+p.map(x=>R(+x.toFixed(4))).join(',')+')').join(',')}))`);
    const fs=e(`IFCTRIANGULATEDFACESET(${pl},$,${closed?'.T.':'.F.'},(${T.map(t=>'('+t.join(',')+')').join(',')}),$)`);
    e(`IFCSTYLEDITEM(${fs},(${tone(k.c)}),$)`);
    const rep=e(`IFCSHAPEREPRESENTATION(${body},'Body','Tessellation',(${fs}))`),pds=e(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rep}))`),epl=e(`IFCLOCALPLACEMENT(${lPl},${ax})`);
    const ot=S(k.o||q.codeName||q.code),gid=G('part|'+q.key),desc=S(q.group?`${q.group}: ${q.name}`:q.name),tag=S(q.mark||q.code);
    let el;
    if(k.c==='IfcDoor'||k.c==='IfcWindow'){const zs=V.map(p=>p[2]),xs=V.map(p=>p[0]),ys=V.map(p=>p[1]),hgt=Math.max(...zs)-Math.min(...zs),wid=Math.hypot(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));
      el=e(`${k.c.toUpperCase()}(${gid},$,${S(q.name)},${desc},${ot},${epl},${pds},${tag},${R(hgt)},${R(wid)},.${k.t}.,$,$)`);}
    else if(k.c==='IfcPile')el=e(`IFCPILE(${gid},$,${S(q.name)},${desc},${ot},${epl},${pds},${tag},.${k.t}.,$)`);
    else el=e(`${k.c.toUpperCase()}(${gid},$,${S(q.name)},${desc},${ot},${epl},${pds},${tag},.${k.t}.)`);
    els.push(el);by[k.c]=(by[k.c]||0)+1;if(q.material){(mats[q.material]=mats[q.material]||[]).push(el);}
    // the city's data on it
    const pr=[['Code',q.code,'IFCLABEL'],['Code name',q.codeName,'IFCLABEL'],['Layer',q.layer,'IFCLABEL'],['Name',q.name,'IFCLABEL'],['Group',q.group,'IFCLABEL'],...Object.entries(q.props||{}).map(([n,v])=>[n,v,typeof v==='number'?'IFCREAL':'IFCTEXT'])].filter(r=>r[1]!=null&&r[1]!=='');
    const ps=pr.map(([n,v,t])=>e(`IFCPROPERTYSINGLEVALUE(${S(n)},$,${t}(${t==='IFCREAL'?R(v):S(v)}),$)`));
    const pset=e(`IFCPROPERTYSET(${G('pset|'+q.key)},$,'CSTP_Scan',$,(${ps.join(',')}))`);e(`IFCRELDEFINESBYPROPERTIES(${G('relp|'+q.key)},$,$,$,(${el}),${pset})`);}
  // a material named on a part, once for all the parts of that material
  for(const[n,L]of Object.entries(mats)){const mt=e(`IFCMATERIAL(${S(n)},$,$)`);e(`IFCRELASSOCIATESMATERIAL(${G('mat|'+n)},$,$,$,(${L.join(',')}),${mt})`);}
  if(els.length)e(`IFCRELCONTAINEDINSPATIALSTRUCTURE(${G('rel-level')},$,$,$,(${els.join(',')}),${lvl})`);
  const t=o.time||new Date(),ts=t.toISOString().slice(0,19);
  const head=['ISO-10303-21;','HEADER;',"FILE_DESCRIPTION(('ViewDefinition [ReferenceView_V1.2]'),'2;1');",`FILE_NAME(${S(o.file||'model.ifc')},${S(ts)},(''),(''),${S(o.app||'CSTP Scan')},${S(o.app||'CSTP Scan')},'');`,"FILE_SCHEMA(('IFC4'));",'ENDSEC;','DATA;'];
  return{text:head.concat(out,['ENDSEC;','END-ISO-10303-21;']).join('\n')+'\n',count:els.length,by,skipped};}
return{write,guid,classOf};
}
if(typeof module!=='undefined')module.exports=CSTPIfc;
