import * as T from 'three'
import { random } from './parts'
import { roofGaps } from './roofDecay'

// Folded, two-sided leaves drift in through the open bays. Each has a
// different descent rate, with a common gust passing down the platform.
export function windfall(root:T.Group) {
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute([
    0,0,-.051, -.015,.003,-.023, .015,.004,-.023,
    -.021,.009,.004, 0,0,.004, .021,.008,.004,
    -.013,.01,.026, .012,.008,.026, 0,.018,.042
  ],3))
  shape.setIndex([0,1,4,0,4,2,1,3,4,2,4,5,3,6,4,4,7,5,6,8,4,4,8,7])
  shape.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.79})
  mat.userData={organic:true,finish:'windfall'}
  const rand=random(7884)
  const seeds=roofGaps.flatMap(([side,from,to])=>
    Array.from({length:Math.ceil((to-from)*1.37)},()=>({
      x:side*(2.58+1.29*rand()),z:from+.5+(to-from-1)*rand(),
      phase:rand(),speed:.056+rand()*.116,span:.82+rand()*2.67,size:.38+rand()*.57
    })))
  const mesh=new T.InstancedMesh(shape,mat,seeds.length)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled=false
  mesh.receiveShadow=true
  const colors=[0x927733,0x899022,0xaa5b17,0x5e771d,0xb4903a].map(h=>new T.Color(h))
  seeds.forEach((_,i)=>mesh.setColorAt(i,colors[i%colors.length]))
  root.add(mesh)
  const leaf=new T.Object3D()
  return (time:number)=>{
    seeds.forEach(({x,z,phase,speed,span,size},i)=>{
      const u=(phase+speed*time)%1
      const a=u*37+phase*100
      const gust=Math.sin(1.48*time+z*.21)
      leaf.position.set(x-Math.sign(x)*span*u+.35*Math.cos(a*.76)+gust*.34,
        (1-u)*5.2-.16+.11*Math.cos(a*1.29),z+.5*Math.sin(a*.81)-.76*u)
      leaf.rotation.set(a*1.22,.58*a,Math.sin(a)*1.37+gust)
      leaf.scale.setScalar(size)
      leaf.updateMatrix()
      mesh.setMatrixAt(i,leaf.matrix)
    })
    mesh.instanceMatrix.needsUpdate=true
  }
}
