// Stagebase mock: phone header gets a menu button (theme toggle moves into the menu sheet);
// desktop header gets a nav bar. Menu holds List a mic, Tell us about a mic, Weekly roundup,
// Contact, Bluesky (@stagebase.app). Injected into the live site with its own classes. Run: node src/shoot.cjs
const { chromium } = require('/home/prmichaelsen/.acp/projects/iris/node_modules/playwright-core');
const OUT = __dirname + '/../';
const ICON = {
  menu: '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>',
  list: '<circle cx="12" cy="12" r="10"/><path d="M8 12h8"/><path d="M12 8v8"/>',
  tell: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M12 7v6"/><path d="M9 10h6"/>',
  roundup: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  contact: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
};
const svg = (k, sz = 22) => `<svg viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;
// Hand-rolled butterfly mark for Bluesky (no Lucide brand icons).
const bsky = (sz = 22) => `<svg viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="currentColor"><path d="M5.2 3.6C7.6 5.4 10.2 9 11.2 11.1c0 0 .4.8.8.8s.8-.8.8-.8c1-2.1 3.6-5.7 6-7.5 1.7-1.3 4.5-2.3 4.5.9 0 .6-.4 5.3-.6 6-.7 2.6-3.3 3.2-5.6 2.8 4 .7 5 3 2.8 5.2-4.2 4.3-6-1.1-6.5-2.5l-.2-.5-.2.5c-.5 1.4-2.3 6.8-6.5 2.5-2.2-2.2-1.2-4.5 2.8-5.2-2.3.4-4.9-.2-5.6-2.8C1.1 9.8.7 5.1.7 4.5c0-3.2 2.8-2.2 4.5-.9z"/></svg>`;
const LINKS = [
  ['list', 'List a mic', '/-/list'],
  ['tell', 'Tell us about a mic', '#'],
  ['roundup', 'Weekly roundup', '#'],
  ['contact', 'Contact', '#'],
  ['bsky', 'Bluesky', 'https://bsky.app/profile/stagebase.app'],
];
const ic = k => k === 'bsky' ? bsky() : svg(k);

async function phone(p, theme) {
  await p.evaluate(({ m }) => {
    const h = document.querySelector('header.top'), t = h.querySelector('.theme');
    t.style.display = 'none';
    const b = document.createElement('button');
    b.type = 'button'; b.setAttribute('aria-label', 'Menu');
    b.style.cssText = 'width:48px;height:48px;display:flex;align-items:center;justify-content:center;border:3px solid var(--ink1);background:var(--paper);color:var(--ink1);box-shadow:3px 3px 0 var(--mis);cursor:pointer';
    b.innerHTML = m; h.appendChild(b);
  }, { m: svg('menu', 26) });
}

async function sheet(p) {
  // The site's own bottom sheet (opened from an empty day), refilled as the menu.
  await p.goto('https://stagebase.app/?date=2026-12-18', { waitUntil: 'networkidle' });
  await phone(p);
  await p.click('.empty-day-suggest'); await p.waitForTimeout(700);
  await p.evaluate(({ rows, theme }) => {
    const s = document.querySelector('.fb-sheet'); s.setAttribute('aria-label', 'Menu');
    const t = s.querySelector('.fb-title'); t.textContent = 'Menu'; t.dataset.t = 'Menu';
    const head = s.querySelector('.fb-head');
    [...s.children].forEach(c => { if (c !== head) c.remove(); });
    const nav = document.createElement('nav');
    nav.style.cssText = 'display:flex;flex-direction:column;margin-top:8px';
    nav.innerHTML = rows.map(([icon, label, href]) =>
      `<a href="${href}" style="display:flex;align-items:center;gap:14px;padding:14px 2px;border-bottom:3px solid var(--ink1);color:var(--text);text-decoration:none;font:800 18px Archivo,sans-serif;text-transform:uppercase;letter-spacing:.5px"><span style="color:var(--ink1);display:flex">${icon}</span>${label}${href.startsWith('http') ? '<span style="margin-left:auto;font:700 14px Archivo;text-transform:none;letter-spacing:0;color:var(--muted)">@stagebase.app</span>' : ''}</a>`).join('');
    s.appendChild(nav);
    const lab = document.createElement('div');
    lab.textContent = 'Theme';
    lab.style.cssText = 'margin:22px 0 8px;font:800 13px Archivo;text-transform:uppercase;letter-spacing:1.5px';
    s.appendChild(lab);
    const tg = document.querySelector('header.top .theme').cloneNode(true);
    tg.style.display = 'flex'; tg.style.width = '100%';
    [...tg.children].forEach(c => { c.style.flex = '1'; c.style.justifyContent = 'center'; });
    s.appendChild(tg);
  }, { rows: LINKS.map(([k, l, h]) => [ic(k), l, h]) });
}

async function desktop(p) {
  // Nav gets its own row under the header so it never fights the theme toggle or the chat panel.
  await p.evaluate(({ rows }) => {
    const h = document.querySelector('header.top');
    const nav = document.createElement('nav');
    nav.setAttribute('aria-label', 'Site');
    nav.style.cssText = 'display:flex;align-items:center;gap:26px;flex-wrap:nowrap;white-space:nowrap;padding:12px 0;border-bottom:3px solid var(--ink1)';
    nav.innerHTML = rows.map(([icon, label, href]) => href.startsWith('http')
      ? `<a href="${href}" style="margin-left:auto;display:flex;align-items:center;gap:8px;color:var(--ink1);font:800 14px Archivo,sans-serif;letter-spacing:.5px;text-decoration:none">${icon}<span style="text-decoration:underline;text-decoration-thickness:3px;text-underline-offset:5px">@stagebase.app</span></a>`
      : `<a href="${href}" style="color:var(--ink1);font:800 14px Archivo,sans-serif;text-transform:uppercase;letter-spacing:1px;text-decoration:underline;text-decoration-thickness:3px;text-underline-offset:5px">${label}</a>`).join('');
    h.after(nav);
  }, { rows: LINKS.map(([k, l, h]) => [ic(k), l, h]) });
}

(async () => {
  const b = await chromium.launch();
  for (const theme of ['dark', 'light']) {
    let p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: theme });
    await p.goto('https://stagebase.app/?date=2026-12-17', { waitUntil: 'networkidle' });
    await phone(p); await p.waitForTimeout(300);
    await p.screenshot({ path: `${OUT}phone-closed-${theme}.png` });
    await sheet(p); await p.waitForTimeout(300);
    await p.screenshot({ path: `${OUT}phone-menu-${theme}.png` });
    await p.close();
    p = await b.newPage({ viewport: { width: 1300, height: 900 }, deviceScaleFactor: 2, colorScheme: theme });
    await p.goto('https://stagebase.app/?date=2026-12-17', { waitUntil: 'networkidle' });
    await desktop(p); await p.waitForTimeout(300);
    await p.screenshot({ path: `${OUT}desktop-${theme}.png` });
    await p.close();
  }
  await b.close();
})();
