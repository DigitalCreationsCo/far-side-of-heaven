// Bosco Verde. Stations increase upstream. Flow goes towards the viewer
// on the descent from the glacier, slowing in the lee of each rock.
import {IMPACT,FALL} from './falls-site.js'
import {soilGLSL} from './soil-view.js'

export const ripple=/*glsl*/`
#ifdef BROOK
  uniform float clock;
  float elevation(vec2 at, vec3 current){
    vec2 p=at-vec2(8.,4096.);
    // Wave periods and speeds differ along and across the current. Time
    // rates are integer turns in a complete 2048 s clock period.
    float a=sin(dot(p,vec2(1.233,3.396))+clock*(1460.*.003067961576));
    float b=sin(dot(p,vec2(-3.891,2.053))+clock*(1172.*.003067961576));
    return (.008+.011*current.z+.019*current.x)*(.733*a+.431*b);
  }
#endif
`

export const streamFrag=soilGLSL+/*glsl*/`
uniform samplerCube probe;
uniform sampler2D chip;

// Small rounded grains under the water, fixed to the bed. The two nearest
// cells determine the dark contact between neighbours and the polished rim.
vec3 gravel(vec2 uv,float lod){
  vec2 seed=floor(uv-.5);
  vec2 f=uv-.5-seed;
  float a=3.,b=3.,hue=0.;
  vec2 local=vec2(0.);
  for(int j=0;j<2;j++)for(int i=0;i<2;i++){
    vec2 cell=vec2(float(i),float(j));
    float speck=hash21(cell+seed);
    vec2 t=f-cell+.62*(vec2(speck,fract(24.28*speck))-.5);
    float r=dot(t,t);
    if(r<a){b=a;a=r;hue=speck;local=t;}
    else b=min(b,r);
  }
  float cap=smoothstep(.018,.28,b-a);
  vec3 rock=mix(vec3(.222,.198,.167),vec3(.397,.389,.362),hue);
  float relief=.497+.516*cap+.218*dot(local,vec2(-.83,.56));
  return mix(rock*relief,vec3(.211,.199,.18),lod);
}

void main(){
  vec3 n=normalize(N);
  if(n.y<0.)n=-n;
  vec3 view=cameraPosition-P;
  float range=length(view);
  vec3 v=view/max(.001,range);
  float sh=surfaceLight(P,n);
  float wake=paint.r;
  float shoal=paint.b;
  vec2 uv=coord-vec2(8.,4096.);
  vec2 landing=coord-vec2(${IMPACT},${FALL}.);
  float radius=length(landing*vec2(1.13,.584));
  float spray=1.-smoothstep(.737,2.671,radius);
  float rings=sin(radius*16.-clock*(3259.*.003067961576))*spray;
  vec2 st=uv*vec2(1.,.731);
  vec4 pool=texture2D(fields,st*.198);
  // A fixed two-dimensional streamline. Warp before translation so the
  // wakes remain attached to the boulders even on long, slow camera moves.
  float side=paint.g;
  vec2 travel=st+vec2(-side*.287,.414*wake)+.327*(pool.rg-.5);
  vec4 wave=texture2D(fields,travel*vec2(.367,.426)+clock*vec2(-.005859375,.4072265625));
  vec4 curl=texture2D(fields,travel*vec2(1.229,.656)+clock*vec2(.068359375,.71875)+.207*(wave.ba-.5));
  vec4 fizz=texture2D(chip,travel*vec2(.477,.289)+clock*vec2(0.,.248046875)+.061*curl.gb);
  vec2 phase=vec2(dot(st,vec2(14.21,6.661)),dot(st,vec2(-9.57,18.76)))+
    clock*(.003067961576*vec2(2430.,5094.))+wave.ga*4.77+curl.rb*1.52;
  vec2 corrugation=cos(phase);
  float detail=1.-smoothstep(8.,40.,range);
  vec2 slopes=(wave.gr-.5)+.723*(curl.rg-.5)+.128*corrugation*detail;
  slopes+=detail*.243*(fizz.rg-.5)+.126*rings*landing/max(.19,radius);
  slopes*=.27+.172*shoal+.387*wake;
  vec3 N1=normalize(n+vec3(slopes.x,0.,slopes.y));
  // Use the survey of the actual bank, including its buried boulders.
  // At distance transition to the common mean channel depth.
  vec4 foot=groundContact(P);
  float depth=mix(.369,clamp(foot.x,0.,1.24),foot.w);
  float waterline=(1.-smoothstep(.014,.178,depth))*foot.w;
  float occ=foot.y;
  vec3 light=bounce*(.853-.204*occ)+keyLight*(.499-.188*occ)*sh;
  vec3 bed=mix(vec3(.095,.237,.267),vec3(.207,.352,.317),pool.g);
  vec3 R=reflect(-v,N1);
  float incidence=sat(dot(v,N1));
  float optical=depth/max(.314,incidence);
  float clarity=(1.-smoothstep(.23,1.22,optical))*detail;
  if(clarity>.005&&passId<.5){
    vec2 refractUV=(P.xz-vec2(0.,-4096.)+slopes*depth*.663)*vec2(7.82,10.03);
    vec3 chips=gravel(refractUV,smoothstep(3.,11.,range));
    float caustic=1.-smoothstep(.01,.136,abs(.63*curl.g+.37*wave.a-.493));
    chips=mix(chips,vec3(.113,.236,.191),.244)+vec3(.052,.073,.059)*caustic;
    bed=mix(bed,chips,clarity);
  }
  vec3 bottom=bed*light*mix(1.21,.717,sat(optical*.631))*(1.-.27*occ);
  // The valley and canopy move with the actual reflection probe. The
  // reflected sky is strongest at grazing incidence in a smooth pool.
  vec3 scene=textureLod(probe,R,.83+1.061*wake+.91*(1.-detail)).rgb;
  float open=smoothstep(-.126,.285,R.y);
  vec3 sky=mist*(.381+.134*pool.g+.116*sh);
  vec3 env=mix(scene,sky,open*(.382-.13*wake));
  float fresnel=.073+.773*pow(1.-incidence,4.52);
  vec3 base=mix(bottom,env,fresnel*(1.-.19*wake));
  float glimmer=sat(dot(N1,safeNorm(sun+v)));
  float sheen=.397*pow(glimmer,91.)+2.724*pow(glimmer,804.);
  base+=keyLight*sh*sheen;
  float glitter=smoothstep(.57,.846,.72*curl.a+.28*fizz.b)*smoothstep(.097,.478,R.y);
  base+=bounce*(.73+.271*sh)*glitter*(.083+.437*shoal+.638*wake);
  // Long aerated ribbons stretch below obstacles, broken by clear lenses
  // and a short bright band at the foot of the cascade.
  float aeration=.684*wake+.263*shoal+.119*waterline+.161*occ;
  float fold=abs(wave.b*.39+curl.a*.611-.506);
  float strand=1.-smoothstep(.004,.081+.059*wake,fold);
  float broken=.53*wave.a+.491*curl.b+.264*fizz.a-.643;
  float white=smoothstep(.427,1.023,aeration+broken*.93+.36*strand-.098);
  float spots=smoothstep(.526,.859,fizz.b*.468+curl.g*.371+wave.r*.238+.098*rings);
  float film=sat(white*(.344+.45*strand+.482*spots)+spray*(.358+.814*spots));
  vec3 lace=light*vec3(1.,1.037,1.085)*(.918+.276*wave.r)+bounce*.185*strand;
  gl_FragColor=vec4(aerial(mix(base,lace,film),P),1.);
}
`
