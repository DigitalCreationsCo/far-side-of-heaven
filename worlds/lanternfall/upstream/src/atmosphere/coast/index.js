import * as THREE from 'three';
import {createTideUniforms,bakeLight} from './tidal.js';
import {terrain,sampler} from './terrain.js';
import {leafAtlas,plantForest} from './plants.js';
import {vertex,fragment} from './shaders.js';

// Tileable scalar fields. Separate channels hold relief, colour strata, the
// nearest two cooling joints (a crack when tied), and vesicular grain.
function mineralTexture(seed) {
  const random=sampler(seed ^ 18849), size=256;
  const values=Float32Array.from({length:size*size},()=>random());
  const texels=new Uint8Array(4*size*size);
  function source(x,y,n) {return values[(x&(n-1))+size*(y&(n-1))];}
  function field(x,y,n){
    x*=n/size; y*=n/size;
    const a=Math.floor(x), b=Math.floor(y);
    let u=x-a,v=y-b;
    u=u*u*(3-2*u);v=v*v*(3-2*v);
    return (1-v)*((1-u)*source(a,b,n)+u*source(a+1,b,n))
      +v*((1-u)*source(a,b+1,n)+u*source(a+1,b+1,n));
  }
  const byte=x=>Math.min(255,Math.max(0,Math.round(255*x)));
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    const k=4*(y*size+x);
    const low=field(x,y,4), coarse=field(x,y,8), mid=field(x,y,16);
    const fine=field(x,y,32), small=field(x,y,64), grain=field(x,y,128);
    const cx=x/32+.09*small+.14*mid,cy=y/32+.13*fine;
    let nearest=1e5, second=1e5;
    for(let j=Math.floor(cy)-1;j<=Math.floor(cy)+1;j++) {
      for(let i=Math.floor(cx)-1;i<=Math.floor(cx)+1;i++) {
        const dx=cx-i-source(i,j,8), dy=cy-j-source(i+6,j+3,8);
        const d=dx*dx+dy*dy;
        if(d<nearest){second=nearest;nearest=d;}
        else if(d<second) second=d;
      }
    }
    texels[k]=byte(.32*low+.24*coarse+.18*mid+.127*fine+.083*small+.05*grain);
    texels[k+1]=byte(.74*Math.abs(2*mid-1)+.24*small+.12*grain);
    texels[k+2]=byte(1-THREE.MathUtils.smoothstep(Math.sqrt(second)-Math.sqrt(nearest),.006,.067));
    texels[k+3]=byte(.53*values[k/4]+.29*small+.18*fine);
  }
  const texture=new THREE.DataTexture(texels,size,size);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.minFilter=THREE.LinearMipMapLinearFilter;
  texture.magFilter=THREE.LinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}

export function createCoast(ctx={}) {
  const {seed=73193}=ctx;
  const object=new THREE.Group();
  object.name='Windward headlands';
  const uniforms={
    ...createTideUniforms(ctx),
    mineral:{value:mineralTexture(seed)}, leaves:{value:leafAtlas(seed)},
    water:{value:ctx.water??null},
    sun:{value:new THREE.Vector3(.68,.46,-.57).normalize()},
    airColor:{value:new THREE.Color(.51,.69,.90)},
    time:{value:0}, seaLevel:{value:0}, storm:{value:0},
    lightBurst:{value:0}, coastFade:{value:1}
  };
  function material(canopy){
    return new THREE.ShaderMaterial({
      name:canopy?'Translucent iodine leaf':'Basalt, salt and heath',
      uniforms, defines:{...(canopy?{CANOPY:1}:{}),...(ctx.water?{CAST_WEATHER:1}:{})},
      vertexShader:vertex, fragmentShader:fragment,
      side:canopy?THREE.DoubleSide:THREE.FrontSide,
      transparent:true, forceSinglePass:true, depthWrite:true
    });
  }
  const {geometry,trees}=terrain(ctx);
  const rock=new THREE.Mesh(geometry,material(false));
  rock.name='Columnar basalt and terraces';
  rock.renderOrder=-872;
  object.add(rock);
  plantForest(object,trees,material(true),seed);
  object.children.slice(1).forEach(m=>m.renderOrder=-871);
  return {object,update(s){
    if(s.altitude<18000)bakeLight(uniforms,geometry.attributes.position.array,geometry.index.array,trees,s.sunDir);
    object.visible=s.altitude<6800;
    if(!object.visible)return;
    object.position.y=s.cameraPos.y-s.altitude;
    uniforms.coastFade.value=1-THREE.MathUtils.smoothstep(s.altitude,2800,6800);
    uniforms.time.value=s.t-16;
    uniforms.storm.value=s.storm??0;
    uniforms.seaLevel.value=object.position.y;
    uniforms.lightBurst.value=s.flash??0;
    uniforms.sun.value.copy(s.sunDir);
    if(s.horizon)uniforms.airColor.value.copy(s.horizon);
  }};
}
