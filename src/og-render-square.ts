/**
 * og-render-square.ts
 *
 * Generates a standalone 1080×1080 HTML string for the Bluesky per-event
 * square card: dark risograph style, day name header, event details.
 * Screenshotted by Cloudflare Browser Rendering — no React, no TanStack.
 *
 * Layout:
 *   220px  — Day name header with halftone dot accent
 *   3px    — indigo divider
 *   857px  — event card: time+category, name, venue, price+status, brand
 */

const FONTS = `https://fonts.googleapis.com/css2?family=Archivo+Black&family=Archivo:wght@400;600;700;800&display=swap`

const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='1.1' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0.3 0 0 0 0 0.28 0 0 0 0 0.35 0 0 0 0.5 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`

const DAYS_FULL = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']

const CAT_LABEL: Record<string, string> = {
  comedy_mic:'Comedy',     music_mic:'Music',     blues_jam:'Blues jam',
  open_jam:'Open jam',     singer_songwriter:'Songwriter',
  poetry_mic:'Poetry',     jazz_jam:'Jazz jam',
  acoustic_night:'Acoustic', other:'Other',
}

function esc(s: string): string {
  return s
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')
}

function fmtTime(t: string): { h: string; ap: string } {
  const [hh, mm] = t.split(':').map(Number)
  const ap = hh >= 12 ? 'PM' : 'AM'
  const h12 = hh % 12 || 12
  const str = mm ? `${h12}:${String(mm).padStart(2,'0')}` : `${h12}`
  return { h: str, ap }
}

export interface EventSquareCardData {
  name:         string
  category:     string
  venue_name:   string
  venue_city:   string
  date:         string        // YYYY-MM-DD → derives day name
  start_time:   string | null // HH:MM
  status:       string        // confirmed|likely|unverified
  cost_kind:    string | null // free|cover|purchase|null
  cover_amount: number | null
}

const PIN_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"
  style="width:28px;height:28px;flex-shrink:0;vertical-align:middle">
  <path d="M20 10c0 6-8 13-8 13s-8-7-8-13a8 8 0 0 1 16 0Z"/>
  <circle cx="12" cy="10" r="3"/>
</svg>`

/** 1080×1080 dark risograph event card for Bluesky. */
export function renderEventSquareCard(data: EventSquareCardData): string {
  const d = new Date(data.date + 'T12:00:00')
  const dayName = DAYS_FULL[d.getDay()].toUpperCase()

  const catLabel = esc(CAT_LABEL[data.category] ?? data.category)
  const name     = esc(data.name)
  const venue    = esc(data.venue_name)
  const city     = esc(data.venue_city.toUpperCase())

  const timeEl = data.start_time
    ? (() => { const {h,ap} = fmtTime(data.start_time!); return `${esc(h)}<span class="ap">${ap}</span>` })()
    : `<span class="ap">TBA</span>`

  // Price label
  let priceHtml = ''
  if (data.cost_kind === 'free') {
    priceHtml = `<div class="price">FREE</div>`
  } else if (data.cost_kind === 'cover') {
    const amt = data.cover_amount != null ? ` &middot; $${data.cover_amount}` : ''
    priceHtml = `<div class="price paid">COVER${amt}</div>`
  } else if (data.cost_kind === 'purchase') {
    priceHtml = `<div class="price paid">TICKETS</div>`
  }

  // Status dot + label
  const statusClass = data.status === 'confirmed' ? 'confirmed'
    : data.status === 'likely' ? 'likely' : 'unverified'
  const statusLabel = data.status.toUpperCase()
  const statusHtml = `<div class="status">
    <span class="sdot ${statusClass}"></span>
    <span class="slabel">${statusLabel}</span>
  </div>`

  const css = `
*{box-sizing:border-box} html,body{margin:0;padding:0}
:root{
  --bg:#0f0f11;--text:#f2f2f6;--muted:#9898cc;
  --ink1:#6b6bf5;--ink2:#a9a9ff;--ink3:#3d3dc4;
}
body{
  background:var(--bg);color:var(--text);
  font-family:Archivo,system-ui,sans-serif;
  width:1080px;height:1080px;overflow:hidden;
  display:flex;flex-direction:column;
  position:relative;
}
body::after{content:"";position:absolute;inset:0;pointer-events:none;
  opacity:.2;mix-blend-mode:screen;background-image:${GRAIN}}
.day-hdr{
  flex-shrink:0;position:relative;overflow:hidden;
  height:220px;
  display:flex;align-items:flex-end;
  padding:0 60px 24px;
}
.dots{
  position:absolute;z-index:0;
  right:-40px;top:-40px;
  width:580px;height:300px;
  background:radial-gradient(circle,var(--ink1) 4px,transparent 4.8px) 0 0/18px 18px;
  opacity:.45;
}
.day{
  position:relative;z-index:1;
  font:400 162px/.88 'Archivo Black';
  text-transform:uppercase;
  color:var(--ink2);
  text-shadow:5px 4px 0 var(--ink3);
  letter-spacing:-.03em;
  white-space:nowrap;overflow:hidden;text-overflow:clip;
}
.divider{flex-shrink:0;height:3px;background:var(--ink1)}
.card{
  flex:1;display:flex;flex-direction:column;
  padding:40px 60px 44px;
}
.top{flex-shrink:0}
.row-tc{
  display:flex;align-items:flex-start;
  justify-content:space-between;
  gap:16px;
}
.time{
  font:400 88px/1 'Archivo Black';
  color:var(--ink2);letter-spacing:-.02em;
}
.ap{font-size:46px;vertical-align:middle;margin-left:3px}
.cat{
  flex-shrink:0;
  font:700 20px Archivo;
  text-transform:uppercase;letter-spacing:2px;
  border:3px solid var(--ink1);color:var(--ink1);
  padding:9px 20px;margin-top:12px;
}
h1{
  font:400 72px/.9 'Archivo Black';
  text-transform:uppercase;
  color:var(--text);
  margin:20px 0 0;
}
.spacer{flex:1}
.bot{flex-shrink:0}
.venue{
  display:flex;align-items:center;gap:10px;
  font:400 28px Archivo;color:var(--muted);
  margin-bottom:18px;
}
.vcity{font-weight:600;text-transform:uppercase;letter-spacing:.06em;color:var(--text);margin-left:4px}
.meta{display:flex;align-items:center;justify-content:space-between}
.price{
  font:700 24px Archivo;
  text-transform:uppercase;letter-spacing:.06em;
  color:var(--ink2);
  border-bottom:3px solid var(--ink1);padding-bottom:2px;
}
.price.paid{color:var(--muted)}
.status{display:flex;align-items:center;gap:10px;font:600 22px Archivo;text-transform:uppercase;letter-spacing:.04em}
.sdot{width:14px;height:14px;border-radius:50%;flex-shrink:0}
.sdot.confirmed{background:var(--text)}
.sdot.likely{background:var(--ink2)}
.sdot.unverified{background:transparent;border:2px solid var(--muted)}
.foot{flex-shrink:0;margin-top:20px;text-align:right;
  font:400 22px 'Archivo Black';text-transform:uppercase;color:var(--ink1)}
`

  const body = `
<div class="day-hdr">
  <span class="dots"></span>
  <div class="day">${esc(dayName)}</div>
</div>
<div class="divider"></div>
<div class="card">
  <div class="top">
    <div class="row-tc">
      <div class="time">${timeEl}</div>
      <div class="cat">${catLabel}</div>
    </div>
    <h1 id="en">${name}</h1>
  </div>
  <div class="spacer"></div>
  <div class="bot">
    <div class="venue">${PIN_SVG}<span>${venue}</span><span class="vcity">${city}</span></div>
    <div class="meta">${priceHtml}${statusHtml}</div>
  </div>
  <div class="foot">stagebase.app</div>
</div>
<script>
document.fonts.ready.then(function(){
  var el=document.getElementById('en');
  var sizes=[72,64,56,48,42];
  for(var i=0;i<sizes.length;i++){
    el.style.fontSize=sizes[i]+'px';
    el.style.maxHeight=Math.ceil(sizes[i]*.9*3)+'px';
    if(el.scrollHeight<=el.clientHeight)break;
  }
  if(el.scrollHeight>el.clientHeight){
    el.style.overflow='hidden';
    el.style.display='-webkit-box';
    el.style.webkitLineClamp='3';
    el.style.webkitBoxOrient='vertical';
  }
  document.documentElement.dataset.ready='1';
});
</script>
`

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
