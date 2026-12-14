// Passo • small-scale contact field for the two verges. Surveyed on the
// landscape worker. Every tile is on the SAME world-space lattice; filtering
// uses the two triangles of each visible shoulder cell, not a noise proxy.
import {CHUNK,roadPoint,groundPoint,smooth} from './route.js'
import {cuts} from './verge-ground.js'
import {STRIDE,scatter} from './scatter.js'

export const SOIL_SIZE=432,SOIL_RES=3
const {round,floor,ceil,abs,min,max,sqrt}=Math
const n=SOIL_SIZE,scale=SOIL_RES

// Save only transforms that affect the contact field before the worker
// transfers a grove's full arrays to the display thread.
export function casters(items){
  const copy=new Float32Array(items.length)
  let k=0
  for(let j=0;j<items.length;j+=STRIDE){
    const type=items[j+19]
    if(type>10&&type!==14&&(type<24||type>33))continue
    for(let i=0;i<STRIDE;i++)copy[k++]=items[j+i]
  }
  return copy.slice(0,k)
}

function writeTriangle(field,a,b,c){
  const dx=b.x-a.x,dz=b.z-a.z,ex=c.x-a.x,ez=c.z-a.z
  const area=dx*ez-ex*dz
  if(abs(area)<1.e-7)return
  const x0=max(0,ceil(min(a.x,b.x,c.x))),x1=min(n-1,floor(max(a.x,b.x,c.x)))
  const z0=max(0,ceil(min(a.z,b.z,c.z))),z1=min(n-1,floor(max(a.z,b.z,c.z)))
  if(x0>x1||z0>z1)return
  const fu=ez/area,fv=-dz/area,gu=-ex/area,gv=dx/area
  const dy=b.y-a.y,fy=c.y-a.y
  for(let z=z0;z<=z1;z++){
    let j=z*n+x0
    let u=fu*(x0-a.x)+gu*(z-a.z),v=fv*(x0-a.x)+gv*(z-a.z)
    for(let x=x0;x<=x1;x++,j++,u+=fu,v+=fv){
      if(u< -.000001||v< -.000001||u+v>1.000001)continue
      const y=a.y+u*dy+v*fy
      if(y>field[j])field[j]=y
    }
  }
}

function heights(originX,originZ,station){
  const field=new Float32Array(n*n).fill(-64)
  for(const s of [-1,1]){
    let previous=[]
    // Only the region within 27 m of the car can affect shading.
    // Include overlap at both ends of a streamed 80 m run.
    for(let d=station-102;d<=station+102;d+=2){
      const row=[]
      for(let j=0;j<14;j++){
        const l=s*cuts[s===1?j:13-j]
        const p=groundPoint(d,l)
        p.x=p.x*scale-originX
        p.z=p.z*scale-originZ
        row.push(p)
        if(previous.length&&j){
          writeTriangle(field,previous[j-1],previous[j],row[j-1])
          writeTriangle(field,previous[j],p,row[j-1])
        }
      }
      previous=row
    }
  }
  return field
}

function paint(field,tex,m,originX,originZ){
  for(let i=0;i<m.length;i+=STRIDE){
    const id=m[i+19],x=m[i+12]*scale-originX,y=m[i+13],z=m[i+14]*scale-originZ
    const a=m[i],b=m[i+1],c=m[i+2],d=m[i+4],e=m[i+5],f=m[i+6],g=m[i+8],h=m[i+9],k=m[i+10]
    const w=a*a+b*b+c*c,t=d*d+e*e+f*f,u=g*g+h*h+k*k
    if(min(w,t,u)<.00001)continue
    const tuft=id>=31,trunk=id<=4,rock=id>=5&&id<=10||id>26&&id<=30,root=trunk?(id===2?1.32:id>2?.96:1.75):.86
    const width=sqrt(w)
    const radius=tuft?.616*sqrt(max(w,u))+.22:rock?1.65*sqrt(max(w,t,u))+.91:
      id===24?.53*width+.28:id===25?.54*width+.347:id===26?.34*width+.22:root*width+.79
    const x0=max(0,ceil(x-radius*scale)),x1=min(n-1,floor(x+radius*scale))
    const z0=max(0,ceil(z-radius*scale)),z1=min(n-1,floor(z+radius*scale))
    if(x1<x0||z1<z0)continue
    const slender=(id===9||id===10||id>=29)&&rock
    const rw=1./w,rt=1./t,ru=1./u
    const area=radius*radius
    for(let row=z0;row<=z1;row++){
      let j=row*n+x0
      const dz=(row-z)/scale
      for(let column=x0;column<=x1;column++,j++){
        const yy=field[j]
        if(yy<=-63.99)continue
        const dx=(column-x)/scale
        const dr=dx*dx+dz*dz
        if(dr>area)continue
        const dy=yy-y
        const offset=j*4
        if(rock){
          // Distance from the three tilted principal axes. At the base of
          // an outcrop the inner band tints the soil with loose fragments,
          // then soft indirect occlusion falls away into open ground.
          const X=(a*dx+b*dy+c*dz)*rw
          const Y=(d*dx+e*dy+f*dz)*rt
          const Z=(g*dx+h*dy+k*dz)*ru
          const r=X*X+.87*Y*Y+.94*Z*Z
          if(r>2.91)continue
          const q=1.-smooth(.522,slender?2.91:2.08,r)
          const shape=(1.-smooth(.78,2.7,r))*(slender?.73:1.)
          const value=(slender?129:id>=27?193:217)*q
          tex[offset+2]=max(tex[offset+2],round(value))
          tex[offset+3]=max(tex[offset+3],round(shape*255))
        }else{
          const q=1.-smooth(0,1,dr/area)
          const v=trunk?184*q*q:tuft?78*q:id===14?92*q*q:123*q*q
          tex[offset+2]=max(tex[offset+2],round(v))
        }
      }
    }
  }
}

export function soilTile(index,grove=k=>casters(scatter(k))){
  const station=index*CHUNK+CHUNK*.5
  const center=roadPoint(station)
  const x=round(center.x*scale)-n/2,z=round(center.z*scale)-n/2
  const grid=heights(x,z,station)
  const pixels=new Uint8Array(n*n*4)
  for(let i=0;i<n*n;i++){
    const v=max(0,min(65535,round((grid[i]+64)*128)))
    pixels[i*4]=v>>8
    pixels[i*4+1]=v&255
  }
  for(let i=index-1;i<=index+1;i++)paint(grid,pixels,grove(i),x,z)
  return {x,z,pixels}
}
