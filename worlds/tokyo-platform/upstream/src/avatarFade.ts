import * as T from 'three'
import { NodeMaterial, QuadMesh, type WebGPURenderer } from 'three/webgpu'
import { texture, uniform, uv, vec4 } from 'three/tsl'

// Fade the completed image of the avatar as a unit. Changing opacity per
// material exposes the eyes through the hair and doubles up the outlines.
export function avatarFade(renderer:WebGPURenderer,camera:T.Camera,player:T.Group){
  const background=new T.RenderTarget(1,1,{depthBuffer:false})
  const amount=uniform(0)
  const material=new NodeMaterial()
  material.depthTest=material.depthWrite=false
  material.transparent=true
  material.blending=T.CustomBlending
  // Leave the depth stored in the film's alpha channel intact.
  material.blendSrcAlpha=T.ZeroFactor
  material.blendDstAlpha=T.OneFactor
  material.fragmentNode=vec4(texture(background.texture,uv()).rgb,amount)
  const overlay=new QuadMesh(material)
  const hidden:T.Object3D[]=[]

  return {
    background,
    drawPlayer(scene:T.Scene){
      // Reuse the station's color, depth and lighting without drawing
      // its geometry again. Only the VRM contributes new fragments.
      const clear=renderer.autoClear
      try{
        for(const child of scene.children){
          if(!child.visible || child===player || child instanceof T.Light)continue
          hidden.push(child)
          child.visible=false
        }
        renderer.autoClear=false
        renderer.render(scene,camera)
      }finally{
        renderer.autoClear=clear
        for(const child of hidden)child.visible=true
        hidden.length=0
      }
    },
    composite(opacity:number){
      amount.value=1-opacity
      const clear=renderer.autoClear
      renderer.autoClear=false
      try{overlay.render(renderer)}finally{renderer.autoClear=clear}
    }
  }
}
