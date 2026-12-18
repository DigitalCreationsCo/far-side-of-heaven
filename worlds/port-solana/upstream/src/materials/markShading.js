// One marks program for original gameplay and streamed street marks.
// When the inner surface matters, evaluate the same height maps as the
// opaque pass. There is no framebuffer read, polygon clipping or depth copy.
const common=/* glsl */ `
varying vec2 vPsLocal,vPsStreet;
varying vec4 vPsHit;
varying float vPsSlot,vPsFade;
uniform float psPools;
uniform sampler2D psStreetHeight,psPlasterHeight;
float psMarkNoise(vec2 p){
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  vec4 x=fract((i.x+vec4(0.,1.,0.,1.))*.1031);
  vec4 y=fract((i.y+vec4(0.,0.,1.,1.))*.0973);
  vec4 k=(x+19.19)*(y+3.17),v=fract(k*(x+y+k));
  return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);
}
`;
const finish=/* glsl */ `
  int mark=int(vPsSlot+.5);
  float psPool=mark==9?1.:0.;
  vec3 hit=vPsHit.xyz;
  float id=vPsHit.w;
  float nearEye=distance(hit,cameraPosition);
  float closeMark=1.-smoothstep(1.37,3.,nearEye);
  float film=.84;
  vec2 relief=vec2(0.);
  vec2 local=vPsLocal;
  vec2 slab=abs(dFdx(hit).x)+abs(dFdy(hit).x)>abs(dFdx(hit).z)+abs(dFdy(hit).z)?hit.xy:hit.zy;
  vec2 surfaceUv=slab*.25;
  vec4 plaster=texture2D(psPlasterHeight,surfaceUv);
  if(mark==8){
    // Greater fill against the lip. Turbulence shears the tails parallel
    // to the curb. The channel floor fills first between aggregate peaks.
    vec2 P=hit.xz;
    float mass=psMarkNoise(P*2.31+id);
    float fine=psMarkNoise(P*12.11);
    float sweep=psMarkNoise(local*vec2(4.,13.)+id+mass*.25);
    float narrow=psMarkNoise(local*vec2(9.,52.)+.64*mass+id);
    float crest=.52-mass*.095+.048*(fine-.5)+.16*(sweep-.5);
    float shore=local.y;
    float margin=min(local.x,1.-local.x);
    // Match signed lateral offset and distance down the road to the
    // underlying asphalt. The low seams collect drift before the aggregate.
    vec2 roadUV=vPsStreet*.25;
    vec4 street=texture2D(psStreetHeight,roadUV);
    float grain=(psMarkNoise(P*468.)-.5)*closeMark;
    float low=clamp(1.66*(.45-street.a)+.68*(1.-street.r),-.26,.55);
    float sand=smoothstep(.006,.26,margin)*smoothstep(.0,.17,1.-shore);
    float pile=shore-crest+.097*(narrow-.5)+.091*(fine-.5);
    float cover=smoothstep(-.27,.175,pile+.26*low+.035*grain);
    float tail=smoothstep(-.42,-.04,pile)*(.52*low+.21*sweep+.19*narrow);
    diffuseColor.a=sand*clamp(.93*cover+tail,0.,1.);
    float tone=.89+.13*mass+.112*(sweep-.5)+.115*grain+.088*(fine-.5);
    diffuseColor.rgb=vec3(.482,.343,.196)*tone*(1.-.18*low);
    relief=vec2(sweep-.5,grain)*.055;
    film=.88;
  }else if(mark==30||mark==31){
    // Each projected quad begins at a real junction. Its own seed changes
    // the number, position and spread of individual trails.
    bool iron=mark==31;
    float fall=1.-local.y;
    float haze=psMarkNoise(slab*vec2(11.,3.1)+id);
    float tooth=psMarkNoise(slab*vec2(75.,33.));
    float wander=psMarkNoise(vec2(fall*5.+id,fract(id*19.)*19.));
    float path=local.x+.014*(tooth-.5)+(.011+.058*fall)*(haze-.5);
    path+=fall*(wander-.5)*(iron?.093:.033);
    float w=iron?.081:.018;
    float b=iron?.41+.18*fract(id*17.):.102+.087*fract(id*19.);
    float c=iron?b+.069:.819+.074*fract(id*31.);
    float a=iron?b-.103:.231+.48*fract(id*71.);
    float wa=w*(.69+.78*fract(id*37.)+2.15*fall);
    float wb=w*(.86+.23*fract(id*89.)+2.87*fall);
    float spread=fall*(iron?.093:.045);
    float x=abs(path-b+spread),y=abs(path-c-spread*.81),z=abs(path-a+.37*spread);
    float core=exp(-x/wa)+(.19+.75*fract(id*53.))*exp(-y/wb)+.38*exp(-z/wa);
    float run=psMarkNoise(vec2(path*(iron?62.:123.),fall*1.8)+id);
    float trace=(.28+.72*run)*core;
    float line=exp(-min(x,y)/(.13*w+.0015))*(.23+.71*run);
    float wash=exp(-fall*6.)*(.14+.22*haze)+core*.36*fall*(.21+haze);
    float blend=smoothstep(.0,.093,min(local.x,1.-local.x))*(1.-smoothstep(.58,1.,fall+.113*(haze-.5)));
    diffuseColor.a=clamp((trace*1.23+.88*line+wash)*exp(-fall*(iron?1.54:1.84))*blend*(.67+.38*tooth+.5*(.53-plaster.a)),0.,.93);
    diffuseColor.rgb=iron?mix(vec3(.087,.032,.012),vec3(.36,.116,.03),haze):vec3(.109,.054,.023);
    // Oxide concentrates at the fixing. Capillary damp remains farther
    // down the wall, where it supports colonies between the paint grains.
    float wetTrack=smoothstep(.17,.81,core)*smoothstep(.31,.77,fall);
    float bio=wetTrack*smoothstep(.36,.71,.36*run+.46*haze+.18*tooth);
    float oxide=(iron?1.:.36)*exp(-4.6*fall)*smoothstep(.057,.42,trace);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.403,.112,.027),oxide);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.058,.076,.024),bio);
    diffuseColor.a=min(.9,diffuseColor.a+(.28*bio+.25*oxide)*blend);
    film=.91-.21*bio;
  }else if(mark==4||mark==12||mark==18||mark==22||mark==24||mark==25){
    float age=fract(id*71.3);
    float salt=psMarkNoise(slab*41.);
    float porous=psMarkNoise(slab*242.)*(1.-smoothstep(3.,10.,nearEye));
    float tooth=clamp(.41*(1.-plaster.r)+1.67*abs(plaster.a-.51)+.37*salt+.19*porous,0.,1.);
    float wear=psMarkNoise(slab*2.31+id)*.75+.25*salt;
    diffuseColor.a*=1.-(.13+.23*age)*tooth-.46*smoothstep(.61,.98,wear*age+.34*tooth);
    diffuseColor.rgb*=.99+.38*(plaster.a-.51)+.22*(salt-.5);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.469,.398),.11*age*wear);
    relief=(vec2(salt,porous)-.5)*.12;
    film=.77+.18*age;
  }else if(mark==0||mark==15){
    film=mix(.58,.29,psPools);
  }else if(mark==16||mark==29){
    film=mark==29?.38:.66;
    float pits=psMarkNoise(hit.xz*263.);
    diffuseColor.rgb*=1.+(pits-.5)*.44*closeMark;
    relief=vec2(pits-.5,psMarkNoise(hit.xz*134.1)-.5)*.08;
  }else if(mark==40){
    // Moulded palmettes in the unglazed face of the replacement sill.
    // The metal pin and the recessed arris preserve the casting boundary.
    vec2 pos=local*vec2(7.,1.);
    vec2 tile=vec2(fract(pos.x)-.5,.67*local.y-.061);
    float d=length(tile);
    float edge=min(local.y,1.-local.y);
    float az=atan(tile.x,max(.008,tile.y));
    float radial=cos(14.*az);
    float ridge=smoothstep(.047,.106,d)*(1.-smoothstep(.392,.46,d));
    float aa=max(.001,fwidth(d));
    float visible=1.-smoothstep(.043,.178,aa);
    float flute=(.5+.5*radial)*ridge*visible;
    float moulding=smoothstep(.012,.042,edge)*(1.-smoothstep(.106,.135,edge));
    float seam=1.-smoothstep(.004,.018+aa,7.*min(local.x,1.-local.x));
    float pin=1.-smoothstep(.034,.046+aa,length(vec2(7.*min(local.x,1.-local.x)-.127,local.y-.5)));
    diffuseColor=vec4(vec3(.776,.856,.828)*(.91-.36*flute+.14*moulding-.55*seam),1.);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.53,.252,.086),pin);
    relief=vec2(cos(az),-sin(az))*sin(14.*az)*ridge*visible*.296;
    relief.y+=.16*moulding*sign(local.y-.5);
    film=.241+.11*flute;
  }else if(mark==9)film=.08;
  else if(mark>=32)film=mark==36?.19:mark==37?.52:.42;
  diffuseColor.a*=vPsFade*mix(1.,psPools,psPool);
  #include <alphatest_fragment>
`;
export function shadeMarks(shader,game,library){
  shader.uniforms.psPools=game.uniforms.uPuddles;
  shader.uniforms.psStreetHeight={value:library.names.get('asphalt').ormMap};
  shader.uniforms.psPlasterHeight={value:library.names.get('stucco').ormMap};
  shader.vertexShader='attribute float psSlot;attribute vec3 psRoadFrame; varying vec2 vPsLocal,vPsStreet; varying vec4 vPsHit; varying float vPsSlot,vPsFade;\n'+shader.vertexShader
    .replace('#include <uv_vertex>',`#include <uv_vertex>
      vPsSlot=mod(floor(psSlot),64.);
      vPsFade=1.-fract(psSlot);vPsLocal=uv;
      vec3 anchor=instanceMatrix[3].xyz;
      vec2 delta=(instanceMatrix*vec4(position,0.)).xz;
      vec2 dir=vec2(sin(psRoadFrame.z),cos(psRoadFrame.z));
      vPsStreet=psRoadFrame.xy+vec2(dot(delta,vec2(-dir.y,dir.x)),dot(delta,dir));
      vPsHit=vec4((instanceMatrix*vec4(position,1.)).xyz,fract(dot(anchor,vec3(.1231,.737,.6937))));
      if(psSlot>=64.){
        float d=distance(cameraPosition,anchor);
        vPsFade*=1.-smoothstep(52.,87.,d);
        if(vPsSlot>=30.)vPsFade*=1.-smoothstep(20.,47.,d);
      }
      float atlasSlot=min(vPsSlot,39.);
      vMapUv=(vec2(mod(atlasSlot,4.),9.-floor(atlasSlot/4.))+.018+.964*uv)/vec2(4.,10.);`)
    .replace('#include <project_vertex>',`#include <project_vertex>
      if(vPsFade<.019||(vPsSlot==9.&&psPools<.01))gl_Position=vec4(2.,2.,2.,1.);`);
  shader.vertexShader='uniform float psPools;\n'+shader.vertexShader;
  shader.fragmentShader=common+shader.fragmentShader
    .replace('#include <alphatest_fragment>',finish)
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=film;`)
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      normal=normalize(normal+vec3(relief,0.));`);
}