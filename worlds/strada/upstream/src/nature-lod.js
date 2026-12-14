import * as T from 'three'

// Compound terminal shoots are individual four-corner branches. Tiny
// independent rotations are authored in Passo.blend. Keep their attachment
// points, pigment and axis identical for the hero and middle distances.
export function relaxSprays(g){
  // The archive uses a uniform 32-bit file format. Tree draw indices can
  // share a half-width buffer, including the denser articulated forks.
  if(g.attributes.position.count<65536&&g.index.array.BYTES_PER_ELEMENT===4){
    g.setIndex(new T.BufferAttribute(new Uint16Array(g.index.array),1))
  }
}

// The distal pair of a fork flexes with .713 (secondary) or 1.0 (leader).
// Older portable saves carry a six-point spray with a .54 intermediate rib.
export const spraySize=(info,start)=>info.getW(start+2)>.64?4:6

// Keep the tighter bends of the upper leader where each fork attaches.
// The birch has a second bend immediately below the crown.
const oakSpine=[0,3,7,12,15,18,21,24,25,27,29]
const birchSpine=[0,3,7,12,15,18,21,24,26,28,29]

export function crownMesh(source){
  const {position:p,uv,info}=source.attributes
  const indices=[]
  let cards=0
  for(let i=0;i<p.count;){
    if(info.getX(i)>1.5){
      const size=spraySize(info,i),end=i+size-2
      const x=(p.getX(i)+p.getX(i+1))*.5
      const z=(p.getZ(i)+p.getZ(i+1))*.5
      // Only fine secondaries behind the upper crown are hidden. Keep the
      // entire outer silhouette and the low shoots framing a driver's view.
      if(info.getW(end)>.9||p.getY(i)<6.31||x*x+z*z>20.7){
        indices.push(i,i+1,end+1,end+1,end,i)
        cards++
      }
      i+=size
      continue
    }
    const start=i
    // A duplicated u=0/1 seam marks each ring. Shade is constant along
    // the branch and v is accumulated arc length, including the root flare.
    let width=1
    while(start+width<p.count&&uv.getX(start+width)>0&&info.getX(start+width)<1.5)width++
    const shade=info.getZ(start)
    let count=0
    do{
      i+=width;count++
    }while(i<p.count&&info.getX(i)<1.5&&uv.getX(i)===0&&info.getZ(i)===shade&&uv.getY(i)>uv.getY(i-width))
    const sides=width-1
    if(count<2||sides<3)throw Error('Missing branch rings')
    const trunk=sides>=10
    if(!trunk&&(p.getY(start)<1||count<3))continue
    if(sides===4){
      // A low secondary fork is only a few pixels wide here. Keep the
      // wood connecting it to the trunk as a taper, using the widest
      // vertical pair of existing ring corners.
      if(p.getY(start)>7.66)continue
      const h=k=>Math.abs(p.getY(start+k)-p.getY(start+k+2))
      const a=start+(h(0)>h(1)?0:1),b=a+(count-1)*width
      indices.push(a,b,b+2,a,b+2,a+2)
      continue
    }
    const cuts=trunk?6:3
    const shell=(from,to)=>{
      const offset=start+from*width
      const next=start+to*width
      for(let j=0;j<cuts;j++){
        const a=Math.round(sides*j/cuts),b=Math.round(sides*(j+1)/cuts)
        indices.push(offset+a,next+a,next+b,next+b,offset+b,offset+a)
      }
    }
    if(sides===18&&count===30){
      const rings=info.getX(start)>.5?birchSpine:oakSpine
      for(let j=1;j<rings.length;j++)shell(rings[j-1],rings[j])
    }else if(sides===6&&count===4){
      // The short epicormic stems have twigs both at the elbow and tip.
      shell(0,2);shell(2,3)
    }else if(sides===6&&count===6){
      // The upper scaffolds have no visible laterals at this distance.
      // Spend the saved triangles on the lower, exposed fork sockets.
      if(p.getY(start)>7.85){shell(0,5);continue}
      shell(0,1)
      const base=start+width
      let a=base,b=base
      for(let j=2;j<=4;j+=2){
        if(p.getY(base+j)>p.getY(a))a=base+j
        if(p.getY(base+j)<p.getY(b))b=base+j
      }
      // Keep every remaining station. Opposed points in each original
      // ring span the axis, so the tiny lateral twigs meet the stem.
      const axis=a-base
      for(let j=2;j<count;j++){
        const c=start+j*width+axis,d=start+j*width+(axis+3)%6
        indices.push(a,c,d,d,b,a)
        a=c;b=d
      }
    }else{
      const step=trunk||count>=6?3:count-1
      for(let j=0;j<count-1;j+=step)shell(j,Math.min(j+step,count-1))
    }
  }
  if(cards<30)throw Error('Incomplete crown')
  const geo=new T.BufferGeometry()
  for(const name of Object.keys(source.attributes))geo.setAttribute(name,source.attributes[name])
  geo.setIndex(indices)
  geo.boundingSphere=source.boundingSphere
  return geo
}
