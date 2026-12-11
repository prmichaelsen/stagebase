const { chromium } = require('/home/prmichaelsen/.acp/projects/iris/node_modules/playwright-core');
const D=__dirname+'/../';
(async()=>{const b=await chromium.launch();
const go=async(f,t)=>{const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});await p.goto('file://'+D+f+'?theme='+t);await p.waitForTimeout(700);return p;};
for (const t of ['light','dark']){
 let p=await go('picker-1-month-grid.html',t);
 const ow=await p.evaluate(()=>document.documentElement.scrollWidth);if(ow>390)console.log('OVERFLOW',ow);
 await p.screenshot({path:D+`1-rest-${t}.png`,clip:{x:0,y:0,width:390,height:330}});
 await p.click('#arrR');await p.waitForTimeout(700);await p.click('#arrR');await p.waitForTimeout(700);await p.click('#arrR');await p.waitForTimeout(700);await p.click('#arrR');await p.waitForTimeout(700);await p.click('#arrR');await p.waitForTimeout(700);await p.click('#arrR');await p.waitForTimeout(900);
 await p.screenshot({path:D+`2-scrolled-${t}.png`,clip:{x:0,y:0,width:390,height:330}});
 await p.click('#monthBtn');await p.waitForTimeout(500);await p.screenshot({path:D+`3-picker-1-${t}.png`});await p.close();
 p=await go('picker-2-month-calendar.html',t);await p.click('#monthBtn');await p.waitForTimeout(500);await p.screenshot({path:D+`4-picker-2-${t}.png`});await p.close();}
await b.close();})();
