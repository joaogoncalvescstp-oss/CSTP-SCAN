/* Classes panel: says whether the scan came with classes, recommends making them when it did not, and lists what there is. */
function classTool(){
const T={on:false,made:false,state:'',count:null,left:0},NAMES=CSTPClassify().NAMES,p=$('p_class');
const show=on=>{T.on=on;p.hidden=!on;$('classB').setAttribute('aria-pressed',on);if(on)box();};
const pct=(v,n)=>{const q=100*v/n;return q>=10?q.toFixed(0)+'%':q>=.1?q.toFixed(1)+'%':'under 0.1%';};
const table=()=>{const n=T.count.reduce((a,b)=>a+b,0),L=T.count.map((v,k)=>[v,k]).filter(e=>e[0]).sort((a,b)=>b[0]-a[0]);return`<ul class="clsT">${L.map(([v,k])=>`<li><i style="background:${PAL.cls[k]||'#b0b0b0'}"></i><span>${esc(NAMES[k]||'Class '+k)} <span class="mut">${k}</span></span><b>${pct(v,n)}</b></li>`).join('')}</ul>`;};
function box(){look.box();if(!D||!T.count){p.innerHTML='<h2>Classes</h2><p class="mut">Open a scan first.</p>';return;}
  const none=T.state==='none',part=T.state==='ground',ask=!T.made&&(none||part);
  p.innerHTML=ask?`<h2>${none?'This scan has no classes':'Only the ground has a class'}</h2><p><b>Recommended:</b> classify the points. Each one is named as ground, plants, building, vehicle, pole or sign, fence, or wire.${part?' The ground in the file is kept.':''}</p><p class="mut">It runs on this ${DEV.name}; nothing is sent. Extract topo works without it too.</p><div class="g2"><button class="main" id="clGo">Classify points</button><button id="clNo">Not now</button></div>${part?table():''}`
    :`<h2>${T.made?'Classes made by the app':'Classes in the file'}</h2>${table()}${T.made?`<p class="mut">${T.weak?`${pct(T.weak,1)} of the points are uncertain. `:''}Check before you rely on them: fences and poles are missed most often.</p>`:''}<div class="g2"><button id="clC" ${$('color').value==='c'?'disabled':''}>Colour by class</button><button id="clL">Save as LAS</button></div><p style="margin:8px 0 0">${T.made&&!T.filed?'<button id="clB">Back to what the file had</button>':'<button id="clGo">Classify again from scratch</button>'}</p>`;
  const on=(i,f)=>{if($(i))$(i).onclick=f;};on('clGo',go);on('clNo',()=>show(false));on('clC',()=>{colour();box();});on('clL',save);on('clB',()=>{T.want=false;send({m:'unclass'});});}
const colour=()=>{$('color').value='c';$('color').onchange();};
const save=()=>{if(!D){note('Open the scan first.',true);return;}busy('Writing the LAS file');send({m:'las',wkt:wkt()});};
function go(){if(!D)return;cancel();busy('Starting');T.want=true;send({m:'classify'});}
// a new scan: k is what its classes amount to, kept is true when the page itself opened it again
function loaded(k,kept){Object.assign(T,k);T.want=k.made;look.fresh();const ask=!k.made&&k.state!=='full';$('classB').classList.toggle('on_',ask);if(ask&&!kept)show(true);else if(T.on)box();if(k.made&&kept&&T.back)colour();T.back=false;}
function got(m){busy();D.gen=m.gen;look.fresh();send({m:'hide',L:[]});tilesReset();Object.assign(T,m.k);$('classB').classList.toggle('on_',!T.made&&T.state!=='full');if(T.made){colour();const n=T.count.reduce((a,b)=>a+b,0);note(`Classes made for ${n.toLocaleString()} points in ${Math.max(1,Math.round(m.ms/1000))} s. Classes, over the drawing, lists them and saves a LAS file.`);}show(true);if(ex.state.legend)ex.legend();auto.work();draw();}
/* the county's coordinate system, for the file. Without a known place the file carries none */
function wkt(){const c=[(B.x0+B.x1)/2+org.ox,(B.y0+B.y1)/2+org.oy];if(!onEarth(...c))return'';const f='0.3048006096012192',d=(a,b,s)=>(Math.sign(a)*(Math.abs(a)+b/60+s/3600)).toFixed(12);
  return`COMPD_CS["Ramsey County, US survey feet",PROJCS["NAD_1983_HARN_Adj_MN_Ramsey_Feet",GEOGCS["GCS_NAD_1983_HARN_Adj_MN_Ramsey",DATUM["D_NAD_1983_HARN_Adj_MN_Ramsey",SPHEROID["S_GRS_1980_Adj_MN_Ramsey",6378418.941,298.257222100883]],PRIMEM["Greenwich",0],UNIT["Degree",0.017453292519943295]],PROJECTION["Lambert_Conformal_Conic_2SP"],PARAMETER["latitude_of_origin",${d(44,47,28)}],PARAMETER["central_meridian",${d(-93,23,0)}],PARAMETER["standard_parallel_1",${d(44,53,0)}],PARAMETER["standard_parallel_2",${d(45,8,0)}],PARAMETER["false_easting",500000],PARAMETER["false_northing",100000],UNIT["US survey foot",${f}]],VERT_CS["Height, US survey feet",VERT_DATUM["Not specified",2005],UNIT["US survey foot",${f}]]]`;}
$('classB').onclick=()=>show(!T.on);
// the advice lies over the drawing, so it makes room when a tool is picked. The Classes button stays marked
return{state:T,loaded,got,go,save,wkt,box:()=>{if(T.on)box();},aside(){if(T.on&&!T.made&&T.state!=='full')show(false);},names:NAMES};
}
