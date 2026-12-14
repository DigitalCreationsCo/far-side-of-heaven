import * as T from 'three'
import {prepareSkin,updateSkin,clearSkin} from './crash-skin.js'
import {alignHub} from './wishbone.js'
import {LampDamage,lampFragment,lampProbes} from './dent-lamps.js'
import {GlassDamage,glassFragment,prepareGlass} from './damage-glass.js'
import {LensDamage,prepareLenses} from './damage-lenses.js'
import {TrimDamage,trimVertex,prepareTrim} from './damage-trim.js'
import {DentSolver,contactFrame,MASK_SIZE,wearPixels,prepareDentSource} from './damage-core.js'
import * as WorkerModule from './damage-worker.js?worker&inline'

export {contactFrame}
export function makeWearMap(texels=wearPixels()){
  const n=MASK_SIZE
  const map=new T.DataTexture(texels,n,n,T.RGBAFormat)
  map.name='Scored lacquer and safety glass'
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

const damageVertex=/*glsl*/`
  attribute vec4 crease;
  attribute vec3 restPoint,restNormal;
  attribute float paneId;
  uniform vec4 foldWave,foldAxis;
  varying float vPane;
  varying vec4 vCrease;
`
const damageFragment=/*glsl*/`
  varying vec4 vCrease;
  uniform sampler2D abrasionMap;
  uniform vec4 heatSpot,hotScar;
  ${lampFragment}
  ${glassFragment}
  vec3 markedSurface(vec3 c){
    float wear=clamp(vCrease.x,0.,1.);
    float crush=clamp(vCrease.y,0.,1.);
    vec2 uvMark=vCrease.zw/max(.001,wear);
    vec4 mark=texture2D(abrasionMap,uvMark);
    float m=floor(vFinish.x+.5);
    float entered=smoothstep(.04,.67,wear);
    vec4 patchiness=texture2D(fields,uvMark*1.76);
    float stressed=smoothstep(.33,.887,crush)*smoothstep(.16,.55,wear)*(.43+.61*patchiness.g);
    float kink=smoothstep(.711,.971,crush);
    float glass=float(m==1. || (m>=7. && m<=10.));
    float dry=clamp(.133*wear+.397*stressed+.113*kink,0.,.736);
    c=mix(c,vec3(.053,.046,.039)+.049*patchiness.a,dry*(1.-.8*glass));
    float edge=smoothstep(.11,.77,wear*1.27+.536*(mark.a-.437));
    float score=clamp(1.16-.74*crush,.44,1.);
    float scar=mark.r*edge*entered*score;
    float steel=mark.g*edge*entered*score;
    float facing=abs(dot(safeNorm(vNormal),safeNorm(cameraPosition-vWorld)));
    vec3 vein=(vec3(.446,.461,.474)+vec3(.352,.363,.348)*mark.a)*(.64+.36*facing);
    vec3 paint=mix(c,vec3(.022,.018,.02),scar*.93);
    paint=mix(paint,vein,steel*(.563+.312*wear));
    float chip=smoothstep(.771,1.02,patchiness.b+.171*crush+.19*(mark.a-.5))*entered;
    // Exposed primer rims the torn steel. Deeply folded paint loses
    // lacquer in islands rather than darkening the entire end uniformly.
    float fleck=smoothstep(.629,.86,mark.a+.37*chip+.13*crush);
    paint=mix(paint,vec3(.083,.074,.068),min(.68,chip*.91));
    paint=mix(paint,vein*.81,chip*fleck*.789);
    // Only the measured strain peaks split the coating. Lacquer lifts
    // along the fold, showing a narrow glint at a torn edge, darker
    // primer around it and occasional fresh metal in the exposed patch.
    float peel=.601*mark.a+.292*patchiness.g+.143*mark.r+.329*kink;
    float lifted=smoothstep(.642,.829,peel)*kink;
    float cut=(1.-smoothstep(.016,.069,abs(peel-.741)))*kink;
    float raw=smoothstep(.821,.961,peel+.124*patchiness.r);
    vec3 split=mix(vec3(.029,.026,.031)+.063*patchiness.a,vein*.779,raw);
    paint=mix(paint,split,lifted*.937);
    paint=mix(paint,vein,cut*(.468+.293*facing));
    // Crisp sheared lacquer follows the solver's tangential strain.
    // The thin light edge is primer. Compressed recesses catch less sky.
    float splitLine=abs(peel-.733)+.0075*(patchiness.b-.5);
    float tear=(1.-smoothstep(.012,.068,splitLine))*smoothstep(.629,.831,crush)*entered;
    float lip=(1.-smoothstep(.001,.024,abs(splitLine-.06)))*kink*entered;
    paint*=1.-.21*stressed-.147*kink;
    paint=mix(paint,vec3(.033,.023,.022),tear*.932);
    paint=mix(paint,vein,lip*.684);
    c=mix(paint,c,glass);
    if(hotScar.w>0.){
      vec3 delta=(vLocal-hotScar.xyz)*vec3(.858,1.14,.968);
      float soot=(1.-smoothstep(.176,1.019,length(delta)+.346*(patchiness.g-.5)))*hotScar.w;
      c=mix(c,vec3(.021,.017,.016)+.042*mark.a,soot*(.633+.245*chip)*(1.-.37*cut));
    }
    if(heatSpot.w>0.){
      vec3 lampRay=heatSpot.xyz-vWorld;
      float power=heatSpot.w/(.76+dot(lampRay,lampRay));
      float toward=max(0.,dot(safeNorm(vNormal),safeNorm(lampRay)));
      c+=vec3(1.,.361,.082)*power*(.039+.229*toward)*(1.-.365*stressed);
    }
    return c;
  }
`
// The warm-up proxies and later traffic panels use the same shader text.
// Reuse those strings, including their cached hashes, without retaining
// materials, live vehicle uniforms or any renderer resources.
const programs=new Map()
function damageShaders(source){
  const cached=programs.get(source.fragmentShader)
  if(cached&&cached.vertex===source.vertexShader)return cached
  const replaceMain=(src)=>src.replace(/void\s+main\s*\(\s*\)\s*\{/,'void cleanBody(){')
  const pair={
    vertex:source.vertexShader,
    vertexShader:damageVertex+replaceMain(source.vertexShader)+trimVertex+`
      void main(){
        cleanBody();vCrease=crease;vLocal=restPoint;vPane=paneId;
        if(trimFault>.5)hingeTrim();
        // The impact reaches the outer skin before its supporting members.
        // A brief compression and elastic rebound settle exactly on the
        // solver's permanent shape. Keep earlier, distant dents still.
        if(foldWave.w>0.){
          vec3 delta=restPoint-foldWave.xyz;
          float depth=dot(foldAxis.xy,delta.xz);
          float u=dot(vec2(foldAxis.y,-foldAxis.x),delta.xz)*foldAxis.w;
          float q=length(vec3(u,delta.y*1.34,depth*.716));
          float t=clamp(1.17*foldAxis.z-.121*q,0.,1.);
          float response=foldWave.w*(1.-smoothstep(.701,1.558,q));
          float retain=.964*(1.-smoothstep(.0,.458,t))*response;
          float rebound=.084*sin((t-.235)*9.334)*smoothstep(.236,.423,t)*(1.-smoothstep(.44,.996,t));
          // Delay the highlight, fractured paint and surface displacement
          // together. The end state stays identical to the CPU deformation.
          vFace=mix(vFace,restNormal,retain);
          vNormal=mat3(modelMatrix)*vFace;
          vCrease.xy*=1.-retain;
          vec3 offset=(position-restPoint)*(rebound*response-retain);
          vWorld+=mat3(modelMatrix)*offset;
          gl_Position+=projectionMatrix*(modelViewMatrix*vec4(offset,0.));
        }
      }
    `,
    // Both the warm-up proxy and the deformed body own only the sprung
    // shell. Wheels and calipers continue using their original material.
    fragmentShader:'#define COACH_SKIN 1\n'+replaceMain(source.fragmentShader)+damageFragment+`
      void main(){
        cleanBody();
        if(lampFault>.5)damagedOptics(gl_FragColor);
        if(vCrease.x>.001||heatSpot.w>.001||hotScar.w>.001)gl_FragColor.rgb=markedSurface(gl_FragColor.rgb);
        if(brokenGlass>.5&&vPane>.5)gl_FragColor.rgb=brokenPane(gl_FragColor.rgb);
      }
    `
  }
  if(programs.size<6)programs.set(source.fragmentShader,pair)
  return pair
}
function damageMaterial(source,map,heat,panel){
  const {vertexShader,fragmentShader}=damageShaders(source)
  return new T.ShaderMaterial({
    name:'Crumpled coachwork',defines:{...source.defines},side:source.side,
    uniforms:{...source.uniforms,...panel.uniforms,abrasionMap:{value:map},heatSpot:{value:heat}},
    vertexShader,fragmentShader
  })
}

// Compile only. The damage attributes and uniforms are populated by the
// solver when a car is actually struck, never uploaded by these proxies.
// Keep a reference during repairs so the next impact can reuse the program.
export function impactPrograms(cars,fx){
  return cars.filter(car=>car?.shell).map(car=>{
    const material=damageMaterial(car.shell.material,fx.wear,fx.heat,{uniforms:{}})
    const proxy=new T.Mesh(car.shell.geometry,material)
    proxy.visible=false
    return proxy
  })
}

function sourceOf(data,body=data.body){
  const {position,normal,finish}=body.attributes
  return {rest:position.array,normal:normal.array,ids:finish.array,
    idx:body.index.array,scale:normal.normalized?32767:1,
    front:data.front,rear:data.rear,variant:data.variant??data.id}
}

// Populate only immutable model lookups. A garage car or parked traffic
// instance never gets a damage clone, a dent or a physics event here.
function prepareBody(source,worker){
  prepareGlass(source)
  lampProbes(source)
  if(!worker){
    prepareLenses(source)
    prepareSkin(source.rest)
    prepareDentSource(source)
    if(source.rest.length>60000)prepareTrim(source)
  }
}

// Worker ownership and epochs stay here so a panel can be repaired, swapped
// or recycled by the traffic pool while an earlier collision is in flight.
export class DamageJobs {
  constructor(){
    this.panels=new Map()
    this.serial=0
    this.ticket=0
    this.models=new Map()
    this.preparing=new Map()
    this.waiters=[]
    this.worker=null
    if(typeof Worker==='function'&&typeof window==='object'){
      try{
        const Factory=WorkerModule.default
        this.worker=new Factory()
        this.worker.onmessage=({data})=>this.receive(data)
        this.worker.onerror=()=>this.fallback()
        this.worker.onmessageerror=()=>this.fallback()
      }catch{this.worker=null}
    }
    this.ready=!this.worker
    this.map=makeWearMap(this.worker?new Uint8Array(MASK_SIZE*MASK_SIZE*4):undefined)
  }
  idle(){
    if(this.ready&&this.empty())return Promise.resolve()
    return new Promise(resolve=>this.waiters.push(resolve))
  }
  prepareBodies(models){
    for(const data of models){
      if(!data?.body)continue
      const source=sourceOf(data)
      prepareBody(source,this.worker)
      // Three player meshes and six LODs. A replacement or user-built
      // mesh beyond this limit follows the normal per-actor transfer.
      if(!this.worker||this.models.has(source.rest)||this.models.size>=9)continue
      const key=this.models.size+1
      this.models.set(source.rest,{key,source})
      this.preparing.set(key,source)
      try{this.worker.postMessage({prepare:key,source})}
      catch{this.fallback()}
    }
  }
  empty(){
    if(this.preparing.size)return false
    for(const panel of this.panels.values())if(panel.queued.length)return false
    return true
  }
  notify(){
    if(!this.waiters.length||!this.ready||!this.empty())return
    for(const resolve of this.waiters)resolve()
    this.waiters.length=0
  }
  activate(panel){
    if(!this.worker||panel.disposed||panel.id!==0)return
    const id=++this.serial
    panel.id=id
    this.panels.set(id,panel)
    const source=panel.source
    const model=this.models.get(source.rest)
    const shared=model&&model.source.idx===source.idx&&model.source.ids===source.ids&&
      model.source.normal===source.normal&&model.source.variant===source.variant&&
      model.source.front===source.front&&model.source.rear===source.rear&&model.source.scale===source.scale
    try{this.worker.postMessage(shared?{id,modelKey:model.key}:{id,source,survey:panel.trim.needsSurvey})}
    catch{this.fallback()}
  }
  release(panel){
    if(panel.id===0)return
    const id=panel.id
    this.panels.delete(id)
    panel.id=0
    panel.queued.length=0
    try{this.worker?.postMessage({id})}
    catch{this.fallback()}
    this.notify()
  }
  submit(panel,frame){
    this.activate(panel)
    if(!this.worker){panel.applyLocal(frame);return}
    frame.ticket=++this.ticket
    panel.queued.push(frame)
    try{this.worker.postMessage({id:panel.id,frame})}
    catch{this.fallback()}
  }
  receive(data){
    if(!this.worker)return
    if(data.missing){
      this.fallback()
      return
    }
    if(data.pixels){
      this.map.image.data=data.pixels
      this.map.needsUpdate=true
      this.ready=true
    }else if(data.prepared){
      const source=this.preparing.get(data.prepared)
      if(!source)return
      this.preparing.delete(data.prepared)
      prepareSkin(source.rest,data.skin)
      prepareTrim(source,data.components)
      prepareLenses(source,data.lenses)
    }else if(data.components){
      // Separate from the FIFO deformation queue. A release or swap may
      // already have retired this worker epoch before the survey arrived.
      this.panels.get(data.id)?.trim.remember(data.components)
    }else{
      const panel=this.panels.get(data.id)
      if(!panel?.queued.length)return
      // An epoch protects another car or a fresh repair. A ticket also
      // protects two consecutive hits on the same unrepaired shell.
      if(data.ticket!=null&&data.ticket!==panel.queued[0].ticket){
        if(data.ticket>panel.queued[0].ticket)this.fallback()
        return
      }
      if(data.position&&(data.position.length!==panel.source.rest.length||
        data.normal?.length!==panel.source.normal.length||data.crease?.length!==panel.source.rest.length/3*4)){
        this.fallback()
        return
      }
      const frame=panel.queued.shift()
      if(data.position)panel.commit(data,frame)
    }
    this.notify()
  }
  fallback(){
    this.worker?.terminate()
    this.worker=null
    this.models.clear()
    this.preparing.clear()
    if(!this.ready){
      this.map.image.data=wearPixels()
      this.map.needsUpdate=true
      this.ready=true
    }
    for(const panel of this.panels.values()){
      panel.id=0
      // Avoid rebuilding every unused garage model during a worker failure.
      // Its reference data can be prepared on demand the next time it loads.
      if(panel.queued.length||panel.car&&!panel.car.data.lite)prepareBody(panel.source,null)
      for(const f of panel.queued)panel.applyLocal(f)
      panel.queued.length=0
    }
    this.panels.clear()
    this.notify()
  }
  dispose(){
    this.worker?.terminate()
    this.worker=null
    this.models.clear()
    this.preparing.clear()
    for(const panel of this.panels.values()){
      panel.id=0
      panel.queued.length=0
    }
    this.panels.clear()
    this.ready=true
    this.notify()
    this.map.dispose()
  }
}

// Several worker replies can arrive before a frame. Keep earlier pending
// ranges, including full repairs, until Three has actually consumed them.
function markUpload(attr,ranges){
  const pending=attr.updateRanges
  if(!ranges?.length||pending.length+ranges.length/2>8){
    attr.clearUpdateRanges()
    attr.addUpdateRange(0,attr.array.length)
  }else if(!pending.length||pending[0].count!==attr.array.length){
    const stride=attr.itemSize
    for(let i=0;i<ranges.length;i+=2)attr.addUpdateRange(ranges[i]*stride,ranges[i+1]*stride)
  }
  attr.needsUpdate=true
}

// Store accumulated plastic strain in the local coordinates of this vehicle.
// Instances never write to the source geometry shared by the garage or traffic.
export class PanelDamage {
  constructor(car,map,heat,jobs=null){
    this.car=car
    this.pristine=car.shell.geometry
    this.original=car.shell.material
    this.geometry=this.pristine.clone()
    this.lamps=new LampDamage()
    this.lamps.sync(car)
    const {position}=this.pristine.attributes
    this.source=sourceOf(car.data,this.pristine)
    if(jobs&&!car.data.lite)prepareBody(this.source,jobs.worker)
    this.glass=new GlassDamage(this.source)
    this.trim=new TrimDamage(this.geometry,this.source)
    this.lenses=new LensDamage(this.geometry,this.source)
    this.hotScar=new T.Vector4(0,0,0,0)
    this.wave=new T.Vector4(0,0,0,0)
    this.axis=new T.Vector4(0,0,0,0)
    this.uniforms={...this.lamps.uniforms,...this.glass.uniforms,...this.trim.uniforms,hotScar:{value:this.hotScar},
      foldWave:{value:this.wave},foldAxis:{value:this.axis}}
    this.material=damageMaterial(this.original,map,heat,this)
    // Bind the undeformed coordinates separately so paint and fine surface
    // patterns stay attached to their panel as the solver moves each vertex.
    this.geometry.setAttribute('restPoint',new T.BufferAttribute(this.source.rest,3))
    this.geometry.setAttribute('restNormal',new T.BufferAttribute(this.source.normal,3))
    this.geometry.setAttribute('paneId',new T.BufferAttribute(this.glass.table.label,1))
    this.geometry.setAttribute('crease',new T.BufferAttribute(new Float32Array(position.count*4),4))
    for(const key of ['position','normal','crease'])this.geometry.attributes[key].setUsage(T.DynamicDrawUsage)
    this.car.shell.geometry=this.geometry
    this.car.shell.material=this.material
    // Let the cockpit use the exterior's actual glass and mirror mounts.
    // A pooled Motor receives this reference only for the current actor.
    this.car.panelDamage=this
    this.id=0
    this.events=0
    this.queued=[]
    this.local=null
    this.hubs=null
    this.parkedHubs=null
    this.disposed=false
    this.jobs=jobs
    jobs?.activate(this)
  }
  // The chase camera may draw a subset of the pristine index buffer only
  // while all physical and electrical damage is absent, including pending
  // worker operations which could change that geometry before the next draw.
  get damaged(){
    return !!(this.events||this.queued.length||this.hubs||this.parkedHubs||this.local||
      this.lamps.active||this.lenses.open||this.trim.active||this.glass.active||this.hotScar.w>0)
  }
  detach(){
    if(!this.car)return
    if(this.car.panelDamage===this)this.car.panelDamage=null
    this.wave.w=0
    this.parkedHubs=this.hubs?.map(({load,retreat})=>({load,retreat}))??null
    this.realign()
    if(this.car.shell.geometry===this.geometry){
      this.lamps.detach(this.car)
      this.car.shell.geometry=this.pristine
      this.car.shell.material=this.original
    }
    // Geometry belongs to the traffic identity. A worker snapshot arriving
    // while parked may update it, never the Motor now driven by someone else.
    this.car=null
    this.original=null
  }
  attach(car){
    if(this.disposed||this.car||car.shell.geometry!==this.pristine)return false
    this.car=car
    car.panelDamage=this
    this.original=car.shell.material
    const {abrasionMap,heatSpot}=this.material.uniforms
    this.material.uniforms={...this.original.uniforms,...this.uniforms,abrasionMap,heatSpot}
    this.lamps.sync(car)
    this.material.needsUpdate=true
    car.shell.geometry=this.geometry
    car.shell.material=this.material
    if(this.parkedHubs){
      this.captureHubs()
      for(let i=0;i<this.hubs.length;i++){
        const hub=this.hubs[i]
        Object.assign(hub,this.parkedHubs[i])
        if(hub.load)this.bendHub(hub)
      }
      this.parkedHubs=null
      car.updateCalipers?.()
    }
    return true
  }
  repair(){
    if(this.disposed||!this.damaged)return
    this.lamps.repair()
    this.lamps.sync(this.car)
    this.lenses.repair(!!this.trim.detached)
    this.trim.repair()
    this.glass.repair()
    this.hotScar.set(0,0,0,0)
    this.wave.w=0
    this.parkedHubs=null
    this.jobs?.release(this)
    this.realign()
    this.local=null
    const attrs=this.geometry.attributes
    for(const key of ['position','normal']){
      attrs[key].array.set(this.pristine.attributes[key].array)
      markUpload(attrs[key])
    }
    attrs.crease.array.fill(0)
    markUpload(attrs.crease)
    this.geometry.boundingSphere.copy(this.pristine.boundingSphere)
    clearSkin(this.geometry)
    this.events=0
  }
  dispose(){
    if(this.disposed)return
    this.disposed=true
    this.jobs?.release(this)
    this.detach()
    this.parkedHubs=null
    clearSkin(this.geometry)
    this.geometry.dispose()
    this.material.dispose()
  }
  strike(hit,fresh=true){
    const f=contactFrame(hit)
    if(!fresh)f.settled=true
    if(this.disposed||!this.car)return f
    if(this.lamps.strike(f,this.source))this.lamps.sync(this.car)
    const lenses=this.lenses.strike(f,this.lamps)
    const trim=this.trim.strike(f)
    const glass=this.glass.strike(f,this.source)
    if(f.dv>7.8)this.bendSuspension(f)
    if(this.jobs)this.jobs.submit(this,f)
    else this.applyLocal(f)
    // The worker needs only the scalar contact. Mesh and material records
    // remain on the main thread and are released once per broken mount.
    return trim||glass||lenses?{...f,trim,glass,lenses}:f
  }
  captureHubs(){
    this.hubs=this.car.rims.map(wheel=>{
      const {arm}=wheel.userData,base=wheel.position.clone()
      if(arm){base.x=arm.x;base.z=arm.z}
      return {wheel,base,roll:arm?.camber??wheel.rotation.z,order:wheel.rotation.order,load:0,retreat:0}
    })
  }
  bendHub({base,wheel,roll,load,retreat,drop=0}){
    const side=Math.sign(base.x)
    wheel.position.copy(base)
    wheel.userData.hubShift=.013*load-drop
    wheel.position.y=(wheel.userData.radius??base.y)+(wheel.userData.rideOffset||0)+wheel.userData.hubShift
    wheel.rotation.order='YZX'
    alignHub(wheel,base.x-side*.047*load,base.z+retreat,roll+side*.203*load)
    wheel.updateMatrixWorld()
  }
  bendSuspension(f){
    if(!this.car.rims?.length)return
    // Wheel movement is local to the struck corner. Keep steer and rolling
    // speed under Motor.pose(), with permanent camber outside the spin axis.
    if(!this.hubs)this.captureHubs()
    const energy=T.MathUtils.smoothstep(f.dv,7.8,25)
    for(const hub of this.hubs){
      const {base}=hub
      const a=(base.x-f.px)/1.21,b=(base.z-f.pz)/(1.31-.29*Math.abs(f.nx))
      const near=1-T.MathUtils.smoothstep(a*a+b*b,.196,1.43)
      const bend=near*energy
      if(bend<.012)continue
      hub.load=Math.min(1,hub.load+bend)
      hub.retreat=T.MathUtils.clamp(hub.retreat-f.nz*bend*.098,-.11,.11)
      this.bendHub(hub)
    }
    this.car.updateCalipers?.()
  }
  pressure(state){
    // A pinched tyre lowers the spindle and widens the loaded contact.
    // The existing tyre deformer then flattens only the rubber, leaving
    // the forged rim, disc and fixed caliper at their original diameter.
    const car=this.car
    if(!car?.updateFlex||!state.tyreDamage)return
    if(!this.deflated&&!state.tyreDamage.some(x=>x>.435))return
    if(!this.hubs)this.captureHubs()
    this.tyreRide=state.ride
    // Rebuild load-dependent values before applying the extra deflection.
    // Photo/paused updates and repair must never accumulate uniform drift.
    car.updateFlex(state.ride)
    const {tyreGround,tyrePatch,tyreSpindle,tyreProfile}=car.material.uniforms
    const limit=[.018,.015,.022][car.data.id]??.016
    this.deflated=false
    let moved=false
    for(let i=0;i<4;i++){
      const damage=state.tyreDamage[i]||0
      const pressure=state.ride?.wheels?.[i]?.pressure
      // The casing is hurt before all the air has escaped. Use the same
      // progressive leak as the tyre solver. A sidewall rupture can arrive
      // one tick before the next pressure sample on the ride.
      const flat=Number.isFinite(pressure)?
        Math.max(1-pressure,T.MathUtils.smoothstep(damage,.773,.975)):
        T.MathUtils.smoothstep(damage,.435,.966)
      const drop=damage>.435?limit*T.MathUtils.clamp(flat,0,1):0
      const hub=this.hubs[(i+2)%4]
      if(drop!==(hub.drop||0)){
        hub.drop=drop
        const {wheel}=hub,{userData}=wheel
        userData.hubShift=.013*hub.load-drop
        userData.pressureDrop=drop
        wheel.position.y=userData.radius+userData.rideOffset+userData.hubShift
        wheel.updateMatrixWorld()
        moved=true
      }
      if(!drop)continue
      this.deflated=true
      tyrePatch.value[i]+=drop*(i<2?tyreProfile.value[2]:1)
      tyreGround.value[i]-=drop
      tyreSpindle.value[i]-=drop
    }
    if(moved)car.updateCalipers?.()
  }
  realign(){
    if(!this.hubs)return
    for(const {wheel,base,roll,order} of this.hubs){
      wheel.position.copy(base)
      wheel.userData.hubShift=0
      wheel.userData.pressureDrop=0
      wheel.position.y=(wheel.userData.radius??base.y)+(wheel.userData.rideOffset||0)
      wheel.rotation.order=order
      alignHub(wheel,base.x,base.z,roll)
      wheel.updateMatrixWorld()
    }
    this.hubs=null
    if(this.deflated)this.car.updateFlex?.(this.tyreRide)
    this.deflated=false
    this.tyreRide=null
    this.car.updateCalipers?.()
  }
  applyLocal(frame){
    if(!this.local){
      const {position,normal,crease}=this.geometry.attributes
      this.local=new DentSolver(this.source,{position:position.array,normal:normal.array,crease:crease.array},this.events)
    }
    if(this.local.strike(frame))this.commit(this.local,frame)
  }
  advance(dt){
    if(!this.wave.w||dt<=0)return
    this.axis.z=Math.min(1,this.axis.z+dt/this.duration)
    if(this.axis.z===1)this.wave.w=0
  }
  commit(result,frame){
    const ranges=result.takeUploadRanges?result.takeUploadRanges():result.ranges
    for(const key of ['position','normal','crease']){
      const attr=this.geometry.attributes[key]
      attr.array=result[key]
      markUpload(attr,ranges)
    }
    this.events++
    this.trim.update()
    if(this.car&&!frame?.settled&&frame?.crush>.049){
      const {px,py,pz,nx,nz,w,severity,crush}=frame
      const pulse=T.MathUtils.smoothstep(crush,.049,.374)*(this.events===1?1:.481)
      if(!this.wave.w||pulse>=this.wave.w*(1-this.axis.z)){
        this.wave.set(px,py,pz,pulse)
        this.axis.set(nx,nz,0,1/w)
        this.duration=.108+.083*severity
      }
    }
    if((frame?.crush??.1)>.04||this.events>1)updateSkin(this.geometry,this.source.rest,result.position)
    // A lip can move outside the original bounds. One conservative sphere
    // avoids a full bounds pass on every graze.
    this.geometry.boundingSphere.radius=this.pristine.boundingSphere.radius+.32
  }
}
