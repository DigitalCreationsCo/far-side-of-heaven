import * as T from 'three'

// The local coordinates on the field bed follow curves. The stone aprons
// share world coordinates so a tile never changes at an intersection fan.
export const wave=`
uniform vec4 uMeridianPulse;
float cityWave(vec3 p){
 float q=fract(uMeridianPulse.w-length(p-uMeridianPulse.xyz)*.00025+.5)-.5;
 return exp(-6300.*q*q);
}
float cityVein(float f,float w,float aa){
 return (1.-smoothstep(max(w-aa,0.),w+aa,abs(f)))*min(1.,w*1.6/aa);
}
float cityFleck(vec2 p){
 vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));
 a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);
}
`
const ceramic=`
 vec2 grid=mat2(.894,.447,-.447,.894)*cityWorld.xz*vec2(.408,.817);
 grid.x+=floor(grid.y)*.5;
 vec2 st=abs(fract(grid)-.5);
 float aa=max(.001,fwidth(cityWorld.x)+fwidth(cityWorld.z))*.42;
 float join=min((.5-st.x)*2.,.5-st.y);
 float ink=cityVein(join,.005,aa);
 float cloud=cityFleck(floor(grid))-.5;
 float grit=cityFleck(floor(cityWorld.xz*89.))-.5;
 float fissure=sin(cityWorld.x*.79+.29*sin(cityWorld.z*2.5)+.17*grit+cityWorld.z*1.92);
 diffuseColor.rgb*=1.+.16*cloud+.12*grit+.02*fissure-.48*ink;
 float vein=cityVein(join-.019,.005,aa)*step(.4,cloud);
 totalEmissiveRadiance+=vec3(.31,.74,.82)*vein*(.42+cityWave(cityWorld));
`
const induction=`
 vec2 p=cityRoute;
 float r=cityParams.x, edge=r-abs(p.x);
 float u=abs(p.x);
 float aa=max(.001,fwidth(p.x)*.63);
 float ab=max(.001,fwidth(p.y)*.61);
 float area=step(.01,r);
 float accent=cityWave(cityWorld);
 float small=cityFleck(floor(cityWorld.xz*85.))-.5;
 float grit=cityFleck(floor(cityWorld.xz*25.))-.5;
 vec2 cell=area>.5?vec2(p.x,p.y+.45*u):cityWorld.xz;
 vec2 id=floor(cell/vec2(2.04,4.62));
 float plate=cityFleck(id);
 vec2 seam=abs(mod(cell+vec2(1.02,2.31),vec2(2.04,4.62))-vec2(1.02,2.31));
 float border=max(cityVein(seam.x,.012,aa),cityVein(seam.y,.008,ab));
 float fine=cityVein(seam.x-.08,.005,aa)*step(.5,plate);
 float channel=(1.-smoothstep(.18,.21,abs(edge-.42)))*area;
 float bar=cityVein(edge-.42,.042,aa)*area;
 float vent=cityVein(mod(p.y,.168)-.084,.029,ab);
 float hub=cityVein(mod(p.y,4.62)-2.31,.27,ab);
 float diamonds=cityVein(abs(mod(p.y,12.)-6.)+.51*abs(edge-1.03)-.37,.029,aa+ab)*step(.4,edge)*area;
 diffuseColor.rgb*=.79+.32*plate+.14*small+.14*grit-.5*border-.28*fine;
 diffuseColor.rgb*=1.-channel*(.53+.31*vent);
 diffuseColor.rgb+=vec3(.21,.14,.074)*cityVein(edge-.18,.024,aa)*area;
 vec3 ion=vec3(.24,.8,1.);
 if(cityParams.w<-.5){
  // Paired self-lit chevrons point in opposite directions on either
  // side of the shared cycle and glide path.
  float travel=sign(p.x)*p.y;
  float chevron=abs(mod(travel+abs(u-.65),7.)-3.5);
  float guide=cityVein(chevron-.167,.044,ab+aa)*step(.24,u)*step(u,1.06);
  diffuseColor.rgb*=vec3(.33,1.14,.87);
  totalEmissiveRadiance+=vec3(.51,.96,.78)*(.75*guide+.41*cityVein(u,.014,aa));
  bar=cityVein(edge-.126,.032,aa);diamonds=0.;ion=vec3(.33,.95,.67);
 }
 totalEmissiveRadiance+=ion*(bar*(1.08+hub*3.+accent*1.4)+diamonds*(.43+accent)+fine*.09);
 totalEmissiveRadiance+=vec3(.88,.53,.21)*cityVein(seam.y-.14,.026,ab)*step(.77,plate)*area*.54;
`
function material(game,name,color,roughness,metalness,program,options={}){
 const survey=program===induction||name==='basin'
 const m=new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide,...options})
 m.name='Meridian · '+name
 game.render.prepareMaterial(m,{key:'city-'+name,wetness:true,onBeforeCompile(shader){
  const params=survey?'varying vec4 cityParams; varying vec2 cityRoute;':''
  const io='varying vec3 cityWorld; '+params+'\n'
  shader.vertexShader=io+(survey?'attribute vec4 survey;\n':'')+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\ncityWorld=position;'+(survey?'cityParams=survey;cityRoute=uv;':''))
  const body=name==='basin'?program:'{'+program+'}'
  shader.fragmentShader=io+wave+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+body+'\n')
  if(name==='basin')shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   normal=normalize(normal+mat3(viewMatrix)*vec3(.026*poolChop+.14*poolFoam,0.,.023*poolDrift-.081*poolFoam));`)
  if(name==='induction'||name==='atrium'||name==='shell')game.materials?.ground?.apply(shader,name)
 }})
 return m
}
export function inductionSurfaces(game){
 const make=(...a)=>material(game,...a)
 return {
  basin:make('basin',0x216c74,.16,.29,`
   float poolChop,poolDrift,poolFoam;
   {
    vec2 p=cityWorld.xz;float tick=uMeridianPulse.w*6.2831853;
    poolChop=sin(p.x*4.13+p.y+tick*2.)+sin(p.y*6.1-p.x*2.1-tick*3.);
    poolDrift=sin(p.y*7.71+p.x*14.3-poolChop+tick*2.);
    float hi=pow(max(0.,.47*poolDrift+.29*poolChop+.21*sin(dot(p,vec2(34.,-6.))+tick*4.)),6.);
    poolFoam=0.;
    if(cityParams.z>.5){
     // Fold radial distance around seven actual jet impact positions.
     vec2 q=cityParams.xy;
     float r=length(q),a=mod(atan(q.y,q.x+.00001)+.448799,.897598)-.448799;
     float d=sqrt(max(.0001,r*r+1.5376-2.48*r*cos(a)));
     float ring=sin(d*51.-tick*12.+poolDrift*.59);
     poolFoam=(1.-smoothstep(.05,.57,d))*(.56+.44*ring);
     poolFoam+=1.8*(1.-smoothstep(.019,.171,d))*cityFleck(floor(q*62.+tick));
    }
    diffuseColor.rgb+=vec3(.044,.12,.133)*(.53+.18*poolChop+hi)+vec3(.51,.65,.67)*poolFoam;
    totalEmissiveRadiance+=vec3(.11,.46,.49)*(.08+.52*hi+.27*poolFoam);
   }
  `),
  awning:make('awning',0xf1d2a1,.64,.09,`
   float rib=abs(fract(cityWorld.x*.94+cityWorld.z*.61)-.5);
   diffuseColor.rgb*=1.-.18*cityVein(rib,.012,.014);
   totalEmissiveRadiance+=vec3(.22,.115,.044)*(.5+cityWave(cityWorld)*.52);
  `),
  smartway:make('induction',0x687782,.39,.33,induction),
  atrium:make('atrium',0xd1c8b5,.46,.1,ceramic),
  ribbon:make('ribbon',0x92d1d3,.18,.24,induction,{transparent:true,depthWrite:false,opacity:.51,forceSinglePass:true}),
  shell:make('shell',0xd3d1c5,.32,.44,ceramic),
  stator:make('stator',0x36434b,.29,.78,`
    float coil=cityVein(fract(cityWorld.x*1.81+cityWorld.z*1.81)-.5,.019,.041);
    diffuseColor.rgb*=1.-.54*coil;
  `),
  flux:make('flux',0x8ccbd6,.25,.4,`totalEmissiveRadiance+=vec3(.36,.83,1.)*(1.1+cityWave(cityWorld));`)
 }
}
