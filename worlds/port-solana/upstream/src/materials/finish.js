import * as T from 'three';
import {roomShader} from './rooms.js';
import {weathering} from './weathering.js';
import {glassBlock} from './glass.js';
import {microLayer,microMaps,microNormal,civicWear} from './close.js';

const macroGLSL=/* glsl */ `
float psHash(vec2 p) {
  vec3 q=fract(p.xyx*.1031);
  q+=dot(q,q.yzx+31.37);
  return fract((q.x+q.y)*q.z);
}
float psNoise(vec2 p) {
  vec2 i=floor(p),a=fract(p);
  a=a*a*(3.-2.*a);
  return mix(mix(psHash(i),psHash(i+vec2(1.,0.)),a.x),
    mix(psHash(i+vec2(0.,1.)),psHash(i+1.),a.x),a.y);
}`;

// Keep the engine's hooks (including normal_fragment_maps) in place. A single
// filtered ORM fetch feeds direct, indirect and specular occlusion.
export function finish(game,m,s,o,rooms) {
  const tri=!!(o.triplanar||s.car), world=o.triplanar||o.world||o.worldSpace;
  const projection=world||o.meters;
  const exposure=o.weathering??([1,2,5,6,7,8,10,13].includes(s.id)&&m.userData.surface!=='plastic'&&m.userData.surface!=='curb');
  const patina=!!exposure;
  const macro=(o.variation===false?0:o.variation??s.macro) || 0;
  const vary=macro&&s.vary&&!tri;
  const paintFilm=s.id===30, road=s.id===0||s.id===32;
  const block=s.id===19;
  const customNormal=vary||tri||paintFilm||block;
  const layer=microLayer(s.id);
  const close=layer>=0&&!!game.materials.detail;
  let response='';
  const options={
    psSize:{value:1/Math.max(.001,o.scale??s.scale)},
    psVariation:{value:new T.Vector2(macro,+!!s.aged)},
  };
  let vs='',fs='uniform float psHasMetal;\n',uv='',map='',normal='',lit='',rough='';
  options.psHasMetal={value:Number((s.id>=10&&s.id<=14)||[18,19,28,29,31].includes(s.id))};
  if(world||macro||patina||block||s.stripes){
    vs+='varying vec3 vPsP;\n';
    fs+='varying vec3 vPsP;\n';
    uv+='vPsP=cameraPosition+mvPosition.xyz*mat3(viewMatrix);\n';
  }
  if(projection){
    vs+='uniform float psSize;\n';
    if(world){
      uv+=`
        vec3 psAbs=abs(transformedNormal*mat3(viewMatrix));
        vec2 psUv=psAbs.y>max(psAbs.x,psAbs.z)?vec2(vPsP.x,-vPsP.z):
          (psAbs.x>psAbs.z?vec2(-vPsP.z,vPsP.y):vPsP.xy);
      `;
    }else uv+='vec2 psUv=uv;\n';
    uv+=`
      vMapUv=psUv*psSize; vNormalMapUv=vMapUv; vRoughnessMapUv=vMapUv;
      vMetalnessMapUv=vMapUv; vAoMapUv=vMapUv;
    `;
  }
  if(s.offset){
    options.psOffset={value:new T.Vector2(...s.offset)};
    vs+='uniform vec2 psOffset;\n';
    uv+='vMapUv+=psOffset; vRoughnessMapUv+=psOffset; vNormalMapUv+=psOffset;\n';
  }
  if(s.car) {
    // Vehicle UVs can belong entirely to the label atlas. The 3D finish
    // remains locked to the original body coordinates even on opening doors.
    vs+='varying vec3 psBody;\n';
    fs+='varying vec3 psBody;\n';
    uv+='psBody=position;\n';
  }
  if(macro||s.car||s.room)fs+=macroGLSL;
  if(macro){
    fs+='uniform vec2 psVariation;\n';
    map+=`
      vec2 psGround=vPsP.xz+vPsP.y*vec2(.739,-.862);
      float psLow=psNoise(psGround*.059+28.9);
      float psMid=psNoise(psGround*.53+psLow*.71);
      float psDirt=psNoise(psGround*1.48-psMid*.83);
      float psTint=psLow*.65+psMid*.57+psDirt*.26-.74;
    `;
  }
  if(tri){
    fs+='uniform float psSize;\n';
    map+=`
      vec3 psCoord=${s.car?'psBody':'vPsP'};
      vec3 psN=normalize(cross(dFdx(psCoord),dFdy(psCoord)));
      vec3 psAxis=pow(abs(psN),vec3(5.));
      psAxis/=dot(psAxis,vec3(1.));
      vec3 psT=psCoord*psSize;
      vec2 psX=vec2(-psT.z,psT.y), psY=vec2(psT.x,-psT.z), psZ=psT.xy;
      vec4 psCol=psAxis.x*texture2D(map,psX)+psAxis.y*texture2D(map,psY)+psAxis.z*texture2D(map,psZ);
      vec4 psORM=psAxis.x*texture2D(roughnessMap,psX)+psAxis.y*texture2D(roughnessMap,psY)+psAxis.z*texture2D(roughnessMap,psZ);
    `;
    normal+=`
      vec2 psNX=(texture2D(normalMap,psX).xy*2.-1.)*normalScale;
      vec2 psNY=(texture2D(normalMap,psY).xy*2.-1.)*normalScale;
      vec2 psNZ=(texture2D(normalMap,psZ).xy*2.-1.)*normalScale;
      vec3 psSlope=psAxis.x*vec3(0.,psNX.y,-psNX.x)+psAxis.y*vec3(psNY.x,0.,-psNY.y)+psAxis.z*vec3(psNZ,0.);
    `;
    if(s.car) {
      // Transfer the local gradient to view space via corresponding screen
      // derivatives. This avoids extra instance matrix varyings and UV poles.
      normal+=`
        vec3 psA=normalize(dFdx(psCoord));
        vec3 psB=normalize(-dFdx(vViewPosition));
        vec3 psF=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
        vec3 psEye=mat3(psB,cross(psF,psB),psF)*transpose(mat3(psA,cross(psN,psA),psN))*psSlope;
        normal=normalize(normal+psEye);
      `;
    }else normal+='normal=normalize(normal+mat3(viewMatrix)*psSlope);\n';
  }else{
    map+=`
      vec4 psCol=texture2D(map,vMapUv);
      vec4 psORM=texture2D(roughnessMap,vRoughnessMapUv);
    `;
    if(vary){
      options.psRotation={value:s.vary==='vertical'?new T.Vector4(-1.18,0,0,1.31):new T.Vector4(.623,.947,-.947,.623)};
      fs+='uniform vec4 psRotation;\n';
      map+=`
        mat2 psRotate=mat2(psRotation.xy,psRotation.zw);
        vec2 psAlt=psRotate*vMapUv+vec2(.586,.212)+vec2(psLow,psMid)*.047;
        float psBlend=smoothstep(.215,.788,psMid*.68+psDirt*.32);
        psCol=mix(psCol,texture2D(map,psAlt),psBlend);
        psORM=mix(psORM,texture2D(roughnessMap,psAlt),psBlend);
      `;
      normal+=`
        vec2 psBase=texture2D(normalMap,vNormalMapUv).xy*2.-1.;
        vec2 psOther=texture2D(normalMap,psAlt).xy*2.-1.;
        psOther=transpose(psRotate)*psOther;
        vec3 psGradient=vec3(mix(psBase,psOther,psBlend),1.);
        // A finer band of slopes carries aggregate beyond the base tile's
        // texel density. Hardware mips remove it at distance.
        psGradient.xy+=(texture2D(normalMap,vMapUv*4.71).xy-.5)*.73;
        psGradient.z=sqrt(max(.025,1.-dot(psGradient.xy,psGradient.xy)));
        psGradient.xy*=normalScale;
        normal=normalize(tbn*psGradient);
      `;
    }
  }
  if(macro){
    // Physical bonds stay aligned. Vary individual stone, board and block
    // colours by the unwrapped course number to break repetition on long runs.
    const grid=({2:[2,2,0],3:[10,16,.5],6:[16,48,.5],7:[10,20,.5],9:[22,0,0],
      13:[15,0,0],15:[20,12,0],16:[13,22,.5],36:[4,0,0]})[s.id];
    options.psBond={value:new T.Vector3(...(grid??[0,0,0]))};
    fs+='uniform vec3 psBond;\n';
    if(!tri)map+=`
      if(psBond.x>0.){
        vec2 course=vMapUv*psBond.xy;
        float fade=1.-smoothstep(.21,.9,max(fwidth(course.x),fwidth(course.y)));
        course.x+=psBond.z*mod(floor(course.y),2.);
        float piece=psHash(floor(course)+37.)-.5;
        psCol.rgb*=1.+piece*fade*vec3(.213,.246,.294);
        psORM.g+=piece*.103*fade;
      }
    `;
  }
  if(macro)map+=`
    psCol.rgb*=1.+psVariation.x*psTint*vec3(1.03,1.17,1.39);
    psORM.g=clamp(psORM.g+psTint*.19*psVariation.x,.048,1.);
    psCol.rgb*=1.+psVariation.y*(.12+.39*psTint-.41*smoothstep(.62,.93,psDirt));
  `;
  if(patina) {
    options.psWear={value:new T.Vector3(o.groundY??1.95,exposure===true?(s.aged?1.3:1):Number(exposure),Number(s.id===5))};
    fs+='uniform vec3 psWear;\n'+weathering.glsl+'\n';
    map+=`
      vec3 psFace=normalize(cross(dFdx(vPsP),dFdy(vPsP)));
      float psAbrasion=psWeather(psCol.rgb,vPsP,psFace,psWear.x,psWear.y);
      psORM.g=clamp(psORM.g+psAbrasion*.139,.044,1.);
      psORM.b*=1.-min(.49,psAbrasion*.32);
      vec3 psFillSlope=vec3(0.);
      if(psWear.z>.5)psConserve(vPsP,psFace,psCol.rgb,psORM.g,psFillSlope);
    `;
  }
  if(patina)normal+='normal=normalize(normal+mat3(viewMatrix)*psFillSlope);\n';
  if(block){
    fs+=glassBlock.glsl+'\n';
    map+=`
      vec3 psBlockSlope=vec3(0.),psBlockGlow=vec3(0.);
      float psBlockRough=.21,psBlockMetal=.35;
      psGlassBlock(vMapUv*10.,vPsP,psCol.rgb,psBlockSlope,psBlockRough,psBlockMetal,psBlockGlow);
      psORM.g=psBlockRough;psORM.b=psBlockMetal;
      totalEmissiveRadiance+=psBlockGlow;
    `;
    normal+='normal=normalize(normal+mat3(viewMatrix)*psBlockSlope);\n';
  }
  if(s.stripes) {
    const canvas=game.materials.canvas;
    Object.assign(options,canvas.uniforms);
    options.psStripe={value:new T.Color(o.stripeColor??0xe8e3ce)};
    options.psBands={value:o.stripes??6};
    fs+='uniform vec3 psStripe;uniform float psBands;\n'+canvas.glsl+'\n';
    map+=`
      vec2 psPanel=vec2(vMapUv.x*max(psBands,1.),vMapUv.y);
      float stripe=step(.5,psBands)*smoothstep(-.035,.035,cos(psPanel.x*3.14159));
      vec3 psCanvasSlope=vec3(0.),psClothGlow=vec3(0.);
      diffuseColor.rgb=mix(diffuseColor.rgb,psStripe,stripe);
      psCanvas(psPanel,vPsP,diffuseColor.rgb,psCanvasSlope,psORM.g,psClothGlow);
      totalEmissiveRadiance+=psClothGlow;
    `;
    normal+='normal=normalize(normal+mat3(viewMatrix)*psCanvasSlope);\n';
  }
  if(paintFilm){
    // The mesh UV spans the stripe independently of the projected grain.
    vs+='varying vec2 psFilm;\n'; fs+='varying vec2 psFilm;\n';
    uv+='psFilm=uv;\n';
    options.psAsphalt={value:game.materials.texture('asphalt').map};
    options.psGrit={value:game.materials.texture('asphalt').normalMap};
    fs+='uniform sampler2D psAsphalt,psGrit;\n';
    map+=`
      vec2 grainUV=vMapUv*.5;
      float psStone=texture2D(psAsphalt,grainUV).r;
      float voids=1.-smoothstep(.011,.054,psStone);
      psCol.rgb*=clamp(.71+psStone*2.92,.71,1.14);
      psCol.a-=.51*voids;
      vec2 filmEdge=min(abs(psFilm),abs(1.-psFilm));
      float distress=1.-smoothstep(.0,.083,min(filmEdge.x,filmEdge.y));
      psCol.a-=distress*(.35+.18*${macro?'psMid':'.5'});
      psCol.rgb*=1.-distress*.19;
    `;
    if(!tri)normal+=`
      vec2 psRelief=(texture2D(psGrit,grainUV).xy*2.-1.)*.74+
                    (texture2D(normalMap,vMapUv).xy*2.-1.)*.51;
      normal=normalize(tbn*vec3(psRelief*normalScale,sqrt(max(.03,1.-dot(psRelief,psRelief)))));
    `;
    // Retroreflection peaks when the directional key is behind the camera.
    fs+='uniform vec3 psBeam;\n';options.psBeam=game.uniforms.uSunDir;
    response+=`
      vec3 psToEye=normalize(vViewPosition)*mat3(viewMatrix);
      float psReturn=pow(max(.0,dot(psToEye,psBeam)),16.);
      outgoingLight+=reflectedLight.directDiffuse*(.048+.219*psReturn);
    `;
  }
  if(road){
    fs+='uniform float psRoadWater;\n';options.psRoadWater=game.uniforms.uWetness;
    response+=`
      // Porous, oxidized asphalt scatters sky highlights. Preserve full
      // highlights and puddle reflections once the surface film is wet.
      float psDry=1.-smoothstep(.01,.52,psRoadWater);
      outgoingLight-=.47*psDry*reflectedLight.indirectSpecular;
    `;
    if(s.aged)map+='psCol.rgb*=vec3(1.31,1.34,1.385);\n';
  }
  if(close){
    const size=o.scale??s.scale;
    options.psMicro={value:game.materials.detail};
    options.psMicroK={value:new T.Vector4(layer,size*(layer===3?4.2:2.36),[.73,1.18,.74,.82,.76,.73][layer],+(s.id===2||m.userData.surface==='curb'))};
    fs+='uniform highp sampler2DArray psMicro;uniform vec4 psMicroK;\n';
    map+=microMaps;
  }
  map+='diffuseColor*=psCol;\n';
  if(s.car) {
    options.psDust={value:o.dirt??o.dust??.1};
    options.psFlake={value:Number(o.flake??1)};
    options.psPaintTarget={value:o.roughness==null?0:1};
    options.psWetBody=game.uniforms.uWetness??{value:0};
    options.psRainBody=game.uniforms.uRain??{value:0};
    fs+='uniform float psDust,psFlake,psWetBody,psRainBody,psPaintTarget;\n';
    map+=`
      vec2 psDustUV=psBody.xy+psBody.z*vec2(.62,-.71);
      float psGrime=psDust*(1.-smoothstep(-.38,.61,psBody.y))*
        (.19+.44*psNoise(22.*psDustUV)+.37*psNoise(131.*psDustUV.yx+psBody.xz*47.));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.182,.14,.092),psGrime*.64);
      // Separate base pigment, aluminium flecks and the outer wet film.
      vec2 psSheet=abs(psN.y)>max(abs(psN.x),abs(psN.z))?psBody.xz:
          abs(psN.x)>abs(psN.z)?psBody.zy:psBody.xy;
      vec2 psDx=dFdx(psSheet),psDy=dFdy(psSheet);
      float psRadius=max(length(psDx),length(psDy));
      float psWet=clamp(.86*psWetBody+.32*psRainBody,0.,1.);
      float psPearl=(psHash(floor(psSheet*938.))-.5)*(1.-smoothstep(.00058,.0031,psRadius))*psFlake;
      diffuseColor.rgb*=1.+.097*psPearl-.092*psWet;
      psORM.g=clamp(psORM.g+psGrime*.51-.093*psWet,.105,1.);
      float psAngle=1.-clamp(abs(dot(normalize(vViewPosition),normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))))),0.,1.);
      vec3 psGlaze=mix(vec3(.43,.77,.89),vec3(1.,.61,.26),smoothstep(-.03,.17,diffuseColor.r-diffuseColor.b));
      diffuseColor.rgb=mix(diffuseColor.rgb,psGlaze,.124*psAngle*psAngle*min(1.,psFlake));
    `;
    normal+=`
      // Project orange peel and sessile water caps from body to view
      // space. Mip out individual flakes before the binder goes smooth.
      vec2 psPeel=vec2(psNoise(psSheet*117.),psNoise(psSheet*117.+43.71))-.5;
      psPeel*=.016*(1.-smoothstep(.0018,.013,psRadius));
      vec2 psCell=floor(psSheet*68.);
      float psSeed=psHash(psCell);
      vec2 psBead=(fract(psSheet*68.)-.5+.29*(vec2(psHash(psCell+26.),psSeed)-.5))/(.081+.178*psSeed);
      float psDrop=(1.-smoothstep(.71,1.09,dot(psBead,psBead)))*smoothstep(.0,.22,psWet+psSeed-1.)
          *(1.-smoothstep(.001,.0097,psRadius));
      vec2 psRelief=psPeel+.423*psBead*psDrop;
      vec3 psCoat=vec3(dot(psRelief,psDx)/max(.000001,length(psDx)),
                       dot(psRelief,psDy)/max(.000001,length(psDy)),.0);
      psCoat-=normal*dot(normal,psCoat);
      normal=normalize(normal+.52*psCoat+.033*vec3(psPearl,-psPearl,.0));
      diffuseColor.rgb*=1.-psDrop*.21;
    `;
  }
  if(s.room||s.tube||s.screen){
    options.psDayFade=game.uniforms.uNight;options.psClock=game.uniforms.uTime;
  }
  if(s.room){
    fs+=roomShader;
    // Glass reflects the sky throughout the day. Reduce only the tinted
    // diffuse fill behind it, leaving Fresnel and the night look intact.
    response+=`
      outgoingLight-=(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)
         *.63*(1.-psFrame)*(1.-psDayFade);
    `;
    options.psCivilHour=game.materials.future.uniforms.psFacadeHour;
    options.psRooms={value:rooms};
    options.psVolume={value:new T.Vector4(o.width??2,o.height??2.6,o.depth??4,o.frame??.025)};
    options.psStyle={value:new T.Vector3(o.lit??.52,+!!o.office,game.rng('room:phase')()*213)};
    map+=`
      float psFrame,psReflect;
      totalEmissiveRadiance+=psRoom(vMapUv,vViewPosition,psFrame,psReflect);
      diffuseColor.rgb=mix(diffuseColor.rgb*.29*psReflect,vec3(.068,.074,.076),psFrame);
      psORM.g=mix(psORM.g,.371,psFrame);
      // On the windward side of the Key, evaporation leaves a broken
      // meniscus along the lower seals of the original window frames.
      vec3 psPaneP=cameraPosition-vViewPosition*mat3(viewMatrix);
      vec3 psPaneN=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)))*mat3(viewMatrix);
      float psBayAir=smoothstep(808.,854.,psPaneP.x)*(1.-smoothstep(929.,1017.,psPaneP.x));
      psBayAir*=max(0.,-psPaneN.x)*(1.-smoothstep(3.,15.,psPaneP.y));
      psBayAir*=1.-smoothstep(7.,21.,length(vViewPosition));
      if(psBayAir>.001){
        vec2 pane=fract(vMapUv);
        float end=min(pane.x,1.-pane.x);
        float lowRim=1.-smoothstep(.0,.23,pane.y);
        vec2 p=vec2(psPaneP.z+.21*psPaneP.x,psPaneP.y);
        float crystals=psNoise(p*vec2(81.,139.));
        float spot=psNoise(p*vec2(8.4,13.7)+.37*crystals);
        float rim=min(.63*end+.017,pane.y);
        float film=1.-smoothstep(.014,.037+.067*spot,rim+.013*crystals);
        float scale=psBayAir*film*(.35+.65*lowRim)*smoothstep(.46,.87,.59*spot+.41*crystals);
        psORM.g=min(.89,psORM.g+scale*.36);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.542,.517,.411),.31*scale);
      }
    `;
  }else if(s.tube||s.screen){
    fs+='uniform float psClock,psDayFade; uniform vec3 psPower;\n';
    options.psPower={value:new T.Vector3(o.nightOnly??!!s.tube,
      typeof o.flicker==='boolean'?Number(o.flicker):o.flicker??0,+!!s.tube)};
    lit+=`
      float psFacing=abs(dot(normal,normalize(vViewPosition)));
      float psPulse=.955+.045*sin(115.*psClock)-.71*step(.975,sin(psClock*7.41)*cos(psClock*23.5));
      float psLevel=mix(1.,mix(.018,1.,smoothstep(.035,.81,psDayFade)),psPower.x);
      float psCore=pow(psFacing,3.)*psPower.z;
      totalEmissiveRadiance=(totalEmissiveRadiance*(1.-.65*psPower.z+.65*psCore)+
         .125*psCore*max(max(emissive.r,emissive.g),emissive.b))*mix(1.,psPulse,psPower.y)*psLevel;
    `;
  }
  if(s.car){
    // Uniform overrides keep colour, dirt, flake and roughness on a single
    // physical program, including the opt-in artist roughness centre.
    rough='roughnessFactor=mix(roughnessFactor,clamp(roughness+(psORM.g-.28)*.43-.052*psWet,.046,1.),psPaintTarget);';
  }else if(o.roughness!=null){
    // Treat the override as centre roughness, retaining fine surface variation.
    rough='roughnessFactor=clamp(roughness+(psORM.g-.5)*.135,.045,1.);';
  }
  // Compile keys describe generated GLSL only. Tints and room options are uniforms.
  const key=['ps7',close,block,patina,road,road&&!!s.aged,paintFilm,!!s.offset,!!world,!!projection,tri,!!macro,!!vary,!!s.stripes,!!s.car,!!s.room,
    !!(s.tube||s.screen),!!rough,o.key??o.onBeforeCompile?.toString()??''].join('|');
  return game.render.prepareMaterial(m,{
    key,wetness:o.wetness??!!s.ground,puddles:o.puddles??!!s.puddles,lodFade:o.lodFade,
    onBeforeCompile(shader,renderer){
      o.onBeforeCompile?.call(this,shader,renderer);
      if(close&&macro)civicWear(shader,o.key);
      Object.assign(shader.uniforms,options);
      shader.vertexShader=vs+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n'+uv);
      shader.fragmentShader=fs+'\n'+shader.fragmentShader
        .replace('#include <map_fragment>',map)
        .replace('#include <opaque_fragment>',response+'\n#include <opaque_fragment>')
        .replace('#include <roughnessmap_fragment>','float roughnessFactor=roughness*psORM.g;'+rough)
        .replace('#include <metalnessmap_fragment>','float metalnessFactor=metalness*mix(1.,psORM.b,psHasMetal);')
        .replace('#include <aomap_fragment>',T.ShaderChunk.aomap_fragment.replace('texture2D( aoMap, vAoMapUv )','psORM'))
        .replace('#include <normal_fragment_maps>',(customNormal?normal+'\n#undef USE_NORMALMAP_TANGENTSPACE\n#include <normal_fragment_maps>':'#include <normal_fragment_maps>\n'+normal)+(close?microNormal:''))
        .replace('#include <clearcoat_normal_fragment_maps>',s.car?
          '#ifdef USE_CLEARCOAT\n clearcoatNormal=normalize(clearcoatNormal+.107*psEye+psCoat);\n#endif':
          '#include <clearcoat_normal_fragment_maps>')
        .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+lit);
      if(s.car)shader.fragmentShader=shader.fragmentShader.replace('#include <lights_physical_fragment>',`
        #include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoatRoughness=clamp(material.clearcoatRoughness+.101*psGrime-.037*psWet,.045,1.);
        #endif`);
      game.materials.specularAA?.apply(shader,s.car?'paint':s.room?'windows':'surfaces');
    }
  });
}
