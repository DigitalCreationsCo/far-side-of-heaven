import {districtGLSL} from '../materials/districts.js';

// Body coordinates remain stable when a hatch opens or a nacelle tilts.
// The wet layer and the metallic base have independent normal distributions.
const micro=/*glsl*/`
uniform float vhRain,vhWet;
float vhHash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));q+=dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
}
float vhNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(vhHash(i),vhHash(i+vec2(1.,0.)),f.x),mix(vhHash(i+vec2(0.,1.)),vhHash(i+1.),f.x),f.y);
}
// A contact line, an asymmetric lens and a moving specular crescent.
// Express the radius in material space so changing zoom never spawns drops.
vec3 vhBead(vec2 p,vec2 down,float shear,float density,float size,float px){
  vec2 id=floor(p);
  float key=vhHash(id);
  vec2 d=fract(p)-.5+.377*(vec2(vhHash(id+31.),vhHash(id.yx+114.))-.5);
  float r=.056+.202*key*key;
  float life=fract(vhClock*(.063+.041*key)+key*7.64);
  r*=size*(.54+.46*smoothstep(.01,.45,life)*(1.-smoothstep(.94,1.,life)));
  d-=down*(shear*.41*dot(d,down));
  d/=max(.002,r);
  float aa=min(.62,.42*px/max(.008,r));
  float w=(1.-smoothstep(.94-aa,1.02+aa,length(d)))*step(vhHash(id+8.23),density);
  return vec3(clamp(d,-1.,1.),w*(1.-smoothstep(.83,2.5,px/max(.004,r))));
}
// The tail left by coalescing drops is narrower at its dry end. Its drift
// follows gravity projected on the skin, rotating aft as airspeed builds.
vec3 vhRun(vec2 p,vec2 down,float size,float px){
  vec2 right=vec2(down.y,-down.x);
  vec2 uv=vec2(dot(p,right),dot(p,down))*vec2(13.,3.7);
  float seed=vhHash(vec2(floor(uv.x),33.));
  uv.y+=seed*29.-vhClock*(.11+seed*.293);
  vec2 id=floor(uv);
  float k=vhHash(id+211.);
  float y=.825-fract(uv.y);
  float x=fract(uv.x)-.5+.716*(k-.5)+.024*sin(26.*y+seed*31.)+.04*sin(11.*y+seed*47.);
  float w=.011+.029*size*(1.-smoothstep(.0,.53,y))+.027*exp(-y*y*625.);
  float profile=abs(x)/w;
  float a=(1.-smoothstep(.68,1.08+px*9./w,profile))*smoothstep(-.022,.0,y)*(1.-smoothstep(.17+.27*seed,.65,y));
  a*=step(.362,k)*(.58+.42*exp(-y*y*925.));
  return vec3(right*clamp(x/w,-1.,1.)-down*.26,a);
}
`;
const finish=/*glsl*/`
  vec3 vhV=normalize(vViewPosition);
  float vhAngle=1.-clamp(dot(vhV,normal),0.,1.);
  float vhPaint=vFinish.z;
  float vhClose=1.-smoothstep(5.,24.,length(vViewPosition));
  float vhWetMask=clamp(vhWet*.86+vhRain*.32,0.,1.);
  float vhPearly=0.;
  bool vhClear=vFinish.w<-1.5&&vFinish.w> -5.5;
  vec3 vhSlope=vec3(0.);
  float vhDrop=0.,vhRim=0.,vhLens=0.;
  if(vState.z>0.&&(vhPaint>.5||vhClear)){
    vec3 vhN=normalize(cross(dFdx(vShell),dFdy(vShell)));
    vec3 absN=abs(vhN);
    vec2 panel=absN.y>max(absN.x,absN.z)?vShell.xz:absN.x>absN.z?vShell.zy:vShell.xy;
    vec2 sx=dFdx(panel),sy=dFdy(panel);
    float footprint=max(length(sx),length(sy));
    if(vhPaint>.5){
      // Pearl shifts warm face colours towards champagne and cold face
      // colours towards blue-green as the reflector turns away.
      float temp=smoothstep(-.03,.17,diffuseColor.r-diffuseColor.b);
      vec3 pearl=mix(vec3(.50,.82,.94),vec3(1.,.64,.21),temp);
      diffuseColor.rgb*=mix(.83,1.07,smoothstep(.04,.52,vhAngle));
      diffuseColor.rgb=mix(diffuseColor.rgb,pearl,.142*vhAngle*vhAngle);
      metalnessFactor=.588;
      roughnessFactor=.267+vhDirt*.36-vhWetMask*.088;
      if(footprint<.009){
        float dust=vhHash(floor(panel*1070.+.31));
        vhPearly=(dust-.5)*(1.-smoothstep(.001,.009,footprint));
        diffuseColor.rgb*=1.+.082*vhPearly;
        normal=normalize(normal+vec3(vhPearly,(vhHash(floor(panel*937.))-.5)*vhClose,0.)*.029);
      }
    }else{
      float edge=pow(vhAngle,3.);
      metalnessFactor=.39;
      roughnessFactor=.072-vhWetMask*.016;
      diffuseColor.rgb=vec3(.024,.064,.078)*(.75+.65*edge);
      diffuseColor.a=clamp(.417+.453*edge+.08*vhNight,.31,.88);
    }
    if(footprint<.016){
      vec2 peel=panel*113.;
      vec2 bumps=vec2(vhNoise(peel),vhNoise(peel+19.36))-.5;
      bumps*=.011*vhPaint*(1.-smoothstep(.002,.016,footprint));
      if(vhWetMask>.05&&vhClose>.001){
        float flow=smoothstep(3.,56.,vSpeed);
        vec3 force=vec3(0.,-1.,-.13-flow*4.);
        vec3 along=force-vhN*dot(vhN,force);
        vec2 projected=absN.y>max(absN.x,absN.z)?along.xz:absN.x>absN.z?along.zy:along.xy;
        vec2 down=projected/max(.001,length(projected));
        float slope=sqrt(max(0.,1.-absN.y*absN.y));
        float wind=flow*clamp(.18+.57*absN.z+.67*smoothstep(.45,2.35,vShell.z),0.,1.);
        float sweep=(abs(vFinish.w+2.)<.25)?(1.-smoothstep(.46,.69,abs(vShell.x))):0.;
        float density=vhWetMask*(1.-.82*wind)*(1.-.73*sweep);
        float radius=(1.-.64*wind)*(1.-.52*sweep);
        vec3 drop=vhBead(panel*24.,down,.35*slope+.42*flow,.7*density,radius,24.*footprint);
        vec3 small=vhBead(panel*58.+4.3,down,.2*slope+.38*flow,.67*density,radius,58.*footprint);
        if(small.z>drop.z)drop=small;
        if(footprint<.0026){
          vec3 mist=vhBead(panel*121.-21.,down,.25*flow,.37*density,radius,121.*footprint);
          if(mist.z>drop.z)drop=mist;
        }
        vec3 trail=vhRun(panel,down,radius,footprint);
        trail.z*=density*max(flow,smoothstep(.055,.68,slope));
        bool stream=trail.z>drop.z;
        if(stream)drop=trail;
        vhDrop=drop.z*vhClose*(1.-smoothstep(.002,.009,footprint));
        vec2 screenD=vec2(dot(drop.xy,sx/max(1.e-6,length(sx))),dot(drop.xy,sy/max(1.e-6,length(sy))));
        float f=dot(drop.xy,drop.xy);
        vec2 sunSpot=screenD-vec2(-.32,.478);
        float pin=exp(-48.*dot(sunSpot,sunSpot));
        float cusp=exp(-27.*(f-.61)*(f-.61))*smoothstep(.27,.85,-screenD.y);
        float edgeOfRun=stream?smoothstep(.14,.67,screenD.x-.71*screenD.y)*.473:0.;
        vhRim=vhDrop*(2.83*pin+.62*cusp+edgeOfRun);
        vhLens=vhDrop*(.79-.31*min(1.,f));
        bumps+=.57*drop.xy*vhDrop;
        diffuseColor.rgb*=1.-.39*vhDrop-.081*vhWetMask;
        if(vhClear)diffuseColor.a+=vhDrop*.367;
      }
      vec3 grad=vec3(dot(bumps,sx/max(1.e-6,length(sx))),dot(bumps,sy/max(1.e-6,length(sy))),0.);
      vhSlope=grad-normal*dot(normal,grad);
      normal=normalize(normal+vhSlope*.82);
      #ifdef USE_CLEARCOAT
        clearcoatNormal=normalize(clearcoatNormal+vhSlope);
      #endif
    }
  }
`;
const surface=/*glsl*/`
  if(vState.z>0.&&abs(vFinish.w+14.)<.25){
    // Satin machining marks across the selector and yoke.
    vec2 st=vec2(vShell.x+.113*vShell.z,vShell.y-.22*vShell.z);
    float scratch=vhNoise(st*vec2(68.,1642.));
    diffuseColor.rgb*=1.+.52*(scratch-.5)*(1.-smoothstep(.5,1.5,length(vViewPosition)));
  }
  if(vState.z>0.&&abs(vFinish.w+15.)<.25){
    vec2 hide=vShell.xz+vec2(.22,1.65)*vShell.y;
    float pebble=vhNoise(hide*431.+.8*vhNoise(hide*167.))-.5;
    diffuseColor.rgb*=1.+(.58*pebble+.127*(vhHash(floor(hide*1095.))-.5))*(1.-smoothstep(.5,1.7,length(vViewPosition)));
  }
  if(abs(vFinish.w+16.)<.25){
    if(fract(vLabel.x*96.)>.645)discard;
  }
  if(vState.z>0.&&abs(vFinish.w+11.)<.25){
    vec2 p=vShell.xz+vShell.y*vec2(.16,.73);
    // Bias-cut 2x2 twill, smoothly filtered beyond macro range.
    vec2 twill=mat2(.707,-.707,.707,.707)*p*344.;
    float dir=step(1.99,mod(floor(twill.x)-floor(twill.y),4.));
    float fibre=cos(6.283*mix(twill.x,twill.y,dir));
    float closeWeave=1.-smoothstep(.31,1.39,length(fwidth(twill)));
    float dust=vhNoise(p*6.76)*.61+.39*vhNoise(p*59.);
    float grime=vhDirt*(.423+.75*dust);
    diffuseColor.rgb=mix(diffuseColor.rgb*(1.+(.206*fibre+.22*(dir-.5))*closeWeave),vec3(.081,.063,.039),grime);
  }
  if(vState.z>0.&&abs(vFinish.w+13.)<.25){
    float tool=vhNoise(vShell.yz*vec2(286.,61.));
    float scuff=smoothstep(.48,.87,tool)*(.61+.34*vState.y);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.637,.667,.65),scuff);
  }
  if(vState.z>0.&&abs(vFinish.w+12.)<.25){
    float depth=vLabel.y+.024*sin(41.*vShell.x)+.013*sin(115.*vShell.y);
    vec3 film=mix(vec3(.54,.391,.185),vec3(.423,.146,.079),smoothstep(.04,.37,depth));
    film=mix(film,vec3(.145,.09,.248),smoothstep(.342,.553,depth));
    film=mix(film,vec3(.052,.187,.352),smoothstep(.507,.746,depth));
    film=mix(film,vec3(.279,.317,.334),smoothstep(.702,.974,depth));
    diffuseColor.rgb=film*(.83+.126*sin(depth*252.));
  }
  if(abs(vFinish.w+10.)<.25){
    vec2 uv=mat2(.777,-.63,.63,.777)*vLabel*31.;
    vec2 fw=max(fwidth(uv),vec2(.0001));
    vec2 wires=1.-smoothstep(vec2(.022),.024+fw*.62,abs(fract(uv)-.5));
    float coverage=max(wires.x,wires.y);
    if(coverage<.68||max(fw.x,fw.y)>.568)discard;
    diffuseColor.rgb*=.53+.51*abs(cos((uv.x+uv.y)*3.1416));
  }
`;
// The two curved projection combs are physically separated from the digits.
// All graphics and real speed/altitude fields share the glazing draw.
const reprojection=/*glsl*/`
  if(vFinish.w>20.5&&vFinish.w<23.5){
    if((int(round(vState.x))&2048)==0)discard;
    vec2 uv=vec2(vLabel.x+2.,vLabel.y);
    vec2 tc;
    if(vFinish.w>22.5){
      float glyphs=uv.y>1.?4.:3.;
      uv.y=mod(uv.y,2.);
      float place=floor(min(glyphs-.001,uv.x*glyphs));
      float number=mod(floor(round(abs(vSpeed))/pow(10.,glyphs-1.-place)),10.);
      tc=vec2((10.+fract(uv.x*glyphs)*48.)/1024.,1.-(1286.+76.*number-uv.y*71.)/2048.);
    }else{
      tc=vec2((3.+uv.y*92.)/1024.,1.-(128.+544.*(round(vFinish.w)-21.)+530.*uv.x)/2048.);
    }
    vec4 mark=texture2D(vhAtlas,tc);
    if(mark.a<.028)discard;
    diffuseColor.a=.9*mark.a;
    outgoingLight=mark.rgb*(vFinish.w>22.5?vec3(.56,1.,.911):vec3(1.))*mix(3.8,1.42,vhNight);
  }
`;
export function coat(shader,game,panes){
  const probes=game.materials?.future?.districts??game.materials?.districts;
  const local=!!probes?.uniforms;
  if(local)Object.assign(shader.uniforms,probes.uniforms);
  shader.uniforms.vhRain=game.uniforms.uRain||{value:0};
  shader.uniforms.vhWet=game.uniforms.uWetness||{value:0};
  shader.fragmentShader=shader.fragmentShader
    .replace('void main() {',micro+(local?districtGLSL:'')+'\nvoid main() {')
    .replace('#include <alphamap_fragment>',surface+'\n#include <alphamap_fragment>')
    .replace('#include <clearcoat_normal_fragment_maps>','#include <clearcoat_normal_fragment_maps>\n'+finish)
    .replace('#include <opaque_fragment>',`
      if(vState.z>0.&&(vhClear||vhPaint>.5)){
        float edge=pow(vhAngle,4.);
        float spec=vhClear?.232+.45*edge:.125+.54*edge;
        ${local?`
          vec3 P=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;
          vec3 R=(vec4(reflect(-vhV,normalize(normal+vhSlope*.26)),0.)*viewMatrix).xyz;
          vec4 imagePS=psLocalImage(psDistrictSite(P),P,R,vhNight);
          float weight=imagePS.a*(vhClear?.892:.723);
          outgoingLight*=1.-weight*spec*1.36;
          outgoingLight+=weight*spec*imagePS.rgb;
        `:''}
        outgoingLight*=1.-vhLens;
        outgoingLight+=vhRim*vec3(.786,.936,1.)*(1.-.81*vhNight);
        outgoingLight+=max(0.,vhPearly-.416)*totalSpecular*1.74;
      }
      ${panes?reprojection:''}
      #include <opaque_fragment>
    `);
}
