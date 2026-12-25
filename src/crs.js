/* Coordinate systems + LAS header reading. Taken unchanged from FBK Checker (builds 136-137) so a
   cloud lands in exactly the same Ramsey County coordinates (US survey ft) in both apps. */
function CSTPCrs(){
'use strict';
const RC={};
(function(){const a=6378418.941,b=6357033.31,D=Math.PI/180;
  const e=Math.sqrt(1-b*b/(a*a));
  const dms=(d,mn,s)=>Math.sign(d)*(Math.abs(d)+mn/60+s/3600);
  const phi1=dms(44,53,0)*D,phi2=dms(45,8,0)*D,lam0=dms(-93,23,0)*D,phi0=dms(44,47,28)*D;
  const mm=p=>Math.cos(p)/Math.sqrt(1-e*e*Math.sin(p)*Math.sin(p));
  const tt=p=>Math.tan(Math.PI/4-p/2)/Math.pow((1-e*Math.sin(p))/(1+e*Math.sin(p)),e/2);
  const n=(Math.log(mm(phi1))-Math.log(mm(phi2)))/(Math.log(tt(phi1))-Math.log(tt(phi2)));
  const F=mm(phi1)/(n*Math.pow(tt(phi1),n)),rho0=a*F*Math.pow(tt(phi0),n);
  Object.assign(RC,{a,e,D,lam0,n,F,rho0,t:tt,FT:0.3048006096012,FE:500000,FN:100000});})();
function surveyToLL(Eft,Nft){const x=(Eft-RC.FE)*RC.FT,y=(Nft-RC.FN)*RC.FT;
  const rp=Math.sign(RC.n)*Math.sqrt(x*x+(RC.rho0-y)*(RC.rho0-y));
  const tp=Math.pow(rp/(RC.a*RC.F),1/RC.n),th=Math.atan2(x,RC.rho0-y);
  const lam=th/RC.n+RC.lam0;let phi=Math.PI/2-2*Math.atan(tp);
  for(let i=0;i<8;i++){const es=RC.e*Math.sin(phi);phi=Math.PI/2-2*Math.atan(tp*Math.pow((1-es)/(1+es),RC.e/2));}
  return [phi/RC.D,lam/RC.D];}
function llToSurvey(la,lo){const phi=la*RC.D,lam=lo*RC.D;
  const rho=RC.a*RC.F*Math.pow(RC.t(phi),RC.n),th=RC.n*(lam-RC.lam0);
  const x=rho*Math.sin(th),y=RC.rho0-rho*Math.cos(th);
  return [RC.FE+x/RC.FT,RC.FN+y/RC.FT];}
const US_FT=1200/3937;                                    // metres per US survey foot
function cEllip(a,invf){const f=invf?1/invf:0,e2=f*(2-f);return{a,f,e:Math.sqrt(e2)};}
const GRS80=cEllip(6378137,298.257222101);
// Transverse Mercator (Krüger series, Karney 2011) — metres, degrees
function makeTM(el,lat0,lon0,k0,FE,FN){
  const n=el.f/(2-el.f),n2=n*n,n3=n2*n,n4=n3*n,A=el.a/(1+n)*(1+n2/4+n4/64),e=el.e,D=Math.PI/180,L0=lon0*D;
  const al=[0,n/2-2*n2/3+5*n3/16+41*n4/180,13*n2/48-3*n3/5+557*n4/1440,61*n3/240-103*n4/140,49561*n4/161280];
  const be=[0,n/2-2*n2/3+37*n3/96-n4/360,n2/48+n3/15-437*n4/1440,17*n3/480-37*n4/840,4397*n4/161280];
  const raw=(lat,lon)=>{const s=Math.sin(lat*D),lam=lon*D-L0,t=Math.sinh(Math.atanh(s)-e*Math.atanh(e*s));
    const xi=Math.atan2(t,Math.cos(lam)),eta=Math.atanh(Math.sin(lam)/Math.sqrt(1+t*t));let x=eta,y=xi;
    for(let j=1;j<=4;j++){x+=al[j]*Math.cos(2*j*xi)*Math.sinh(2*j*eta);y+=al[j]*Math.sin(2*j*xi)*Math.cosh(2*j*eta);}
    return[k0*A*x,k0*A*y];};
  const M0=raw(lat0,lon0)[1];
  return{fwd(lat,lon){const r=raw(lat,lon);return[FE+r[0],FN+r[1]-M0];},
    inv(E,N){const xi=(N-FN+M0)/(k0*A),eta=(E-FE)/(k0*A);let xp=xi,ep=eta;
      for(let j=1;j<=4;j++){xp-=be[j]*Math.sin(2*j*xi)*Math.cosh(2*j*eta);ep-=be[j]*Math.cos(2*j*xi)*Math.sinh(2*j*eta);}
      const tp=Math.sin(xp)/Math.sqrt(Math.sinh(ep)**2+Math.cos(xp)**2),e2=e*e;let t=tp;
      for(let i=0;i<6;i++){const s=Math.sinh(e*Math.atanh(e*t/Math.sqrt(1+t*t))),ti=t*Math.sqrt(1+s*s)-s*Math.sqrt(1+t*t);
        t+=(tp-ti)/Math.sqrt(1+ti*ti)*(1+(1-e2)*t*t)/((1-e2)*Math.sqrt(1+t*t));}
      return[Math.atan(t)/D,(L0+Math.atan2(Math.sinh(ep),Math.cos(xp)))/D];}};}
// Lambert Conformal Conic (2SP, or 1SP with k0) — metres, degrees
function makeLCC(el,lat1,lat2,lat0,lon0,FE,FN,k0){
  const D=Math.PI/180,e=el.e,m=p=>Math.cos(p)/Math.sqrt(1-e*e*Math.sin(p)**2),
    t=p=>Math.tan(Math.PI/4-p/2)/Math.pow((1-e*Math.sin(p))/(1+e*Math.sin(p)),e/2);
  const p1=lat1*D,p2=lat2*D,L0=lon0*D;
  const n=Math.abs(p1-p2)<1e-10?Math.sin(p1):(Math.log(m(p1))-Math.log(m(p2)))/(Math.log(t(p1))-Math.log(t(p2)));
  const aF=el.a*m(p1)/(n*Math.pow(t(p1),n))*(k0||1),r0=aF*Math.pow(t(lat0*D),n);
  return{fwd(lat,lon){const r=aF*Math.pow(t(lat*D),n),th=n*(lon*D-L0);return[FE+r*Math.sin(th),FN+r0-r*Math.cos(th)];},
    inv(E,N){const x=E-FE,y=r0-(N-FN),sg=Math.sign(n),r=sg*Math.hypot(x,y),th=Math.atan2(sg*x,sg*y),tp=Math.pow(r/aF,1/n);
      let phi=Math.PI/2-2*Math.atan(tp);for(let i=0;i<10;i++){const es=e*Math.sin(phi);phi=Math.PI/2-2*Math.atan(tp*Math.pow((1-es)/(1+es),e/2));}
      return[phi/D,(th/n+L0)/D];}};}
const utmProj=(z,el)=>makeTM(el||GRS80,0,-183+6*z,0.9996,500000,0);
function wktBlock(s,key){const i=s.search(new RegExp('\\b'+key+'\\[','i'));if(i<0)return null;let d=0;
  for(let j=s.indexOf('[',i);j<s.length;j++){if(s[j]==='[')d++;else if(s[j]===']'&&!--d)return s.slice(i,j+1);}return null;}
const wktUnit=s=>{const m=s&&/UNIT\["[^"]*",\s*([-\d.eE+]+)/i.exec(s);return m?+m[1]:null;};
// WKT2 (PROJCRS … CONVERSION[METHOD, PARAMETER[name,value,UNIT]]), as written by newer PDAL/laspy
function crsFromWKT2(s){const pc=wktBlock(s,'PROJCRS');if(!pc)return null;
  const name=(/PROJCRS\["([^"]*)"/i.exec(pc)||[])[1]||'projected';
  const bg=wktBlock(pc,'BASEGEOGCRS')||wktBlock(pc,'BASEGEODCRS')||'',cv=wktBlock(pc,'CONVERSION')||'';
  const sp=/(?:ELLIPSOID|SPHEROID)\["[^"]*",\s*([-\d.eE+]+),\s*([-\d.eE+]+)/i.exec(bg);const el=sp?cEllip(+sp[1],+sp[2]):GRS80;
  const lu=t=>{const m=t&&/LENGTHUNIT\["[^"]*",\s*([-\d.eE+]+)/i.exec(t);return m?+m[1]:null;};
  const hU=lu(pc.replace(bg,'').replace(cv,''))||1,vc=wktBlock(s,'VERTCRS'),vU=(vc&&lu(vc))||hU;
  const P={};cv.replace(/PARAMETER\["([^"]+)",\s*([-\d.eE+]+)\s*(?:,\s*(LENGTHUNIT|ANGLEUNIT|SCALEUNIT)\["[^"]*",\s*([-\d.eE+]+))?/gi,(_,k,v,ut,uf)=>{
    let x=+v;if(/LENGTH/i.test(ut||''))x*=+uf;else if(/ANGLE/i.test(ut||''))x*=+uf*180/Math.PI;P[k.toLowerCase().replace(/[\s-]+/g,'_')]=x;return'';});
  const g=(...ks)=>{for(const k of ks)if(P[k]!=null)return P[k];return null;};
  const meth=(/METHOD\["([^"]+)"/i.exec(cv)||[])[1]||'';let proj=null;
  const FE=g('false_easting','easting_at_false_origin')||0,FN=g('false_northing','northing_at_false_origin')||0,
    lat0=g('latitude_of_natural_origin','latitude_of_false_origin')||0,lon0=g('longitude_of_natural_origin','longitude_of_false_origin')||0,
    k=g('scale_factor_at_natural_origin')||1,s1=g('latitude_of_1st_standard_parallel'),s2=g('latitude_of_2nd_standard_parallel');
  if(/transverse\s*mercator/i.test(meth))proj=makeTM(el,lat0,lon0,k,FE,FN);
  else if(/lambert\s*conic\s*conformal|lambert_conformal_conic/i.test(meth))proj=s1!=null?makeLCC(el,s1,s2!=null?s2:s1,lat0,lon0,FE,FN,1):makeLCC(el,lat0,lat0,lat0,lon0,FE,FN,k);
  if(!proj)return{name,unsupported:meth||'unknown method'};
  return{name,proj,hU,vU,src:'WKT2'};}
function crsFromWKT(s){const pc=wktBlock(s,'PROJCS');if(!pc)return crsFromWKT2(s);
  const name=(/PROJCS\["([^"]*)"/i.exec(pc)||[])[1]||'projected';const gc=wktBlock(pc,'GEOGCS')||'';
  const sp=/SPHEROID\["[^"]*",\s*([-\d.eE+]+),\s*([-\d.eE+]+)/i.exec(gc);const el=sp?cEllip(+sp[1],+sp[2]):GRS80;
  const hU=wktUnit(pc.replace(gc,''))||1,vc=wktBlock(s,'VERT_CS'),vU=(vc&&wktUnit(vc))||hU;
  const P={};pc.replace(/PARAMETER\["([^"]+)",\s*([-\d.eE+]+)\]/gi,(_,k,v)=>{P[k.toLowerCase().replace(/[\s-]+/g,'_')]=+v;return'';});
  const g=(...ks)=>{for(const k of ks)if(P[k]!=null)return P[k];return null;};
  const FE=(g('false_easting')||0)*hU,FN=(g('false_northing')||0)*hU,lon0=g('central_meridian','longitude_of_origin','longitude_of_center')||0,
    lat0=g('latitude_of_origin','latitude_of_center')||0,k=g('scale_factor')||1,s1=g('standard_parallel_1'),s2=g('standard_parallel_2');
  const pj=(/PROJECTION\["([^"]+)"/i.exec(pc)||[])[1]||'';let proj=null;
  if(/transverse_mercator/i.test(pj))proj=makeTM(el,lat0,lon0,k,FE,FN);
  else if(/lambert_conformal_conic/i.test(pj))proj=s1!=null?makeLCC(el,s1,s2!=null?s2:s1,lat0,lon0,FE,FN,s2!=null?1:k):makeLCC(el,lat0,lat0,lat0,lon0,FE,FN,k);
  if(!proj)return{name,unsupported:pj||'unknown projection'};
  return{name,proj,hU,vU,src:'WKT'};}
// GeoTIFF keys → the UTM systems (the common case for MN lidar); anything else needs WKT
function crsFromGeoKeys(keys){const code=keys[3072],lu={9001:1,9002:0.3048,9003:US_FT},hU=lu[keys[3076]]||1,vU=lu[keys[4099]]||hU;
  if(!code||code===32767)return null;let z=null,datum='NAD83';
  if(code>=26901&&code<=26923)z=code-26900;else if(code>=6330&&code<=6348){z=code-6329;datum='NAD83(2011)';}
  else if(code>=3740&&code<=3751){z=code-3730;datum='NAD83(HARN)';}else if(code>=32601&&code<=32660){z=code-32600;datum='WGS 84';}
  if(!z)return{name:'EPSG:'+code,unsupported:'EPSG '+code};
  return{name:`${datum} / UTM zone ${z}N (EPSG:${code})`,proj:utmProj(z),hU,vU,src:'GeoTIFF keys'};}
function lasCRS(buf,hdrSize,nVlr,vMaj,vMin){const dv=new DataView(buf),recs=[],str=(o,n)=>{let s='';for(let i=0;i<n;i++){const c=dv.getUint8(o+i);if(!c)break;s+=String.fromCharCode(c);}return s;};
  let off=hdrSize;for(let k=0;k<nVlr&&off+54<=buf.byteLength;k++){const len=dv.getUint16(off+20,true);recs.push({uid:str(off+2,16),rid:dv.getUint16(off+18,true),o:off+54,len});off+=54+len;}
  if(vMaj===1&&vMin>=4&&hdrSize>=247){let eo=Number(dv.getBigUint64(235,true));const ne=dv.getUint32(243,true);
    for(let k=0;k<ne&&eo>0&&eo+60<=buf.byteLength;k++){const len=Number(dv.getBigUint64(eo+20,true));recs.push({uid:str(eo+2,16),rid:dv.getUint16(eo+18,true),o:eo+60,len});eo+=60+len;}}
  const pr=recs.filter(r=>/LASF_Projection/i.test(r.uid)&&r.o+r.len<=buf.byteLength);let found=null;
  const w=pr.find(r=>r.rid===2112);
  if(w){found=crsFromWKT(new TextDecoder().decode(new Uint8Array(buf,w.o,w.len)).replace(/\0+$/,''));}
  if(!found||found.unsupported){const g=pr.find(r=>r.rid===34735);
    if(g){const keys={},n=dv.getUint16(g.o+6,true);for(let i=0;i<n;i++){const b=g.o+8+i*8;if(dv.getUint16(b+2,true)===0)keys[dv.getUint16(b,true)]=dv.getUint16(b+6,true);}
      const k=crsFromGeoKeys(keys);if(k&&(!found||!k.unsupported))found=k;}}
  return found;}
function lasHeader(buf){
  const dv=new DataView(buf);
  if(buf.byteLength<227||String.fromCharCode(dv.getUint8(0),dv.getUint8(1),dv.getUint8(2),dv.getUint8(3))!=='LASF')throw new Error('not a LAS/LAZ file (no LASF signature)');
  const vMaj=dv.getUint8(24),vMin=dv.getUint8(25),hdrSize=dv.getUint16(94,true),dataOff=dv.getUint32(96,true),nVlr=dv.getUint32(100,true);
  const fmtByte=dv.getUint8(104),recLen=dv.getUint16(105,true);
  let count=dv.getUint32(107,true);
  if(vMaj===1&&vMin>=4&&hdrSize>=375){const c64=Number(dv.getBigUint64(247,true));if(c64>0)count=c64;}
  const sc=[dv.getFloat64(131,true),dv.getFloat64(139,true),dv.getFloat64(147,true)];
  const of=[dv.getFloat64(155,true),dv.getFloat64(163,true),dv.getFloat64(171,true)];
  const mx={maxX:dv.getFloat64(179,true),minX:dv.getFloat64(187,true),maxY:dv.getFloat64(195,true),minY:dv.getFloat64(203,true),maxZ:dv.getFloat64(211,true),minZ:dv.getFloat64(219,true)};
  let sys='';for(let i=26;i<58;i++){const c=dv.getUint8(i);if(!c)break;sys+=String.fromCharCode(c);}
  let gen='';for(let i=58;i<90;i++){const c=dv.getUint8(i);if(!c)break;gen+=String.fromCharCode(c);}
  // a LASzip VLR (user id "laszip encoded") or the high bits of the format byte mark a compressed file
  let laszipVlr=false,off=hdrSize;
  for(let k=0;k<nVlr&&off+54<=buf.byteLength;k++){let uid='';for(let i=2;i<18;i++){const c=dv.getUint8(off+i);if(!c)break;uid+=String.fromCharCode(c);}
    if(/laszip encoded/i.test(uid))laszipVlr=true;off+=54+dv.getUint16(off+20,true);}
  let crs=null;try{crs=lasCRS(buf,hdrSize,nVlr,vMaj,vMin);}catch(err){crs=null;}
  return{version:vMaj+'.'+vMin,hdrSize,dataOff,fmt:fmtByte&0x3f,compressed:!!(fmtByte&0xc0)||laszipVlr,recLen,count,sc,of,mx,sys,gen,crs};}
// byte offsets inside one (uncompressed) point record for the fields we use
function lasLayout(fmt){const ext=fmt>=6;
  const rgb={2:20,3:28,5:28,7:30,8:30,10:30}[fmt];
  return{cls:ext?16:15,clsMask:ext?0xff:0x1f,rgb:rgb==null?-1:rgb};}
return{US_FT,RC,surveyToLL,llToSurvey,utmProj,lasHeader,lasLayout,crsFromWKT};
}
if(typeof module!=='undefined')module.exports=CSTPCrs;
