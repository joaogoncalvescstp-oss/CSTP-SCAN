/* The plugin's part between page and engine, for the tests: the plugin's own Engine class (cad/test, built) runs cad/engine/host.js, and the
   files it writes are served to the page as WebView2 does. pick() gives the paths the file window would. */
const{spawn}=require('child_process'),fs=require('fs'),path=require('path');
module.exports=async(cx,dll,dir,send,pick,home=path.resolve(__dirname,'../cad/engine'))=>{fs.mkdirSync(dir,{recursive:true});let rest='',ready=false,p=null;const E={browsed:0,lines:0,dir};
  const run=()=>{p=spawn('dotnet',[dll,'engine',process.execPath,home,path.resolve(dir)],{stdio:['pipe','pipe','inherit']});p.stdout.setEncoding('utf8');p.stdout.on('data',s=>{const L=(rest+s).split('\n');rest=L.pop();for(const l of L){E.lines++;const m=/"m":"up"/.test(l);if(m)E.up=JSON.parse(l);if(ready)send({m:'engine',text:l.trim()});}});};run();
  await cx.route('https://cstp-engine.example/**',r=>{const f=path.join(dir,path.basename(new URL(r.request().url()).pathname));fs.existsSync(f)?r.fulfill({body:fs.readFileSync(f),headers:{'access-control-allow-origin':'*'}}):r.fulfill({status:404,headers:{'access-control-allow-origin':'*'}});});
  await cx.addInitScript(()=>{window.CSTP_ENGINE=true;});
  E.got=m=>{if(m.m==='engine'){p.stdin.write(m.text+'\n');return true;}if(m.m==='browse'){E.browsed++;send({m:'files',hs:pick().map(f=>fs.statSync(f).size+'|'+path.resolve(f))});return true;}if(m.m==='ready'){ready=true;p.stdin.write('hello\n');}return false;};
  // the engine itself, not the stand-in that runs it
  E.pid=()=>{const L=fs.readdirSync('/proc').filter(d=>/^\d+$/.test(d)).find(d=>{try{return fs.readFileSync(`/proc/${d}/stat`,'utf8').split(') ').pop().split(' ')[1]===String(p.pid)&&fs.readFileSync(`/proc/${d}/cmdline`,'utf8').includes('host.js');}catch(_){return false;}});return L&&+L;};
  E.end=()=>new Promise(ok=>{p.on('exit',ok);p.stdin.end();});return E;};
