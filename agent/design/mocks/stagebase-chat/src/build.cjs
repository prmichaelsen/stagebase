// Stagebase chat mock: full-screen chat, animated thinking dots, clickable mic references + floating chips.
// Chip option 1 = paper chips (like the Details chip); option 2 = mini event cards in a scroll row. Palette G.
const fs=require('fs');const OUT=__dirname+'/../';
const L={paper:'#f2f2f6',text:'#16154a',muted:'#45447a',ink1:'#6b6bf5',ink2:'#a9a9ff',ink3:'#3d3dc4',mis:'#a9a9ff',on1:'#0f0f11',tint:'#dedefc',blend:'multiply'};
const D={paper:'#0f0f11',text:'#e8e8ea',muted:'#a9a9c4',ink1:'#8080ff',ink2:'#4b4bd6',ink3:'#b3b3ff',mis:'#4b4bd6',on1:'#0f0f11',tint:'#1b1b38',blend:'screen'};
const decl=o=>Object.entries(o).map(([k,v])=>`--${k}:${v}`).join(';');
const EV=[{id:'s_phocao_su',name:'Pho Cao Open Mic',t:'Sun 6:30 PM',v:'Scottsdale'},{id:'s_seamus',name:"Seamus McCaffrey's Open Mic",t:'Sun 7:00 PM',v:'Phoenix'},{id:'s_crescent',name:'Crescent Ballroom Open Mic',t:'Mon 7:00 PM',v:'Phoenix'},{id:'s_social',name:'Social Hall Open Mic',t:'Mon 8:30 PM',v:'Tempe'}];
const lk=(i,txt)=>`<a class="ref" href="#">${txt}</a>`;
const reply=`Coming up soon on the music side are open mics this Sunday (Dec 13) and Monday (Dec 14). Highlights include ${lk(0,'Pho Cao')} in Scottsdale at 6:30 PM Sunday, ${lk(1,"Seamus McCaffrey's")} in Phoenix at 7 PM Sunday, ${lk(2,'Crescent Ballroom')} in Phoenix at 7 PM Monday, and ${lk(3,'Social Hall')} in Tempe at 8:30 PM Monday. All are listed as free, but times are unverified, so confirm with the venue before you go.`;
const chips1=`<div class="chips1">${EV.map(e=>`<a class="chip1" href="#">${e.name.replace(' Open Mic','')}<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg></a>`).join('')}</div>`;
const chips2=`<div class="chips2">${EV.map(e=>`<a class="chip2" href="#"><b>${e.t}</b><span>${e.name}</span><small>${e.v}</small></a>`).join('')}</div>`;
const page=(opt,thinking)=>`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link href="https://fonts.googleapis.com/css2?family=Archivo+Black&family=Archivo:wght@400;600;800&display=swap" rel="stylesheet">
<script>(function(){var t=new URLSearchParams(location.search).get('theme');if(t)document.documentElement.dataset.theme=t;})();</script>
<style>:root{${decl(L)};color-scheme:light}:root[data-theme=dark]{${decl(D)};color-scheme:dark}
*{box-sizing:border-box}html,body{margin:0;height:100%}body{background:var(--paper);color:var(--text);font-family:Archivo,system-ui,sans-serif}
svg{display:block}
.chat{position:fixed;inset:0;display:flex;flex-direction:column;background:var(--paper)}
.head{display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border-bottom:4px solid var(--ink1);padding-top:max(12px,env(safe-area-inset-top))}
.head strong{font:400 20px "Archivo Black";text-transform:uppercase;color:var(--ink1);position:relative;isolation:isolate}
.head strong::before{content:attr(data-t);position:absolute;left:3px;top:2px;white-space:nowrap;color:var(--mis);mix-blend-mode:var(--blend);z-index:-1}
.x{width:44px;height:44px;border:3px solid var(--ink1);background:var(--paper);display:flex;align-items:center;justify-content:center;color:var(--text)}.x svg{width:22px;height:22px}
.msgs{flex:1;overflow:auto;padding:16px;display:flex;flex-direction:column;gap:12px}
.m{max-width:88%;padding:10px 14px;font:400 17px/1.5 Archivo}
.u{align-self:flex-end;background:var(--ink1);color:var(--on1);font-weight:600}
.a{align-self:flex-start;background:var(--tint)}
.ref{color:var(--text);font-weight:800;text-decoration:underline;text-decoration-color:var(--ink1);text-decoration-thickness:3px;text-underline-offset:3px}
.chips1{display:flex;flex-wrap:wrap;gap:10px;margin:2px 0 4px}
.chip1{display:flex;align-items:center;gap:2px;background:var(--paper);color:var(--ink3);border:3px solid var(--ink1);padding:6px 6px 6px 10px;font:800 13px Archivo;text-transform:uppercase;letter-spacing:1px;text-decoration:none;box-shadow:3px 3px 0 var(--mis)}
.chip1 svg{width:16px;height:16px}
.chips2{display:flex;gap:10px;overflow-x:auto;margin:2px -16px 4px;padding:2px 16px 8px;scrollbar-width:none}
.chip2{flex:0 0 168px;display:flex;flex-direction:column;gap:2px;background:var(--paper);border:3px solid var(--ink1);padding:8px 10px;text-decoration:none;color:var(--text);box-shadow:3px 3px 0 var(--mis)}
.chip2 b{font:400 15px "Archivo Black";color:var(--ink1);text-transform:uppercase}.chip2 span{font:800 14px/1.15 Archivo;text-transform:uppercase}.chip2 small{font:600 13px Archivo;color:var(--muted)}
.think{align-self:flex-start;background:var(--tint);padding:14px 16px;display:flex;gap:7px}
.think i{width:10px;height:10px;border-radius:50%;background:var(--ink1);box-shadow:2px 2px 0 var(--mis);animation:b 1s infinite ease-in-out}
.think i:nth-child(2){animation-delay:.15s}.think i:nth-child(3){animation-delay:.3s}
@keyframes b{0%,60%,100%{transform:translateY(0);opacity:.5}30%{transform:translateY(-7px);opacity:1}}
@media (prefers-reduced-motion:reduce){.think i{animation:p 1.4s infinite}@keyframes p{50%{opacity:.35}}}
.foot{display:flex;border-top:4px solid var(--ink1);padding-bottom:env(safe-area-inset-bottom)}
.foot input{flex:1;min-width:0;border:0;background:var(--paper);color:var(--text);font:600 16px Archivo;padding:16px}
.foot button{border:0;border-left:3px solid var(--ink1);background:var(--ink1);color:var(--on1);font:800 15px Archivo;text-transform:uppercase;letter-spacing:1px;padding:0 20px}
</style></head><body><section class="chat">
<div class="head"><strong data-t="Ask Stagebase">Ask Stagebase</strong><button class="x" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button></div>
<div class="msgs"><div class="m u">what mics are coming up soon, music</div>
<div class="m a">${reply}</div>${opt===1?chips1:chips2}
${thinking?'<div class="m u">any blues jams this week?</div><div class="think" role="status" aria-label="Thinking"><i></i><i></i><i></i></div>':''}</div>
<div class="foot"><input placeholder="Ask about open mics…"><button>Send</button></div></section></body></html>`;
for(const o of [1,2]){fs.writeFileSync(OUT+`chips-${o}.html`,page(o,false));fs.writeFileSync(OUT+`chips-${o}-thinking.html`,page(o,true));}
