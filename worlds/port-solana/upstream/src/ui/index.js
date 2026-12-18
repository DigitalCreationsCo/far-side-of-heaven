import {retina} from './retina.js';
import './loading.js';
import {menusFor} from './menus.js';
import {lengthText} from './map.js';
import {styles,menus} from './styles.js';
import {logo,health,armor,icons} from './graphics.js';
import {atlas,district,player} from './atlas.js';

const dollars=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
function show(el,on){if(el.hidden===!!on)el.hidden=!on}
function text(el,value){if(el.textContent!==value)el.textContent=value}
function meter(el,value){
  const v='scaleX('+Math.max(0,Math.min(1,value))+')';
  if(el.style.transform!==v)el.style.transform=v;
}
async function install(game) {
  const root=document.createElement('div');
  root.id='solana';
  root.innerHTML=`<style>${styles}${menus}</style>
    <div class="ps-screen ps-cover" hidden><div class="ps-title">${logo}<div class="ps-start"><i></i>Press any key</div></div></div>
    <div class="ps-screen ps-hud" hidden>
      <div class="ps-screen ps-hit"></div>
      <div class="ps-pin ps-ne">
        <div class="ps-alert"></div>
        <div class="ps-cash"></div>
        <div class="ps-ammo" hidden><span></span><b></b><small></small></div>
      </div>
      <div class="ps-pin ps-sw">
        <div class="ps-area" hidden></div>
        <div class="ps-gps" hidden></div><canvas class="ps-radar" width="636" height="400"></canvas>
        <div class="ps-vitals">${health}<div class="ps-meter"><i></i></div>${armor}<div class="ps-meter"><i></i></div></div>
      </div>
      <div class="ps-pin ps-se" hidden>
        <div class="ps-speed"><b></b><span><em></em><small>MPH</small></span></div>
        <div class="ps-meter ps-revs"><i></i></div>
      </div>
      <div class="ps-pin ps-radio" hidden>
        <div class="ps-signal"><i></i><i></i><i></i><i></i><i></i></div>
        <div><span class="ps-caption"></span><b></b><small class="ma-host"></small></div>
        <kbd>Tab</kbd>
      </div>
      <div class="ps-strips ps-toast"><div hidden></div></div>
      <div class="ps-strips ps-bottom"><div class="ps-subtitle" hidden><strong hidden></strong><span></span></div><div class="ps-objective" hidden></div></div>
      <div class="ps-big" hidden><b></b><span></span></div>
      <div class="ps-aim" hidden></div>
    </div>`;
  document.body.append(root);
  const $=s=>root.querySelector('.ps-'+s);
  const cover=$('cover'),hud=$('hud'),cash=$('cash'),ammo=$('ammo'),area=$('area'),vitals=$('vitals');
  const speed=$('se'),vel=$('speed b'),gear=$('speed em'),rpm=$('revs i'),radio=$('radio'),aim=$('aim'),hit=$('hit');
  const channel=$('radio span'),stationName=$('radio b');
  const hp=vitals.querySelector('i'),vest=vitals.querySelectorAll('i')[1];
  const sub=$('subtitle'),objective=$('objective'),toast=$('toast div'),big=$('big');
  const settings={sensitivity:1,invertY:false,fov:60,subtitles:true,arTags:true,mapOrientation:'heading-up'};
  const timers=new Map(), map=atlas(game,$('radar'));
  let signalled;
  function indicators(){
    const v=game.player?.vehicle;
    if(signalled&&signalled!==v){
      signalled.lights.indicatorL=signalled.lights.indicatorR=false;
      signalled=null;
    }
    if(!v?.lights||v.spec?.boat||v.spec?.air)return;
    const left=game.input.pressed('BracketLeft'),right=game.input.pressed('BracketRight');
    if(left||right){
      v.lights.indicatorL=left&&!v.lights.indicatorL;
      v.lights.indicatorR=right&&!v.lights.indicatorR;
      signalled=v;
    }
  }
  const display=retina(root,game,map,settings);
  const screens=menusFor(root,game,map,settings),gps=$('gps');
  let displayed=NaN, equipped='', region='', refresh=0, prev='', stopped=0;
  const resize=()=>root.style.setProperty('--size',Math.max(.64,Math.min(innerWidth/1660,innerHeight/1030,1.45)));
  addEventListener('resize',resize);resize();
  const disabled=game.params.nohud||game.params.bench&&!game.params.hud;
  function flash(el,seconds) {
    if (disabled)return;
    show(el,true);
    el.getAnimations().forEach(a=>a.cancel());
    el.animate([{opacity:0,translate:'0 7px'},{opacity:1,translate:'0 0',offset:Math.min(.25,.25/seconds)},{opacity:1,offset:.85},{opacity:0}],{duration:seconds*1000});
    timers.set(el,seconds);
  }
  function boot(e) {
    if(game.state!=='title'||e.ctrlKey||e.metaKey||e.altKey)return;
    e.preventDefault();e.stopImmediatePropagation();
    game.audio?.unlock();
    game.state='playing';
    if(!screens.pad)game.input.requestPointerLock();
    game.events.emit('game:start');
  }
  addEventListener('keydown',boot,true);
  addEventListener('mousedown',boot,true);
  game.events.on('player:damaged',e=>{
    if(!disabled)hit.animate([{opacity:Math.min(1,.25+(e?.amount||10)*.024)},{opacity:0}],{duration:720,easing:'ease-out'});
  });
  game.events.on('radio:changed',station=>{
    text(channel,station?station.frequency+'  /  '+station.genre:'Radio');
    text(stationName,station?.name||'Off');
    text(radio.querySelector('.ma-host'),station?station.dj+' · '+station.host:'');
    radio.style.setProperty('--station',station?.color||'#efeee3');
    radio.style.setProperty('--beat',(60/(station?.bpm||100))+'s');
    radio.classList.toggle('ps-off',!station);
    flash(radio,3.6);
  });
  const api={
    settings,proclaim:display.proclaim,
    toast(value,seconds=3,anchor=null){text(toast,value);flash(toast,seconds);display.anchor(toast.parentElement,anchor)},
    subtitle(value,seconds=4){
      if(!settings.subtitles)return;
      if(!value){timers.delete(sub);show(sub,false);return}
      const line=String(value),match=/^([^/\n]{1,28}?)\s+\/\s+(.+)$/s.exec(line);
      show(sub.firstElementChild,match);
      if(match)text(sub.firstElementChild,match[1].trim().toUpperCase());
      text(sub.lastElementChild,match?match[2]:line);
      flash(sub,seconds);
    },
    setObjective(value){
      const prompt=screens.pad?'X':(settings.bindings.KeyG||'KeyG').replace(/^Key/,'');
      text(objective,String(value||'').replace(/^G(?=\s*·)/,prompt));show(objective,value);
    },
    bigMessage(title,detail=''){text(big.firstElementChild,title);text(big.lastElementChild,detail);flash(big,4.2)},
    setMarker(id,marker){map.custom.set(id,marker)},
    removeMarker(id){map.custom.delete(id)},
    setWaypoint(x,z){map.gps.set(player(game),{x,z})},
    clearWaypoint(){map.gps.set(player(game),null)},
    get waypoint(){return map.gps.point},
    get route(){return map.gps.path},
    ...screens,
    get phoneOpen(){return screens.phoneOpen},get pad(){return screens.pad},
    tick(dt){
      screens.tick(dt);
      const state=game.state;
      if(state!==prev){
        for(const el of timers.keys())for(const animation of el.getAnimations()){
          if(state==='playing')animation.play();else animation.pause();
        }
        show(cover,state==='title');prev=state;
      }
      show(hud,!disabled&&state==='playing'&&!game.debug.photo);
      if(state==='playing'&&!game.debug.photo)indicators();
      if(hud.hidden)return;
      if(!settings.subtitles&&!sub.hidden){show(sub,false);timers.delete(sub)}
      if(map.gps.advance(dt,player(game),!!game.player?.vehicle))api.toast('Destination reached');
      if(timers.size)for(const [el,t] of timers) {
        if(t>dt)timers.set(el,t-dt);else{timers.delete(el);show(el,false)}
      }
      refresh-=dt;
      map.radar(dt,settings.mapOrientation);
      display.tick(dt,game.player?.vehicle,refresh<=0);
      if(refresh>0)return;
      const delta=1/30-refresh;refresh=1/30;
      const p=game.player||{},v=p.vehicle,w=p.weapon;
      const name=district(game,player(game));
      if(name!==region){region=name;text(area,region);flash(area,4.6)}
      show(gps,map.gps.point);
      if(map.gps.point)text(gps,'◆  '+lengthText(map.gps.length));
      const money=p.money??0;
      if(displayed!==money){
        displayed=!Number.isFinite(displayed)||Math.abs(displayed-money)<1?money:money+(displayed-money)*Math.exp(-delta*7);
        text(cash,'₡ '+dollars.format(displayed).slice(1));
      }
      vitals.classList.toggle('ps-critical',p.health<=25);
      meter(hp,(p.health??100)/100);meter(vest,(p.armor??0)/100);
      const id=w?.id;
      show(ammo,id&&id!=='fists'&&!v);
      if(!ammo.hidden){
        if(equipped!==id){ammo.firstElementChild.innerHTML=icons[id]||icons.pulse;equipped=id}
        text(ammo.children[1],String(w.clip??0));text(ammo.lastElementChild,String(w.ammo??0));
      }
      show(aim,!ammo.hidden&&game.input.action('aim'));
      show(speed,v&&!v?.flight);
      if(!v)stopped=0;
      if(v&&!v.flight){
        const still=Math.abs(v.speed||0)<.2 && !(v.controls?.throttle>.04);
        stopped=still?stopped+delta:0;
        speed.classList.toggle('ps-idle',stopped>1.3);
        text(vel,String(Math.round(Math.abs(v.speed||0)*2.236936)));
        const reverse=v.lights?.reverse||v.controls?.reverse||v.gear<0;
        text(gear,reverse?'R':!v.gear||still?'N':'D'+v.gear);
        const lit=(game.uniforms.uTime.value*1.57)%1>=.48;
        const turn=lit&&v.lights?.indicatorL?'left':lit&&v.lights?.indicatorR?'right':'';
        if(gear.dataset.turn!==turn)gear.dataset.turn=turn;
        const redline=v.spec?.bus?3350:v.spec?.bike?11200:v.spec?.coupe?8100:6450;
        meter(rpm,(v.rpm||0)/redline);
      }
    }
  };
  return api;
}

export default {
  name:'ui',
  async init(game) {
    game.loading.progress('ui',.1,'Aligning the neural link');
    game.ui=await install(game);
    game.loading.progress('ui',1,'Welcome to Port Solana');
  },
  lateUpdate(dt,game){game.ui.tick(dt)}
};
