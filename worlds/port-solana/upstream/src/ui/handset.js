import {sigilPath} from './meridian.js';
// Drawn in the same ink and evening colours as the city chart.
const paths={
  contacts:'M17 19v-1a6 5 0 0 0-12 0v1M14.4 7.7a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 1 1 6.8 0M19 6v3m0 3v3',
  messages:'M4 19l1-4a8 8 0 0 1-2-5C3 5 7 3 12 3s9 3 9 8-5 8-9 8c-2 0-3 0-4-1l-4 1ZM8 10h8m-8 3h5',
  map:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3ZM9 3v15m6-12v15',
  camera:'M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  back:'M14 5l-7 7 7 7',close:'M5 5l14 14m0-14L5 19',next:'M9 5l7 7-7 7',
  pin:'M12 22s7-7.7 7-13a7 7 0 1 0-14 0c0 5.4 7 13 7 13ZM14.5 9a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  rain:'M5 14a4 4 0 1 1 2-8 6 6 0 0 1 11 2 3 3 0 0 1 0 6m-9-1-2 5m6-5-3 8m7-8-2 5',
  moon:'M18 16A9 9 0 0 1 9 3a9.4 9.4 0 1 0 12 13Z',
  cloud:'M6 18a5 5 0 1 1 1-10 6 6 0 0 1 11 2 4 4 0 0 1 0 8Z'
};
export const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65"><path d="'+paths[k]+'"/></svg>';
const rings=Array.from({length:17},(_,i)=>'<ellipse rx="'+(113+5*i)+'" ry="'+(55+5*i)+'" transform="rotate('+(i*8-74)+')" opacity="'+(.8-i*.04)+'"/>').join('');
export const wallpaper=`<svg class="ph-land" viewBox="0 0 560 636" aria-hidden="true">
<defs><radialGradient id="ph-pulse"><stop stop-color="#5ab1ac" stop-opacity=".5"/><stop offset="1" stop-color="#5ab1ac" stop-opacity="0"/></radialGradient></defs>
<g transform="translate(280 272)"><circle r="233" fill="url(#ph-pulse)"/>
<g fill="none" stroke="#99e8dc" stroke-width="1.1">${rings}<circle r="164" stroke-dasharray="1 6"/><circle r="219" stroke-dasharray="1 19"/></g>
<path transform="translate(-36 -36) scale(.72)" fill="#cbfff7" d="${sigilPath}"/></g>
</svg>`;
export const handsetCSS=`
#solana .ph-cover{z-index:3;pointer-events:auto;display:flex;justify-content:flex-end;align-items:center;padding-right:5vw;background:linear-gradient(90deg,#02172204 40%,#03151cb0)}
#solana .ph-case{position:relative;width:21.3em;height:39.8em;border-radius:2.3em;padding:.42em;background:#071014;box-shadow:0 0 0 1px #a1bbc1,0 0 0 4px #38484b,0 0 0 5px #829496,0 1em 4em #030c13c9;font-size:min(1.9vw,2.16vh,21px)}
#solana .ph-display{position:relative;width:100%;height:100%;background:linear-gradient(158deg,#18434d,#0b2431 53%,#09212d);border-radius:1.95em;overflow:hidden;display:flex;flex-direction:column}
#solana .ph-land{position:absolute;pointer-events:none;inset:0;width:100%;height:100%}
#solana .ph-status{position:relative;display:flex;justify-content:space-between;align-items:center;padding:1em 1.9em .6em;font-size:.72em;letter-spacing:.04em;font-weight:650}
#solana .ph-status:after{content:"";position:absolute;left:50%;top:1.1em;width:.9em;height:.9em;border-radius:100%;background:#031016;box-shadow:inset 0 0 0 .25em #020509,0 0 0 1px #aac3ce52}
#solana .ph-status svg{width:3.7em;height:1em}
#solana .ph-screen{position:relative;flex:1;display:flex;flex-direction:column;padding:0 1.16em;overflow:hidden}
#solana .ph-screen svg{width:1.24em;height:1.24em;flex:none}
#solana .ph-home .ph-time{font:400 3.85em/1.15 "Segoe UI Light","Segoe UI";text-align:center;letter-spacing:-.065em;margin-top:.43em}
#solana .ph-place{font-size:.81em;font-weight:600;display:flex;justify-content:center;gap:.42em;align-items:center;text-shadow:0 1px 5px #0c1c2759}
#solana .ph-preview{display:flex;align-items:center;gap:.74em;margin:auto 0 1.5em;padding:.87em .75em;border-radius:1em;background:#0b2534e5;border:1px solid #92babb50}
#solana .ph-tile,#solana .ph-person{display:flex;flex-direction:column;align-items:center;gap:.46em}
#solana .ph-dock{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:.86em}
#solana .ph-tile span{font-weight:500;font-size:.66em}
#solana .ph-tile svg{width:3.36em;height:3.36em;border-radius:1em;padding:.81em;color:#092937;background:var(--paint);transition:translate .16s}
#solana .ph-tile:hover svg{translate:0 -.13em}
#solana .ph-homebar{position:relative;width:7.8em;height:1.74em;margin:0 auto;flex-shrink:0}
#solana .ph-homebar:before{content:'';display:block;width:5.9em;height:.23em;background:currentColor;border-radius:1em;margin:auto}
#solana .ph-top{display:flex;justify-content:space-between;align-items:center;margin:.72em -.1em 1em}
#solana .ph-top button{padding:.4em}
#solana .ph-top strong{font-size:.64em;text-transform:uppercase;letter-spacing:.22em;color:#91f4db}
#solana .ph-screen h1{font:italic 2.19em/1.17 Georgia;letter-spacing:-.035em;margin:0 0 .58em}
#solana .ph-avatar{font:italic 1.4em/1.8 Georgia;text-align:center;width:1.8em;height:1.8em;flex:none;border-radius:50%;color:#102b36}
#solana .ph-copy{display:flex;flex-direction:column;flex:1;gap:.24em;min-width:0}
#solana .ph-copy b{font-size:.89em;font-weight:620}
#solana .ph-copy small{font-size:.742em;color:#bdd0d3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#solana .ph-copy em{color:#91f4db;font-size:.64em;float:right;font-style:normal;margin-top:.43em;letter-spacing:.035em}
#solana button.ph-row{display:flex;align-items:center;gap:.75em;border-bottom:1px solid #87acb23d;padding:.98em .05em;width:100%}
#solana .ph-row>svg{opacity:.69;width:1em}
#solana .ph-person .ph-avatar{font-size:2em;margin:.32em 0}
#solana .ph-person h1{font-size:1.68em;margin-bottom:0}
#solana .ph-person small{color:#adcacf;font-size:.78em}
#solana .ph-chat{display:flex;flex-direction:column;gap:.6em;margin:1.19em -.2em .7em;padding:0 .2em;overflow:auto;scrollbar-width:thin}
#solana .ph-bubble{padding:.86em 1em;font-size:.84em;max-width:88%;background:#244854;line-height:1.38;border-radius:1.08em 1.08em 1.08em .19em;align-self:flex-start}
#solana .ph-mine{background:#8feaca;color:#0a2931;align-self:flex-end;border-radius:1.08em 1.08em .19em 1.08em}
#solana button.ph-link{display:flex;gap:.6em;align-items:center;font-size:.81em;line-height:1.3;border:1px solid #53817f;color:#a2efd6;border-radius:1.25em;justify-content:center;padding:.72em 1em;width:100%;margin-top:.65em}
#solana button.ph-link:hover{background:#17424c}
#solana .ph-push{margin-top:auto}
#solana .ph-screen button:focus-visible,#solana .ph-case button:focus-visible{outline:2px solid #ffda97;outline-offset:2px}
#solana .ph-unread{display:inline-block;width:.46em;height:.46em;margin:.02em 0 .12em .5em;border-radius:50%;background:#77f7d2}
#solana .ph-key{position:absolute;top:calc(100% + 1.1em);right:.35em;color:#fff9eb;font-size:.73em;text-shadow:var(--shade)}
@media(max-aspect-ratio:1/1){#solana .ph-case{font-size:min(3.95vw,2.12vh)}#solana .ph-cover{justify-content:center;padding-right:0}}

#solana .ph-cover{background:linear-gradient(90deg,transparent 12%,#03192691 80%);padding-right:7vw}
#solana .ph-case{font-size:min(1.65vw,2.38vh,23px);border-radius:0;border:0;background:transparent;width:27em;height:33em;padding:0;box-shadow:none}
#solana .ph-display{border-radius:0;background:linear-gradient(120deg,#0a2635cf,#051622de);border-top:1px solid #97ead8;border-bottom:1px solid #73c4c2;clip-path:polygon(0 0,calc(100% - 31px) 0,100% 31px,100% 100%,31px 100%,0 calc(100% - 31px));backdrop-filter:blur(13px)}
#solana .ph-screen{padding:0 1.45em}
#solana .ph-status{padding:1.6em 2.1em .4em;letter-spacing:.25em;color:var(--jade)}
#solana .ph-status:after{content:'10 000 CE';position:static;font:500 1em var(--mono);width:auto;height:auto;background:none;box-shadow:none}
#solana .ph-status svg{display:none}
#solana .ph-home .ph-time{font:350 2.82em var(--display);margin:0;letter-spacing:.035em}
#solana .ph-place{font:500 .78em var(--mono);opacity:.91}
#solana .ph-preview{border-radius:0;background:#17384bbc;border:none;border-left:2px solid #a5f7e4;margin-bottom:1.25em}
#solana .ph-homebar:before{content:'DISCONNECT';font:500 .57em var(--mono);color:#a4dcd8;letter-spacing:.15em;background:none;height:auto;width:auto}
#solana .ph-tile{flex:1;border-top:1px solid #8abbbd61;padding-top:.8em}
#solana .ph-tile svg{border-radius:0;color:var(--paint);background:none;padding:0;width:1.65em;height:1.65em}
#solana .ph-screen h1{font:350 1.9em var(--display)}
#solana .ph-dock{margin-bottom:0}
#solana .ph-tile span{font-size:.72em;letter-spacing:.05em}
#solana .ph-key{font:500 .71em var(--mono)}
@media(max-aspect-ratio:1/1){#solana .ph-case{font-size:min(3.1vw,2.22vh)}}
`;
