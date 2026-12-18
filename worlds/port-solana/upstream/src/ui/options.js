const tabs=['Graphics','Audio','Interface','Bindings'];
const defaults={
  KeyW:'Move forward / accelerate',KeyS:'Move back / brake',KeyA:'Move left',KeyD:'Move right',
  ShiftLeft:'Sprint',Space:'Jump / climb',KeyF:'Enter / leave vehicle',KeyG:'Interact',
  KeyC:'Camera',KeyH:'Hover hold',KeyL:'Headlights',Tab:'Radio station',
  KeyR:'Reload',KeyQ:'Previous slot',KeyE:'Next slot',KeyV:'First person'
};
export const keys=Object.keys(defaults);
export const keyName=k=>k.replace(/^Key|^Digit/,'').replace('ShiftLeft','Shift').replace('ShiftRight','R Shift').replace('BracketLeft','[').replace('BracketRight',']');
const store='solana.options.v1';
const pct=x=>Math.round(x*100)+'%';
const clock=h=>String(Math.floor(h)%24).padStart(2,'0')+':'+String(Math.floor(h*60)%60).padStart(2,'0');
const names={high:'High',medium:'Medium',low:'Low',ultra:'Ultra','north-up':'North-up','heading-up':'Heading-up',safe:'Blue & gold'};
const title=v=>names[v]||v[0].toUpperCase()+v.slice(1);
export function optionsFor(root,g,s,page) {
  let active=0,waiting=null;
  const prefs={};
  if(!g.params.bench)try{Object.assign(prefs,JSON.parse(localStorage.getItem(store)))}catch{}
  const bindings=s.bindings=prefs.bindings||{};
  function refreshBindings(){
    if(!root.classList.contains('ps-pad'))root.querySelector('.ps-radio kbd').textContent=keyName(bindings.Tab||'Tab');
  }
  refreshBindings();
  const graphics=k=>g.params[k]!=='0';
  const apply={
    quality:q=>g.render.setQuality(q),scale:v=>g.render.setScale(v),
    shadows:v=>{g.params.shadows=v?'1':'0';g.render.setQuality(g.render.quality)},
    blur:v=>g.params.blur=v?'1':'0',taa:v=>g.params.taa=v?'1':'0',
    perf:v=>{g.params.perf=v;document.getElementById('metrics').hidden=!v},
    palette:v=>{s.palette=v;root.classList.toggle('ps-safe',v==='safe')},
    subtitleSize:v=>root.style.setProperty('--subsize',v+'em'),
    backdrop:v=>root.style.setProperty('--backdrop',String(v)),
    sound:v=>{for(const [k,x] of Object.entries(v))g.audio?.setVolume(k,x)}
  };
  for(const k of ['minimap','vitals','money','wanted','speed','radio','objective','equipment']){
    apply[k]=v=>root.classList.toggle('ps-hide-'+k,!v);
  }
  function set(k,v,persist=true){
    prefs[k]=v;
    if(k==='bindings')refreshBindings();
    if(apply[k])apply[k](v);else s[k]=v;
    if(persist&&!g.params.bench)try{localStorage.setItem(store,JSON.stringify(prefs))}catch{}
  }
  // Explicit launch flags take precedence over saved settings.
  function restore(){
    for(const [k,v] of Object.entries(prefs))if(!g.params.has(k)&&k!=='bindings')set(k,v,false);
  }
  g.events.on('ready',restore);
  function resetCapture(){if(waiting){waiting=null;draw(active)}}
  function capture(e){
    if(!waiting)return false;
    if(!page.isConnected||page.hidden||!page.querySelector('.ps-await')){waiting=null;return false}
    e.preventDefault();e.stopImmediatePropagation();
    if(e.code==='Escape'){resetCapture();return true}
    if(!/^(Key[A-Z]|Digit[06-9]|Space|ShiftLeft|ShiftRight|Tab)$/.test(e.code)||['KeyP','KeyI','KeyM','KeyT','KeyY','KeyU','KeyX'].includes(e.code)){
      page.querySelector('.ps-bind-help').textContent='Choose another key. That key is reserved.';return true;
    }
    const old=bindings[waiting]||waiting;
    const conflict=keys.find(k=>(bindings[k]||k)===e.code);
    if(conflict)bindings[conflict]=old;
    bindings[waiting]=e.code;set('bindings',bindings);resetCapture();
    return true;
  }
  g.events.on('ui:ar',()=>{set('arTags',!s.arTags);g.ui.toast(s.arTags?'AR tags linked':'AR tags hidden',1.65)});
  function draw(tab=0){
    active=tab;waiting=null;
    page.innerHTML='<h1>Settings</h1><div class="ps-tabs">'+tabs.map((name,i)=>'<button aria-pressed="'+(tab===i)+'">'+name+'</button>').join('')+'</div><div class="ps-options"></div>';
    const content=page.lastElementChild;
    page.querySelectorAll('.ps-tabs button').forEach((btn,i)=>btn.onclick=()=>{draw(i);g.audio?.play('ui',{volume:.4})});
    function group(name){
      const div=document.createElement('div');
      div.innerHTML='<h2>'+name+'</h2>';content.append(div);return div;
    }
    function option(div,label,k,value,choices,format=String,fn=v=>set(k,v)){
      const row=document.createElement('label');div.append(row);
      row.innerHTML='<span>'+label+'</span>';
      if(!choices){
        const box=document.createElement('input');box.type='checkbox';box.checked=value;
        box.onchange=()=>fn(box.checked);row.append(box);return;
      }
      if(typeof choices[0]==='string'){
        const el=document.createElement('select');
        for(const v of choices)el.add(new Option(title(v),v));
        el.value=value;el.onchange=()=>fn(el.value);row.append(el);return;
      }
      const range=document.createElement('input'),read=document.createElement('output');
      range.type='range';[range.min,range.max,range.step]=choices;range.value=value;
      read.textContent=format(+range.value);
      range.oninput=()=>{fn(+range.value);read.textContent=format(+range.value)};
      row.append(range,read);
    }
    if(tab===0){
      const col=group('Display'),camera=group('Camera & world');
      option(col,'Quality','quality',g.render.quality,['low','medium','high','ultra']);
      option(col,'Render scale','scale',g.render.scale||1,[.7,1,.025],pct);
      option(col,'Motion blur','blur',graphics('blur'));
      option(col,'Temporal AA','taa',graphics('taa'));
      option(col,'Shadows','shadows',graphics('shadows'));
      option(col,'Performance HUD','perf',!document.getElementById('metrics').hidden);
      option(camera,'Field of view','fov',s.fov,[45,90,1],v=>v+'°');
      option(camera,'Sensitivity','sensitivity',s.sensitivity,[.25,3,.05],pct);
      option(camera,'Invert Y','invertY',s.invertY);
      option(camera,'Time of day',null,g.time.hours,[0,23.99,.01],clock,v=>{g.time.hours=v;g.env?.setTime(v)});
      option(camera,'Weather',null,g.env?.weather||'clear',['clear','cloudy','overcast','rain','storm'],String,v=>g.env?.setWeather(v,0));
      content.insertAdjacentHTML('afterend','<p class="ps-bind-help">Motion blur and temporal AA use High or Ultra quality.</p>');
    }
    if(tab===1){
      const main=group('Main mix'),scene=group('World');
      const levels=g.audio?.levels;
      if(!levels){main.append('Audio unavailable');return}
      for(const [k,name] of Object.entries({master:'Master',music:'Music & radio',ui:'Interface',sfx:'Sound effects',ambience:'Ambience',dialogue:'Dialogue'})){
        option(['master','music','ui'].includes(k)?main:scene,name,null,levels[k],[0,1,.01],pct,v=>{
          g.audio.setVolume(k,v);set('sound',{...g.audio.levels});
        });
      }
      content.insertAdjacentHTML('afterend','<p class="ps-bind-help">Dialogue adjusts Meridian and street voices. Story lines appear in subtitles.</p>');
    }
    if(tab===2){
      const text=group('Accessibility'),hud=group('HUD elements');
      option(text,'AR tags','arTags',s.arTags);
      option(text,'Subtitles','subtitles',s.subtitles);
      option(text,'Text size','subtitleSize',prefs.subtitleSize??1,[.8,1.6,.05],pct);
      option(text,'Background','backdrop',prefs.backdrop??.82,[0,1,.05],pct);
      option(text,'Minimap','mapOrientation',s.mapOrientation,['heading-up','north-up']);
      option(text,'Map palette','palette',s.palette||'standard',['standard','safe']);
      text.insertAdjacentHTML('beforeend','<div class="ps-sample"><b>ALBA</b> I’ll meet you outside.</div>');
      for(const [k,label] of Object.entries({minimap:'Minimap',vitals:'Health & armour',money:'Credits',wanted:'Compliance',speed:'Flight & speed',radio:'Radio station',objective:'Objectives',equipment:'Equipment'}))option(hud,label,k,prefs[k]!==false);
    }
    if(tab===3){
      const cols=[group('Movement'),group('Actions')];
      keys.forEach((k,i)=>{
        const btn=document.createElement('button');btn.className='ps-bind';
        btn.dataset.binding=k;btn.innerHTML=defaults[k]+'<kbd>'+keyName(bindings[k]||k)+'</kbd>';
        btn.onclick=()=>{
          if(waiting)resetCapture();
          else{
            waiting=k;btn.classList.add('ps-await');btn.lastElementChild.textContent='…';
            page.querySelector('.ps-bind-help').textContent='Press a key to assign. Esc cancels. Shared keys swap assignments.';
          }
        };cols[+(i>=8)].append(btn);
      });
      content.insertAdjacentHTML('afterend','<div class="ps-bind-help">Choose an action to change its keyboard shortcut.</div><button class="ps-reset">Restore defaults</button>');
      page.lastElementChild.onclick=()=>{for(const k of keys)delete bindings[k];set('bindings',bindings);draw(3)};
    }
    page.scrollTop=0;
  }
  return {draw,capture,resetCapture,get waiting(){return !!waiting},
    shift(step){draw((active+step+tabs.length)%tabs.length)}};
}
export const optionsCSS=`
#solana .ps-tabs{display:flex;gap:2.2em;border-bottom:1px solid #cce9e54f;margin-bottom:1.15em}
#solana .ps-tabs button{padding:0 0 .74em;border-bottom:3px solid transparent;color:#c0d2d7;font-size:1.02em}
#solana .ps-tabs [aria-pressed=true]{border-color:var(--jade);color:var(--jade)}
#solana .ps-options label:focus-within,#solana .ps-bind:focus-visible{color:var(--jade);background:#7ceacd19}
#solana button.ps-bind{display:flex;width:100%;align-items:center;justify-content:space-between;height:max(34px,5vh);border-bottom:1px solid #bbe2e220}
#solana .ps-bind-help{color:#b1c8cf;font-size:.85em;margin:1.3em 0 .6em}
#solana button.ps-reset{color:var(--jade);font-size:.85em}
#solana .ps-await kbd{background:var(--jade);color:#0c2933}
#solana .ps-sample,#solana .ps-bottom .ps-subtitle{font-size:var(--subsize,1em);background:rgb(8 24 35 / var(--backdrop,.82));text-shadow:0 1px 4px #06141c}
#solana .ps-sample{display:inline-block;margin-top:1.2em;padding:.4em .7em}
#solana .ps-sample b{font-size:.74em;color:var(--jade);letter-spacing:.11em;margin-right:.65em}
#solana.ps-hide-minimap :is(.ps-radar,.ps-area,.ps-gps,.ma-link),#solana.ps-hide-vitals .ps-vitals,#solana.ps-hide-money .ps-cash,#solana.ps-hide-wanted .ps-alert,#solana.ps-hide-speed :is(.ps-se,.ma-flight),#solana.ps-hide-radio .ps-radio,#solana.ps-hide-objective .ps-objective,#solana.ps-hide-equipment .ps-ammo{display:none!important}
#solana.ps-safe .ps-dot-gps,#solana.ps-safe .ps-dot-player{background:#72d5ff}
#solana.ps-safe .ps-dot-job{background:#ffe365}
#solana.ps-safe .ps-dot-cop{background:#ff96dd}
#solana .ps-options label{font-size:clamp(14px,1vw,22px)}
#solana .ps-options output{min-width:3.5em;text-align:right}
@media(max-height:820px){#solana .ps-page{top:9%;bottom:7%;padding:3vh 2.8vw}#solana .ps-tabs{margin-bottom:.35em}}
`;
