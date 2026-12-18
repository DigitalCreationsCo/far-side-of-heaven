import * as T from 'three'
import {surface} from './mesh.js'
import {inductionSurfaces} from './induction.js'
import {groundCover} from './ground.js'

// Stencils are drawn once, then sampled in road space so they follow the crown,
// weather response and normal map without a layer of coplanar decal geometry.
function stencils(){
 const c=document.createElement('canvas');c.width=768;c.height=512
 const g=c.getContext('2d')
 g.fillStyle='#000';g.fillRect(0,0,768,512);g.fillStyle=g.strokeStyle='#fff'
 g.lineWidth=15; g.lineJoin='round'
 g.save();g.translate(128,412);g.scale(.79,1.9);g.font='bold 102px Arial';g.textAlign='center'
 g.fillText('ONLY',0,0);g.restore()
 g.beginPath();g.moveTo(414,477);g.lineTo(414,198);g.quadraticCurveTo(414,111,334,111)
 g.lineWidth=38;g.stroke()
 g.beginPath();g.moveTo(269,111);g.lineTo(364,14);g.lineTo(364,209);g.closePath();g.fill()
 g.translate(512,0);g.lineWidth=10
 for(const y of [173,397]){g.beginPath();g.ellipse(129,y,39,81,0,0,Math.PI*2);g.stroke()}
 g.beginPath();for(const [x,y] of [[129,170],[66,209],[130,277],[129,397],[70,330],[117,303],[70,330],[66,209],[35,236]])g.lineTo(x,y)
 g.stroke()
 g.beginPath();g.moveTo(28,93);g.lineTo(129,28);g.lineTo(230,93);g.stroke()
 const map=new T.CanvasTexture(c);map.anisotropy=8;return map
}
const common=`
varying vec4 psSurvey;
varying vec2 psRoute;
varying vec3 psSite;
uniform sampler2D psStencil;
float cityHash(vec2 p) {
 vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
 q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
}
float psBand(float x,float r,float aa){return 1.-smoothstep(max(r-aa,0.),r+aa,abs(x));}
`
const asphalt=`
float psGloss=1.;
{
 float w=psSurvey.x, med=psSurvey.y, lengthM=psSurvey.z;
 float code=floor(psSurvey.w+.001), age=fract(psSurvey.w)*.79;
 float s=psRoute.x, d=psRoute.y, a=abs(s), b=min(d,lengthM-d);
 float aa=max(.002,fwidth(s)*.57), ab=max(.005,fwidth(d)*.54);
 float speck=cityHash(floor(psSite.xz*129.)), rust=cityHash(floor(psSite.xz*24.));
 float lumin=dot(diffuseColor.rgb,vec3(.28,.55,.17));
 if(w>.01){
  bool highway=code==5.||code==6.;
  bool single=code==9.||code==10.||code==6.;
  bool collector=code==11.,local=code>=12.;
  float axis=code==13.?-.89:code==14.?.89:0.;
  float crossRoad=s-axis;
  float track=code==12.?2.9:local?3.06:collector?3.22:3.4;
  float centre=collector?1.56:med;
  bool avenue=code==4.;
  bool drive=code==2.;
  bool signal=!highway&&code!=3.&&code!=7.;
  float gutter=w-a;
  float drivable=highway?w-(code==5.?2.2:1.2):single?3.4:centre+(med>.01?6.8:track);
  float inner=max(0.,abs(crossRoad)-centre);
  float oil=abs(mod(inner,track)-track*.5);
  float tire=psBand(oil-.81,.18,aa+.09);
  float wheelPath=psBand(oil-.81,.48,aa+.28);
  float lane=step(abs(crossRoad),drivable)*step(centre,abs(crossRoad));
  float traffic=lane*(.72+.28*smoothstep(1.,9.,b));
  float darken=traffic*(.15*psBand(oil,.4,aa+.33)+.057*wheelPath+.055*tire);
  darken+=.41*exp(-gutter*3.7);
  darken+=.28*exp(-abs(a-med)*3.4)*step(.2,med)*smoothstep(13.,16.,b);
  diffuseColor.rgb*=max(.24,(.84+age*.49)*(1.-darken));
  psGloss-=traffic*(tire*.14+wheelPath*.08+.09*exp(-oil*oil));
  // Concrete replacement spans, joined by sealed finger plates. The
  // aggregate varies from pour to pour. Preserve longitudinal wheel paths.
  if(highway){
   float station=d+13.;
   float phase=mod(station,33.);
   float rib=min(phase,33.-phase);
   float slab=cityHash(vec2(floor(station/33.),floor((s+med)/3.4)));
   float cement=code==5.?step(.39,cityHash(vec2(floor(station/66.),.73))):.12;
   vec3 base=diffuseColor.rgb;
   diffuseColor.rgb=mix(base,base*.78+vec3(.078,.073,.065)*(.74+.28*slab+.22*speck),.85*cement);
   float braid=step(.5,fract(s*7.7));
   float lip=psBand(rib,.147,ab);
   float tooth=psBand(rib,.031+.042*braid,ab);
   float division=psBand(mod(station+.01,5.5)-.01,.012,ab)*cement;
   float grime=lane*(tire*.19+wheelPath*.265+.13*psBand(oil,.5,aa+.21));
   diffuseColor.rgb*=1.-grime-.32*division-.32*exp(-gutter*1.7);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.086,.077,.065)*(.87+speck*.24),lip);
   diffuseColor.rgb*=1.-.8*tooth;
   psGloss*=1.-.27*lip-.17*wheelPath;
  }
  // Utility cuts at offset intervals with tar seams and locally fresher aggregate.
  #ifndef PS_CITY_DRESSING
  float pitch=37.+age*9.;
  float run=mod(d+age*31.,pitch)-pitch*.5;
  float pick=cityHash(vec2(floor((d+age*31.)/pitch),floor(age*137.)));
  vec2 box=abs(vec2(s+(pick-.5)*1.37*w,run)) - vec2(.69+pick,1.25+age*3.);
  float patchD=max(box.x,box.y)+.025*(rust-.5);
  float patchMask=(1.-smoothstep(-aa-.012,aa+.012,patchD))*step(.44,pick)*step(6.,b);
  diffuseColor.rgb*=1.-patchMask*.34-psBand(patchD,.025,aa+.006)*step(.44,pick)*step(6.,b)*.34;
  psGloss-=.09*patchMask;
  #endif
  // Bitumen around patched utility trenches. Irregular repaired edges get
  // narrower as they recede to avoid subpixel shimmer.
  float repairs=sin(d*.83+age*14.)*.046+sin(d*3.2)*.031+sin(d*9.2)*.023;
  float snake=s-(age-.49)*w*1.305+.23*sin(.27*d)+repairs;
  float seal=psBand(snake,.018+.012*rust,aa)*smoothstep(.21,.78,cos(d*.21+age*28.));
  seal*=1.-smoothstep(.01,.05,aa);
  psGloss-=.24*seal;diffuseColor.rgb*=1.-.43*seal;
  // Polishing, oil spots and grit collect around the stop bars.
  float marks=smoothstep(5.,6.8,b)*(1.-smoothstep(7.2,17.,b));
  float tread=exp(-oil*oil*2.4)*lane;
  #ifdef PS_CITY_DRESSING
  float drips=0.;
  #else
  float drips=tread*marks*smoothstep(.21,.67,cos(d*.9+s*3.)+rust*.16);
  #endif
  diffuseColor.rgb*=1.-.3*drips-.093*marks*wheelPath;
  psGloss-=.22*drips;
  if(gutter<.39&&!highway){
   float lip=.56*step(.041,gutter)*smoothstep(.015,.052,gutter)*(1.-smoothstep(.25,.285,gutter));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.182,.168,.138)*(.72+.33*rust),lip);
   diffuseColor.rgb*=1.-.57*psBand(gutter-.293,.014,aa);
  }
  float white=0.,yellow=0.;
  float dash=psBand(mod(d+age*3.,9.)-1.6,1.54,ab);
  float visible=1.-smoothstep(.08,.48,aa);
  float incoming=single?(code==9.?lengthM-d:d):(s>0.?lengthM-d:d);
  float endDistance=signal?3.4:.8;
  float full=step(endDistance,b);
  if(signal){
   float walk=psBand(b-1.46,1.28,ab);
   white=walk*psBand(mod(s+.45,.94)-.47,.254,aa)*step(.29,gutter);
   white=max(white,psBand(incoming-3.56,.22,ab)*step(.3,gutter));
  }
  if(code!=3.&&code!=7.){
   if(single)white=max(white,psBand(s,.064,aa)*dash*full);
   else if(collector){
    float broken=psBand(mod(d,6.)-1.35,1.22,ab);
    yellow=max(psBand(a-1.52,.058,aa),psBand(a-1.255,.054,aa)*broken)*full;
    float dir=d<lengthM*.5?-1.:1.;
    vec2 q=vec2(s*dir/2.13+.5,(10.-b)/4.1+.5);
    if(all(lessThan(abs(q-.5),vec2(.5))))white=max(white,texture2D(psStencil,vec2((1.+q.x)/3.,q.y)).r);
   }
   else if(local){
    if(code==12.)yellow=psBand(a-.119,.055,aa)*full;
    else yellow=psBand(crossRoad,.057,aa)*full*(1.-smoothstep(5.,12.,b));
    if(code==12.||s*axis<0.){
     float border=psBand(gutter-2.1,.046,aa);
     float tick=psBand(mod(d-3.7,6.6)-3.3,.061,ab);
     white=max(white,full*max(border*(code==12.?1.:dash),tick*psBand(gutter-1.74,.37,aa)));
    }
   }
   else if(med<.01&&code!=6.)yellow=psBand(a-.134,.057,aa)*full;
   else if(med>.01){
    yellow=psBand(a-med-.17,.062,aa)*full;
    float divider=psBand(inner-3.4,.064,aa)*step(med,a);
    white=max(white,divider*full*(highway?dash:max(dash,1.-step(15.,b))));
   }
   if(drive||highway||gutter>1.8||med>.1||single)white=max(white,psBand(a-drivable,.067,aa)*full);
   if(drive){
    white=max(white,psBand(a-5.05,.067,aa)*full);
    vec2 q=vec2((a-4.227)*sign(s)/1.34+.5,(16.-incoming)*.25+.5);
    if(all(lessThan(abs(q-.5),vec2(.5))))white=max(white,texture2D(psStencil,vec2((2.+q.x)/3.,q.y)).r);
   }
   if(!local&&w-drivable>2.) {
    float bay=psBand(mod(d-3.7,6.6)-3.3,.061,ab);
    white=max(white,full*step(4.,b)*step(gutter,2.29)*max(bay*step(1.47,gutter),psBand(gutter-2.24,.058,aa)*psBand(mod(d-3.7,6.6)-3.3,.42,ab)));
   }
   if(avenue&&b<15.1&&med>1.){
    float dir=d<lengthM*.5?-1.:1.;
    vec2 q=vec2(s*dir/2.18+.5,(7.-b)/4.1+.5);
    if(all(lessThan(abs(q-.5),vec2(.5))))white=max(white,texture2D(psStencil,vec2((1.+q.x)/3.,q.y)).r);
    q.y=(11.55-b)/3.8+.5;
    if(all(lessThan(abs(q-.5),vec2(.5))))white=max(white,texture2D(psStencil,vec2(q.x/3.,q.y)).r);
   }
  }
  float coverage=clamp(max(white,yellow)*visible,0.,1.);
  float chip=clamp(.64+4.9*lumin+(speck-.5)*.26+(rust-.5)*.32,.3,1.);
  float grit=cityHash(floor(psSite.xz*6.8));
  float fade=1.-smoothstep(.018,.19,aa+ab*.2);
  chip*=1.-(.41*step(grit+.16*rust,.135)+.23*smoothstep(.54,1.,grit)*wheelPath)*fade;
  chip*=mix(1.,step(.055,speck+.28*rust),1.-smoothstep(.012,.07,aa));
  vec3 tint=yellow>white?vec3(.79,.45,.049):vec3(.71,.695,.60);
  diffuseColor.rgb=mix(diffuseColor.rgb,tint*(.79+age*.22),coverage*chip*(1.-.14*wheelPath));
  psGloss=mix(psGloss,.9,coverage);
 }else{
  diffuseColor.rgb*=.88+.12*smoothstep(.01,.11,lumin);
 }
}
`
const sidewalk=`
float psGloss=1.;
{
 float x=psRoute.x, z=psRoute.y, w=psSurvey.x;
 float curb=psSurvey.y, b=psSurvey.z, edge=psSurvey.w;
 float dirt=cityHash(floor(psSite.xz*18.));
 if(w>.01){
  float seam=min(abs(mod(z+.015,2.)-.015),abs(mod(x+.016,2.)-.016));
  float aa=clamp(fwidth(x)+.22*fwidth(z),.003,.13);
  float slab=cityHash(floor(psRoute/2.));
  diffuseColor.rgb*=(.88+.16*slab)*(1.-.41*psBand(seam,.009,aa)*min(1.,.03/aa));
  diffuseColor.rgb*=1.-.22*exp(-x*3.);
  #ifndef PS_CITY_DRESSING
  vec2 square=floor(psSite.xz*2.2);
  vec2 gum=fract(psSite.xz*2.2)-.28-.38*vec2(cityHash(square),cityHash(square+43.));
  float spot=1.-smoothstep(.026,.045+aa*.32,length(gum*vec2(.77,1.21))+.018*dirt);
  diffuseColor.rgb*=1.-spot*step(.67,cityHash(square+17.))*.68*(1.-smoothstep(.018,.072,aa));
  #endif
  if(curb>.5&&edge>0.){
   vec3 paint=mod(edge,3.)<1.?vec3(.5,.055,.034):vec3(.78,.46,.067);
   float mask=(1.-smoothstep(5.9,6.03,b))*step(1.1,b)*step(.035,dirt);
   diffuseColor.rgb=mix(diffuseColor.rgb,paint*(.75+.24*dirt),mask*.83);
  }else if(x>.26&&x<1.03&&b>.43&&b<2.51){
   float dist=length(mod(vec2(x,z),.064)-.032);
   float cap=1.-smoothstep(.008,.015,dist);
   diffuseColor.rgb=vec3(.61,.324,.047)*(.76+cap*.25+.083*dirt);
   psGloss=.79;
  }
 }
}
`
export function palette(game){
 const stencil=stencils(),ground={key:'city-ground',onBeforeCompile:groundCover(game.city)}
 function customize(source){
  return shader=>{
   shader.uniforms.psStencil={value:stencil}
   if(game.materials?.dressing)shader.defines.PS_CITY_DRESSING=1
   shader.vertexShader='attribute vec4 survey; varying vec4 psSurvey; varying vec2 psRoute; varying vec3 psSite;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    psSurvey=survey;psRoute=uv;psSite=position;`)
   // Break up repeated crack patterns without moving survey coordinates or
   // lane markings. All material maps receive the same continuous warp.
   if(source===asphalt&&shader.fragmentShader.includes('vMapUv')){
    const warp=`
     vec2 cityWarp(vec2 st){
      vec2 phase=vec2(dot(psSite.xz,vec2(.16,.345)),dot(psSite.xz,vec2(-.272,.12)));
      return mat2(.959,.283,-.283,.959)*st+.149*sin(phase)+.033*sin(phase.yx*3.19);
     }
    `
    shader.fragmentShader=warp+shader.fragmentShader.replace(/\bv(Map|NormalMap|RoughnessMap|MetalnessMap)Uv\b/g,'cityWarp($&)')
   }
   shader.fragmentShader=common+shader.fragmentShader
    .replace('#include <color_fragment>','#include <color_fragment>\n'+source)
    .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nroughnessFactor*=psGloss;')
  }
 }
 const get=(n,c,o)=>surface(game,n,c,o)
 const path={key:'city-paving',onBeforeCompile:customize(sidewalk)}
 return {
  ...inductionSurfaces(game),
  road:get('asphalt',0x47484a,{key:'city-sealcoat',onBeforeCompile:customize(asphalt),puddles:true}),
  walk:get('concrete_sidewalk',0xaca9a0,{...path,puddles:true}),curb:get('curb',0xa19e95,path),
  grass:get('grass',0x738257,{scale:6.5,...ground}),lawn:get('grass',0x7f965e,{scale:4.35,color:0xf6f2cd,...ground}),
  sand:get('sand_dry',0xddc99f),wet:get('sand_wet',0xb9a57c),
  bed:get('sand_wet',0x655d4a,{color:0x919c91}),planted:get('mulch',0x654937),
  island:get('concrete',0xa29e94),
  metal:get('galvanized',0xafaea9),
  promenade:get('pavers',0xbba18a),
  seawall:get('concrete',0x998a78,{color:0xb3ada2}),tide:get('rock',0x545645,{color:0x778261})
 }
}
