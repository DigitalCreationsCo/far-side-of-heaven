import * as T from 'three'
import {binary} from './asset.js'
import {common} from './light.js'
import {TAU,heading,roadPoint,smooth} from './route.js'

// d, left offset, height over the road, type (0 gull, 1 eagle), group size.
// Each glider has its own phase and lift cycle, in a shared column of rising air.
const colonies=[
  [56,34,8.5,0,3],[835,48,8,0,2],[1990,36,13,0,2],[3050,56,11,0,3],
  [7704,43,9,0,2],[8688,33,10,0,2],[9074,57,15,0,4],[9390,38,12,0,3],
  [10106,44,12,0,2],[11516,39,14,0,2],[14265,65,21,1,1],[16858,52,15,1,1],
  [17586,49,12,1,2],[17922,69,11,1,1],[19768,52,17,1,2],[20724,63,12,0,2],
  [21048,41,11,0,3],[22593,48,14,0,2],[23644,57,9,0,3],[23926,54,13,0,2]
]
const {sin,cos,hypot,abs,atan}=Math
function model(buf,at){
  const view=new DataView(buf,at)
  const n=view.getUint32(0,true),m=view.getUint32(4,true)
  const joints=new T.Vector2(view.getFloat32(8,true),view.getFloat32(12,true))
  at+=16
  const mesh=new T.BufferGeometry()
  const data=new T.InterleavedBuffer(new Float32Array(buf,at,n*7),7)
  const pigment=new T.InterleavedBuffer(new Uint8Array(buf,at,n*28),28)
  mesh.setAttribute('position',new T.InterleavedBufferAttribute(data,3,0))
  mesh.setAttribute('normal',new T.InterleavedBufferAttribute(data,3,3))
  mesh.setAttribute('plumage',new T.InterleavedBufferAttribute(pigment,4,24))
  at+=n*28
  mesh.setIndex(new T.BufferAttribute(new Uint16Array(buf,at,m),1))
  mesh.computeBoundingSphere()
  return {mesh,joints,next:(at+m*2+3)&~3}
}
const vertexShader=/*glsl*/`
  uniform vec2 joint;
  attribute vec4 plumage;
  varying vec3 P,N,ink;
  void main(){
    mat3 basis=mat3(instanceMatrix);
    vec3 p=position,n=normal;
    // Two rotations about moving pivots, identical to the Blender pose keys.
    // Bottom row of the transform carries the shoulder and elbow angles.
    if(plumage.w>.5){
      vec2 angle=vec2(instanceMatrix[0].w,instanceMatrix[1].w);
      float side=p.x<0.?-1.:1.,r=abs(p.x),z=p.y-.024;
      vec2 spans=vec2(min(r,joint.y)-joint.x,max(0.,r-joint.y));
      vec2 c=cos(angle),s=sin(angle);
      float ca=r<joint.y?c.x:c.y,sa=r<joint.y?s.x:s.y;
      p.xy=vec2(side*(joint.x+dot(spans,c)-z*sa),.024+dot(spans,s)+z*ca);
      n.xy=mat2(ca,side*sa,-side*sa,ca)*n.xy;
    }
    P=basis*p+instanceMatrix[3].xyz;
    N=basis*n;
    ink=plumage.rgb*(1./255.);
    gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
  }
`
const fragmentShader=common+/*glsl*/`
  varying vec3 P,N,ink;
  void main(){
    vec3 n=normalize(N);
    if(!gl_FrontFacing)n=-n;
    float rim=pow(1.-abs(dot(n,normalize(cameraPosition-P))),4.);
    float d=dot(sun,n);
    vec3 fill=bounce*(.88+.27*n.y);
    vec3 col=ink*(fill+keyLight*(.105+.594*max(0.,d)+.171*max(0.,-d)));
    gl_FragColor=vec4(aerial(col+keyLight*rim*.057,P),1.);
  }
`
function wingMesh(type,u,{mesh,joints}){
  const material=new T.ShaderMaterial({
    uniforms:{...u,joint:{value:joints}},vertexShader,fragmentShader,side:T.DoubleSide
  })
  const birds=new T.InstancedMesh(mesh,material,12)
  birds.name=type?'Aquila reale':'Gabbiano'
  birds.layers.set(6)
  birds.renderOrder=22
  birds.frustumCulled=false
  birds.instanceMatrix.setUsage(T.DynamicDrawUsage)
  birds.count=0
  return birds
}
function flights(){
  const list=[]
  for(const [d,offset,height,t,count] of colonies){
    const a=heading(d),center=roadPoint(d,-offset,height)
    for(let i=0;i<count;i++){
      const sign=d%3===0?-1:1
      const w=sign*TAU/(t?16+i*1.71:11.37+i*.419+d%13*.14)
      list.push({d,t,center,w,phase:d*.175+i*1.87,height:i*2.35,
        c:cos(a),s:sin(a),rx:(t?24:13)+i*1.08,rz:(t?34:20)+i*1.47})
    }
  }
  return list
}

export async function loadWings(u){
  const response=await binary('./models/ali.bin')
  if(!response.ok)throw Error('Could not read the bird meshes')
  const buf=await response.arrayBuffer()
  if(new DataView(buf).getUint32(0,true)!==0x31494c41)throw Error('Unknown plumage data')
  const gull=model(buf,4),eagle=model(buf,gull.next)
  if(eagle.next!==buf.byteLength)throw Error('Inconsistent bird stream')
  const root=new T.Group(),birds=[wingMesh(0,u,gull),wingMesh(1,u,eagle)]
  root.name='Lago di Sera / On the wing'
  root.add(...birds)
  const paths=flights()
  const p=new T.Vector3(),back=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3()
  const matrix=new T.Matrix4()
  function update(d,time){
    birds[0].count=birds[1].count=0
    for(const f of paths){
      const diff=abs(d-f.d)
      if(diff>390)continue
      const {t,center,w,phase,c,s,rx,rz}=f
      const a=phase+time*w,v=sin(a),h=cos(a),x=rx*h,z=rz*v
      const wave=phase+time*(t?.433:.678)
      const lift=2.1*sin(wave)+.68*cos(2*a)
      const vy=2.1*(t?.433:.678)*cos(wave)-1.36*w*sin(2*a)
      p.set(center.x+c*x+s*z,center.y+f.height+lift,center.z+s*x-c*z)
      const vx=-rx*v*w,vz=rz*h*w
      back.set(-c*vx-s*vz,-vy,c*vz-s*vx).normalize()
      right.set(back.z,0,-back.x).normalize()
      // Centripetal acceleration projected onto the local right vector.
      const lateral=-(x*vz-z*vx)*w*w/hypot(vx,vz)
      right.applyAxisAngle(back,-atan(lateral/9.81)+.043*sin(wave))
      up.crossVectors(back,right)
      const scale=1-smooth(285,390,diff)
      matrix.makeBasis(right,up,back).multiplyScalar(scale).setPosition(p)
      const flap=(t?.31:.81)*smooth(.45,1.,sin(wave*.741+phase))
      const beat=time*(t?10.37:20.13)+phase*11.41
      matrix.elements[3]=.019+flap*(.131+.57*sin(beat))
      matrix.elements[7]=-.018+flap*(-.166+.586*sin(beat-.712))
      matrix.elements[15]=1
      const batch=birds[t]
      batch.setMatrixAt(batch.count++,matrix)
    }
    for(const batch of birds){
      batch.visible=batch.count>0
      if(batch.visible)batch.instanceMatrix.needsUpdate=true
    }
  }
  return {root,update}
}
