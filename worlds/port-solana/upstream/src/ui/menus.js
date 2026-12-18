import {optionsFor,optionsCSS,keyName} from './options.js';
import {installInput} from './input.js';
import {handset} from './phone.js';
import {cityMap} from './map.js';
import {player,district} from './atlas.js';
import {logo} from './graphics.js';

const menus=['Resume','City map','Settings','Controls','Credits'];
const clocks=h=>String(Math.floor(h)%24).padStart(2,'0')+':'+String(Math.floor(h*60)%60).padStart(2,'0');

const controls=[
  ['On foot',['W A S D','Move'],['Shift','Sprint'],['G','Start job'],['Space','Jump / vault'],['F / Enter','Enter vehicle'],['Mouse 2','Aim'],['Mouse 1','Attack'],['R','Reload'],['Q / E','Cycle equipment'],['1 – 5','Select slot']],
  ['Flight',['W / S','Throttle'],['A / D','Bank'],['Space / Ctrl','Climb / descend'],['H','Hover hold'],['L','Lights'],['X','Hack'],['Tab','Tune radio'],['F / Enter','Leave vehicle']],
  ['General',['Mouse','Look'],['C','Camera distance'],['U','AR tags · hold to scan'],['M','City map'],['I','Neural link'],['P / Esc','Pause'],['T / Shift T','Time ± 1 hour'],['Y','Change weather'],['F2','Photo mode'],['F3','Performance tools']]
];
export function menusFor(root,g,atlas,s) {
  const pause=document.createElement('section'),photo=document.createElement('section');
  pause.className='ps-screen ps-pause';pause.hidden=photo.hidden=true;
  pause.innerHTML=`<style>${optionsCSS}</style><nav><div class="ps-brand">${logo}</div>
    <div class="ps-nav">${menus.map(label=>'<button>'+label+'</button>').join('')}</div>
    <div class="ps-here"><span class="ps-caption">Paused</span><strong></strong></div>
    </nav><div class="ps-page" hidden></div><div class="ps-clock"></div><div class="ps-help"></div>`;
  photo.className='ps-photo';
  photo.innerHTML=`<div class="ps-caption">Photo mode</div><strong></strong><div>WASD &nbsp; Move &nbsp; · &nbsp; Q / E &nbsp; Height &nbsp; · &nbsp; Shift &nbsp; Fast</div>
    <div>+ / − &nbsp; Zoom &nbsp; · &nbsp; G &nbsp; Guides &nbsp; · &nbsp; F2 &nbsp; Return</div>`;
  root.append(pause,photo);
  const nav=pause.querySelectorAll('button'),page=pause.querySelector('.ps-page'),clock=pause.querySelector('.ps-clock');
  let selected=0,backToPause=false,previousPause=false,photoFov=60,photoTimer=0,pausedByUnlock=false;
  const settings=optionsFor(root,g,s,page);
  const devices=installInput(root,g,s,padControl);
  const help=pause.querySelector('.ps-help');
  const map=cityMap(root,g,atlas,back);
  const chime=()=>g.audio?.play('ui');
  const lock=()=>{if(!g.params.bench&&!devices.pad)g.input.requestPointerLock()};
  let backToPhone=false;
  const phone=handset(root,g,{
    close:()=>transition('playing'),map:()=>transition('map'),
    camera(){
      transition('playing');
      // Follow the engine's own F2 path. It saves camera pose, pause and
      // freecam state, and will restore them on the next F2.
      for(const type of ['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(type,{key:'F2',code:'F2'}));
    }
  });
  function openPhone(resume=false){
    if(g.debug.photo||(!resume&&g.state!=='playing'))return;
    transition('paused');pause.hidden=true;phone.open(resume);
  }
  function transition(next) {
    const was=g.state;
    if(was===next)return;
    settings.resetCapture();
    backToPhone=next==='map'&&phone.visible;
    phone.close();
    if(was==='playing'){
      previousPause=g.time.paused;g.time.paused=true;
      document.exitPointerLock?.();
    }
    g.state=next;
    if(was==='map')map.close();
    pause.hidden=next!=='paused';
    if(next==='playing'){
      g.time.paused=previousPause;
      if(document.activeElement?.closest('#solana'))document.activeElement.blur();
      lock();
    }
    if(next==='map'){backToPause=was==='paused';map.open()}
    if(next==='paused'){
      pause.querySelector('.ps-here strong').textContent=district(g,player(g));
      page.hidden=true;selected=0;
      highlight();nav[0].focus({preventScroll:true});
    }
    chime();
  }
  function hints(){
    const detail=selected===2&&!page.hidden;
    help.innerHTML=devices.pad?(detail?'<kbd>LB</kbd> <kbd>RB</kbd> Page &nbsp; <kbd>← →</kbd> Adjust &nbsp; ':'')+
      '<kbd>A</kbd> Select &nbsp; <kbd>B</kbd> Back':detail?'<kbd>Tab</kbd> Focus &nbsp; <kbd>← →</kbd> Adjust &nbsp; <kbd>Esc</kbd> Back':'';
  }
  function padControl(i,arrow,analog){
    if(phone.visible){
      const code=arrow||({0:'Enter',1:'Escape',8:'KeyM',9:'KeyI'})[i];
      if(code)phone.key({code});return;
    }
    if(g.state==='map'){
      if(i===1||i===8||i===9)back();else map.pad(i,analog);
      return;
    }
    if(g.state!=='paused')return;
    if(settings.waiting){if(i===1)settings.resetCapture();return}
    if(i===9){transition('playing');return}
    if(!page.hidden){
      if(i===1){page.hidden=true;nav[selected].focus();hints();return}
      if(selected!==2){if(arrow)page.scrollTop+=i===12?-80:80;return}
      const focus=()=>page.querySelector('.ps-options input,.ps-options select,.ps-bind')?.focus();
      if(i===4||i===5){settings.shift(i===5?1:-1);focus();return}
      const rows=[...page.querySelectorAll('.ps-options input,.ps-options select,.ps-bind,.ps-reset')];
      const j=rows.indexOf(document.activeElement),el=rows[j];
      if(!el){focus();return}
      if(i===12||i===13){rows[(j+(i===12?-1:1)+rows.length)%rows.length].focus();return}
      if(i!==0&&i!==14&&i!==15)return;
      const step=i===14?-1:1;
      if(el.type==='range'){
        if(i===14)el.stepDown();else el.stepUp();
        el.dispatchEvent(new Event('input'));
      }else if(el.tagName==='SELECT'){
        el.selectedIndex=(el.selectedIndex+step+el.length)%el.length;el.dispatchEvent(new Event('change'));
      }else if(i===0||el.type==='checkbox')el.click();
      return;
    }
    if(i===1){transition('playing');return}
    if(arrow){selected=(selected+(i===12||i===14?-1:1)+nav.length)%nav.length;highlight();nav[selected].focus()}
    if(i===0){navigate(selected);if(selected===2)page.querySelector('select')?.focus()}
  }
  g.events.on('ui:device',pad=>{
    hints();
    photo.lastElementChild.previousElementSibling.hidden=pad;
    photo.lastElementChild.innerHTML=pad?'LS &nbsp; Move &nbsp; · &nbsp; RS &nbsp; Look &nbsp; · &nbsp; Triggers &nbsp; Height<br>LB / RB &nbsp; Zoom &nbsp; · &nbsp; A &nbsp; Guides &nbsp; · &nbsp; B &nbsp; Return':
      '+ / − &nbsp; Zoom &nbsp; · &nbsp; G &nbsp; Guides &nbsp; · &nbsp; F2 &nbsp; Return';
    if(!page.hidden&&selected===3)navigate(3);
  });
  function highlight(){
    hints();
    nav.forEach((el,i)=>el.classList.toggle('ps-active',i===selected));
  }
  function back(){
    if(g.state==='map'&&backToPhone){openPhone(true);return}
    transition(g.state==='map'&&backToPause?'paused':'playing');
  }
  function navigate(i) {
    if(i<=1){transition(i===0?'playing':'map');return}
    selected=i;highlight();chime();
    page.hidden=false;
    hints();
    if(i===2)settings.draw();
    const guideKeys=devices.pad?[
      ['On foot',['LS','Move'],['RS','Look'],['LS press','Sprint'],['A','Jump'],['Y','Enter vehicle'],['X','Interact'],['←','AR tags · hold to scan'],['→','Hack']],
      ['Flight',['RT / LT','Throttle / brake'],['LS','Bank / climb'],['A','Climb'],['Y','Leave vehicle'],['↓','Radio'],['← / →','Hold / lights']],
      ['General',['Menu','Pause'],['View','City map'],['B','Neural link / back'],['↑','Photo mode'],['LB / RB','Change page']]
    ]:controls.map(([section,...lines])=>[section,...lines.map(([keys,action])=>[
      keys.replace(/\b(?:Shift|Tab|Space|[A-Z])\b/g,k=>{
        const code=k.length===1?'Key'+k:k==='Shift'?'ShiftLeft':k;
        return keyName(s.bindings[code]||code);
      }),action])]);
    if(i===3)page.innerHTML='<h1>Controls</h1><div class="ps-controls">'+guideKeys.map(([title,...rows])=>
      '<div><h2>'+title+'</h2>'+rows.map(([key,action])=>'<div><span>'+action+'</span> <kbd>'+key+'</kbd></div>').join('')+'</div>').join('')+'</div>';
    if(i===4)page.innerHTML=`<h1>Credits</h1><div class="ps-credits"><h2>Port Solana</h2>
      <p>An original open-world game by the Port Solana team.</p>
      <h2>World & simulation</h2><p>City planning, architecture, materials, nature, atmosphere, vehicles, characters and gameplay</p>
      <h2>Music & sound</h2><p>Apogee · The Weave · Hadal Blue · Moss Radio<br>Original scores performed live in Web Audio</p>
      <h2>Technology</h2><p>Built with three.js and WebGL 2</p></div>`;
    page.scrollTop=0;
    page.animate([{opacity:0,translate:'12px 0'},{opacity:1,translate:'0 0'}],{duration:210});
  }
  nav.forEach((btn,i)=>btn.onclick=()=>navigate(i));
  function guide(active){
    photo.hidden=!active||g.params.nohud||g.params.bench&&!g.params.hud;
    photoTimer=active?5:0;
    photo.querySelector('strong').textContent=Math.round(g.camera.fov)+'°';
  }
  g.events.on('photo:changed',on=>{
    if(on)photoFov=g.camera.fov;
    else {g.camera.fov=photoFov;g.camera.updateProjectionMatrix()}
    guide(on);
  });
  document.addEventListener('pointerlockchange',()=>{
    if(!document.pointerLockElement&&g.state==='playing'&&!g.debug.photo&&!g.params.bench&&g.debug.panel?.hidden!==false){
      transition('paused');pausedByUnlock=true;
      setTimeout(()=>pausedByUnlock=false,230);
    }
  });
  let scanTimer=null;
  function cancelScan(){clearTimeout(scanTimer);scanTimer=null}
  addEventListener('blur',cancelScan);
  addEventListener('keyup',e=>{
    if(e.code!=='KeyU'||scanTimer===null)return;
    cancelScan();
    if(g.state==='playing'&&!phone.visible&&!g.debug.photo)g.events.emit('ui:ar');
  },true);
  addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||g.state==='title'||g.state==='loading')return;
    if(settings.waiting&&settings.capture(e))return;
    const k=e.code;
    const consume=()=>{e.stopImmediatePropagation();e.preventDefault()};
    if(g.debug.photo) {
      if(k==='KeyG')guide(photo.hidden);
      if(k==='Minus'||k==='Equal'){
        g.camera.fov=Math.max(18,Math.min(90,g.camera.fov+(k==='Equal'?-3:3)));
        g.camera.updateProjectionMatrix();guide(true);
      }
      return;
    }
    if(phone.visible){consume();if(!e.repeat||k.startsWith('Arrow'))phone.key(e);return}
    if(k==='KeyU'&&g.state==='playing'){
      consume();
      if(!e.repeat&&scanTimer===null)scanTimer=setTimeout(()=>{
        scanTimer=null;
        if(g.state==='playing'&&!phone.visible&&!g.debug.photo){
          g.events.emit('ui:scan',{seconds:2.4});g.ui.toast('Local scan',1.1);
        }
      },320);
      return;
    }
    if(k==='KeyI'&&g.state==='playing'&&g.debug.panel?.hidden!==false&&!g.params.nohud){
      consume();if(!e.repeat)openPhone();return;
    }
    if(k==='KeyP'||k==='Escape'||k==='KeyM'){
      consume();
      if(e.repeat||k==='Escape'&&pausedByUnlock)return;
      if(k==='Escape'&&g.state==='paused'&&!page.hidden){page.hidden=true;nav[selected].focus();hints();return}
      if(k==='KeyM'&&g.state!=='map')transition('map');
      else if(g.state==='playing')transition('paused');
      else back();
      return;
    }
    if(g.state==='playing')return;
    if(k==='F2'){consume();return}
    e.stopImmediatePropagation();
    if(/INPUT|SELECT/.test(e.target.tagName)||e.target instanceof Node&&page.contains(e.target))return;
    if(g.state==='map')map.key(k);
    else if(k==='ArrowDown'||k==='ArrowUp'){
      e.preventDefault();selected=(selected+(k==='ArrowDown'?1:-1)+nav.length)%nav.length;highlight();nav[selected].focus();
    }
  },true);
  return {
    tick(dt){
      if(!photo.hidden && (photoTimer-=dt)<=0)guide(false);
      if(!pause.hidden){
        const v=clocks(g.time.hours)+'   /   '+(g.env?.weather||g.params.weather||'clear');
        if(clock.textContent!==v)clock.textContent=v;
      }
    },
    get pad(){return devices.pad},openPhone:()=>openPhone(),get phoneOpen(){return phone.visible},
    pause:()=>transition('paused'),resume:()=>transition('playing'),openMap:()=>transition('map')
  };
}
