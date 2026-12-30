/* The Look palette: how the points are drawn. It changes the picture, and what is hidden by class is not snapped to; the topo uses every point. */
function pointLook(){
const DEF={size:1,edge:0,bright:0,contrast:0,band:0,z0:null,z1:null,hide:[]},K_={...DEF},p=$('p_look'),KEEP=['size','edge','bright','contrast','band'];let on=false,table=null;
try{const s=JSON.parse(localStorage.getItem('cstp-look'))||{};for(const k of KEEP)if(isFinite(s[k])&&s[k]!=null)K_[k]=+s[k];}catch(_){}
const SETS={plain:['Plain',{}],shape:['Clear shapes',{size:1.2,edge:60,contrast:10}],solid:['Solid',{size:2,edge:45}],fine:['Fine points',{size:.5,contrast:15}]};
const keep=()=>{try{localStorage.setItem('cstp-look',JSON.stringify(Object.fromEntries(KEEP.map(k=>[k,K_[k]]))));}catch(_){}};
const apply=()=>{table=null;keep();cloudKey='';if(ex.state.legend)ex.legend();mark();draw();};
const mark=()=>$('lookB').classList.toggle('on_',KEEP.some(k=>K_[k]!==DEF[k])||K_.z0!=null||K_.z1!=null||K_.hide.length>0);
const tell=()=>{clearTimeout(tell.t);tell.t=setTimeout(()=>send({m:'hide',L:K_.hide}),40);sn.clear();};
const slide=(k,t,a,b,s,say)=>`<div class="row" style="margin:3px 0"><label for="lk_${k}">${t}</label><b id="lv_${k}" style="text-align:right;font-weight:600">${say(K_[k])}</b></div><input id="lk_${k}" type="range" min="${a}" max="${b}" step="${s}" value="${K_[k]}">`,SAY={size:v=>'×'+v,edge:v=>v?v+'%':'off',bright:v=>(v>0?'+':'')+v,contrast:v=>(v>0?'+':'')+v};
const same=o=>KEEP.every(k=>K_[k]===({...DEF,...o})[k]);
function box(){if(!on)return;const col=$('color'),T=ct.state.count,C=T?T.map((n,k)=>[n,k]).filter(e=>e[0]).sort((a,b)=>b[0]-a[0]):[],r=D?ranges():[0,1],st=Math.max(.1,Math.round((r[1]-r[0])/200*10)/10),zs=(k,t,v)=>`<div class="row" style="margin:3px 0"><label for="lk_${k}">${t}</label><b id="lv_${k}" style="text-align:right;font-weight:600">${v.toFixed(1)}</b></div><input id="lk_${k}" type="range" min="${r[0].toFixed(2)}" max="${r[1].toFixed(2)}" step="${st}" value="${v}">`;
  p.innerHTML=`<h2>Look of the points</h2><div class="g2" style="gap:6px;margin-bottom:8px">${Object.entries(SETS).map(([k,[t,o]])=>`<button data-set="${k}" aria-pressed="${same(o)}">${t}</button>`).join('')}</div>
<label class="mut">Colour by<select id="lk_c">${[...col.options].map(o=>`<option value="${o.value}" ${o.disabled?'disabled':''} ${o.value===col.value?'selected':''}>${o.textContent}</option>`).join('')}</select></label>
${slide('size','Point size',.5,3,.1,SAY.size)}${slide('edge','Darken edges',0,100,5,SAY.edge)}${slide('bright','Brightness',-50,50,5,SAY.bright)}${slide('contrast','Contrast',-50,50,5,SAY.contrast)}
${col.value==='z'&&D?`<h2 style="margin-top:12px">Elevation colours</h2>${zs('z0','Blue at, ft',K_.z0??r[0])}${zs('z1','Red at, ft',K_.z1??r[1])}<div class="row"><label for="lk_band">Repeat the colours</label><select id="lk_band">${[[0,'no'],[1,'1 ft'],[2,'2 ft'],[5,'5 ft'],[10,'10 ft']].map(([v,t])=>`<option value="${v}" ${v===K_.band?'selected':''}>${t}</option>`).join('')}</select></div>`:''}
${C.length>1?`<h2 style="margin-top:12px">Show these classes</h2>${C.map(([,k])=>`<label class="chk" style="margin:4px 0"><input type="checkbox" data-k="${k}" ${K_.hide.includes(k)?'':'checked'}><i style="width:12px;height:12px;border-radius:3px;background:${PAL.cls[k]||'#b0b0b0'}"></i>${esc(ct.names[k]||'Class '+k)}</label>`).join('')}<p class="mut">Hidden points are not snapped to either.</p>`:D?'<p class="mut" style="margin-top:8px">With classes, single kinds such as plants or vehicles can be hidden here. <b>Classes</b> makes them.</p>':''}
<button id="lk_r" style="margin-top:6px">Reset the look</button>`;
  p.querySelectorAll('[data-set]').forEach(b=>b.onclick=()=>{for(const k of KEEP)if(k!=='band')K_[k]=({...DEF,...SETS[b.dataset.set][1]})[k];apply();box();});
  $('lk_c').onchange=e=>{col.value=e.target.value;col.onchange();box();};
  for(const k of['size','edge','bright','contrast'])$('lk_'+k).oninput=e=>{K_[k]=+e.target.value;$('lv_'+k).textContent=SAY[k](K_[k]);p.querySelectorAll('[data-set]').forEach(b=>b.setAttribute('aria-pressed',same(SETS[b.dataset.set][1])));apply();};
  if($('lk_z0')){const z=(k,v)=>{let a=K_.z0??r[0],b=K_.z1??r[1];if(k)b=Math.max(v,a+st);else a=Math.min(v,b-st);K_.z0=a<=r[0]+st/2?null:a;K_.z1=b>=r[1]-st/2?null:b;$('lk_z0').value=a;$('lk_z1').value=b;$('lv_z0').textContent=a.toFixed(1);$('lv_z1').textContent=b.toFixed(1);apply();};$('lk_z0').oninput=e=>z(0,+e.target.value);$('lk_z1').oninput=e=>z(1,+e.target.value);$('lk_band').onchange=e=>{K_.band=+e.target.value;apply();};}
  p.querySelectorAll('[data-k]').forEach(b=>b.onchange=()=>{const k=+b.dataset.k;K_.hide=b.checked?K_.hide.filter(v=>v!==k):[...K_.hide,k];tell();apply();});
  $('lk_r').onclick=()=>{const h=K_.hide.length;Object.assign(K_,DEF,{hide:[]});if(h)tell();apply();box();};}
$('lookB').onclick=()=>{on=!on;p.hidden=!on;$('lookB').setAttribute('aria-pressed',on);box();};$('color').addEventListener('change',()=>box());
/* where an elevation falls in the colours, 0 to 255 */
function scale(lo,hi){const a=K_.z0??lo,b=Math.max(a+.1,K_.z1??hi),w=K_.band;if(w)return z=>{const t=(((z-a)/w)%2+2)%2;return(t>1?2-t:t)*255;};const k=255/(b-a);return z=>(z-a)*k;}
/* brightness, contrast, and a shadow where something nearer stands on one side. A flat surface has none, however it slopes. px: pixels per foot */
function finish(u,z,W,H,px){const e=K_.edge/100;if(!e&&!K_.bright&&!K_.contrast)return;if(!table){table=new Uint8ClampedArray(256);const c=K_.contrast>=0?1+K_.contrast/40:1+K_.contrast/70;for(let i=0;i<256;i++)table[i]=(i-128)*c+128+K_.bright*1.6;}
  const T=table,d=Math.max(1,Math.round(dpr*1.4)),k=px*.12*e/d,N=-1e8;for(let j=0,o=0;j<H;j++)for(let i=0;i<W;i++,o++){const c=u[o];if(!c)continue;let s=1;if(e&&i>=d&&j>=d&&i<W-d&&j<H-d){const v=z[o],a=z[o-d],b=z[o+d],f=z[o-d*W],g=z[o+d*W];let q=0;if(a>N&&b>N)q+=Math.max(0,(a+b)/2-v);if(f>N&&g>N)q+=Math.max(0,(f+g)/2-v);q*=k;if(q>.02)s=1-Math.min(.85*e+.1,q);}
    u[o]=(255<<24|T[c>>16&255]*s<<16|T[c>>8&255]*s<<8|T[c&255]*s)>>>0;}}
return{state:K_,scale,finish,box,hidden(){if(!K_.hide.length)return null;const h=new Uint8Array(256);for(const k of K_.hide)h[k]=1;return h;},fresh(){K_.z0=K_.z1=null;K_.hide=[];mark();box();},mark};
}
