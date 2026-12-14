/**
 * og-render-square.ts
 *
 * Generates a standalone 1080×1080 HTML string for the Bluesky per-event
 * square card: dark risograph style with:
 *   - Full-width day-name header (MONDAY, SUNDAY, …) with halftone dots
 *   - Time (top of card area)
 *   - Filled category stamp (angled ink block, top-right of card area)
 *   - Event name (auto-shrink 84→44px)
 *   - Venue right under the title
 *   - Price + status row
 *   - Action buttons (ADD TO CALENDAR | REMIND ME)
 *   - "Click the link in the post for details!"
 *   - STAGEBASE.APP brand footer
 *
 * Screenshotted by Cloudflare Browser Rendering — no React, no TanStack.
 */

const FONTS = `https://fonts.googleapis.com/css2?family=Archivo+Black&family=Archivo:wght@400;600;700;800&display=swap`

const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='1.1' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0.3 0 0 0 0 0.28 0 0 0 0 0.35 0 0 0 0.5 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`

const CAT_LABEL: Record<string, string> = {
  comedy_mic:'Comedy',     music_mic:'Music',     blues_jam:'Blues jam',
  open_jam:'Open jam',     singer_songwriter:'Songwriter',
  poetry_mic:'Poetry',     jazz_jam:'Jazz jam',
  acoustic_night:'Acoustic', other:'Other',
}

/** Convert YYYY-MM-DD → uppercase day name. UTC to avoid local-tz shifts. */
function getDayName(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const DAYS = ['SUNDAY','MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY']
  return DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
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
  date:         string        // YYYY-MM-DD — used for the day-name header
  start_time:   string | null // HH:MM
  status:       string        // confirmed|likely
  cost_kind:    string | null // free|cover|purchase|null
  cover_amount: number | null
}

const PIN_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"
  style="width:28px;height:28px;flex-shrink:0;vertical-align:middle">
  <path d="M20 10c0 6-8 13-8 13s-8-7-8-13a8 8 0 0 1 16 0Z"/>
  <circle cx="12" cy="10" r="3"/>
</svg>`

// Lucide CalendarDays icon
const CAL_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
  style="width:24px;height:24px;flex-shrink:0">
  <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
  <line x1="16" y1="2" x2="16" y2="6"/>
  <line x1="8" y1="2" x2="8" y2="6"/>
  <line x1="3" y1="10" x2="21" y2="10"/>
</svg>`

// Lucide Bell icon
const BELL_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
  style="width:24px;height:24px;flex-shrink:0">
  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
  <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
</svg>`

/** 1080×1080 dark risograph event card for Bluesky — day header + compact layout. */
export function renderEventSquareCard(data: EventSquareCardData): string {
  const catLabel = esc(CAT_LABEL[data.category] ?? data.category)
  const name     = esc(data.name)
  const venue    = esc(data.venue_name)
  const city     = esc(data.venue_city.toUpperCase())
  const dayName  = getDayName(data.date)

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
  const statusClass = data.status === 'confirmed' ? 'confirmed' : 'likely'
  const statusLabel = data.status.toUpperCase()
  const statusHtml = `<div class="status">
    <span class="sdot ${statusClass}"></span>
    <span class="slabel">${statusLabel}</span>
  </div>`

  const css = `
*{box-sizing:border-box} html,body{margin:0;padding:0}
:root{
  --bg:#0f0f11;--text:#f2f2f6;--muted:#9898cc;
  --ink1:#8080ff;--ink2:#4b4bd6;--ink3:#b3b3ff;
  --on1:#0f0f11;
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

/* ── Day-name header ──────────────────────────────────── */
.day-hdr{
  height:200px;min-height:200px;flex-shrink:0;
  display:flex;align-items:center;
  padding:0 68px;
  border-bottom:4px solid var(--ink1);
  position:relative;overflow:hidden;
}
.hdr-dots{
  position:absolute;right:-40px;top:-40px;
  width:380px;height:280px;
  background:radial-gradient(circle,var(--ink1) 4px,transparent 5px) 0 0/18px 18px;
  opacity:.38;pointer-events:none;z-index:0;
}
.day-name{
  font:400 148px/1 'Archivo Black';
  letter-spacing:-.03em;
  text-transform:uppercase;
  color:var(--ink1);
  position:relative;z-index:1;
}

/* ── Card body ────────────────────────────────────────── */
.card-body{
  flex:1;
  display:flex;flex-direction:column;
  padding:36px 68px 48px;
  position:relative;overflow:hidden;
}

/* Category stamp — filled ink block, angled, top-right */
.cat{
  position:absolute;top:36px;right:68px;
  font:800 24px Archivo;
  text-transform:uppercase;letter-spacing:3px;
  background:var(--ink1);color:var(--on1);
  padding:10px 20px;
  display:block;
  transform:rotate(-2deg);
  transform-origin:top right;
  z-index:2;
}

.time{
  font:400 108px/1 'Archivo Black';
  color:var(--ink1);letter-spacing:-.02em;
  margin-bottom:12px;
  position:relative;z-index:1;
}
.ap{font-size:54px;vertical-align:middle;margin-left:3px}

h1{
  font:400 84px/.88 'Archivo Black';
  text-transform:uppercase;
  color:var(--text);
  margin:0 0 18px;
  position:relative;z-index:1;
  overflow:hidden;
  /* right padding keeps long names from running into the category stamp */
  padding-right:200px;
}

/* Venue right under the title */
.venue{
  display:flex;align-items:center;gap:10px;
  font:400 28px Archivo;color:var(--muted);
  position:relative;z-index:1;
}
.vcity{
  font-weight:600;text-transform:uppercase;
  letter-spacing:.06em;color:var(--text);margin-left:4px;
}

.spacer{flex:1}

.meta{
  display:flex;align-items:center;
  justify-content:space-between;margin-bottom:24px;
}
.price{
  font:700 24px Archivo;
  text-transform:uppercase;letter-spacing:.06em;
  color:var(--ink1);
  border-bottom:3px solid var(--ink1);padding-bottom:2px;
}
.price.paid{color:var(--muted)}
.status{
  display:flex;align-items:center;gap:10px;
  font:600 22px Archivo;text-transform:uppercase;letter-spacing:.04em;
}
.sdot{width:14px;height:14px;border-radius:50%;flex-shrink:0}
.sdot.confirmed{background:var(--text)}
.sdot.likely{background:var(--ink1)}
.actions{display:flex;gap:16px;margin-bottom:20px}
.btn{
  flex:1;display:flex;align-items:center;gap:14px;
  font:700 18px Archivo;
  text-transform:uppercase;letter-spacing:.05em;
  border:2.5px solid var(--ink1);color:var(--text);
  padding:18px 20px;
}
.btn svg{stroke:var(--ink1)}
.link-hint{
  font:600 20px Archivo;color:var(--muted);
  letter-spacing:.01em;
}
.foot{
  margin-top:16px;text-align:right;
  font:400 20px 'Archivo Black';text-transform:uppercase;color:var(--ink1);
}
`

  const body = `
<div class="day-hdr">
  <span class="hdr-dots"></span>
  <div class="day-name">${dayName}</div>
</div>
<div class="card-body">
  <div class="cat">${catLabel}</div>
  <div class="time">${timeEl}</div>
  <h1 id="en">${name}</h1>
  <div class="venue">${PIN_SVG}<span>${venue}</span><span class="vcity">${city}</span></div>
  <div class="spacer"></div>
  <div class="meta">${priceHtml}${statusHtml}</div>
  <div class="actions">
    <div class="btn">${CAL_SVG} ADD TO CALENDAR</div>
    <div class="btn">${BELL_SVG} REMIND ME</div>
  </div>
  <div class="link-hint">Click the link in the post for details!</div>
  <div class="foot">stagebase.app</div>
</div>
<script>
document.fonts.ready.then(function(){
  var el=document.getElementById('en');
  var sizes=[84,72,60,52,44];
  for(var i=0;i<sizes.length;i++){
    el.style.fontSize=sizes[i]+'px';
    el.style.maxHeight=Math.ceil(sizes[i]*.88*3)+'px';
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
