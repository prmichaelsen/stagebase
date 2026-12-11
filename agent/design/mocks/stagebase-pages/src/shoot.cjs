const { chromium } = require('/home/prmichaelsen/.acp/projects/iris/node_modules/playwright-core');
const D = __dirname + '/../';
(async()=>{const b=await chromium.launch();
for (const n of ['home-a','home-b','detail-a','detail-b','detail-c']) for (const t of ['light','dark']) {
  const p=await b.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});
  await p.goto('file://'+D+n+'.html?theme='+t);await p.waitForTimeout(700);
  const w=await p.evaluate(()=>document.documentElement.scrollWidth); if(w>390) console.log('OVERFLOW',n,t,w);
  await p.screenshot({path:D+n+'-'+t+'.png',fullPage:true});await p.close();}
for (const n of ['og-event-a','og-event-b','og-event-c','og-home']) for (const t of ['light','dark']) {
  const p=await b.newPage({viewport:{width:1200,height:630},deviceScaleFactor:1});
  await p.goto('file://'+D+n+'.html?theme='+t);await p.waitForTimeout(700);
  await p.screenshot({path:D+n+'-'+t+'.png'});await p.close();}
await b.close();})();
