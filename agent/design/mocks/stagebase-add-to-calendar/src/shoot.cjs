// Shoots every variant: phone 390x844 on the home list and the detail page, desktop 1440x900 on the
// detail page, each light and dark. Checks phone horizontal overflow (scrollWidth == 390) and input font
// sizes, then builds sheet.png: one column per variant, rows home phone / detail phone / detail desktop,
// light then dark.
const { chromium } = require('/home/prmichaelsen/.acp/projects/iris/node_modules/playwright-core');
const fs = require('fs');
const D = __dirname + '/../';
const CAP = { '1-sheet': '1 SHEET', '2-popover': '2 POPOVER MENU', '3-split': '3 SPLIT INLINE' };
const PCAP = { 'home-phone': 'HOME · PHONE', 'detail-phone': 'DETAIL · PHONE', 'detail-desktop': 'DETAIL · DESKTOP' };
(async () => {
  const { variants: vs, pages } = require('./build.cjs');
  const ROWS = pages.flatMap(pg => ['light', 'dark'].map(t => [pg, t]));
  const b = await chromium.launch();
  for (const v of vs) for (const [pg, t] of ROWS) {
    const phone = pg.endsWith('phone');
    const p = await b.newPage({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    await p.goto(`file://${D}${v}-${pg}.html?theme=${t}`);
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(700);
    const r = await p.evaluate(() => ({
      doc: document.documentElement.scrollWidth,
      inputs: [...document.querySelectorAll('input,select,textarea')].map(i => parseFloat(getComputedStyle(i).fontSize)),
      cal: [...document.querySelectorAll('.cal-opt, .cal-mi, .cal-sp, .cal-sx')].map(x => { const b = x.getBoundingClientRect(); return `${Math.round(b.left)},${Math.round(b.top)} ${Math.round(b.width)}x${Math.round(b.height)}`; }),
      clipped: [...document.querySelectorAll('.cal-opt b, .cal-mi b, .cal-sp')].some(x => x.scrollWidth > x.clientWidth + 1),
    }));
    console.log(v, pg, t, JSON.stringify(r));
    if (r.inputs.some(s => s < 16) || (phone && r.doc !== 390) || r.clipped) { console.log('  FAIL'); process.exitCode = 1; }
    await p.screenshot({ path: `${D}${v}-${pg}-${t}.png` });
    await p.close();
  }
  // Contact sheet: desktop shots scaled to 720 wide, phone shots at 390
  const W = 796;
  const cell = (v, pg, t) => `<figure style="margin:0"><figcaption style="margin:0 0 8px">${CAP[v]} · ${PCAP[pg]} · ${t.toUpperCase()}</figcaption><img src="${v}-${pg}-${t}.png" width="${pg.endsWith('phone') ? 390 : W}"></figure>`;
  const rows = pages.map(pg => `<div style="display:grid;grid-template-columns:repeat(${vs.length},${W}px);gap:20px">${vs.map(v => `<div style="display:flex;gap:16px;align-items:start;${pg.endsWith('phone') ? '' : 'flex-direction:column'}">${['light', 'dark'].map(t => cell(v, pg, t)).join('')}</div>`).join('')}</div>`).join('');
  const head = `<div style="display:grid;grid-template-columns:repeat(${vs.length},${W}px);gap:20px;font-size:22px">${vs.map(v => `<div>${CAP[v]}</div>`).join('')}</div>`;
  fs.writeFileSync(D + '_s.html', `<html><head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wght@800&display=swap"></head><body style="margin:0;padding:20px;background:#e7e7ee;font:800 15px Archivo,sans-serif;letter-spacing:1px;color:#16154a;display:flex;flex-direction:column;gap:32px">${head}${rows}</body></html>`);
  const p = await b.newPage({ viewport: { width: 40 + vs.length * (W + 20) - 20, height: 900 } });
  await p.goto('file://' + D + '_s.html'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(1000);
  await p.screenshot({ path: D + 'sheet.png', fullPage: true });
  await p.close(); fs.unlinkSync(D + '_s.html');
  await b.close();
})();
