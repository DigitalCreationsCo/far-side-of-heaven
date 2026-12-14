import * as T from 'three'

// Light travels at a much smaller scale inside the car. A single texel of
// the world atlas can be wider than a spoke. Use a second, body-relative
// comparison map for the column, hands, uprights and the top of the dash.
// No route-coordinate precision is lost, even on the last kilometre.
const bias=new T.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1)
const centre=new T.Vector3(0,.716,-.257)
export function cabinMapSize(shadow,photo){
  if(photo)return shadow>3090?2048:shadow>1792?1536:1024
  return shadow>=3640?1536:shadow>=2800?1280:shadow>=2000?1024:shadow>=1600?768:0
}

export const cabinSun=/*glsl*/`
  uniform mat4 cabinVP;
  uniform highp sampler2DShadow cabinShadow;
  uniform float cabinStep;
  float sunThroughTrim(vec3 p,vec3 n,float cosine){
    if(cabinStep<=0.)return 1.;
    vec3 receiver=p+n*(.00042+cabinStep*(2.62-1.964*cosine));
    vec3 t=(cabinVP*vec4(receiver,1.)).xyz;
    t.z-=.00023;
    vec2 spread=vec2(.787,.352)*cabinStep;
    vec2 crosswise=vec2(-spread.y,spread.x);
    float taps=textureLod(cabinShadow,t+vec3(spread,0.),0.)
              +textureLod(cabinShadow,t-vec3(spread,0.),0.)
              +textureLod(cabinShadow,t+vec3(crosswise,0.),0.)
              +textureLod(cabinShadow,t-vec3(crosswise,0.),0.);
    return .25*taps;
  }
`

export class CabinLight{
  constructor(units,shader,body,column,wheel,hands){
    this.u=units
    const depth=new T.DepthTexture(2,2,T.UnsignedIntType)
    depth.compareFunction=T.LessEqualCompare
    depth.magFilter=depth.minFilter=T.LinearFilter
    this.target=new T.WebGLRenderTarget(2,2,{
      depthTexture:depth,depthBuffer:true,format:T.RedFormat,generateMipmaps:false,
      minFilter:T.NearestFilter,magFilter:T.NearestFilter
    })
    this.scene=new T.Scene()
    this.scene.matrixWorldAutoUpdate=false
    const material=new T.ShaderMaterial({...shader,uniforms:units,colorWrite:false,side:T.DoubleSide})
    material.name='Compartment | sunlight'
    this.hosts=[body,wheel,hands]
    this.column=column
    for(const host of this.hosts){
      const o=new T.Mesh(host.geometry,material)
      o.matrixAutoUpdate=o.matrixWorldAutoUpdate=o.frustumCulled=false
      this.scene.add(o)
    }
    this.camera=new T.OrthographicCamera(-1.24,1.24,1.24,-1.24,.15,4.35)
    this.lastSun=new T.Vector3()
    this.local=new T.Vector3()
    this.lastAngle=0
    this.lastControls=new T.Vector4()
    this.active=false
  }
  update(r,shadow,photo=false,force=false,moving=false){
    const u=this.u,size=cabinMapSize(shadow,photo)
    if(!size||u.under.value>.977){
      u.cabinStep.value=0
      u.cabinShadow.value=u.shadeDepth.value
      this.active=false
      return
    }
    const dir=this.local.copy(u.sun.value).applyMatrix3(u.carInverse.value).normalize()
    const [body,wheel,hands]=this.hosts,objects=this.scene.children
    // Reuse the local light field while translating on a straight.
    // Relative positions, steering and the actual sunlight control updates.
    const delta=dir.distanceToSquared(this.lastSun)
    const gap=moving?.0064:size>1100?.0024:.0043
    const controls=u.controls.value
    if(!force&&this.active&&this.target.width===size&&body.geometry===objects[0].geometry&&
      delta<gap*gap&&hands.visible===objects[2].visible&&
      Math.abs(this.lastAngle-wheel.rotation.z)<(moving?.038:.026)&&
      Math.abs(controls.z-this.lastControls.z)+Math.abs(controls.w-this.lastControls.w)<.012&&
      Math.abs(controls.x-this.lastControls.x)+Math.abs(controls.y-this.lastControls.y)<.25)return
    this.active=true
    this.lastSun.copy(dir)
    this.lastAngle=wheel.rotation.z
    this.lastControls.copy(controls)
    const c=this.camera
    c.position.copy(centre).addScaledVector(dir,2.18)
    c.lookAt(centre)
    c.updateMatrixWorld()
    u.cabinVP.value.multiplyMatrices(bias,c.projectionMatrix).multiply(c.matrixWorldInverse)
    u.cabinStep.value=1/size
    this.target.setSize(size,size)
    for(let i=0;i<3;i++){
      const host=this.hosts[i],copy=objects[i]
      copy.geometry=host.geometry;copy.visible=host.visible
      copy.matrixWorld.copy(host.matrix)
      if(i)copy.matrixWorld.premultiply(this.column.matrix)
    }
    const prev=r.getRenderTarget()
    try{
      r.setRenderTarget(this.target)
      r.render(this.scene,c)
    }finally{r.setRenderTarget(prev)}
    u.cabinShadow.value=this.target.depthTexture
  }
}
