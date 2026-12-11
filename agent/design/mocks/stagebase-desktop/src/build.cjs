// Stagebase desktop mocks (1280x800): bottom sheets become centered dialogs on desktop, host pages sit in a 720px column,
// and chat docks as a right-side panel following the patrickslist.blog desktop pattern
// (patrickslist.blog src/components/Chat.tsx: docked right panel, 380px default, page content padded right by the panel width).
// Backgrounds behind dialogs are screenshots of the live stagebase.app (bg/, captured by `node shoot.cjs --bg`).
// Palette G, Archivo / Archivo Black. Patterns copied from ../../stagebase-host/src/build.cjs and ../../stagebase-feedback/src/build.cjs.
const fs=require('fs');const OUT=__dirname+'/../';
const L={paper:'#f2f2f6',text:'#16154a',muted:'#45447a',ink1:'#6b6bf5',ink2:'#a9a9ff',ink3:'#3d3dc4',mis:'#a9a9ff',on1:'#0f0f11',tint:'#dedefc',blend:'multiply',scrim:'rgba(22,21,74,.45)'};
const D={paper:'#0f0f11',text:'#e8e8ea',muted:'#a9a9c4',ink1:'#8080ff',ink2:'#4b4bd6',ink3:'#b3b3ff',mis:'#4b4bd6',on1:'#0f0f11',tint:'#1b1b38',blend:'screen',scrim:'rgba(0,0,0,.6)'};
const decl=o=>Object.entries(o).map(([k,v])=>`--${k}:${v}`).join(';');
const sv=(p,w=2.5)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const X=sv('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',3);
const BACK=sv('<path d="m15 18-6-6 6-6"/>',3);
const CHEV=sv('<path d="m9 18 6-6-6-6"/>',2.8);
const CHEV3=sv('<path d="m9 18 6-6-6-6"/>',3);
const CAL=sv('<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>');
const HELP=sv('<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>');
const LINKI=sv('<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>');
const css=`:root{${decl(L)};color-scheme:light}:root[data-theme=dark]{${decl(D)};color-scheme:dark}
*{box-sizing:border-box}html,body{margin:0}body{background:var(--paper);color:var(--text);font-family:Archivo,system-ui,sans-serif;font-size:16px}
svg{display:block}.wrap{padding:0 16px}
.col{max-width:720px;margin:0 auto}
/* live-site screenshot behind a dialog; one per theme */
.shot{position:fixed;left:0;top:0;display:block}.shot.d{display:none}:root[data-theme=dark] .shot.l{display:none}:root[data-theme=dark] .shot.d{display:block}
.scrim{position:fixed;inset:0;background:var(--scrim);z-index:5}
/* phone: bottom sheet (unchanged) */
.sheet{position:fixed;left:0;right:0;bottom:0;z-index:6;background:var(--paper);border-top:4px solid var(--ink1);padding:14px 16px 24px;max-height:92vh;overflow:auto}
/* desktop: centered dialog */
.dlg{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:6;width:560px;max-width:calc(100vw - 48px);max-height:85vh;overflow:auto;background:var(--paper);border:3px solid var(--ink1);box-shadow:6px 6px 0 var(--mis);padding:18px 22px 22px}
.dlg.wide{width:720px;padding:0;display:flex;flex-direction:column;overflow:hidden}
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
.way{display:flex;gap:12px;align-items:flex-start;width:100%;text-align:left;border:3px solid var(--ink1);background:var(--paper);color:var(--text);padding:12px;margin-top:8px;font:inherit}
.way svg{width:22px;height:22px;flex:none;margin-top:1px;color:var(--ink1)}
.way b{display:block;font:800 14px Archivo;text-transform:uppercase;letter-spacing:.5px;margin-bottom:3px}
.way span{font-size:14px;color:var(--muted);line-height:1.4}
input,textarea,select{width:100%;border:3px solid var(--ink1);background:var(--paper);color:var(--text);font:400 16px Archivo;padding:11px 12px}
textarea{min-height:84px;resize:vertical;line-height:1.45}
input::placeholder,textarea::placeholder{color:var(--muted);opacity:1}
.row2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.send{margin-top:18px;width:100%;border:3px solid var(--ink1);background:var(--ink1);color:var(--on1);font:800 15px Archivo;text-transform:uppercase;letter-spacing:1px;padding:13px}
.fine{font-size:13px;color:var(--muted);margin:10px 0 0;line-height:1.45}
.title{font:400 30px/1.05 "Archivo Black";text-transform:uppercase;margin:16px 0 6px;color:var(--ink1);text-shadow:3px 2px 0 var(--mis)}
.top{border-bottom:3px solid var(--ink1)}.top .col{display:flex;align-items:center;gap:10px;padding:12px 16px}
.top .ib{width:40px;height:40px}.top span{font:800 13px Archivo;letter-spacing:1.5px;text-transform:uppercase}
.tog{width:52px;height:30px;border:3px solid var(--ink1);background:var(--ink1);position:relative;flex:none}
.tog::after{content:"";position:absolute;top:2px;right:2px;width:20px;height:20px;background:var(--paper)}
.tog.no{background:var(--paper)}.tog.no::after{right:auto;left:2px;background:var(--ink1)}
.grid{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}.grid.g5{grid-template-columns:repeat(5,1fr)}
.grid button{border:3px solid var(--ink1);background:var(--paper);color:var(--text);font:800 14px Archivo;padding:9px 0;min-width:0}
.grid button[aria-pressed=true]{background:var(--ink1);color:var(--on1);box-shadow:2px 2px 0 var(--mis)}
.step2{display:flex;align-items:center;gap:0}.step2 button{width:44px;height:44px;border:3px solid var(--ink1);background:var(--paper);color:var(--text);font:800 20px Archivo}
.step2 b{width:52px;height:44px;border-top:3px solid var(--ink1);border-bottom:3px solid var(--ink1);display:flex;align-items:center;justify-content:center;font:800 18px Archivo}
.step2 span{margin-left:12px;font-weight:800}
.sum{border:3px solid var(--ink1);background:var(--tint);padding:12px;margin-top:16px}.sum b{display:block;font:800 15px Archivo;margin-bottom:4px}.sum span{font-size:14px;color:var(--muted);line-height:1.5}
.setlen{display:flex;gap:10px;align-items:center}.setlen input{width:84px;flex:none}.setlen .u{font-weight:800}
.tl{border:3px solid var(--ink1)}.trow{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px}.trow+.trow{border-top:2px solid var(--tint)}
.trow b{display:block;font:800 14px Archivo;text-transform:uppercase;letter-spacing:.5px}.trow div>span{font-size:14px;color:var(--muted)}
.trow.sub3{background:var(--tint);font-weight:600;font-size:15px}.step2.sm button{width:38px;height:38px}.step2.sm b{width:42px;height:38px}
.sub3b{margin-top:8px}.trow .step2 b{display:flex;margin:0;font:800 16px Archivo;letter-spacing:0}
.qrow{display:flex!important;align-items:center;gap:6px}.qb{width:28px;height:28px;border:0;background:none;color:var(--ink1);padding:0;display:flex;align-items:center;justify-content:center}.qb svg{width:20px;height:20px}
/* Do Better dialog: fixed header, scrolling body */
.fsh{flex:none;display:flex;justify-content:space-between;align-items:flex-start;gap:10px;padding:16px 22px;border-bottom:3px solid var(--ink1)}
.fsh h3{font:400 26px/1 "Archivo Black";text-transform:uppercase;margin:4px 0 8px;color:var(--ink1);text-shadow:3px 2px 0 var(--mis)}
.src{display:inline-flex;align-items:center;gap:6px;color:var(--ink1);font:800 13px Archivo;text-decoration:underline}.src svg{width:15px;height:15px}
.fsb{flex:1;min-height:0;overflow:auto;padding:4px 22px 28px}.fsb h4{font:800 13px Archivo;letter-spacing:1.5px;text-transform:uppercase;margin:20px 0 8px;color:var(--ink1)}
.fsb p{line-height:1.55;margin:14px 0 0}.fsb .lede{font-weight:600;margin-top:16px;padding-bottom:16px;border-bottom:3px solid var(--tint)}.fsb .gh{font:400 18px "Archivo Black";letter-spacing:0;color:var(--text)}.fsb ul{margin:0;padding-left:20px}.fsb li{line-height:1.5;margin-bottom:8px}
/* Remind me form (live app .rm-*) */
.rm-fieldset{border:none;padding:0;margin:10px 0 0}
.rm-label{display:block;font:800 12px Archivo;letter-spacing:1.5px;text-transform:uppercase;margin-bottom:6px;color:var(--text);padding:0}
.rm-opts{display:flex;flex-direction:column;gap:8px}
.rm-opt{display:flex;align-items:center;gap:10px;font-size:16px;color:var(--text)}
.rm-opt input[type=radio]{width:18px;height:18px;margin:0;accent-color:var(--ink1);flex:none}
.rm-field{display:flex;flex-direction:column;gap:6px;margin-top:10px}
/* Chat, docked right panel (patrickslist.blog desktop pattern) */
.page-shot{position:fixed;left:0;top:0;width:900px;height:800px;overflow:hidden}
.dock{position:fixed;top:0;right:0;width:380px;height:100vh;z-index:5;display:flex;flex-direction:column;background:var(--paper);border-left:3px solid var(--ink1)}
.chat-head{display:flex;align-items:center;gap:8px;padding:12px 8px 12px 16px;border-bottom:4px solid var(--ink1)}
.chat-head strong{flex:1;font:400 20px "Archivo Black";text-transform:uppercase;color:var(--ink1);position:relative;isolation:isolate}
.chat-head strong::before{content:attr(data-t);position:absolute;left:3px;top:2px;white-space:nowrap;color:var(--mis);mix-blend-mode:var(--blend);z-index:-1}
.chat-new{font:800 11px Archivo;text-transform:uppercase;letter-spacing:1px;color:var(--text);background:none;border:2px solid var(--text);padding:4px 10px}
.chat-col{width:44px;height:44px;border:0;background:none;color:var(--text);display:flex;align-items:center;justify-content:center}.chat-col svg{width:22px;height:22px}
.msgs{flex:1;min-height:0;overflow:auto;padding:16px;display:flex;flex-direction:column;gap:12px}
.m{max-width:88%;padding:10px 14px;font:400 17px/1.5 Archivo;margin:0}
.m.u{align-self:flex-end;background:var(--ink1);color:var(--on1);font-weight:600}
.m.a{align-self:flex-start;background:var(--tint)}
.ref{color:var(--text);font-weight:800;text-decoration:underline;text-decoration-color:var(--ink1);text-decoration-thickness:3px;text-underline-offset:3px}
.chips1{display:flex;flex-wrap:wrap;gap:10px;margin:2px 0 4px}
.chip1{display:flex;align-items:center;gap:2px;background:var(--paper);color:var(--ink3);border:3px solid var(--ink1);padding:6px 6px 6px 10px;font:800 13px Archivo;text-transform:uppercase;letter-spacing:1px;text-decoration:none;box-shadow:3px 3px 0 var(--mis)}
.chip1 svg{width:16px;height:16px}
.foot{display:flex;border-top:4px solid var(--ink1)}
.foot input{flex:1;min-width:0;border:0;background:var(--paper);color:var(--text);font:600 16px Archivo;padding:16px}
.foot button{border:0;border-left:3px solid var(--ink1);background:var(--ink1);color:var(--on1);font:800 15px Archivo;text-transform:uppercase;letter-spacing:1px;padding:0 20px}`;
const head=(t)=>`<div class="fh"><h3 data-t="${t}">${t}</h3><button class="ib" aria-label="Close">${X}</button></div>`;
const page=(body)=>`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link href="https://fonts.googleapis.com/css2?family=Archivo+Black&family=Archivo:wght@400;600;800&display=swap" rel="stylesheet"><script>(function(){var t=new URLSearchParams(location.search).get('theme');if(t)document.documentElement.dataset.theme=t;})();</script><style>${css}</style></head><body>${body}</body></html>`;
const shot=(name,cls='shot')=>`<img class="${cls} l" src="bg/${name}-light.png" alt=""><img class="${cls} d" src="bg/${name}-dark.png" alt="">`;

// Remind me: fields, labels and order from the live RemindMeSheet.tsx (smsEnabled, Email picked).
const radio=(name,items,on)=>`<div class="rm-opts">${items.map((t,i)=>`<label class="rm-opt"><input type="radio" name="${name}"${i===on?' checked':''}><span>${t}</span></label>`).join('')}</div>`;
const remind=`${head('Remind me')}<form>
<fieldset class="rm-fieldset"><legend class="rm-label">Which</legend>${radio('scope',["Every time it's on",'Just this date'],0)}</fieldset>
<fieldset class="rm-fieldset"><legend class="rm-label">How</legend>${radio('channel',['Email','Text','Both'],0)}</fieldset>
<label class="rm-field"><span class="rm-label">Email</span><input type="email" placeholder="you@example.com"></label>
<fieldset class="rm-fieldset"><legend class="rm-label">When</legend>${radio('lead',['2 hours before','Morning of (10 AM)'],0)}</fieldset>
<button type="button" class="send">Set reminder</button></form>`;

// Something wrong?: copy from ../../stagebase-feedback/src/build.cjs wrong('sheet').
const wrong=`${head('Something wrong?')}
<p class="sub">About <b>Pho Cao Open Mic</b>, Sun 6:30 PM. We check every report against the venue before changing anything.</p>
<span class="lab">What's off?</span><div class="opts"><button aria-pressed="true">Day or time</button><button aria-pressed="false">It ended</button><button aria-pressed="false">Venue moved</button><button aria-pressed="false">Sign-up or cost</button><button aria-pressed="false">Other</button></div>
<label class="lab">Tell us more</label><textarea placeholder="e.g. It moved to Tuesdays at 7 in November"></textarea>
<label class="lab">Where did you see that?<small>optional link</small></label><input placeholder="Venue post, flyer, website">
<label class="lab">Your email<small>optional, only if you want a reply</small></label><input type="email" placeholder="you@example.com">
<button class="send">Send report</button><p class="fine">Reports go to the Stagebase team. We don't publish them.</p>`;

// Do Better guidelines: verbatim text and parser from the host mock.
const esc=t=>t.replace(/&/g,'&amp;').replace(/</g,'&lt;');
const dbcHtml=()=>{const L=fs.readFileSync(__dirname+'/../../stagebase-host/src/do-better-guidelines.txt','utf8').split(/\r?\n/).map(x=>x.trim()).filter(Boolean).slice(2);let h='',inUl=false;
for(const l of L){if(l.startsWith('* ')){if(!inUl){h+='<ul>';inUl=true}h+=`<li>${esc(l.slice(2))}</li>`}else{if(inUl){h+='</ul>';inUl=false}if(l.length<30)h+=`<h4>${esc(l)}</h4>`}}
return h+(inUl?'</ul>':'');};

// Host pages in a 720px column (host mock 5-cadence-weekday and 7b-list-details-comedy).
const DAYS=['S','M','T','W','T','F','S'];
const chips=(arr,on,cls='')=>`<div class="grid ${cls}">${arr.map((d,i)=>`<button aria-pressed="${on.includes(i)}">${d}</button>`).join('')}</div>`;
const topbar=t=>`<div class="top"><div class="col"><button class="ib" aria-label="Back">${BACK}</button><span>${t}</span></div></div>`;
const hostSchedule=topbar('Your mic · schedule')+`<div class="wrap col">
<h1 class="title">Pho Cao Open Mic</h1>
<span class="lab">Repeats</span><div class="opts"><button aria-pressed="false">Weekly</button><button aria-pressed="true">Monthly</button><button aria-pressed="false">One-off dates</button></div>
<span class="lab">Every</span><div class="step2"><button>&minus;</button><b>1</b><button>+</button><span>month</span></div>
<span class="lab">By</span><div class="opts"><button aria-pressed="true">Weekday</button><button aria-pressed="false">Date</button></div>
<span class="lab">Which weeks<small>pick any</small></span>${chips(['1st','2nd','3rd','4th','Last'],[0,2],'g5')}<span class="lab">Which day</span>${chips(DAYS,[0])}
<div class="row2"><div><label class="lab">Starts</label><input value="6:30 PM"></div><div><label class="lab">Sign-up</label><input value="6:00 PM"></div></div>
<div class="sum"><b>1st and 3rd Sunday of every month, 6:30 PM</b><span>Next: Sun Dec 20 · Sun Jan 3 · Sun Jan 17 · Sun Feb 7</span></div>
<button class="send">Save schedule</button><button class="way" aria-pressed="false" style="margin-top:12px">${CAL}<div><b>Skip dates</b><span>Take a night off any time, as far ahead as you like.</span></div></button><p class="fine" style="margin-bottom:24px">Need to end the mic for good? <b>Mark it ended</b></p></div>`;
const listDetails=topbar('List your mic · step 2 of 3')+`<div class="wrap col">
<div class="fh" style="margin-top:14px"><h3 data-t="Details">Details</h3></div><div class="opts" style="margin:6px 0 4px"><button aria-pressed="true">Fill in the form</button><button aria-pressed="false">Just describe it</button></div>
<label class="lab">Description<small>what it's like, who it's for</small></label><textarea>Friendly room, mostly new comics. Host does a quick set to open.</textarea>
<span class="lab">Cost</span><div class="opts"><button aria-pressed="false">Free</button><button aria-pressed="false">Cover</button><button aria-pressed="true">Buy something</button></div>
<div class="sub3b"><input value="One drink minimum"></div>
<span class="lab">Set length</span><div class="setlen"><input value="5"><span class="u">minutes</span></div>
<span class="lab">Comedy</span><div class="tl">
<div class="trow"><div><b>Bringer</b><span>Comics bring people to get a spot</span></div><span class="tog"></span></div>
<div class="trow sub3"><span>People each comic brings</span><div class="step2 sm"><button>&minus;</button><b>2</b><button>+</button></div></div>
<div class="trow"><div><b>Bucket mic</b><span>Names drawn at random, not first come</span></div><span class="tog no"></span></div><div class="trow"><div><b>Clean mic</b><span>No profanity or explicit material</span></div><span class="tog"></span></div><div class="trow"><div><b class="qrow">Do Better<button class="qb" aria-label="What is Do Better?">${HELP}</button></b><span>Follows the Do Better Comedy guidelines</span></div><span class="tog"></span></div></div>
<label class="lab">Anything else<small>optional</small></label><textarea placeholder="e.g. Light at 1 minute. Host closes."></textarea><button class="send">Next</button><div style="height:24px"></div></div>`;
const doBetter=`<section class="dlg wide" role="dialog" style="max-height:85vh"><div class="fsh"><div><h3>Do Better</h3><a class="src">${LINKI}Source: Do Better Comedy, Performer Guidelines</a></div><button class="ib" aria-label="Close">${X}</button></div><div class="fsb"><p class="lede">Do Better Comedy is a comedy group focused on making shows where marginalized groups and survivors of trauma aren't the punchline. Its shows are anti-racist, anti-misogynist, LGBTQIA+ friendly and respectful. Do Better guidelines don't require performers to be clean, but they must follow the guidelines below.</p><h4 class="gh">Performer Guidelines</h4>${dbcHtml()}</div></section>`;

// Chat content: copy from ../../stagebase-chat/src/build.cjs (chips option 1) and the live ChatOverlay.tsx.
const EV=['Pho Cao',"Seamus McCaffrey's",'Crescent Ballroom','Social Hall'];
const lk=t=>`<a class="ref" href="#">${t}</a>`;
const reply=`Coming up soon on the music side are open mics this Sunday (Dec 13) and Monday (Dec 14). Highlights include ${lk('Pho Cao')} in Scottsdale at 6:30 PM Sunday, ${lk("Seamus McCaffrey's")} in Phoenix at 7 PM Sunday, ${lk('Crescent Ballroom')} in Phoenix at 7 PM Monday, and ${lk('Social Hall')} in Tempe at 8:30 PM Monday. All are listed as free, but times are unverified, so confirm with the venue before you go.`;
const dock=`<aside class="dock" aria-label="Ask Stagebase"><div class="chat-head"><strong data-t="Ask Stagebase">Ask Stagebase</strong><button class="chat-new">New chat</button><button class="chat-col" aria-label="Collapse chat">${CHEV}</button></div>
<div class="msgs"><p class="m u">what mics are coming up soon, music</p><p class="m a">${reply}</p><div class="chips1">${EV.map(n=>`<a class="chip1" href="#">${n}${CHEV3}</a>`).join('')}</div></div>
<div class="foot"><input type="text" placeholder="Ask about open mics…"><button>Send</button></div></aside>`;

const F={
 'desk-remind':page(shot('home')+`<div class="scrim"></div><section class="dlg" role="dialog">${remind}</section>`),
 'desk-feedback':page(shot('event')+`<div class="scrim"></div><section class="dlg" role="dialog">${wrong}</section>`),
 'desk-dobetter':page(listDetails+`<div class="scrim"></div>`+doBetter),
 'desk-hostpage':page(hostSchedule),
 'desk-chat':page(`<div class="page-shot">${shot('home900','shot')}</div>`+dock),
 'phone-remind':page(shot('phone-home')+`<div class="scrim"></div><section class="sheet" role="dialog">${remind}</section>`),
};
for(const[k,v]of Object.entries(F))fs.writeFileSync(OUT+k+'.html',v);
module.exports=Object.keys(F);
