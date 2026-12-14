import {BufferAttribute,BufferGeometry} from 'three'

// The first four lathes in the three sports traffic wheels are the
// casing, disc, lip and centre cap. Their 18/14/14/12-sided circumferences
// can show a pulsing edge in a close pass. Bisect only the angular edges.
const originals=new WeakMap()
const rings=216,indices=948

function splitRings(source){
  const {position,normal,finish}=source.attributes
  const n=position.count,src=source.index.array
  if(n<rings||n>320||src.length<indices)return source
  const p=new Float32Array((n+rings)*3),sn=new Int16Array(p.length),f=new Uint8Array((n+rings)*2)
  const idx=new Uint16Array(src.length+indices),edges=new Map()
  p.set(position.array);sn.set(normal.array);f.set(finish.array)
  function midpoint(a,b){
    const key=Math.min(a,b)*n+Math.max(a,b)
    if(edges.has(key))return edges.get(key)
    const i=3*a,j=3*b
    const k=n+edges.size
    if(k>=n+rings||a>=rings||b>=rings||p[i]!==p[j])return -1
    const y=p[i+1]+p[j+1],z=p[i+2]+p[j+2]
    // Both endpoints are at one radius. Use their mean after STR1
    // quantisation and apply the same radial correction to the normal.
    const radius=.5*(Math.hypot(p[i+1],p[i+2])+Math.hypot(p[j+1],p[j+2]))
    const s=radius/Math.hypot(y,z)
    if(!(s>=.502&&s<=.522))return -1
    p[k*3]=p[i];p[k*3+1]=y*s;p[k*3+2]=z*s
    sn[k*3]=Math.round((sn[i]+sn[j])*.5)
    sn[k*3+1]=Math.round((sn[i+1]+sn[j+1])*s)
    sn[k*3+2]=Math.round((sn[i+2]+sn[j+2])*s)
    f[2*k]=f[2*a]
    f[2*k+1]=Math.round(.5*(f[2*a+1]+f[2*b+1]))
    edges.set(key,k)
    return k
  }
  for(let i=0;i<indices;i+=6){
    const a=src[i],b=src[i+1],c=src[i+2],d=src[i+5]
    const tag=i<540?6:i<624?17:i<876?4:15
    if(a!==src[i+3]||c!==src[i+4]||f[2*a]!==tag||f[2*b]!==tag||f[2*c]!==tag||f[2*d]!==tag)return source
    const u=midpoint(a,b),v=midpoint(d,c)
    if(u<0||v<0)return source
    idx.set([a,u,v,a,v,d,u,b,c,u,c,v],2*i)
  }
  if(edges.size!==rings)return source
  idx.set(src.subarray(indices),2*indices)
  const g=new BufferGeometry()
  g.setAttribute('position',new BufferAttribute(p,3))
  g.setAttribute('normal',new BufferAttribute(sn,3,true))
  g.setAttribute('finish',new BufferAttribute(f,2))
  g.setIndex(new BufferAttribute(idx,1))
  g.computeBoundingSphere()
  return g
}

function fineWheel(source){
  if(originals.has(source))return originals.get(source)
  const fine=splitRings(source)
  originals.set(source,fine)
  if(fine!==source)source.addEventListener('dispose',function release(){
    originals.delete(source)
    source.removeEventListener('dispose',release)
    fine.dispose()
  })
  return fine
}

// Only the close traffic pose calls this, never the player, road mirror
// stand-in or time trial ghost. A dead band prevents camera bob switching
// the same mesh back and forth. One cached geometry serves all four corners.
export function selectRims(car){
  const {data,params,rims}=car
  if(!data.lite||data.variant>=3)return
  const eye=params.eyePos?.value
  const near=rims[0].geometry!==data.wheel
  const want=!!eye&&car.position.distanceToSquared(eye)<(near?289:169)
  if(want===near)return
  const next=want?fineWheel(data.wheel):data.wheel
  for(const wheel of rims)wheel.geometry=next
}
