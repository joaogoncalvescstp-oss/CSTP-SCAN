// node cad/icons/make.js [sheet.png]   draws the ribbon icons: 16 and 32 px, for the dark and the light theme, at double sharpness
const{chromium}=require('playwright'),fs=require('fs'),path=require('path');
// drawn on a 32 grid: i = ink lines, a = accent lines, F = accent fill, G = ink fill
const P={
panel:'<rect class="i" x="4" y="5" width="24" height="22" rx="2"/><path class="F" d="M5 6h8v20H5z"/><path class="i" d="M13 5v22"/><path class="i" d="M17 20l3-5 3 3 3-6"/>',
open:'<path class="i" d="M3 26V7h9l3 4h12v4M3 26l5-11h22l-5 11z"/><g class="F"><circle cx="13" cy="22" r="1.5"/><circle cx="17" cy="19" r="1.5"/><circle cx="21" cy="22" r="1.5"/></g>',
topo:'<path class="i" d="M3 25c5-1 6-8 11-9s9 3 15-3"/><path class="i" d="M3 18c4-1 5-7 10-8s9 2 16-4"/><path class="a" d="M4 30c6 0 8-6 13-7s7 1 12-2"/><g class="F"><circle cx="14" cy="16" r="2.3"/><circle cx="25" cy="8" r="2.3"/></g>',
fine:'<circle class="i" cx="13" cy="13" r="9"/><path class="a" d="M20 20l8 8"/><g class="F"><circle cx="9.500" cy="11" r="1.500"/><circle cx="13.500" cy="9" r="1.500"/><circle cx="17" cy="12" r="1.500"/><circle cx="12" cy="14.500" r="1.500"/><circle cx="16" cy="16.500" r="1.500"/></g>',
draw:'<path class="i" d="M19 4H6v24h20V11z"/><path class="i" d="M19 4v7h7"/><path class="a" d="M16 13v10M11.5 18.5L16 23l4.500-4.500"/>',
live:'<path class="a" d="M26 13A11 11 0 0 0 6.500 10M6 19a11 11 0 0 0 19.500 3"/><path class="F" d="M5 4v8h8zM27 28v-8h-8z"/><circle class="G" cx="16" cy="16" r="2.500"/>',
surface:'<path class="i" d="M3 22L12 8l9 5 8-4-4 15-12 3zM12 8l1 19M21 13l-8 14M21 13l4 11"/><g class="F"><circle cx="12" cy="8" r="2.300"/><circle cx="21" cy="13" r="2.300"/><circle cx="13" cy="27" r="2.300"/></g>',
restore:'<path class="a" d="M8 12h12a7 7 0 0 1 0 14h-7"/><path class="F" d="M3 12l8-7v14z"/><path class="i" stroke-dasharray="2.500 3" d="M4 26h7"/>',
curb:'<path class="i" d="M3 13h9c3 0 3 2 3 4v5h14"/><path class="i" d="M3 28h26"/><path class="a" d="M21 4v9M16.500 8.500h9"/><circle class="F" cx="21" cy="8.500" r="2"/>',
line:'<path class="a" d="M5 26L12 12l9 7 6-13"/><g class="G"><rect x="2.500" y="23.500" width="5" height="5"/><rect x="9.500" y="9.500" width="5" height="5"/><rect x="18.500" y="16.500" width="5" height="5"/><rect x="24.500" y="3.500" width="5" height="5"/></g>',
point:'<circle class="i" cx="16" cy="16" r="8"/><path class="i" d="M16 3v9M16 20v9M3 16h9M20 16h9"/><circle class="F" cx="16" cy="16" r="3"/>',
measure:'<path class="i" d="M3 21L21 3l8 8-18 18z"/><path class="a" d="M8 16l3 3M12 12l4 4M16 8l3 3"/>',
review:'<path class="i" d="M5 5h15v7M5 5v22h10M9 11h7M9 16h4"/><path class="a" d="M16 23l4 4 9-10"/>',
photo:'<path class="i" d="M3 9h7l2-4h8l2 4h7v18H3z"/><circle class="a" cx="16" cy="17.500" r="5.500"/><circle class="F" cx="16" cy="17.500" r="2"/>',
csv:'<rect class="i" x="4" y="6" width="24" height="20" rx="1.500"/><path class="F" d="M5 7h22v5H5z"/><path class="i" d="M4 12.500h24M4 19h24M12 12.500V26M20 12.500V26"/>',
xml:'<path class="i" d="M11 8L3 16l8 8M21 8l8 8-8 8"/><path class="a" d="M18.500 6l-5 20"/>'};
const T={dark:['#e6ebf2','#ffb934'],light:['#33414f','#c56a00']};
const svg=(k,t,px)=>{const[i,a]=T[t],w=px===16?2.900:2.200;return`<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 32 32"><style>.i,.a{fill:none;stroke:${i};stroke-width:${w};stroke-linejoin:round;stroke-linecap:round}.a{stroke:${a}}.F,.F *{fill:${a};stroke:none}.G,.G *{fill:${i}}</style>${P[k]}</svg>`;};
// Windows takes the drawn size from the picture's own resolution: 192 dpi makes 64 pixels a 32 px icon
const crc=b=>{let c=-1;for(const x of b){c^=x;for(let k=0;k<8;k++)c=c&1?c>>>1^0xedb88320:c>>>1;}return(c^-1)>>>0;},dpi=png=>{const d=Buffer.alloc(21);d.writeUInt32BE(9,0);d.write('pHYs',4);d.writeUInt32BE(7559,8);d.writeUInt32BE(7559,12);d[16]=1;d.writeUInt32BE(crc(d.subarray(4,17)),17);return Buffer.concat([png.subarray(0,33),d,png.subarray(33)]);};
(async()=>{const b=await chromium.launch(),p=await b.newPage({deviceScaleFactor:2});
for(const k in P)for(const t in T)for(const px of[16,32]){await p.setViewportSize({width:px,height:px});await p.setContent(`<!DOCTYPE html><body style="margin:0;background:transparent;line-height:0">${svg(k,t,px)}`);fs.writeFileSync(path.join(__dirname,`${k}_${px}_${t}.png`),dpi(await p.screenshot({omitBackground:true})));}
if(process.argv[2]){// the ribbon as it is laid out in Buttons.cs
  const B=[...fs.readFileSync(path.join(__dirname,'../plugin/Buttons.cs'),'utf8').matchAll(/B\("([^"]*)", "([^"]*)", "([^"]*)", "([^"]*)", (true|false)/g)].map(m=>m.slice(1)),G=[...new Set(B.map(x=>x[0]))],im=(k,px,t)=>`<img width=${px} height=${px} src="data:image/png;base64,${fs.readFileSync(path.join(__dirname,`${k}_${px}_${t}.png`)).toString('base64')}">`;
  const bar=t=>`<div class="${t}"><div class=tab>CSTP Scan</div><div class=r>${G.map(g=>{const L=B.filter(x=>x[0]===g),s=L.filter(x=>x[4]!=='true');return`<div class=g><div class=b>${L.filter(x=>x[4]==='true').map(x=>`<div class=l>${im(x[3],32,t)}<span>${x[2].replace(' ','<br>')}</span></div>`).join('')}${s.length?`<div class=c>${s.map(x=>`<div class=s>${im(x[3],16,t)}<span>${x[2]}</span></div>`).join('')}</div>`:''}</div><div class=n>${g}</div></div>`;}).join('')}</div></div>`;
  await p.setViewportSize({width:900,height:290});await p.setContent(`<style>body{margin:0;font:12px "Segoe UI",Inter,sans-serif}.dark{background:#3b4453;color:#f0f0f0}.light{background:#f4f5f7;color:#222;margin-top:12px}.tab{display:inline-block;padding:5px 14px;background:#0002;margin-left:8px;font-weight:600}.r{display:flex;padding:6px 8px 0}.g{border-right:1px solid #8885;padding:0 10px;display:flex;flex-direction:column}.b{display:flex;gap:12px;height:78px;align-items:flex-start}.l{text-align:center;min-width:52px}.l span{display:block;margin-top:2px;line-height:1.15}.c{display:flex;flex-direction:column;gap:8px;padding-top:2px}.s{display:flex;gap:6px;align-items:center;white-space:nowrap}.n{text-align:center;opacity:.75;padding:3px 0 5px;font-size:11px}</style>${bar('dark')}${bar('light')}`);await p.screenshot({path:process.argv[2]});}
await b.close();})();
