// node test/ifc.js [out.ifc]   the IFC4 writer on a column, a wall with a door and a solid: classes, closed bodies, origin, map conversion, ids.
// If web-ifc is installed (npm i web-ifc), the file is read back with it too, as a browser IFC viewer would. IfcOpenShell can check it as well:
// python -m ifcopenshell.validate --rules out.ifc
const I=require('../src/ifc.js')(),fs=require('fs');let bad=0;const ck=(n,ok,t='')=>{if(!ok)bad++;console.log((ok?'ok   ':'FAIL ')+n+(t?'  '+t:''));};
const box=(x0,y0,z0,x1,y1,z1)=>({v:[[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]],f:[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]]});
const parts=[{key:'c',name:'Column 1',group:'Bent 1',code:'OCOL',codeName:'Column',layer:'V-BRDG-COLM',kind:'round',...box(-1,-1,0,1,1,10),props:{'Volume (cu ft)':40}},
 {key:'w',name:"Wall 1",group:'Building 1',code:'BLD',codeName:'Building corner',layer:'V-BLDG-OTLN',kind:'wall',...box(0,5,0,30,6,15)},
 {key:'w|door1',name:'Door 1 in Wall 1',code:'BLD',kind:'wall',what:'door',...box(5,5,0,8,6,7)},
 {key:'s',name:'Pier solid 1',code:'OPIR',kind:'solid',...box(10,10,0,14,14,20)},
 {key:'g',name:'Girder 1',code:'OGRD',kind:'rect',...box(0,0,20,40,2,24)},{key:'x',name:'Odd',code:'ZZZ',kind:'mass',...box(0,0,0,1,1,1)}];
const r=I.write(parts,{key:'test',project:'Test',building:'Test',origin:{E:574030,N:162020,H:899},crs:{name:'Ramsey County Coordinate System, US survey feet',desc:'test'},latlon:[44.96,-93.1]}),T=r.text;
if(process.argv[2])fs.writeFileSync(process.argv[2],T);
ck('IFC4 Reference View header',/FILE_SCHEMA\(\('IFC4'\)\)/.test(T)&&/ReferenceView_V1\.2/.test(T));
ck('every part written',r.count===6&&!r.skipped.length,JSON.stringify(r.by));
ck('classes from the city code',['IFCCOLUMN(','IFCWALL(','IFCDOOR(','IFCCOLUMN(','IFCBEAM(','IFCBUILDINGELEMENTPROXY('].every(c=>T.includes(c))&&/IFCBEAM\([^;]*'Girder'[^;]*\.USERDEFINED\.\)/.test(T)&&/IFCCOLUMN\([^;]*'Pier'[^;]*\.USERDEFINED\.\)/.test(T));
ck('closed bodies',(T.match(/IFCTRIANGULATEDFACESET\([^,]*,\$,\.T\./g)||[]).length===6);
ck('US survey foot units, no scale needed',/IFCLENGTHMEASURE\(0\.304800609601219\)/.test(T)&&/'FOOT'/.test(T)&&/'US SURVEY FOOT'/.test(T));
ck('origin in the map conversion',/IFCMAPCONVERSION\(#\d+,#\d+,574030\.,162020\.,899\.,1\.,0\.,\$\)/.test(T));
ck('site latitude and longitude',/IFCSITE\([^;]*\(44,57,36,0\),\(-93,-6,0,0\)/.test(T),(/IFCSITE\([^;]*/.exec(T)||[''])[0].slice(-60));
ck('city code as a property',/IFCPROPERTYSINGLEVALUE\('Code',\$,IFCLABEL\('OCOL'\),\$\)/.test(T)&&/'CSTP_Scan'/.test(T));
const ids=[...T.matchAll(/^#\d+=IFC[A-Z]+\('([0-9A-Za-z_$]{22})'/gm)].map(m=>m[1]);ck('unique 22-character ids',ids.length>20&&new Set(ids).size===ids.length,ids.length+' ids');
ck('same ids on the next export',I.write(parts,{key:'test',project:'Test',building:'Test',origin:{E:574030,N:162020,H:899}}).text.includes(ids[0]));
ck('quotes and accents written as STEP',I.write([{key:'q',name:"Joao's é",code:'OMDL',...box(0,0,0,1,1,1)}],{origin:{E:0,N:0,H:0}}).text.includes("'Joao''s \\X2\\00E9\\X0\\'"));
let W;try{W=require('web-ifc');}catch(e){console.log('skip web-ifc read-back: not installed');}
(async()=>{if(W){const api=new W.IfcAPI();await api.Init();const id=api.OpenModel(new TextEncoder().encode(T));let m=0,t=0;api.StreamAllMeshes(id,x=>{m++;const g=x.geometries;for(let i=0;i<g.size();i++){const pg=api.GetGeometry(id,g.get(i).geometryExpressID);t+=api.GetIndexArray(pg.GetIndexData(),pg.GetIndexDataSize()).length/3;}});ck('web-ifc reads every body',m===6&&t===72,m+' meshes, '+t+' triangles');api.CloseModel(id);}
 console.log(bad?bad+' failed':'all passed');process.exit(bad?1:0);})();
