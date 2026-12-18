import * as T from 'three';
import {trace} from './reflections.js';
import {jetField} from './jets.js';

// Local coordinates at the water surface, with a ray intersection against
// the bottom and all four walls. The submerged mosaic is evaluated at that
// hit, including grout, a border inlay and caustics fixed to the basin.
const bed=`
varying vec4 bFrame, bBounds;
varying vec3 bPoint;
uniform sampler2D bRipple;
uniform samplerCube bSky;
uniform float bTime,bHasSky,bNight,bRain;
uniform vec3 bHaze;
${trace}
float tessera(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
vec3 tileBed(vec2 uv,float rim,float depth,vec2 shift){
  vec2 t=uv*11.76;
  vec2 df=min(fwidth(t),vec2(1.));
  vec2 d=abs(fract(t)-.5);
  vec2 bevel=smoothstep(vec2(.451)-df*.43,vec2(.495)+df*.43,d);
  float grouting=mix(max(bevel.x,bevel.y),.086,smoothstep(.12,.94,max(df.x,df.y)));
  float mineral=tessera(floor(t));
  float oxide=texture2D(bRipple,uv*.073).a;
  float border=1.-smoothstep(.093,.099,rim);
  // Pale mineral glass instead of tinting the tiles and water separately.
  vec3 enamel=mix(vec3(.206,.261,.245),vec3(.442,.467,.412),.65*mineral+.35*oxide);
  enamel=mix(enamel,vec3(.071,.146,.154),.81*border);
  enamel=mix(enamel,vec3(.089,.115,.109),.74*grouting);
  vec2 bend=texture2D(bRipple,uv*.099+shift*.51).rg-.5;
  vec2 u=uv*.263+shift+bend*.038;
  vec4 a=texture2D(bRipple,u),b=texture2D(bRipple,mat2(.91,-1.18,1.18,.91)*u-shift*2.74);
  float focus=.72*a.b+.61*b.b+.67*a.b*b.b;
  enamel*=.713+focus*(.77+.74*a.a);
  return enamel*exp(-vec3(1.23,.72,.659)*depth)+vec3(.012,.038,.043)*(1.-exp(-depth));
}
`;
const optics=`
  vec2 cp=bPoint.xz-bFrame.xy;
  vec2 right=bFrame.zw,along=vec2(-right.y,right.x);
  vec2 localP=vec2(dot(right,cp),dot(along,cp));
  vec2 span=bBounds.xy;
  vec2 toRim=span-abs(localP);
  float rim=max(0.,min(toRim.x,toRim.y));
  float distanceEye=length(cameraPosition-bPoint);
  vec3 observer=normalize(cameraPosition-bPoint);
  float fountain=step(.01,bBounds.w);
  // Advect two independent ripples across a slow cross current. The coarse
  // field distorts the sampling lattice as well as the reflected image.
  vec2 flowT=vec2(.031,-.018)*bTime;
  vec2 poolP=bPoint.xz;
  vec4 a0=texture2D(bRipple,poolP*.041+flowT*.34);
  vec2 drift=vec2(a0.a-.5,sin(.36*poolP.y+.57*poolP.x+.39*bTime)*.31);
  mat2 turn=mat2(.801,.599,-.599,.801);
  mat2 back=mat2(.344,-.939,.939,.344);
  vec4 a1=texture2D(bRipple,turn*poolP*.128+flowT+drift*.117);
  vec4 a2=texture2D(bRipple,back*poolP*.351-flowT.yx*1.47+drift.yx*.149);
  vec2 tilt=(.042+.027*fountain+.104*bRain)*
     (.46*(a0.rg-.5)+(a1.rg-.5)*turn+.61*(a2.rg-.5)*back);
  float froth=0.,hit=0.,ripples=0.,occlusion=1.;
  if(fountain>.5){
    float nearJet=1.-smoothstep(30.,46.,distanceEye);
    occlusion=.21+.79*smoothstep(.23,.86,length(cp)/max(.65,bBounds.w*.74));
    if(nearJet>.0 && length(cp)<bBounds.w+2.92){
      // Rotate by one seventh of a turn. Superposition keeps the rings
      // continuous between neighbouring ports, including under the spray.
      vec2 site=vec2(bBounds.w,0.);
      float nearest=100.;
      vec2 offset=vec2(0.);
      for(int i=0;i<7;i++){
        vec2 v=cp-site;
        float d=length(v);
        if(d<nearest){nearest=d;offset=v;}
        float phase=30.5*d-11.8*bTime+float(i)*4.83+a1.a*.97;
        float decay=exp(-1.53*d)*nearJet;
        float train=sin(phase)+.44*sin(phase*1.68+1.14*a2.a+1.2*bTime);
        tilt+=v*(.194*train*decay/max(.014,d));
        float crest=.5+.5*cos(phase);
        ripples+=crest*crest*crest*crest*crest*decay;
        site=mat2(.6234898,.7818315,-.7818315,.6234898)*site;
      }
      vec4 bubbles=texture2D(bRipple,offset*1.11-flowT*2.9);
      vec4 lather=texture2D(bRipple,offset*2.49+flowT.yx*4.6);
      float churn=.44*bubbles.a+.31*lather.g+.25*a2.a;
      float radius=nearest*1.86/max(.91,bBounds.w);
      float radial=radius+.47*(.5-churn)+.15*(.5-a2.a);
      hit=(1.-smoothstep(.076,.505,radial))*nearJet;
      float cells=smoothstep(.23,.82,lather.b+.39*bubbles.b+.14*a2.a);
      froth=hit*(.39+.42*churn+.59*cells)+.12*ripples;
      froth+=.53*cells*nearJet*(1.-smoothstep(.23,.62,radial));
      // A depressed cavity at the plunging jet keeps the crown's wet
      // underside visible against the lighter band of entrained air.
      float cavity=nearJet*(1.-smoothstep(.015,.136,radius+.071*(bubbles.r-.5)));
      froth*=1.-.89*cavity;
      occlusion*=1.-.58*cavity;
      tilt+=hit*.54*(lather.rg-.5);
    }
  }
  vec3 planeN=normalize(vec3(tilt.x,1.,tilt.y));
  vec3 ray=refract(-observer,planeN,.75019);
  vec2 rayXZ=vec2(dot(ray.xz,right),dot(ray.xz,along));
  float inner=1.-min(1.,max(abs(localP.x)/span.x,abs(localP.y)/span.y));
  float basinDepth=bBounds.z*(.64+1.11*smoothstep(.02,.69,inner));
  float bottom=basinDepth/max(.1,-ray.y);
  vec2 sideT=max(vec2(0.),span-sign(rayXZ)*localP)/max(vec2(.0001),abs(rayXZ));
  float travel=min(bottom,min(sideT.x,sideT.y));
  vec2 target=localP+rayXZ*travel;
  float depth=-travel*ray.y;
  vec2 edge=span-abs(target);
  float lip=min(edge.x,edge.y);
  vec2 bedUv=target;
  if(travel<bottom-.001){
    bedUv=vec2(sideT.x<sideT.y?target.y:target.x,depth);
    lip=depth;
  }
  vec3 mosaic=tileBed(bedUv,lip,travel+depth*.26,flowT+tilt*.16);
  float dryEdge=mix(.006,.105,fountain);
  float inset=max(0.,rim-dryEdge);
  float waterline=.39+.61*smoothstep(.002,.059+.049*a1.a,inset);
  mosaic*=occlusion*waterline*(.73+.27*smoothstep(.0,.31,inset));
  float beads=(1.-smoothstep(.001,.026+.063*a0.a,inset))*smoothstep(.43,.85,a1.a+.29*a2.b);
  froth+=beads*(.22+.64*a2.a);
  diffuseColor.rgb=mix(mosaic,vec3(.58,.652,.64),min(1.,froth));
  float incident=clamp(dot(planeN,observer),.0,1.);
  float fresnel=.032+.968*pow(1.-incident,2.79);
  vec3 reflectedRay=reflect(-observer,planeN);
  vec3 sky=bHasSky>.5?textureLod(bSky,vec3(reflectedRay.x,abs(reflectedRay.y),reflectedRay.z),.92).rgb:bHaze;
  vec3 bounced=sky;
  if(useTrace>.5 && reflectedRay.y>.012 && distanceEye<69.)
    bounced=harbor(bPoint,reflectedRay,sky,distanceEye,.08);
  bounced*=waterline;
  float shimmer=bNight*(.039+.23*hit+.12*(1.-smoothstep(.03,.41,inset)));
  totalEmissiveRadiance+=vec3(.098,.61,.67)*shimmer*(.79+.45*a2.a)+.156*ripples*(1.-bNight);
`;
export function shallowMaterial(game,water){
  const mat=new T.MeshStandardMaterial({name:'Living water · shallow',side:T.DoubleSide,roughness:.128,metalness:0});
  const vars={bRipple:water.ripple,bSky:water.skyRadiance,bTime:water.uTime,bHasSky:water.useSky,
    bNight:water.uNight,bRain:water.uRain,bHaze:water.uFogColor,
    history:water.history,prevVP:water.prevVP,useTrace:water.useTrace};
  // A plain plane can reuse the material. The rectangular survey adds real
  // side-wall intersections and nozzle spacing when those are available.
  mat.defaultAttributeValues={basinFrame:[0,0,1,0],basinBounds:[10000,10000,.34,0]};
  game.render.prepareMaterial(mat,{wetness:false,key:'nature-basin',onBeforeCompile(shader){
    Object.assign(shader.uniforms,vars);
    shader.vertexShader='attribute vec4 basinFrame,basinBounds; varying vec4 bFrame,bBounds; varying vec3 bPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nbFrame=basinFrame;bBounds=basinBounds;bPoint=(modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader=bed+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+optics)
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=mat3(viewMatrix)*planeN;')
      .replace('#include <opaque_fragment>',`
        outgoingLight=mix(outgoingLight,bounced,min(.967,fresnel)*(1.-.67*min(1.,froth)));
        #include <opaque_fragment>`);
    game.materials?.specularAA?.apply?.(shader,'waterfront');
  }});
  return mat;
}

// Existing city decks contain four unique vertices per cell, in survey
// order. This adds two constant attributes per face without splitting draws.
function survey(geometry,jets) {
  const {position:p,survey:q}=geometry.attributes;
  const frame=new T.BufferAttribute(new Float32Array(p.count*4),4);
  const bounds=new T.BufferAttribute(new Float32Array(p.count*4),4);
  for(let i=0;i+3<p.count;i+=4){
    const ux=p.getX(i+1)-p.getX(i),uz=p.getZ(i+1)-p.getZ(i);
    const w=Math.hypot(ux,uz),d=Math.hypot(p.getX(i+3)-p.getX(i),p.getZ(i+3)-p.getZ(i));
    const x=(p.getX(i)+p.getX(i+2))*.5,z=(p.getZ(i)+p.getZ(i+2))*.5,y=p.getY(i);
    const scale=q&&q.getZ(i)>.5?Math.min(w*.3,1.5):0;
    const reach=Math.min(1.24*scale,.397*Math.min(w,d));
    if(reach>.01)jets.push({x,y,z,scale,reach,w,d,ux:ux/w,uz:uz/w});
    for(let k=i;k<i+4;k++){
      frame.setXYZW(k,x,z,ux/Math.max(.0001,w),uz/Math.max(.0001,w));
      bounds.setXYZW(k,w*.5,d*.5,Math.min(.436,.14*Math.min(w,d)),reach);
    }
  }
  geometry.setAttribute('basinFrame',frame);geometry.setAttribute('basinBounds',bounds);
}

// These three permanent meshes cost 196 triangles together. Even when the
// game starts across town, submit their actual instance and material layouts
// once to the HDR pass. GPU clipping keeps the off-camera pools invisible.
function residentPool(game,mesh){
  const after=mesh.onAfterRender;
  function finish(renderer,scene,camera){
    if(camera===game.camera&&scene===game.scene){
      mesh.frustumCulled=true;
      mesh.onAfterRender=after;
    }
  }
  function prime(){
    mesh.frustumCulled=false;
    mesh.onAfterRender=finish;
  }
  prime();
  game.render.uploads?.mesh(mesh);
  game.events?.on('render:restored',prime);
}

// Two long, low reflecting basins on the Core's west ceremonial walk.
// Leave a continuous central pedestrian route, away from stairs and vents.
function reflectingPools(game,root,mat,edges) {
  const trim=new T.MeshStandardMaterial({color:0x847762,roughness:.248,metalness:.71});
  const wall=game.materials?.make('concrete',{world:true,color:0xa1a6a4})||new T.MeshStandardMaterial({color:0x716d62});
  game.render.prepareMaterial(trim);
  const water=[],edge=[],brass=[];
  for(const side of [-1,1]){
    const x=-62,z=side>0?625:539,w=40.72,d=20.61,y=1.997;
    edges.push({x,y:y+.151,z,w,d,ux:1,uz:0,core:true});
    water.push(x-w/2,y+.151,z-d/2,x+w/2,y+.151,z-d/2,x+w/2,y+.151,z+d/2,x-w/2,y+.151,z+d/2);
    for(const sign of [-1,1]){
      for(const [X,Z,W,D] of [[x+sign*(w+.158)*.5,z,.168,d+.33],[x,z+sign*(d+.158)*.5,w,.168]]){
        edge.push([X,y+.083,Z,W,.201,D]);
        brass.push([X,y+.191,Z,W,.017,D]);
        game.physics.addBox({center:[X,y+.095,Z],half:[W*.5,.095,D*.5],tag:'fountain'});
      }
    }
  }
  const shell=(arr,material,name)=>{
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),material,arr.length);
    arr.forEach(([x,y,z,w,h,d],i)=>mesh.setMatrixAt(i,new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z)));
    mesh.receiveShadow=true;mesh.name=name;mesh.userData.shadow='receive';mesh.computeBoundingSphere();residentPool(game,mesh);root.add(mesh);
  };
  shell(edge,wall,'Mineral coping');shell(brass,trim,'Bronze overflow slot');
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(water,3));
  g.setIndex([0,2,1,0,3,2,4,6,5,4,7,6]);g.computeVertexNormals();survey(g,[]);
  const mesh=new T.Mesh(g,mat);mesh.name='Core · Mirror Gardens';mesh.receiveShadow=true;mesh.userData.shadow='receive';
  residentPool(game,mesh);root.add(mesh);
  game.debug.addShot('core_pool',{pos:[-82.9,3.33,529.1],target:[62,16,573],time:15.84});
}
export function installBasins(game,root,sea,stats) {
  if(!game.city?.group)return;
  const mat=sea.waterMaterial('shallow'),jets=[];
  let count=0;
  game.city.group.traverse(obj=>{
    if(obj.material?.name!=='Meridian · basin')return;
    survey(obj.geometry,jets);
    count+=obj.geometry.attributes.position.count/4;
    obj.material=mat;
  });
  stats.publicBasins=count;stats.fountains=jets.length;
  const edges=jets.slice();
  if(game.buildings)reflectingPools(game,root,mat,edges);
  if(!jets.length)return;
  const refresh=jetField(game,root,jets,sea.waterMaterial('ocean').uniforms,edges);
  let main=jets[0];
  for(const p of jets)if(Math.hypot(p.x+412,p.z+301)<Math.hypot(main.x+412,main.z+301))main=p;
  const {x,y,z}=main;
  stats.fountain=[x,y,z];
  game.debug.addShot('fountain_noon',{pos:[x-2.84,y+2,z+3.37],target:[x,y+.83,z],time:12.25});
  game.debug.addShot('fountain_detail',{pos:[x-1.33,y+1.08,z+1.47],target:[x,y+.84,z],time:12.25});
  game.debug.addShot('fountain_plaza',{pos:[-426,3.41,-301.92],target:[-417,2.89,-305],time:12});
  return refresh;
}
