const { chromium } = require('/home/prmichaelsen/.acp/projects/iris/node_modules/playwright-core');
const D=__dirname+'/../';
(async()=>{const b=await chromium.launch();
for (const t of ['light','dark']){const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('file://'+D+'picker-3-months-then-days.html?theme='+t);await p.waitForTimeout(600);
await p.click('#monthBtn');await p.waitForTimeout(450);await p.screenshot({path:D+`5-picker-3-months-${t}.png`});
await p.click('[data-m="2"]');await p.waitForTimeout(300);await p.screenshot({path:D+`6-picker-3-days-${t}.png`});
await p.click('.cal .cells button:not([disabled]) >> nth=13');await p.waitForTimeout(700);await p.screenshot({path:D+`7-picker-3-jumped-${t}.png`,clip:{x:0,y:0,width:390,height:330}});
console.log(t,errs.join('|')||'ok');await p.close();}
await b.close();})();
