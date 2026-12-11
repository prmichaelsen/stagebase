const { chromium } = require('/home/prmichaelsen/.acp/projects/iris/node_modules/playwright-core');
const D=__dirname+'/../';const fs=require('fs');
(async()=>{const b=await chromium.launch();const shots=[];
for(const f of ['chips-1','chips-2','chips-1-thinking'])for(const t of ['light','dark']){const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
await p.goto('file://'+D+f+'.html?theme='+t);await p.waitForTimeout(700);const w=await p.evaluate(()=>document.documentElement.scrollWidth);if(w>390)console.log('OVERFLOW',f,t,w);
if(f.includes('thinking'))await p.evaluate(()=>{const m=document.querySelector('.msgs');m.scrollTop=m.scrollHeight});
await p.screenshot({path:D+`${f}-${t}.png`});shots.push(`${f}-${t}.png`);await p.close();}
const lab={'chips-1':'1: PAPER CHIPS','chips-2':'2: MINI EVENT CARDS','chips-1-thinking':'THINKING DOTS (ANIMATED)'};
fs.writeFileSync(D+'_s.html',`<html><body style="margin:0;padding:20px;background:#e7e7ee;font:800 16px Archivo,sans-serif;display:grid;grid-template-columns:repeat(6,390px);gap:16px">${shots.map(s=>`<figure style="margin:0"><img src="${s}" width="390"><figcaption>${lab[s.replace(/-(light|dark).png/,'')]} ${s.includes('dark')?'DARK':''}</figcaption></figure>`).join('')}</body></html>`);
const p=await b.newPage({viewport:{width:2480,height:900}});await p.goto('file://'+D+'_s.html');await p.waitForTimeout(600);await p.screenshot({path:D+'sheet.png',fullPage:true});fs.unlinkSync(D+'_s.html');await b.close();})();
