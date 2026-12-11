// Captures the live Ask Stagebase chat from https://stagebase.app with a seeded two-turn conversation,
// desktop (1440x900, docked panel) and phone (390x844, overlay opened via the Ask button). Writes
// live-desktop.html and live-phone.html: the rendered DOM with scripts removed and the site stylesheets
// inlined into live.css, so build.cjs can swap only the chat header actions.
const { chromium } = require('/home/prmichaelsen/.acp/projects/iris/node_modules/playwright-core');
const fs = require('fs');
const MSGS = [
  { role: 'user', text: 'music this weekend' },
  { role: 'assistant', text: 'Saturday has Ugly Sweater Open Mic at 7 PM. Sunday you can start at Pho Cao Open Mic in Scottsdale at 6:30, or head to Dubliner Open Mic in Phoenix at 8.',
    refs: [{ id: 's_b9890061', name: 'Ugly Sweater Open Mic' }, { id: 'pho-cao', name: 'Pho Cao Open Mic' }, { id: 'dubliner', name: 'Dubliner Open Mic' }] },
];
(async () => {
  const b = await chromium.launch();
  let css = '';
  for (const [name, vp] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
    const ctx = await b.newContext({ viewport: vp });
    await ctx.addInitScript(m => { localStorage.setItem('sb_messages_v1', m); localStorage.setItem('stagebase-theme', 'light'); localStorage.setItem('stagebase:panel-docked', 'true'); }, JSON.stringify(MSGS));
    const p = await ctx.newPage();
    await p.goto('https://stagebase.app/?date=2026-12-12'); await p.waitForTimeout(2500);
    if (name === 'phone') { await p.click('button.ask'); await p.waitForTimeout(800); }
    if (!css) css = await p.evaluate(async () => (await Promise.all([...document.querySelectorAll('link[rel=stylesheet]')].filter(l => l.href.startsWith(location.origin)).map(l => fetch(l.href).then(r => r.text())))).join('\n'));
    const html = await p.evaluate(() => {
      document.querySelectorAll('script, link[rel=modulepreload], link[rel=preload]').forEach(s => s.remove());
      document.querySelectorAll('link[rel=stylesheet]').forEach(l => { if (l.href.startsWith(location.origin)) l.remove(); });
      document.documentElement.removeAttribute('data-theme');
      return '<!doctype html>\n' + document.documentElement.outerHTML;
    });
    fs.writeFileSync(`${__dirname}/live-${name}.html`, html);
    await ctx.close();
  }
  fs.writeFileSync(__dirname + '/live.css', css);
  await b.close();
})();
