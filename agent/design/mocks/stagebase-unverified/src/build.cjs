// Stagebase home (Sunday Dec 13) with unverified listings hidden by default, and three ways to show them:
// 1 a ToggleRow switch under the category chips, 2 a dashed "Unverified" chip at the end of the chip row,
// 3 the "N events" line split into verified / unverified with a tappable link. Plus an empty-day screen for variant 1.
// live-top.html and live.css are the header/month/day-strip markup and the stylesheets captured from
// https://stagebase.app/?date=2026-12-13 on 2026-12-11. Card names, venues and times are the live Sunday listings;
// statuses are reassigned for the mock (live has all seven unverified).
const fs = require('fs');
const OUT = __dirname + '/../';
const TOP = fs.readFileSync(__dirname + '/live-top.html', 'utf8');

const sv = (p, w = 2.6) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const PIN = '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" stroke="currentColor"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"></path><circle cx="12" cy="10" r="3"></circle></svg>';
const CAL = sv('<path d="M8 2v4"></path><path d="M16 2v4"></path><path d="M21 13V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8"></path><path d="M3 10h18"></path><path d="M16 19h6"></path><path d="M19 16v6"></path>');
const BELL = sv('<path d="M10.268 21a2 2 0 0 0 3.464 0"></path><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"></path>');
const CHEV = sv('<path d="m9 18 6-6-6-6"></path>', 2.8);
const LINK = sv('<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>');
const PLUS = sv('<path d="M5 12h14"/><path d="M12 5v14"/>', 3);
const X = sv('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', 3);
const SEARCH = '<svg viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="square" stroke="currentColor"><circle cx="11" cy="11" r="8"></circle><path d="m21 21-4.3-4.3"></path></svg>';
const ASK = sv('<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"></path>');
// StatusIcon from src/components/StatusBadge.tsx
const ICON = {
  confirmed: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.5" fill="currentColor"/></svg>',
  likely: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="8" cy="8" r="6"/><path d="M8 2a6 6 0 0 0 0 12Z" fill="currentColor"/></svg>',
  unverified: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="2.6 2.2"><circle cx="8" cy="8" r="6"/></svg>',
};
const LABEL = { confirmed: 'Confirmed', likely: 'Likely', unverified: 'Unverified' };
// the four card shapes the live grid cycles through, in order
const SHAPES = [
  'width:120px;height:120px;right:-24px;bottom:-46px;border-radius:50%;background:radial-gradient(circle,var(--ink2) 1.6px,transparent 2.1px) 0 0/6px 6px',
  'width:90px;height:90px;right:-26px;top:40px;background:var(--ink2);opacity:var(--shape-op);transform:rotate(24deg)',
  'width:0;height:0;right:-6px;bottom:-10px;border-left:60px solid transparent;border-right:60px solid transparent;border-bottom:96px solid var(--ink3);opacity:var(--shape-op)',
  'width:170px;height:34px;right:-40px;top:70px;background:repeating-linear-gradient(90deg,var(--ink3) 0 4px,transparent 4px 10px);opacity:.6',
];
const EVENTS = [
  { t: '6:30', name: 'Pho Cao Open Mic', venue: 'Pho Cao Restaurant and Bar', city: 'Scottsdale', st: 'confirmed', src: 'instagram.com' },
  { t: '7:00', name: "Seamus McCaffrey's Open Mic", venue: "Seamus McCaffrey's Irish Pub", city: 'Phoenix', st: 'unverified' },
  { t: '7:00', name: 'Chopper Johns Open Mic', venue: 'Chopper Johns', city: 'Phoenix', st: 'likely', src: 'facebook.com' },
  { t: '8:00', name: 'Valley Bar Open Mic', venue: 'Valley Bar', city: 'Phoenix', st: 'unverified' },
  { t: '8:00', name: 'The Rebel Lounge Open Mic', venue: 'The Rebel Lounge', city: 'Phoenix', st: 'unverified' },
  { t: '8:00', name: 'Dubliner Open Mic', venue: 'Dubliner Irish Pub', city: 'Phoenix', st: 'confirmed', src: 'dublinerphoenix.com' },
  { t: '10:00', name: 'The Chill Room Open Mic', venue: 'The Chill Room', city: 'Chandler', st: 'unverified' },
];

const card = (e, i) => `<article class="card" data-status="${e.st}" style="cursor:pointer"><span class="shape" aria-hidden="true" style="position:absolute;z-index:-1;mix-blend-mode:var(--blend);${SHAPES[i % 4]}"></span><div class="r1"><span class="tm"><span class="time mis" data-t="${e.t}">${e.t}</span><small class="ap">PM</small></span><span class="cat">Music</span></div><h3>${e.name}</h3><div class="where">${PIN}<span>${e.venue}<b>${e.city}</b></span></div><div class="r3"><div class="tags"><span>free</span></div><span class="status">${ICON[e.st]}${LABEL[e.st]}</span></div><div class="acts"><a class="act-btn" href="#">${CAL} Add to calendar</a><button type="button">${BELL} Remind me</button></div><div class="src-line">${e.src ? `<span class="src-label">${LINK}Source: ${e.src}</span>` : ''}<a class="det-chip" href="#">Details ${CHEV}</a></div></article>`;

const css = `
/* live bug: #page-root is a flex column and .wrap has margin:0 auto, so .wrap shrinks to the day strip's
   max-content width (1180px) and the page overflows a 390px phone. The mock pins .wrap to the column width. */
#page-root > .wrap { width: 100%; box-sizing: border-box; min-width: 0 }
.stripwrap, .strip { min-width: 0; max-width: 100% }

/* 1: ToggleRow under the chips (tog-* rules come from host-components.css) */
.unv-tog { margin-top: 10px }
.unv-tog .tog-row { padding: 8px 8px 8px 12px }

/* 2: status chip, dashed to echo the unverified badge, set apart from the category chips */
.cats .unv-sep { flex: none; width: 3px; background: var(--ink1); margin: 0 4px 0 6px }
.cats button.unv-chip { display: inline-flex; align-items: center; gap: 6px; border-style: dashed; color: var(--ink3); padding: 6px 10px 6px 8px }
.cats button.unv-chip svg { width: 16px; height: 16px; flex: none }
.cats button.unv-chip[aria-pressed="true"] { background: var(--tint); color: var(--text); box-shadow: 3px 3px 0 var(--ink2) }

/* 3: count line link */
.poster .count .unv-link { all: unset; cursor: pointer; color: var(--ink1); text-decoration: underline; text-decoration-thickness: 3px; text-underline-offset: 3px }

/* empty day */
.empty-day p.unv-line { font: 600 16px var(--font-body); text-transform: none; color: var(--text) }
.empty-day p.unv-line button { background: none; border: 0; padding: 0; cursor: pointer; font: 800 16px var(--font-body); color: var(--ink1); text-decoration: underline; text-decoration-thickness: 3px; text-underline-offset: 3px }
`;

function page({ variant, on, empty }) {
  const verified = empty ? [] : EVENTS.filter(e => e.st !== 'unverified');
  const unv = empty ? EVENTS.length : EVENTS.filter(e => e.st === 'unverified').length;
  const shown = empty ? [] : on ? EVENTS : verified;

  let count = `${shown.length} events`;
  if (variant === 3) count = on
    ? `${shown.length} events · <button type="button" class="unv-link">Hide unverified</button>`
    : `${verified.length} verified · <button type="button" class="unv-link">${unv} unverified</button>`;

  const cats = ['All', 'Music', 'Comedy', 'Blues jam'].map((c, i) => `<button type="button" aria-pressed="${i === 0}">${c}</button>`).join('');
  const chip = variant === 2
    ? `<span class="unv-sep" aria-hidden="true"></span><button type="button" class="unv-chip" aria-pressed="${on}">${on ? ICON.unverified : PLUS}<span>Unverified (${unv})</span>${on ? X : ''}</button>`
    : '';
  const tog = variant === 1
    ? `<div class="tog-list unv-tog"><div class="tog-row"><div class="tog-row__label"><b id="tog-unv">Show unverified (${unv})</b></div><button type="button" role="switch" class="tog-switch" aria-checked="${on}" aria-labelledby="tog-unv"></button></div></div>`
    : '';

  const main = empty
    ? `<div class="empty-day"><p>Nothing verified for Sunday</p><p class="unv-line">${unv} unverified listings, <button type="button">show them</button></p><div class="empty-day-links"><button type="button" class="empty-day-suggest">Know one? Tell us</button><a href="#" class="lmf-entry-link">Run a mic? List it</a></div><div class="next-day-chips"><a class="next-day-chip" href="#">Next: Monday 12/14, 1 event</a><a class="next-day-chip" href="#">Next: Tuesday 12/15, 3 events</a></div></div>`
    : shown.map(card).join('');

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Stagebase</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo+Black&family=Archivo:ital,wght@0,400;0,600;0,800;1,400&display=swap">
<link rel="stylesheet" href="src/live.css"><style>${css}</style>
<script>const t=new URLSearchParams(location.search).get('theme')||'light';document.documentElement.dataset.theme=t;
addEventListener('DOMContentLoaded',()=>{document.querySelectorAll('.theme button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v===t));
const c=document.querySelector('.cats');if(location.search.includes('chipEnd'))c.scrollLeft=c.scrollWidth;});</script>
</head><body style="--sb-panel-w: 0px;"><div id="page-root" style="min-height:100dvh;display:flex;flex-direction:column;padding-right:var(--sb-panel-w, 0px)"><div class="wrap">${TOP}<section class="poster"><div class="blob a"></div><div class="blob b"></div><h1 class="mis" data-t="Sunday">Sunday</h1><span class="count">${count}</span></section><section class="controls"><label class="search">${SEARCH}<input type="search" placeholder="Search" aria-label="Search events" value=""></label><nav class="cats" aria-label="Categories">${cats}${chip}</nav>${tog}</section><main class="grid">${main}</main></div><footer class="site-footer"><a href="#">buy me a coffee</a> • <a href="#">github</a> • <a href="#">terms</a> • <a href="#">privacy</a></footer></div><button class="ask" type="button" aria-label="Ask Stagebase">${ASK}Ask</button></body></html>`;
}

const PAGES = [
  ['1-toggle-off', { variant: 1, on: false }],
  ['1-toggle-on', { variant: 1, on: true }],
  ['2-chip-off', { variant: 2, on: false }],
  ['2-chip-on', { variant: 2, on: true }],
  ['3-count-off', { variant: 3, on: false }],
  ['3-count-on', { variant: 3, on: true }],
  ['4-empty-day', { variant: 1, on: false, empty: true }],
];
for (const [f, o] of PAGES) fs.writeFileSync(OUT + f + '.html', page(o));
module.exports = PAGES.map(p => p[0]);
