const { chromium } = require('/home/prmichaelsen/.acp/projects/iris/node_modules/playwright-core');
const D=__dirname+'/../';const fs=require('fs');
(async()=>{const b=await chromium.launch();const shots=[];
for(const f of ['1-sheet-wrong','1-sheet-suggest','1-sheet-sent','2-inline-wrong'])for(const t of ['light','dark']){const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
await p.goto('file://'+D+f+'.html?theme='+t);await p.waitForTimeout(600);const w=await p.evaluate(()=>document.documentElement.scrollWidth);if(w>390)console.log('OVERFLOW',f,t,w);
await p.screenshot({path:D+`${f}-${t}.png`,fullPage:f.startsWith('2')});shots.push(`${f}-${t}.png`);await p.close();}
fs.writeFileSync(D+'_s.html',`<html><body style="margin:0;padding:20px;background:#e7e7ee;font:800 15px Archivo,sans-serif;display:grid;grid-template-columns:repeat(4,390px);gap:16px;align-items:start">${shots.filter(s=>s.includes('light')).concat(shots.filter(s=>s.includes('dark'))).map(s=>`<figure style="margin:0"><img src="${s}" width="390"><figcaption>${s.replace('.png','').toUpperCase()}</figcaption></figure>`).join('')}</body></html>`);
const p=await b.newPage({viewport:{width:1700,height:900}});await p.goto('file://'+D+'_s.html');await p.waitForTimeout(600);await p.screenshot({path:D+'sheet.png',fullPage:true});fs.unlinkSync(D+'_s.html');await b.close();})();
