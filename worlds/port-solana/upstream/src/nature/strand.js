import * as T from 'three';
import { lace } from './foam.js';

const sandStops=[-50,-42,-34,-26,-19,-13,-9,-6,-4,-2,0,3,6,12];

// Reconstruct the piecewise slope of the surveyed sand grid. Beach debris
// uses this rather than a free-running wave so it stays on the beach.
export function sandHeight(city,x,z) {
  const v=Math.floor(z/8)*8, t=(z-v)/8;
  const x0=city.shoreX(v),x1=city.shoreX(v+8);
  const d=x-x0-(x1-x0)*t;
  if(d<-58||d>12)return city.groundHeight(x,z);
  let a=-58,b=-50;
  for(let i=0;i<sandStops.length;i++) {
    b=sandStops[i];if(b>=d)break;a=b;
  }
  // The terrain quad splits from the lower-left to the upper-right vertex.
  const s=(d-a)/(b-a);
  const y=city.groundHeight;
  return y(x0+a,v)*(1-Math.max(s,t))+y(x1+b,v+8)*Math.min(s,t)
    +(s>t?y(x0+b,v):y(x1+a,v+8))*Math.abs(s-t)-.004;
}

export function dunes(game,root) {
  const city=game.city;
  if(!city)return;
  // Interrupt the wind ridges at every access ramp.
  function height(x,z) {
    const dx=x-city.beachStart(z)-6;
    const reach=7.1+.98*Math.sin(z*.117)+.72*Math.sin(z*.26);
    const cut=Math.abs(z-48-Math.round((z-48)/128)*128);
    const envelope=T.MathUtils.smoothstep(cut,3.3,10.1);
    const width=dx<reach?reach-1.65:8.1;
    const profile=Math.max(0,1-((dx-reach)/width)**2)**2;
    return city.groundHeight(x,z)-.044+
      profile*envelope*(.67+.19*Math.sin(z*.24)+.26*Math.cos(z*.088)+.073*Math.sin(x*1.76+z*.59));
  }
  const mat=game.materials?.list?.().includes('sand_dry')?
    game.materials.make('sand_dry',{meters:true,side:T.DoubleSide}):
    game.render.prepareMaterial(new T.MeshStandardMaterial({side:T.DoubleSide,color:0xd6c39f}));
  for(let start=-1500;start<1500;start+=250) {
    const points=[],index=[],uv=[];
    for(let j=0;j<=125;j++) {
      const z=start+j*2;
      for(let i=0;i<=12;i++) {
        const x=city.beachStart(z)+7+i*1.37;
        const n=points.length/3;
        points.push(x,height(x,z),z);uv.push(x,z);
        if(i&&j)index.push(n-14,n-1,n,n-14,n,n-13);
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(index);
    geo.computeVertexNormals();geo.computeBoundingSphere();
    const mesh=new T.Mesh(geo,mat);
    mesh.name='Railroad vine dune';mesh.userData.shadow='receive';mesh.receiveShadow=true;
    root.add(mesh);
    game.physics.addSurfaceMesh(geo,null,{tag:'sand'});
  }
  return height;
}

// A thin film of receding water on wet sand sits on the same surveyed
// vertices as the terrain. The last few centimetres break up into bubbles.
export function tideline(game,root,uniforms) {
  const {city}=game;
  if(!city)return;
  const pos=[],uv=[],idx=[];
  for(let z=-1520;z<=1520;z+=8) {
    for(const d of [-9,-6,-4,-2,0,3]){
      const x=city.shoreX(z)+d,n=pos.length/3;
      pos.push(x,city.groundHeight(x,z)-.003,z);uv.push(d,z);
      if(d!==-9&&z!==-1520)idx.push(n-7,n-1,n,n-7,n,n-6);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);
  const mat=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,side:T.FrontSide,
    vertexShader:`varying vec2 v;
      varying vec3 world;
      void main(){v=uv;world=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      varying vec2 v;
      varying vec3 world;
      uniform sampler2D ripple;
      ${lace}
      uniform samplerCube skyRadiance;
      uniform vec3 uSunDir,uSunColor,uSkyAmbient,uFogColor;
      uniform float uTime,useSky,uRain,uNight;
      void main(){
        vec3 V=cameraPosition-world;
        float d=length(V);V=normalize(V);
        vec4 sand=texture2D(ripple,world.xz*.33);
        vec4 film=texture2D(ripple,world.xz*.104);
        float phase=v.x*.443+uTime*1.6+sin(v.y*.19)*.67+sin(v.y*.036+uTime*.19)*1.63;
        float swash=.053+.078*cos(phase-.45)+.021*sin(v.y*.55+uTime)+.011*sin(v.y*1.03+.72*uTime);
        float wet=swash-world.y+.016*(sand.a-.5)+.018*(film.a-.5);
        float reach=v.x+6.+(film.a-.5)*1.42+.21*sin(v.y*.9);
        vec3 R=reflect(-V,normalize(vec3(.042+.037*(sand.r-.5),1.,.03*(sand.g-.5))));
        vec3 sky=useSky>.5?textureLod(skyRadiance,R,1.75).rgb:uFogColor;
        float f=.034+.46*pow(1.-max(0.,V.y),4.);
        vec3 light=uSkyAmbient+.29*uSunColor*max(0.,uSunDir.y);
        vec3 damp=light*vec3(.177,.147,.119)*(.74+.47*sand.a);
        vec3 base=mix(damp,sky,f+.08);
        base+=uSunColor*pow(max(0.,dot(uSunDir,R)),560.)*.41*(1.-uRain);
        float rim=1.-smoothstep(.001,.048,abs(wet));
        float ebb=(1.-smoothstep(.027,.093,abs(wet)))*(.7+.3*sin(phase));
        float lip=1.-smoothstep(.013,.049,abs(swash-world.y));
        float crest=froth(world.xz,phase,mix(.23+.59*rim+.06*ebb,.61,lip),uTime);
        float bubbles=crest*ebb;
        float sheen=1.-smoothstep(.018,.22,-wet);
        // Cover the discrete dry/wet terrain material join completely and
        // feather both edges under an irregular, slowly varying high tide mark.
        float edge=1.-smoothstep(.18,2.18,abs(v.x+6.)*(.96+.46*(film.a-.5)));
        float alpha=max(mix(.21,.85,sheen)*smoothstep(-1.5,1.,reach),edge);
        base=mix(base,mix(damp*(1.04+.48*film.w),sky,.08+.29*uRain),edge);
        alpha=max(alpha,max(lip,.91*bubbles))*(1.-smoothstep(47.,119.,d));
        vec3 intertidal=mix(mix(base,.86*light,bubbles),washColor(crest,light),lip);
        intertidal+=plankton(world.xz,.68*crest*crest*max(lip,ebb)+footPulseAt(world.xz),uNight,uTime);
        gl_FragColor=vec4(intertidal,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  game.render.prepareMaterial(mat,{wetness:false,key:'nature-swash'});
  const mesh=new T.Mesh(geo,mat);mesh.name='Wet beach film';mesh.userData.shadow='none';
  // The shader fades out at 119 m, so avoid rasterizing a transparent
  // full-beach strip for cameras on the mainland.
  game.onBeforeRender(()=>{mesh.visible=game.camera.position.x>1090&&game.camera.position.x<1390&&game.camera.position.y<120;});
  root.add(mesh);
}
