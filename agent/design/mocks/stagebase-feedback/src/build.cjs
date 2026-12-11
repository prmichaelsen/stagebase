// Stagebase feedback mocks: "Something wrong?" (event page) and "Know one?" (suggest a mic) forms.
// Layout 1 = bottom sheet over the page. Layout 2 = inline panel that expands in place. Plus sent state. Palette G.
const fs=require('fs');const OUT=__dirname+'/../';
const L={paper:'#f2f2f6',text:'#16154a',muted:'#45447a',ink1:'#6b6bf5',ink2:'#a9a9ff',ink3:'#3d3dc4',mis:'#a9a9ff',on1:'#0f0f11',tint:'#dedefc',blend:'multiply',scrim:'rgba(22,21,74,.45)'};
const D={paper:'#0f0f11',text:'#e8e8ea',muted:'#a9a9c4',ink1:'#8080ff',ink2:'#4b4bd6',ink3:'#b3b3ff',mis:'#4b4bd6',on1:'#0f0f11',tint:'#1b1b38',blend:'screen',scrim:'rgba(0,0,0,.6)'};
const decl=o=>Object.entries(o).map(([k,v])=>`--${k}:${v}`).join(';');
const X='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
const CHECK='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
const css=`:root{${decl(L)};color-scheme:light}:root[data-theme=dark]{${decl(D)};color-scheme:dark}
*{box-sizing:border-box}html,body{margin:0}body{background:var(--paper);color:var(--text);font-family:Archivo,system-ui,sans-serif;font-size:16px}
svg{display:block}.wrap{padding:0 16px}
.bg h2{font:400 18px "Archivo Black";text-transform:uppercase;margin:18px 0 8px}
.bg p{margin:0 0 10px;color:var(--muted);font-size:15px;line-height:1.5}
.bgbox{border:3px solid var(--ink1);background:var(--tint);padding:14px;margin-top:12px}
.tell{display:block;text-align:center;margin:18px 0;font-weight:600;font-size:14px;color:var(--muted)}
.scrim{position:fixed;inset:0;background:var(--scrim);z-index:5}
.sheet{position:fixed;left:0;right:0;bottom:0;z-index:6;background:var(--paper);border-top:4px solid var(--ink1);padding:14px 16px 24px;max-height:88vh;overflow:auto}
.inline{border:3px solid var(--ink1);background:var(--paper);padding:14px;margin:14px 0 30px;box-shadow:4px 4px 0 var(--mis)}
.fh{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:6px}
.fh h3{font:400 22px/1 "Archivo Black";text-transform:uppercase;margin:4px 0 0;color:var(--ink1);position:relative;isolation:isolate}
.fh h3::before{content:attr(data-t);position:absolute;left:3px;top:2px;white-space:nowrap;color:var(--mis);mix-blend-mode:var(--blend);z-index:-1}
.ib{flex:none;width:44px;height:44px;border:3px solid var(--ink1);background:var(--paper);color:var(--text);display:flex;align-items:center;justify-content:center}.ib svg{width:20px;height:20px}
.sub{font-size:15px;color:var(--muted);margin:0 0 14px;line-height:1.45}
.lab{display:block;font:800 12px Archivo;letter-spacing:1.5px;text-transform:uppercase;margin:14px 0 6px}
.lab small{font-weight:600;letter-spacing:0;text-transform:none;color:var(--muted);margin-left:6px}
.opts{display:flex;flex-wrap:wrap;gap:8px}
.opts button{border:3px solid var(--ink1);background:var(--paper);color:var(--text);font:800 13px Archivo;text-transform:uppercase;letter-spacing:.5px;padding:8px 10px}
.opts button[aria-pressed=true]{background:var(--ink1);color:var(--on1);box-shadow:3px 3px 0 var(--mis)}
input,textarea{width:100%;border:3px solid var(--ink1);background:var(--paper);color:var(--text);font:400 16px Archivo;padding:11px 12px}
textarea{min-height:96px;resize:vertical;line-height:1.45}
input::placeholder,textarea::placeholder{color:var(--muted);opacity:1}
.row2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.send{margin-top:18px;width:100%;border:3px solid var(--ink1);background:var(--ink1);color:var(--on1);font:800 15px Archivo;text-transform:uppercase;letter-spacing:1px;padding:13px}
.fine{font-size:13px;color:var(--muted);margin:10px 0 0;line-height:1.45}
.done{text-align:center;padding:18px 4px 6px}
.done .ok{width:56px;height:56px;margin:0 auto 12px;border-radius:50%;background:var(--ink1);color:var(--on1);display:flex;align-items:center;justify-content:center;box-shadow:4px 4px 0 var(--mis)}.done .ok svg{width:28px;height:28px}
.done h3{font:400 24px "Archivo Black";text-transform:uppercase;margin:0 0 8px}
.done p{margin:0 0 16px;color:var(--muted);line-height:1.5}`;
const wrong=(wrap)=>`<div class="fh"><h3 data-t="Something wrong?">Something wrong?</h3>${wrap==='sheet'?`<button class="ib" aria-label="Close">${X}</button>`:''}</div>
<p class="sub">About <b>Pho Cao Open Mic</b>, Sun 6:30 PM. We check every report against the venue before changing anything.</p>
<span class="lab">What's off?</span><div class="opts"><button aria-pressed="true">Day or time</button><button aria-pressed="false">It ended</button><button aria-pressed="false">Venue moved</button><button aria-pressed="false">Sign-up or cost</button><button aria-pressed="false">Other</button></div>
<label class="lab">Tell us more</label><textarea placeholder="e.g. It moved to Tuesdays at 7 in November"></textarea>
<label class="lab">Where did you see that?<small>optional link</small></label><input placeholder="Venue post, flyer, website">
<label class="lab">Your email<small>optional, only if you want a reply</small></label><input type="email" placeholder="you@example.com">
<button class="send">Send report</button>`;
const suggest=(wrap)=>`<div class="fh"><h3 data-t="Know one?">Know one?</h3>${wrap==='sheet'?`<button class="ib" aria-label="Close">${X}</button>`:''}</div>
<p class="sub">Tell us about an open mic or jam in the Valley. We find the venue's own post or site before listing it.</p>
<label class="lab">Name or venue</label><input placeholder="e.g. Saturday afternoon blues jam, venue name">
<div class="row2"><div><label class="lab">Day</label><input placeholder="Saturdays"></div><div><label class="lab">Time</label><input placeholder="3 PM"></div></div>
<label class="lab">Link<small>optional: venue page, post, flyer</small></label><input placeholder="https://">
<label class="lab">Anything else<small>optional</small></label><textarea placeholder="Sign-up, cost, how often"></textarea>
<label class="lab">Your email<small>optional, only if you want a reply</small></label><input type="email" placeholder="you@example.com">
<button class="send">Send</button>`;
const sent=`<div class="done"><div class="ok">${CHECK}</div><h3>Thanks</h3><p>Got it. We'll check it against the venue and update the listing if it holds up.</p><button class="send" style="margin-top:0">Done</button></div>`;
const bgEvent=`<div class="wrap bg"><h2>Where this comes from</h2><div class="bgbox"><p>We found this on a listing site but have not checked the primary source.</p></div><h2>Next dates</h2><p>Sun Dec 20 · Sun Dec 27 · Sun Jan 3</p><a class="tell">Something wrong? Tell us</a></div>`;
const page=(body)=>`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link href="https://fonts.googleapis.com/css2?family=Archivo+Black&family=Archivo:wght@400;600;800&display=swap" rel="stylesheet"><script>(function(){var t=new URLSearchParams(location.search).get('theme');if(t)document.documentElement.dataset.theme=t;})();</script><style>${css}</style></head><body>${body}</body></html>`;
const F={
 '1-sheet-wrong':page(bgEvent+`<div class="scrim"></div><section class="sheet" role="dialog">${wrong('sheet')}<p class="fine">Reports go to the Stagebase team. We don't publish them.</p></section>`),
 '1-sheet-suggest':page(`<div class="wrap bg"><h2>Friday</h2><p>Nothing listed for Friday yet.</p></div><div class="scrim"></div><section class="sheet" role="dialog">${suggest('sheet')}</section>`),
 '1-sheet-sent':page(bgEvent+`<div class="scrim"></div><section class="sheet" role="dialog">${sent}</section>`),
 '2-inline-wrong':page(`<div class="wrap bg"><h2>Where this comes from</h2><div class="bgbox"><p>We found this on a listing site but have not checked the primary source.</p></div><section class="inline">${wrong('inline')}</section></div>`),
};
for(const[k,v]of Object.entries(F))fs.writeFileSync(OUT+k+'.html',v);
