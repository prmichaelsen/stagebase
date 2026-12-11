const { chromium } = require('/home/prmichaelsen/.acp/projects/iris/node_modules/playwright-core');
const fs=require('fs'); const D = __dirname + '/../';
const V = {
 '1-text-ink':   ['Text colour, dots kept clear', `.card .shape{display:none}.card:first-child .shape{display:block;bottom:auto!important;top:-50px;right:-50px!important}.go{color:var(--text)!important}`],
 '2-solid':      ['Solid indigo button', `.go{background:var(--ink1);color:var(--on1)!important;padding:6px 8px 6px 10px}`],
 '3-outline':    ['Outlined button, like Add to calendar', `.go{background:var(--paper);color:var(--text)!important;border:3px solid var(--ink1);padding:4px 6px 4px 10px}`],
 '4-paper-chip': ['Paper chip over the dots', `.go{background:var(--paper);color:var(--ink3)!important;padding:4px 6px 4px 8px;box-shadow:3px 3px 0 var(--mis)}`],
 '5-tint-bar':   ['Tinted bar across the card', `.foot{background:var(--tint);margin:12px -16px -14px!important;padding:10px 16px;position:relative;z-index:1}.go{color:var(--text)!important}`],
 '6-full-btn':   ['Full-width Details button under the actions', `.foot{flex-direction:column;align-items:stretch;gap:10px}.go{order:-1;justify-content:center;border:3px solid var(--ink1);background:var(--ink1);color:var(--on1)!important;padding:8px;font-size:14px!important}.src{justify-content:flex-start}`],
};
(async()=>{const b=await chromium.launch(); const shots=[];
for (const [k,[label,css]] of Object.entries(V)) for (const t of ['light','dark']) {
  const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
  await p.goto('file://'+D+'home-a.html?theme='+t);await p.waitForTimeout(500);
  await p.addStyleTag({content:css}); await p.evaluate(()=>document.querySelector('.ask').remove());
  const f='details-'+k+'-'+t+'.png'; await (await p.$('.card')).screenshot({path:D+f}); shots.push([f,label,t]); await p.close();}
const h=`<html><body style="margin:0;padding:24px;background:#e7e7ee;font:800 18px Archivo,sans-serif"><div style="display:grid;grid-template-columns:repeat(4,390px);gap:20px">${shots.map(([f,l,t],i)=>`<figure style="margin:0"><img src="${f}" style="width:390px"><figcaption>${i%2?'':''}${String.fromCharCode(65+Math.floor(i/2))}: ${l} (${t})</figcaption></figure>`).join('')}</div></body></html>`;
fs.writeFileSync(D+'_d.html',h); const p=await b.newPage({viewport:{width:1700,height:800},deviceScaleFactor:1});
await p.goto('file://'+D+'_d.html');await p.waitForTimeout(600);await p.screenshot({path:D+'sheet-details-link.png',fullPage:true});
fs.unlinkSync(D+'_d.html'); await b.close();})();
