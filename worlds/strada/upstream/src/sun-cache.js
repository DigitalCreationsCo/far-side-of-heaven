import * as T from 'three'

// A CPU plan for the static shadow atlas. During a drive the light moves
// relatively rarely. Split a refresh over successive frames, publishing
// the light matrix and comparison texture only after both halves are valid.
// Camera cuts and photographs can always request one complete update.
export function sizeForLight(scale){
  return scale<.693?1280:scale<.835?1536:scale<.935?1792:2048
}
function shadowTarget(){
  const depth=new T.DepthTexture(2,2,T.UnsignedIntType)
  depth.compareFunction=T.LessEqualCompare
  depth.magFilter=depth.minFilter=T.LinearFilter
  return new T.WebGLRenderTarget(2,2,{
    depthTexture:depth,depthBuffer:true,format:T.RedFormat,
    generateMipmaps:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter
  })
}
export class SunCache{
  constructor(){
    this.maps=[shadowTarget(),shadowTarget()]
    this.write=0
    this.pending=false
    this.vp=new T.Matrix4()
    this.published=-1
  }
  begin(d,mark,scale,time,force,still){
    this.now=time
    const shift=Math.abs(d-mark)
    const target=this.maps[this.write]
    const width=this.resolution||sizeForLight(scale),height=width*5/8
    const reset=force||shift>26||width!==target.width&&this.pending||this.pending&&Math.abs(d-this.anchor)>4.4
    if(!reset&&!this.pending&&shift<=19.65)return null
    this.blend=!reset
    if(!this.pending||reset){
      this.pending=!reset&&!still
      this.anchor=d
      this.phase=time
      target.setSize(width,height)
      this.first=true
    }else{
      this.pending=false
      this.first=false
    }
    const divided=this.pending||!this.first
    target.scissorTest=divided
    target.scissor.set(this.first?0:width/2,0,divided?width/2:width,height)
    this.target=target
    return this
  }
  // A new atlas covers the same world with its edge moved about 20 m.
  // Retain the previous comparison texture for a brief overlap. Once it
  // is needed for writing, no shader may still refer to that allocation.
  advance(u,d,time,writing){
    const age=(time-this.published+2048)%2048
    const span=Math.abs(d-this.origin)
    const t=Math.min(1,Math.max(age/.205,(span-9)/9))
    const ended=writing||!this.active||t>=1
    u.shadeHistory.value=ended?0:1-t*t*(3-2*t)
    if(ended){
      this.active=false
      u.shadeLast.value=u.shadeDepth.value
    }
  }
  complete(u){
    if(this.pending)return false
    this.write=1-this.write
    this.active=!!this.blend&&this.published>=0&&!!u.shadeDepth.value&&
      u.shadePixel.value===1/this.target.width
    this.published=this.now
    this.origin=this.anchor
    u.shadeLast.value=this.active?u.shadeDepth.value:this.target.depthTexture
    u.shadeLastVP.value.copy(this.active?u.shadeVP.value:this.vp)
    u.shadeHistory.value=this.active?1:0
    u.shadePixel.value=1/this.target.width
    u.shadeDepth.value=this.target.depthTexture
    u.shadeVP.value.copy(this.vp)
    return true
  }
}
