/* Google Street View in its own tab, at a spot in the scan and facing the same way.
   One link is opened, and only on a click. It holds the latitude, longitude and direction, and nothing from the scan. */
function streetTool(){
const S_={url:'',text:'',bad:false},FT=100;
const known=(E,N)=>E>380000&&E<720000&&N>60000&&N<300000,rad=Math.PI/180;
const say=(t,bad)=>{S_.text=t;S_.bad=!!bad;if(tool==='street')hintUp();};
/* x, y on the drawing; az is the way to look, counterclockwise from grid east, or null; el up from level; fov across */
function link(x,y,az,el=0,fov=90){const E=x+org.ox,N=y+org.oy;if(!known(E,N))return null;const[la,lo]=LL.surveyToLL(E,N);let u=`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${la.toFixed(7)}%2C${lo.toFixed(7)}`;
  if(az!=null){// grid north is not true north, so the direction is taken from a second spot ahead
    const[lb,lp]=LL.surveyToLL(E+Math.cos(az)*FT,N+Math.sin(az)*FT),h=Math.atan2((lp-lo)*Math.cos(la*rad),lb-la)/rad;
    u+=`&heading=${(((h%360)+360)%360).toFixed(1)}&pitch=${Math.max(-90,Math.min(90,el/rad)).toFixed(1)}&fov=${Math.round(Math.max(10,Math.min(100,fov)))}`;}
  return u;}
const FAR='Street View needs Ramsey County coordinates, and this scan is somewhere else. Set Position and size first.';
function open(x,y,az,el,fov){const u=link(x,y,az,el,fov);if(!u){S_.url='';say(FAR,true);return false;}S_.url=u;const a=document.createElement('a');a.href=u;a.target='_blank';a.rel='noopener noreferrer';a.click();say('Street View opened in a new tab.');return true;}
/* a click on the map: in 3D one is enough, because the view has a direction. In plan the second click says where to look */
function click(x,y){const p={x,y,z:zAt(x,y)??0,t:[]};if(O.on){draft={v:[p]};open(x,y,O.az+Math.PI/2);draw();return;}
  if(!draft||draft.v.length>1){draft={v:[p]};S_.url='';say('');}
  else{const a=draft.v[0],d=hyp(x-a.x,y-a.y);draft.v.push(p);open(a.x,a.y,d*sc()<6?null:Math.atan2(y-a.y,x-a.x));}draw();}
function bar(h){const one=draft&&draft.v.length===1&&!S_.url;h.innerHTML=`<span role="status" class="${S_.bad?'late':''}">${S_.text||(one?'Now click what you want to look at. Click the same spot again to leave the direction to Google.':O.on?'Click where to stand. Street View faces the way this view does.':'Click where to stand.')}</span>${S_.url?`<a id="svA" href="${esc(S_.url)}" target="_blank" rel="noopener noreferrer" style="color:#7cc0f5">Open it again</a>`:''}<button id="hx">Done</button>`;$('hx').onclick=cancel;}
return{state:S_,link,open,click,bar,FAR,reset(){S_.url='';S_.text='';S_.bad=false;},ok:()=>!!B&&known((B.x0+B.x1)/2+org.ox,(B.y0+B.y1)/2+org.oy)};
}
