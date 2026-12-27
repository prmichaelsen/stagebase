// Builds ../index.html: Stagebase Wednesday Dec 30 with Stir Crazy skipped ("Holiday break"), six chrome variations.
// live.css is the live stylesheet captured from stagebase.app (copied from stagebase-unverified/src).
const fs = require('fs');
const LIVE = fs.readFileSync(__dirname + '/live.css', 'utf8');
const OUT = __dirname + '/../index.html';

const sv = (p, w = 2.6) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const PIN = sv('<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>');
const CAL = sv('<path d="M8 2v4"/><path d="M16 2v4"/><path d="M21 13V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8"/><path d="M3 10h18"/><path d="M16 19h6"/><path d="M19 16v6"/>');
const BELL = sv('<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>');
const CHEV = sv('<path d="m9 18 6-6-6-6"/>', 2.8);
const DOWN = sv('<path d="m6 9 6 6 6-6"/>', 2.8);
const ICON = {
  confirmed: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.5" fill="currentColor"/></svg>',
  likely: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="8" cy="8" r="6"/><path d="M8 2a6 6 0 0 0 0 12Z" fill="currentColor"/></svg>',
  skipped: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="8" cy="8" r="6"/><path d="M4 12 12 4"/></svg>',
};
const LABEL = { confirmed: 'Confirmed', likely: 'Likely', skipped: 'Skipped' };
const SHAPES = [
  'width:120px;height:120px;right:-24px;bottom:-46px;border-radius:50%;background:radial-gradient(circle,var(--ink2) 1.6px,transparent 2.1px) 0 0/6px 6px',
  'width:90px;height:90px;right:-26px;top:40px;background:var(--ink2);opacity:var(--shape-op);transform:rotate(24deg)',
  'width:0;height:0;right:-6px;bottom:-10px;border-left:60px solid transparent;border-right:60px solid transparent;border-bottom:96px solid var(--ink3);opacity:var(--shape-op)',
  'width:170px;height:34px;right:-40px;top:70px;background:repeating-linear-gradient(90deg,var(--ink3) 0 4px,transparent 4px 10px);opacity:.6',
];
const OTHERS = [
  { t: '6:00', ap: 'PM', name: 'Open Mic Night', venue: 'Icons Sports Grill', city: 'Gilbert', cat: 'Music', st: 'confirmed' },
  { t: '8:00', ap: 'PM', name: 'Woodshed Open Mic', venue: 'Woodshed', city: 'Phoenix', cat: 'Comedy', st: 'likely' },
];
const SK = { t: '7:00', ap: 'PM', name: 'Stir Crazy Comedy Open Mic', venue: 'Stir Crazy Comedy Club', city: 'Glendale', cat: 'Comedy', st: 'skipped', why: 'Holiday break', back: 'Wed Jan 6' };

const head = (e, i, extra = '') => `<span class="shape" aria-hidden="true" style="position:absolute;z-index:-1;mix-blend-mode:var(--blend);${SHAPES[i % 4]}"></span><div class="r1"><span class="tm"><span class="time${extra}">${e.t}</span><small class="ap">${e.ap}</small></span><span class="cat">${e.cat}</span></div><h3>${e.name}</h3><div class="where">${PIN}<span>${e.venue}<b>${e.city}</b></span></div>`;
const r3 = (e) => `<div class="r3"><div class="tags"><span>free</span></div><span class="status">${ICON[e.st]}${LABEL[e.st]}</span></div>`;
const acts = `<div class="acts"><a class="act-btn" href="#">${CAL} Add to calendar</a><button type="button">${BELL} Remind me</button></div>`;
const det = `<div class="src-line"><span></span><a class="det-chip" href="#">Details ${CHEV}</a></div>`;
const card = (e, i) => `<article class="card" data-status="${e.st}">${head(e, i)}${r3(e)}${acts}${det}</article>`;

const css = `
html,body{margin:0}
.wrap{width:100%;box-sizing:border-box;min-width:0}
.sk-day{padding:18px 16px 6px;border-bottom:3px solid var(--ink1)}
.sk-day h1{font-family:var(--font-display);text-transform:uppercase;font-size:44px;line-height:.95;margin:0;font-weight:400}
.sk-day .count{display:block;margin-top:6px;font-weight:800;text-transform:uppercase;letter-spacing:1px;font-size:13px}
.sk-brand{padding:12px 16px;font:400 22px var(--font-display);text-transform:uppercase;color:var(--ink1);border-bottom:3px solid var(--ink1)}
@media(min-width:760px){.grid{display:grid;grid-template-columns:repeat(3,1fr)}}
.card.sk .faded{opacity:.5;filter:grayscale(.6)}
.card.sk .status{color:var(--ink3)}
.grid,.card{min-width:0}
.acts{grid-template-columns:1fr}
.acts button,.acts a.act-btn{min-height:44px;font-size:16px}
.det-chip{min-height:44px;font-size:16px;padding:4px 10px}
.src-line{margin-top:4px}
`;

const shell = (cards, extra) => `<style>${LIVE}\n${css}\n${extra}</style><div class="wrap"><div class="sk-brand">Stagebase</div><section class="sk-day"><h1>Wednesday</h1><span class="count">3 events · Dec 30</span></section><main class="grid">${cards}</main></div>`;

// 1 strip overlay
const v1css = `
.v1 .faded{padding-bottom:6px}
.v1 .sk-strip{position:absolute;left:-10%;width:120%;top:40%;transform:rotate(-7deg);background:var(--ink1);color:var(--on1);text-align:center;padding:10px 0 9px;box-shadow:0 4px 0 var(--ink3);z-index:3}
.v1 .sk-strip b{display:block;font:400 36px/1 var(--font-display);letter-spacing:.06em;text-transform:uppercase}
.v1 .sk-strip span{display:block;margin-top:4px;font:800 14px var(--font-body);letter-spacing:.14em;text-transform:uppercase}
.v1.card.sk{min-height:300px}
`;
const v1 = shell(card(OTHERS[0], 0) + `<article class="card sk v1" data-status="skipped"><div class="faded">${head(SK, 1)}${r3(SK)}${det}</div><div class="sk-strip"><b>Skipped</b><span>${SK.why}</span></div></article>` + card(OTHERS[1], 2), v1css);

// 2 collapsed row
const v2css = `
.sk2{border-bottom:3px solid var(--ink1);min-width:0;max-width:100%;box-sizing:border-box}
.sk2 summary{list-style:none;display:flex;align-items:center;gap:10px;min-height:60px;padding:8px 16px;cursor:pointer;background:repeating-linear-gradient(135deg,transparent 0 8px,var(--tint) 8px 10px)}
.sk2 summary::-webkit-details-marker{display:none}
.sk2 .sk2-t{font:400 22px var(--font-display);text-decoration:line-through;text-decoration-thickness:3px;color:var(--muted);white-space:nowrap}
.sk2 .sk2-n{flex:1;min-width:0;font:400 15px/1.05 var(--font-display);text-transform:uppercase;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sk2 .sk2-chip{flex:none;display:inline-flex;align-items:center;gap:5px;background:var(--ink1);color:var(--on1);padding:5px 8px;font:800 12px var(--font-body);letter-spacing:1px;text-transform:uppercase}
.sk2 .sk2-chip svg{width:14px;height:14px}
.sk2 .sk2-ch{flex:none;width:44px;height:44px;display:flex;align-items:center;justify-content:center}
.sk2 .sk2-ch svg{width:20px;height:20px}
.sk2[open] .ch svg{transform:rotate(180deg)}
.sk2 .sk2-body{padding:6px 16px 16px;font-weight:600;font-size:16px}
.sk2 .sk2-body p{margin:4px 0}
.sk2 .sk2-body .why{font-weight:800;text-transform:uppercase;letter-spacing:1px;font-size:13px;color:var(--ink3)}
`;
const v2row = `<details class="sk2"><summary><span class="sk2-t">${SK.t}</span><span class="sk2-n">${SK.name}</span><span class="sk2-chip">${ICON.skipped}Skipped</span><span class="sk2-ch">${DOWN}</span></summary><div class="sk2-body"><p class="why">${SK.why}. Back ${SK.back}</p><p>${SK.venue}, ${SK.city}</p></div></details>`;
const v2 = shell(card(OTHERS[0], 0) + v2row + card(OTHERS[1], 2), v2css);

// 3 curtain
const v3css = `
.v3 .faded{padding-bottom:4px}
.v3 .sk-stage{position:relative;height:132px;margin:10px 0 4px;background:#14123a;overflow:hidden;border:3px solid var(--ink1)}
.v3 .sk-stage::before,.v3 .sk-stage::after{content:"";position:absolute;top:0;bottom:0;width:52%;background:repeating-linear-gradient(90deg,var(--ink1) 0 14px,var(--ink3) 14px 22px,var(--ink1) 22px 30px)}
.v3 .sk-stage::before{left:-2%;border-right:3px solid #0f0f11;border-radius:0 0 60% 0/0 0 24% 0}
.v3 .sk-stage::after{right:-2%;border-left:3px solid #0f0f11;border-radius:0 0 0 60%/0 0 0 24%}
.v3 .sk-valance{position:absolute;left:0;right:0;top:0;height:18px;background:var(--ink3);z-index:2;border-bottom:3px solid #0f0f11}
.v3 .sk-sign{position:absolute;z-index:3;left:50%;top:28px;transform:translateX(-50%) rotate(-3deg);background:var(--paper);color:var(--text);border:3px solid var(--text);padding:8px 14px 7px;text-align:center;box-shadow:4px 4px 0 var(--ink2);white-space:nowrap}
.v3 .sk-sign b{display:block;font:400 28px/1 var(--font-display);text-transform:uppercase;letter-spacing:.04em}
.v3 .sk-sign span{display:block;margin-top:4px;font:800 13px var(--font-body);letter-spacing:.12em;text-transform:uppercase;color:var(--ink3)}
.v3 .sk-sign::before{content:"";position:absolute;left:50%;top:-30px;height:27px;width:3px;background:var(--text)}
`;
const v3 = shell(card(OTHERS[0], 0) + `<article class="card sk v3" data-status="skipped"><div class="faded">${head(SK, 1)}</div><div class="sk-stage"><div class="sk-valance"></div><div class="sk-sign"><b>Skipped</b><span>${SK.why}</span></div></div>${r3(SK)}${det}</article>` + card(OTHERS[1], 2), v3css);

// 4 return date first
const v4css = `
.v4 .sk-banner{margin:-18px -16px 14px;background:var(--ink1);color:var(--on1);padding:12px 16px 11px;border-bottom:3px solid var(--ink3)}
.v4 .sk-banner small{display:block;font:800 12px var(--font-body);letter-spacing:.14em;text-transform:uppercase}
.v4 .sk-banner b{display:block;margin-top:2px;font:400 30px/1 var(--font-display);text-transform:uppercase}
.v4 .faded{opacity:.55}
.v4 .acts button,.v4 .acts a.act-btn{min-height:44px}
.v4 .acts{margin-top:12px}
`;
const v4acts = `<div class="acts"><a class="act-btn" href="#">${CAL} Add Jan 6</a><button type="button">${BELL} Remind me Jan 6</button></div>`;
const v4 = shell(card(OTHERS[0], 0) + `<article class="card sk v4" data-status="skipped"><div class="sk-banner"><small>Skipped Dec 30 · ${SK.why}</small><b>Back ${SK.back}</b></div><div class="faded">${head(SK, 1)}${r3(SK)}</div>${v4acts}${det}</article>` + card(OTHERS[1], 2), v4css);

// 5 rubber stamp
const grain = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/%3E%3CfeColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -2.2 1.7'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";
const v5css = `
.v5{min-height:300px}
.v5 .faded{filter:grayscale(1);opacity:.45}
.v5 .sk-stamp{position:absolute;z-index:3;left:50%;top:50%;transform:translate(-50%,-50%) rotate(-11deg);border:6px solid var(--ink1);color:var(--ink1);padding:6px 16px 8px;text-align:center;background:color-mix(in srgb,var(--paper) 78%,transparent);-webkit-mask-image:${grain};mask-image:${grain};-webkit-mask-size:200px 120px;mask-size:200px 120px;border-radius:6px;white-space:nowrap}
.v5 .sk-stamp b{display:block;font:400 46px/1 var(--font-display);letter-spacing:.08em;text-transform:uppercase}
.v5 .sk-stamp span{display:block;margin-top:4px;padding-top:4px;border-top:4px solid var(--ink1);font:800 14px var(--font-body);letter-spacing:.2em;text-transform:uppercase}
`;
const v5 = shell(card(OTHERS[0], 0) + `<article class="card sk v5" data-status="skipped"><div class="faded">${head(SK, 1)}${r3(SK)}${det}</div><div class="sk-stamp"><b>Skipped</b><span>${SK.why}</span></div></article>` + card(OTHERS[1], 2), v5css);

// 6 lights out
const v6css = `
.v6{background:#0f0f11;color:#cfcfe6;border-bottom:3px solid var(--ink1);min-height:300px;--text:#cfcfe6;--muted:#8a8aa8}
.v6 .sk-cone{position:absolute;z-index:0;left:50%;top:0;width:210px;height:100%;transform:translateX(-50%);clip-path:polygon(44% 0,56% 0,100% 100%,0 100%);background:repeating-linear-gradient(180deg,rgba(128,128,255,.10) 0 2px,transparent 2px 9px);pointer-events:none}
.v6 .sk-bulb{position:absolute;z-index:2;left:50%;top:0;transform:translateX(-50%);width:22px;height:12px;background:#2a2a40;border:2px solid #4b4bd6;border-top:0;border-radius:0 0 12px 12px}
.v6 .faded{position:relative;z-index:1;opacity:.55}
.v6 .faded h3,.v6 .faded .time,.v6 .faded .where span{color:#cfcfe6}
.v6 .faded .where svg{stroke:#8a8aa8}
.v6 .sk-msg{position:relative;z-index:2;margin-top:14px;display:flex;align-items:center;gap:10px}
.v6 .sk-msg b{font:400 28px/1 var(--font-display);text-transform:uppercase;color:#b3b3ff;letter-spacing:.04em}
.v6 .sk-msg i{flex:none;width:12px;height:12px;border-radius:50%;background:#8080ff;box-shadow:0 0 12px 3px rgba(128,128,255,.7)}
.v6 .sk-msg span{display:block;font:800 13px var(--font-body);letter-spacing:.12em;text-transform:uppercase;color:#8a8aa8;margin-top:3px}
.v6 .det-chip{background:#0f0f11;color:#b3b3ff}
.v6 .status{color:#b3b3ff}
`;
const v6 = shell(card(OTHERS[0], 0) + `<article class="card sk v6" data-status="skipped"><div class="sk-cone"></div><div class="sk-bulb"></div><div class="faded">${head(SK, 1)}</div><div class="sk-msg"><i></i><div><b>Lights out</b><span>Skipped · ${SK.why} · Back ${SK.back}</span></div></div>${det}</article>` + card(OTHERS[1], 2), v6css);

const V = [['Strip overlay', v1], ['Collapsed row', v2], ['Stage curtain', v3], ['Return date first', v4], ['Rubber stamp', v5], ['Lights out', v6]];
const tpl = V.map(([l, h]) => `<template data-label="${l}">\n${h}\n</template>`).join('\n\n');
fs.writeFileSync(OUT, `<!DOCTYPE html>
<!-- mock-gallery: plugin creative 1.6.0 -->
<!-- @scry.entry
id: design.stagebase-skipped-event-chrome-mocks~81dad29e
kind: design
status: active
weight: 0.5
tags: ["topic:stagebase", "stagebase", "topic:mocks", "mocks", "skipped-event", "event-card", "scope:ui"]
extras:
  lifecycle: decided
summary: >
  Decided and live on stagebase.app since 2026-12-21: a strip over a faded card with the return date under it (weblab stagebase-skipped-events, default T2), so do not ask for a pick again. Gallery of six mock variations for how a skipped event (a series date marked skipped, e.g. Stir Crazy Dec 30 "Holiday break") looks on the Stagebase events page: strip overlay, collapsed row, stage curtain, return date first, rubber stamp, lights out. Also: skipped event chrome, SKIPPED strip, holiday break card, occurrence_exceptions skipped display, on hold event, event card states, variations gallery, already live, question 1150, item:191.
rationale: >
  The originator asked for skipped dates to stay on the events page with visible chrome so a skipped event does not look like it does not exist; this gallery is the set of options the choice was made from.
applies: >
  changing the skipped-event card on the events page, being about to ask the originator for a skipped-card look, reviewing event card states
seeded_questions:
  - "How should a skipped event look on the Stagebase events page?"
  - "Is the skipped event look already live?"
  - "skipped event card chrome options"
depends_on:
  - "research.stagebase-skipped-event-chrome-brainstorm~4a172eac"
@scry.entry.end -->

<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<title>Variations - Stagebase skipped event chrome</title>
<link rel="stylesheet" href="mock-gallery.css">
<style>body{margin:0;background:#0a0a0a}</style>
</head>
<body>
<mock-gallery>

${tpl}

</mock-gallery>
<script src="mock-gallery.js"></script>
</body>
</html>
`);
console.log('wrote', OUT, fs.statSync(OUT).size);
