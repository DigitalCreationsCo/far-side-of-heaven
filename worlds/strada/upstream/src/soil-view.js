import * as T from 'three'
import {CHUNK} from './route.js'
import {SOIL_SIZE,SOIL_RES} from './soil.js'

// One 729 KiB texture. Neighbouring shoulder tiles live only on the CPU.
// The transfer is amortized over a full 80 m run, not paid each frame.
export class SoilView{
  constructor(u){
    const texture=new T.DataTexture(new Uint8Array(SOIL_SIZE*SOIL_SIZE*4),SOIL_SIZE,SOIL_SIZE)
    texture.magFilter=texture.minFilter=T.LinearFilter
    texture.name='Sottobosco / relief and ambient contact'
    this.texture=texture
    this.frame=new T.Vector4()
    u.soilMap={value:texture}
    u.soilFrame={value:this.frame}
  }
  update(world,d){
    const index=Math.floor(d/CHUNK)
    if(index===this.index)return
    this.index=index
    const {x,z,pixels}=world.get('soil',index)
    this.frame.set(x,z,SOIL_RES,1/SOIL_SIZE)
    this.texture.image.data=pixels
    this.texture.needsUpdate=true
  }
}

// Height high/low bytes can be filtered together as the decoding is linear.
// A common approximately 10 cm contact scale keeps lichen and debris coherent
// across both meshes. The exposure radius fits in every overlapping tile.
export const soilGLSL=/*glsl*/`
  uniform sampler2D soilMap;
  uniform vec4 soilFrame;
  vec4 groundContact(vec3 p){
    vec2 uv=(p.xz*soilFrame.z-soilFrame.xy+.5)*soilFrame.w;
    vec4 bed=textureLod(soilMap,uv,0.);
    float base=dot(bed.rg,vec2(510.,1.9921875))-64.;
    vec2 offset=p.xz-playerPos.xz;
    float zone=1.-smoothstep(324.,691.,dot(offset,offset));
    return vec4(p.y-base,bed.ba*zone,zone);
  }

  vec3 mossAndGravel(vec3 soil,vec3 rock,vec3 p,float grain,float veins,float level,float green){
    vec3 speckle=texture2D(fields,p.xz*.431+p.y*vec2(.124,.163)).rgb;
    float strata=veins*.38+grain*.25+speckle.r*.37;
    float coverage=smoothstep(.22,.703,level+(.523-strata)*.884);
    float cover=sat(green+(.43-speckle.b)*.89+(.5-grain)*.311);
    vec3 base=mix(soil,rock,coverage);
    vec3 moss=mix(vec3(.107,.112,.049),vec3(.303,.338,.12),speckle.g+.19*grain);
    return mix(base,moss,cover*.854)*(.752+.364*speckle.b+.103*grain);
  }
`
