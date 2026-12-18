import * as T from 'three';
import {foundations,setup,finish,finishes} from './optics.js';
import {encode} from './type.js';

function surface(group,style,id,scale,color,r,m,accent,extra={}){
  return {future:true,group,style,id,scale,color,r,m,accent,...extra};
}
// Keep the original physical map contract. The same atlases feed electronics,
// ceramics, coatings and architecture. No per-material framebuffer allocations.
export const futureSurfaces={
  smart_matter:surface(0,0,18,6,0x92acae,.274,.46,0xbae7de),
  compute_glass:surface(0,1,18,8,0x364753,.124,.78,0xa3dfeb),
  pearl_ceramic:surface(1,0,10,1,0xefe5cf,.243,.095,0x9ddfda,{film:.63,thickness:375}),
  thin_film:surface(1,1,11,1,0x708184,.198,.74,0xf6bc82,{film:.95,thickness:515}),
  alloy_glass:surface(2,0,18,3,0x98c4c9,.123,.54,0xcdf3f6,{alpha:.45}),
  liquid_metal:surface(2,1,11,1,0xdfdfdd,.083,1.,0x97d2ce),
  carbon_weave:surface(2,2,29,.6,0x3d454a,.321,.61,0x7ccfca),
  ceramic_weave:surface(2,3,27,.8,0xd7cfb4,.443,.15,0xebc390),
  grown_stone:surface(3,0,34,4,0xc6bca3,.486,.16,0x80603a),
  bio_organic:surface(3,1,37,.78,0x35674b,.382,.047,0x58e8bc),
  holo_lens:surface(4,0,18,.4,0x2c454c,.136,.63,0x9af4e6),
  lane_beacon:surface(4,1,18,1,0x45616c,.19,.58,0xffb46a),
  field_panel:surface(4,2,18,3,0xb4eae9,.143,.44,0x8ae6de,{alpha:.27}),
  landing_pad:surface(5,0,26,22,0x5a6060,.599,.37,0xffb75c,{ground:true})
};

export function advanced(g,m,s,o){
  const lib=g.materials.future;
  const world=!!(o.world||o.worldSpace||o.triplanar),metres=!!o.meters;
  const uniforms={...lib.uniforms,
    psFSize:{value:1/Math.max(.001,o.scale??s.scale)},
    psFAccent:{value:new T.Color(o.accent??s.accent)},
    psFParams:{value:new T.Vector4(s.style,o.wear??(s.ground?.9:.37),o.intensity??1,o.thickness??s.thickness??0)}
  };
  if(s.film){
    m.iridescence=o.iridescence??s.film;
    m.iridescenceIOR=o.iridescenceIOR??1.49;
    m.iridescenceThicknessMinimum=s.thickness*.82;
    m.iridescenceThicknessMaximum=s.thickness*1.18;
    m.clearcoat=o.clearcoat??.31;
    m.clearcoatRoughness=o.clearcoatRoughness??.15;
  }
  if(s.group===0&&o.message!=null){
    const msg=String(o.message);
    uniforms.psMessageCodes={value:encode(msg)};
    uniforms.psMessageInfo={value:new T.Vector3(Math.min(20,msg.length),-2,1.e8)};
  }
  m.normalScale.multiplyScalar(s.group===3?.36:s.group===5?.55:.088);
  const src=foundations+lib.baseGLSL+(s.group===0?lib.messageGLSL:'');
  const vertex=world?`
    vec3 axis=abs(transformedNormal*mat3(viewMatrix));
    vMapUv=(axis.y>max(axis.x,axis.z)?vec2(psFPosition.x,-psFPosition.z):
      (axis.x>axis.z?vec2(-psFPosition.z,psFPosition.y):psFPosition.xy))*psFSize;
    vNormalMapUv=vMapUv;vRoughnessMapUv=vMapUv;
  `:metres?'vMapUv=uv*psFSize;vNormalMapUv=vMapUv;vRoughnessMapUv=vMapUv;':'';
  const key=['ps10k3',s.group,world,metres,o.key??o.onBeforeCompile?.toString()??''].join('|');
  return g.render.prepareMaterial(m,{key,wetness:o.wetness??!!s.ground,puddles:false,lodFade:o.lodFade,
    onBeforeCompile(shader,renderer){
      o.onBeforeCompile?.call(this,shader,renderer);
      Object.assign(shader.uniforms,uniforms);
      shader.vertexShader='varying vec3 psFPosition; uniform float psFSize;\n'+shader.vertexShader
        .replace('#include <project_vertex>','#include <project_vertex>\npsFPosition=cameraPosition+mvPosition.xyz*mat3(viewMatrix);\n'+vertex);
      shader.fragmentShader=src+'\n'+shader.fragmentShader
        .replace('#include <map_fragment>',setup+finishes[s.group]+finish)
        .replace('#include <roughnessmap_fragment>','float roughnessFactor=finishF;')
        .replace('#include <metalnessmap_fragment>','float metalnessFactor=metalF;')
        .replace('#include <aomap_fragment>','reflectedLight.indirectDiffuse*=1.-residue*.39;')
        .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
          normal=normalize(normal+tbn[0]*slopeF.x+tbn[1]*slopeF.y);`)
        .replace('#include <lights_physical_fragment>',s.film?`#include <lights_physical_fragment>
          #ifdef USE_IRIDESCENCE
            material.iridescenceThickness=thicknessF;
          #endif`:'#include <lights_physical_fragment>');
      g.materials.specularAA?.apply(shader,'future');
    }
  });
}
