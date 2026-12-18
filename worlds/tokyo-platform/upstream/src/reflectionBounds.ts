import * as T from 'three'
import { trackLevel, puddleLevel, ripples } from './waterline'

// Rectangles covering every possible reflecting surface. Read the actual
// puddle mask once, including a texel guard for bilinear interpolation.
export function reflectionBounds(bank:T.DataTexture) {
  const channels:T.Box3[]=[],pools:T.Box3[]=[]
  const bounds=(x:number,z:number,x1:number,z1:number,y:number)=>
    new T.Box3(new T.Vector3(x,y,z),new T.Vector3(x1,y,z1))
  for(let z=-177;z<177;z+=3){
    const edge=z>=54||z< -54?0:4.25
    channels.push(bounds(-8.35,z,-edge,z+3,trackLevel),bounds(edge,z,8.35,z+3,trackLevel))
  }
  channels.push(bounds(-.96,-19.5,.96,-12,trackLevel))
  const {width:w,height:h,data}=bank.image
  if(!data)throw Error('水たまりのマスクを読み込めません')
  for(let y=0;y<h;y+=48)for(let x=0;x<w;x+=w/2){
    let a=w,b=-1
    for(let j=y;j<Math.min(h,y+48);j++)for(let i=x;i<x+w/2;i++){
      if(data[j*w+i]<123)continue
      if(i<a)a=i
      if(i>b)b=i
    }
    if(a<=b)pools.push(bounds((a-1)/w*8.5-4.25,(y-1)/h*108-54,
      (b+2)/w*8.5-4.25,(y+49)/h*108-54,puddleLevel))
  }
  const frustum=new T.Frustum()
  const clip=new T.Matrix4()
  const corner=new T.Vector3()
  const smooth=T.MathUtils.smoothstep
  // The reflection pass uses exactly the original projection and texel
  // grid. Only trim pixels guaranteed to be outside the reflected footprint.
  return (camera:T.Camera,rt:T.RenderTarget,level:number,time:number)=>{
    const flooded=level===trackLevel
    camera.updateMatrixWorld()
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(clip,T.WebGPUCoordinateSystem,camera.reversedDepth)
    const e=clip.elements
    const fx=camera.projectionMatrix.elements[0],fy=camera.projectionMatrix.elements[5]
    const minW=1/Math.hypot(1,1/fx,1/fy)
    let left=1,right=-1,top=-1,bottom=1
    for(const box of flooded?channels:pools){
      if(!frustum.intersectsBox(box))continue
      const dist=box.distanceToPoint(camera.position)
      // Reflection direction moves by at most twice the wave slope. Include
      // canopy drops and the full displacement of any nearby footfall.
      let slope=(flooded?1:.33)*.093*Math.SQRT1_2+.023*1.44
      if(!flooded)for(const s of ripples){
        if(time-s.z>=1.68)continue
        corner.set(s.x,level,s.y)
        slope+=.13*1.44*Math.exp(-6*Math.max(0,box.distanceToPoint(corner)-1.52))
      }
      const delta=2*slope*(1-.83*smooth(dist,6,25))
      const margin=delta/Math.max(minW-delta,.001)
      const dx=margin*Math.hypot(fx,1),dy=margin*Math.hypot(fy,1)
      for(let j=0;j<4;j++){
        const x=j&1?box.min.x:box.max.x,z=j&2?box.min.z:box.max.z
        const w=e[3]*x+e[7]*level+e[11]*z+e[15]
        if(w<=0){left=bottom=-1;right=top=1;break}
        const u=(e[0]*x+e[4]*level+e[8]*z+e[12])/w
        const v=(e[1]*x+e[5]*level+e[9]*z+e[13])/w
        left=Math.min(left,u-dx);right=Math.max(right,u+dx)
        bottom=Math.min(bottom,v-dy);top=Math.max(top,v+dy)
      }
      if(left<=-1&&right>=1&&top>=1&&bottom<=-1)break
    }
    if(right<=left||top<=bottom)return false
    const x=Math.max(0,Math.floor((left+1)*rt.width*.5)-2)
    const y=Math.max(0,Math.floor((1-top)*rt.height*.5)-2)
    const x1=Math.min(rt.width,Math.ceil((right+1)*rt.width*.5)+2)
    const y1=Math.min(rt.height,Math.ceil((1-bottom)*rt.height*.5)+2)
    rt.scissor.set(x,y,x1-x,y1-y)
    rt.scissorTest=true
    return true
  }
}
