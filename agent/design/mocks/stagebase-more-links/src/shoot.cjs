// Stagebase mock: always-visible "Missing a mic? Tell us / Run a mic? List it" under each day's list,
// plus "contact" in the footer. Injected into the live site with its own CSS classes. Run: node src/shoot.cjs
const { chromium } = require('/home/prmichaelsen/.acp/projects/iris/node_modules/playwright-core');
const OUT = __dirname + '/../';
const inject = () => {
  const cards = document.querySelectorAll('article, .event-card, [class*="ev-card"]');
  const last = cards[cards.length - 1];
  const grid = last && last.parentElement;
  if (grid && !document.querySelector('.mock-more')) {
    const d = document.createElement('div');
    d.className = 'empty-day-links mock-more';
    d.style.cssText = 'grid-column:1/-1;margin:8px 0 0;gap:20px';
    d.innerHTML = '<button type="button" class="empty-day-suggest">Missing a mic? Tell us</button>' +
                  '<a href="/-/list" class="lmf-entry-link">Run a mic? List it</a>';
    grid.appendChild(d);
  }
  const f = document.querySelector('footer.site-footer');
  if (f && !f.dataset.mock) {
    f.dataset.mock = 1;
    const links = [...f.querySelectorAll('a,button')];
    const terms = links.find(a => /terms/i.test(a.textContent));
    if (terms) {
      const c = terms.cloneNode(true); c.textContent = 'contact'; c.removeAttribute('href');
      terms.before(c); terms.before(document.createTextNode(' • '));
    }
  }
  return { cards: cards.length };
};
(async () => {
  const b = await chromium.launch();
  for (const [name, vp] of [['phone', { width: 390, height: 844 }], ['desktop', { width: 1300, height: 1000 }]]) {
    for (const theme of ['dark', 'light']) {
      const p = await b.newPage({ viewport: vp, deviceScaleFactor: 2, colorScheme: theme });
      await p.goto('https://stagebase.app/?date=2026-12-16', { waitUntil: 'networkidle' });
      await p.waitForTimeout(800);
      console.log(name, theme, await p.evaluate(inject));
      await p.waitForTimeout(300);
      await p.screenshot({ path: `${OUT}${name}-${theme}.png`, fullPage: true });
      // Contact form: the site's own suggestion sheet, opened from an empty day, with contact fields.
      await p.goto('https://stagebase.app/?date=2026-12-18', { waitUntil: 'networkidle' });
      await p.click('.empty-day-suggest'); await p.waitForTimeout(700);
      await p.evaluate(() => {
        const s = document.querySelector('.fb-sheet'); s.setAttribute('aria-label', 'Contact us');
        const t = s.querySelector('.fb-title'); t.textContent = 'Contact us'; t.dataset.t = 'Contact us';
        const keep = [s.querySelector('.fb-head'), s.querySelector('.fb-ts'), s.querySelector('.fb-send')];
        [...s.children].forEach(c => { if (!keep.includes(c)) c.remove(); });
        const f = document.createElement('div');
        f.innerHTML = '<p class="fb-sub">Questions, ideas, a problem with the site, anything. It goes straight to the person who runs Stagebase.</p>' +
          '<label class="fb-label">Your name</label><input class="fb-input" type="text" placeholder="Name">' +
          '<label class="fb-label">Your email<small class="fb-opt">optional, only if you want a reply</small></label><input class="fb-input" type="email" placeholder="you@example.com">' +
          '<label class="fb-label">Message</label><textarea class="fb-textarea" style="min-height:140px" placeholder="What\'s on your mind?"></textarea>';
        while (f.firstChild) s.insertBefore(f.firstChild, keep[1]);
      });
      await p.waitForTimeout(300);
      await p.screenshot({ path: `${OUT}contact-${name}-${theme}.png` });
      await p.close();
    }
  }
  await b.close();
})();
