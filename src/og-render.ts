/**
 * og-render.ts
 *
 * Generates standalone 1200×630 HTML strings for OG image cards.
 * Screenshotted by Cloudflare Browser Rendering — no React, no TanStack.
 *
 * Implements the picked designs:
 *   - home:  og-home.html (static large wordmark + "Open mics and jams…")
 *   - event: og-event-b.html (ticket layout: left=name/venue, right=day/time/brand)
 *   - daily: dark "Tonight in the Valley" card for Bluesky daily post
 */

import { parseRrule, rruleCadence, rruleDayChips } from './lib/rrule'

export interface EventCardData {
  name:       string
  category:   string
  venue_name: string | undefined
  venue_city: string | undefined
  date:       string       // YYYY-MM-DD
  start_time: string | null // HH:MM
  rrule:      string | null
}

const FONTS = `https://fonts.googleapis.com/css2?family=Archivo+Black&family=Archivo:wght@400;600;800&display=swap`

const CAT_LABEL: Record<string, string> = {
  comedy_mic: 'Comedy', music_mic: 'Music', blues_jam: 'Blues jam',
  open_jam: 'Open jam', singer_songwriter: 'Songwriter', poetry_mic: 'Poetry',
  jazz_jam: 'Jazz jam', acoustic_night: 'Acoustic', other: 'Other',
}

const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function fmtOgTime(t: string): string {
  const [h, m] = t.split(':').map(Number)
  const ap = h >= 12 ? 'PM' : 'AM'
  const h12 = h % 12 || 12
  return `${h12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${ap}`
}

/**
 * Day line on the event card: weekly series show their days ("Mon/Thu");
 * monthly and unknown rules show this event's own weekday, and the cadence
 * line underneath says which week of the month.
 */
function rruleDayLabel(rrule: string | null, dateFallback: string): string {
  const p = parseRrule(rrule)
  if (p?.freq === 'weekly') return rruleDayChips(rrule).join('/')
  // Noon UTC keeps the Phoenix calendar day unambiguous
  const d = new Date(dateFallback + 'T12:00:00Z')
  return DAY_SHORT[d.getUTCDay()]
}

const SHARED_CSS = `
*{box-sizing:border-box} html,body{margin:0}
:root{
  --blend:multiply;
  --grain-op:.35;
  --paper:#f2f2f6; --text:#16154a; --muted:#45447a;
  --ink1:#6b6bf5; --ink2:#a9a9ff; --ink3:#3d3dc4; --mis:#a9a9ff;
  --on1:#0f0f11; --tint:#dedefc;
  --grain:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='1.1' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0.3 0 0 0 0 0.28 0 0 0 0 0.35 0 0 0 0.5 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
}
body{background:var(--paper);color:var(--text);font-family:Archivo,system-ui,sans-serif;font-size:16px;line-height:1.4}
body::after{content:"";position:absolute;inset:0;pointer-events:none;z-index:80;opacity:var(--grain-op);mix-blend-mode:var(--blend);background-image:var(--grain)}
svg{display:block}
`

function htmlDoc(css: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="${FONTS}" rel="stylesheet">
<style>${css}</style>
</head>
<body>${body}</body>
</html>`
}

/** Home OG card — large wordmark + tagline. */
export function renderHomeCard(): string {
  const css = SHARED_CSS + `
body{width:1200px;height:630px;overflow:hidden}
.o{position:relative;isolation:isolate;overflow:hidden;width:1200px;height:630px;
  background:var(--paper);padding:64px;display:flex;flex-direction:column;justify-content:center}
.b1{position:absolute;z-index:-1;width:560px;height:560px;right:-120px;top:-140px;
  border-radius:50%;background:var(--ink2);opacity:.9;mix-blend-mode:var(--blend)}
.b2{position:absolute;z-index:-1;width:460px;height:300px;right:140px;bottom:-60px;
  background:radial-gradient(circle,var(--ink1) 3px,transparent 3.8px) 0 0/15px 15px;opacity:.5}
.mic{position:absolute;right:80px;top:240px;width:230px;height:230px;color:var(--ink3)}
.mis{position:relative;isolation:isolate;color:var(--ink1)}
.mis::before{content:attr(data-t);position:absolute;left:3px;top:2px;white-space:nowrap;color:var(--mis);mix-blend-mode:var(--blend);z-index:-1}
h1{font:400 150px/.85 "Archivo Black";text-transform:uppercase;letter-spacing:-.04em;margin:0}
p{font:800 40px/1.15 Archivo;text-transform:uppercase;margin:26px 0 0;max-width:16ch}
.u{font:400 30px "Archivo Black";margin-top:30px;color:var(--ink1)}
`
  const MIC_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>`
  const body = `<div class="o">
<span class="b1"></span><span class="b2"></span>
<span class="mic">${MIC_SVG}</span>
<h1 class="mis" data-t="Stagebase">Stagebase</h1>
<p>Open mics and jams around the Valley</p>
<div class="u">stagebase.app</div>
</div>`
  return htmlDoc(css, body)
}

/** Event OG card — ticket layout (OG B). */
export function renderEventCard(data: EventCardData): string {
  const catLabel = esc(CAT_LABEL[data.category] ?? data.category)
  const name = esc(data.name)
  const venue = esc([data.venue_name, data.venue_city].filter(Boolean).join(' · '))
  const day = rruleDayLabel(data.rrule, data.date)
  const time = data.start_time ? fmtOgTime(data.start_time) : 'TBA'
  const recLabel = rruleCadence(data.rrule) ?? ''

  const css = SHARED_CSS + `
body{width:1200px;height:630px;overflow:hidden}
.o{width:1200px;height:630px;background:var(--paper);padding:48px;display:flex}
.t{flex:1;display:grid;grid-template-columns:1fr 300px;border:6px solid var(--ink1);
  position:relative;isolation:isolate;overflow:hidden}
.l{padding:40px 44px;display:flex;flex-direction:column;position:relative;isolation:isolate}
.dots{position:absolute;z-index:-1;left:380px;top:-80px;width:360px;height:360px;border-radius:50%;
  background:radial-gradient(circle,var(--ink2) 3px,transparent 3.8px) 0 0/13px 13px}
.cat{flex:none;font-weight:800;text-transform:uppercase;letter-spacing:2px;font-size:22px;
  background:var(--ink1);color:var(--on1);padding:7px 12px;display:inline-block;align-self:flex-start}
.mw{color:var(--ink1);text-shadow:3px 3px 0 var(--mis)}
h1{font:400 84px/.9 "Archivo Black";text-transform:uppercase;margin:24px 0 auto;
  max-height:227px;overflow:hidden}
.at{font:800 28px Archivo}
.r{border-left:6px dashed var(--ink1);background:var(--ink1);color:var(--on1);
  display:flex;flex-direction:column;justify-content:space-between;padding:40px 30px}
.d{font:400 54px/1.02 "Archivo Black";text-transform:uppercase}
.d small{display:block;font-size:30px;margin-top:10px}
.brand{font:400 30px "Archivo Black";text-transform:uppercase}
`
  // Font-fit: steps 84→76→68→60→54→48px until the full title fits in 3 lines.
  // Only falls back to ellipsis clamp if 48px still overflows (very long names).
  // Sets data-ready on <html> after resize so puppeteer can wait before screenshot.
  const fitScript = `<script>
document.fonts.ready.then(function(){
  var h1=document.querySelector('h1');
  var sizes=[84,76,68,60,54,48];
  for(var i=0;i<sizes.length;i++){
    var sz=sizes[i];
    h1.style.fontSize=sz+'px';
    h1.style.maxHeight=Math.ceil(sz*0.9*3)+'px';
    if(h1.scrollHeight<=h1.clientHeight)break;
  }
  if(h1.scrollHeight>h1.clientHeight){
    h1.style.overflow='hidden';
    h1.style.display='-webkit-box';
    h1.style.webkitLineClamp='3';
    h1.style.webkitBoxOrient='vertical';
  }
  document.documentElement.dataset.ready='1';
});
</script>`
  const body = `<div class="o"><div class="t">
<div class="l"><span class="dots"></span>
<span class="cat">${catLabel}</span>
<h1 class="mw">${name}</h1>
<div class="at">${venue}</div>
</div>
<div class="r">
<div class="d">${esc(day)}<br>${esc(time)}${recLabel ? `<small>${esc(recLabel)}</small>` : ''}</div>
<div class="brand">Stagebase</div>
</div>
</div></div>${fitScript}`
  return htmlDoc(css, body)
}

// ── Daily "Tonight in the Valley" card ──────────────────────────────────────

export interface DailyCardEvent {
  name:       string
  start_time: string | null
  category:   string
  venue_name: string
}

/**
 * Daily Bluesky card — dark risograph, 1200×630.
 * Shows tonight's events: time | name | venue | category chip.
 * Up to 8 events (truncated server-side before calling this).
 */
export function renderDailyCard(events: DailyCardEvent[], date: string): string {
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun',
                  'Jul','Aug','Sep','Oct','Nov','Dec']
  const DAYS = ['Sunday','Monday','Tuesday','Wednesday',
                'Thursday','Friday','Saturday']
  const d = new Date(date + 'T12:00:00Z')   // noon UTC — same calendar day in any tz
  const fmtDate = `${DAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`

  const rows = events.map(e => {
    const time = e.start_time ? fmtOgTime(e.start_time) : 'TBA'
    const cat  = esc(CAT_LABEL[e.category] ?? e.category)
    return `<tr>
<td class="tm">${esc(time)}</td>
<td class="nm">${esc(e.name)}</td>
<td class="vn">${esc(e.venue_name)}</td>
<td class="ct">${cat}</td>
</tr>`
  }).join('\n')

  // Grain SVG (same as SHARED_CSS but inline for dark palette)
  const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='1.1' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0.3 0 0 0 0 0.28 0 0 0 0 0.35 0 0 0 0.5 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`

  const css = `
*{box-sizing:border-box} html,body{margin:0;padding:0}
:root{
  --bg:#0f0f11;--text:#f2f2f6;--muted:#9898cc;
  --ink1:#6b6bf5;--ink2:#a9a9ff;--ink3:#3d3dc4;
}
body{background:var(--bg);color:var(--text);
  font-family:Archivo,system-ui,sans-serif;
  width:1200px;height:630px;overflow:hidden;
  padding:50px 60px 44px;
  display:flex;flex-direction:column;position:relative}
body::after{content:"";position:absolute;inset:0;pointer-events:none;
  opacity:.25;mix-blend-mode:screen;background-image:${GRAIN}}
.hdr{flex-shrink:0;margin-bottom:20px}
.title{font-family:'Archivo Black';text-transform:uppercase;
  font-size:62px;line-height:1;color:var(--ink2);letter-spacing:-.02em}
.sub{font-size:22px;font-weight:600;color:var(--muted);margin-top:8px;
  text-transform:uppercase;letter-spacing:.08em}
.div{flex-shrink:0;height:3px;background:var(--ink1);margin-bottom:18px}
table{flex:1;border-collapse:collapse;width:100%;min-width:0}
tr+tr{border-top:1px solid #282836}
td{padding:9px 0;vertical-align:middle}
.tm{font:700 23px Archivo;color:var(--ink2);width:105px;white-space:nowrap}
.nm{font:600 23px Archivo;color:var(--text);padding-left:14px;
  min-width:0;max-width:430px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.vn{font:400 19px Archivo;color:var(--muted);padding-left:14px;flex:1;
  min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ct{font:700 13px Archivo;color:var(--ink1);text-transform:uppercase;
  letter-spacing:.06em;text-align:right;padding-left:14px;
  white-space:nowrap;width:120px}
.foot{flex-shrink:0;display:flex;justify-content:flex-end;align-items:center;
  margin-top:14px;font:400 22px 'Archivo Black';text-transform:uppercase;
  color:var(--ink1)}
`

  const body = `
<div class="hdr">
  <div class="title">Tonight in the Valley</div>
  <div class="sub">${esc(fmtDate)} · Open mics &amp; jams</div>
</div>
<div class="div"></div>
<table><tbody>
${rows}
</tbody></table>
<div class="foot">stagebase.app</div>
<script>document.documentElement.dataset.ready='1'</script>
`

  return htmlDoc(css, body)
}
