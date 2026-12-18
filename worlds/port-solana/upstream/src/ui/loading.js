import {logo} from './graphics.js';
import {sigilPath,sigilSVG} from './meridian.js';

// Keep the engine's progress elements intact so the same DOM works in the
// module build, the single-page bundle and the renderer warm-up.
export function styleArrival(){
  const root=document.getElementById('arrival');
  if(!root||root.dataset.coast)return;
  root.dataset.coast='1';
  const city=Array.from({length:64},(_,i)=>{
    const x=13*i+521,h=18+(Math.sin(i*76)*.5+.5)**2*(i>17&&i<39?239:78);
    return '<path d="M'+x+' 476v-'+Math.floor(h)+'h12V476z"/>';
  }).join('');
  function palm(x,y,s){
    let leaves='';
    for(const a of [-200,-162,-125,-71,-38,-12,23,62]){
      leaves+='<path transform="rotate('+a+')" d="M0 0Q67 -42 133 27Q113 17 90 14L83 1l1 12-19-5-7-14 1 13-13-4-9-9 3 8Z"/>';
    }
    return '<g transform="translate('+x+' '+y+') scale('+s+')"><path d="M-3 0Q-38 172 -10 390h19Q-22 183 4 0Z"/>'+leaves+'</g>';
  }
  const style=document.createElement('style');
  style.textContent=`
    #arrival[data-coast]{background:#0a2431;isolation:isolate;overflow:hidden;padding:0 7.3vw 9vh;font:600 clamp(15px,1.1vw,24px) "Segoe UI";color:#fff6e6}
    #arrival .ps-panorama{z-index:-2;width:100%;height:100%;position:absolute;inset:0}
    #arrival[data-coast]:after{content:'';position:absolute;inset:0;z-index:-1;background:linear-gradient(90deg,#0a2337ed,transparent 69%),linear-gradient(0deg,#071820,transparent 36%)}
    #arrival[data-coast] h1{position:absolute;top:17%;left:7.3vw;width:min(37vw,78vh)}
    #arrival h1 svg{display:block;width:100%;height:auto}
    #arrival .ps-imprint{position:absolute;top:7%;left:7.3vw;color:#a5f6e8;display:flex;align-items:center;gap:.9em;font-size:clamp(10px,1.08vw,16px);font-weight:500;letter-spacing:.28em}
    #arrival .ps-imprint svg{width:clamp(20px,min(3.4vw,5vh),56px);height:auto}
    #arrival[data-coast] small{font-size:.79em;letter-spacing:.165em}
    #arrival[data-coast] #percent{font:400 2.5em Consolas;position:absolute;right:7.3vw;bottom:calc(9vh + 1.2em)}
    #arrival[data-coast] #loadline{width:85.4vw;height:3px;margin-bottom:1.1em;background:#cee7ea44}
    #arrival[data-coast] #loadline i{background:#96f8dd;box-shadow:0 0 14px #68ffe169}
    #arrival[data-coast] #stage{color:#e3f4ef}
    #arrival .ps-latitude{position:absolute;bottom:9vh;right:7.3vw;color:#98b5ba}
    @media(max-width:670px){#arrival .ps-latitude{display:none}}
  `;
  root.append(style);
  if(!root.querySelector('.ps-imprint'))root.insertAdjacentHTML('afterbegin',
    '<span class="ps-imprint">'+sigilSVG+'MERIDIAN</span>');
  const title=root.querySelector('h1');
  if(title){title.setAttribute('aria-label','Port Solana');title.innerHTML=logo}
  root.insertAdjacentHTML('afterbegin',`<svg aria-hidden="true" class="ps-panorama" viewBox="0 0 1440 810" preserveAspectRatio="xMidYMid slice">
  <defs><linearGradient id="ps-afternoon" x2="0" y2="1"><stop stop-color="#102d49"/><stop offset=".31" stop-color="#44728b"/><stop offset=".495" stop-color="#d97e76"/><stop offset=".58" stop-color="#ffce88"/><stop offset=".59" stop-color="#357588"/><stop offset="1" stop-color="#0b2432"/></linearGradient></defs>
  <path d="M0 0h1440v810H0z" fill="url(#ps-afternoon)"/>
  <circle cx="1037" cy="407" r="110" fill="#fff0b5"/><path d="M920 409h232m-232 13h232m-232 17h232m-232 21h232" stroke="#f7a178" stroke-width="6"/>
  <path d="M312 0Q1321 52 1451 501" fill="none" stroke="#ffe3ae" stroke-width="8" opacity=".38"/>
  <path d="M311 0Q1318 61 1450 514" fill="none" stroke="#fff1df" stroke-width=".8"/>
  <g fill="#534d62">${city}</g>
  <g fill="#142d40"><path d="M992 476L1011 247 1020 162 1027 133 1032 16 1036 133 1044 162 1059 248 1074 476Z"/>
  <path d="M955 476L966 326 1008 256 1011 300 981 380 978 476ZM1117 476L1096 309 1051 232 1056 273 1083 358 1090 476Z"/></g>
  <circle cx="1032" cy="184" r="11" fill="none" stroke="#ffdfad" stroke-width="4"/><path d="M1032 209V430M985 350L1016 276M1048 225L1068 450" fill="none" stroke="#b1ffeb"/>
  <g transform="translate(1018,226) scale(.28)" fill="#dbfff4"><path d="${sigilPath}"/></g>
  <path d="M377 426Q745 260 1003 337M1045 319Q1260 273 1440 86" fill="none" stroke="#cfebe6" stroke-width="1.4" stroke-dasharray="1 8"/><path d="M0 466l462-26 349 30 260-4 372-19v37H0Z" fill="#263f56"/>
  <g fill="#ffca8e">${Array.from({length:65},(_,i)=>'<rect x="'+(934+Math.sin(i*24)*66+i*.6)+'" y="'+(488+i*2.22)+'" height="1.7" width="'+(18+Math.abs(Math.sin(i*77))*134)+'"/>').join('')}</g>
  <g fill="#142f40">${palm(1316,320,1.5)}${palm(1115,520,.55)}<path d="M0 568l380-47 485 112 575-139v329H0Z"/></g>
  <g fill="#091f2e">${palm(1420,170,2.1)}${palm(184,379,1.42)}${palm(326,492,.65)}<path d="M0 501l456 103 386 50 598-116v300H0Z"/></g></svg>`);
  root.insertAdjacentHTML('beforeend','<small class="ps-latitude">Meridian &nbsp; / &nbsp; Planetary link</small>');
}
if(typeof document!=='undefined')styleArrival();
