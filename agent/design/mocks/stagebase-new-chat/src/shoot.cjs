// Shoots every variant: desktop 1440x900 cropped to the right 520px (docked panel plus a strip of page),
// phone 390x844 with the overlay open, each light and dark. Checks phone horizontal overflow and input
// font sizes, then builds sheet.png: one column per variant, rows desktop light / desktop dark /
// phone light / phone dark.
const { chromium } = require('/home/prmichaelsen/.acp/projects/iris/node_modules/playwright-core');
const fs = require('fs');
const D = __dirname + '/../';
const CAP = { '0-current': '0 CURRENT', '1-icon-pair': '1 ICON PAIR', '2-icon-label': '2 ICON + LABEL', '3-text-link': '3 TEXT LINK', '4-moved': '4 MOVED' };
const ROWS = [['desktop', 'light'], ['desktop', 'dark'], ['phone', 'light'], ['phone', 'dark']];
(async () => {
  const vs = require('./build.cjs');
  const b = await chromium.launch();
  for (const v of vs) for (const [dev, t] of ROWS) {
    const vp = dev === 'desktop' ? { width: 1440, height: 900 } : { width: 390, height: 844 };
    const p = await b.newPage({ viewport: vp, deviceScaleFactor: 2 });
    await p.goto(`file://${D}${v}-${dev}.html?theme=${t}`);
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(600);
    const r = await p.evaluate(() => {
      const c = document.querySelector('.chat, .sb-chat-panel'), h = document.querySelector('.chat-head');
      return { doc: document.documentElement.scrollWidth, chat: c.scrollWidth, cw: c.clientWidth, head: h.scrollWidth, hw: h.clientWidth,
        inputs: [...document.querySelectorAll('input,select,textarea')].map(i => parseFloat(getComputedStyle(i).fontSize)),
        btns: [...document.querySelectorAll('.chat-head button, .nc-row button')].map(x => { const b = x.getBoundingClientRect(); return `${Math.round(b.width)}x${Math.round(b.height)}@${Math.round(b.top)}`; }) };
    });
    console.log(v, dev, t, JSON.stringify(r));
    if (r.chat > r.cw || r.head > r.hw || r.inputs.some(s => s < 16) || (dev === 'phone' && r.doc > 390)) { console.log('  FAIL'); process.exitCode = 1; }
    await p.screenshot({ path: `${D}${v}-${dev}-${t}.png`, clip: dev === 'desktop' ? { x: 920, y: 0, width: 520, height: 900 } : undefined });
    await p.close();
  }
  const cell = (v, dev, t) => `<figure style="margin:0"><figcaption style="margin:0 0 8px">${CAP[v]} · ${dev.toUpperCase()} · ${t.toUpperCase()}</figcaption><img src="${v}-${dev}-${t}.png" width="${dev === 'desktop' ? 520 : 390}"></figure>`;
  fs.writeFileSync(D + '_s.html', `<html><head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wght@800&display=swap"></head><body style="margin:0;padding:20px;background:#e7e7ee;font:800 15px Archivo,sans-serif;letter-spacing:1px;color:#16154a;display:grid;grid-template-columns:repeat(${vs.length},520px);gap:28px 20px;align-items:start">${ROWS.map(([dev, t]) => vs.map(v => cell(v, dev, t)).join('')).join('')}</body></html>`);
  const p = await b.newPage({ viewport: { width: 40 + vs.length * 540 - 20, height: 900 } });
  await p.goto('file://' + D + '_s.html'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(800);
  await p.screenshot({ path: D + 'sheet.png', fullPage: true });
  await p.close(); fs.unlinkSync(D + '_s.html');
  await b.close();
})();
