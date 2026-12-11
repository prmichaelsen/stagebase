// `node shoot.cjs --bg` captures live stagebase.app backgrounds into ../bg/ (home on Sun Dec 13, Pho Cao event page).
// `node shoot.cjs` builds the mocks, screenshots each in light and dark, checks horizontal overflow, and writes sheet.png.
const { chromium } = require('/home/prmichaelsen/.acp/projects/iris/node_modules/playwright-core');
const D=__dirname+'/../';const fs=require('fs');
const VP={phone:{width:390,height:844}};const vp=f=>VP[f.split('-')[0]]||{width:1280,height:800};
(async()=>{const b=await chromium.launch();
if(process.argv.includes('--bg')){fs.mkdirSync(D+'bg',{recursive:true});
 for(const t of ['light','dark'])for(const[name,url,size,sun,noAsk]of[['home','/',{width:1280,height:800},1,0],['home900','/',{width:900,height:800},1,1],['phone-home','/',{width:390,height:844},1,0],['event','/e/s_phocao_su',{width:1280,height:800},0,0]]){
  const p=await b.newPage({viewport:size,colorScheme:t});await p.goto('https://stagebase.app'+url,{waitUntil:'networkidle'});
  if(sun){await p.locator('.day',{hasText:'13'}).first().click();await p.waitForTimeout(800);}
  if(noAsk)await p.addStyleTag({content:'.ask{display:none!important}'});
  await p.waitForTimeout(600);await p.screenshot({path:D+`bg/${name}-${t}.png`});await p.close();}
 await b.close();return;}
const shots=[];
for(const f of require('./build.cjs'))for(const t of ['light','dark']){const v=vp(f);const p=await b.newPage({viewport:v});
await p.goto('file://'+D+f+'.html?theme='+t);await p.waitForTimeout(800);const w=await p.evaluate(()=>document.documentElement.scrollWidth);if(w>v.width)console.log('OVERFLOW',f,t,w);
await p.screenshot({path:D+`${f}-${t}.png`});shots.push(`${f}-${t}.png`);await p.close();}
const cell=s=>{const ph=s.startsWith('phone');return `<figure style="margin:0"><img src="${s}" width="${ph?195:640}" style="display:block;border:1px solid #c8c8d4"><figcaption>${s.replace('.png','').toUpperCase()}</figcaption></figure>`;};
const n=shots.length/2;
fs.writeFileSync(D+'_s.html',`<html><body style="margin:0;padding:20px;background:#e7e7ee;font:800 15px Archivo,sans-serif;display:grid;grid-template-columns:repeat(${n-1},640px) 195px;gap:16px;align-items:start">${shots.filter(s=>s.includes('light')).concat(shots.filter(s=>s.includes('dark'))).map(cell).join('')}</body></html>`);
const p=await b.newPage({viewport:{width:1800,height:900}});await p.goto('file://'+D+'_s.html');await p.waitForTimeout(800);await p.screenshot({path:D+'sheet.png',fullPage:true});fs.unlinkSync(D+'_s.html');await b.close();})();
