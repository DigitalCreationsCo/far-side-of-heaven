import * as T from 'three'
import { box, paint, random, rod } from './parts'

export const roofGaps = [
  [1,-44,-32], [1,-25,-15], [1,-12,10.8], [1,14,24], [1,29,45],
  [-1,-39,-33], [-1,-30,-21], [-1,-8,6], [-1,9,16], [-1,23,36], [-1,42,50],
]

function missing(x:number,z:number) {
  return roofGaps.some(([side,from,to])=>side*x>0 && z>from && z<to)
}

// Keep the portal frames. Sheets disappear in contiguous bays while the
// surviving edge sheets tear away in strips and the fixtures below them sag.
export function damageRoof(root:T.Group) {
  const rng=random(823)
  const iron=paint(0x594433,.81,.41)
  const cable=paint(0x272420,.82,.07)
  const rust=paint(0x914626,.8,.32)
  for(const mesh of [...root.children]){
    if(!(mesh instanceof T.Mesh))continue
    const {x,y,z}=mesh.position
    if(y<3.12||y>4.36||Math.abs(x)>4.24) continue
    const s=mesh.scale
    if(y>4.1 && mesh.geometry.type==='BoxGeometry' && s.x>4.19 && s.y<.06){
      if(missing(x,z)||rng()<.19){
        mesh.visible=false
      }else if(rng()<.31){
        mesh.rotation.x=(rng()-.5)*.36
        mesh.position.y+=.045
      }
    }
    const side=Math.sign(x)
    // The exposed purlin survives even where the gutter tore away.
    const broken= Math.abs(x)>4.1 || Math.abs(Math.abs(x)-2.24)<.001
    if(broken&&s.z>90 && mesh.geometry.type==='BoxGeometry'){
      mesh.visible=false
      for(let k=-49;k<50;k+=2){
        if(missing(x,k))continue
        box(root,mesh.material,x,y,k,s.x,s.y,1.998)
      }
    }
    // Fixture rods, sockets and tubes are individual pieces in the source.
    if(Math.abs(x)>2.77&&Math.abs(x)<3.15&&y<3.76 && s.z<5 && s.y<3){
      const span=Math.floor(z/4)*4+2
      if(missing(x,span)||Math.sin(span*19+side*63)>.35)mesh.visible=false
    }
    if(y>3.94 && s.x>4 && s.z<.06 && missing(x,z) && rng()<.89)mesh.visible=false
  }
  for(const [side,from,to] of roofGaps){
    const start=side*3.27
    const span=to-from
    for(let j=0;j<5;j++){
      const z=from+.15+rng()*.8
      const x=side*(.7+j*.72)
      const drop=.24+rng()*.89
      const angle=.36+rng()*.89
      const h=drop/Math.sin(angle)
      const edge=z+h*Math.cos(angle)
      box(root,j===3?rust:iron,x,4.01-drop/2,(z+edge)/2,.45+rng()*.23,.031,h,angle,0,side*.053)
      for(let i=-2;i<=2;i++)
        rod(root,iron,x+i*.102,4.032,z,x+i*.102,4.032-drop,edge,.016,5)
    }
    // A tilted twin tube hangs by different lengths of conduit.
    const mid=from+span*.56
    const angle=side*(.16+rng()*.3)
    const fixture=new T.Group()
    fixture.position.set(side*2.96,3.03,mid)
    fixture.rotation.x=angle
    fixture.rotation.y=side*.22
    root.add(fixture)
    box(fixture,iron,0,0,0,.19,.085,2.51)
    rod(fixture,paint(0xaeab95,.72),-.055,-.065,-1.206,-.055,-.065,1.206,.022)
    for(const s of [-1,1]){
      const p=new T.Vector3(0,.025,s*1.12).applyEuler(fixture.rotation).add(fixture.position)
      rod(root,cable,p.x,p.y,p.z,start,4.067,p.z+.18,.014)
      box(fixture,rust,0,-.051,1.218*s,.19,.089,.046)
    }
    for(let k=0;k<4;k++){
      const length=1.53+rng()*(span*.63)
      const z=from+.35+rng()*(span-length-.4)
      const x=(k<2?4.078:1.3)*side
      const sag=.46+rng()*(k<2?2.09:.72)
      const points=Array.from({length:8},(_,i)=>{
        const t=i/7
        return new T.Vector3(x+.35*Math.sin(t*3.1+k)*4*t*(1-t), (k<2?4.06:3.31)-sag*t*(1-t)*4,z+length*t)
      })
      root.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),14,.009+.009*rng(),5),cable))
    }
  }
}
