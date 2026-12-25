// node test/export.js cloud.laz outbase  - writes outbase.csv / .dxf / _2d.dxf / _report.csv
const fs=require('fs'),X=require('../src/export.js')(JSON.parse(fs.readFileSync(__dirname+'/../data/standard.json')));
(async()=>{const a=process.argv[2],r=a==='synthetic'?require('./synthetic.js'):await require('./run.js')(a,{}),b=process.argv[3],o={start:1000,scale:20,numbers:false},g=r.c||{ox:554000,oy:153000};
fs.writeFileSync(b+'.csv',X.csv(r.features,g,o));fs.writeFileSync(b+'_report.csv',X.report(r.features,g,o));let t=Date.now();fs.writeFileSync(b+'.dxf',X.dxf(r.features,r.contours,g,o));console.log('dxf ms',Date.now()-t);fs.writeFileSync(b+'_2d.dxf',X.dxf(r.features,r.contours,g,{...o,flat:true,verts:true,numbers:true}));})();
