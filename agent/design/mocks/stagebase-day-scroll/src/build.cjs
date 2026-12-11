// Stagebase day strip mock: infinite horizontal day scroll, floating arrows (tap = scroll 3 days), month picker.
// Two month pickers: 1 = month grid sheet, 2 = month calendar sheet. Palette G. Run: node build.cjs
const fs = require('fs');
const OUT = __dirname + '/../';
const grain = (r, g, b, a) => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='1.1' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 0 0 0 ${a} 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`;
const L = { blend: 'multiply', grain: grain(.3, .28, .35, .5), 'grain-op': '.35', 'blob-op': '.9', paper: '#f2f2f6', text: '#16154a', muted: '#45447a', ink1: '#6b6bf5', ink2: '#a9a9ff', ink3: '#3d3dc4', mis: '#a9a9ff', on1: '#0f0f11', tint: '#dedefc', scrim: 'rgba(22,21,74,.45)' };
const D = { blend: 'screen', grain: grain(.85, .8, .95, .5), 'grain-op': '.12', 'blob-op': '.75', paper: '#0f0f11', text: '#e8e8ea', muted: '#a9a9c4', ink1: '#8080ff', ink2: '#4b4bd6', ink3: '#b3b3ff', mis: '#4b4bd6', on1: '#0f0f11', tint: '#1b1b38', scrim: 'rgba(0,0,0,.6)' };
const decl = o => Object.entries(o).map(([k, v]) => `--${k}:${v}`).join(';');

const html = picker => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Stagebase — day scroll + month picker ${picker}</title>
<link href="https://fonts.googleapis.com/css2?family=Archivo+Black&family=Archivo:wght@400;600;800&display=swap" rel="stylesheet">
<script>(function(){var t=new URLSearchParams(location.search).get('theme');if(t)document.documentElement.dataset.theme=t;})();</script>
<style>
:root{${decl(L)};color-scheme:light}
:root[data-theme="dark"]{${decl(D)};color-scheme:dark}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){${decl(D)};color-scheme:dark}}
*{box-sizing:border-box} html,body{margin:0}
body{background:var(--paper);color:var(--text);font-family:Archivo,system-ui,sans-serif;font-size:16px;overflow-x:clip;-webkit-text-size-adjust:100%}
body::after{content:"";position:fixed;inset:0;pointer-events:none;z-index:80;opacity:var(--grain-op);mix-blend-mode:var(--blend);background-image:var(--grain)}
svg{display:block} button{font-family:inherit;color:inherit}
.wrap{max-width:1180px;margin:0 auto;padding:0 16px}
.mis{position:relative;isolation:isolate;color:var(--ink1)}
.mis::before{content:attr(data-t);position:absolute;left:3px;top:2px;white-space:nowrap;color:var(--mis);mix-blend-mode:var(--blend);z-index:-1}
header.top{display:flex;justify-content:space-between;align-items:center;padding:14px 0;border-bottom:4px solid var(--ink1)}
.brand{font-family:"Archivo Black",sans-serif;font-size:24px;line-height:1;text-decoration:none;text-transform:uppercase}

.mrow{display:flex;justify-content:space-between;align-items:center;margin:14px 0 8px}
.month{display:flex;align-items:center;gap:8px;border:3px solid var(--ink1);background:var(--paper);padding:6px 10px;font:800 15px Archivo;text-transform:uppercase;letter-spacing:1px;cursor:pointer}
.month svg{width:18px;height:18px}
.today{border:0;background:transparent;font:800 14px Archivo;text-transform:uppercase;letter-spacing:1px;color:var(--ink1);text-decoration:underline;text-decoration-thickness:3px;text-underline-offset:4px;cursor:pointer;padding:6px 0}
.today[hidden]{display:none}

.stripwrap{position:relative}
.strip{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;border:3px solid var(--ink1);overscroll-behavior-x:contain}
.strip::-webkit-scrollbar{display:none}
.day{flex:0 0 calc((100vw - 38px)/7);max-width:120px;scroll-snap-align:start;position:relative;isolation:isolate;display:flex;flex-direction:column;align-items:center;gap:2px;padding:8px 0 9px;border:0;border-right:3px solid var(--ink1);background:transparent;cursor:pointer}
.day .dw{font-weight:800;font-size:12px;letter-spacing:1px;text-transform:uppercase}
.day .dn{font-family:"Archivo Black",sans-serif;font-size:24px;line-height:1.05}
.day .dots{display:flex;gap:3px;height:7px}.day .dots i{width:7px;height:7px;border-radius:50%;background:var(--mis)}
.day.first{border-left:0}
.day .mo{position:absolute;top:-1px;left:0;right:0;text-align:center;font:800 9px Archivo;letter-spacing:1px;background:var(--ink3);color:var(--paper);padding:1px 0}
.day.m1 .dw{margin-top:8px}
.day[aria-pressed="true"]{background:var(--ink1);color:var(--on1)}
.day[aria-pressed="true"]::before{content:"";position:absolute;inset:0;transform:translate(4px,4px);background:var(--mis);mix-blend-mode:var(--blend);z-index:-1}

.arrow{position:absolute;top:50%;z-index:5;width:44px;height:44px;border-radius:50%;border:3px solid var(--ink1);background:var(--paper);color:var(--ink1);display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:3px 3px 0 var(--mis);transition:opacity .2s}
.arrow svg{width:24px;height:24px}
.arrow.r{right:-10px;transform:translateY(-50%)}
.arrow.l{left:-10px;transform:translateY(-50%)}
.arrow[hidden]{display:flex;opacity:0;pointer-events:none}
.fade{position:absolute;top:3px;bottom:3px;width:36px;pointer-events:none;z-index:4}
.fade.r{right:3px;background:linear-gradient(90deg,transparent,var(--paper))}
.fade.l{left:3px;background:linear-gradient(270deg,transparent,var(--paper))}
.fade[hidden]{display:none}

.poster{position:relative;isolation:isolate;overflow:hidden;padding:18px 0 14px}
.poster .blob{position:absolute;z-index:-1;width:170px;height:170px;right:-40px;top:-34px;border-radius:50%;background:var(--ink2);opacity:var(--blob-op);mix-blend-mode:var(--blend)}
.poster h1{font-family:"Archivo Black",sans-serif;font-weight:400;text-transform:uppercase;margin:0;line-height:.85;font-size:clamp(44px,13vw,120px);letter-spacing:-.04em}
.poster .sub{font-weight:800;text-transform:uppercase;letter-spacing:1px;font-size:14px;margin-bottom:6px}

.scrim{position:fixed;inset:0;background:var(--scrim);z-index:60;opacity:0;pointer-events:none;transition:opacity .2s}
.sheet{position:fixed;left:0;right:0;bottom:0;z-index:70;background:var(--paper);border-top:4px solid var(--ink1);padding:14px 16px 26px;transform:translateY(105%);transition:transform .25s ease}
.open .scrim{opacity:1;pointer-events:auto}.open .sheet{transform:none}
.sh{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}
.sh .yr{display:flex;align-items:center;gap:6px}
.sh .yr span{font:400 24px "Archivo Black";min-width:4.2ch;text-align:center;text-transform:uppercase}
.ib{width:40px;height:40px;border:3px solid var(--ink1);background:var(--paper);display:flex;align-items:center;justify-content:center;cursor:pointer}
.ib svg{width:20px;height:20px}
.bk{display:flex;align-items:center;gap:2px;border:0;background:transparent;font:800 14px Archivo;text-transform:uppercase;letter-spacing:1px;color:var(--ink1);cursor:pointer;padding:0 8px 0 0;margin-right:4px;border-right:3px solid var(--ink1);height:40px}.bk svg{width:20px;height:20px}
.sh .yr span{font-size:20px}
.mgrid{display:grid;grid-template-columns:repeat(3,1fr);border-left:3px solid var(--ink1);border-top:3px solid var(--ink1)}
.mgrid button{border:0;border-right:3px solid var(--ink1);border-bottom:3px solid var(--ink1);background:transparent;padding:14px 0 10px;font:400 20px "Archivo Black";text-transform:uppercase;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:4px}
.mgrid button small{font:800 11px Archivo;letter-spacing:1px;color:var(--muted)}
.mgrid button[aria-current="true"]{background:var(--ink1);color:var(--on1)}.mgrid button[aria-current="true"] small{color:var(--on1)}
.mgrid button:disabled{opacity:.35;cursor:default}
.cal{border-left:3px solid var(--ink1);border-top:3px solid var(--ink1)}
.cal .wd,.cal .cells{display:grid;grid-template-columns:repeat(7,1fr)}
.cal .wd span{font:800 11px Archivo;letter-spacing:1px;text-align:center;padding:6px 0;border-right:3px solid var(--ink1);border-bottom:3px solid var(--ink1);background:var(--tint)}
.cal .cells button,.cal .cells i{border:0;border-right:3px solid var(--ink1);border-bottom:3px solid var(--ink1);background:transparent;height:48px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font:400 17px "Archivo Black";cursor:pointer}
.cal .cells button .dots{display:flex;gap:2px;height:5px}.cal .cells button .dots b{width:5px;height:5px;border-radius:50%;background:var(--mis)}
.cal .cells button.past{color:var(--muted);opacity:.55}
.cal .cells button.tdy{outline:3px solid var(--ink3);outline-offset:-6px}
.cal .cells button[aria-pressed="true"]{background:var(--ink1);color:var(--on1)}
.done{margin-top:12px;width:100%;border:3px solid var(--ink1);background:var(--ink1);color:var(--on1);padding:11px;font:800 15px Archivo;text-transform:uppercase;letter-spacing:1px;cursor:pointer}
button:focus-visible{outline:3px solid var(--mis);outline-offset:2px}
</style></head><body>
<div class="wrap">
  <header class="top"><a class="brand mis" data-t="Stagebase" href="#">Stagebase</a></header>
  <div class="mrow">
    <button class="month" id="monthBtn" type="button" aria-haspopup="dialog"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/></svg><span id="monthLbl">December 2026</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></button>
    <button class="today" id="todayBtn" type="button" hidden>Back to today</button>
  </div>
  <div class="stripwrap">
    <div class="fade l" id="fadeL" hidden></div>
    <button class="arrow l" id="arrL" type="button" aria-label="Back 3 days" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg></button>
    <nav class="strip" id="strip" aria-label="Days"></nav>
    <div class="fade r" id="fadeR"></div>
    <button class="arrow r" id="arrR" type="button" aria-label="Forward 3 days"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg></button>
  </div>
  <section class="poster"><span class="blob"></span><div class="sub" id="cnt">3 events</div><h1 class="mis" id="title" data-t="Tonight">Tonight</h1></section>
</div>
<div class="scrim" id="scrim"></div>
<section class="sheet" id="sheet" role="dialog" aria-modal="true" aria-label="Pick a month">
  <div class="sh">
    <div class="yr"><button class="bk" type="button" id="back" style="display:none" aria-label="Back to months"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>Months</button><button class="ib" type="button" id="prev" aria-label="Previous"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg></button><span id="shLbl">2026</span><button class="ib" type="button" id="next" aria-label="Next"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg></button></div>
    <button class="ib" type="button" id="close" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
  </div>
  <div id="sheetBody"></div>
</section>
<script>
(function(){
const PICKER=${picker};
const MS=['January','February','March','April','May','June','July','August','September','October','November','December'];
const DW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'], DWL=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const T0=new Date(2026,11,11); // mock "today"
const dayMs=864e5, addD=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
const same=(a,b)=>a.getFullYear()===b.getFullYear()&&a.getMonth()===b.getMonth()&&a.getDate()===b.getDate();
const cnt=d=>{const x=(d.getDate()*7+d.getMonth()*3)%5;return [3,1,2,0,2][x];};
const strip=document.getElementById('strip');
let start=addD(T0,0), end=addD(T0,-1), sel=T0;
function cell(d){const b=document.createElement('button');b.type='button';b.className='day'+(d.getDate()===1?' m1':'');b.dataset.t=+d;
 const n=cnt(d);b.setAttribute('aria-pressed',String(same(d,sel)));
 b.innerHTML=(d.getDate()===1?'<span class="mo">'+MS[d.getMonth()].slice(0,3).toUpperCase()+'</span>':'')+'<span class="dw">'+(same(d,T0)?'Today':DW[d.getDay()])+'</span><span class="dn">'+d.getDate()+'</span><span class="dots">'+'<i></i>'.repeat(Math.min(n,3))+'</span>';
 b.setAttribute('aria-label',DWL[d.getDay()]+' '+MS[d.getMonth()]+' '+d.getDate()+', '+n+' events');return b;}
function append(n){for(let i=0;i<n;i++){end=addD(end,1);strip.appendChild(cell(end));}}
function prepend(n){const w=strip.firstChild?strip.firstChild.offsetWidth:0;let k=0;for(let i=0;i<n&&start>T0;i++,k++){start=addD(start,-1);strip.insertBefore(cell(start),strip.firstChild);}strip.scrollLeft+=w*k;}
function reset(to){strip.innerHTML='';start=addD(to,0);end=addD(to,-1);append(42);prepend(14);scrollToDay(same(to,T0)?to:addD(to,-1),false);}
function w(){return strip.firstChild.offsetWidth;}
function scrollToDay(d,smooth){const el=[...strip.children].find(c=>same(new Date(+c.dataset.t),d));if(el)strip.scrollTo({left:el.offsetLeft,behavior:smooth?'smooth':'auto'});}
function leftDay(){return addD(start,Math.round(strip.scrollLeft/w()));}
const lbl=document.getElementById('monthLbl'),todayBtn=document.getElementById('todayBtn'),arrL=document.getElementById('arrL'),fadeL=document.getElementById('fadeL');
function onScroll(){
 const x=strip.scrollLeft;if(x<w()*7&&start>T0)prepend(14);if(x+strip.clientWidth>strip.scrollWidth-w()*7)append(28);
 const ld=leftDay();lbl.textContent=MS[ld.getMonth()]+' '+ld.getFullYear();
 const atToday=Math.abs(ld-T0)<dayMs/2;arrL.hidden=atToday;fadeL.hidden=atToday;todayBtn.hidden=atToday&&same(sel,T0);}
strip.addEventListener('scroll',onScroll,{passive:true});
document.getElementById('arrR').onclick=()=>strip.scrollBy({left:w()*3,behavior:'smooth'});
arrL.onclick=()=>strip.scrollBy({left:-w()*3,behavior:'smooth'});
function select(d){sel=d;strip.querySelectorAll('.day').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.t===+d)));
 const t=same(d,T0)?'Tonight':(same(d,addD(T0,1))?'Tomorrow':DWL[d.getDay()]+' '+d.getDate());const h=document.getElementById('title');h.textContent=t;h.dataset.t=t;
 const n=cnt(d);document.getElementById('cnt').textContent=n+(n===1?' event':' events');onScroll();}
strip.addEventListener('click',e=>{const b=e.target.closest('.day');if(b)select(new Date(+b.dataset.t));});
todayBtn.onclick=()=>{select(T0);scrollToDay(T0,true);};
// month picker
if(PICKER===1){document.getElementById('prev').style.display='none';document.getElementById('next').style.display='none';}
const body=document.body,sb=document.getElementById('sheetBody'),shLbl=document.getElementById('shLbl');let view,mode=PICKER===2?'cal':'grid';
function open(){const ld=leftDay();view=new Date(ld.getFullYear(),ld.getMonth(),1);mode=PICKER===2?'cal':'grid';draw();body.classList.add('open');}
function close(){body.classList.remove('open');document.getElementById('monthBtn').focus();}
function jump(d){close();if(d<T0)d=T0;select(d);reset(d<addD(T0,3)?T0:d);}
function draw(){
 const yr=document.querySelector('.sh .yr'),bk=document.getElementById('back');
 if(PICKER===3){bk.style.display=mode==='cal'?'flex':'none';document.getElementById('prev').style.display=mode==='cal'?'flex':'none';document.getElementById('next').style.display=mode==='cal'?'flex':'none';}
 if(mode==='grid'){shLbl.textContent='Next 12 months';const cur=leftDay();
  sb.innerHTML='<div class="mgrid">'+Array.from({length:12},(_,i)=>{const d=new Date(T0.getFullYear(),T0.getMonth()+i,1);const n=12+((d.getMonth()*7)%9);
   return '<button type="button" data-y="'+d.getFullYear()+'" data-m="'+d.getMonth()+'" aria-current="'+(cur.getMonth()===d.getMonth()&&cur.getFullYear()===d.getFullYear())+'">'+MS[d.getMonth()].slice(0,3)+(d.getMonth()===0||i===0?'<small>'+d.getFullYear()+'</small>':'')+'<small>'+n+' events</small></button>';}).join('')+'</div>';
 } else {shLbl.textContent=MS[view.getMonth()].slice(0,3)+' '+view.getFullYear();
  const first=view.getDay(),days=new Date(view.getFullYear(),view.getMonth()+1,0).getDate();let c='';
  for(let i=0;i<first;i++)c+='<i></i>';
  for(let d=1;d<=days;d++){const dt=new Date(view.getFullYear(),view.getMonth(),d),past=dt<T0&&!same(dt,T0),n=past?0:cnt(dt);
   c+='<button type="button" data-d="'+(+dt)+'" class="'+(past?'past':'')+(same(dt,T0)?' tdy':'')+'" aria-pressed="'+same(dt,sel)+'" '+(past?'disabled':'')+'>'+d+'<span class="dots">'+'<b></b>'.repeat(Math.min(n,3))+'</span></button>';}
  sb.innerHTML='<div class="cal"><div class="wd">'+['S','M','T','W','T','F','S'].map(x=>'<span>'+x+'</span>').join('')+'</div><div class="cells">'+c+'</div></div><button class="done" type="button" id="todayJump">Jump to today</button>';
  document.getElementById('todayJump').onclick=()=>jump(T0);}
}
document.getElementById('prev').onclick=()=>{view=mode==='grid'?new Date(view.getFullYear()-1,0,1):new Date(view.getFullYear(),view.getMonth()-1,1);draw();};
document.getElementById('next').onclick=()=>{view=mode==='grid'?new Date(view.getFullYear()+1,0,1):new Date(view.getFullYear(),view.getMonth()+1,1);draw();};
sb.addEventListener('click',e=>{const m=e.target.closest('[data-m]'),d=e.target.closest('[data-d]');
 if(m&&!m.disabled){if(PICKER===3){view=new Date(+m.dataset.y,+m.dataset.m,1);mode='cal';draw();}else jump(new Date(+(m.dataset.y||view.getFullYear()),+m.dataset.m,1));}if(d&&!d.disabled)jump(new Date(+d.dataset.d));});
document.getElementById('monthBtn').onclick=open;document.getElementById('close').onclick=close;document.getElementById('scrim').onclick=close;
document.getElementById('back').onclick=()=>{mode='grid';draw();};
addEventListener('keydown',e=>{if(e.key==='Escape'&&body.classList.contains('open'))close();});
reset(T0);onScroll();
})();
</script></body></html>`;
fs.writeFileSync(OUT + 'picker-1-month-grid.html', html(1));
fs.writeFileSync(OUT + 'picker-2-month-calendar.html', html(2));
fs.writeFileSync(OUT + 'picker-3-months-then-days.html', html(3));
console.log('ok');
