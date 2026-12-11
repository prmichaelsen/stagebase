// Stagebase host mocks: claim an existing listing (prove it's yours by posting a code or emailing from the venue),
// list a new mic as its host, the host's edit page (signed in by emailed link), and the public page once a host keeps it current. Palette G.
// do-better-guidelines.txt: Do Better Comedy "Performer Guidelines", https://docs.google.com/document/d/1IDlhghImBjulYe5F8cSWRHYXM-d8JHrES3xsJ1Ajy6A, exported as text 2026-12-11. Shown verbatim with attribution in the Do Better modal.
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
.sheet{position:fixed;left:0;right:0;bottom:0;z-index:6;background:var(--paper);border-top:4px solid var(--ink1);padding:14px 16px 24px;max-height:96vh;overflow:auto}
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
.parsed{border:3px solid var(--ink1)}.prow{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px}.prow+.prow{border-top:2px solid var(--tint)}
.prow b{display:block;font:800 12px Archivo;letter-spacing:1.5px;text-transform:uppercase;margin-bottom:2px}.prow span{line-height:1.4}.prow .ib{width:40px;height:40px}.prow .ib svg{width:18px;height:18px}
.prow.miss{background:var(--tint)}.prow.miss span{color:var(--muted);font-style:italic}
.dates div span small{display:block;font-weight:400;font-size:13px;color:var(--muted);margin-top:2px}
.dates .off2{background:var(--tint)}
.qrow{display:flex!important;align-items:center;gap:6px}.qb{width:28px;height:28px;border:0;background:none;color:var(--ink1);padding:0;display:flex;align-items:center;justify-content:center}.qb svg{width:20px;height:20px}
.modal{position:fixed;left:16px;right:16px;top:50%;transform:translateY(-50%);z-index:6;background:var(--paper);border:3px solid var(--ink1);box-shadow:6px 6px 0 var(--mis);padding:16px}
.modal p{margin:0 0 10px;line-height:1.5}.modal ul{margin:0 0 12px;padding-left:20px;line-height:1.6}.modal a{color:var(--ink1);font-weight:800}
.mcs{display:flex;flex-wrap:wrap;gap:6px}.mc{display:inline-flex;align-items:center;gap:4px;border:2px dashed var(--ink1);padding:5px 9px;font:600 13px Archivo;color:var(--muted)}
.mc.on{border-style:solid;background:var(--tint);color:var(--text)}.mc svg{width:14px;height:14px;color:var(--ink1)}
.fsm{position:fixed;inset:0;z-index:7;background:var(--paper);display:flex;flex-direction:column}
.fsh{flex:none;display:flex;justify-content:space-between;align-items:flex-start;gap:10px;padding:14px 16px;border-bottom:3px solid var(--ink1)}
.fsh h3{font:400 26px/1 "Archivo Black";text-transform:uppercase;margin:4px 0 8px;color:var(--ink1);text-shadow:3px 2px 0 var(--mis)}
.src{display:inline-flex;align-items:center;gap:6px;color:var(--ink1);font:800 13px Archivo;text-decoration:underline}.src svg{width:15px;height:15px}
.fsb{flex:1;overflow:auto;padding:4px 16px 32px}.fsb h4{font:800 13px Archivo;letter-spacing:1.5px;text-transform:uppercase;margin:20px 0 8px;color:var(--ink1)}
.fsb p{line-height:1.55;margin:14px 0 0}.fsb .lede{font-weight:600;margin-top:16px;padding-bottom:16px;border-bottom:3px solid var(--tint)}.fsb .gh{font:400 18px "Archivo Black";letter-spacing:0;color:var(--text)}.fsb ul{margin:0;padding-left:20px}.fsb li{line-height:1.5;margin-bottom:8px}
.tog.no{background:var(--paper)}.tog.no::after{right:auto;left:2px;background:var(--ink1)}
.mail{margin:14px;border:2px solid var(--tint);background:var(--paper)}
.mail .hd{padding:12px 14px;border-bottom:2px solid var(--tint);font-size:13px;color:var(--muted);line-height:1.6}.mail .hd b{color:var(--text)}
.mail .bd{padding:16px 14px}.mail .bd p{margin:0 0 12px;line-height:1.5}
.mail .note{border-left:4px solid var(--ink1);padding:4px 0 4px 12px;color:var(--muted);font-style:italic;margin:0 0 12px}
.phone{padding:16px 14px}.phone .who{text-align:center;font:800 13px Archivo;letter-spacing:1px;color:var(--muted);margin-bottom:14px}
.bub{max-width:86%;background:var(--tint);border-radius:18px 18px 18px 4px;padding:11px 14px;line-height:1.45;font-size:15px;margin-bottom:8px}
.bub a{color:var(--ink1);font-weight:600;word-break:break-all}
.ask{font:800 15px Archivo;margin:2px 0 14px;line-height:1.4}
.ch{display:block;width:100%;text-align:left;border:3px solid var(--ink1);background:var(--paper);color:var(--text);font:800 15px Archivo;text-transform:uppercase;letter-spacing:.5px;padding:14px;margin-top:8px}
.ch small{display:block;font:400 14px Archivo;text-transform:none;letter-spacing:0;color:var(--muted);margin-top:3px}
.ch[aria-pressed=true]{background:var(--ink1);color:var(--on1);box-shadow:3px 3px 0 var(--mis)}.ch[aria-pressed=true] small{color:var(--on1)}
.sub2{border:3px solid var(--ink1);border-top:0;padding:12px;background:var(--tint)}
.sub2 .opts{margin-bottom:10px}`;
const head=(t,close=true)=>`<div class="fh"><h3 data-t="${t}">${t}</h3>${close?`<button class="ib" aria-label="Close">${X}</button>`:''}</div>`;
const page=(body)=>`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link href="https://fonts.googleapis.com/css2?family=Archivo+Black&family=Archivo:wght@400;600;800&display=swap" rel="stylesheet"><script>(function(){var t=new URLSearchParams(location.search).get('theme');if(t)document.documentElement.dataset.theme=t;})();</script><style>${css}</style></head><body>${body}</body></html>`;
const event=(box)=>`<div class="wrap bg"><h1 class="title">Pho Cao Open Mic</h1><p class="meta">Sundays · 6:30 PM · Pho Cao, Scottsdale</p><h2>Where this comes from</h2>${box}</div>`;
const unverifiedBox=`<div class="bgbox"><p>We found this on a listing site but have not checked the primary source.</p></div>`;
const hostedBox=`<div class="bgbox hosted">${BADGE}<div><b>Kept current by the host</b><p>Updated by Dana R., host, on Dec 9. Sign-up 6:00 PM at the bar. No cover.</p></div></div>`;
const ways=(pick)=>`<span class="lab">Prove it's yours</span>
<button class="way" aria-pressed="${pick==='code'}">${HASH}<div><b>Post a code</b><span>Put a short code on the mic's Instagram, Facebook, X, Bluesky or website.</span></div></button>
<button class="way" aria-pressed="${pick==='mail'}">${MAIL}<div><b>Email from the venue</b><span>We send a link to an address at the venue's own website.</span></div></button>`;

const DAYS=['S','M','T','W','T','F','S'];
const chips=(arr,on,cls='')=>`<div class="grid ${cls}">${arr.map((d,i)=>`<button aria-pressed="${on.includes(i)}">${d}</button>`).join('')}</div>`;
const cad=(rep,mode)=>{
 const summary=rep==='week'?'Every other Sunday':mode==='wd'?'1st and 3rd Sunday of every month':'The 1st of every month';
 const dates=rep==='week'?['Sun Dec 13','Sun Dec 27','Sun Jan 10','Sun Jan 24']:mode==='wd'?['Sun Dec 20','Sun Jan 3','Sun Jan 17','Sun Feb 7']:['Fri Jan 1','Mon Feb 1','Sun Mar 1','Wed Apr 1'];
 const body=rep==='week'?`<span class="lab">Every</span><div class="step2"><button>&minus;</button><b>2</b><button>+</button><span>weeks</span></div>
<span class="lab">On</span>${chips(DAYS,[0])}<label class="lab">Starting</label><input type="date" value="2026-12-13">`
 :`<span class="lab">Every</span><div class="step2"><button>&minus;</button><b>1</b><button>+</button><span>month</span></div>
<span class="lab">By</span><div class="opts"><button aria-pressed="${mode==='wd'}">Weekday</button><button aria-pressed="${mode==='date'}">Date</button></div>`+
 (mode==='wd'?`<span class="lab">Which weeks<small>pick any</small></span>${chips(['1st','2nd','3rd','4th','Last'],[0,2],'g5')}<span class="lab">Which day</span>${chips(DAYS,[0])}`
 :`<span class="lab">Which dates<small>pick any</small></span>${chips([...Array(31)].map((_,i)=>i+1).concat(['Last']),[0])}`);
 return page(`<div class="top"><button class="ib" aria-label="Back">${BACK}</button><span>Your mic</span></div><div class="wrap">
<h1 class="title">Pho Cao Open Mic</h1>
<span class="lab">Repeats</span><div class="opts"><button aria-pressed="${rep==='week'}">Weekly</button><button aria-pressed="${rep==='month'}">Monthly</button><button aria-pressed="false">One-off dates</button></div>
${body}
<div class="row2"><div><label class="lab">Starts</label><input value="6:30 PM"></div><div><label class="lab">Sign-up</label><input value="6:00 PM"></div></div>
<div class="sum"><b>${summary}, 6:30 PM</b><span>Next: ${dates.join(' · ')}</span></div>
<label class="lab">Cost</label><input value="Free">
<label class="lab">Notes<small>how sign-up works, slot length, gear</small></label><textarea>Sign up at the bar. 3 songs or 8 minutes. PA and one mic provided.</textarea>
<button class="send">Save</button><button class="way" aria-pressed="false" style="margin-top:12px">${CAL}<div><b>Skip dates</b><span>Take a night off any time, as far ahead as you like.</span></div></button><p class="fine" style="margin-bottom:24px">Need to end the mic for good? <b>Mark it ended</b></p></div>`);};

const CAL=sv('<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>');
const PEN=sv('<path d="M21.17 6.81a1 1 0 0 0-3.99-3.99L3.84 16.17a2 2 0 0 0-.5.83l-1.32 4.35a.5.5 0 0 0 .62.62l4.35-1.32a2 2 0 0 0 .83-.5z"/>');
const HELP=sv('<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>');
const lp=(n,t,body,btn,after='')=>page(`<div class="top"><button class="ib" aria-label="Back">${BACK}</button><span>List your mic · step ${n} of 3</span></div><div class="wrap">
<div class="fh" style="margin-top:14px"><h3 data-t="${t}">${t}</h3></div>${body}<button class="send">${btn}</button>${after}<div style="height:24px"></div></div>`);
const mode=m=>`<div class="opts" style="margin:6px 0 4px"><button aria-pressed="${m==='form'}">Fill in the form</button><button aria-pressed="${m==='ai'}">Just describe it</button></div>`;
const cost=pick=>`<span class="lab">Cost</span><div class="opts"><button aria-pressed="${pick==='free'}">Free</button><button aria-pressed="${pick==='cover'}">Cover</button><button aria-pressed="${pick==='drink'}">Buy something</button></div>
<div class="sub3b">${pick==='cover'?'<input type="number" inputmode="decimal" value="5" aria-label="Cover in dollars">':'<input value="One drink minimum">'}</div>`;
const pr=(k,v,miss)=>`<div class="prow${miss?' miss':''}"><div><b>${k}</b><span>${v}</span></div><button class="ib" aria-label="Edit ${k}">${miss?'<b style="font:800 12px Archivo">ADD</b>':PEN}</button></div>`;

const months=[['December',[['Sun Dec 20',0]]],['January',[['Sun Jan 3',1,'Holiday week. See you Jan 17.'],['Sun Jan 17',0]]],['February',[['Sun Feb 7',0],['Sun Feb 21',1,'Venue is closed for a private event.']]],['March',[['Sun Mar 7',0],['Sun Mar 21',0]]]];
const skipList=()=>page(`<div class="top"><button class="ib" aria-label="Back">${BACK}</button><span>Your mic · skip dates</span></div><div class="wrap">
<div class="fh" style="margin-top:14px"><h3 data-t="Skip dates">Skip dates</h3></div>
<p class="sub">1st and 3rd Sunday of every month, 6:30 PM. Turn a date off to skip it. People with reminders hear about it.</p>
${months.map(([m,ds])=>`<span class="lab">${m}</span><div class="dates">${ds.map(([d,off,note])=>`<div${off?' class="off2"':''}><span><b${off?' class="off"':''}>${d}</b>${off?`<small>Skipped · ${note}</small>`:''}</span><span class="tog${off?' no':''}"></span></div>`).join('')}</div>`).join('')}
<button class="send" style="background:var(--paper);color:var(--text)">Show more dates</button><div style="height:24px"></div></div>`);

const LINKI=sv('<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>');
const esc=t=>t.replace(/&/g,'&amp;').replace(/</g,'&lt;');
const dbcHtml=()=>{const L=fs.readFileSync(__dirname+'/do-better-guidelines.txt','utf8').split(/\r?\n/).map(x=>x.trim()).filter(Boolean).slice(2);let h='',inUl=false;
for(const l of L){if(l.startsWith('* ')){if(!inUl){h+='<ul>';inUl=true}h+=`<li>${esc(l.slice(2))}</li>`}else{if(inUl){h+='</ul>';inUl=false}if(l.length<30)h+=`<h4>${esc(l)}</h4>`}}
return h+(inUl?'</ul>':'');};
const F={
 '1-claim-entry':page(event(unverifiedBox)+`<div class="wrap"><div class="hostrow"><p><b>Run this mic?</b> Claim it to keep the day, time and sign-up current.</p><button class="btn">Claim it</button></div></div>`),
 '2-claim-who':page(event(unverifiedBox)+`<div class="scrim"></div><section class="sheet" role="dialog"><p class="step">Step 1 of 2</p>${head('Claim this mic')}
<p class="sub">For <b>Pho Cao Open Mic</b>. Once you're confirmed, you can edit it any time.</p>
<label class="lab">Your name</label><input placeholder="As it should appear on the listing" value="Dana R.">
<span class="lab">You are the</span><div class="opts"><button aria-pressed="true">Host</button><button aria-pressed="false">Venue staff</button><button aria-pressed="false">Booker</button></div>
<label class="lab">Your email<small>we send your sign-in link here</small></label><input type="email" placeholder="you@example.com">
<label class="lab">Your phone<small>optional, for texts</small></label><input type="tel" placeholder="(602) 555-0100">
<span class="lab">Weekly check-in by</span><div class="opts"><button aria-pressed="false">Email</button><button aria-pressed="false">Text</button><button aria-pressed="true">Both</button></div>
${ways('code')}<button class="send">Next</button></section>`),
 '3-claim-code':page(event(unverifiedBox)+`<div class="scrim"></div><section class="sheet" role="dialog"><p class="step">Step 2 of 2</p>${head('Your code')}
<p class="sub">Post it whenever it suits you. Work it into a caption, a story, a bio or the venue's page. It only has to be public, not obvious.</p>
<div class="code"><strong>SB-4K7Q</strong><button class="ib" aria-label="Copy code">${COPY}</button></div>
<label class="lab">Already posted it?<small>optional, you can add it later</small></label><input placeholder="Link to the post or page">
<button class="send">Finish sign-up</button><p class="fine">Your claim stays pending until we've seen the code. Your code and this link box are also on your page.</p></section>`),
 '4-claim-sent':page(event(unverifiedBox)+`<div class="scrim"></div><section class="sheet" role="dialog"><div class="done"><div class="ok">${CHECK}</div><h3>You're signed up</h3><p>Your claim on Pho Cao Open Mic is pending. Post the code when it suits you, then add the link from your page. We've emailed you a sign-in link.</p><button class="send" style="margin-top:0">Go to your page</button></div></section>`),
 '4b-claim-pending':page(`<div class="top"><button class="ib" aria-label="Back">${BACK}</button><span>Your mic</span></div><div class="wrap">
<h1 class="title">Pho Cao Open Mic</h1>
<div class="bgbox" style="margin:10px 0 0"><b class="step" style="color:var(--text)">Claim pending</b><p style="margin:4px 0 0;line-height:1.5;font-size:15px;color:var(--muted)">Post your code somewhere public, then add the link. Once we've seen it, you can edit the listing.</p></div>
<div class="code" style="margin-top:14px"><strong>SB-4K7Q</strong><button class="ib" aria-label="Copy code">${COPY}</button></div>
<label class="lab">Where did you post it?</label><input placeholder="Link to the post or page">
<button class="send">Send for review</button>
<p class="fine">Prefer email? <b>Prove it with an address at the venue's website</b></p></div>`),
 '5-cadence-weekday':cad('month','wd'),
 '5d-skip-dates':skipList(),
 '5e-skip-one':page(skipList().match(/<body>([\s\S]*)<\/body>/)[1]+`<div class="scrim"></div><section class="sheet" role="dialog">${head('Skip Sun Jan 17?')}
<p class="sub">The listing will say it's off that night, and the 9 people with reminders get a heads-up now.</p>
<label class="lab">Note to attendees<small>optional</small></label><textarea placeholder="e.g. Back on Feb 7"></textarea>
<button class="send">Skip this date</button></section>`),
 '5b-cadence-date':cad('month','date'),
 '5c-cadence-weeks':cad('week'),
 '6-event-hosted':page(event(hostedBox)+`<div class="wrap bg"><h2>Next dates</h2><p>Sun Dec 13 · <s>Sun Dec 20</s> skipped · Sun Dec 27</p></div>`),
 '7-list-basics':lp(1,'Basics',`<p class="sub">You host it, so you can list it now and edit it any time.</p>
<label class="lab">Name of the mic</label><input value="Laugh Lab Tuesdays">
<label class="lab">Venue</label><input value="The Hidden House, Phoenix">
<span class="lab">What kind</span><div class="opts"><button aria-pressed="true">Comedy</button><button aria-pressed="false">Music</button><button aria-pressed="false">Poetry</button><button aria-pressed="false">Open jam</button><button aria-pressed="false">Variety</button></div>
<span class="lab">When</span><button class="way" aria-pressed="false">${CAL}<div><b>Every Tuesday, 8:00 PM</b><span>Sign-up 7:30 PM. Tap to change the schedule.</span></div></button>`,'Next'),
 '7b-list-details-comedy':lp(2,'Details',mode('form')+`
<label class="lab">Description<small>what it's like, who it's for</small></label><textarea>Friendly room, mostly new comics. Host does a quick set to open.</textarea>
${cost('drink')}
<span class="lab">Set length</span><div class="setlen"><input value="5"><span class="u">minutes</span></div>
<span class="lab">Comedy</span><div class="tl">
<div class="trow"><div><b>Bringer</b><span>Comics bring people to get a spot</span></div><span class="tog"></span></div>
<div class="trow sub3"><span>People each comic brings</span><div class="step2 sm"><button>&minus;</button><b>2</b><button>+</button></div></div>
<div class="trow"><div><b>Bucket mic</b><span>Names drawn at random, not first come</span></div><span class="tog no"></span></div><div class="trow"><div><b>Clean mic</b><span>No profanity or explicit material</span></div><span class="tog"></span></div><div class="trow"><div><b class="qrow">Do Better<button class="qb" aria-label="What is Do Better?">${HELP}</button></b><span>Follows the Do Better Comedy guidelines</span></div><span class="tog"></span></div></div>
<label class="lab">Anything else<small>optional</small></label><textarea placeholder="e.g. Light at 4:30. Host closes."></textarea>`,'Next'),
 '7c-list-details-music':lp(2,'Details',mode('form')+`
<label class="lab">Description<small>what it's like, who it's for</small></label><textarea>Acoustic songwriter night on the patio. Originals and covers welcome.</textarea>
${cost('cover')}
<span class="lab">Set length<small>fill in one or both</small></span><div class="setlen"><input value="3"><span class="u">songs</span><span class="u" style="color:var(--muted)">or</span><input value="15"><span class="u">min</span></div><p class="fine" style="margin-top:6px">Leave either box empty. If you fill in both, it's whichever comes first.</p>

<label class="lab">Anything else<small>optional</small></label><textarea placeholder="e.g. Bring your own guitar. Two mics, one DI."></textarea>`,'Next'),
 '7d-list-describe':lp(2,'Details',mode('ai')+`
<p class="sub">We'll pull out the details and show you before anything is saved.</p>
<span class="lab">Things to mention<small>checked ones we can already see</small></span><div class="mcs"><span class="mc on">${CHECK}When</span><span class="mc on">${CHECK}Sign-up time</span><span class="mc on">${CHECK}Cost</span><span class="mc on">${CHECK}Set length</span><span class="mc on">${CHECK}Bringer</span><span class="mc">Bucket mic</span><span class="mc">Clean mic</span><span class="mc">Do Better</span><span class="mc on">${CHECK}What the room is like</span></div><span class="lab">Your description</span>
<textarea style="min-height:200px">Laugh Lab is every Tuesday at the Hidden House. Sign up at 7:30, show at 8. 5 min sets, light at 4:30. It's a bringer, bring 2 people and you're guaranteed a spot. No cover but there's a one drink minimum. Mostly newer comics, super supportive room.</textarea>
`,'Pull out the details'),
 '7e-list-parsed':lp(2,"Here's what we got",`<p class="sub">From your description. Tap anything that's wrong.</p>
<div class="parsed">
${pr('When','Every Tuesday, show 8:00 PM, sign-up 7:30 PM')}
${pr('Description','Mostly newer comics, super supportive room.')}
${pr('Cost','Free, one drink minimum')}
${pr('Set length','5 minutes')}
${pr('Bringer','Yes, 2 people each')}
${pr('Other notes','Light at 4:30. Bring 2 and your spot is guaranteed.')}
</div>`,'Looks right','<button class="send" style="margin-top:8px;background:var(--paper);color:var(--text)">Edit the description</button>'),
 '7f-list-contact':lp(3,'You',`<label class="lab">Your name</label><input value="Dana R.">
<label class="lab">Your email<small>we send your sign-in link here</small></label><input type="email" placeholder="you@example.com">
<label class="lab">Your phone<small>optional, for texts</small></label><input type="tel" placeholder="(602) 555-0100">
<span class="lab">Weekly check-in by</span><div class="opts"><button aria-pressed="false">Email</button><button aria-pressed="false">Text</button><button aria-pressed="true">Both</button></div>
${ways('code')}`,'Finish sign-up','<p class="fine">Your listing shows as pending until we\'ve checked it\'s yours.</p>'),
};

const LINK='stagebase.app/c/7fQ2xa';
const choices=(pick,extra='')=>[['on',"It's happening",'Sun Dec 20, 6:30 PM as usual'],['skip','Skipping this one','Back for the one after'],['pause',"It's paused",'Off until a date, or until further notice'],['end','Discontinued','The mic has ended']].map(([k,t,d])=>`<button class="ch" aria-pressed="${pick===k}">${t}<small>${d}</small></button>${pick===k?extra:''}`).join('');
const checkin=(pick,extra='')=>page(`<div class="top"><span>Stagebase · host check-in</span></div><div class="wrap">
<h1 class="title">Pho Cao Open Mic</h1><p class="ask">Is it on for the next one, Sunday Dec 20?</p>${choices(pick,extra)}
<label class="lab">Note to attendees<small>optional, shown on the listing and in reminders</small></label><textarea placeholder="e.g. Sign-up moves to 5:45 this week">${pick==='skip'?'Holiday week. See you Dec 27.':''}</textarea>
<button class="send">Send</button><p class="fine" style="margin-bottom:24px">This link works without signing in and expires after the event.</p></div>`);
Object.assign(F,{
 '7g-do-better-modal':page(F['7b-list-details-comedy'].match(/<body>([\s\S]*)<\/body>/)[1]+`<section class="fsm" role="dialog"><div class="fsh"><div><h3>Do Better</h3><a class="src">${LINKI}Source: Do Better Comedy, Performer Guidelines</a></div><button class="ib" aria-label="Close">${X}</button></div><div class="fsb"><p class="lede">Do Better Comedy is a comedy group focused on making shows where marginalized groups and survivors of trauma aren't the punchline. Its shows are anti-racist, anti-misogynist, LGBTQIA+ friendly and respectful. They aren't clean comedy. Do Better guidelines don't require performers to be clean, but they must follow the guidelines below.</p><h4 class="gh">Performer Guidelines</h4>${dbcHtml()}</div></section>`),
 '8-checkin-email':page(`<div class="mail"><div class="hd"><b>Stagebase</b> &lt;hi@stagebase.app&gt;<br>To: Dana R.<br><b>Is Pho Cao Open Mic on Sunday Dec 20?</b></div><div class="bd">
<p>Hi Dana, thanks for running last night's mic.</p><p>One tap tells everyone with a reminder whether the next one is on.</p>
<button class="send" style="margin:4px 0 14px">Confirm Sunday Dec 20</button>
<p class="fine">Or open ${LINK}. You get this the morning after each mic. <b>Change how we reach you</b></p></div></div>`),
 '9-checkin-text':page(`<div class="phone"><div class="who">STAGEBASE</div><div class="bub">Stagebase: Thanks for running Pho Cao Open Mic last night. Is it on for Sun Dec 20? Tap to confirm, skip or pause: <a>${LINK}</a></div><div class="bub" style="background:transparent;padding:0 4px;font-size:13px;color:var(--muted)">Reply STOP to stop texts.</div></div>`),
 '10-checkin-page':checkin('skip'),
 '11-checkin-paused':checkin('pause',`<div class="sub2"><div class="opts"><button aria-pressed="true">Until a date</button><button aria-pressed="false">Indefinitely</button></div><input type="date" value="2027-01-10"></div>`),
 '12-checkin-sent':page(`<div class="top"><span>Stagebase · host check-in</span></div><div class="wrap"><div class="done" style="padding-top:40px"><div class="ok">${CHECK}</div><h3>Sent</h3><p>The listing now says Pho Cao Open Mic is skipping Sun Dec 20. The 14 people with reminders for it get your note today.</p><button class="send" style="margin-top:0">Edit the listing</button></div></div>`),
 '13-attendee-notice':page(`<div class="phone"><div class="who">STAGEBASE</div><div class="bub">Stagebase: Pho Cao Open Mic is skipping Sun Dec 20. From the host: "Holiday week. See you Dec 27." <a>stagebase.app/e/pho-cao</a></div></div>
<div class="mail" style="margin-top:4px"><div class="hd"><b>Stagebase</b> &lt;hi@stagebase.app&gt;<br><b>Pho Cao Open Mic: skipping Sun Dec 20</b></div><div class="bd"><p>The host says this Sunday's mic is off.</p><p class="note">Holiday week. See you Dec 27.</p><p>Next one: <b>Sun Dec 27, 6:30 PM</b>, Pho Cao, Scottsdale.</p><p class="fine">You set a reminder for this mic. <b>Stop reminders</b></p></div></div>`),
});
for(const[k,v]of Object.entries(F))fs.writeFileSync(OUT+k+'.html',v);
module.exports=Object.keys(F);
