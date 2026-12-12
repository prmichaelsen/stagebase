// Captures the live Stagebase pages the calendar chooser sits on: the home list at 390x844 for
// 2026-12-13 (unverified cards shown via "show them"), and the Ugly Sweater Open Mic detail page at
// 390x844 and 1440x900. Writes live-home-phone.html, live-detail-phone.html, live-detail-desktop.html
// (rendered DOM, scripts removed) and live.css (the site stylesheets), so build.cjs only adds the chooser.
const { chromium } = require('/home/prmichaelsen/.acp/projects/iris/node_modules/playwright-core');
const fs = require('fs');
const PAGES = [
  ['home-phone', 'https://stagebase.app/?date=2026-12-13', { width: 390, height: 844 }],
  ['detail-phone', 'https://stagebase.app/-/e/s_b9890061', { width: 390, height: 844 }],
  ['detail-desktop', 'https://stagebase.app/-/e/s_b9890061', { width: 1440, height: 900 }],
];
(async () => {
  const b = await chromium.launch();
  let css = '';
  for (const [name, url, vp] of PAGES) {
    const ctx = await b.newContext({ viewport: vp });
    await ctx.addInitScript(() => localStorage.setItem('stagebase-theme', 'light'));
    const p = await ctx.newPage();
    await p.goto(url); await p.waitForTimeout(2500);
    if (name === 'home-phone' && !(await p.$('.card'))) { await p.click('text=show them'); await p.waitForTimeout(1500); }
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
