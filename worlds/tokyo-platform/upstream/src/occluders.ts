import * as T from 'three'
import { MeshBasicNodeMaterial } from 'three/webgpu'

// Prime early Z in the existing scene pass with one position-only draw.
// Copy actual triangles, never boxes: gaps in the roof, rails and gates matter.
export function stationOccluders(root:T.Group){
  const positions:number[]=[]
  const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3()
  for(const mesh of root.children){
    if(!(mesh instanceof T.Mesh) || mesh instanceof T.InstancedMesh || !mesh.visible)continue
    const m=mesh.material
    if(m.side!==T.FrontSide || m.transparent || !m.depthWrite || m.alphaTest ||
       m.polygonOffset || m.positionNode || m.userData.organic)continue
    const g=mesh.geometry as T.BufferGeometry
    if(!g.index)continue
    const p=g.attributes.position.array, ix=g.index.array
    for(let i=0;i<ix.length;i+=3){
      const j=ix[i]*3, k=ix[i+1]*3, l=ix[i+2]*3
      a.fromArray(p,j)
      // Small details and distant buildings cost more to submit than they save.
      if(Math.abs(a.x)>16 || Math.abs(a.z)>80)continue
      b.fromArray(p,k).sub(a)
      c.fromArray(p,l).sub(a)
      if(b.cross(c).lengthSq()<.01)continue // area < 0.05 m²
      positions.push(a.x,a.y,a.z,p[k],p[k+1],p[k+2],p[l],p[l+1],p[l+2])
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  const depth=new T.Mesh(geometry,new MeshBasicNodeMaterial({fog:false,colorWrite:false}))
  depth.renderOrder=-10
  depth.matrixAutoUpdate=false
  depth.visible=false
  return depth
}
