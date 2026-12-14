import * as T from 'three'
import {advance,ballistic,release} from './debris.js'
import {pointVelocity} from './crash-bodies.js'
import {clamp,smooth} from './route.js'

const {min,max,abs}=Math
const up=new T.Vector3(0,1,0),aft=new T.Vector3(0,0,1),pitch=new T.Vector3(1,0,0)
const q=new T.Quaternion()
const templates=new WeakMap()
export const MAX_PARTS=4

// Sample the outermost points along the six faces, twelve edges, eight
// corners and intermediate directions. The solver needs only these points,
// not every rivet, letter and engraved star on a registration plate.
function silhouette(xyz){
  const indices=new Set()
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)for(let k=-2;k<=2;k++){
    if(max(abs(i),abs(j),abs(k))!==2)continue
    let best=-Infinity,at=-1
    for(let n=0;n<xyz.length;n+=3){
      const d=i*xyz[n]+j*xyz[n+1]+k*xyz[n+2]
      if(d>best){best=d;at=n}
    }
    indices.add(at)
  }
  const points=new Float32Array(indices.size*3)
  let n=0
  for(const i of indices){
    points[n++]=xyz[i];points[n++]=xyz[i+1];points[n++]=xyz[i+2]
  }
  return points
}

// Copy only the detached triangles. Rebase around their own centre of
// mass so rotation and contact response are independent of vehicle origin.
// The plate uses its thin axis as Y, so it can settle flat on the tarmac.
function template(part,source){
  let out=templates.get(part)
  if(out)return out
  const {start,end,center,triangles,side}=part
  const position=source.rest.slice(3*start,3*end)
  const normal=source.normal.slice(3*start,3*end)
  const finish=source.ids.slice(2*start,2*end)
  const index=new Uint16Array(triangles.length*3)
  for(let i=0;i<position.length;i+=3){
    position[i]-=center.x
    position[i+1]-=center.y
    position[i+2]-=center.z
    if(!side){
      const z=position[i+2],nz=normal[i+2]
      position[i+2]=-position[i+1];position[i+1]=z
      normal[i+2]=-normal[i+1];normal[i+1]=nz
    }
  }
  for(let i=0;i<triangles.length;i++){
    const j=triangles[i]
    for(let k=0;k<3;k++)index[3*i+k]=source.idx[j+k]-start
  }
  out={position,normal,finish,index,contour:silhouette(position)}
  templates.set(part,out)
  return out
}

function drawable(shape,car){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(shape.position,3))
  g.setAttribute('normal',new T.BufferAttribute(shape.normal,3,true))
  g.setAttribute('finish',new T.BufferAttribute(shape.finish,2))
  g.setIndex(new T.BufferAttribute(shape.index,1))
  g.computeBoundingSphere()
  const {uniforms,defines,side,vertexShader,fragmentShader}=car.material
  // Reuse the compiled, undamaged car shader and environment. Freeze its
  // paint so a traffic pool reassignment cannot recolour a fallen mirror.
  const snapshot={...uniforms,paintRGB:{value:uniforms.paintRGB.value.clone()},
    wheelAlignment:{value:new T.Vector4(0,0,0,0)},
    coachFinish:{value:new T.Vector4(0,0,0,car.data.id)}}
  const material=new T.ShaderMaterial({uniforms:snapshot,defines:{...defines},side,vertexShader,fragmentShader})
  const mesh=new T.Mesh(g,material)
  mesh.layers.set(4)
  return mesh
}

function remove(piece){
  const mesh=piece.mesh
  mesh.removeFromParent()
  mesh.geometry.dispose()
  mesh.material.dispose()
}

export class ReleasedParts{
  constructor(root){
    this.root=root
    this.active=[]
  }
  clear(){
    for(const piece of this.active)remove(piece)
    this.active.length=0
  }
  shed(entry,panel,state,hit,f,rails,wet,glance){
    const {part,origin,angle}=entry
    const car=panel.car
    const shape=template(part,panel.source)
    const mesh=drawable(shape,car)
    const {side,half}=part
    mesh.name=side?(side<0?'Detached left mirror':'Detached right mirror'):'Detached number plate'
    const p={...ballistic(),mesh,contour:shape.contour,part,glance,
      chip:{at:new T.Vector3(),normal:new T.Vector3(),tangent:new T.Vector3(),left:side?1:3,power:0,ready:.058},
      q:new T.Quaternion(),axis:new T.Vector3(),life:side?5.39:5.86,age:0,
      width:half.x,length:side?half.z:half.y,thickness:side?half.y:half.z,
      gravity:9.81,drag:side?.346:.559,elastic:side?.385:.224,
      friction:(side?.57:.42)*(1-.26*wet),finish:side?.282:.521}
    car.shell.updateWorldMatrix(true,false)
    const world=car.shell.matrixWorld
    p.p.copy(origin).applyMatrix4(world)
    p.q.setFromRotationMatrix(world)
    p.q.multiply(q.setFromAxisAngle(side?up:aft,angle))
    if(!side)p.q.multiply(q.setFromAxisAngle(pitch,Math.PI*.5))
    const speed=hit.speed??state.vel??state.speed??0
    const post=pointVelocity(car,state,origin.x,origin.z,undefined,origin.y)
    const pre=pointVelocity(car,state,origin.x,origin.z,speed,origin.y)
    // Keep most of the car's momentum but account for the component
    // of a sliding strike absorbed by the severed mounting.
    const impact=smooth(3,26,f.load)
    const impulse=new T.Vector3(f.nz,0,-f.nx).transformDirection(world)
    const outward=new T.Vector3(side,.094,side?0:1).transformDirection(world)
    p.v.lerpVectors(post,pre,side?.611:.36)
      .addScaledVector(impulse,clamp(f.slip*.197,-10.8,10.8))
      .addScaledVector(outward,(side?.92:.52)+2.82*impact)
    p.v.y+=(side?1.06:.71)+1.93*impact
    // An eccentric load about the last fastener sets the tumble axis.
    p.axis.set(side?-.37:.68,side*(f.slip>0?1:-1),side?.561:Math.sign(f.px)||1).normalize()
    p.spin=(side?10.4:5.47)+impact*(side?18.4:9.18)
    p.ground.rails=rails
    release(p,state.d)
    if(this.active.length>=MAX_PARTS)remove(this.active.shift())
    this.active.push(p)
    this.root.add(mesh)
    mesh.position.copy(p.p);mesh.quaternion.copy(p.q)
  }
  step(dt,field){
    let n=0
    for(const p of this.active){
      p.age+=dt
      advance(p,dt,field)
      if(p.age>=p.life){remove(p);continue}
      const fade=1-smooth(.911,1,p.age/p.life)
      p.mesh.scale.setScalar(fade)
      p.mesh.quaternion.copy(p.q)
      p.mesh.position.copy(p.p)
      if(p.settled&&fade<1)p.mesh.position.addScaledVector(p.ground.up,-(p.clearance-.0013)*(1-fade))
      this.active[n++]=p
    }
    this.active.length=n
  }
  shadows(buffer,offset){
    for(const p of this.active){
      const {ground:g}=p
      if(!g.road||g.drop||g.h>.63)continue
      const fade=p.mesh.scale.x
      const radius=(p.reach*1.63+g.h*.45)*fade
      offset=g.fill(buffer,offset,radius,radius,0,(1-smooth(.041,.63,g.h))*.845*fade)
    }
    return offset
  }
}
