import * as T from 'three'
import {random} from './route.js'

// Blade shapes are in petiole-to-tip order, measured on a 128-square grid.
// The maple has five palmate lobes. The oak has rounded, recessed sinuses.
// Silver birch has double teeth and the narrow willow has a hooked tip.
const outlines=[
  [65,4,66,23,84,17,82,24,94,22,92,28,111,27,105,38,116,43,104,48,107,55,88,52,84,56,108,68,106,73,121,86,109,85,110,94,97,88,95,96,81,75,77,74,85,104,76,101,74,114,70,111,64,124],
  [65,4,66,22,73,20,81,20,88,23,91,28,88,33,83,37,85,40,103,41,110,45,111,51,106,55,91,57,90,61,110,65,117,70,118,76,112,81,95,81,92,84,103,90,106,96,104,101,98,104,84,102,81,105,84,112,80,118,71,122,64,122],
  [65,4,66,22,84,24,81,26,99,29,95,32,113,37,108,39,120,47,114,48,119,55,114,55,115,63,109,63,111,72,105,71,105,79,100,77,98,87,94,86,92,94,88,93,85,102,82,101,79,107,76,106,71,115,69,114,64,124],
  [66,4,68,15,85,20,99,25,109,31,116,41,119,54,117,62,107,79,92,96,77,108,68,118,57,124]
]
const veins=[
  [[66,26,111,28],[64,27,120,86],[78,42,107,55],[86,53,107,68],[95,63,103,83],[71,66,78,74],[64,63,85,103],[64,84,74,114]],
  [[64,27,87,25],[65,35,108,48],[65,51,115,73],[64,70,102,97],[64,89,82,114]],
  [[64,24,99,29],[64,30,119,47],[64,38,114,63],[64,49,105,79],[64,62,92,94],[64,76,80,105],[64,92,72,114]],
  [[64,18,99,25],[64,23,113,37],[64,30,118,53],[64,40,112,68],[64,51,100,85],[64,64,89,98],[64,79,76,108]]
]
export const bladeWidths=[.857,.578,.679,.231]

// Bake this tiny data texture once. The channels describe pigment, raised
// veins, wax/water and coverage. No image, canvas, storage or network needed.
export function bladeMap(){
  const data=new Uint8ClampedArray(256*256*4)
  const rng=random(0xece502)
  const field=Float32Array.from({length:64*64},()=>rng()-.5)
  function fleck(x,y){
    const u=x|0,v=y|0,f=x-u,g=y-v,i=u+v*64
    return (field[i]*(1-f)+field[i+1]*f)*(1-g)+(field[i+64]*(1-f)+field[i+65]*f)*g
  }
  // Evaluate the multiscale stain once. Each mirrored quadrant gets
  // its own veins, rust, droplets and feeding damage below.
  for(let y=0;y<128;y++)for(let x=0;x<128;x++){
    const a=4*(x+y*256),b=4*(255-x+y*256)
    const c=4*(x+(255-y)*256),d=4*(255-x+(255-y)*256)
    data[a]=data[b]=data[c]=data[d]=126+75*fleck(x*.047,y*.062)+36*fleck(x*.182,y*.19)+29*rng()
    data[a+2]=data[b+2]=data[c+2]=data[d+2]=36+37*rng()
  }
  for(let k=0;k<4;k++){
    const offset=(k&1)*512+(k>>1)*131072
    const ix=(x,y)=>offset+(x+y*256)*4
    const edge=outlines[k],points=[]
    for(let j=0;j<edge.length;j+=2)points.push([edge[j],edge[j+1]])
    for(let j=edge.length-4;j>=0;j-=2){
      const x=edge[j],y=edge[j+1]
      points.push([128-x+.045*(x-64),y+Math.sin(y*.19)*(x-64)*.081])
    }
    // Scan fill the complete outline, including the gaps under the lobes.
    const crossings=[]
    for(let y=4;y<124;y++){
      crossings.length=0
      for(let j=0;j<points.length;j++){
        const [x0,y0]=points[j],[x1,y1]=points[(j+1)%points.length]
        if((y0<=y)===(y1<=y))continue
        crossings.push(x0+(x1-x0)*(y-y0)/(y1-y0))
      }
      crossings.sort((a,b)=>a-b)
      for(let j=0;j<crossings.length;j+=2){
        const left=crossings[j]+(rng()-.5)*1.5,right=crossings[j+1]+(rng()-.5)*1.5
        for(let x=Math.ceil(left);x<=right;x++){
          const i=ix(x,y)
          data[i+3]=255
          if(Math.min(x-left,right-x)<1.9)data[i]*=.75
        }
      }
    }
    function rib(x,y,tx,ty,r,light,curve){
      const dx=tx-x,dy=ty-y,n=Math.ceil(Math.hypot(dx,dy)*1.6)
      for(let j=0;j<=n;j++){
        const t=j/n,b=curve*t*(1-t),u=x+t*dx-b*dy,v=y+t*dy+b*dx
        const w=r*(1-.66*t)+.51
        for(let p=Math.ceil(u-w);p<=u+w;p++)for(let q=Math.ceil(v-w);q<=v+w;q++){
          const i=ix(p,q)+1
          const level=light*Math.min(1,w-Math.sqrt((p-u)**2+(q-v)**2))
          if(level>data[i])data[i]=level
        }
      }
    }
    const bend=(rng()-.5)*.104,tipX=k===3?57:64
    rib(64,5,tipX,123,1.56,246,bend)
    for(const sign of [-1,1])for(const [x,y,a,b] of veins[k]){
      // Attach the side branches to the curved rib itself.
      const t=(y-5)/118,mid=64+(tipX-64)*t-bend*t*(1-t)*118
      const root=mid+(x-64)*sign,tip=64+(a-64)*sign,ty=b+sign*.94
      const curve=(rng()-.5)*.136
      rib(root,y,tip,ty,.83,198,curve)
      for(let j=1;j<=4;j++){
        const f=.17*j,c=curve*f*(1-f)
        const u=root+(tip-root)*f-c*(ty-y),v=y+(ty-y)*f+c*(tip-root)
        rib(u,v,u+sign*(4+rng()*6),v+6+rng()*6,.39,123,(rng()-.5)*.136)
      }
    }
    // Small rust blooms, pinholes, a few scalloped bites, and beads whose
    // bright side catches light only when the surface is wet.
    for(let j=0;j<47;j++){
      const y=25+(rng()*72|0),side=rng()>.5?1:-1
      let x=(59+rng()*9|0)+side*(rng()*38|0)
      const bite=j<3,droplet=j>=20
      if(bite){
        x=64
        while(x>3&&x<124&&data[ix(x,y)+3])x+=side
      }
      const r=bite?2.6+rng()*4:droplet?.6+rng()*1.64:1+rng()*2.38
      for(let u=Math.max(0,Math.floor(x-r-1));u<=Math.min(127,x+r+1);u++){
        for(let v=Math.floor(y-r-1);v<=y+r+1;v++){
          const i=ix(u,v)
          const dist=((x-u)**2+(y-v)**2)/(r*r)
          if(droplet){
            if(dist<1.17)data[i+2]=dist>.84?7:168+74*(v-y)/r
          }else if(dist<1.04){
            if(bite||j<6&&dist<.34)data[i+3]=0
            else data[i]*=.59+.28*dist
          }else if(dist<1.41)data[i]*=.825
        }
      }
    }
  }
  const map=new T.DataTexture(new Uint8Array(data.buffer),256,256,T.RGBAFormat)
  map.name='Leaf cuticle and venation'
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.needsUpdate=true
  return map
}

// A raised, slightly twisting lamina. Three vertices across keep the centre
// rib on the road and turn up both margins without a planar billboard.
export function foldedBlade(capacity){
  const pos=[],uv=[],idx=[]
  for(const [z,w,h] of [[0,.09,.033],[.13,.37,.017],[.28,.5,.005],[.51,.5,0],[.77,.5,.019],[1,.284,.091]]){
    const base=pos.length/3
    for(const j of [-1,0,1]){
      const x=j*w
      pos.push(x,h+Math.abs(x)*(.157+j*(.036-.139*z)),z-.5)
      uv.push(x+.5,z)
    }
    if(base)for(let j=0;j<2;j++){
      const n=base+j
      idx.push(n-3,n,n+1,n-3,n+1,n-2)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('pigment',new T.InstancedBufferAttribute(new Float32Array(4*capacity),4).setUsage(T.DynamicDrawUsage))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

