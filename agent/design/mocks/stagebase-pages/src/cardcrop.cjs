const { chromium, devices } = require('/home/prmichaelsen/.acp/projects/iris/node_modules/playwright-core');
const D = __dirname + '/../';
(async()=>{const b=await chromium.launch();
for (const t of ['light','dark']){
const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
await p.goto('file://'+D+'home-a.html?theme='+t);await p.waitForTimeout(600);
await p.evaluate(()=>document.querySelector('.ask').remove());
await (await p.$('.card')).screenshot({path:D+'card-a-'+t+'.png'});
await p.evaluate(()=>{const f=document.querySelector('.card .foot');f.style.outline='3px solid #ff3fc8';f.style.outlineOffset='4px';});
await (await p.$('.card')).screenshot({path:D+'card-a-'+t+'-highlight.png'});await p.close();}
const p=await b.newPage({...devices['iPhone 13']});
await p.goto('https://stagebase.app/',{waitUntil:'networkidle'});
const c=await p.$('article, .card, [class*=card]'); if(c){await p.evaluate(()=>document.querySelectorAll('button').forEach(x=>{if(/ask/i.test(x.textContent))x.style.display='none'}));await c.screenshot({path:D+'card-live.png'});console.log('live ok')}
await b.close();})();
