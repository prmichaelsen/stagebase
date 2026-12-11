// Renders each mock at 390x844 in light and dark (whole page), checks for horizontal overflow and
// sub-16px inputs, then builds sheet.png: light row, dark row, one column per screen.
// Variant 2 screens are shot with the chip row scrolled to its end so the new chip is in view.
const { chromium } = require('/home/prmichaelsen/.acp/projects/iris/node_modules/playwright-core');
const fs = require('fs');
const D = __dirname + '/../';
const CAP = { '1-toggle-off': '1 TOGGLE · OFF', '1-toggle-on': '1 TOGGLE · ON', '2-chip-off': '2 CHIP · OFF', '2-chip-on': '2 CHIP · ON', '3-count-off': '3 COUNT LINE · OFF', '3-count-on': '3 COUNT LINE · ON', '4-empty-day': '1 TOGGLE · EMPTY DAY' };
(async () => {
  const pages = require('./build.cjs');
  const b = await chromium.launch();
  for (const f of pages) for (const t of ['light', 'dark']) {
    const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    await p.goto('file://' + D + f + '.html?theme=' + t + (f.startsWith('2-') ? '&chipEnd' : ''));
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(800);
    const r = await p.evaluate(() => ({ w: document.documentElement.scrollWidth, inputs: [...document.querySelectorAll('input,select,textarea')].map(i => parseFloat(getComputedStyle(i).fontSize)) }));
    console.log(f, t, 'scrollWidth', r.w, 'inputs', r.inputs.join(','));
    if (r.w !== 390 || r.inputs.some(s => s < 16)) process.exitCode = 1;
    // grow the viewport to the page height so the fixed grain overlay and Ask button sit where they would at the end of a scroll
    const h = await p.evaluate(() => document.documentElement.scrollHeight);
    await p.setViewportSize({ width: 390, height: Math.max(844, h) }); await p.waitForTimeout(300);
    await p.screenshot({ path: `${D}${f}-${t}.png` });
    await p.close();
  }
  const cell = (f, t) => `<figure style="margin:0"><figcaption style="margin:0 0 8px">${CAP[f]} · ${t.toUpperCase()}</figcaption><img src="${f}-${t}.png" width="390"></figure>`;
  fs.writeFileSync(D + '_s.html', `<html><body style="margin:0;padding:20px;background:#e7e7ee;font:800 15px Archivo,sans-serif;letter-spacing:1px;display:grid;grid-template-columns:repeat(${pages.length},390px);gap:24px 16px;align-items:start">${['light', 'dark'].map(t => pages.map(f => cell(f, t)).join('')).join('')}</body></html>`);
  const p = await b.newPage({ viewport: { width: 20 + pages.length * 406 + 4, height: 900 } });
  await p.goto('file://' + D + '_s.html'); await p.waitForTimeout(800);
  await p.screenshot({ path: D + 'sheet.png', fullPage: true });
  await p.close(); fs.unlinkSync(D + '_s.html');
  await b.close();
})();
