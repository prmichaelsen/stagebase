// Stagebase "New chat" button options for the Ask Stagebase chat header.
// live-desktop.html / live-phone.html / live.css are the rendered chat captured from https://stagebase.app
// by capture.cjs (desktop docked panel at 1440x900, phone overlay at 390x844). Each variant swaps only the
// .chat-head-actions markup (and, for 4, adds a row above the input) and adds a few rules on top of live.css.
// Open any page with ?theme=dark for the dark palette.
const fs = require('fs');
const OUT = __dirname + '/../';
const LIVE = { desktop: fs.readFileSync(__dirname + '/live-desktop.html', 'utf8'), phone: fs.readFileSync(__dirname + '/live-phone.html', 'utf8') };

// Lucide paths
const sv = (p, w) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const PEN = w => sv('<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z"/>', w);
// IcoX from src/components/icons.tsx
const X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>';
const XBTN = `<button type="button" class="chat-x" aria-label="Close chat">${X}</button>`;

const V = {
  '0-current': { actions: `<button type="button" class="chat-new">New chat</button>${XBTN}`, css: '' },
  '1-icon-pair': {
    actions: `<div class="nc-pair"><button type="button" class="nc-tile" aria-label="New chat">${PEN(2.6)}</button><button type="button" class="nc-tile" aria-label="Close chat">${X}</button></div>`,
    css: `
.nc-pair { display: flex; border: 3px solid var(--ink1); background: var(--paper) }
.nc-tile { width: 38px; height: 38px; border: 0; background: none; color: var(--text); display: flex; align-items: center; justify-content: center; cursor: pointer; padding: 0 }
.nc-tile + .nc-tile { border-left: 2px solid var(--ink2); width: 40px }
.nc-tile svg { width: 22px; height: 22px }
.nc-tile:first-child svg { width: 20px; height: 20px }`,
  },
  '2-icon-label': {
    // joined to the X as one bordered group: separate buttons with their own borders do not fit beside the
    // title at the 380px default panel width (the title wraps to two lines)
    actions: `<div class="nc-pair"><button type="button" class="nc-label">${PEN(2.6)}<span>New chat</span></button><button type="button" class="nc-tile" aria-label="Close chat">${X}</button></div>`,
    css: `
.nc-pair { display: flex; border: 3px solid var(--ink1); background: var(--paper) }
.nc-label { height: 38px; display: inline-flex; align-items: center; gap: 5px; padding: 0 8px 0 7px; border: 0; background: none; color: var(--text); font: 800 12px/1 var(--font-body); text-transform: uppercase; letter-spacing: 0; cursor: pointer; white-space: nowrap }
.nc-label svg { width: 15px; height: 15px; flex: none }
.nc-tile { width: 40px; height: 38px; border: 0; border-left: 2px solid var(--ink2); background: none; color: var(--text); display: flex; align-items: center; justify-content: center; cursor: pointer; padding: 0 }
.nc-tile svg { width: 22px; height: 22px }`,
  },
  '3-text-link': {
    actions: `<button type="button" class="nc-link">${PEN(2.4)}<span>New chat</span></button>${XBTN}`,
    css: `
.chat-head-actions { gap: 12px }
.nc-link { height: 44px; display: inline-flex; align-items: center; gap: 5px; padding: 0; border: 0; background: none; color: var(--muted); font: 700 14px/1 var(--font-body); cursor: pointer; white-space: nowrap }
.nc-link span { text-decoration: underline; text-decoration-color: var(--ink2); text-decoration-thickness: 2px; text-underline-offset: 4px }
.nc-link svg { width: 15px; height: 15px; flex: none }`,
  },
  '4-moved': {
    actions: XBTN,
    above: `<div class="nc-row"><button type="button" class="nc-link">${PEN(2.4)}<span>New chat</span></button></div>`,
    css: `
.nc-row { display: flex; justify-content: center; padding: 0 16px 4px }
.nc-link { min-height: 36px; display: inline-flex; align-items: center; gap: 6px; padding: 0 4px; border: 0; background: none; color: var(--muted); font: 700 14px/1 var(--font-body); cursor: pointer }
.nc-link span { text-decoration: underline; text-decoration-color: var(--ink2); text-decoration-thickness: 2px; text-underline-offset: 4px }
.nc-link svg { width: 15px; height: 15px; flex: none }`,
  },
};

const THEME = `<script>var T=new URLSearchParams(location.search).get('theme')||'light';document.documentElement.dataset.theme=T;addEventListener('DOMContentLoaded',function(){document.querySelectorAll('.theme button').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.v===T))})})</script>`;
const pages = [];
for (const [v, d] of Object.entries(V)) for (const dev of ['desktop', 'phone']) {
  let h = LIVE[dev];
  const re = /<div class="chat-head-actions">[\s\S]*?<\/button><\/div><\/div>/;
  if (!re.test(h)) throw new Error('chat-head-actions not found in ' + dev);
  h = h.replace(re, `<div class="chat-head-actions">${d.actions}</div></div>`);
  if (d.above) h = h.replace('<div class="chat-foot">', d.above + '<div class="chat-foot">');
  h = h.replace('</head>', `${THEME}<link rel="stylesheet" href="src/live.css"><style>${d.css}</style></head>`);
  fs.writeFileSync(`${OUT}${v}-${dev}.html`, h);
  pages.push(`${v}-${dev}`);
}
module.exports = Object.keys(V);
if (require.main === module) console.log(pages.join('\n'));
