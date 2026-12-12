// Stagebase "Add to calendar" chooser options. Tapping "Add to calendar" asks which calendar to use:
// "Apple Calendar / Outlook" (the .ics file at /api/events/<id>/ics) or "Google Calendar"
// (/api/events/<id>/gcal). live-*.html / live.css are the rendered pages captured from
// https://stagebase.app by capture.cjs. Each variant adds the chooser on top of the live markup and a few
// rules on top of live.css. Open any page with ?theme=dark for the dark palette.
//   1-sheet    shared overlay: .fb-sheet bottom sheet on the phone, 560px centered dialog at >= 720px
//   2-popover  square menu anchored under the tapped button
//   3-split    the tapped button expands in place into "Apple / Outlook" + "Google" + X
const fs = require('fs');
const OUT = __dirname + '/../';
const PAGES = ['home-phone', 'detail-phone', 'detail-desktop'];
const LIVE = Object.fromEntries(PAGES.map(p => [p, fs.readFileSync(`${__dirname}/live-${p}.html`, 'utf8')]));

// Lucide icons
const sv = (p, w = 2.6) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const DOWNLOAD = sv('<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>');
const EXTERNAL = sv('<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>');
const X = sv('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', 3);

// The tapped button per page, and the event it belongs to
const TARGET = {
  'home-phone': { re: /<a class="act-btn" href="\/api\/events\/([^/]+)\/gcal"[\s\S]*?<\/a>/, name: 'Pho Cao Open Mic', when: 'Sun Dec 13 · 6:30 PM', det: false },
  'detail-phone': { re: /<a class="det-btn det-btn-pri" href="\/api\/events\/([^/]+)\/gcal"[\s\S]*?<\/a>/, name: 'Ugly Sweater Open Mic', when: 'Sat Dec 12 · 7:00 PM', det: true },
  'detail-desktop': { re: /<a class="det-btn det-btn-pri" href="\/api\/events\/([^/]+)\/gcal"[\s\S]*?<\/a>/, name: 'Ugly Sweater Open Mic', when: 'Sat Dec 12 · 7:00 PM', det: true },
};

const opts = (id, cls) => `
<a class="${cls}" href="/api/events/${id}/ics" download><span class="${cls}-ico">${DOWNLOAD}</span><span class="${cls}-txt"><b>Apple Calendar / Outlook</b><small>Downloads a calendar file</small></span></a>
<a class="${cls}" href="/api/events/${id}/gcal" target="_blank" rel="noreferrer"><span class="${cls}-ico">${EXTERNAL}</span><span class="${cls}-txt"><b>Google Calendar</b><small>Opens in your browser</small></span></a>`;

const V = {
  '1-sheet': {
    swap: (btn) => btn,
    body: (id, t) => `<div class="fb-scrim" aria-hidden="true"></div><section class="fb-sheet cal-sheet" role="dialog" aria-modal="true" aria-label="Add to calendar"><div class="fb-head"><div><h3 class="fb-title" data-t="Add to calendar">Add to calendar</h3></div><button type="button" class="fb-x" aria-label="Close">${X}</button></div><p class="fb-sub cal-sub"><b>${t.name}</b><br>${t.when}</p><div class="cal-opts">${opts(id, 'cal-opt')}</div></section>`,
    css: `
.cal-sub { margin: 0 0 16px }
.cal-sub b { color: var(--text); font-weight: 800 }
.cal-opts { display: flex; flex-direction: column; border: 3px solid var(--ink1); background: var(--paper) }
.cal-opt { display: flex; align-items: center; gap: 14px; min-height: 68px; padding: 12px 14px; color: var(--text); text-decoration: none }
.cal-opt + .cal-opt { border-top: 2px solid var(--ink2) }
.cal-opt-ico { flex: none; width: 42px; height: 42px; display: flex; align-items: center; justify-content: center; background: var(--tint); color: var(--ink3) }
.cal-opt-ico svg { width: 22px; height: 22px }
.cal-opt-txt { display: flex; flex-direction: column; gap: 4px; min-width: 0 }
.cal-opt-txt b { font: 800 16px/1.2 var(--font-body); text-transform: uppercase; letter-spacing: .5px }
.cal-opt-txt small { font-size: 14px; color: var(--muted); line-height: 1.3 }`,
  },
  '2-popover': {
    // The menu lives at the end of <body> (home cards clip their overflow) and is placed under the tapped
    // button on load, as a portal would place it.
    swap: (btn) => btn.replace('class="', 'class="cal-on '),
    body: (id) => `<div class="cal-pop" role="menu">${opts(id, 'cal-mi')}</div><script>addEventListener('load',function(){var b=document.querySelector('.cal-on').getBoundingClientRect(),m=document.querySelector('.cal-pop');m.style.left=(b.left+scrollX)+'px';m.style.top=(b.bottom+scrollY+6)+'px'})</script>`,
    css: `
.acts a.cal-on { background: var(--tint) }
.det-acts a.cal-on { box-shadow: 3px 3px 0 var(--ink2) }
.cal-pop { position: absolute; z-index: 150; width: 300px; display: flex; flex-direction: column;
  background: var(--paper); border: 3px solid var(--ink1); box-shadow: 4px 4px 0 var(--ink2) }
.cal-mi { display: flex; align-items: center; gap: 12px; min-height: 58px; padding: 9px 12px; color: var(--text); text-decoration: none; white-space: normal; text-transform: none; letter-spacing: 0 }
.cal-mi + .cal-mi { border-top: 2px solid var(--ink2) }
.cal-mi-ico { flex: none; width: 20px; height: 20px; color: var(--ink3) }
.cal-mi-ico svg { width: 20px; height: 20px }
.cal-mi-txt { display: flex; flex-direction: column; gap: 3px }
.cal-mi-txt b { white-space: nowrap; font: 800 14px/1.2 var(--font-body); text-transform: uppercase; letter-spacing: .5px }
.cal-mi-txt small { font: 400 13px/1.3 var(--font-body); color: var(--muted) }`,
  },
  '3-split': {
    swap: (btn, id, t) => {
      const c = t.det ? 'det-btn' : 'act-btn';
      return `<div class="cal-split${t.det ? ' cal-split-det' : ''}">` +
        `<a class="${c} cal-sp" href="/api/events/${id}/ics" download>${DOWNLOAD}Apple / Outlook</a>` +
        `<a class="${c} cal-sp" href="/api/events/${id}/gcal" target="_blank" rel="noreferrer">${EXTERNAL}Google</a>` +
        `<button type="button" class="cal-sx" aria-label="Close">${X}</button></div>`;
    },
    css: `
.cal-split { grid-column: 1 / -1; display: flex; border: 3px solid var(--ink1); background: var(--paper) }
.acts .cal-split a.act-btn.cal-sp, .det-acts .cal-split a.det-btn.cal-sp { flex: 1 1 auto; min-width: 0; border: 0; padding-left: 8px; padding-right: 8px }
.cal-split .cal-sp + .cal-sp { border-left: 2px solid var(--ink2) !important }
.cal-split-det { background: var(--ink1) }
.cal-split-det .det-btn.cal-sp { background: var(--ink1); color: var(--on1) }
.cal-split-det .cal-sp + .cal-sp { border-left-color: var(--on1) !important }
.acts .cal-split button.cal-sx, .cal-sx { flex: none; width: 44px; padding: 0; border: 0; border-left: 3px solid var(--ink1); background: var(--paper); color: var(--text); display: flex; align-items: center; justify-content: center; cursor: pointer }
.cal-sx svg { width: 18px; height: 18px }
.acts .cal-split button.cal-sx svg { width: 18px; height: 18px }
.acts > .cal-split ~ button, .det-acts > .cal-split ~ button { grid-column: 1 / -1 }`,
  },
};

const THEME = `<script>var T=new URLSearchParams(location.search).get('theme')||'light';document.documentElement.dataset.theme=T;addEventListener('DOMContentLoaded',function(){document.querySelectorAll('.theme button').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.v===T))})});addEventListener('load',function(){var a=document.querySelector('[data-cal-scroll]');if(a)scrollTo(0,a.getBoundingClientRect().top+scrollY-+a.dataset.calScroll)})</script>`;
const pages = [];
for (const [v, d] of Object.entries(V)) for (const pg of PAGES) {
  let h = LIVE[pg];
  const t = TARGET[pg];
  const m = h.match(t.re);
  if (!m) throw new Error('button not found in ' + pg);
  const id = m[1];
  h = h.replace(t.re, d.swap(m[0], id, t));
  // home: bring the first card's buttons to mid-screen so a menu has room below
  if (pg === 'home-phone') h = h.replace('<article class="card"', '<article data-cal-scroll="250" class="card"');
  if (d.body) h = h.replace('</body>', d.body(id, t) + '</body>');
  h = h.replace('</head>', `${THEME}<link rel="stylesheet" href="src/live.css"><style>${d.css}</style></head>`);
  fs.writeFileSync(`${OUT}${v}-${pg}.html`, h);
  pages.push(`${v}-${pg}`);
}
module.exports = { variants: Object.keys(V), pages: PAGES };
if (require.main === module) console.log(pages.join('\n'));
