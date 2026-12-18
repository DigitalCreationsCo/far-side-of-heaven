export const styles=`
#solana{position:fixed;inset:0;pointer-events:none;z-index:70;color:#fff9eb;font:500 18px/1.35 "Segoe UI",system-ui,sans-serif;--jade:#90f7d9;--peach:#ffba8b;--ink:#10232d;--shade:0 2px 4px #061723aa,0 0 15px #04101980;user-select:none;overflow:hidden}
#solana *{box-sizing:border-box}
#solana [hidden]{display:none!important}
#solana svg{display:block}
#solana .ps-screen{position:absolute;inset:0}
#solana .ps-cover{background:linear-gradient(75deg,#081c28bd,transparent 65%),linear-gradient(0deg,#03131c69,transparent 52%);display:flex;align-items:center}
#solana .ps-title{width:38%;margin:9% 0 0 8%;animation:ps-arrive 1s both}
#solana .ps-title svg{width:100%;height:auto;filter:drop-shadow(0 4px 24px #00142042)}
#solana .ps-start{display:flex;align-items:center;gap:1.35em;font:600 clamp(12px,.88vw,18px) "Segoe UI";text-shadow:var(--shade);letter-spacing:.24em;text-transform:uppercase;margin-top:4.2vw}
#solana .ps-start i{width:.65em;height:.65em;background:var(--jade);transform:rotate(45deg);box-shadow:0 0 0 .25em #90f7d938;animation:ps-pulse 2s infinite}
#solana .ps-hud{--edge:4.2%;font-variant-numeric:tabular-nums;text-shadow:var(--shade)}
#solana .ps-hud:before{content:"";position:absolute;inset:0;background:radial-gradient(ellipse 34% 34% at 4% 97%,#04131a54,transparent),radial-gradient(ellipse 24% 22% at 97% 3%,#01131e54,transparent)}
#solana .ps-pin{position:absolute;transform:scale(var(--size,1))}
#solana .ps-sw{bottom:calc(4% + 34px * var(--size));left:var(--edge);width:318px;transform-origin:left bottom}
#solana .ps-radar{width:318px;height:200px;display:block;border-radius:4px 19px 0 0;box-shadow:0 4px 24px #03212452,0 0 0 2px #edf8fa69;opacity:.94}
#solana .ps-vitals{position:relative;padding:10px 13px;display:flex;align-items:center;gap:9px;background:#0a1b25f2;border-radius:0 0 5px 5px;box-shadow:0 2px 10px #03131c6b,0 0 0 2px #e2faf779;color:#83ffce}
#solana .ps-vitals svg{width:17px;height:19px}
#solana .ps-vitals svg:last-of-type{margin-left:8px;color:#aed8ff}
#solana .ps-vitals .ps-meter{height:11px;background:#3e5665;border-radius:2px;box-shadow:0 0 0 1px #10212b,0 0 0 2px #cfe7ef58;overflow:hidden;position:relative}
#solana .ps-vitals .ps-meter:after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(25% - 2px),#0d253096 calc(25% - 2px) 25%)}
#solana .ps-meter{background:#0a1d25ad;flex:1;height:6px;border-radius:1px}
#solana .ps-meter i{display:block;width:100%;height:100%;transform-origin:0 0;transition:transform .28s;background:currentColor}
#solana .ps-vitals .ps-meter:last-child i{color:#b0d5ff}
#solana .ps-ne{right:var(--edge);top:5%;transform-origin:top right;text-align:right;display:grid;justify-items:end;gap:7px}
#solana .ps-cash{font-size:31px;font-weight:600;letter-spacing:-.03em;line-height:1.14}
#solana .ps-alert,#solana .ps-ammo{display:flex;align-items:center;gap:5px;filter:drop-shadow(0 2px 4px #081e27b0)}
#solana .ps-alert{color:#1d333fab}
#solana .ps-alert .lit{color:#ffae7d}
#solana .ps-watch{color:#ffdabd;animation:ps-fade 1.25s ease-in-out infinite alternate}
#solana .ps-critical{color:#ff8871}
#solana .ps-critical svg:first-of-type{animation:ps-fade .6s ease infinite alternate}
@keyframes ps-fade{to{opacity:.6}}
#solana .ps-ammo{font-size:24px;font-weight:650;gap:11px}
#solana .ps-ammo small{font-size:18px;font-weight:500;opacity:.83}
#solana .ps-gps{font-weight:650;letter-spacing:.03em;background:#0c232cdc;border-radius:3px;padding:4px 10px;display:table;color:var(--jade);margin-bottom:8px}
#solana .ps-area{font:italic 35px Georgia;margin-bottom:14px;white-space:nowrap}
#solana .ps-se{bottom:5%;right:var(--edge);transform-origin:right bottom;text-align:right}
#solana .ps-speed{display:flex;align-items:center;gap:13px}
#solana .ps-speed b{font:italic 600 67px/1 "Segoe UI";letter-spacing:-.034em}
#solana .ps-speed small{font-size:14px;letter-spacing:.16em;opacity:.88}
#solana .ps-se{transition:opacity .2s ease}
#solana .ps-se.ps-idle{opacity:0;transition-duration:.6s}
#solana .ps-speed em[data-turn=left]:before{content:'◀ ';color:#ffbf74}
#solana .ps-speed em[data-turn=right]:after{content:' ▶';color:#ffbf74}
#solana .ps-speed em{font:650 16px/1.55 "Segoe UI";letter-spacing:.06em;text-align:center;color:var(--jade);display:block;background:#081d28bf;border-radius:3px;margin:4px 0 3px}
#solana .ps-subtitle strong{display:inline-block;color:var(--jade);font-size:.77em;font-weight:750;letter-spacing:.12em;margin-right:.82em;vertical-align:.06em}
#solana .ps-revs{margin-top:9px;height:4px;background:#1637408c;color:var(--jade);filter:drop-shadow(0 1px 3px #03161a)}
#solana .ps-radio{top:5%;left:var(--edge);transform-origin:left top;display:flex;align-items:center;gap:18px;padding:13px 32px 14px 19px;min-width:304px;background:linear-gradient(90deg,#0c2231ec 0%,#102937ab 80%,#13263900);border-left:3px solid var(--station);border-radius:2px}
#solana .ps-radio .ps-caption{color:var(--station);font-size:12px}
#solana .ps-radio kbd{font-size:13px;border-color:#d2e4e67d;margin-left:auto}
#solana .ps-signal{display:flex;gap:3px;align-items:center;height:35px}
#solana .ps-signal i{width:4px;height:100%;border-radius:2px;background:var(--station);animation:ps-level var(--beat) ease-in-out infinite alternate}
#solana .ps-signal i:nth-child(2){animation-delay:-.25s;height:79%}
#solana .ps-signal i:nth-child(3){animation-delay:-.53s;height:112%}
#solana .ps-signal i:nth-child(4){animation-delay:-.19s;height:88%}
#solana .ps-signal i:nth-child(5){animation-delay:-.38s;height:55%}
#solana .ps-off .ps-signal i{animation:none;transform:scaleY(.12)}
@keyframes ps-level{0%{transform:scaleY(.19)}50%{transform:scaleY(.86)}80%{transform:scaleY(.55)}100%{transform:scaleY(1)}}
#solana .ps-radio b{display:block;font-size:28px;line-height:1.2;letter-spacing:-.03em}
#solana .ps-caption{font-size:13px;letter-spacing:.21em;font-weight:700;text-transform:uppercase}
#solana .ps-strips{position:absolute;left:24%;width:52%;display:grid;justify-items:center;gap:12px;text-align:center;font-size:clamp(15px,1.2vw,28px)}
#solana .ps-strips>div{padding:.33em .95em .45em;border-radius:.15em;background:linear-gradient(90deg,#0b202981,#0a1b25d9 14% 86%,#0b202981);min-width:0;max-width:100%;overflow-wrap:anywhere;white-space:normal;text-wrap:balance}
#solana .ps-toast{top:7%}
#solana .ps-bottom{bottom:6%}
#solana .ps-objective{color:#ffdeaf}
#solana .ps-big{position:absolute;left:4.2%;top:23%;width:91.6%;overflow-wrap:anywhere;text-align:center;background:linear-gradient(90deg,transparent,#0c1c257a,transparent);padding:2%}
#solana .ps-big b{display:block;font:italic clamp(44px,5.3vw,110px)/1.3 Georgia}
#solana .ps-big span{font-size:clamp(17px,1.35vw,29px)}
#solana .ps-hit{box-shadow:inset 0 0 11vw 1.6vw #d03a2a;opacity:0}
#solana .ps-aim{position:absolute;left:50%;top:50%;width:5px;height:5px;margin:-2px;background:white;box-shadow:0 0 0 1px #0f1c27a8,0 0 7px #10232d;border-radius:50%}
@keyframes ps-arrive{from{opacity:0;translate:0 14px}to{opacity:1;translate:0 0}}
@keyframes ps-pulse{50%{box-shadow:0 0 0 .58em #90f7d900}}
@media(prefers-reduced-motion:reduce){#solana *{transition:none!important;animation:none!important}}
`;

export const menus=`
#solana .ps-pause,#solana .ps-map{pointer-events:auto;animation:ps-arrive .22s both;font-size:clamp(13px,1.05vw,21px)}
#solana button,#solana select{cursor:pointer;background:none;color:inherit;font:inherit;text-align:left;border:none;padding:0}
#solana button:hover,#solana button:focus-visible{color:var(--jade)}
#solana :focus-visible{outline:2px solid var(--jade);outline-offset:4px}
#solana select{background:#18303a;border-bottom:1px solid #afdfde59;padding:.35em .65em;min-width:7em}
#solana kbd{font:600 .87em "Segoe UI";padding:.15em .55em;border:1px solid #c5dcda77;border-radius:4px;line-height:1.25;color:inherit;white-space:nowrap}
#solana .ps-brand svg{width:clamp(143px,13vw,280px);height:auto}
#solana .ps-pause{background:linear-gradient(90deg,#071d28f7 0%,#071d28d6 27%,#071d2859 80%),linear-gradient(0deg,#081e2a64,transparent 40%)}
#solana .ps-pause nav{position:absolute;inset:8% auto 8% 6.4%;display:flex;flex-direction:column;justify-content:space-between}
#solana .ps-nav{display:grid;gap:.6vh}
#solana .ps-nav button{position:relative;display:block;font:400 clamp(25px,2.4vw,54px)/1.5 "Segoe UI";letter-spacing:-.04em;transition:translate .22s,color .22s;text-shadow:0 2px 14px #02101a75}
#solana .ps-nav .ps-active,#solana .ps-nav button:hover{color:var(--jade);translate:.4em}
#solana .ps-nav .ps-active:before{content:"";position:absolute;width:.24em;height:.24em;background:var(--jade);transform:rotate(45deg);top:.7em;left:-.78em}
#solana .ps-nav button:focus-visible{outline:none;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:.2em}
#solana .ps-here strong{display:block;margin-top:.3em;font:italic 1.7em Georgia}
#solana .ps-here span{color:#a6c9c8}
#solana .ps-help{position:absolute;right:5%;bottom:4%;font-size:.82em;color:#e4f4f2;text-shadow:var(--shade)}
#solana.ps-pad kbd{border-radius:1.5em;border-color:var(--jade);color:var(--jade)}
#solana.ps-pad .ps-centerpin{position:absolute;left:50%;top:50%;width:18px;height:18px;border:2px solid white;box-shadow:0 0 0 2px #0c2433;transform:translate(-50%,-50%) rotate(45deg);pointer-events:none}
#solana .ps-clock{position:absolute;right:5%;top:5%;letter-spacing:.18em;font-size:.88em;font-weight:600;text-shadow:var(--shade);text-transform:uppercase;white-space:pre}
#solana .ps-page{position:absolute;top:12%;bottom:9%;left:30%;right:5%;background:#0b202be8;padding:3.8vh 3vw;overflow:auto;border-top:2px solid #a5dad488}
#solana h1{margin:0 0 .65em;font:italic 400 clamp(36px,3vw,70px)/1.15 Georgia;letter-spacing:-.04em}
#solana h2{font-size:.78em;letter-spacing:.18em;font-weight:650;text-transform:uppercase;margin:1em 0 1.2em;color:var(--jade)}
#solana .ps-options{display:grid;grid-template-columns:1fr 1fr;grid-template-rows:min-content min-content;gap:2.5vh 3.3vw}
#solana .ps-options>div:nth-child(2){grid-column:2;grid-row:1/3}
#solana .ps-options label,#solana .ps-controls>div>div{display:flex;align-items:center;justify-content:space-between;gap:.65em;min-height:max(34px,5vh);border-bottom:1px solid #bbe2e220}
#solana .ps-options label span{margin-right:auto;white-space:nowrap}
#solana input{cursor:pointer;accent-color:var(--jade);margin:0}
#solana input[type=range]{width:38%;height:5px}
#solana input[type=checkbox]{width:1.2em;height:1.2em}
#solana output{font-variant-numeric:tabular-nums;text-align:right;min-width:3em}
#solana .ps-controls{display:grid;grid-template-columns:repeat(3,1fr);gap:2.6vw;font-size:.92em}
#solana .ps-credits{max-width:37em;font-size:1.12em;line-height:1.5}
#solana .ps-credits h2{margin:1.6em 0 .4em}
#solana .ps-credits p{margin:.33em 0}
#solana .ps-map{display:flex;background:#10242e;--rail:clamp(260px,23vw,485px)}
#solana .ps-map aside{position:relative;width:var(--rail);display:flex;flex-direction:column;padding:6vh 2.6vw 5vh;overflow:auto;background:linear-gradient(163deg,#173541,#0b202a 80%);box-shadow:12px 0 50px #05162156;border-right:1px solid #aac5bf33}
#solana .ps-map h1{margin:6vh 0 .18em}
#solana .ps-place{color:var(--jade);font-weight:600;min-height:1.45em}
#solana .ps-key{display:grid;grid-template-columns:1fr 1fr;gap:1em .6em;padding:3vh 0;margin:3.5vh 0;border-block:1px solid #a4bfc140;font-size:.93em}
#solana .ps-key div{display:flex;align-items:center;gap:.7em}
#solana .ps-key i{display:inline-block;width:.72em;height:.72em;transform:rotate(45deg);background:var(--jade)}
#solana i.ps-dot-player{transform:none;clip-path:polygon(50% 0,100% 100%,50% 75%,0 100%);height:.86em}
#solana i.ps-dot-job{background:#ffdb88}
#solana i.ps-dot-poi{background:#fff9eb;border-radius:100%;scale:.72}
#solana i.ps-dot-cop{background:#ff8a77;border-radius:100%}
#solana i.ps-dot-shop{background:transparent;border:2px solid #b2e3d0;transform:none}
#solana .ps-map label{color:#b1cdce}
#solana .ps-map select{display:block;margin-top:.8em;font-size:clamp(14px,1.03vw,20px);font-weight:500;color:#fff7e6;width:100%;padding:.55em}
#solana button.ps-job{margin-top:1.2em;color:#ffdb88;font-weight:600}
#solana button.ps-clear{margin-top:1em;color:var(--peach)}
#solana button.ps-job:hover,#solana button.ps-clear:hover{color:var(--jade)}
#solana .ps-mapfoot{margin-top:auto}
#solana .ps-mapfoot p{font-size:.9em;line-height:1.6;color:#aac6ca;margin:1em 0 1.7em}
#solana .ps-mapfoot button{margin-right:1.6em}
#solana .ps-mapfoot kbd{margin-right:.3em}
#solana .ps-chart{position:absolute;inset:0 0 0 var(--rail);background:#104756}
#solana .ps-chart:after{content:"";position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse,#0e263100 56%,#091b2a61 100%)}
#solana .ps-chart canvas{display:block;width:100%;height:100%;cursor:crosshair;touch-action:none}
#solana .ps-chart canvas:active{cursor:grabbing}
#solana .ps-zoom{position:absolute;right:3vw;bottom:5%;display:flex;flex-direction:column;z-index:1;background:#0a202be8;border-radius:4px;overflow:hidden}
#solana .ps-zoom button{width:1.65em;height:1.6em;text-align:center;font-size:1.6em}
#solana .ps-zoom button+button{border-top:1px solid #afdfdc59}
#solana .ps-scale{position:absolute;left:3vw;bottom:5%;text-align:center;font-weight:600;font-size:.84em;border-bottom:2px solid;padding-bottom:.28em;z-index:1;text-shadow:var(--shade)}
#solana .ps-north{position:absolute;top:5%;right:3.2vw;width:2em;text-align:center;font-size:.92em;font-weight:700;z-index:1}
#solana .ps-north i{display:block;width:1.24em;height:1.85em;margin:.3em auto;background:linear-gradient(90deg,var(--peach) 50%,#fff9eb 50%);clip-path:polygon(50% 0,100% 100%,50% 75%,0 100%)}
#solana .ps-photo{position:absolute;bottom:5%;left:4%;font-size:clamp(14px,1vw,21px);line-height:1.7;padding:1em 1.6em;color:white;background:#071a23c9;border-left:3px solid var(--jade);animation:ps-arrive .27s both}
#solana .ps-photo .ps-caption{color:var(--jade)}
#solana .ps-photo strong{display:block;font:italic 2.1em Georgia;margin:.3em 0}
@media(max-width:1100px){#solana .ps-page{left:27%;right:3%}#solana .ps-controls{grid-template-columns:1fr 1fr}#solana .ps-options{display:block}}
@media(max-height:650px){#solana .ps-map .ps-brand{display:none}#solana .ps-map h1{margin-top:0}#solana .ps-key{gap:.5em}}
`;
