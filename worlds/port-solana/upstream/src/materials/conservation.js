// The conservation layer is evaluated on the receiving wall after pigment,
// rainfall and dry plaster. Widths of the recessed reveals are in metres.
export const conservation=/* glsl */ `
void psConserve(vec3 P,vec3 N,inout vec3 pigment,inout float rough,inout vec3 slope){
  if(abs(N.y)>.54||!psHeritage(P))return;
  vec2 wall=vec2(abs(N.x)>abs(N.z)?P.z+.08*P.x:P.x-.08*P.z,P.y);
  vec2 pixel=fwidth(wall);
  float px=max(.0005,max(pixel.x,pixel.y));
  float nearWall=1.-smoothstep(.026,.094,px);
  if(nearWall<.001)return;
  // A replacement follows the surviving edge of a spall. Stepped straight
  // cuts are used on one side so the repair remains legible at street level.
  vec2 grid=wall*vec2(.639,.76);
  vec2 id=floor(grid);
  vec2 local=fract(grid)-.5;
  float sampleId=psPatinaNoise(id+vec2(43.52,16.17));
  float grain=psPatinaNoise(wall*41.3);
  float chip=psPatinaNoise(wall*9.65);
  float cavity=psPatinaNoise(wall*vec2(2.8,2.26)+.078*chip+.018*grain);
  float contour=.146*(chip-.5)+.035*(grain-.5)+.328*(cavity-.5);
  float fragment=psPatinaNoise(id+52.14);
  local+=vec2(.18,-.16)*(fragment-.5);
  float cut=max(abs(local.x)-.29,abs(local.y)-.349);
  float broken=length(local*vec2(.74+.61*fragment,1.35-.59*fragment))-.235+contour;
  // Only the replacement infill uses a saw cut. Eroded edges wander even
  // where the missing render reaches the limit of its local survey cell.
  float eroded=cut+.117*(chip-.64)+.047*(grain-.5);
  float dist=max(mix(eroded,cut,smoothstep(.47,.72,fragment)),broken+.28*(.689-sampleId));
  float inner=1.-smoothstep(-px,px,dist);
  float zone=smoothstep(.51,.618,sampleId)*nearWall;
  float preserve=smoothstep(.54,.8,cavity+.072*grain);
  // Broad discoloured skim beside surviving fabric. Only a part of the
  // failure is refilled, so the original coral is visible in the recess.
  float sealed=smoothstep(.072,.16,fragment*.39+.195*local.y+.081*local.x-.116+.12*(cavity-.5));
  float repair=zone*inner*sealed;
  float chroma=max(pigment.r,max(pigment.g,pigment.b))-min(pigment.r,min(pigment.g,pigment.b));
  float trim=smoothstep(.52,.67,min(pigment.r,min(pigment.g,pigment.b)))*(1.-smoothstep(.09,.17,chroma));
  float loss=zone*(1.-sealed)*(1.-trim);
  vec3 lime=mix(pigment,vec3(.756,.712,.618),.231)+.023;
  float luma=dot(pigment,vec3(.23,.66,.11));
  pigment=mix(pigment,vec3(.346,.185,.081)*(.47+luma),(.171+.1*grain)*preserve*nearWall*(1.-repair));
  pigment=mix(pigment,lime*(.971+.059*chip),repair);
  float seal=nearWall*preserve*(1.-zone*inner);
  rough=mix(mix(rough,.278,seal),.55,repair);
  slope*=1.-.83*repair-.39*seal;
  // Model three to eleven mm of lost render. Differential height gives a
  // stable bevel along the chipped edge at any orientation. Occlusion is
  // confined to the recessed side, with no line around the repair.
  vec2 du=dFdx(wall),dv=dFdy(wall);
  float det=du.x*dv.y-du.y*dv.x;
  vec2 screenGrad=vec2(dFdx(dist),dFdy(dist));
  vec2 grad=(vec2(dv.y,-dv.x)*screenGrad.x+vec2(-du.y,du.x)*screenGrad.y)
       *sign(det)/max(abs(det),.0000001);
  float depth=-dist/max(.47,length(grad));
  vec2 direction=grad/max(.001,length(grad));
  if(loss>.001&&depth>-.027){
    vec3 tangent=normalize(vec3(N.z+.00001,0.,-N.x));
    tangent*=abs(N.x)>abs(N.z)?-sign(N.x):sign(N.z);
    vec3 V=normalize(cameraPosition-P);
    vec2 parallax=vec2(dot(V,tangent),V.y)*(.017/max(.27,abs(dot(V,N))));
    vec2 bed=wall-parallax;
    float deep=depth+dot(direction,parallax);
    float pores=psPatinaNoise(bed*107.+.83*chip);
    float shell=psPatinaNoise(bed*17.+.23*grain);
    float bedGrain=psPatinaNoise(bed*38.19);
    float carbonate=.24*bedGrain+.55*shell+.21*pores;
    float inclusions=smoothstep(.627,.816,carbonate+.16*(pores-.5));
    vec3 coral=mix(vec3(.219,.134,.08),vec3(.523,.416,.297),smoothstep(.21,.71,carbonate));
    coral=mix(coral,vec3(.103,.082,.047),inclusions*.78);
    // A few repairs expose original courses through the coral aggregate.
    vec2 joints=vec2(bed.x*3.92,bed.y*11.934);
    joints.x+=.5*floor(joints.y);
    vec2 mortar=abs(fract(joints+.5)-.5)*vec2(.255,.084);
    float line=1.-smoothstep(.002,.006+px,min(mortar.x,mortar.y)+.003*(pores-.5));
    vec3 clay=mix(vec3(.278,.117,.063),vec3(.343,.216,.115),shell);
    coral=mix(coral,mix(clay,vec3(.397,.318,.227),line),smoothstep(.635,.84,sampleId)*.76);
    float revealed=smoothstep(-.002-px,.003+px,depth);
    float rim=smoothstep(-.012-px,.003,depth)*(1.-smoothstep(.003,.017+px,depth));
    float ao=exp(-max(deep,.0)*26.)*(.33+.44*max(0.,direction.y));
    vec3 aggregate=mix(vec3(.543,.407,.277)*(.64+.51*grain),coral,smoothstep(.0,.009+.014*chip,deep));
    aggregate*=.822+.271*pores;
    pigment=mix(pigment,aggregate*(1.-ao),loss*revealed);
    pigment*=1.+loss*rim*(grain-.5)*.31;
    vec2 micro=(vec2(bedGrain,pores)-.5)*.603*revealed*(1.-smoothstep(.005,.023,px));
    vec2 tilt=(micro-direction*rim*(.24+.61*shell))*loss;
    slope+=tangent*tilt.x+vec3(0.,tilt.y,0.);
    rough=mix(rough,.82+.11*pores,loss*revealed);
  }
}
`;

// Existing protective geometry supplies world positions and unwrapped UVs.
// Split interference fringes on the membrane follow its optical thickness.
// Additive forward shading needs no screen copy or framebuffer readback.
export function applyMembrane(shader){
  const marker='diffuseColor.a=s;';
  if(shader.fragmentShader.includes('psRetardation')||!shader.fragmentShader.includes(marker))return;
  shader.fragmentShader=shader.fragmentShader.replace(marker,`
    if(mode<44.5){
      float path=dot(aPos,vec3(.159,1.,.23));
      float drift=.34*sin(.83*path-.67*archClock)+.19*cos(aPos.z*1.8+aPos.x*.63);
      float psRetardation=path+drift+.36*archClock;
      float streak=abs(fract(psRetardation*.37)-.5);
      float soft=1.-smoothstep(.0,.109,streak);
      float filament=1.-smoothstep(.003,.014+fwidth(path)*.17,streak);
      vec3 spectral=.68+.32*cos(10.*psRetardation+8.*edge+vec3(0.,2.,4.));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.54,.92,1.)*spectral,.69);
      s+=.083*soft+.174*filament+.063*edge;
    }
    diffuseColor.a=s;`);
}