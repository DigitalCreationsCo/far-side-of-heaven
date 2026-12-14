// The heavy, displaced foreground stone meshes never appear in a shadow
// or a mirror. Their main-view survey follows the car independently of
// the coarser streaming survey which runs every 5.5 m.
import {Frustum,Matrix4,Vector3} from 'three'
import {roadPoint} from './route.js'

const {abs,min,max,sqrt}=Math
const rangeStep=.96,planeStep=.18
const jitter=.006
const shapes=new WeakMap()

// Tabulate the furthest vertex along the six axes, twelve diagonals
// and eight cube corners. Both erosion endpoints and the buried origin
// are included. Every intermediate vertex lies inside this convex hull.
export function stoneBounds(geometry){
  let hull=shapes.get(geometry)
  if(hull)return hull
  const {position,erosion}=geometry.attributes
  const extent=new Float64Array(27)
  let radius2=0
  for(let i=0;i<position.count;i++){
    let x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    for(let end=0;end<(erosion?2:1);end++){
      if(end){x+=erosion.getX(i);y+=erosion.getY(i);z+=erosion.getZ(i)}
      radius2=max(radius2,x*x+y*y+z*z)
      let n=0
      for(let d=-1;d<=1;d++)for(let v=-1;v<=1;v++)for(let u=-1;u<=1;u++){
        const s=u*x+v*y+d*z
        if(s>extent[n])extent[n]=s
        n++
      }
    }
  }
  hull={extent,radius2}
  shapes.set(geometry,hull)
  return hull
}

// Decompose any local plane normal into a non-negative combination of
// one axis, one diagonal and one corner. Summing the three maxima is
// conservative even for a nonuniform scale, sloping bank or reflected bed.
export function stoneSupport(table,x,y,z){
  let a=abs(x),b=abs(y),c=abs(z)
  let i=x<0?-1:1,j=y<0?-3:3,k=z<0?-9:9,t
  if(a<b){t=a;a=b;b=t;t=i;i=j;j=t}
  if(b<c){t=b;b=c;c=t;t=j;j=k;k=t}
  if(a<b){t=a;a=b;b=t;t=i;i=j;j=t}
  return (a-b)*table[13+i]+(b-c)*table[13+i+j]+c*table[13+i+j+k]
}

export class StoneView{
  constructor(player){
    this.player=player
    this.matrix=new Matrix4()
    this.previous=new Frustum()
    this.latest=new Frustum()
    this.axis=new Vector3()
    this.eye=new Vector3()
    this.ready=false
    this.pad=rangeStep+.028
    this.radii=new Float64Array(6)
    this.clearances=new Float64Array(6)
  }
  begin(d,camera,all,changed){
    const player=this.player?.value
    this.active=!!(!all&&camera?.projectionMatrix&&camera?.matrixWorldInverse&&player)
    this.changed=changed||!this.ready
    if(!this.active){
      const refresh=this.ready||changed
      this.ready=false
      return refresh
    }
    const p=this.axis
    roadPoint(d,0,0,p)
    if(p.distanceToSquared(player)<81)p.copy(player)
    this.latest.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    if(!this.changed&&this.eye.distanceToSquared(p)<rangeStep*rangeStep){
      // A plane moving inward cannot uncover a previously excluded object.
      // Bound outward movement at the eye plus rotation over just the
      // instances excluded by that plane, including their farthest tips.
      let safe=true
      const extra=camera.position?max(0,.055+jitter*camera.position.distanceTo(this.eye)-this.reserve):0
      for(let j=0;j<6;j++){
        if(!this.radii[j])continue
        const a=this.previous.planes[j],b=this.latest.planes[j]
        const shift=b.distanceToPoint(this.eye)-a.distanceToPoint(this.eye)
        if(shift+extra+this.radii[j]*a.normal.distanceTo(b.normal)>this.clearances[j]){safe=false;break}
      }
      if(safe)return false
    }
    this.eye.copy(p)
    this.previous.copy(this.latest)
    this.reach=0
    this.radii.fill(0)
    this.clearances.fill(Infinity)
    // Projection jitter and eye displacement from the car's pivot.
    this.reserve=.055+jitter*(camera.position?camera.position.distanceTo(p):12)
    this.ready=true
    return true
  }
  visible(m,k,hull,span=0,stems=false){
    const x=m[k+12],y=m[k+13],z=m[k+14]
    let growth=1,radius=0,height=0
    for(let n=0;n<6;n++){
      const plane=this.previous.planes[n],a=plane.normal.x,b=plane.normal.y,c=plane.normal.z
      const gap=a*x+b*y+c*z+plane.constant
      if(gap>=-planeStep-this.reserve)continue
      const u=a*m[k]+b*m[k+1]+c*m[k+2]
      const v=a*m[k+4]+b*m[k+5]+c*m[k+6]
      const w=a*m[k+8]+b*m[k+9]+c*m[k+10]
      let support=hull?stoneSupport(hull.extent,u,v,w):abs(u)+abs(v)+abs(w)
      if(!radius){
        const dx=x-this.eye.x,dz=z-this.eye.z,dy=y-this.eye.y
        if(span){
          // Maximum possible shader growth before the next range update.
          const f=stems?.704:.644
          const t=min(1,max(0,(sqrt(dx*dx+dz*dz)-this.pad-f*span)/((1-f)*span)))
          growth=1-t*t*(3-2*t)
        }
        // Frobenius norm is an upper bound even on a sheared placement.
        const h2=m[k+4]**2+m[k+5]**2+m[k+6]**2
        const norm2=h2+m[k]**2+m[k+1]**2+m[k+2]**2+m[k+8]**2+m[k+9]**2+m[k+10]**2
        const size=sqrt(norm2*(hull?hull.radius2:3))
        if(stems)height=sqrt(h2)
        radius=sqrt(dx*dx+dy*dy+dz*dz)+growth*(size+(stems?.226+.124*height:0))
      }
      if(stems){
        // soil offset, gust along (1,.51), then the axis-to-up bias
        // used by Argine. Each term is also multiplied by growth.
        support+=.2001*abs(b)+.02255*abs(a+.51*c)+.062*abs(height*b-v)
      }
      const spare=-gap-support*growth-this.reserve-jitter*radius
      if(spare<=planeStep)continue
      this.clearances[n]=min(this.clearances[n],spare)
      this.radii[n]=max(this.radii[n],radius)
      this.reach=max(this.reach,radius)
      return false
    }
    return true
  }
}

// Reuse each buffer's single upload range. The depth mesh shares both
// attributes with its colour mesh, so each stream has one GPU upload.
export function streamRange(){
  return {matrices:{start:0,count:0},colors:{start:0,count:0}}
}
export function uploadStone(mesh,range){
  range.matrices.count=16*mesh.count
  range.colors.count=3*mesh.count
  mesh.instanceMatrix.updateRanges[0]=range.matrices
  mesh.instanceColor.updateRanges[0]=range.colors
  mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true
}
