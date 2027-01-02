/* Aerial maps: the county's own photos, or Esri's outside the county, under the points or as the colour of the points.
   Only the corners of the area are sent to the map server, and only when a map is asked for. The colours in the scan are never changed. */
function airTool(){
const CO='https://maps.co.ramsey.mn.us/arcgis/rest/services/OrthoPhotos/',A_={px:null,w:0,h:0,x0:0,y1:0,res:1,name:'',key:'',busy:0,cv:null};
const SRC=[...[2024,2022,2020,2018].map(y=>[String(y),`Ramsey County ${y}`,'ImageServer/exportImage']),...[2017,2015,2011,2009,2008,2006,2003,1991,1985,1974,1953,1940].map(y=>[String(y),`Ramsey County ${y}`,'MapServer/export']),['esri','Esri World Imagery','']];
$('airY').innerHTML=SRC.map(([k,n])=>`<option value="${k}">${n}</option>`).join('');
const say=(t,bad)=>{$('airT').textContent=t;$('airT').classList.toggle('late',!!bad);},where=()=>B&&D?{x0:B.x0-15,y0:B.y0-15,x1:B.x1+15,y1:B.y1+15}:null;
const at=(b,f)=>f((b.x0+b.x1)/2+org.ox,(b.y0+b.y1)/2+org.oy);
const buttons=()=>{const c=$('color').value==='air';$('airL').disabled=!D||A_.busy>0;$('airC').disabled=!D||A_.busy>0;$('airC').setAttribute('aria-pressed',c);$('airR').disabled=!c;$('airB').disabled=!D||A_.busy>0;$('airB').textContent=A_.busy?'Loading map':'Aerial map';$('airB').setAttribute('aria-pressed',!!A_.px&&$('airU').checked);};
const picture=async u=>{const c=new AbortController(),t=setTimeout(()=>c.abort(),45000);try{const r=await fetch(u,{signal:c.signal,credentials:'omit',referrerPolicy:'no-referrer'});if(!r.ok)throw new Error('server');const b=await r.blob();if(!/^image/.test(b.type))throw new Error('server');return await createImageBitmap(b);}finally{clearTimeout(t);}};
/* map metres as web maps use them */
const merc=(E,N)=>{const[la,lo]=LL.surveyToLL(E,N),R=6378137;return[R*lo*Math.PI/180,R*Math.log(Math.tan(Math.PI/4+la*Math.PI/360))];};
async function load(){const b=where();if(!b){say('Open a scan first.',true);return false;}if(!at(b,onEarth)){say('An aerial map needs to know where the scan is, and this one does not say. Set Coordinate system and shift first.',true);return false;}if(!at(b,inCounty))$('airY').value='esri';// the county's photos stop at its edge
  const s=SRC.find(q=>q[0]===$('airY').value)||SRC[0],key=[s[0],b.x0,b.y0,b.x1,b.y1,org.ox,org.oy].join();if(A_.px&&A_.key===key)return true;const my=++A_.busy,d=D;buttons();say('Getting the aerial map');let grain=0;
  try{const W=b.x1-b.x0,H=b.y1-b.y0,res=Math.max(.25,Math.max(W,H)/4000),w=Math.max(2,Math.ceil(W/res)),h=Math.max(2,Math.ceil(H/res)),E0=b.x0+org.ox,N1=b.y1+org.oy,E1=E0+w*res,N0=N1-h*res,c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingQuality='high';
    if(s[2])g.drawImage(await picture(`${CO}Aerial${s[0]}/${s[2]}?bbox=${[E0,N0,E1,N1].map(v=>v.toFixed(3)).join()}&size=${w},${h}&format=jpg&f=image`),0,0,w,h);
    else{// web map tiles over the area, laid down turned and scaled to county feet
      const P=[merc(E0,N1),merc(E1,N1),merc(E0,N0),merc(E1,N0)],x0=Math.min(...P.map(p=>p[0])),x1=Math.max(...P.map(p=>p[0])),y0=Math.min(...P.map(p=>p[1])),y1=Math.max(...P.map(p=>p[1])),R=20037508.342789244;let z=19;while(z>10&&Math.max(x1-x0,y1-y0)*2**z/(2*R)>9)z--;
      const T=2*R/2**z,k=256/T,a0=Math.floor((x0+R)/T),a1=Math.floor((x1+R)/T),b0=Math.floor((R-y1)/T),b1=Math.floor((R-y0)/T),m=document.createElement('canvas');m.width=(a1-a0+1)*256;m.height=(b1-b0+1)*256;const M=m.getContext('2d'),L=[];for(let y=b0;y<=b1;y++)for(let x=a0;x<=a1;x++)L.push([x,y]);
      await Promise.all(Array.from({length:6},async()=>{while(L.length){const[x,y]=L.pop();M.drawImage(await picture(`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`),(x-a0)*256,(y-b0)*256);}}));grain=T/256*Math.cos(LL.surveyToLL(E0,N0)[0]*Math.PI/180)*3937/1200;
      const q=p=>[(p[0]+R-a0*T)*k,(R-p[1]-b0*T)*k],o=q(P[0]),u=q(P[1]),v=q(P[2]),a=(u[0]-o[0])/w,e=(u[1]-o[1])/w,f=(v[0]-o[0])/h,i=(v[1]-o[1])/h,t=a*i-e*f;g.setTransform(i/t,-e/t,-f/t,a/t,(f*o[1]-i*o[0])/t,(e*o[0]-a*o[1])/t);g.drawImage(m,0,0);g.setTransform(1,0,0,1,0,0);}
    if(D!==d||my!==A_.busy)return false;const im=g.getImageData(0,0,w,h);Object.assign(A_,{px:new Uint32Array(im.data.buffer),w,h,x0:b.x0,y1:b.y1,res,name:s[1],key,cv:c});say(`${s[1]}, ${(grain||res)<.26?'3 inches':(grain||res).toFixed(1)+' ft'} to a pixel.${s[2]?'':' Its position can be a few feet off.'}`);return true;}
  catch(e){if(my===A_.busy&&D===d){if(A_.px)$('airY').value=A_.key.split(',')[0];say(navigator.onLine===false?'The aerial map needs the internet, and this computer is offline.':`The map server did not answer for ${s[1]}. Try again, or pick another map.${A_.px?` ${A_.name} is still shown.`:''}`,true);}return false;}
  finally{if(my===A_.busy)A_.busy=0;cloudKey='';buttons();draw();}}
/* the points in the map's colours, and back to their own */
async function colour(){if(await load()){$('color').value='air';$('color').onchange();buttons();return true;}if($('color').value==='air')own();return false;}
function own(){$('color').value=D&&D.rgb?'rgb':'z';$('color').onchange();buttons();}
const before=$('color').onchange;$('color').onchange=()=>{if($('color').value==='air'&&!A_.px&&D){$('color').value=D.rgb?'rgb':'z';colour();}before();buttons();};
$('airL').onclick=async()=>{if(await load()){$('airU').checked=true;buttons();draw();}};$('airU').onchange=async()=>{if($('airU').checked&&!A_.px&&D&&!await load())$('airU').checked=false;buttons();draw();};$('airC').onclick=colour;$('airR').onclick=own;$('airY').onchange=async()=>{if(!A_.px)return;const was=$('color').value==='air';if(await load())draw();else if(was&&!A_.px)own();};
/* the button over the drawing: the map without the points, which would cover it, and back again */
let was=null;const points=()=>{if(was!==null&&$('color').value==='off'){$('color').value=was;$('color').onchange();}was=null;};
async function toggle(){if(!D||A_.busy)return;if(A_.px&&$('airU').checked){$('airU').checked=false;points();buttons();draw();return;}
  if(!await load()){if($('airT').classList.contains('late')){note($('airT').textContent,true);tab('R');}return;}
  $('airU').checked=true;if($('color').value!=='off'){was=$('color').value;$('color').value='off';$('color').onchange();}buttons();draw();note(`${$('airT').textContent} The points are hidden so that you can see it. To lay them over it, pick a colour in the list over the drawing.`);}
$('airB').onclick=()=>toggle().then(()=>cv.focus({preventScroll:true}));
/* the same in perspective: each spot on the screen looks up its place on the map. Coarser while the view moves */
let tc=null;function tilt(g,z){const q=dpr*(moving?2:1),W=Math.ceil(cv.width/q),H=Math.ceil(cv.height/q);if(!tc)tc=document.createElement('canvas');tc.width=W;tc.height=H;const x=tc.getContext('2d'),im=x.createImageData(W,H),u=new Uint32Array(im.data.buffer),k=q/dpr,R=ray(k/2,k/2),X=ray(k*1.5,k/2).d.map((v,i)=>v-R.d[i]),Y=ray(k/2,k*1.5).d.map((v,i)=>v-R.d[i]),h=(z-O.cz)*O.ve-R.o[2],n=NEAR*R.l,{w,h:mh,res,px:P}=A_;
  for(let j=0,o=0;j<H;j++){let a=R.d[0]+Y[0]*j,b=R.d[1]+Y[1]*j,c=R.d[2]+Y[2]*j;for(let i=0;i<W;i++,o++,a+=X[0],b+=X[1],c+=X[2]){const t=h/c;if(!(t>n))continue;const e=(R.o[0]+a*t-A_.x0)/res,f=(A_.y1-R.o[1]-b*t)/res;if(e>=0&&f>=0&&e<w&&f<mh)u[o]=P[(f|0)*w+(e|0)];}}
  x.putImageData(im,0,0);g.save();g.setTransform(1,0,0,1,0,0);g.drawImage(tc,0,0,W*q,H*q);g.restore();}
/* the map on the ground, below the points */
function under(g){if(!A_.px||!$('airU').checked)return;const z=O.on?(zAt((B.x0+B.x1)/2,(B.y0+B.y1)/2)??ranges()[0]):0;if(O.per){tilt(g,z);return;}const W=A_.w*A_.res,H=A_.h*A_.res,o=px(A_.x0,A_.y1,z),a=px(A_.x0+W,A_.y1,z),b=px(A_.x0,A_.y1-H,z);g.save();g.setTransform(dpr*(a[0]-o[0])/A_.w,dpr*(a[1]-o[1])/A_.w,dpr*(b[0]-o[0])/A_.h,dpr*(b[1]-o[1])/A_.h,dpr*o[0],dpr*o[1]);g.drawImage(A_.cv,0,0);g.restore();}
return{state:A_,load,toggle,colour,own,under,buttons,reset(){points();A_.busy=0;Object.assign(A_,{px:null,cv:null,key:'',name:''});say('');buttons();}};
}
