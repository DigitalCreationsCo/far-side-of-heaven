import {clamp} from './route.js'
import {Feedback} from './feedback.js'

const commands={
  Escape:'pause',KeyP:'photo',KeyH:'hud',KeyC:'camera',KeyV:'pilot',
  KeyM:'sound',KeyN:'next',KeyF:'full',KeyR:'recover',KeyX:'upshift',KeyZ:'downshift'
}
const directions={
  ArrowLeft:'left',ArrowRight:'right',ArrowUp:'throttle',ArrowDown:'brake',
  KeyW:'throttle',KeyS:'brake',KeyA:'left',KeyD:'right',Space:'hand',
  KeyQ:'lookLeft',KeyE:'lookRight',KeyB:'back'
}
const menuKeys=new Set(['KeyG','Enter','Equal','Minus','NumpadAdd','NumpadSubtract'])
const padButtons=['Space','Escape','KeyR','KeyC',null,null,null,null,'KeyP','Escape','KeyV',null,'ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
const deadZone=x=>Math.sign(x)*clamp((Math.abs(x)-.098)/.902,0,1)
export class Input {
  constructor(app){
    this.app=app
    this.keys=new Set()
    this.touches=new Map()
    this.pressed=[]
    this.pad=null
    this.feedback=new Feedback()
    this.readPads=true
    this.controller=false
    this.values={turn:0,throttle:0,brake:0,hand:0,look:0,back:0}
    const unlock=()=>app.audio.start()
    addEventListener('keydown',e=>{
      if(e.metaKey||e.ctrlKey||e.altKey||!app.ready)return
      this.controller=false
      const code=e.code
      if(!(directions[code]||commands[code]||menuKeys.has(code)&&app.menu.page))return
      e.preventDefault()
      if(!e.repeat)unlock()
      if(app.menu.page){
        if(!e.repeat||code.startsWith('Arrow'))app.menu.key(code)
      }else if(directions[code]){
        this.keys.add(code)
      }else if(!e.repeat)app.action(commands[code])
    })
    addEventListener('keyup',e=>this.keys.delete(e.code))
    addEventListener('pointerdown',e=>{
      if(!app.ready)return
      this.controller=false
      unlock()
      const target=e.target.closest?.('[data-hold]')
      if(target&&!app.menu.page){
        e.preventDefault()
        target.setPointerCapture(e.pointerId)
        target.classList.add('pressed')
        this.touches.set(e.pointerId,target)
      }
    })
    const release=e=>{
      const t=this.touches.get(e.pointerId)
      if(!t)return
      this.touches.delete(e.pointerId)
      t.classList.remove('pressed')
    }
    for(const ev of ['pointerup','lostpointercapture','pointercancel'])addEventListener(ev,release)
    addEventListener('gamepaddisconnected',()=>{this.pad=null;this.pressed=[];this.feedback.attach(null)})
    addEventListener('blur',()=>this.clear())
    addEventListener('contextmenu',e=>{if(e.target.closest?.('#touch'))e.preventDefault()})
  }
  clear(){
    this.feedback.stop()
    this.keys.clear()
    for(const t of this.touches.values())t.classList.remove('pressed')
    this.touches.clear()
    this.values.turn=this.values.throttle=this.values.brake=this.values.hand=this.values.look=this.values.back=0
  }
  read(){
    const {app,values:v}=this
    v.turn=v.throttle=v.brake=v.hand=v.look=v.back=0
    const apply=type=>{
      if(type==='left')v.turn--
      else if(type==='right')v.turn++
      else if(type==='lookLeft')v.look--
      else if(type==='lookRight')v.look++
      else if(type)v[type]=1
    }
    let pad
    // A denied Gamepad API in an embedded browser must not block keys.
    if(this.readPads)try{pad=navigator.getGamepads?.()}catch{this.readPads=false}
    this.pad=null
    if(pad)for(const p of pad)if(p&&p.connected&&p.mapping==='standard'){
      this.pad=p
      const val=i=>p.buttons[i]?.value||0
      for(let i=0;i<padButtons.length;i++){
        const active=val(i)>.52
        if(active&&!this.pressed[i]){
          this.controller=true
          const code=app.menu.page==='photo'&&i===4?'KeyF':
            app.menu.page==='photo'&&i===5?'KeyG':
            app.prefs.gearbox&&!app.menu.page&&i===4?'KeyZ':
            app.prefs.gearbox&&!app.menu.page&&i===5?'KeyX':padButtons[i]
          if(!app.audio.ac)app.audio.start()
          if(code){
            if(app.menu.page)app.menu.key(code)
            else if(commands[code]&&i!==1)app.action(commands[code])
          }
        }
        this.pressed[i]=active
      }
      if(!app.menu.page){
        v.turn=deadZone(p.axes[0]||0)
        v.brake=deadZone(val(6));v.throttle=deadZone(val(7))
        v.hand=val(0)
        v.look=deadZone(p.axes[2]||0)
        v.back=(!app.prefs.gearbox&&val(5)>.49)||(p.axes[3]||0)>.69?1:0
        if(v.throttle||v.brake||v.hand||v.look||v.back||Math.abs(v.turn)>.12)this.controller=true
        if((v.throttle||v.brake)&&!app.audio.ac)app.audio.start()
      }
      break
    }
    this.feedback.attach(app.prefs.vibration&&this.controller&&!app.menu.page?this.pad:null)
    for(const code of this.keys)apply(directions[code])
    for(const target of this.touches.values())apply(target.dataset.hold)
    v.turn=clamp(v.turn,-1,1)
    v.look=clamp(v.look,-1,1)
    return v
  }
}
