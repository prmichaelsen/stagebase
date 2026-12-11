const { chromium } = require('/home/prmichaelsen/.acp/projects/iris/node_modules/playwright-core');
const D=__dirname+'/../';const fs=require('fs');
(async()=>{const b=await chromium.launch();const shots=[];
for(const f of require('./build.cjs'))for(const t of ['light','dark']){const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
await p.goto('file://'+D+f+'.html?theme='+t);await p.waitForTimeout(600);const w=await p.evaluate(()=>document.documentElement.scrollWidth);if(w>390)console.log('OVERFLOW',f,t,w);
await p.screenshot({path:D+`${f}-${t}.png`,fullPage:/^[57]/.test(f)&&f!=='5e-skip-one'&&f!=='7g-do-better-modal'});shots.push(`${f}-${t}.png`);await p.close();}
for(const[name,pre,n]of[['sheet',/^([1-4]b?|6|14)-/,7],['list',/^7[b-g]?-/,7],['cadence',/^5[b-e]?-/,5],['checkin',/^(8|9|1[0-3])-/,6]]){const ss=shots.filter(s=>pre.test(s));
fs.writeFileSync(D+'_s.html',`<html><body style="margin:0;padding:20px;background:#e7e7ee;font:800 15px Archivo,sans-serif;display:grid;grid-template-columns:repeat(${n},390px);gap:16px;align-items:start">${ss.filter(s=>s.includes('light')).concat(ss.filter(s=>s.includes('dark'))).map(s=>`<figure style="margin:0"><img src="${s}" width="390"><figcaption>${s.replace('.png','').toUpperCase()}</figcaption></figure>`).join('')}</body></html>`);
const p=await b.newPage({viewport:{width:1700,height:900}});await p.goto('file://'+D+'_s.html');await p.waitForTimeout(600);await p.screenshot({path:D+name+'.png',fullPage:true});await p.close();fs.unlinkSync(D+'_s.html');}await b.close();})();
