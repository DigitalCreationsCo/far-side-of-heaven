import * as T from 'three'

// coachwork.py packs the four fixed calipers at the end of the body packet,
// in rim order. Keep the cached STR1 data immutable, including on repair.
// The isolated body uses views of the original arrays, not a second copy.
export function prepareCalipers(data){
  if(data.lite||data.calipers)return data
  const {body,offset,radius,frontRadius,rear,front}=data
  const {position,normal,finish}=body.attributes
  const p=position.array,f=finish.array,idx=body.index.array
  const cuts=[position.count]
  let first=position.count,part=3
  while(first){
    const i=first-1,m=f[i*2]
    if(m!==11 && m!==15 && m!==16 && m!==17)break
    const x=p[3*i],z=p[3*i+2]
    const y=p[3*i+1]-(z<0?frontRadius:radius),dz=z-(z<0?front:rear)
    if(Math.abs(Math.abs(x)-offset)>.116 || y*y+dz*dz>.0635)break
    const wheel=(z<0?2:0)+(x>0?1:0)
    if(wheel!==part){
      if(wheel!==part-1)return data
      cuts.unshift(first)
      part=wheel
    }
    first--
  }
  // Old packets without a separate brake assembly retain their original mesh.
  if(part!==0||first===0)return data
  cuts.unshift(first)
  let split=idx.length
  while(split&&idx[split-1]>=first)split--
  if(split===0||split%3)return data
  const shell=new T.BufferGeometry()
  for(const [name,a] of Object.entries(body.attributes)){
    const view=a.array.subarray(0,first*a.itemSize)
    shell.setAttribute(name,new T.BufferAttribute(view,a.itemSize,a.normalized))
  }
  shell.setIndex(new T.BufferAttribute(idx.subarray(0,split),1))
  shell.boundingSphere=body.boundingSphere.clone()
  const calipers={
    cuts:cuts.map(i=>3*(i-first)),
    index:Uint16Array.from(idx.subarray(split),i=>i-first),
    finish:f.subarray(first*2),
    position:p.subarray(first*3),
    normal:normal.array.subarray(first*3),
  }
  return {...data,body:shell,calipers}
}

// One small dynamic draw shared by all four corners. Steering and impact camber
// rotate around the hub, independently of tyre spin or the sprung body.
export function attachCalipers(car){
  const source=car.data.calipers
  if(!source)return
  const {position:p,normal:n,cuts,index,finish}=source
  const geometry=new T.BufferGeometry()
  const position=new T.BufferAttribute(p.slice(),3).setUsage(T.DynamicDrawUsage)
  const normal=new T.BufferAttribute(n.slice(),3,true).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',position)
  geometry.setAttribute('normal',normal)
  geometry.setAttribute('finish',new T.BufferAttribute(finish,2))
  geometry.setIndex(new T.BufferAttribute(index,1))
  geometry.boundingSphere=car.data.body.boundingSphere.clone()
  geometry.boundingSphere.radius+=.2
  const mesh=new T.Mesh(geometry,car.material)
  mesh.name='Verona · fixed calipers'
  car.add(mesh)
  car.material.addEventListener('dispose',()=>geometry.dispose())

  const pivots=car.rims.map(w=>({
    base:w.position.clone(),last:w.position.clone(),steer:0,camber:0
  }))
  return function updateCalipers(){
    let changed=false
    for(let i=0;i<4;i++){
      const {position:hub,rotation}=car.rims[i]
      const {base,last}=pivots[i]
      if(rotation.y===pivots[i].steer && rotation.z===pivots[i].camber && hub.equals(last))continue
      changed=true
      pivots[i].steer=rotation.y
      pivots[i].camber=rotation.z
      last.copy(hub)
      const cy=Math.cos(rotation.y),sy=Math.sin(rotation.y)
      const cz=Math.cos(rotation.z),sz=Math.sin(rotation.z)
      const pos=position.array,nor=normal.array
      for(let j=cuts[i];j<cuts[i+1];j+=3){
        const x=p[j]-base.x,y=p[j+1]-base.y,z=p[j+2]-base.z
        const u=cz*x-sz*y
        pos[j]=hub.x+cy*u+sy*z
        pos[j+1]=hub.y+sz*x+cz*y
        pos[j+2]=hub.z-sy*u+cy*z
        const v=cz*n[j]-sz*n[j+1]
        nor[j]=cy*v+sy*n[j+2]
        nor[j+1]=sz*n[j]+cz*n[j+1]
        nor[j+2]=-sy*v+cy*n[j+2]
      }
    }
    if(changed)position.needsUpdate=normal.needsUpdate=true
  }
}
