import * as T from 'three'
import {Motor} from './motor.js'
import {grade,bank,heading,roadPoint,smooth} from './route.js'

// Draw a faint silver rival from the lightweight Blender mesh. A depth
// pre-pass keeps double sided panels, wheels and trim from stacking up a
// dozen translucent layers. No light, collision, reflection or shadow passes.
const vertex=/*glsl*/`
  attribute vec2 finish;
  varying vec3 n,v;
  varying vec2 coat;
  void main(){
    vec4 p=modelViewMatrix*vec4(position,1.);
    n=normalMatrix*normal;
    v=-p.xyz;
    coat=finish;
    gl_Position=projectionMatrix*p;
  }
`
const fragment=/*glsl*/`
  uniform float power,braking;
  varying vec3 n,v;
  varying vec2 coat;
  void main(){
    vec3 N=normalize(n),E=normalize(v);
    float edge=pow(1.-clamp(abs(dot(N,E)),0.,1.),2.);
    int m=int(coat.x+.5);
    float light=dot(N,vec3(-.5,.803,.299))*.38+.58;
    vec3 tint=vec3(.69,.864,.945);
    if(m==1||m==2||m==3||m==6||m==14)tint*=.287;
    vec3 c=tint*(.19+light)*(.54+.46*coat.y/255.);
    c+=edge*vec3(.56,.72,.92);
    if(m==9||m==8)c=vec3(1.,.31,.119)*(.87+braking*.83);
    if(m==10)c=vec3(.92,.983,1.);
    gl_FragColor=vec4(c,power*(.51+.43*edge));
  }
`
export class Rival{
  constructor(scene,models){
    this.scene=scene
    this.models=models
    this.uniforms={power:{value:0},braking:{value:0}}
  }
  create(id){
    if(this.car){
      this.car.removeFromParent()
      this.depth.dispose();this.overlay.dispose()
    }
    const car=this.car=new Motor(this.models[id],{},'',0)
    car.name='Trial • rival'
    const params={vertexShader:vertex,fragmentShader:fragment,uniforms:this.uniforms,side:T.DoubleSide}
    const depth=this.depth=new T.ShaderMaterial({...params,colorWrite:false})
    const overlay=this.overlay=new T.ShaderMaterial({...params,depthWrite:false,depthFunc:T.EqualDepth,
      blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
      blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})
    car.material.dispose()
    car.renderOrder=92
    for(const mesh of [car.shell,...car.rims]){
      mesh.material=depth
      const skin=new T.Mesh(mesh.geometry,overlay)
      mesh.renderOrder=92
      skin.renderOrder=93
      mesh.add(skin)
    }
    car.traverse(o=>o.layers.set(7))
    this.scene.add(car)
  }
  update(s,orbit,rear=false){
    const t=s.rival
    const gap=t?(rear?s.d-t.d:t.d-s.d):-500
    const visible=t&&s.racing&&!s.finished&&!t.cut&&!t.ended&&!orbit&&gap>3.1&&gap<192
    if(!visible){if(this.car)this.car.visible=false;return}
    if(this.car?.data.id!==t.id)this.create(t.id)
    const car=this.car
    car.visible=true
    this.uniforms.power.value=smooth(3.1,7.6,gap)*(1-smooth(112,192,gap))
    this.uniforms.braking.value=t.brake
    roadPoint(t.d,t.l,.009-.00117*t.l*t.l,car.position)
    car.rotation.set(Math.atan(grade(t.d)),-heading(t.d)-t.yaw,Math.atan(bank(t.d)),'YXZ')
    car.pose(t.d/car.data.radius,t.steer,t.pitch,t.roll,t.heave,t.brake,0,0,t.d/car.data.frontRadius)
  }
}
