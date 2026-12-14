// A disjoint query is optional. Read completed queries a few frames later.
// Avoid drawing any conclusions from the first throttle, a camera cut or
// a slow upload. No readPixels, sync wait or renderer-identification list.
import {resolutionDelta} from './pacing.js'

const {min,max,sqrt,round}=Math
const limit=(v,a,b)=>min(b,max(a,v))
export function resolutionPlan(profile,width,height,dpr,rate=60){
  const area=min(max(4,width*height*dpr*dpr),profile.pixels)
  const maxScale=profile.scale||1
  // Keep the dynamic range on small windows and 2x displays. A 4K monitor
  // need not start a drive by shading four times the pixels of a HD screen.
  const floor=min(maxScale,limit(sqrt(530000/area),.31,.69))
  const initial=min(maxScale,limit(sqrt((60/(rate||60))*(profile.density>1.3?905000:1170000)/area),floor,1.02))
  return {floor,initial,maxScale}
}

export function nextScale(current,plan,window,target=60,gpuMs=0){
  const {floor,maxScale}=plan
  if(window.seconds<.59)return current
  let next=current
  // Leave room for compositing, the HUD and busy corners. Slow JS or OS
  // contention alone shouldn't send a powerful GPU to its resolution floor.
  const budget=1000/(target||60)
  if(gpuMs>0){
    const ratio=gpuMs/budget
    const cadence=window.steady/(window.seconds*(target||60))
    if(ratio>1.003||ratio>.889&&cadence<.952){
      next=current*limit(sqrt(.80/ratio),.675,.92)
    }else if(ratio<.689&&cadence>.972){
      next=current*limit(sqrt(.755/ratio),1.065,1.25)
    }
  }else next+=resolutionDelta(window,target)
  // Very small oscillations are harder on the eyes than a steady image.
  if(Math.abs(next-current)<.032)return current
  return limit(round(next*40)/40,floor,maxScale)
}

export class WorkTimer {
  constructor(gl){
    this.gl=gl
    this.ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
    this.tick=0
    this.epoch=0
    this.samples=[]
    this.queue=[]
  }
  reset(){
    this.samples.length=0
    this.tick=0
    this.epoch++
  }
  cost(){
    const a=this.samples
    if(a.length<3)return 0
    a.sort((x,y)=>x-y)
    // The median ignores an occasional cache rebuild but includes the
    // regular cost of both alternating reflections in expectation.
    const n=a.length
    const result=(a[n>>1]+a[(n-1)>>1])*.5
    a.length=0
    return result
  }
  begin(){
    const {gl,ext,queue}=this
    if(!ext||++this.tick<4||this.tick%5!==0)return false
    let stale=false
    while(queue.length&&gl.getQueryParameter(queue[0].query,gl.QUERY_RESULT_AVAILABLE)){
      const {query,epoch}=queue.shift()
      if(gl.getParameter(ext.GPU_DISJOINT_EXT)){
        this.reset()
        stale=true
      }
      if(!stale&&epoch===this.epoch){
        const ms=gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6
        if(ms>.02&&ms<220)this.samples.push(ms)
        if(this.samples.length>23)this.samples.shift()
      }
      gl.deleteQuery(query)
    }
    if(queue.length>=4||gl.isContextLost())return false
    const query=gl.createQuery()
    if(!query)return false
    gl.beginQuery(ext.TIME_ELAPSED_EXT,query)
    queue.push({query,epoch:this.epoch})
    return true
  }
  end(){this.gl.endQuery(this.ext.TIME_ELAPSED_EXT)}
}
