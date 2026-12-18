// A single binding serves close-range normal, roughness and height detail.
// The layer and physical scale are uniforms, shared by shader variants.
import {heritageMask} from './heritage.js';
export function microLayer(id){
  if([0,30,32].includes(id))return 0;
  if([1,2,3,4,6,7,15,16,17,34,36].includes(id))return 1;
  if([5,8].includes(id))return 2;
  if([10,11,12,13,14,26,33].includes(id))return 3;
  if([9,23,24].includes(id))return 4;
  if([20,21,22,35,37].includes(id))return 5;
  return -1;
}
export const microMaps=/* glsl */ `
  vec2 psSlopeAtEye=vec2(0.);
  float psDetailFade=1.-smoothstep(3.,10.,length(vViewPosition));
  if(psDetailFade>.001){
    vec2 psSample=vMapUv*psMicroK.y;
    vec4 psGrain=texture(psMicro,vec3(psSample,psMicroK.x));
    float grain=(psGrain.a-.5)*psDetailFade;
    float sharp=clamp((psGrain.b-.63)*1.5,-.5,.48);
    psSlopeAtEye=(psGrain.rg-.5)*psMicroK.z*psDetailFade;
    psORM.g=clamp(psORM.g+psDetailFade*sharp*.15+grain*.27,.04,1.);
    psCol.rgb*=1.+grain*.42;
    if(psMicroK.w>.5){
      // Exposed aggregate and chips on either lip of the slab joints.
      vec2 grid=abs(fract(vMapUv*2.+.5)-.5);
      float joint=min(grid.x,grid.y);
      float lip=1.-smoothstep(.001,.018+max(.0,grain)*.038,joint);
      float chip=lip*smoothstep(.008,.091,grain+psDetailFade*(.5-psORM.a)*.31);
      psCol.rgb*=1.-chip*.47;
      psSlopeAtEye+=(psGrain.rg-.5)*chip*1.79;
      psORM.g=clamp(psORM.g+.11*chip,.12,.95);
    }
  }
`;
export const microNormal=/* glsl */ `
  normal=normalize(normal+tbn[0]*psSlopeAtEye.x+tbn[1]*psSlopeAtEye.y);
`;

// The city pavement hook publishes signed lateral distance and exact
// approach length. Preserve the locally shaded asphalt under abraded paint.
const stopWear=/* glsl */ `
  if(psSurvey.x>.01&&psDetailFade>.0&&psHeritage(psSite)){
    float kind=floor(psSurvey.w+.001);
    float across=abs(psRoute.x),inside=max(.0,across-psSurvey.y);
    float metres=psSurvey.z-psRoute.y;
    float d=kind==9.?metres:kind>=9.?psRoute.y:(psRoute.x>.0?metres:psRoute.y);
    float centre=mod(inside,3.4)-1.7;
    float lane=(1.-step(psSurvey.y+(psSurvey.y>.01?6.8:3.4),across))*step(psSurvey.y,across);
    if(kind>=9.)centre=mod(psRoute.x,3.4)-1.7;
    float wobble=.042*sin(psRoute.y*1.93+psRoute.x);
    float roll=abs(abs(centre+wobble)-.807);
    float track=1.-smoothstep(.065,.306,roll);
    float polish=(1.-smoothstep(.07,.54,roll))*psDetailFade*lane;
    float film=1.-smoothstep(.009,.41,abs(d-3.56));
    float idling=smoothstep(3.83,4.68,d)*(1.-smoothstep(7.1,12.6,d));
    if(kind==3.||kind>=5.&&kind<9.)idling=0.;
    float traffic=psDetailFade*lane;
    vec2 coords=psSite.xz;
    float abrasion=psNoise(coords*24.68+psNoise(coords*5.6));
    float pits=psNoise(coords*113.1);
    float split=psNoise(coords*9.7+.586*abrasion);
    float loss=track+(.55*abrasion+.33*pits+.43*split)-.72;
    float lift=traffic*smoothstep(.58,1.18,loss)*(.43+.47*film);
    float hasPaint=smoothstep(.034,.25,dot(diffuseColor.rgb-psUndercoat,vec3(.3,.57,.13)));
    float fluid=(.088+.43*split+.182*abrasion)*idling*exp(-centre*centre*2.38)*traffic;
    float leaks=smoothstep(.64,.91,.45*abrasion+.33*split+.22*pits);
    fluid+=leaks*.26*idling*traffic*exp(-centre*centre*4.7);
    diffuseColor.rgb=mix(diffuseColor.rgb,psUndercoat*.68,lift*hasPaint);
    diffuseColor.rgb*=1.-.104*polish-.12*track*traffic*idling-fluid;
    psORM.g=clamp(psORM.g-.23*polish-.29*fluid,.27,.97);
    psSlopeAtEye*=1.-.47*polish;
  }
`;
const slabWear=/* glsl */ `
  if(psDetailFade>.0&&psSurvey.x>.01){
    float lip=1.-smoothstep(.009,.083,min(abs(psRoute.x-.279),abs(psRoute.x)));
    vec2 p=psRoute;
    float pit=psNoise(p*49.7+.27*psNoise(p*11.1));
    float edge=lip*smoothstep(.42,.78,pit)*psDetailFade;
    float aggregate=smoothstep(.69,.84,psNoise(p*243.)+.14*pit)*psDetailFade;
    diffuseColor.rgb*=1.-.37*edge-.21*aggregate;
    psSlopeAtEye+=vec2(pit-.5,aggregate-.5)*(.22*edge+.09*aggregate);
    psORM.g=clamp(psORM.g+.17*edge-.08*aggregate,.16,.96);
  }
`;
export function civicWear(shader,key){
  if(!shader.fragmentShader.includes('varying vec4 psSurvey;'))return;
  if(key!=='city-sealcoat'&&key!=='city-paving')return;
  shader.fragmentShader=heritageMask+shader.fragmentShader
    .replace('#include <color_fragment>','vec3 psUndercoat=diffuseColor.rgb;\n#include <color_fragment>')
    .replace('#include <roughnessmap_fragment>',(key==='city-sealcoat'?stopWear:slabWear)+'\n#include <roughnessmap_fragment>');
}