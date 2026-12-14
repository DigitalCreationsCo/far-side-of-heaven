// Coarse inverse deformation field for the moving collision hull. The
// full mesh solver stays in the worker. A shared lookup chooses a
// nearby rest vertex for each 20 cm sample of a particular Blender mesh.
// Only the 33 kB displacement field belongs to an individual damaged car.
const tables=new WeakMap(),fields=new WeakMap()
const X=11,Y=10,Z=25,slab=X*Y,count=slab*Z
const {round,min,max,floor}=Math

export function nearestVertices(rest){
  const indices=new Int32Array(count).fill(-1)
  const distances=new Float32Array(count).fill(Infinity)
  function tryVertex(i,j,x,y,z){
    if(j<0)return
    const dx=rest[j]-x,dy=rest[j+1]-y,dz=rest[j+2]-z
    const distance=dx*dx+dy*dy+dz*dz
    if(distance<distances[i]){
      indices[i]=j
      distances[i]=distance
    }
  }
  // Sample a bounded number of rest vertices only once per car variant.
  // Empty voxels inherit the nearest surface through two directional sweeps.
  const stride=3*max(1,floor(rest.length/48000))
  for(let j=0;j<rest.length;j+=stride){
    const x=max(0,min(X-1,round(rest[j]*5+5)))
    const y=max(0,min(Y-1,round(rest[j+1]*5-.5)))
    const z=max(0,min(Z-1,round(rest[j+2]*5+12)))
    tryVertex(x+y*X+z*slab,j,x*.2-1,y*.2+.1,z*.2-2.4)
  }
  for(const s of [1,-1]){
    for(let i=s>0?0:count-1;i>=0&&i<count;i+=s){
      const ix=i%X,iy=floor(i/X)%Y,iz=floor(i/slab)
      const x=ix*.2-1,y=iy*.2+.1,z=iz*.2-2.4
      if(ix-s>=0&&ix-s<X)tryVertex(i,indices[i-s],x,y,z)
      if(iy-s>=0&&iy-s<Y)tryVertex(i,indices[i-X*s],x,y,z)
      if(iz-s>=0&&iz-s<Z)tryVertex(i,indices[i-slab*s],x,y,z)
    }
  }
  return indices
}

export function prepareSkin(rest,indices){
  const found=tables.get(rest)
  if(found)return found
  const table=indices?.length===count?indices:nearestVertices(rest)
  tables.set(rest,table)
  return table
}

export function updateSkin(shell,rest,position){
  const near=prepareSkin(rest)
  let field=fields.get(shell)
  if(!field){
    field=new Float32Array(count*3)
    fields.set(shell,field)
  }
  for(let i=0,k=0;i<count;i++,k+=3){
    const j=near[i]
    if(j<0)continue
    field[k]=rest[j]-position[j]
    field[k+1]=rest[j+1]-position[j+1]
    field[k+2]=rest[j+2]-position[j+2]
  }
}

export const skinFor=shell=>fields.get(shell)
export const clearSkin=shell=>fields.delete(shell)

// Advect emission points by the same sampled displacement that moves the
// collision hull. No nearest-vertex search or extra readback during play.
// The prediction used before a worker commit remains the caller's choice.
export function anchorOnSkin(shell,point,out){
  const field=fields.get(shell)
  if(!field)return false
  uncrumple(field,point,out,-1)
  return true
}

// Inverse-warp the collision test, leaving the particle in physical space.
// A negative direction instead carries a rest-space outlet with the metal.
export function uncrumple(field,point,out,direction=1){
  const x=min(X-1,max(0,point.x*5+5)),ix=min(X-2,floor(x)),u=x-ix
  const y=min(Y-1,max(0,point.y*5-.5)),iy=min(Y-2,floor(y)),v=y-iy
  const z=min(Z-1,max(0,point.z*5+12)),iz=min(Z-2,floor(z)),w=z-iz
  const a=(1-u)*(1-v),b=u*(1-v),c=(1-u)*v,d=u*v
  let i=3*(ix+iy*X+iz*slab),j=i+3*slab
  out.copy(point)
  for(let k=0;k<3;k++,i++,j++){
    const lo=field[i]*a+field[i+3]*b+field[i+3*X]*c+field[i+3*X+3]*d
    const hi=field[j]*a+field[j+3]*b+field[j+3*X]*c+field[j+3*X+3]*d
    out.setComponent(k,out.getComponent(k)+direction*(lo+(hi-lo)*w))
  }
  return out
}
