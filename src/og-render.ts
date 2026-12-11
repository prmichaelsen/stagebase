/**
 * og-render.ts
 *
 * Generates standalone 1200×630 HTML strings for OG image cards.
 * Screenshotted by Cloudflare Browser Rendering — no React, no TanStack.
 *
 * Implements the picked designs:
 *   - home:  og-home.html (static large wordmark + "Open mics and jams…")
 *   - event: og-event-b.html (ticket layout: left=name/venue, right=day/time/brand)
 */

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
const RRULE_DAY: Record<string, string> = {
  MO: 'Mon', TU: 'Tue', WE: 'Wed', TH: 'Thu', FR: 'Fri', SA: 'Sat', SU: 'Sun',
}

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

function rruleDayLabel(rrule: string | null, dateFallback: string): string {
  if (rrule) {
    const r = rrule.replace(/^RRULE:/, '')
    const byday = r.match(/BYDAY=([A-Z,]+)/)?.[1]
    if (byday) {
      const days = byday.split(',').map(d => RRULE_DAY[d] ?? d).join('/')
      return days
    }
  }
  // Fallback to date day
  const d = new Date(dateFallback + 'T12:00:00')
  return DAY_SHORT[d.getDay()]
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
  const recLabel = data.rrule ? 'Every week' : ''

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
