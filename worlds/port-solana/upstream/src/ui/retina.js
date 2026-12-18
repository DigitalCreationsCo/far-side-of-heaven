import {projection} from './projection.js';
import {proclamations,sigilSVG,displayFont,dataFont} from './meridian.js';
const levels=['In accord','Observation','Wardens','Intercept','Arbiters','Lockdown'];
const clamp=(x,high)=>Math.max(0,Math.min(high,x));
const text=(e,v)=>{if(e.textContent!==v)e.textContent=v};
const cap=h=>h.replaceAll('_',' ').toUpperCase();
const css=`
#solana{--jade:#b6f7ed;--peach:#ffbb74;--mono:${dataFont};--display:${displayFont};font-family:var(--display)}
#solana .ps-title{width:43%;margin:8% 0 0 7.5%}
#solana .ps-cover{background:linear-gradient(74deg,#051823c9,transparent 72%),linear-gradient(0deg,#03131c65,transparent 60%)}
#solana .ma-title{position:absolute;top:8%;left:7.5%;display:flex;align-items:center;gap:1em;font:600 clamp(12px,.85vw,24px) var(--display);letter-spacing:.3em}
#solana .ma-title svg{width:3.35em;height:3.35em;color:var(--jade)}
#solana .ma-title small{display:block;color:#d2ecec;font:500 .78em var(--mono);letter-spacing:.16em;margin-top:.37em}
#solana .ps-here strong,#solana .ps-page h1,#solana .ps-map h1,#solana .ps-photo strong,#solana .ps-area{font-family:var(--display);font-style:normal;font-weight:360;letter-spacing:.01em}
#solana .ps-here strong{font-size:1.65em}
#solana .ps-radio{border-radius:0;clip-path:polygon(0 0,100% 0,100% calc(100% - 17px),calc(100% - 17px) 100%,0 100%);background:linear-gradient(105deg,#05141de8,#092437b8)}
#solana .ps-radio b{font-weight:460;letter-spacing:.03em}
#solana .ma-host{display:block;font:500 13px var(--mono);color:var(--station);letter-spacing:.06em}
#solana .ps-area{font-size:24px;text-transform:uppercase;letter-spacing:.18em;font-weight:550;text-shadow:0 2px 6px #001727,0 1px 1px #001727}
#solana .ps-cash{font:500 23px var(--mono);letter-spacing:.03em;color:#e5ffff}
#solana .ps-ne{gap:11px}
#solana .ps-alert{--accent:#b6f7ed;--glass:#0a2332dc;display:flex;align-items:center;gap:15px;color:var(--accent);border-right:2px solid;padding:12px 18px 13px 20px;background:linear-gradient(95deg,#081d2aba,var(--glass));clip-path:polygon(0 0,100% 0,100% 100%,15px 100%,0 calc(100% - 15px));height:86px;filter:none}
#solana .ma-aperture{width:61px;height:56px;overflow:visible}
#solana .ma-lids{transform-origin:center;transition:transform .53s cubic-bezier(.3,1,.3,1)}
#solana .ma-read{width:168px;text-align:left}
#solana .ma-read div{display:flex;gap:13px;justify-content:space-between;align-items:center}
#solana .ma-read small,#solana .ma-transmit small,#solana .ma-flight small{font-weight:650;font-size:12px;letter-spacing:.16em;text-transform:uppercase}
#solana .ma-read b{font:500 20px var(--mono);color:#f6fff7}
#solana .ma-read em{font:500 13px var(--mono);text-transform:uppercase;letter-spacing:.1em}
#solana .ma-read i,#solana .ma-hack i{display:block;height:4px;background:#bad2d732;margin:6px 0;overflow:hidden}
#solana .ma-read i{mask:repeating-linear-gradient(90deg,#000 0 calc(20% - 4px),transparent calc(20% - 4px) 20%)}
#solana .ma-read u,#solana .ma-hack u{display:block;height:100%;background:currentColor;transform-origin:left;transition:transform .24s}
#solana .ps-sw{perspective:770px}
#solana .ps-radar{border-radius:0;opacity:.9;border:1px solid #a1f6eb88;clip-path:polygon(0 18px,18px 0,100% 0,100% 100%,0 100%);transition:transform .65s,filter .65s;transform-origin:bottom}
#solana .ma-air .ps-radar{transform:rotateX(44deg) scaleY(1.17);filter:brightness(1.12) saturate(1.22);opacity:.86}
#solana .ma-air .ps-area{margin-bottom:3px}
#solana .ps-vitals{border-radius:0;background:#051c2ce3;color:var(--jade)}
#solana .ps-vitals .ps-meter{height:9px}
#solana .ma-transmit{position:absolute;top:5%;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:1.25em;padding:1.05em 1.65em 1.12em;background:linear-gradient(100deg,#092530f0,#0c2733cf);border-top:1px solid #bdfbf3a6;clip-path:polygon(18px 0,100% 0,100% calc(100% - 17px),calc(100% - 17px) 100%,0 100%,0 18px);font-size:clamp(13px,1vw,24px);width:min(36vw,42em);animation:ma-appear .43s both}
#solana .ma-transmit svg{width:3.44em;height:3.44em;flex:none;color:var(--jade)}
#solana .ma-transmit b{display:block;font:450 1.25em var(--display);letter-spacing:.12em;margin-top:.1em}
#solana .ma-transmit small{color:var(--jade);font-size:.69em;letter-spacing:.22em}
#solana .ma-transmit .ma-copy{display:block;max-width:100%;color:#d5f5ef;font:450 .92em/1.35 var(--display);letter-spacing:.012em;overflow-wrap:anywhere;text-wrap:pretty;margin-top:.38em}
#solana .ma-transmit i{position:absolute;bottom:0;left:0;height:2px;background:var(--jade);width:100%;transform-origin:left}
#solana .ma-transmit.ma-priority{--jade:#ffbb74;border-color:var(--jade)}
#solana .ma-transmit:not([hidden]):not(.ma-anchored)~.ps-toast:not(.ma-anchored){top:22%}
@keyframes ma-appear{from{opacity:0;translate:0 0}to{opacity:1;translate:0 0}}
#solana .ma-flight{position:absolute;bottom:5%;right:var(--edge);display:grid;grid-template-columns:auto auto;column-gap:22px;row-gap:6px;transform-origin:right bottom;transform:scale(var(--size));font:500 17px var(--mono);letter-spacing:.05em;text-align:right;align-items:end;color:#eafbf7;background:linear-gradient(100deg,#071c29a6,#071c29de);border-right:2px solid #c2f4ee;padding:14px 19px 15px 24px;clip-path:polygon(0 0,100% 0,100% 100%,19px 100%,0 calc(100% - 19px))}
#solana .ma-flight header{display:flex;align-items:center;justify-content:space-between;gap:14px;grid-column:1/3;color:var(--jade);border-bottom:1px solid #ace1e29e;padding-bottom:9px;margin-bottom:4px}
#solana .ma-flight small{display:block;color:var(--jade);font-family:var(--display)}
#solana .ma-flight strong{font:400 42px var(--display);font-variant-numeric:tabular-nums;letter-spacing:-.035em;margin-right:6px}
#solana .ma-flight b{font:500 15px var(--mono)}
#solana .ma-projection,#solana .ma-projection canvas{position:absolute;inset:0;width:100%;height:100%;overflow:hidden;pointer-events:none}
#solana .ma-tag{position:absolute;inset:0 auto auto 0;width:max-content;max-width:min(26vw,18em);color:#bbfff3;will-change:transform;font:500 clamp(10px,.73vw,17px)/1.27 var(--mono);letter-spacing:.06em;overflow-wrap:anywhere;padding:.3em .61em .36em;background:linear-gradient(95deg,#042032e8,#061824b5);border-bottom:1px solid}
#solana .ma-tag i{display:none}
#solana .ma-tag b{display:block;color:#efffff;font-size:.9em;font-weight:500}
#solana .ma-tag.ma-watch{color:#ffca8f}
#solana .ma-anchored{inset:0 auto auto 0;clip-path:none;animation:none;transition:none;translate:none}
#solana .ma-anchored:not([data-side]){visibility:hidden}
#solana .ma-anchored.ps-toast>div{translate:none!important}
#solana .ps-toast.ma-anchored{top:0;width:max-content;max-width:min(36vw,32em);display:block}
#solana .ma-anchored.ps-toast>div{background:#061d2def;color:var(--jade);border-bottom:1px solid}
#solana [data-side]::after{content:"";position:absolute;display:block;width:12px;height:9px;background:currentColor;clip-path:polygon(0 0,100% 0,50% 100%);pointer-events:none}
#solana [data-side=bottom]::after{left:var(--tip);top:100%;transform:translateX(-50%)}
#solana [data-side=top]::after{left:var(--tip);bottom:100%;transform:translateX(-50%) rotate(180deg)}
#solana [data-side=left]::after{top:var(--tip);left:-10px;transform:translateY(-50%) rotate(90deg)}
#solana [data-side=right]::after{top:var(--tip);right:-10px;transform:translateY(-50%) rotate(-90deg)}
#solana .ma-docked::after{background:var(--peach)}
#solana .ma-transmit>div,#solana .ps-radio>div,#solana .ma-hack span{min-width:0;overflow-wrap:anywhere;white-space:normal}
#solana .ps-radio{max-width:min(calc(27vw / var(--size)),460px);min-width:0}
#solana .ma-hack{max-width:68vw}
#solana .ma-hack{position:absolute;bottom:21%;left:50%;transform:translateX(-50%);min-width:14em;padding:.55em .85em;color:#c2f4ee;background:#061b29df;font:500 15px var(--mono);text-align:center}
#solana .ma-link{font:500 14px var(--mono);position:absolute;top:calc(100% + 7px);left:0;letter-spacing:.14em;color:var(--jade);white-space:nowrap}
#solana .ma-voice strong{color:#c2f4ee}
@media(max-width:1100px){#solana .ma-transmit:not(.ma-anchored){top:18%;width:47vw}#solana .ma-transmit.ma-anchored{width:47vw}#solana .ma-transmit:not([hidden]):not(.ma-anchored)~.ps-toast:not(.ma-anchored){top:38%}#solana .ma-tag{font-size:10px}#solana .ma-link{font-size:12px}}
`;
export function retina(root,g,map,s){
  const hud=root.querySelector('.ps-hud'),eye=root.querySelector('.ps-alert');
  root.querySelector('.ps-cover').insertAdjacentHTML('beforeend','<div class="ma-title">'+sigilSVG+'<div>MERIDIAN<small>Planetary administration</small></div></div>');
  hud.insertAdjacentHTML('afterbegin','<style>'+css+'</style><div class="ma-transmit" hidden>'+sigilSVG+'<div><small>MERIDIAN &nbsp; / &nbsp; ALL SECTORS</small><b></b><span class="ma-copy" hidden></span></div><i></i></div>');
  hud.insertAdjacentHTML('beforeend','<div class="ma-flight" hidden><header><span></span><b></b></header><div><small>Airspeed</small><strong></strong>m/s</div><div><small>Altitude</small><strong></strong>m</div></div><div class="ma-hack" hidden><span></span><i><u></u></i></div>');
  hud.querySelector('.ps-sw').insertAdjacentHTML('beforeend','<div class="ma-link" hidden></div>');
  eye.innerHTML=`<svg class="ma-aperture" viewBox="0 0 80 72" fill="none" stroke="currentColor">
    <path d="M16 19A29 29 0 0 1 64 19M16 53A29 29 0 0 0 64 53" opacity=".48"/>
    <path d="M40 1V11M40 61V71M12 36H1M68 36H79" stroke-width="2"/>
    <g class="ma-lids" stroke-width="3"><path d="M6 36Q40 -3 74 36Q40 75 6 36Z"/></g>
    <circle cx="40" cy="36" r="10" fill="#082130" stroke-width="2"/><path fill="currentColor" d="M40 30L46 36L40 42L34 36Z"/></svg>
    <div class="ma-read"><div><small>Compliance</small><b></b></div><i><u></u></i><em></em></div>`;
  const $=q=>hud.querySelector(q);
  const card=$('.ma-transmit'),bar=$('.ma-transmit i'),textLine=$('.ma-transmit b'),flight=$('.ma-flight');
  const lids=$('.ma-lids'),score=$('.ma-read b'),action=$('.ma-read em'),meter=$('.ma-read u');
  const header=flight.querySelector('span'),band=flight.querySelector('b'),[speed,altitude]=flight.querySelectorAll('strong');
  const hack=$('.ma-hack'),link=$('.ma-link'),draw=projection(g,root,map,s);
  let left=0,expires=0,duration=8,level=-1,lastScore=-1,previous=0,cycle=0,edition=0,lastSeq=0;
  function proclaim(value=0){
    const data=typeof value==='number'?{...proclamations[value%proclamations.length],id:value%proclamations.length}:value;
    g.events.emit('meridian:proclamation',{duration:8,...data});
  }
  g.events.on('meridian:announce',e=>proclaim({text:['TRANSIT OPEN','OBSERVATION','WARDENS EN ROUTE','INTERCEPT ACTIVE','ARBITER ASSIGNED','DISTRICT SEALED'][e.level]||'DIRECT LINK',line:e.text,level:e.level,duration:5.7,local:true}));
  g.events.on('meridian:proclamation',e=>{
    if(!e?.text||g.state!=='playing')return;
    left=duration=e.duration||8;expires=g.uniforms.uTime.value+left;text(textLine,e.text);
    text(card.querySelector('small'),e.local?'MERIDIAN   /   DIRECT LINK':'MERIDIAN   /   ALL SECTORS');
    const anchor=e.anchor||e.position,copy=card.querySelector('.ma-copy');
    copy.hidden=!anchor||!e.line;text(copy,copy.hidden?'':e.line);
    card.hidden=false;card.classList.toggle('ma-priority',!!e.level);draw.anchor(card,anchor);
    bar.style.transform='scaleX(1)';
    if(e.line&&!anchor)g.ui?.subtitle('MERIDIAN / '+e.line,Math.min(6.2,left));
  });
  function tick(dt,v,slow){
    const phase=g.uniforms?.uMeridianPulse?.value?.w??((g.uniforms.uTime.value/8)%1);
    if(phase<previous-.6&&++cycle%8===1&&left<=0)proclaim(edition++);
    previous=phase;
    if(left>0){
      // The facade atlas uses the shared clock even when the map is open.
      left=expires-g.uniforms.uTime.value;
      if(left<=0)card.hidden=true;
      else if(slow)bar.style.transform='scaleX('+(left/duration)+')';
    }
    const f=v?.flight;
    draw(dt,!!f);
    if(!slow)return;
    const m=g.meridian,h=m?.hack;
    const n=clamp(Math.round(m?.level??g.player?.wanted??0),5),value=clamp(Math.round(m?.compliance??(100-n*20)),100);
    if(level!==n||lastScore!==value){
      level=n;lastScore=value;
      eye.style.setProperty('--accent',n>3?'#ff997f':n>0?'#ffca88':'#b6f7ed');
      lids.style.transform='scaleY('+(1-.142*n)+')';
      text(action,'0'+n+'  /  '+levels[n]);text(score,value+'%');
      meter.style.transform='scaleX('+(value/100)+')';
    }
    if(hack.hidden===!!h?.active)hack.hidden=!h?.active;
    if(h?.active){text(hack.firstElementChild,(g.ui?.pad?'→':'X')+'   /   '+(h.label||'LINK'));hack.querySelector('u').style.transform='scaleX('+h.progress+')'}
    hud.classList.toggle('ma-air',!!f);
    if(flight.hidden===!!f)flight.hidden=!f;
    if(f){
      const a=f.altitude??v.position.y,tiers=g.city?.airways?.tiers||[40,80,150,300];
      const tier=tiers.reduce((u,w)=>Math.abs(u-a)<=Math.abs(w-a)?u:w);
      text(speed,String(Math.round(Math.abs(v.speed||0))));text(altitude,String(Math.round(a)));
      text(band,'TIER  '+String(tiers.indexOf(tier)+1).padStart(2,'0')+'   /   '+tier+' m');
      text(header,cap(f.hoverHold?'HOLD':f.mode||'HOVER'));
    }
    const active=s.arTags!==false;
    if(lastSeq!==active){lastSeq=active;link.hidden=!active;text(link,'AR   /   LINKED')}
  }
  return {tick,proclaim,anchor:draw.anchor};
}
