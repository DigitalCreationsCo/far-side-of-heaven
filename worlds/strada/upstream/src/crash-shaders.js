import * as T from 'three'
import {chipVertices} from './debris.js'
import {chipProfiles} from './crash-chips.js'
import {MAX_PARTS} from './crash-trim.js'

// Crash particles are streamed as one tightly packed block per draw. Empty
// batches are invisible and need no GPU upload, culling or material sort.
class Batch {
  constructor(name,capacity,fields,settings,order,shape){
    const geometry=new T.InstancedBufferGeometry()
    const vertices=shape?.vertices??[-1,-1,0, 1,-1,0, 1,1,0, -1,1,0]
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    if(shape?.profiles)for(const [name,points] of Object.entries(shape.profiles)){
      geometry.setAttribute(name,new T.Float32BufferAttribute(points,3))
    }
    geometry.setIndex(shape?.indices??[0,1,2,2,3,0])
    geometry.instanceCount=0
    const stride=Object.values(fields).reduce((a,b)=>a+b)
    const data=this.data=new Float32Array(stride*capacity)
    const buffer=this.buffer=new T.InstancedInterleavedBuffer(data,stride)
    buffer.setUsage(T.DynamicDrawUsage)
    let offset=0
    for(const [key,n] of Object.entries(fields)){
      geometry.setAttribute(key,new T.InterleavedBufferAttribute(buffer,n,offset))
      offset+=n
    }
    const material=new T.ShaderMaterial({name,transparent:true,depthWrite:false,...settings})
    const mesh=this.mesh=new T.Mesh(geometry,material)
    mesh.layers.set(4)
    mesh.name=name;mesh.visible=false
    mesh.frustumCulled=false
    mesh.renderOrder=order
  }
  upload(count){
    this.mesh.visible=count>0
    this.mesh.geometry.instanceCount=count
    if(!count)return
    this.buffer.clearUpdateRanges()
    this.buffer.addUpdateRange(0,count*this.buffer.stride)
    this.buffer.needsUpdate=true
  }
  dispose(){
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
    this.mesh.removeFromParent()
  }
}

const streakVertex=/*glsl*/`
  attribute vec4 ember;   // xyz, radius
  attribute vec4 streak;  // displacement during exposure, remaining heat
  attribute vec2 radiance;
  varying vec2 uv0;
  varying vec3 energy;
  void main(){
    vec3 a=(viewMatrix*vec4(ember.xyz,1.)).xyz;
    vec3 b=a+mat3(viewMatrix)*streak.xyz;
    vec2 delta=b.xy-a.xy*(b.z/min(a.z,-.001));
    float size=max(ember.w,-.00228*a.z);
    float len=length(delta);
    vec2 tangent=len>.0001?delta/len:vec2(0.,-1.);
    vec2 normal=vec2(tangent.y,-tangent.x);
    vec3 p=mix(a,b,.5+.5*position.y);
    p.xy+=size*(position.y*tangent*.59+position.x*normal*(1.-position.y*.182));
    uv0=position.xy;
    energy=vec3(streak.w,radiance.x*smoothstep(.22,1.,-a.z),radiance.y);
    gl_Position=projectionMatrix*vec4(p,1.);
  }
`
const streakFragment=/*glsl*/`
  varying vec2 uv0;
  varying vec3 energy;
  void main(){
    float u=uv0.x*uv0.x;
    float v=.5+.5*uv0.y;
    float cap=smoothstep(.0,.081,v)*(1.-smoothstep(.77,1.,v));
    float core=exp(-19.*u)*cap;
    float halo=(1.-u)*(1.-u)*.243*cap;
    float head=(1.-.77*v)*energy.y;
    vec3 hot=mix(vec3(1.,.092,.006),vec3(1.,.614,.192),energy.x);
    vec3 bright=hot*(core*1.95+halo)+vec3(.439,.361,.271)*pow(energy.x,5.)*core;
    vec3 glass=vec3(.721,.87,1.)*(core*1.54+halo*.54);
    gl_FragColor=vec4(mix(bright,glass,energy.z)*head,1.);
  }
`

// Bent fragments of lacquer, chrome and lamp glass. The face normal is
// recovered from derivatives so both sides flash as a fragment tumbles.
const shardVertex=/*glsl*/`
  attribute vec4 shard;  // world xyz, half-width
  attribute vec4 tint;   // base RGB, metallic / glass
  attribute vec4 spin;   // unit quaternion
  attribute vec3 scale2;
  attribute vec2 splinter;
  attribute vec3 glassPoint,foldedPoint;
  varying vec4 paint;
  varying vec3 viewDelta;
  varying vec2 surface;
  varying float temper;
  void main(){
    // A rotating sliver crossing the driver's eye should not clip into
    // a screen-sized triangle. Scale the entire contour with its centre,
    // preserving the silhouette all the way to the camera near plane.
    float depth=-(viewMatrix*vec4(shard.xyz,1.)).z;
    float reach=length(vec2(shard.w,scale2.x));
    float nearFade=smoothstep(.22+.57*reach,.55+2.86*reach,depth);
    if(nearFade<.002){gl_Position=vec4(0.,0.,2.,1.);return;}
    vec3 cut=position+(glassPoint-position)*splinter.x+(foldedPoint-position)*splinter.y;
    vec3 p=cut*vec3(shard.w,shard.w*scale2.y,scale2.x)*nearFade;
    p+=2.*cross(spin.xyz,cross(spin.xyz,p)+spin.w*p);
    vec3 world=shard.xyz+p;
    viewDelta=world-cameraPosition;
    surface=cut.xz;
    temper=scale2.z;
    paint=tint;
    gl_Position=projectionMatrix*(viewMatrix*vec4(world,1.));
  }
`
const shardFragment=/*glsl*/`
  varying vec4 paint;
  varying vec3 viewDelta;
  varying vec2 surface;
  varying float temper;
  uniform vec3 sun,keyLight,bounce;
  uniform float under;
  uniform vec4 heatSpot;
  void main(){
    vec3 N=normalize(cross(dFdx(viewDelta),dFdy(viewDelta)));
    vec3 V=normalize(-viewDelta);
    float rim=1.-abs(dot(N,V));
    float flash=abs(dot(N,normalize(V+sun)));
    vec3 key=keyLight*(1.-under*.963);
    vec3 metal=vec3(.269,.278,.303);
    float glass=smoothstep(.72,.93,paint.a);
    vec3 pigment=gl_FrontFacing?paint.rgb:mix(metal,paint.rgb,.23+.77*glass);
    vec3 base=pigment*(bounce*(.73+.394*N.y)+key*abs(dot(N,sun)));
    float shine=.096+.864*paint.a;
    vec3 c=base+shine*vec3(.55,.681,.83)*(.74*rim*rim+.344*max(0.,reflect(-V,N).y));
    c+=key*shine*(.54*pow(flash,16.)+2.6*pow(flash,80.));
    float edge=smoothstep(.742,.977,length(surface));
    float fold=abs(surface.y-.229*surface.x);
    float line=smoothstep(.35,.449,fold)*(1.-smoothstep(.449,.493,fold));
    float strip=.51+.49*sin(19.*surface.x+31.*surface.y);
    c+=shine*vec3(.23,.248,.29)*(.22+.89*flash)*(edge*(.446+.554*strip)+line*.36);
    // Hot torn edges cool faster in the rain. Unheated pieces and glass
    // only receive light from the nearby flash or the sun.
    float fissure=.21+.79*smoothstep(.47,.86,abs(surface.x+.54*surface.y));
    c+=vec3(1.167,.37*temper,.064*temper)*temper*edge*fissure;
    vec3 L=heatSpot.xyz-cameraPosition-viewDelta;
    c+=vec3(1.,.36,.087)*heatSpot.w*(.115+.42*abs(dot(N,normalize(L))))/(.36+dot(L,L));
    gl_FragColor=vec4(c,.78);
  }
`

const cloudVertex=/*glsl*/`
  attribute vec4 cloud;    // world xyz, half-width
  attribute vec4 texture0; // noise seed, age, aspect, rotation
  attribute vec4 volume;   // opacity, glow, soot, small flame
  attribute vec4 footing;  // local road tangent at emission
  varying vec2 uv0;
  varying vec4 cloudLight,cloudTime;
  varying float clearance;
  uniform vec3 sun;
  void main(){
    vec4 p=viewMatrix*vec4(cloud.xyz,1.);
    // In the bonnet camera several expanding lobes can all cross the eye
    // together. Cap just those projected radii and fade as the eye enters
    // a lobe, keeping the turbulent boundary instead of a full-screen flash.
    float projected=cloud.w*projectionMatrix[1][1]/max(.001,-p.z);
    float nearFade=(1.-smoothstep(1.21,2.52,projected))*smoothstep(.257,.926,-p.z);
    if(nearFade*volume.x<.006){gl_Position=vec4(0.,0.,2.,1.);return;}
    float radius=min(cloud.w,-p.z*.764/projectionMatrix[1][1]);
    float a=texture0.w,c=cos(a),s=sin(a);
    vec2 shift=mat2(c,s,-s,c)*(position.xy*radius*vec2(1.,texture0.z));
    vec3 surface=cloud.xyz+vec3(shift,0.)*mat3(viewMatrix);
    clearance=dot(footing,vec4(surface,1.));
    p.xy+=shift;
    uv0=position.xy;
    vec3 light=mat3(viewMatrix)*sun;
    cloudTime=vec4(texture0.xy,mat2(c,-s,s,c)*light.xy);
    cloudLight=volume;
    cloudLight.x*=nearFade;
    gl_Position=projectionMatrix*p;
  }
`
const cloudFragment=/*glsl*/`
  uniform sampler2D fields;
  uniform vec3 bounce,keyLight;
  uniform float under;
  varying vec2 uv0;
  varying vec4 cloudLight,cloudTime;
  varying float clearance;
  void main(){
    float r2=dot(uv0,uv0);
    float tm=cloudTime.y;
    float heat=cloudLight.y;
    float flame=cloudLight.w;
    vec2 uv=uv0*vec2(.219,.238)+cloudTime.x;
    // LOD follows the undistorted billboard. The shared terrain field has
    // anisotropic filtering for the road, unnecessary for camera-facing fog.
    vec2 pixels=uv*vec2(textureSize(fields,0));
    vec2 dx=dFdx(pixels),dy=dFdy(pixels);
    if(r2>1.) discard;
    float lod=.5*log2(max(.155,max(dot(dx,dx),dot(dy,dy))));
    // Low-frequency flow rolls the cap over while fine eddies lift through
    // it. The same field drives the silhouette, emissive gas and soot.
    vec2 flow=vec2(.014,-.085-.25*flame);
    vec4 low=textureLod(fields,uv*.68+flow*tm*.59,lod-.54);
    vec2 warp=(low.gb-.5)*(.105+.044*flame);
    vec4 med=textureLod(fields,uv+warp+flow*tm,lod+.34);
    vec2 wind=warp*.62+(med.rg-.5)*.032;
    vec4 hi=textureLod(fields,(uv+wind)*2.65+flow*tm*3.13,lod+1.67);
    float density=(low.r-.5)*.71+(med.b-.5)*.641+(hi.r-.5)*.35;
    // Narrow the hot tongues upward. A second, finer front cuts into
    // the cap while the cooler expanding pressure pockets stay round.
    float lift=uv0.y*.5+.5;
    float wick=flame*lift*(abs(uv0.x)*1.12-.72*(med.a+hi.b-1.));
    float dist=1.-r2+.96*density-wick;
    float falloff=1.-smoothstep(.61,.995,r2);
    float haze=smoothstep(.028,.76,dist)*falloff;
    float lit=dot(uv0,cloudTime.zw)*.252+.53;
    float cells=abs(.52-med.g)*1.44+abs(.49-hi.a)*.691;
    float scatter=clamp(.17+.37*lit+.56*density+.355*cells,0.,1.);
    float sunlight=1.-under*.916;
    vec3 ambient=bounce*(.36+.84*sunlight);
    vec3 coal=vec3(.026,.023,.024);
    vec3 smoke=mix(ambient*(.72+scatter*.64),coal,cloudLight.z);
    smoke+=keyLight*sunlight*scatter*scatter*(.178+.24*(1.-haze));
    float alpha=haze*(.27+.79*smoothstep(-.31,.53,density+dist*.38));
    // The thin turbulent flame front moves faster than the outside smoke.
    float shell=.382+.451*dist+.79*density-.112*uv0.y;
    float fuel=heat*(shell+.393*cells+.527*(hi.b-.5)-.154*wick);
    float inner=smoothstep(.98,1.57,fuel);
    float sparks=smoothstep(.414,1.038,fuel);
    vec3 fire=mix(vec3(.328,.043,.012),vec3(1.08,.256,.018),sparks);
    fire=mix(fire,vec3(1.123,.747,.148),inner);
    fire+=vec3(.343,.324,.636)*smoothstep(1.54,2.14,fuel);
    float glow=smoothstep(.379,.811,fuel);
    vec3 colour=mix(smoke,fire,glow);
    colour+=vec3(.241,.058,.006)*min(heat,1.)*(1.-glow);
    alpha=mix(alpha,haze*(.39+.74*glow),min(1.,heat*1.3));
    alpha*=mix(1.,smoothstep(.217,.61,fuel),flame);
    // Soften the intersection with the banked road, including the mirrored
    // view. Sampling the bound depth target here would create feedback.
    alpha*=smoothstep(-.012,.29,clearance+.117*density);
    gl_FragColor=vec4(colour,clamp(alpha*cloudLight.x,0.,1.));
  }
`

const haloVertex=/*glsl*/`
  attribute vec4 flash;
  attribute vec2 strength;
  varying vec2 uv0,amount;
  varying float clearance;
  uniform vec4 groundPlane;
  void main(){
    vec4 p=viewMatrix*vec4(flash.xyz,1.);
    p.xy+=position.xy*flash.w;
    vec3 surface=flash.xyz+vec3(position.xy*flash.w,0.)*mat3(viewMatrix);
    clearance=dot(groundPlane,vec4(surface,1.));
    uv0=position.xy;
    amount=strength*smoothstep(.22,1.3,-p.z);
    gl_Position=projectionMatrix*p;
  }
`
const haloFragment=/*glsl*/`
  varying vec2 uv0,amount;
  varying float clearance;
  void main(){
    float r=dot(uv0,uv0);
    float core=exp(-19.*r)*amount.y;
    float halo=exp(-4.3*r)*(1.-smoothstep(.59,1.,r));
    float flare=exp(-abs(uv0.y)*74.)*(1.-abs(uv0.x))*.099*amount.y;
    vec3 glow=vec3(1.,.345,.043)*halo+vec3(1.,.773,.394)*(core+flare);
    gl_FragColor=vec4(glow*amount.x*smoothstep(-.023,.39,clearance),1.);
  }
`

// With premultiplied blending a black sample gives a contact shadow while
// a warm zero-alpha sample adds the pool of light beneath a hot impact.
const groundVertex=/*glsl*/`
  attribute vec4 patch0; // world xyz, half-width
  attribute vec4 east;   // road axes, half-length
  attribute vec4 north;  // road axes, lateral distance
  attribute vec2 density;
  varying vec3 uv0;
  varying vec2 amount;
  void main(){
    vec2 p=position.xy*vec2(patch0.w,east.w);
    vec3 world=patch0.xyz+east.xyz*p.x+north.xyz*p.y;
    uv0=vec3(position.xy,north.w+p.x);
    amount=density;
    gl_Position=projectionMatrix*(viewMatrix*vec4(world,1.));
  }
`
const groundFragment=/*glsl*/`
  varying vec3 uv0;
  varying vec2 amount;
  void main(){
    float r=dot(uv0.xy,uv0.xy);
    float fade=(1.-smoothstep(.49,1.,r))*(1.-smoothstep(4.18,4.62,abs(uv0.z)));
    float core=exp(-4.28*r)*fade;
    vec3 light=vec3(1.,.322,.052)*amount.x*core;
    gl_FragColor=vec4(light,core*amount.y);
  }
`

export const limits={streaks:264,shards:108,clouds:57,halos:10}
export function crashPasses(u,heat,plane){
  const uniforms={...u,heatSpot:{value:heat},groundPlane:{value:plane}}
  // The scene stores its motion tag in alpha. Even a fully transparent
  // pixel of an additive sprite must not overwrite the car's silhouette.
  const add={blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor}
  const smoke={blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.ConstantAlphaFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor,blendAlpha:.78}
  return {
    shards:new Batch('Tempered glass and panel fragments',limits.shards,{shard:4,tint:4,spin:4,scale2:3,splinter:2},
      {uniforms,vertexShader:shardVertex,fragmentShader:shardFragment,side:T.DoubleSide,depthWrite:true,transparent:false},0,
      {vertices:chipVertices,profiles:chipProfiles,
        indices:[0,1,8,1,6,8,6,2,8,2,3,8,3,5,8,5,4,8,4,7,8,7,0,8]}),
    ground:new Batch('Contact and reflected fire',limits.shards+1+MAX_PARTS,{patch0:4,east:4,north:4,density:2},
      {uniforms,vertexShader:groundVertex,fragmentShader:groundFragment,...add,blendDst:T.OneMinusSrcAlphaFactor,
        polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1},110),
    clouds:new Batch('Turbulent smoke and fire',limits.clouds,{cloud:4,texture0:4,volume:4,footing:4},
      {uniforms,vertexShader:cloudVertex,fragmentShader:cloudFragment,...smoke},116),
    halos:new Batch('Impact glow',limits.halos,{flash:4,strength:2},
      {uniforms,vertexShader:haloVertex,fragmentShader:haloFragment,...add},118),
    streaks:new Batch('Sparks and glints',limits.streaks,{ember:4,streak:4,radiance:2},
      {uniforms,vertexShader:streakVertex,fragmentShader:streakFragment,...add},121)
  }
}
