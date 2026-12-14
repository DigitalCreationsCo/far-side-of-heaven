import * as T from 'three'
import {random} from './route.js'

// Periodic split grain, wrinkles and compressed valleys. Red and green hold
// the normal slopes, blue stores relief, alpha varies the nap and roughness.
// Shared across the three interiors, generated once and mip filtered.
export function makeHide(){
  const n=256,mask=n-1
  const rng=random(0xd55106)
  const field=new Float32Array(n*n),nap=new Float32Array(n*n)
  const cells=new Float32Array(2*64*64)
  for(let i=0;i<cells.length;i++)cells[i]=.08+.84*rng()
  function ridge(x,y,period){
    const ix=Math.floor(x),iy=Math.floor(y)
    let d1=9,d2=9
    for(let i=iy-1;i<=iy+1;i++)for(let j=ix-1;j<=ix+1;j++){
      const index=2*((i&(period-1))*64+(j&(period-1)))
      const u=x-j-cells[index],v=y-i-cells[index+1]
      const d=u*u+v*v
      if(d<d1){d2=d1;d1=d}
      else if(d<d2)d2=d
    }
    const edge=Math.sqrt(d2)-Math.sqrt(d1)
    const t=Math.min(1,edge*6.67)
    return t*(2-t)*.65+.35*(1-d1)
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const a=2*Math.PI*x/n,b=2*Math.PI*y/n
    const fold=.54*Math.sin(3*a+2*b)+.17*Math.sin(9*b-5*a)
    const u=x*.125+.12*Math.sin(11*b+fold)+.059*(rng()-.5)
    const v=y*.125+.148*Math.sin(8*a)+.067*(rng()-.5)+fold*.34
    const crease=Math.abs(Math.sin(7*b+fold*2.36+1.348*Math.sin(4*a-3*b)))
    const scar=Math.max(0,1-7.64*crease)*Math.max(0,.817*Math.sin(3*a-b)+.246)
    const split=ridge(u,v,32),pore=ridge(2*u+.25,2*v+.33,64)
    field[y*n+x]=split*.533+pore*.307+rng()*.16-scar*.219
    // Break the visible diagonal repeat across the seats. These bands
    // are larger than the pores, with the same periodic boundary.
    const warp=.437*Math.sin(2*a-3*b+Math.sin(7*a+b))+.31*Math.cos(4*a+5*b+1.38*Math.sin(3*b))
    nap[y*n+x]=.5+.26*(split-.79)+.049*fold+.058*warp+.461*(rng()-.5)-.313*scar
  }
  const bytes=new Uint8ClampedArray(n*n*4)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const j=(y*n+x)*4
    bytes[j]=128+232*(field[y*n+((x-1)&mask)]-field[y*n+((x+1)&mask)])
    bytes[j+1]=128+232*(field[((y-1)&mask)*n+x]-field[((y+1)&mask)*n+x])
    bytes[j+2]=255*field[y*n+x]
    bytes[j+3]=255*nap[y*n+x]
  }
  const tex=new T.DataTexture(new Uint8Array(bytes.buffer),n,n,T.RGBAFormat,T.UnsignedByteType)
  tex.name='Cabin | milled hide grain'
  tex.generateMipmaps=true
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.magFilter=T.LinearFilter
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.needsUpdate=true
  return tex
}
