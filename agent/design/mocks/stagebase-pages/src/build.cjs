// Stagebase page mocks: home (2 options), event detail (3 options), OG event images (3 options) + OG home.
// Palette G (Reflect indigo mono). Run: node build.js  -> writes ../*.html
const fs = require('fs');
const OUT = __dirname + '/../';

const grain = (r, g, b, a) => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='1.1' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 0 0 0 ${a} 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`;
const L = { blend: 'multiply', grain: grain(.3, .28, .35, .5), 'grain-op': '.35', 'blob-op': '.9', 'shape-op': '.35',
  paper: '#f2f2f6', text: '#16154a', muted: '#45447a', ink1: '#6b6bf5', ink2: '#a9a9ff', ink3: '#3d3dc4', mis: '#a9a9ff', on1: '#0f0f11', tint: '#dedefc', ask: '#6b6bf5', onask: '#0f0f11' };
const D = { blend: 'screen', grain: grain(.85, .8, .95, .5), 'grain-op': '.12', 'blob-op': '.75', 'shape-op': '.4',
  paper: '#0f0f11', text: '#e8e8ea', muted: '#a9a9c4', ink1: '#8080ff', ink2: '#4b4bd6', ink3: '#b3b3ff', mis: '#4b4bd6', on1: '#0f0f11', tint: '#1b1b38', ask: '#8080ff', onask: '#0f0f11' };
const decl = o => Object.entries(o).map(([k, v]) => `--${k}:${v}`).join('; ');
const PAL = `:root{${decl(L)}; color-scheme:light}
:root[data-theme="dark"]{${decl(D)}; color-scheme:dark}`;

const I = {
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4"/><path d="M16 2v4"/><path d="M21 13V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8"/><path d="M3 10h18"/><path d="M16 19h6"/><path d="M19 16v6"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v13"/><path d="m16 6-4-4-4 4"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
  chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
  ext: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>',
  repeat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  ticket: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="square"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>',
};
const ST = {
  confirmed: ['Confirmed', '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.5" fill="currentColor"/></svg>', 'The venue lists this date on its own calendar, checked in the last 30 days.'],
  likely: ['Likely', '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="8" cy="8" r="6"/><path d="M8 2a6 6 0 0 0 0 12Z" fill="currentColor"/></svg>', 'The venue lists the weekly schedule, but nothing dated for this week.'],
  unverified: ['Unverified', '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="2.6 2.2"><circle cx="8" cy="8" r="6"/></svg>', 'We only found this on a listing site. Check with the venue before you go.'],
};

// Sample data (fictional venues, same as the approved look mock).
const EV = [
  { slug: 'laugh-lab-open-mic', t: ['7:00', 'PM'], name: 'Laugh Lab Open Mic', venue: 'The Dented Kettle', addr: '418 S Mill Ave, Tempe', city: 'Tempe', cat: 'Comedy', tags: ['free', '21+', 'signup required'], st: 'confirmed',
    rec: 'Every Thursday', signup: 'List opens 6:30 PM at the bar. 5 minutes each.', host: 'Dana R.', cost: 'Free',
    desc: 'A weekly comedy open mic in the back room. New comics welcome; the list fills by 7. Five minutes each, light flashes at four. Food and drinks at the bar.',
    src: { name: 'thedentedkettle.com/events', kind: 'Venue website', quote: '“Laugh Lab — comedy open mic every Thursday, sign-up 6:30, mic 7pm.”', checked: 'Dec 10, 2026' },
    more: ['Thu Dec 18', 'Thu Dec 25', 'Thu Jan 1'] },
  { slug: 'rust-belt-blues-jam', t: ['8:00', 'PM'], name: 'Rust Belt Blues Jam', venue: 'Brass Gecko Lounge', addr: '2201 N 7th St, Phoenix', city: 'Phoenix', cat: 'Blues jam', tags: ['free', '21+', 'backline'], st: 'likely' },
  { slug: 'wordfire-poetry-night', t: ['8:30', 'PM'], name: 'Wordfire Poetry Night', venue: 'The Paper Moth', addr: '60 W Main St, Mesa', city: 'Mesa', cat: 'Poetry', tags: ['all ages', 'signup required'], st: 'unverified' },
];
const E0 = EV[0];
const SH = ['width:120px;height:120px;right:-24px;bottom:-46px;border-radius:50%;background:radial-gradient(circle,var(--ink2) 1.6px,transparent 2.1px) 0 0/6px 6px',
  'width:90px;height:90px;right:-26px;top:40px;background:var(--ink2);opacity:var(--shape-op);transform:rotate(24deg)',
  'width:0;height:0;right:-6px;bottom:-10px;border-left:60px solid transparent;border-right:60px solid transparent;border-bottom:96px solid var(--ink3);opacity:var(--shape-op)'];

const BASE = `
*{box-sizing:border-box} html,body{margin:0}
body{background:var(--paper);color:var(--text);font-family:Archivo,system-ui,sans-serif;font-size:16px;line-height:1.4;overflow-x:clip;-webkit-text-size-adjust:100%}
body::after{content:"";position:fixed;inset:0;pointer-events:none;z-index:80;opacity:var(--grain-op);mix-blend-mode:var(--blend);background-image:var(--grain)}
svg{display:block} a{color:inherit}
.wrap{max-width:1180px;margin:0 auto;padding:0 16px}
.mis{position:relative;isolation:isolate;color:var(--ink1)}
.mw{color:var(--ink1);text-shadow:3px 3px 0 var(--mis)}
.mis::before{content:attr(data-t);position:absolute;left:3px;top:2px;white-space:nowrap;color:var(--mis);mix-blend-mode:var(--blend);z-index:-1}
header.top{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:14px 0;border-bottom:4px solid var(--ink1)}
.brand{font-family:"Archivo Black",sans-serif;font-size:24px;line-height:1;text-decoration:none;letter-spacing:-.5px;text-transform:uppercase}
.status{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:1px;color:var(--text)}
.status svg{width:15px;height:15px}
.cat{flex:none;font-weight:800;text-transform:uppercase;letter-spacing:2px;font-size:12px;background:var(--ink1);color:var(--on1);padding:4px 7px;transform:rotate(-2deg);display:inline-block}
.tags{display:flex;flex-wrap:wrap;gap:6px}
.tags span{font-size:12px;word-spacing:3px;font-weight:800;text-transform:uppercase;letter-spacing:.5px;border-bottom:3px solid var(--mis);padding:0 1px}
.btn{display:flex;align-items:center;justify-content:center;gap:6px;background:var(--paper);color:var(--text);border:3px solid var(--ink1);padding:9px 8px;font:800 14px Archivo,sans-serif;text-transform:uppercase;letter-spacing:.5px;text-decoration:none;white-space:nowrap}
.btn svg{width:18px;height:18px;flex:none} .btn.pri{background:var(--ink1);color:var(--on1)}
.ask{position:fixed;right:14px;bottom:14px;z-index:90;width:88px;height:88px;border-radius:50%;border:none;background:var(--ask);color:var(--onask);font:400 19px/1 "Archivo Black",sans-serif;text-transform:uppercase;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;box-shadow:-5px 4px 0 var(--ink1);transform:rotate(-8deg)}
.ask svg{width:24px;height:24px}
.ey{font-weight:800;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:var(--muted)}
`;
const page = (title, css, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title><link href="https://fonts.googleapis.com/css2?family=Archivo+Black&family=Archivo:wght@400;600;800&display=swap" rel="stylesheet">
<script>(function(){var t=new URLSearchParams(location.search).get('theme');if(t)document.documentElement.dataset.theme=t;})();</script>
<style>${PAL}${BASE}${css}</style></head><body>${body}</body></html>`;
const header = `<header class="top"><a class="brand mis" data-t="Stagebase" href="#">Stagebase</a><span class="ey">Valley open mics</span></header>`;
const weekStrip = `<nav class="week">${['Today 11', 'Fri 12', 'Sat 13', 'Sun 14', 'Mon 15', 'Tue 16', 'Wed 17'].map((d, i) => { const [w, n] = d.split(' '); return `<span class="day${i === 0 ? ' on' : ''}"><b>${w}</b><i>${n}</i></span>`; }).join('')}</nav>`;
const WEEKCSS = `.week{display:grid;grid-template-columns:repeat(7,1fr);margin:16px 0 0;border:3px solid var(--ink1)}
.day{display:flex;flex-direction:column;align-items:center;padding:8px 0}.day+.day{border-left:3px solid var(--ink1)}
.day b{font-weight:800;font-size:11px;letter-spacing:1px;text-transform:uppercase}.day i{font:normal 22px "Archivo Black",sans-serif}
.day.on{background:var(--ink1);color:var(--on1)}
.poster{position:relative;isolation:isolate;overflow:hidden;padding:16px 0 12px}
.poster h1{font-family:"Archivo Black",sans-serif;font-weight:400;text-transform:uppercase;margin:0;line-height:.85;font-size:clamp(44px,13vw,120px);letter-spacing:-.04em}
.poster .blob{position:absolute;z-index:-1;width:160px;height:160px;right:-40px;top:-30px;border-radius:50%;background:var(--ink2);opacity:var(--blob-op);mix-blend-mode:var(--blend)}
.search{display:flex;align-items:center;gap:10px;background:var(--tint);padding:11px 12px;border:3px solid var(--ink1);font:800 18px Archivo;text-transform:uppercase;color:var(--muted)}
.search svg{width:22px;height:22px}`;

const actsCard = `<span class="btn">${I.cal}Add to calendar</span><span class="btn">${I.bell}Remind me</span>`;
// ---------- HOME A: current cards, whole card links to detail, source line on card
const homeA = page('Stagebase — Home A: tappable cards with source line', WEEKCSS + `
.grid{display:grid;grid-template-columns:1fr;margin:12px 0 130px;border-left:3px solid var(--ink1);border-top:3px solid var(--ink1)}
.card{position:relative;isolation:isolate;overflow:hidden;display:block;text-decoration:none;padding:16px 16px 14px;border-right:3px solid var(--ink1);border-bottom:3px solid var(--ink1)}
.card .shape{position:absolute;z-index:-1;mix-blend-mode:var(--blend)}
.r1{display:flex;justify-content:space-between;align-items:flex-start}
.time{font-family:"Archivo Black",sans-serif;font-size:34px;line-height:1}.ap{font:17px "Archivo Black";margin-left:4px;color:var(--ink1)}
.card h3{font-family:"Archivo Black",sans-serif;font-weight:400;text-transform:uppercase;font-size:25px;line-height:.98;margin:10px 0 8px;max-width:16ch}
.where{display:flex;gap:6px;font-weight:600;margin:0 0 10px}.where svg{width:17px;height:17px;margin-top:2px;flex:none}
.where b{font-weight:800;text-transform:uppercase;font-size:13px;letter-spacing:1px;margin-left:6px}
.r3{display:flex;justify-content:space-between;align-items:center;gap:8px}
.card .acts{display:grid;grid-template-columns:1fr 1fr;gap:8px}.card .btn{font-size:13px;padding:7px 6px}.card .btn svg{width:17px;height:17px}
.foot{display:flex;justify-content:space-between;align-items:center;margin-top:12px}
.src{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:600;color:var(--muted)}.src svg{width:15px;height:15px}
.go{display:flex;align-items:center;gap:2px;font-weight:800;font-size:13px;text-transform:uppercase;letter-spacing:1px;color:var(--ink1)}.go svg{width:18px;height:18px}
`, `<div class="wrap">${header}${weekStrip}<section class="poster"><span class="blob"></span><h1 class="mis" data-t="Tonight">Tonight</h1></section>
<div class="search">${I.search}Search</div>
<main class="grid">${EV.map((e, i) => `<a class="card" href="#"><span class="shape" style="${SH[i]}"></span>
<div class="r1"><span><span class="time mis" data-t="${e.t[0]}">${e.t[0]}</span><small class="ap">${e.t[1]}</small></span><span class="cat">${e.cat}</span></div>
<h3>${e.name}</h3><div class="where">${I.pin}<span>${e.venue}<b>${e.city}</b></span></div>
<div class="r3"><div class="tags">${e.tags.map(x => `<span>${x}</span>`).join('')}</div><span class="status">${ST[e.st][1]}${ST[e.st][0]}</span></div>
<div class="acts" style="margin-top:14px">${actsCard}</div><div class="foot"><span class="src">${I.link}${e.st === 'unverified' ? 'Source: listing site' : 'Source: venue website'}</span><span class="go">Details${I.chev}</span></div></a>`).join('')}</main></div>
<button class="ask">${I.chat}Ask</button>`);

// ---------- HOME B: compact rows, tap a row for details
const homeB = page('Stagebase — Home B: compact rows', WEEKCSS + `
.list{margin:12px 0 130px;border:3px solid var(--ink1)}
.row{display:grid;grid-template-columns:74px 1fr 22px;gap:12px;align-items:center;padding:14px 12px;text-decoration:none}
.row+.row{border-top:3px solid var(--ink1)}
.tm{font-family:"Archivo Black",sans-serif;font-size:24px;line-height:1}.tm small{display:block;font-size:13px;color:var(--ink1);margin-top:2px}
.nm{font-family:"Archivo Black",sans-serif;text-transform:uppercase;font-size:18px;line-height:1}
.mt{display:flex;flex-wrap:wrap;gap:4px 10px;margin-top:6px;font-weight:600;font-size:14px;color:var(--muted);align-items:center}
.mt .cat{font-size:10px;padding:2px 5px;transform:none}
.row>svg{width:22px;height:22px;color:var(--ink1)}
`, `<div class="wrap">${header}${weekStrip}<section class="poster"><span class="blob"></span><h1 class="mis" data-t="Tonight">Tonight</h1></section>
<div class="search">${I.search}Search</div>
<main class="list">${[...EV, { t: ['9:00', 'PM'], name: 'Monsoon Jam Session', venue: 'Juniper Static', city: 'Scottsdale', cat: 'Open jam', st: 'likely' }].map(e => `<a class="row" href="#"><span class="tm mis" data-t="${e.t[0]}">${e.t[0]}<small>${e.t[1]}</small></span>
<span><span class="nm">${e.name}</span><span class="mt"><span class="cat">${e.cat}</span>${e.venue} · ${e.city}<span class="status">${ST[e.st][1]}${ST[e.st][0]}</span></span></span>${I.chev}</a>`).join('')}</main></div>
<button class="ask">${I.chat}Ask</button>`);

// shared detail parts
const crumbs = `<nav class="crumb"><a href="#">${I.back}All events</a><a href="#" class="sh" aria-label="Share">${I.share}</a></nav>`;
const CRUMBCSS = `.crumb{display:flex;justify-content:space-between;align-items:center;padding:12px 0}
.crumb a{display:flex;align-items:center;gap:4px;font-weight:800;text-transform:uppercase;font-size:14px;letter-spacing:1px;text-decoration:none}
.crumb svg{width:20px;height:20px}.crumb .sh{border:3px solid var(--ink1);padding:6px}
.desc{font:400 17px/1.55 Archivo,system-ui,sans-serif;margin:0}
.acts{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.src-box{border:3px solid var(--ink1);background:var(--tint);padding:14px}
.src-box h2{font:400 18px "Archivo Black";text-transform:uppercase;margin:0 0 10px;display:flex;flex-wrap:wrap;gap:6px 10px;justify-content:space-between;align-items:center}
.src-box .why{margin:0 0 12px;font-size:15px}
.src-box blockquote{margin:0 0 12px;padding:8px 12px;border-left:4px solid var(--ink1);background:var(--paper);font:400 15px/1.5 Archivo}
.src-box .lk{display:flex;align-items:center;gap:6px;font-weight:800;color:var(--text);word-break:break-all}
.src-box .lk svg{width:16px;height:16px;flex:none;color:var(--ink1)}
.src-box .meta{margin-top:6px;font-size:13px;font-weight:600;color:var(--muted)}
.more h2{font:400 18px "Archivo Black";text-transform:uppercase;margin:0 0 8px}
.more ul{list-style:none;margin:0;padding:0;border:3px solid var(--ink1)}
.more li{display:flex;justify-content:space-between;padding:10px 12px;font-weight:800;text-transform:uppercase;font-size:14px}
.more li+li{border-top:3px solid var(--ink1)}.more li span{color:var(--muted);font-weight:600;text-transform:none}
.report{display:block;text-align:center;margin:18px 0 130px;font-weight:600;font-size:14px;color:var(--muted)}`;
const srcBox = e => `<section class="src-box"><h2>Where this comes from<span class="status">${ST[e.st][1]}${ST[e.st][0]}</span></h2>
<p class="why">${ST[e.st][2]}</p><blockquote>${e.src.quote}</blockquote>
<a class="lk" href="#">${I.ext}${e.src.name}</a><div class="meta">${e.src.kind} · checked ${e.src.checked}</div></section>`;
const moreBox = e => `<section class="more"><h2>Next dates</h2><ul>${e.more.map(d => `<li>${d}<span>7:00 PM</span></li>`).join('')}</ul></section>`;
const actions = `<div class="acts"><a class="btn pri" href="#">${I.cal}Add to calendar</a><a class="btn" href="#">${I.bell}Remind me</a></div>`;
const report = `<a class="report" href="#">Something wrong? Tell us</a>`;

// ---------- DETAIL A: poster hero
const detA = page('Stagebase — Detail A: poster', CRUMBCSS + `
.hero{position:relative;isolation:isolate;overflow:hidden;padding:18px 16px 20px;background:var(--ink1);color:var(--on1);margin:0 -16px}
.hero .b1{position:absolute;z-index:-1;width:200px;height:200px;right:-60px;top:-50px;border-radius:50%;background:var(--ink2);mix-blend-mode:var(--blend)}
.hero .b2{position:absolute;z-index:-1;width:150px;height:110px;right:20px;bottom:-20px;background:radial-gradient(circle,var(--paper) 1.6px,transparent 2.1px) 0 0/7px 7px;opacity:.5}
.hero .cat{background:var(--paper);color:var(--text)}
.hero h1{font:400 44px/.9 "Archivo Black",sans-serif;text-transform:uppercase;letter-spacing:-.03em;margin:14px 0 14px;max-width:11ch}
.hero .when{font:400 22px/1.1 "Archivo Black",sans-serif;text-transform:uppercase}
.hero .rec{font-weight:800;text-transform:uppercase;letter-spacing:1px;font-size:13px;margin-top:6px}
.body{display:flex;flex-direction:column;gap:18px;padding-top:18px}
.facts{display:grid;gap:10px}
.fact{display:flex;gap:10px;align-items:flex-start;font-weight:600}.fact svg{width:20px;height:20px;flex:none;color:var(--ink1);margin-top:1px}
.fact b{display:block;font-weight:800}
`, `<div class="wrap">${header}${crumbs}
<section class="hero"><span class="b1"></span><span class="b2"></span><span class="cat">${E0.cat}</span><h1>${E0.name}</h1>
<div class="when">Thu Dec 11 · 7:00 PM</div><div class="rec">${E0.rec}</div></section>
<div class="body">${actions}
<div class="facts"><div class="fact">${I.pin}<span><b>${E0.venue}</b>${E0.addr}</span></div>
<div class="fact">${I.clock}<span><b>Sign-up</b>${E0.signup}</span></div>
<div class="fact">${I.user}<span><b>Host</b>${E0.host}</span></div>
<div class="fact">${I.ticket}<span><b>Cost</b>${E0.cost} · 21+</span></div></div>
<p class="desc">${E0.desc}</p>
<div class="tags">${E0.tags.map(x => `<span>${x}</span>`).join('')}</div>
${srcBox(E0)}${moreBox(E0)}${report}</div></div><button class="ask">${I.chat}Ask</button>`);

// ---------- DETAIL B: ticket stub
const detB = page('Stagebase — Detail B: ticket stub', CRUMBCSS + `
.tk{position:relative;border:3px solid var(--ink1);background:var(--paper);margin-top:4px}
.tk .top{position:relative;isolation:isolate;overflow:hidden;padding:16px}
.tk .top .dots{position:absolute;z-index:-1;right:-20px;top:-20px;width:140px;height:140px;border-radius:50%;background:radial-gradient(circle,var(--ink2) 1.6px,transparent 2.1px) 0 0/6px 6px}
.tk h1{font:400 34px/.92 "Archivo Black",sans-serif;text-transform:uppercase;margin:12px 0 0;max-width:12ch}
.tk .perf{position:relative;border-top:3px dashed var(--ink1);margin:0 14px}
.tk .perf::before,.tk .perf::after{content:"";position:absolute;top:-14px;width:24px;height:24px;border-radius:50%;background:var(--paper);border:3px solid var(--ink1)}
.tk .perf::before{left:-30px;clip-path:inset(0 0 0 50%)}.tk .perf::after{right:-30px;clip-path:inset(0 50% 0 0)}
.tk dl{display:grid;grid-template-columns:1fr 1fr;margin:0}
.tk dl div{padding:12px 16px}.tk dl div:nth-child(odd){border-right:3px solid var(--ink1)}
.tk dl div:nth-child(n+3){border-top:3px solid var(--ink1)}
.tk dt{font-weight:800;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:var(--muted)}
.tk dd{margin:2px 0 0;font:400 20px/1.1 "Archivo Black";text-transform:uppercase}
.tk dd small{display:block;font:600 14px Archivo;text-transform:none;margin-top:2px}
.body{display:flex;flex-direction:column;gap:18px;padding-top:16px}
`, `<div class="wrap">${header}${crumbs}
<section class="tk"><div class="top"><span class="dots"></span><span class="cat">${E0.cat}</span><h1 class="mw">${E0.name}</h1></div>
<div class="perf"></div>
<dl><div><dt>Date</dt><dd>Thu Dec 11<small>${E0.rec}</small></dd></div><div><dt>Mic at</dt><dd>7:00 PM<small>Sign-up 6:30 PM</small></dd></div>
<div><dt>Where</dt><dd>${E0.venue}<small>${E0.addr}</small></dd></div><div><dt>Cost</dt><dd>Free<small>21+ · host ${E0.host}</small></dd></div></dl></section>
<div class="body">${actions}<p class="desc">${E0.desc}</p><div class="tags">${E0.tags.map(x => `<span>${x}</span>`).join('')}</div>
${srcBox(E0)}${moreBox(E0)}${report}</div></div><button class="ask">${I.chat}Ask</button>`);

// ---------- DETAIL C: info sheet (joined tiles, source pinned near top)
const detC = page('Stagebase — Detail C: info sheet, source up top', CRUMBCSS + `
.ttl{padding:6px 0 14px;position:relative;isolation:isolate;overflow:hidden}
.ttl .blob{position:absolute;z-index:-1;width:120px;height:120px;right:-30px;top:-10px;background:var(--ink2);opacity:var(--shape-op);transform:rotate(20deg);mix-blend-mode:var(--blend)}
.ttl h1{font:400 40px/.9 "Archivo Black",sans-serif;text-transform:uppercase;margin:10px 0 10px;letter-spacing:-.02em}
.verd{display:flex;align-items:center;gap:10px;justify-content:space-between;border:3px solid var(--ink1);padding:10px 12px;background:var(--tint)}
.verd .s{font-size:14px;font-weight:600}.verd a{display:flex;align-items:center;gap:4px;font-weight:800;font-size:13px;text-transform:uppercase;letter-spacing:1px;white-space:nowrap}
.verd a svg{width:15px;height:15px}
.tiles{display:grid;grid-template-columns:1fr 1fr;border:3px solid var(--ink1);margin-top:14px}
.tile{padding:12px 14px}.tile:nth-child(odd){border-right:3px solid var(--ink1)}.tile:nth-child(n+3){border-top:3px solid var(--ink1)}
.tile.w{grid-column:1/-1;border-right:0}
.tile .k{font-weight:800;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:var(--muted)}
.tile .v{font:400 19px/1.1 "Archivo Black";text-transform:uppercase;margin-top:3px}.tile .v small{display:block;font:600 14px Archivo;text-transform:none;margin-top:2px}
.body{display:flex;flex-direction:column;gap:18px;padding-top:16px}
`, `<div class="wrap">${header}${crumbs}
<section class="ttl"><span class="blob"></span><span class="cat">${E0.cat}</span><h1 class="mw">${E0.name}</h1>
<div class="verd"><span class="status">${ST[E0.st][1]}${ST[E0.st][0]}</span><span class="s">Venue site, checked Dec 10</span><a href="#">Source${I.ext}</a></div></section>
<div class="tiles"><div class="tile"><div class="k">When</div><div class="v">Thu 7:00 PM<small>${E0.rec}</small></div></div>
<div class="tile"><div class="k">Sign-up</div><div class="v">6:30 PM<small>At the bar, 5 min each</small></div></div>
<div class="tile w"><div class="k">Where</div><div class="v">${E0.venue}<small>${E0.addr}</small></div></div>
<div class="tile"><div class="k">Cost</div><div class="v">Free<small>21+</small></div></div>
<div class="tile"><div class="k">Host</div><div class="v">${E0.host}<small>Ask at the bar</small></div></div></div>
<div class="body">${actions}<p class="desc">${E0.desc}</p><div class="tags">${E0.tags.map(x => `<span>${x}</span>`).join('')}</div>
${srcBox(E0)}${moreBox(E0)}${report}</div></div><button class="ask">${I.chat}Ask</button>`);

// ---------- OG images 1200x630
const OGCSS = `body{width:1200px;height:630px;overflow:hidden}body::after{position:absolute}`;
const ogA = page('OG A: poster', OGCSS + `
.o{position:relative;isolation:isolate;overflow:hidden;width:1200px;height:630px;background:var(--ink1);color:var(--on1);padding:56px 64px;display:flex;flex-direction:column}
.o .b1{position:absolute;z-index:-1;width:520px;height:520px;right:-140px;top:-160px;border-radius:50%;background:var(--ink2);mix-blend-mode:var(--blend)}
.o .b2{position:absolute;z-index:-1;width:420px;height:260px;right:60px;bottom:-40px;background:radial-gradient(circle,var(--paper) 3px,transparent 3.8px) 0 0/16px 16px;opacity:.45}
.o .cat{background:var(--paper);color:var(--text);font-size:24px;padding:8px 14px;align-self:flex-start}
.o h1{font:400 104px/.88 "Archivo Black";text-transform:uppercase;letter-spacing:-.03em;margin:28px 0 auto;max-width:10ch}
.o .bot{display:flex;justify-content:space-between;align-items:flex-end}
.o .when{font:400 40px/1.1 "Archivo Black";text-transform:uppercase}.o .at{font:800 28px Archivo;margin-top:6px}
.o .brand{font:400 34px "Archivo Black";text-transform:uppercase;background:var(--paper);color:var(--ink1);padding:6px 12px}
`, `<div class="o"><span class="b1"></span><span class="b2"></span><span class="cat">${E0.cat}</span><h1>${E0.name}</h1>
<div class="bot"><div><div class="when">Thursdays · 7 PM</div><div class="at">${E0.venue} · ${E0.city}</div></div><span class="brand">Stagebase</span></div></div>`);
const ogB = page('OG B: ticket', OGCSS + `
.o{width:1200px;height:630px;background:var(--paper);padding:48px;display:flex}
.t{flex:1;display:grid;grid-template-columns:1fr 300px;border:6px solid var(--ink1);position:relative;isolation:isolate;overflow:hidden}
.t .l{padding:40px 44px;display:flex;flex-direction:column;position:relative;isolation:isolate}
.t .dots{position:absolute;z-index:-1;left:380px;top:-80px;width:360px;height:360px;border-radius:50%;background:radial-gradient(circle,var(--ink2) 3px,transparent 3.8px) 0 0/13px 13px}
.t .cat{font-size:22px;padding:7px 12px;align-self:flex-start}
.t h1{font:400 84px/.9 "Archivo Black";text-transform:uppercase;margin:24px 0 auto;max-width:10ch}
.t .at{font:800 28px Archivo}
.t .r{border-left:6px dashed var(--ink1);background:var(--ink1);color:var(--on1);display:flex;flex-direction:column;justify-content:space-between;padding:40px 30px}
.t .r .d{font:400 54px/1.02 "Archivo Black";text-transform:uppercase}.t .r .d small{display:block;font-size:30px;margin-top:10px}
.t .r .brand{font:400 30px "Archivo Black";text-transform:uppercase}
`, `<div class="o"><div class="t"><div class="l"><span class="dots"></span><span class="cat">${E0.cat}</span><h1 class="mw">${E0.name}</h1>
<div class="at">${E0.venue} · ${E0.city}</div></div><div class="r"><div class="d">Thu<br>7 PM<small>Every week</small></div><div class="brand">Stagebase</div></div></div></div>`);
const ogC = page('OG C: split time', OGCSS + `
.o{width:1200px;height:630px;background:var(--paper);display:grid;grid-template-columns:440px 1fr}
.o .lft{position:relative;isolation:isolate;overflow:hidden;background:var(--tint);border-right:6px solid var(--ink1);display:flex;flex-direction:column;justify-content:center;padding:0 48px}
.o .lft .b{position:absolute;z-index:-1;width:300px;height:300px;left:-80px;bottom:-110px;border-radius:50%;background:var(--ink2);mix-blend-mode:var(--blend)}
.o .day{font:800 34px Archivo;text-transform:uppercase;letter-spacing:4px}
.o .tm{font:400 124px/.9 "Archivo Black"}.o .ap{font:400 40px "Archivo Black";color:var(--ink1)}
.o .rgt{padding:56px 56px 48px;display:flex;flex-direction:column}
.o .cat{font-size:22px;padding:7px 12px;align-self:flex-start}
.o h1{font:400 76px/.92 "Archivo Black";text-transform:uppercase;margin:24px 0 auto}
.o .at{font:800 28px Archivo}.o .brand{font:400 28px "Archivo Black";text-transform:uppercase;color:var(--ink1);margin-top:14px}
`, `<div class="o"><div class="lft"><span class="b"></span><div class="day">Thursdays</div><div><span class="tm mis" data-t="7:00">7:00</span><span class="ap">PM</span></div></div>
<div class="rgt"><span class="cat">${E0.cat}</span><h1>${E0.name}</h1><div class="at">${E0.venue} · ${E0.city}</div><div class="brand">stagebase.app</div></div></div>`);
const ogHome = page('OG home', OGCSS + `
.o{position:relative;isolation:isolate;overflow:hidden;width:1200px;height:630px;background:var(--paper);padding:64px;display:flex;flex-direction:column;justify-content:center}
.o .b1{position:absolute;z-index:-1;width:560px;height:560px;right:-120px;top:-140px;border-radius:50%;background:var(--ink2);opacity:var(--blob-op);mix-blend-mode:var(--blend)}
.o .b2{position:absolute;z-index:-1;width:460px;height:300px;right:140px;bottom:-60px;background:radial-gradient(circle,var(--ink1) 3px,transparent 3.8px) 0 0/15px 15px;opacity:.5}
.o .mic{position:absolute;right:80px;top:240px;width:230px;height:230px;color:var(--ink3)}
.o h1{font:400 150px/.85 "Archivo Black";text-transform:uppercase;letter-spacing:-.04em;margin:0}
.o p{font:800 40px/1.15 Archivo;text-transform:uppercase;margin:26px 0 0;max-width:16ch}
.o .u{font:400 30px "Archivo Black";margin-top:30px;color:var(--ink1)}
`, `<div class="o"><span class="b1"></span><span class="b2"></span><span class="mic">${I.mic}</span><h1 class="mis" data-t="Stagebase">Stagebase</h1>
<p>Open mics and jams around the Valley</p><div class="u">stagebase.app</div></div>`);

const files = { 'home-a': homeA, 'home-b': homeB, 'detail-a': detA, 'detail-b': detB, 'detail-c': detC, 'og-event-a': ogA, 'og-event-b': ogB, 'og-event-c': ogC, 'og-home': ogHome };
for (const [k, v] of Object.entries(files)) fs.writeFileSync(OUT + k + '.html', v);
console.log(Object.keys(files).join(' '));
