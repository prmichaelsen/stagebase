// Stagebase host mocks: claim an existing listing (prove it's yours by posting a code or emailing from the venue),
// list a new mic as its host, the host's edit page (signed in by emailed link), and the public page once a host keeps it current. Palette G.
const fs=require('fs');const OUT=__dirname+'/../';
const L={paper:'#f2f2f6',text:'#16154a',muted:'#45447a',ink1:'#6b6bf5',ink2:'#a9a9ff',ink3:'#3d3dc4',mis:'#a9a9ff',on1:'#0f0f11',tint:'#dedefc',blend:'multiply',scrim:'rgba(22,21,74,.45)'};
const D={paper:'#0f0f11',text:'#e8e8ea',muted:'#a9a9c4',ink1:'#8080ff',ink2:'#4b4bd6',ink3:'#b3b3ff',mis:'#4b4bd6',on1:'#0f0f11',tint:'#1b1b38',blend:'screen',scrim:'rgba(0,0,0,.6)'};
const decl=o=>Object.entries(o).map(([k,v])=>`--${k}:${v}`).join(';');
const sv=(p,w=2.5)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const X=sv('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',3), CHECK=sv('<path d="M20 6 9 17l-5-5"/>',3);
const HASH=sv('<line x1="4" x2="20" y1="9" y2="9"/><line x1="4" x2="20" y1="15" y2="15"/><line x1="10" x2="8" y1="3" y2="21"/><line x1="16" x2="14" y1="3" y2="21"/>');
const MAIL=sv('<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>');
const COPY=sv('<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>');
const BADGE=sv('<path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/><path d="m9 12 2 2 4-4"/>');
const BACK=sv('<path d="m15 18-6-6 6-6"/>',3);
const css=`:root{${decl(L)};color-scheme:light}:root[data-theme=dark]{${decl(D)};color-scheme:dark}
*{box-sizing:border-box}html,body{margin:0}body{background:var(--paper);color:var(--text);font-family:Archivo,system-ui,sans-serif;font-size:16px}
svg{display:block}.wrap{padding:0 16px}
.bg h2{font:400 18px "Archivo Black";text-transform:uppercase;margin:18px 0 8px}
.bg p{margin:0 0 10px;color:var(--muted);font-size:15px;line-height:1.5}
.bgbox{border:3px solid var(--ink1);background:var(--tint);padding:14px;margin-top:12px}
.title{font:400 30px/1.05 "Archivo Black";text-transform:uppercase;margin:16px 0 6px;color:var(--ink1);text-shadow:3px 2px 0 var(--mis)}
.meta{font-weight:800;font-size:15px;margin:0 0 4px}
.hostrow{display:flex;gap:12px;align-items:center;border:3px dashed var(--ink1);padding:12px;margin:18px 0}
.hostrow p{margin:0;font-size:15px;line-height:1.4;color:var(--muted)}.hostrow p b{color:var(--text)}
.btn{flex:none;border:3px solid var(--ink1);background:var(--paper);color:var(--text);font:800 13px Archivo;text-transform:uppercase;letter-spacing:.5px;padding:10px 12px;box-shadow:3px 3px 0 var(--mis)}
.hosted{display:flex;gap:10px;align-items:flex-start}.hosted svg{width:24px;height:24px;flex:none;color:var(--ink1);margin-top:2px}
.hosted b{display:block;font:800 13px Archivo;letter-spacing:1.5px;text-transform:uppercase;margin-bottom:4px}
.scrim{position:fixed;inset:0;background:var(--scrim);z-index:5}
.sheet{position:fixed;left:0;right:0;bottom:0;z-index:6;background:var(--paper);border-top:4px solid var(--ink1);padding:14px 16px 24px;max-height:90vh;overflow:auto}
.fh{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:6px}
.fh h3{font:400 22px/1 "Archivo Black";text-transform:uppercase;margin:4px 0 0;color:var(--ink1);position:relative;isolation:isolate}
.fh h3::before{content:attr(data-t);position:absolute;left:3px;top:2px;white-space:nowrap;color:var(--mis);mix-blend-mode:var(--blend);z-index:-1}
.ib{flex:none;width:44px;height:44px;border:3px solid var(--ink1);background:var(--paper);color:var(--text);display:flex;align-items:center;justify-content:center}.ib svg{width:20px;height:20px}
.sub{font-size:15px;color:var(--muted);margin:0 0 14px;line-height:1.45}
.step{font:800 12px Archivo;letter-spacing:1.5px;text-transform:uppercase;color:var(--muted);margin:0 0 4px}
.lab{display:block;font:800 12px Archivo;letter-spacing:1.5px;text-transform:uppercase;margin:14px 0 6px}
.lab small{font-weight:600;letter-spacing:0;text-transform:none;color:var(--muted);margin-left:6px}
.opts{display:flex;flex-wrap:wrap;gap:8px}
.opts button{border:3px solid var(--ink1);background:var(--paper);color:var(--text);font:800 13px Archivo;text-transform:uppercase;letter-spacing:.5px;padding:8px 10px}
.opts button[aria-pressed=true]{background:var(--ink1);color:var(--on1);box-shadow:3px 3px 0 var(--mis)}
.way{display:flex;gap:12px;align-items:flex-start;width:100%;text-align:left;border:3px solid var(--ink1);background:var(--paper);color:var(--text);padding:12px;margin-top:8px;font:inherit}
.way svg{width:22px;height:22px;flex:none;margin-top:1px;color:var(--ink1)}
.way b{display:block;font:800 14px Archivo;text-transform:uppercase;letter-spacing:.5px;margin-bottom:3px}
.way span{font-size:14px;color:var(--muted);line-height:1.4}
.way[aria-pressed=true]{background:var(--tint);box-shadow:3px 3px 0 var(--mis)}
input,textarea,select{width:100%;border:3px solid var(--ink1);background:var(--paper);color:var(--text);font:400 16px Archivo;padding:11px 12px}
textarea{min-height:84px;resize:vertical;line-height:1.45}
input::placeholder,textarea::placeholder{color:var(--muted);opacity:1}
.row2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.send{margin-top:18px;width:100%;border:3px solid var(--ink1);background:var(--ink1);color:var(--on1);font:800 15px Archivo;text-transform:uppercase;letter-spacing:1px;padding:13px}
.fine{font-size:13px;color:var(--muted);margin:10px 0 0;line-height:1.45}
.code{display:flex;align-items:center;justify-content:space-between;gap:10px;border:3px solid var(--ink1);background:var(--tint);padding:14px;margin:6px 0 4px}
.code strong{font:400 30px "Archivo Black";letter-spacing:3px;color:var(--ink1);text-shadow:3px 2px 0 var(--mis)}
.done{text-align:center;padding:18px 4px 6px}
.done .ok{width:56px;height:56px;margin:0 auto 12px;border-radius:50%;background:var(--ink1);color:var(--on1);display:flex;align-items:center;justify-content:center;box-shadow:4px 4px 0 var(--mis)}.done .ok svg{width:28px;height:28px}
.done h3{font:400 24px "Archivo Black";text-transform:uppercase;margin:0 0 8px}
.done p{margin:0 0 16px;color:var(--muted);line-height:1.5}
.top{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:3px solid var(--ink1)}
.top .ib{width:40px;height:40px}.top span{font:800 13px Archivo;letter-spacing:1.5px;text-transform:uppercase}
.dates{border:3px solid var(--ink1)}
.dates div{display:flex;justify-content:space-between;align-items:center;padding:10px 12px;font-weight:600}
.dates div+div{border-top:2px solid var(--tint)}
.dates .off{color:var(--muted);text-decoration:line-through}
.tog{width:52px;height:30px;border:3px solid var(--ink1);background:var(--ink1);position:relative;flex:none}
.tog::after{content:"";position:absolute;top:2px;right:2px;width:20px;height:20px;background:var(--paper)}
.tog.no{background:var(--paper)}.tog.no::after{right:auto;left:2px;background:var(--ink1)}`;
const head=(t,close=true)=>`<div class="fh"><h3 data-t="${t}">${t}</h3>${close?`<button class="ib" aria-label="Close">${X}</button>`:''}</div>`;
const page=(body)=>`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link href="https://fonts.googleapis.com/css2?family=Archivo+Black&family=Archivo:wght@400;600;800&display=swap" rel="stylesheet"><script>(function(){var t=new URLSearchParams(location.search).get('theme');if(t)document.documentElement.dataset.theme=t;})();</script><style>${css}</style></head><body>${body}</body></html>`;
const event=(box)=>`<div class="wrap bg"><h1 class="title">Pho Cao Open Mic</h1><p class="meta">Sundays · 6:30 PM · Pho Cao, Scottsdale</p><h2>Where this comes from</h2>${box}</div>`;
const unverifiedBox=`<div class="bgbox"><p>We found this on a listing site but have not checked the primary source.</p></div>`;
const hostedBox=`<div class="bgbox hosted">${BADGE}<div><b>Kept current by the host</b><p>Updated by Dana R., host, on Dec 9. Sign-up 6:00 PM at the bar. No cover.</p></div></div>`;
const ways=(pick)=>`<span class="lab">Prove it's yours</span>
<button class="way" aria-pressed="${pick==='code'}">${HASH}<div><b>Post a code</b><span>Put a short code on the mic's Instagram, Facebook, X, Bluesky or website.</span></div></button>
<button class="way" aria-pressed="${pick==='mail'}">${MAIL}<div><b>Email from the venue</b><span>We send a link to an address at the venue's own website.</span></div></button>`;
const F={
 '1-claim-entry':page(event(unverifiedBox)+`<div class="wrap"><div class="hostrow"><p><b>Run this mic?</b> Claim it to keep the day, time and sign-up current.</p><button class="btn">Claim it</button></div></div>`),
 '2-claim-who':page(event(unverifiedBox)+`<div class="scrim"></div><section class="sheet" role="dialog"><p class="step">Step 1 of 2</p>${head('Claim this mic')}
<p class="sub">For <b>Pho Cao Open Mic</b>. Once you're confirmed, you can edit it any time.</p>
<label class="lab">Your name</label><input placeholder="As it should appear on the listing" value="Dana R.">
<span class="lab">You are the</span><div class="opts"><button aria-pressed="true">Host</button><button aria-pressed="false">Venue staff</button><button aria-pressed="false">Booker</button></div>
<label class="lab">Your email<small>we send your sign-in link here</small></label><input type="email" placeholder="you@example.com">
${ways('code')}<button class="send">Next</button></section>`),
 '3-claim-code':page(event(unverifiedBox)+`<div class="scrim"></div><section class="sheet" role="dialog"><p class="step">Step 2 of 2</p>${head('Post this code')}
<p class="sub">Put it in a post, story highlight, bio or the venue's page, anywhere the public can see it. You can delete it once we've confirmed.</p>
<div class="code"><strong>SB-4K7Q</strong><button class="ib" aria-label="Copy code">${COPY}</button></div>
<label class="lab">Where did you post it?</label><input placeholder="Link to the post or page">
<button class="send">Check it</button><p class="fine">We look for the code on that page. If it isn't public, we can't see it.</p></section>`),
 '4-claim-sent':page(event(unverifiedBox)+`<div class="scrim"></div><section class="sheet" role="dialog"><div class="done"><div class="ok">${CHECK}</div><h3>Almost there</h3><p>We'll check for the code within a day and email you a sign-in link to edit Pho Cao Open Mic.</p><button class="send" style="margin-top:0">Done</button></div></section>`),
 '5-host-edit':page(`<div class="top"><button class="ib" aria-label="Back">${BACK}</button><span>Your mic</span></div><div class="wrap">
<h1 class="title">Pho Cao Open Mic</h1><p class="meta" style="color:var(--muted)">You're the host. Changes go live right away.</p>
<div class="row2"><div><label class="lab">Day</label><select><option>Sundays</option></select></div><div><label class="lab">Starts</label><input value="6:30 PM"></div></div>
<div class="row2"><div><label class="lab">Sign-up</label><input value="6:00 PM"></div><div><label class="lab">Cost</label><input value="Free"></div></div>
<label class="lab">Notes<small>how sign-up works, slot length, gear</small></label><textarea>Sign up at the bar. 3 songs or 8 minutes. PA and one mic provided.</textarea>
<span class="lab">Upcoming dates<small>turn one off to skip it</small></span>
<div class="dates"><div>Sun Dec 13<span class="tog"></span></div><div class="off">Sun Dec 20<span class="tog no"></span></div><div>Sun Dec 27<span class="tog"></span></div></div>
<button class="send">Save</button><p class="fine" style="margin-bottom:24px">Need to end the mic for good? <b>Mark it ended</b></p></div>`),
 '6-event-hosted':page(event(hostedBox)+`<div class="wrap bg"><h2>Next dates</h2><p>Sun Dec 13 · <s>Sun Dec 20</s> skipped · Sun Dec 27</p></div>`),
 '7-host-submit':page(`<div class="wrap bg"><h2>Friday</h2><p>Nothing listed for Friday yet.</p></div><div class="scrim"></div><section class="sheet" role="dialog">${head('List your mic')}
<p class="sub">You host it, so you can list it now and edit it any time.</p>
<label class="lab">Name of the mic</label><input placeholder="e.g. Friday Night Songwriters">
<label class="lab">Venue</label><input placeholder="Venue name and city">
<div class="row2"><div><label class="lab">Day</label><input placeholder="Fridays"></div><div><label class="lab">Starts</label><input placeholder="8 PM"></div></div>
<label class="lab">Your email<small>we send your sign-in link here</small></label><input type="email" placeholder="you@example.com">
${ways('mail')}<button class="send">Next</button></section>`),
};
for(const[k,v]of Object.entries(F))fs.writeFileSync(OUT+k+'.html',v);
module.exports=Object.keys(F);
