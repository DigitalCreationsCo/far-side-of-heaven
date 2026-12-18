import * as THREE from 'three';

// The byte stored with each die identifies the substrate. Addresses 46..61
// select separate building schedules without allocating per-tower materials.
export const matter=future=>`
if(ak==26){
  // Receive the same rising edge as the last occupied floor. A slower
  // afterglow runs along each fin after the wave has crossed the coping.
  float crest=0.;
  #ifdef PS_FACADE_PULSE
    float arrived=psFacadeDelay(archPos);
    float hold=max(0.,arrived);
    crest=.42*psFacadeBand(arrived,archPos.y)+.81*exp(-abs(arrived-32.)*.013)
       +.24*smoothstep(58.,139.,hold)*exp(-abs(hold-139.)*.012);
  #endif
  archLight=diffuseColor.rgb*(.48+1.94*archNight)+vec3(.32,1.04,1.19)*crest;
  archSmooth=.186;archMetal=.31;
}else if(ak==35){
  // Immersion line stays in world space while the anodised hull heaves.
  vec2 surf=vec2(archPos.x+archPos.z*.76,archPos.y);
  vec3 spray=texture2D(archNoise,surf*vec2(.041,.163)).rgb;
  float tide=archPos.y+.36*spray.r+.53*spray.b;
  float wet=1.-smoothstep(.31,1.37,tide);
  float scale=1.-smoothstep(.99,1.61,tide);
  float salt=(1.-smoothstep(1.2,2.86,tide))*spray.r;
  // Salt runoff follows gravity. Leave irregular colonies of sea lettuce
  // inside the splash band and a sharp darker wet edge at the wave line.
  vec3 foam=texture2D(archNoise,vec2(archUV.x*20.3,archPos.y*.411)).rgb;
  float rim=tide+.42*foam.g+.17*foam.b;
  float green=(1.-smoothstep(1.31,2.24,rim))*smoothstep(.157,.71,foam.r+.241*spray.g);
  float streak=smoothstep(.36,.72,spray.r*foam.b+.37*spray.g)*(1.-smoothstep(1.81,5.81,tide));
  float panels=fract(archUV.x*(24./3.45));
  float rib=1.-smoothstep(.004,.009+fwidth(archUV.x)*18.,min(panels,1.-panels));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.092,.074),.92*scale);
  diffuseColor.rgb*=1.-.39*salt-.49*rib+.07*spray.g;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.147,.051),green*.88);
  diffuseColor.rgb*=vec3(1.)-vec3(.23,.33,.38)*streak;
  float boot=smoothstep(1.78,1.82,tide)*(1.-smoothstep(1.95,1.98,tide));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.432,.196,.076),boot*.81);
  archSmooth=mix(.31,.118,wet);archMetal=.44-.24*scale;
  archSlope=(spray-.5)*(.04+.12*salt)+green*.26*(foam-.5);
}else if(ak==62){
  archMetal=.41;archSmooth=.22;
  ${future?.messageGLSL?'archLight=vec3(.91,2.86,2.97)*psMessage(archUV);':''}
}else if((ak>=36&&ak<62)||ak==63){
  vec3 N=normalize(cross(dFdx(archPos),dFdy(archPos)));
  vec3 V=normalize(cameraPosition-archPos);
  vec2 uv=archUV;
  vec2 tile=uv*vec2(.41,.19);
  float lightEdge=1.-abs(dot(N,V));
  vec3 grit=texture2D(archNoise,(uv+archPos.xy*.013)*.055).rgb-.5;
  vec2 seam=abs(fract(tile+.5)-.5)/max(vec2(.001),fwidth(tile));
  float joint=1.-smoothstep(.035,.68,min(seam.x,seam.y));
  float variation=occupancyHash(floor(tile));
  archMetal=.21;archSmooth=.32;
  if(ak==36){
    archMetal=.68;archSmooth=.124;
    diffuseColor.rgb*=.84+variation*.28;
    archSlope=vec3(.006*grit.x,.002*variation,.007*grit.z);
    ${future?'psCompute(uv*.085,archPos,V.xy*.24,diffuseColor.rgb,archSmooth,archLight);archLight*=.22;':''}
    diffuseColor.rgb*=1.-joint*.48;
    archLight+=vec3(.014,.041,.058)*lightEdge;
  }else if(ak==37||ak==44){
    archMetal=ak==37?.26:.79;
    archSmooth=(ak==37?.302:.246)+.048*grit.y;
    diffuseColor.rgb*=vec3(1.)+vec3(-.083,.042,.078)*lightEdge+(.067*variation-.047+.051*grit.x-.38*joint);
    archSlope=grit*.016;
  }else if(ak==39){
    float grain=texture2D(archNoise,uv*.0059).g;
    float bed=sin(uv.y*16.7+uv.x*.78+grain*13.)*(1.-smoothstep(.04,.22,fwidth(uv.y)));
    diffuseColor.rgb*=.886+.12*grain+.054*grit.y+.03*bed+.054*variation-.19*joint;
    archSlope=grit*.082;archMetal=.057;archSmooth=.565;
  }else if(ak>=40&&ak<=42){
    float wave=${future?'psMeridian(archPos)':'0.'};
    archLight=diffuseColor.rgb*(ak==40?57.:ak==41?.46+archNight*1.85+wave*1.36:8.+2.*archNight);
  }else if(ak==38||ak==63){
    archSmooth=.28;archMetal=.43;
    ${future?'psSmart(uv,archPos,diffuseColor.rgb,archSmooth,archLight);':''}
    diffuseColor.rgb*=.93+.058*variation-.36*joint;
    if(ak==63){
      // Wide sculpture ledges carry the signal along their reveal only.
      // Keeping the soffit dark preserves silhouettes as the wave crosses.
      float reveal=mix(.026,.138,smoothstep(.33,.91,1.-abs(N.y)));
      archLight*=mix(.61,reveal,archNight);
      archMetal=.23;archSmooth=max(.29,archSmooth);
    }
  }else if(ak>=46){
    ${future?.curtain?'psCurtain(uv,archPos,N,float(ak),diffuseColor.rgb,archSlope,archSmooth,archMetal,archLight);':`
    vec2 rooms=vec2(uv.x*.38,archPos.y*.259);
    vec2 local=fract(rooms);
    vec2 aa=min(fwidth(rooms),vec2(2.));
    float facade=1.-smoothstep(.28,1.6,aa.x);
    vec2 dist=min(local,1.-local);
    float vertical=1.-smoothstep(.004,.026+aa.x*.5,dist.x);
    float floorCap=1.-smoothstep(.039,.101+aa.y*.42,dist.y);
    float grille=max(vertical*facade,floorCap*(1.-smoothstep(.33,1.51,aa.y)));
    vec4 lamp=roomSchedule((ak<54?128.:96.)+mod(float(ak)*3.7,32.),rooms,archTime);
    float screen=occupancyHash(floor(rooms)+float(ak));
    float blind=step(.773,screen)*smoothstep(.48,.55+aa.y,local.y)*facade;
    float flick=.79+.32*screen;
    archLight=lamp.rgb*archNight*lamp.a*(.097+facade*.24)*flick*(1.-grille*.96)*(1.-blind*.7);
    diffuseColor.rgb*=flick*(.75+.25*facade)*(1.-grille*.65);
    diffuseColor.rgb+=blind*vec3(.027,.023,.015);
    archMetal=.51;archSmooth=.145+.055*screen+.23*grille;
    archSlope=vec3(.009*grit.x,.012*screen,.007*grit.y);
    ${future?'archLight+=vec3(.35,.73,.98)*psMeridian(archPos)*(.4+grille*.5);':''}`}
  }
}else`;

// A thin volume between real emitter rails. Back faces, scan lines, grazing
// reflections and a travelling interference fringe on the preservation film.
export function membrane(game,fade){
  const m=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:1,depthWrite:false,
    side:THREE.DoubleSide,blending:THREE.AdditiveBlending});
  m.forceSinglePass=true;
  game.render.prepareMaterial(m,{key:'archive-lattice',lodFade:fade,wetness:false,onBeforeCompile(sh){
    sh.uniforms.archClock=game.uniforms.uTime;
    sh.vertexShader='attribute float finish; varying float mode;varying vec3 aPos; varying vec2 aUv;\n'+
      sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\naPos=position;aUv=uv;mode=finish;');
    sh.fragmentShader='uniform float archClock; varying float mode;varying vec3 aPos; varying vec2 aUv;\n'+
      sh.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 n=normalize(cross(dFdx(aPos),dFdy(aPos)));
      float edge=1.-abs(dot(normalize(cameraPosition-aPos),n));
      float line=sin(19.*aPos.y-archClock*2.1);
      float sweep=pow(.5+.5*sin(aPos.y*.72+archClock*.76),54.);
      vec2 cell=abs(fract(aUv*vec2(2.,1.)+.5)-.5);
      float rail=1.-smoothstep(.006,.021,min(cell.x,cell.y));
      float s=mode>44.?.46+.17*line+.43*sweep:.021+.135*edge*edge+.064*sweep+.049*rail;
      diffuseColor.a=s;
      diffuseColor.rgb*=mode>44.?3.6:1.32;`);
    game.materials?.future?.applyMembrane?.(sh);
  }});
  return game.render.holo?.(m,{intensity:1,softness:.18,haze:.67,rim:.28})??m;
}
