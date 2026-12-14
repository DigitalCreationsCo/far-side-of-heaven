import {icon} from './icons.js'
import {Chart} from './chart.js'
import {timeToRepair} from './incident.js'
import {clamp,sections,stageAt,STAGE,LENGTH,finishName,timeStr} from './route.js'
import {outlinedSpeed,dial,startAngle,sweep} from './instruments.js'
import {compass} from './navigation.js'
export {dial}
const $=id=>document.getElementById(id)
const text=(el,v)=>{if(el.textContent!==v)el.textContent=v}
const attribute=(el,key,v)=>{if(el.getAttribute(key)!==v)el.setAttribute(key,v)}

export function lengthLabel(m,imperial=false){
  const n=Math.max(0,m)
  const long=n*(imperial?1/1609.344:.001)
  if(long<.1)return imperial?Math.ceil(n*3.28084)+' ft':Math.ceil(n)+' m'
  return long.toFixed(1)+(imperial?' mi':' km')
}
const waypoint=`<svg viewBox="0 0 24 24" fill="none" class="waypoint" aria-hidden="true">
  <path d="M12 1.65 22.35 12 12 22.35 1.65 12Z" stroke="currentColor" stroke-width="2.35"/>
  <path d="M12 8.95 15.05 12 12 15.05 8.95 12Z" fill="currentColor"/>
</svg>`

export class HUD{
  constructor(onAction){
    const hud=this.root=$('hud')
    hud.innerHTML=`
      <div class="objective">
        <aside id="standing" hidden><span>Position</span><div><strong id="rank">6</strong><small id="field">/ 6</small></div></aside>
        <div class="routeUnit">
          <div class="objectiveTitle"><span id="place"></span><span class="trackRule"><i id="progress"></i></span></div>
          <div class="nextLeg">`+waypoint+`<span id="next"></span><span id="remain">4.0 km</span></div>
          <div class="now" id="now" role="status"></div>
        </div>
      </div>
      <div class="corner">
        <aside id="timer" hidden>
          <span id="discipline">Time trial</span><strong id="chrono">00:00.000</strong>
          <small id="rival"></small><small id="penalty"></small>
        </aside>
        <div class="quick">
          <button class="tapCamera" data-do="camera" aria-label="Change camera">`+icon('view',18)+`</button>
          <button data-do="sound" id="sound" aria-label="Toggle audio" title="Toggle audio · M"></button>
          <i></i>
          <button data-do="pause" aria-label="Pause" title="Pause · Escape">`+icon('pause',18)+`</button>
        </div>
        <div id="fps" hidden></div>
      </div>
      <div class="navigator"><canvas id="map" width="448" height="448" aria-label="Route ahead"></canvas></div>
      <div class="instruments">
        `+dial()+`
        <span id="gear">1</span>
        <span id="speed">0</span>
        <svg id="speedFace" viewBox="-78 -36 156 72" fill="none" stroke="currentColor" stroke-width="5.66" stroke-linecap="butt" stroke-linejoin="round" aria-hidden="true"></svg>
        <span id="units">km/h</span>
        <div class="assists"><span id="abs">ABS</span><span id="driveMode">Tour</span><span id="tcs">TCS</span></div>
      </div>
      <button class="signal" id="signal" aria-live="polite" data-do="recover" hidden disabled></button>
      <div id="touch">
        <div class="touchSteer"><button data-hold="left" aria-label="Left">`+icon('left',31)+`</button><button data-hold="right" aria-label="Right">`+icon('arrow',31)+`</button></div>
        <div class="touchShift" id="paddles" hidden><button data-do="downshift" aria-label="Shift down">−</button><button data-do="upshift" aria-label="Shift up">+</button></div>
        <div class="touchDrive"><button data-hold="hand" aria-label="Handbrake">`+icon('brake',24)+`</button><button data-hold="brake">BRAKE</button><button data-hold="throttle">GAS</button></div>
      </div>`
    this.chart=new Chart()
    this.drawMap=compass($('map'),this.chart)
    this.redline=7850
    this.showTime=0;this.nextMap=0
    this.announce=''
    this.isTouch=matchMedia('(pointer:coarse)')
    this.wideCabin=matchMedia('(min-aspect-ratio:4/3)')
    this.mapFrame=hud.querySelector('.navigator')
    hud.querySelectorAll('button[data-do]').forEach(b=>b.onclick=()=>{onAction(b.dataset.do);b.blur()})
  }
  updatePrefs(p){
    $('sound').innerHTML=icon(p.muted?'muted':'volume',20)
    $('sound').setAttribute('aria-pressed',String(!p.muted))
    $('units').textContent=p.imperial?'mph':'km/h'
    $('fps').hidden=!p.fps
    $('paddles').hidden=!p.gearbox
    this.imperial=p.imperial
    this.compact=p.layout===1
    this.root.classList.toggle('compact',this.compact)
    this.root.querySelector('.instruments').hidden=p.camera===4
    this.dialVisible=p.camera!==4
    this.nextMap=0
  }
  toast(value,seconds=2){
    text($('now'),value)
    $('now').classList.add('in')
    this.showTime=performance.now()+seconds*1000
  }
  expire(now){
    if(this.showTime&&now>this.showTime){$('now').classList.remove('in');this.showTime=0}
  }
  update(s,now,fps){
    const section=stageAt(s.d)
    const dest=Math.min(LENGTH,(section+1)*STAGE)
    const v=s.kmh*(this.imperial?.621371:1)
    const racing=s.competing&&s.race
    if(this.current!==section||this.mode!==s.mode){
      this.current=section;this.mode=s.mode
      text($('place'),sections[section].name)
      text($('next'),sections[section+1]?.name||finishName)
      $('timer').hidden=!(s.racing||racing)
      $('standing').hidden=!racing
      text($('discipline'),racing?'Road race':'Time trial')
      this.root.classList.toggle('inEvent',!!(racing||s.racing))
      this.nextMap=0
    }
    this.root.classList.toggle('rolling',s.started)
    this.expire(now)
    if(now>=this.nextMap){
      // The Corsa and Falco show the route on their passenger-side
      // display. Keep the HUD map on the classic car and on narrow views
      // where the in-dash display is outside the camera's field of view.
      const onDash=!this.dialVisible&&s.carId!==2&&this.wideCabin.matches
      if(this.mapFrame.hidden!==onDash)this.mapFrame.hidden=onDash
      if(!this.compact&&!onDash)this.drawMap(s,dest)
      this.nextMap=now+48
      text($('remain'),lengthLabel(dest-s.d,this.imperial))
      $('progress').style.transform='scaleX('+clamp((s.d-section*STAGE)/STAGE,.01,1)+')'
      if(!$('fps').hidden)text($('fps'),fps>0?Math.round(fps)+' FPS':'— FPS')
    }
    if(racing){
      text($('chrono'),timeStr(s.timing))
      const first=racing.place===1,gap=first?racing.behind:racing.ahead
      text($('rank'),String(racing.place))
      text($('field'),'/ '+racing.total)
      $('rival').classList.toggle('ahead',first)
      text($('rival'),s.started&&gap!=null?(first?'Lead  ':'Next  ')+lengthLabel(gap,this.imperial):'')
      text($('penalty'),'')
    }else if(s.racing){
      text($('chrono'),timeStr(s.timing))
      const target=s.rival,delta=target?.delta??0
      const lead=delta<-.0049
      $('rival').classList.toggle('ahead',lead)
      text($('rival'),target?target.label+'   '+(s.started?(lead?'−':'+')+Math.abs(delta).toFixed(2):timeStr(target.target)):'')
      text($('penalty'),s.penalty?'+'+s.penalty+' s':'')
    }
    if(this.redline!==s.maxRPM){
      this.redline=s.maxRPM
      this.root.querySelector('.rpm').outerHTML=dial(s.maxRPM)
    }
    if(this.dialVisible){
      const rpm=clamp(s.rpm/(1000*Math.ceil(s.maxRPM/1000)),0,1)
      if(!this.compact){
        attribute($('needle'),'transform','rotate('+(startAngle+sweep*rpm).toFixed(3)+' 132 132)')
        attribute($('rpmPath'),'stroke-dasharray',(rpm*100).toFixed(4)+' 100')
        attribute($('rpmPath'),'stroke',s.rpm>.89*s.maxRPM?'#ff634a':'#fff')
      }
      const n=Math.round(v)
      if(n!==this.lastSpeed){
        this.lastSpeed=n
        text($('speed'),String(n))
        $('speedFace').innerHTML=outlinedSpeed(n)
      }
      const manual=s.manual&&!s.autopilot&&s.gear>0
      text($('gear'),s.gear<0?'R':manual?'M'+s.gear:String(s.gear))
      $('gear').classList.toggle('sequential',manual)
      $('gear').classList.toggle('shiftReady',manual&&s.rpm>s.maxRPM*.92)
      text($('driveMode'),s.autopilot?'Cruise':s.assist)
      $('tcs').classList.toggle('active',s.tcs>.14)
      $('abs').classList.toggle('active',s.abs>.14)
    }
    const fade=Math.max(s.ride?.frontFade??0,s.ride?.rearFade??0)
    this.hot=fade>(this.hot?.054:.124)
    const mechanical=!!(s.engineDamage>.27||s.tyreDamage?.some(w=>w>.38))
    const hint=this.isTouch.matches?'   ·   Tap to repair':'   ·   R to repair'
    const note=s.wrecked?'Recovering in '+Math.max(1,Math.ceil(timeToRepair(s)))+' s'+hint:
      this.hot?'Brake temperature high':mechanical?'Damage'+hint:''
    if(note!==this.announce){
      this.announce=note
      const el=$('signal')
      text(el,note);el.hidden=!note
      el.disabled=!(s.wrecked||mechanical&&!this.hot)
    }
  }
}
