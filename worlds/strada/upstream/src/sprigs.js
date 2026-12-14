// Branchlets grow from an actual terminal socket on the detailed tree mesh.
// Their light-facing local frame is built once on load. One instance matrix
// carries its transform, warm/cold pigment ratio and branch phase.
import * as T from 'three'
import {common} from './light.js'
import {binary} from './asset.js'
import {spraySize} from './nature-lod.js'
import {roadPoint,heading} from './route.js'

const V=T.Vector3,Matrix=T.Matrix4
const limits=[130,109],stride=16

async function archive(){
  const data=await binary('./models/rami.bin')
  if(!data.ok)throw Error('Missing woodland geometry')
  const buf=await data.arrayBuffer(),b=new DataView(buf)
  if(b.getUint32(0,false)!==0x52414d31)throw Error('Invalid branch archive')
  let pos=4
  const mesh=broad=>{
    const n=b.getUint16(pos,true),tris=b.getUint16(pos+2,true)
    pos+=4
    const xyz=new Float32Array(n*3),norm=new Int8Array(n*3),vein=new Int8Array(n*2),ink=new Uint8Array(n*4)
    for(let i=0;i<n;i++,pos+=stride){
      for(let j=0;j<3;j++){
        xyz[i*3+j]=b.getInt16(pos+2*j,true)/16000
        norm[i*3+j]=b.getInt8(pos+6+j)
      }
      vein[i*2]=b.getInt8(pos+9)
      // Negative length distinguishes a fir needle in the shared material.
      vein[i*2+1]=b.getInt8(pos+10)*(broad?1:-1)
      for(let j=0;j<4;j++)ink[i*4+j]=b.getUint8(pos+11+j)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(xyz,3))
    g.setAttribute('normal',new T.BufferAttribute(norm,3,true))
    g.setAttribute('vein',new T.BufferAttribute(vein,2,true))
    g.setAttribute('pigment',new T.BufferAttribute(ink,4,true))
    g.setIndex(new T.BufferAttribute(new Uint16Array(buf,pos,tris*3),1))
    pos+=tris*6
    g.computeBoundingSphere()
    return g
  }
  const both=[mesh(true),mesh(false)]
  if(pos!==buf.byteLength)throw Error('Unexpected branch data')
  return both
}

export function shootsOn(g,id){
  const vertices=g.getAttribute('position'),detail=g.getAttribute('info')
  const point=i=>new V().fromBufferAttribute(vertices,i)
  const sockets=[]
  let k=0
  for(let i=0;i<vertices.count;i++){
    if(detail.getX(i)<1.9)continue
    // Card origins sit at a branch junction or on the tertiary fork.
    const size=spraySize(detail,i)
    const source=i
    if(detail.getW(i)>.001||detail.getW(i+size-1)<.64)throw Error('Incomplete tip')
    i+=size-1
    if(detail.getW(i)<.9)continue
    const root=point(source).lerp(point(source+1),.5)
    const tip=point(i-1).lerp(point(i),.5)
    const axis=tip.sub(root),L=axis.length()
    const n=k++
    if(L<.66||root.y>11.8||n%3===0)continue
    const rand=(n*3127+id*197)%157/157
    // Fork out of the flat plane. A drooping shoot should show even when
    // its parent's broad side is nearly parallel to the line of sight.
    const tangent=point(i).sub(point(i-1)).normalize()
    axis.normalize()
    const out=tangent.clone().cross(axis).normalize()
    out.multiplyScalar(rand>.5?1:-1)
    const z=axis.clone().multiplyScalar(-1).addScaledVector(out,-.714-.52*rand)
    z.y+=.21+.53*rand
    z.normalize()
    const x=new V(0,1,0).cross(z)
    if(x.lengthSq()<.0001)x.set(1,0,0)
    x.normalize().applyAxisAngle(z,rand*1.52-.76)
    const y=z.clone().cross(x).normalize()
    const scale=Math.min(1.169,.461*L+.357)*(.91+.214*rand)
    const local=new Matrix().makeBasis(x,y,z).scale(new V(scale,scale,scale)).setPosition(root)
    const radius=Math.hypot(root.x,root.z)
    const priority=.31*root.y+4.14*rand-.81*radius
    sockets.push({root,local,priority,phase:rand*6.28,source})
  }
  sockets.sort((a,b)=>a.priority-b.priority)
  return sockets.slice(0,id===4?33:id===3?71:57)
}

const order=(a,b)=>a.score-b.score
export async function loadSprigs(u,habitat){
  const geometry=await archive()
  const root=new T.Group()
  root.name='Rami • windward shoots'
  const mat=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:common+fragment,
    uniforms:{...u,shootRange:{value:1}},side:T.DoubleSide})
  const draw=geometry.map((g,i)=>{
    const mesh=new T.InstancedMesh(g,mat,limits[i])
    mesh.name=i?'Abete':'Acero'
    mesh.frustumCulled=false
    mesh.layers.set(7)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.renderOrder=3
    mesh.count=0
    root.add(mesh)
    return mesh
  })
  const sockets=habitat?.slice(0,5).map(shootsOn)
  const groups=[[],[]],origin=new V(),point=new V(),assembly=new Matrix()
  const pool=[],hosts=[]
  let last=-Infinity,density=1,omni=false
  function update(nature,all=false,force=false){
    if(!force&&nature.last===last&&density===nature.density&&omni===all)return
    last=nature.last;density=nature.density;omni=all
    const factor=Math.min(1,Math.max(.69,density)),reach=17.85*factor+6.65
    mat.uniforms.shootRange.value=factor
    const a=heading(last),fx=Math.sin(a),fz=-Math.cos(a)
    roadPoint(last,0,2.1,origin)
    groups[0].length=groups[1].length=0
    let used=0,stems=0
    for(let id=0;id<5;id++){
      // Every high detail tree has a corresponding middle-distance instance.
      // Reading that list keeps the branchlets in place through LOD changes.
      const m=nature.sets[18+id],transforms=m.instanceMatrix.array
      const color=m.instanceColor.array,list=groups[id<3?0:1]
      for(let j=0;j<m.total;j++){
        const at=j*16
        if(Math.hypot(transforms[at+12]-origin.x,transforms[at+14]-origin.z)>reach+9)continue
        const frame=hosts[stems]??=new Matrix()
        stems++
        frame.fromArray(transforms,at)
        const e=frame.elements
        e[3]=0;e[7]=0;e[11]=0;e[15]=1
        for(const tip of sockets[id]){
          point.copy(tip.root).applyMatrix4(frame).sub(origin)
          const ds=point.lengthSq()
          if(ds>reach*reach||(!all&&point.x*fx+point.z*fz< -12))continue
          const v=pool[used]??={}
          used++
          v.frame=frame;v.tip=tip;v.color=color;v.offset=j*3
          v.score=Math.sqrt(ds)+tip.priority*.591+Math.max(0,point.y)*.481
          list.push(v)
        }
      }
    }
    const budget=Math.floor(factor*factor*167)
    let available=budget
    for(let i=0;i<2;i++){
      const m=draw[i],list=groups[i]
      const slots=i?available:available-Math.min(groups[1].length,Math.round(budget*.44))
      if(list.length>slots||list.length>limits[i])list.sort(order)
      m.count=Math.min(limits[i],slots,list.length)
      available-=m.count
      m.visible=!!m.count
      if(m.visible){
        const buffer=m.instanceMatrix
        const limited=list.length>m.count
        const reach=limited?list[m.count-1].score:Infinity
        for(let j=0;j<m.count;j++){
          const {frame,tip,color,offset,score}=list[j]
          assembly.multiplyMatrices(frame,tip.local)
          const shape=assembly.elements
          // The last ranks shrink into the parent spray. This avoids branches
          // snapping in at full length when a dense grove fills the pool.
          const gain=Math.min(1,.125+Math.max(0,reach-score)*.316)
          if(gain<1)for(let k=0;k<12;k++)shape[k]*=gain
          shape[3]=tip.phase
          shape[7]=color[offset]
          shape[11]=color[offset+1]
          shape[15]=color[offset+2]
          assembly.toArray(buffer.array,16*j)
        }
        buffer.clearUpdateRanges()
        buffer.addUpdateRange(0,16*m.count)
        buffer.needsUpdate=true
      }
    }
  }
  return {root,draw,sockets,update}
}

const vertex=/*glsl*/`
attribute vec2 vein;
attribute vec4 pigment;
uniform vec3 playerPos;
uniform float clock,shootRange;
varying vec3 P,N,base;
varying vec2 vUV;
void main(){
  vec3 start=instanceMatrix[3].xyz;
  float dist=length(start.xz-playerPos.xz);
  float phase=instanceMatrix[0].w;
  float growth=1.-smoothstep(10.24,17.8,dist/shootRange);
  if(growth<.009){
    gl_Position=vec4(3.,3.,3.,1.);
    return;
  }
  vec3 p=position*growth;
  vec3 delta=mat3(instanceMatrix)*p;
  float wind=sin(dot(start.xz,vec2(.651,.159))+clock*1.35);
  wind+=.5*sin(start.z*.13-clock*2.83);
  float blade=sin(phase+clock*3.47+position.z*5.15);
  float flex=.024*wind*max(0.,-p.z);
  delta.x+=flex;
  delta.z+=.51*flex;
  delta.y+=.0105*blade*pigment.a*growth;
  N=normalize(mat3(instanceMatrix)*(normal+vec3(.041,.062,.047)*blade*pigment.a));
  P=delta+start;
  base=pigment.rgb*vec3(instanceMatrix[1].w,instanceMatrix[2].w,instanceMatrix[3].w);
  vUV=vein;
  vec3 eyeRelative=mat3(viewMatrix)*((start-cameraPosition)+delta);
  gl_Position=projectionMatrix*vec4(eyeRelative,1.);
}`
const fragment=/*glsl*/`
varying vec3 P,N,base;
varying vec2 vUV;
uniform float damp;
void main(){
  vec3 v=normalize(cameraPosition-P);
  vec3 n=normalize(N);
  float facing=dot(n,v);
  float side=facing*inversesqrt(facing*facing+.025);
  float light=surfaceLight(P,vec3(0.,.77,0.)+n*.211);
  float incidence=dot(n,sun)*side;
  float front=max(0.,incidence),back=max(0.,-incidence);
  float rim=sunShaft(-v);
  float lamina=smoothstep(.0,.11,abs(vUV.y));
  // Fade fine venation under minification before it turns into aliasing.
  float x=abs(vUV.x),w=max(.016,fwidth(vUV.x));
  float midrib=sat(.5+(.021-x)/w)*min(1.,.042/w);
  float pitch=4.75*vUV.y-.74*x;
  float branching=(1.-smoothstep(.018,.089,abs(fract(pitch)-.5)))*
    (1.-smoothstep(.12,.49,fwidth(pitch)))*(1.-x);
  float veins=step(0.,vUV.y)*lamina*(.184*midrib+.092*branching);
  vec3 c=base*(.953+.065*n.y*side+veins);
  vec3 sky=bounce*(.741+.156*n.y*side+.091*light);
  float direct=.174+front*.68+back*(.323+.536*rim)*lamina;
  float glint=pow(abs(dot(n,safeNorm(sun+v))),32.)*front;
  c*=sky+keyLight*(direct*light);
  c+=keyLight*(glint*light*lamina*(.083+.175*damp));
  gl_FragColor=vec4(aerial(c,P),1.);
}`
