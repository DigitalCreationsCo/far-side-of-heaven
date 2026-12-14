// Pressed beech leaves, fir needles and loose mineral flakes. The incoming
// data are normal slopes, elevation and pigment indices, never display RGB.
import * as T from 'three'
import {binary} from './asset.js'

export function parseBosco(buf){
  const h=new DataView(buf)
  if(h.getUint32(0)!==0x424f5331)throw Error('Missing floor strata')
  const w=h.getUint16(4,true),v=h.getUint16(6,true),layers=h.getUint16(8,true)
  if(w!==512||v!==512||layers!==2||w*v*layers*4+12!==buf.byteLength)
    throw Error('Wrong forest floor dimensions')
  const map=new T.DataArrayTexture(new Uint8Array(buf,12),w,v,layers)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.anisotropy=4
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.name='Bosco / Ghiaia • beds'
  map.needsUpdate=true
  return map
}
export async function boscoData(){
  const resource=await binary('./surface/bosco.bin')
  if(!resource.ok)throw Error('Missing forest floor')
  return parseBosco(await resource.arrayBuffer())
}

// Project the bed along two slanted axes to keep a usable horizontal
// footprint even on steep cuts. A small parallax correction is only
// affordable and visible for the first few metres on both banks.
export const grainGLSL=/*glsl*/`
uniform highp sampler2DArray bosco;
vec4 bedGrains(vec3 p,vec3 n,vec3 view,vec2 warp,float dist,float layer,out vec3 bend){
  vec3 u=vec3(.937,.436,.278);
  vec3 v=vec3(-.278,.16,.937);
  vec2 tex=.574713*vec2(dot(p,u),dot(p,v))+warp;
  vec2 dx=dFdx(tex),dy=dFdy(tex);
  u-=n*dot(u,n);
  v-=n*dot(v,n);
  vec4 crest=textureGrad(bosco,vec3(tex,layer),dx,dy);
  float nearWeight=1.-smoothstep(4.,12.5,dist);
  if(nearWeight>.001){
    vec2 shift=vec2(dot(u,view),dot(v,view))*(.011/ max(.288,dot(n,view)));
    tex+=shift*((crest.b-.46)*nearWeight);
    vec4 resolved=textureGrad(bosco,vec3(tex,layer),dx,dy);
    crest=mix(crest,resolved,.744);
  }
  bend=(crest.x-.5)*u+(crest.y-.5)*v;
  return crest;
}
`

export const forestGLSL=grainGLSL+/*glsl*/`
// Botanical indices follow the duff height. Unbroken gravel and moss
// strands stay on the same sediment layer as the surface shading.
void duff(inout vec3 col,inout vec3 slope,vec3 p,vec3 normal,vec3 view,
          vec4 mass,vec4 cut,float dist,float forestCover,float weight){
  vec3 stones,stems;
  vec4 mica=bedGrains(p,normal,view,(mass.ba-.5)*.19,dist,1.,stones);
  vec4 bark=bedGrains(p,normal,view,(mass.ga-.5)*.19,dist,0.,stems);
  float warm=smoothstep(.57,.786,bark.a);
  float cup=1.-smoothstep(.078,.207,bark.a);
  float loam=smoothstep(.243,.596,bark.a)*(1.-warm);
  vec3 oldLeaf=mix(vec3(.244,.138,.059),vec3(.573,.381,.139),sat(1.47*mass.r-.23));
  vec3 fern=mix(vec3(.091,.137,.04),vec3(.269,.342,.101),mass.g);
  vec3 clay=mix(vec3(.176,.144,.097),vec3(.398,.328,.221),cut.g);
  vec3 litter=mix(vec3(.136,.117,.072),clay,loam);
  litter=mix(litter,fern,cup);
  litter=mix(litter,oldLeaf,warm);
  // A cool, sun-bleached edge on a few of the cleft faces.
  vec3 mineral=mix(vec3(.198,.175,.138),vec3(.462,.469,.443),mica.a);
  mineral*=.86+.25*mass.b;
  vec3 pigment=mix(mineral,litter,forestCover);
  float height=mix(mica.b-.504,bark.b-.456,forestCover);
  float intensity=mix(.427,.468,forestCover);
  vec3 base=mix(col,pigment,intensity);
  vec3 pigmentHi=base*(1.+1.027*height)+max(0.,height)*vec3(.08,.071,.061);
  col=mix(col,pigmentHi,weight);
  slope+=mix(stones,stems,forestCover)*weight*1.34;
}
`
