import * as T from 'three'
import {highland} from './crinale.js'
import {alpineSurface} from './alpine.js'
import {streamFrag,ripple} from './creek-shaders.js'
import {common} from './light.js'
import {soilGLSL} from './soil-view.js'
import {forestGLSL} from './bosco.js'

const worldVertex=ripple+/*glsl*/`
invariant gl_Position;
varying vec3 P,N;
varying vec2 coord;
varying vec3 paint;
attribute vec3 tone;
#ifdef RAIL
  attribute vec4 enamel;
  varying vec4 vScuff;
#endif
void main(){
  #ifdef RAIL
    vScuff=enamel;
  #endif
  P=position;
  #ifdef BROOK
    P.y+=elevation(uv,tone);
  #endif
  N=normal;
  coord=uv;
  paint=tone;
  // Subtract the eye before projection. Combining the projection and view
  // matrices first loses millimetres of precision at the far end of the pass.
  vec3 eyeRelative=mat3(viewMatrix)*(P-cameraPosition);
  gl_Position=projectionMatrix*vec4(eyeRelative,1.);
}`
const varying=/*glsl*/`
varying vec3 P,N;
varying vec2 coord;
varying vec3 paint;
`
const glint=/*glsl*/`
uniform float timedRun;
uniform vec4 cars[6];
uniform vec4 lampOutput[7];
uniform vec3 axes[6];
uniform float brakePower,lampsOn;
uniform vec4 crashLight;
vec3 localLight(vec3 w,vec3 p,vec3 axis,float brake,float lamps,float grain,vec4 bulbs,out float ao){
  vec3 delta=w-p;
  vec2 q=vec2(dot(delta.xz,vec2(-axis.z,axis.x)),dot(delta.xz,axis.xz));
  float d=abs(q.x);
  float mask=1.-smoothstep(.73,1.5,length(max(abs(q)-vec2(.12,1.25),vec2(0))));
  float blob=(1.-smoothstep(.52,1.26,d))*(1.-smoothstep(1.43,2.52,abs(q.y)));
  float contact=(1.-smoothstep(.76,1.14,d))*(1.-smoothstep(1.742,2.351,abs(q.y)));
  ao=(1.-.91*blob)*(1.-.48*mask)*(1.-.697*contact);
  // Project the roof, haunches and the tyre contact patches onto the road.
  vec2 light=vec2(dot(sun.xz,vec2(-axis.z,axis.x)),dot(sun.xz,axis.xz));
  vec2 top=abs(q+light*2.166);
  vec2 belt=abs(q+light*1.418);
  float roof=(1.-smoothstep(.587,1.212,top.x))*(1.-smoothstep(.826,1.992,top.y));
  float flanks=(1.-smoothstep(.79,1.321,belt.x))*(1.-smoothstep(1.563,2.445,belt.y));
  ao*=1.-.507*(1.-under)*(1.-rainCloud)*max(roof,flanks);
  float rr=d-.724+grain*.08;
  float fall=exp(-abs(q.y+2.25)*1.46);
  float streak=exp(-abs(q.y+2.644)*.596-rr*rr*23.42);
  vec3 tail=vec3(1.,.049,.021)*(fall*exp(-rr*rr*4.)+.39*streak)*(.187+.591*brake);
  vec3 head=vec3(1.,.943,.788)*(.088+.56*lamps);
  float cone=smoothstep(1.1,3.8,q.y)*(1.-smoothstep(5.,34.,q.y))*exp(-rr*rr/(.27+q.y*q.y*.037));
  // Light from the far lamp fades into each cone as the beams overlap.
  float overlap=.215+.134*max(0.,q.y);
  float project=smoothstep(-overlap,overlap,q.x);
  float rear=smoothstep(-.446,.446,q.x);
  return tail*mix(bulbs.z,bulbs.w,rear)+head*cone*mix(bulbs.x,bulbs.y,project);
}`
const roadFrag=/*glsl*/`
uniform sampler2D chip,weather,mirrorMap;
uniform mat4 mirrorVP;
uniform float damp,rain;
// Expanding capillary waves in the standing water, measured in metres.
// Cells carry independent phases and move the epicentre on every stroke.
vec2 rings(vec2 p,float t){
  vec2 id=floor(p);
  float phase=hash21(id)*12.584+t;
  float life=fract(phase);
  float r0=hash21(id+floor(phase)*5.97);
  vec2 center=vec2(r0,fract(133.71*r0))*.3+.35;
  vec2 q=fract(p)-center;
  float r=length(q);
  float x=(r-.34*life)*27.;
  float curve=sin(x*2.35)*max(0.,1.-abs(x*.318));
  float fade=(1.-smoothstep(.41,1.,life))*smoothstep(.0,.11,life);
  return q*inversesqrt(dot(q,q)+.001)*curve*fade;
}
void main(){
  vec3 norm=normalize(N);
  vec3 v=cameraPosition-P;
  float dist=length(v);
  v/=dist;
  float lane=abs(coord.x);
  float d=coord.y;
  vec2 uv=vec2(coord.x,d);
  if(passId>1.5){
    // Fill the lower hemisphere of the paint probe with local pavement.
    // Avoid reflecting recursively into the road's own mirror texture.
    vec4 chipTex=texture2D(chip,uv*.213);
    vec4 rainTex=texture2D(weather,uv*vec2(.087,.071));
    vec3 pavement=vec3(.305,.3,.296)+(chipTex.b-.5)*.212;
    float mark=step(abs(lane-3.937),.057)+step(lane,.057)*step(abs(mod(d+5.,9.)-4.5),1.71);
    pavement+=vec3(.349,.332,.312)*mark;
    pavement*=1.-rainTex.g*.378*damp;
    pavement*=bounce*.974+keyLight*.379*surfaceLight(P,norm);
    float lamp=exp(-abs(dot(P.xz-playerPos.xz,playerDir.xz)+2.22)*1.46);
    float side=dot(P.xz-playerPos.xz,vec2(-playerDir.z,playerDir.x));
    float tail=mix(lampOutput[0].z,lampOutput[0].w,smoothstep(-.471,.471,side));
    pavement+=vec3(1.,.049,.021)*lamp*tail*(.11+brakePower*.42);
    gl_FragColor=vec4(aerial(pavement,P),1.);
    return;
  }
  vec4 rock=texture2D(chip,uv*.359);
  vec4 grit=texture2D(chip,uv*vec2(.129,.166)+.418);
  vec4 top=texture2D(weather,uv*vec2(.087,.071));
  vec4 shape=texture2D(fields,uv*vec2(.044,.018));
  float fine=(rock.b-.5)*.8+(grit.b-.5)*.58;
  float large=(top.r-.5)*.55+(shape.z-.5)*.45;
  float grain=large+fine;
  float shoulder=smoothstep(3.63,4.52,lane+.19*grain);
  float sideGutter=smoothstep(3.85,4.334,lane+grain*.07);
  float laneWear=.5+.5*sin(lane*3.59+.3+shape.x*.49);
  float wear=smoothstep(.03,1.,laneWear)*smoothstep(.19,.62,lane)*(1.-shoulder);
  float inside=max(paint.r,max(paint.g,paint.b));
  float wet=damp*(1.-inside*.442);
  float water=top.g*.95+shape.y*.39+.074*fine+.083*shoulder-wear*.053;
  float puddle=smoothstep(.643,.783,water+.029*rain)*wet;
  float moisture=wet*sat(.28+water*.56+fine*.06+laneWear*.035);
  float rough=sat(.643-.31*moisture-.321*puddle);
  float shading=staticShadow(P+norm*.046+sun*.036)*(1.-inside);
  float shadow=shading*shading;
  vec3 amb=bounce*(.847+.306*norm.y+.055*norm.x)*mix(1.,.377,inside);
  float lampPhase=.5-.5*cos(d*.7853981634);
  float pool=exp(-.094*sq(lane-2.42));
  amb+=max(paint,vec3(0.))*(.264+.511*lampPhase)*(.39+.61*pool);
  vec3 sunColor=keyLight*(.32+.41*max(0.,dot(norm,sun)));
  vec3 base=mix(vec3(.321,.317,.318),vec3(.373,.347,.309),sideGutter);
  base+=large*.159+fine*.285;
  base*=1.-.091*wear-.19*moisture-.16*puddle;
  base-=top.a*.131;
  // Worn thermoplastic paint with antialiased edges and intermittent centre line.
  float fw=max(.002,fwidth(coord.x));
  float broken=1.-smoothstep(1.692,1.72+fwidth(d),abs(mod(d+5.,9.)-4.5));
  float x=lane+grain*.008;
  float edge=1.-smoothstep(.049-fw*.52,.06+fw*.54,abs(x-3.937));
  float stripe=1.-smoothstep(.05-fw*.45,.062+fw*.57,x);
  float lines=max(edge,stripe*broken);
  lines*=smoothstep(-.44,-.16,fine+.41*large-top.a*.57);
  base=mix(base,vec3(.812,.79,.719)+grain*.29,lines*.83);
  // Depth and footprint of the deck combs are tied to the same bay
  // survey used for axle impulses and the two close-spaced audio taps.
  float spanAA=clamp(fwidth(d),.001,.53);
  if(timedRun>.5){
    // Timing transponders read the centre of each stripe. Scrub away a
    // little of the temporary chalk on the same wheel tracks as the road.
    float split=abs(d-round(d/4000.)*4000.);
    float border=1.-smoothstep(3.783-fw,3.8+fw,x);
    float cover=border*smoothstep(-.493,-.172,fine+.41*large-top.a*.57)*(1.-wear*.235);
    if(d>23995.&&d<24005.){
      // A three-rank chequer, filtered analytically down to the horizon.
      float linesAA=max(fw,spanAA);
      float sx=sin((coord.x+.1725)*9.106065);
      float sy=cos((d-24000.)*9.106065);
      float aa=clamp(linesAA*6.28,.026,.99);
      float blocks=.5+.5*clamp(sx/aa,-1.,1.)*clamp(sy/aa,-1.,1.)*(1.-smoothstep(.072,.325,linesAA));
      vec3 flag=mix(vec3(.066,.065,.071),vec3(.895,.882,.804),blocks);
      base=mix(base,flag+grain*.19,cover*(1.-smoothstep(.509-.54*spanAA,.526+.54*spanAA,split)));
    }else{
      float center=1.-smoothstep(.079-.52*spanAA,.099+.52*spanAA,split);
      float brass=1.-smoothstep(.024-.48*spanAA,.033+.48*spanAA,abs(split-.191));
      vec3 gold=vec3(.952,.454,.047);
      base=mix(base,vec3(.857,.835,.769)+grain*.19,cover*center);
      base=mix(base,gold+grain*.124,cover*brass*(1.-smoothstep(.124,.482,spanAA)));
    }
  }
  float toothAA=clamp(fwidth(coord.x),.001,.173);
  if(paint.r<-.61){
    float along=(1.+paint.r)*2.;
    float pitch=abs(fract(coord.x*10.31)-.5);
    float slot=mix(.016,.047,1.-smoothstep(.19,.28+toothAA,pitch));
    float bed=(1.-smoothstep(.159-spanAA*.55,.181+spanAA*.55,along))*(1.-smoothstep(.101,.49,spanAA));
    float seal=1.-smoothstep(slot-spanAA*.5,slot+.006+spanAA*.5,along);
    float fix=length(vec2(abs(fract(coord.x*3.51)-.5)*.2849,along-.112));
    float bolt=1.-smoothstep(.011-toothAA*.43,.016+toothAA*.45,fix);
    vec3 plate=vec3(.317,.309,.288)*(.93+grain*.19)-vec3(.123*bolt);
    plate=mix(plate,vec3(.041,.045,.049),seal);
    base=mix(base,plate,bed);
    puddle*=1.-bed;
    moisture=mix(moisture,.21,bed);
  }
  float seal=1.-smoothstep(.006,.015,abs(x-4.106));
  base*=1.-.15*seal;
  float occlusion=1.-.44*smoothstep(3.96,4.588,lane)-.109*shoulder;
  float ao;
  vec3 artificial=localLight(P,playerPos,playerDir,brakePower,max(inside,lampsOn),grain,lampOutput[0],ao);
  if(crashLight.w>0.){
    vec3 q=crashLight.xyz-P;
    artificial+=vec3(1.,.317,.059)*crashLight.w*.63/(.31+dot(q,q));
  }
  for(int i=0;i<6;i++){
    vec4 car=cars[i];
    vec3 dp=car.xyz-P;
    if(dot(dp,dp)<1089.){
      float a;
      artificial+=localLight(P,car.xyz,axes[i],car.w,max(inside,lampsOn),grain,lampOutput[i+1],a);
      ao*=a;
    }
  }
  vec2 bump=(rock.rg-.5)*.87+(grit.rg-.5)*.36+(top.br-.5)*.21;
  if(rain>.025&&inside<.88&&dist<24.&&puddle>.02){
    vec2 pulses=rings(uv*1.911,clock*2.37)+rings(uv*2.746-.318,clock*3.13)*.759;
    float strength=rain*puddle*(1.-inside)*(1.-smoothstep(6.,24.,dist));
    bump+=pulses*strength*.783;
    artificial+=vec3(.247,.279,.326)*abs(pulses.x+pulses.y)*strength;
  }
  vec3 nr=normalize(norm+vec3(bump.x,0.,bump.y)*(.273-.208*puddle));
  vec3 halfWay=normalize(v+sun);
  float nH=sat(dot(nr,halfWay));
  float fres=pow(1.-sat(dot(norm,v)),3.16);
  vec4 clip=mirrorVP*vec4(P,1.);
  vec2 uvRefl=clip.xy/clip.w*.5+.5;
  // Measure the clean footprint. Derivatives of noisy normals otherwise
  // select abrupt, very coarse mip levels within a single glassy puddle.
  vec2 texels=uvRefl*vec2(textureSize(mirrorMap,0));
  vec2 du=dFdx(texels),dv=dFdy(texels);
  float footprint=.5*log2(max(1.,max(dot(du,du),dot(dv,dv))));
  float lod=min(3.,footprint)+.29+rough*2.33;
  float distortion=mix(.061,.007,puddle)*(.4+.6*(1.-smoothstep(6.,150.,dist)));
  vec2 ripples=(top.rb-.5)*.0035+(grit.rg-.5)*.0011;
  uvRefl+=(bump*distortion+ripples*puddle)*vec2(.694,1.278);
  vec3 env=textureLod(mirrorMap,clamp(uvRefl,.002,.998),lod).rgb;
  float valid=smoothstep(0.,.04,min(min(uvRefl.x,uvRefl.y),min(1.-uvRefl.x,1.-uvRefl.y)));
  float reflectivity=(.033+fres*.316)*moisture+(.31+.36*fres)*puddle+.036*fres;
  reflectivity*=(1.-lines*.34)*smoothstep(0.,.135,damp);
  reflectivity*=valid*(1.-.61*shoulder)*(1.-smoothstep(75.,201.,dist));
  vec3 c=base*(amb+sunColor*shadow+artificial*.84)*occlusion;
  c=mix(c,env,reflectivity);
  float spec=.107*pow(nH,53.)+moisture*.287*pow(nH,284.)+puddle*1.91*pow(nH,1441.);
  float quartz=smoothstep(.601,.891,rock.b+.204*grit.b-.163*wear);
  float sparkle=pow(nH,114.)*quartz*(1.-.86*puddle);
  c+=keyLight*(spec+.267*sparkle)*shading;
  if(inside>.01){
    // Reflected area lights stretch across damp, banked concrete.
    vec3 R=reflect(-v,nr);
    float h=max(.062,R.y);
    vec3 ray=R*(6.28/h);
    float rx=coord.x+dot(ray.xz,vec2(-playerDir.z,playerDir.x));
    float rs=d+dot(ray,playerDir);
    float width=abs(abs(rx)-2.42);
    float dl=abs(mod(rs,8.)-4.);
    float bar=exp(-width*.94-max(0.,dl-1.12)*.81);
    c+=paint*(.07*pool*lampPhase+bar*(.048+.205*puddle))*smoothstep(.06,.434,h);
  }
  c+=artificial*(.21+moisture*.31+fine*.14);
  c*=ao;
  gl_FragColor=vec4(aerial(c,P),1.);
}`
const groundFrag=forestGLSL+soilGLSL+alpineSurface+/*glsl*/`
uniform sampler2D schist,chip,slate;
uniform float damp;
uniform vec2 canopySample;
`+highland+/*glsl*/`
void main(){
  if(P.y<.3)discard;
  vec3 n=normalize(N);
  float alpine=highPass(P);
  if(passId>.5){
    vec3 hill=mix(vec3(.293,.269,.221),vec3(.204,.238,.084),smoothstep(.142,.862,n.y));
    float small=texture2D(fields,P.xz*.17).r;
    hill*=.83+.294*small;
    if(alpine>.04)hill=mix(hill,firn(small,.52),snowDepth(P,n,alpine,small,paint.r));
    hill*=ambientLight(n,P)+keyLight*(.079+sat(dot(n,sun)))*surfaceLight(P,n);
    gl_FragColor=vec4(aerial(hill,P),1.);
    return;
  }
  float delta=coord.y-odometer;
  float reach=abs(delta)/(delta>0.?terrainReach.x:terrainReach.y);
  if(reach>.68){
    float cover=smoothstep(.878,.992,reach);
    float phase=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+canopySample.x);
    if(cover>phase)discard;
    if(reach>=.837){
      gl_FragColor=vec4(aerial(highlandColour(P,n),P),1.);
      return;
    }
  }
  vec3 r=normalize(cameraPosition-P);
  // Faces are wound uphill. Flipping an interpolated normal at the eye
  // terminator put a straight black seam through an otherwise smooth bank.
  vec4 imprint=groundContact(P);
  vec2 tuv=coord;
  vec2 uv=vec2(abs(tuv.x)+P.y*.32,tuv.y);
  vec2 vert=vec2(tuv.y+P.x*.132,P.y+abs(tuv.x)*.264);
  vec4 rock=texture2D(schist,uv*.513);
  vec4 stone=mix(texture2D(slate,vert*.158),texture2D(schist,uv*.203),smoothstep(.247,.867,n.y));
  vec4 large=texture2D(fields,uv*.027);
  // Cracks run across the cut, while water drains down its exposed faces.
  // Read the same fields on the two banks so the gravel at the foot of the
  // slope shares its colour with the rock it has broken away from.
  vec4 flint=texture2D(chip,uv*.743);
  vec2 runoff=vert*vec2(.256,.032)+vec2(large.g*.038,large.a*.123);
  vec4 seam=texture2D(fields,runoff);
  float dist=length(cameraPosition-P);
  float nearRock=1.-smoothstep(27.,72.,dist);
  float wall=1.-smoothstep(.42,.82,n.y);
  float detail=stone.b*.6+rock.b*.35+large.y*.21-.56;
  float fine=(flint.b-.475)*nearRock;
  float edge=smoothstep(.22,1.,abs(coord.x)-4.21);
  float exposed=stone.a*.53+rock.b*.25+large.b*.22;
  float ravine=smoothstep(.54,.77,seam.r*.63+seam.a*.24+rock.a*.13);
  float channel=ravine*wall;
  float band=abs(large.a-.51+.11*(stone.b-.51)+.17*(rock.a-.5));
  float strata=(1.-smoothstep(.013,.029+fwidth(band),band))*wall;
  float dampStone=damp*(.32+.46*ravine+.19*wall);
  float shelf=n.y+.32*(stone.a-.5)+.47*(large.r-.5)+.31*(rock.a-.5)+.12*forest;
  // Swales, pockets between strata and disaggregated granite. A few
  // broad mats of fine liverwort break the large, bare incline below a cut.
  vec2 growthUV=vert*vec2(.082,.126)+vec2(.063,.126)*(seam.ra-.5);
  vec3 matNoise=texture2D(fields,growthUV).rgb;
  float shelter=smoothstep(.411,.633,.52*matNoise.g+.271*matNoise.b+.209*seam.g+
                            .21*(stone.b-.49)+.179*(flint.b-.47));
  float colony=edge*wall*shelter*(1.-alpine);
  float m=smoothstep(.503,.817,shelf+.13*ravine+.226*colony);
  float moss=smoothstep(.59,.75,seam.g+.22*(rock.b-.52)+.22*channel);
  vec3 grass=mix(vec3(.107,.117,.037),vec3(.287,.327,.105),sat(stone.a+large.r*.6-.33));
  grass+=.335*detail+.206*fine;
  // Shallow hollows trap copper leaf litter, patches of scree and pine duff.
  float litter=smoothstep(.41,.736,large.b*.601+rock.a*.399+.34*fine)*forest;
  grass=mix(grass,vec3(.247,.17,.092)+.41*detail+.29*fine,litter*.74);
  vec3 sand=vec3(.287,.253,.209)+detail*.275+fine*.38;
  vec3 granite=mix(vec3(.192,.211,.228),vec3(.571,.492,.398),exposed);
  granite+=detail*.612+.31*fine;
  granite*=1.-.281*strata-.31*channel;
  vec3 calcite=vec3(.397,.389,.348)*(.788+.597*seam.g+.638*fine);
  granite=mix(granite,calcite,wall*smoothstep(.469,.733,matNoise.r+.147*detail)*.679);
  vec3 velvet=mix(vec3(.143,.153,.045),vec3(.371,.398,.149),sat(.117+.69*rock.a+.211*large.b));
  granite=mix(granite,velvet*(.829+.411*stone.b+.47*detail+.54*fine),colony*.792);
  granite=mix(granite,grass,moss*(.204+.401*forest+.158*ravine));
  grass=mix(grass,grass*vec3(1.12,.94,.82),alpine);
  float talus=smoothstep(.528,.79,large.g*.39+flint.a*.253+rock.a*.357+.197*(1.-edge));
  float lip=(1.-smoothstep(5.2,8.4,abs(coord.x)))*(1.-wall);
  vec3 col=mix(sand,mix(granite,grass,m),edge);
  col=mix(col,sand*vec3(.964,1.,1.054),talus*lip);
  // Soil darkens under the surveyed footprint, transitioning to
  // mineral fragments, moss and fractured rock at each actual boundary.
  float crease=sat(imprint.z+(stone.a-.5)*.51*imprint.z);
  float concavity=imprint.y*(.793+.312*rock.a+.238*(seam.r-.532));
  float green=forest*.57+.353*moss+.149*damp+.153*channel+.092*(1.-alpine)+.33*colony;
  vec3 shale=mossAndGravel(vec3(.172,.156,.121),vec3(.328,.302,.273),P,rock.b,stone.b,
                           .581+.35*(stone.a-.5),green);
  col=mix(col,shale,crease*.865*(1.-.7*alpine));
  float mulch=concavity*(1.-crease)*forest;
  col=mix(col,vec3(.191,.126,.062)*(.52+flint.b),mulch*.481);
  col*=1.-dampStone*(.217-.099*m);
  float sh=surfaceLight(P,n);
  float snow=snowField(P,normalize(N),alpine,stone.b,paint.r,.68*flint.a+.32*seam.g)*edge;
  vec3 micro=vec3(rock.r-.5,stone.g-.5,stone.r-.5);
  micro.xz+=(flint.rg-.5)*nearRock*.277;
  micro.y+=strata*.143-channel*.086;
  float duffAmount=sat(forest*(.417+.52*m+.291*litter)+.307*moss-.391*crease-.257*wall+.566*colony);
  float weight=(1.-smoothstep(10.,27.,dist))*(.943-.197*m)*(1.-.625*wall);
  duff(col,micro,P,n,r,large,seam,dist,duffAmount,weight);
  col=mix(col,firn(rock.b,sh),snow);
  micro-=n*dot(micro,n);
  n=normalize(n+micro*(1.036-.751*snow));
  float nl=max(0.,dot(n,sun));
  col*=ambientLight(n,P)+keyLight*(nl+.163)*sh;
  col*=mix(.706+.429*large.b,.868+.143*large.b,snow);
  col*=1.-min(.562,.49*concavity)*(1.-.39*snow);
  float glimmer=pow(sat(dot(n,safeNorm(sun+r))),32.);
  col+=keyLight*(sh*dampStone*glimmer*(.021+.155*ravine)*(1.-m*.71)*(1.-snow));
  if(reach>.68)col=mix(col,highlandColour(P,normalize(N)),smoothstep(.68,.837,reach));
  gl_FragColor=vec4(aerial(col,P),1.);
}`
const hardFrag=/*glsl*/`
varying vec4 vScuff;
uniform sampler2D chip,schist;
void main(){
  vec3 n=normalize(N);
  vec3 V=normalize(cameraPosition-P);
  if(dot(n,V)<0.)n*=-1.;
  float spec=sat(coord.x);
  vec3 c=paint;
  vec2 uv=vec2(P.x+P.z*.748,P.y+P.x*.21);
  vec3 dir=reflect(-V,n);
  float sh=surfaceLight(P,n);
  float nl=sat(dot(n,sun));
  float s=pow(sat(dot(normalize(V+sun),n)),122.);
  vec4 tex=texture2D(chip,uv*.72);
  float grain=tex.z-.5;
  c*=1.+grain*.33;
  if(coord.x<-.5&&coord.x> -2.){
    vec2 knotUV=vec2(P.z*.132+P.x*.091,(P.y+P.x*.112)*3.283);
    vec4 knot=texture2D(fields,knotUV);
    vec4 fibre=texture2D(schist,knotUV*vec2(.31,1.53)+knot.r*.035);
    c*=.614+knot.b*.452+fibre.b*.484;
    c+=vec3(.09,.128,.03)*smoothstep(.543,.947,knot.r);
    spec=.184;
  }
  c*=ambientLight(n,P)+(nl+.144)*sh*keyLight;
  c+=spec*(sh*s*keyLight+.27*smoothstep(-.06,.159,dir.y)*bounce);
  if(coord.x>6.){
    float along=coord.x-2048.,h=coord.y;
    float aa=clamp(fwidth(along),.001,.12);
    float joint=abs(mod(along+6.,12.)-6.);
    float plate=(1.-smoothstep(.012,.018+aa,joint))*.55;
    float pad=(1.-smoothstep(.105,.118+aa,joint));
    float off=abs(mod(along+2.,4.)-2.);
    vec2 uv=vec2(along*.194,h*1.14);
    vec4 colour=texture2D(fields,uv*vec2(.17,.43));
    vec4 metal=texture2D(schist,uv*vec2(1.37,2.38));
    vec3 shine=reflect(-V,normalize(n+vec3(metal.g-.5,metal.r-.5,metal.b-.5)*.084));
    float steel=.53+.37*smoothstep(-.116,.43,shine.y);
    float lightSky=smoothstep(.02,.74,shine.y);
    float angle=1.-abs(dot(n,V));
    float lip=exp(-abs(h-.804)*172.);
    vec3 glaze=mix(bounce*.213,mist*.938,lightSky);
    glaze+=sh*keyLight*(.185*lip+pow(max(0.,dot(shine,sun)),63.)*1.237);
    float reflectivity=steel*(.211+.428*angle*angle)+.237*lip;
    c=mix(c,glaze*(.715+.275*sh),reflectivity);
    c*=1.1-.397*(1.-metal.b)+grain*.158+colour.g*.181;
    c*=1.-plate-.113*pad-.122*(1.-smoothstep(.025,.219,off));
    float grime=smoothstep(.66,.93,colour.r+.284*metal.b+.279*max(0.,.689-h));
    c=mix(c,c*vec3(.895,.641,.384),grime*.761);
    vec2 bolt=vec2(joint-.077,abs(h-.625)-.116);
    float aa2=min(.02,.67*aa);
    float r=length(bolt);
    float dark=1.-smoothstep(.014,.019+aa2,r);
    c*=1.-.586*dark;
    c+=bounce*(1.-smoothstep(.006,.011+aa2,r))*(.63+clamp(bolt.y*51.,-.52,.46));
  }else if(coord.x< -6.){
    float along=-coord.x-2048.;
    float groove=abs(fract(along*.5+.5)-.5);
    float wear=texture2D(schist,uv*.239).a;
    float notch=1.-smoothstep(.002,.006+.51*fwidth(along),groove);
    float damp=smoothstep(.012,.133,coord.y+grain*.061+wear*.052);
    c*=mix(.471,1.016,damp)*(.748+.347*wear+grain*.234);
    c*=1.-.61*notch;
    c+=.086*grain-.075*smoothstep(.236,.703,wear*.87+grain*.91);
  }else if(coord.x>2.&&coord.x<2.2){
    // Close-up prism embossing softens into a single return lobe once
    // the individual cells are below a pixel. Face-on glass lights up
    // more strongly when the headlights come on at dusk or in rain.
    float incidence=sat(dot(V,n));
    vec2 grid=uv*vec2(273.,281.);
    vec2 cell=fract(grid+floor(grid.y)*vec2(.5,0.))-.5;
    float aa=1.-smoothstep(.42,1.26,length(fwidth(grid)));
    float prism=1.+aa*(.23-.62*length(cell));
    float front=pow(incidence,9.);
    float glint=front*(.212+.75*dusk+.36*rainCloud);
    c=mix(c,c*paint,.236)+paint*prism*(coord.y+glint);
  }else c+=paint*coord.y;
  if(vScuff.a>.006){
    // Torn edges run parallel with the motion of the body.
    float h=coord.x>6.?coord.y:P.y;
    float along=coord.x>6.?coord.x-2048.:P.z;
    vec2 abrasion=texture2D(schist,vec2(.132*along,h*13.4)).bg;
    float height=coord.x>6.?1.-smoothstep(.068,.206,abs(h-.618)):1.;
    float groove=smoothstep(.316,.728,abrasion.x+.098*grain);
    float cover=height*vScuff.a*groove;
    vec3 primer=mix(vScuff.rgb,vec3(.757,.716,.662),smoothstep(.48,.82,abrasion.y));
    c=mix(c,primer*(ambientLight(n,P)+keyLight*(.135+nl)*sh),cover);
  }
  gl_FragColor=vec4(aerial(c,P),1.);
}`
const signFrag=/*glsl*/`
uniform sampler2D signs;
void main(){
  vec3 n=normalize(N);
  vec3 view=normalize(cameraPosition-P);
  float near=1.-smoothstep(27.,78.,length(cameraPosition-P));
  float sh=surfaceLight(P,n);
  float nl=sat(dot(n,sun));
  vec3 amb=ambientLight(n,P);
  vec3 ambient=amb+keyLight*(.135+nl*.614)*sh;
  vec3 c;
  if(paint.z<.5){
    // Paper-white retroreflective film. Keep the red and amber saturation
    // under direct sunlight and leave a slim cooler highlight by the fold.
    vec3 base=texture2D(signs,coord,-.43).rgb;
    float alignment=max(.0,dot(n,view));
    float glow=pow(alignment,7.)*(.041+.35*dusk+.109*rainCloud);
    c=base*min(vec3(1.115),ambient+(.331+glow));
    if(near>.0){
      vec2 xy=(fract(coord*4.)-.5)*paint.xy;
      vec3 foil=texture2D(fields,xy*vec2(4.431,3.012)+.23).rgb;
      float dust=(1.-smoothstep(.4,.57,xy.y+.7))*(.32+.68*foil.g);
      float satin=.951+.093*foil.r-.062*dust;
      float flash=pow(sat(dot(normalize(view+sun),n)),31.);
      c*=mix(1.,satin,near);
      c+=near*(.132*sh*flash+.019*glow)*keyLight;
      // Rivets are dimensioned in metres so they stay circular across
      // the speed discs, narrow distance inserts and long town boards.
      float dx=paint.x>2.?abs(xy.x)-.88:xy.x;
      float dy=paint.y<.3?xy.y:abs(xy.y+.035*paint.y)-.173*paint.y;
      float r=length(vec2(dx,dy));
      float aa=clamp(fwidth(r),.001,.009);
      float eyelet=1.-smoothstep(.007,.012+aa,r);
      vec3 bolt=mix(vec3(.123),vec3(.568,.594,.596),1.-smoothstep(.005,.007+aa,r));
      bolt+=vec3(.32)*smoothstep(.0001,.004,dy);
      c=mix(c,bolt*(ambient+.285),eyelet*near);
    }
  }else{
    vec3 R=reflect(-view,n);
    float h=pow(max(0.,dot(n,normalize(sun+view))),82.);
    float k=paint.z;
    vec3 alloy=k<1.5?vec3(.341,.363,.393):k<2.5?vec3(.631,.662,.701):
        k<3.5?vec3(.253,.276,.297):k<4.5?vec3(.173,.186,.203):k<5.5?vec3(.483,.507,.542):vec3(.054,.059,.067);
    float grain=texture2D(fields,(P.xy+P.zy*.623)*.583).b;
    c=alloy*(ambient*(.901+.215*grain)+bounce*.377*smoothstep(-.39,.6,R.y));
    c+=keyLight*(.069+.712*sh)*h*step(k,5.5);
  }
  gl_FragColor=vec4(aerial(c,P),1.);
}`
export function surfaceMaterials(u){
  const mat=(code)=>new T.ShaderMaterial({defines:code===hardFrag?{RAIL:1}:code===streamFrag?{BROOK:1}:{},vertexShader:worldVertex,fragmentShader:common+varying+code,uniforms:u,side:code===signFrag?T.FrontSide:T.DoubleSide})
  // Set just the relief depth before the opaque rocks. Shade the bank
  // after rocks, bridge arches and vegetation have hidden the buried soil.
  // This pass is limited to complete, non-dissolving rows around the car.
  const bankDepth=mat('void main(){if(P.y<.3)discard;gl_FragColor=vec4(0.);}')
  bankDepth.name='Near bank depth'
  bankDepth.colorWrite=false
  return {stream:mat(streamFrag),road:mat(glint+roadFrag),hill:mat(groundFrag),hard:mat(hardFrag),sign:mat(signFrag),bankDepth}
}
