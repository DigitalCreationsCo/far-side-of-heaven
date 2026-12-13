import * as THREE from 'three';
import { shellMesh } from './airglow.js';

// Periodic field-aligned ray source. Each channel has a different correlation
// length. The mip chain integrates sub-pixel streamers in distant folds.
function precipitation(seed) {
  let state=(seed^0xa3e56a0b)>>>0;
  const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const W=8192;
  const layers=Array.from({length:11},(_,j)=>{
    const count=8<<j, values=Float32Array.from({length:count},rand);
    return i=>{
      const offset=i*count/W, lo=Math.floor(offset), x=offset-lo;
      return THREE.MathUtils.lerp(values[lo],values[(lo+1)%count],x*x*(3-2*x));
    };
  });
  const data=new Uint8Array(W*4);
  for(let i=0;i<W;i++) {
    const v=layers.map(f=>f(i));
    data[4*i]=255*(v[0]*.63+v[1]*.23+v[2]*.14);
    data[4*i+1]=255*(v[3]*.51+v[4]*.34+v[5]*.15);
    data[4*i+2]=255*(v[6]*.46+v[7]*.29+v[8]*.25);
    data[4*i+3]=255*Math.pow(v[8]*.17+v[9]*.46+v[10]*.37,2.6);
  }
  const tex=new THREE.DataTexture(data,W,1);
  tex.name='Magnetic precipitation flux';
  tex.magFilter=THREE.LinearFilter;
  tex.minFilter=THREE.LinearMipMapLinearFilter;
  tex.wrapS=THREE.RepeatWrapping;
  tex.generateMipmaps=true;
  tex.needsUpdate=true;
  return tex;
}

// Two current sheets in a polar cap, each folded back over itself. Knots
// are bearing in degrees, range in km, precipitating flux, and lift of the
// oxygen hem. Varying the range creates a scalloped edge in perspective.
const arcs=[
  [
    [-181,284,0,13],[-153,206,.09,9],[-129,138,.13,3],
    [-119,107,.31,8],[-111,102,.76,5],[-101,155,.53,2],
    [-94,176,.07,6],[-89,171,.025,12],[-84,142,.29,9],
    [-77,121,.75,5],[-72,95,.66,3],[-74,76,.21,2],
    [-81,79,.11,7],[-79,66,.07,10],[-68,66,.04,13],
    [-57,86,.27,11],[-49,144,.52,3],[-44,162,.41,2],
    [-38,157,.15,9],[-33,112,.045,11],[-29,74,.24,6],
    [-25,63,.74,2],[-19,72,.88,1],[-20.5,97,.46,5],
    [-16,133,.31,9],[-9,146,.08,12],[1,184,.012,11],
    [8,160,.12,8],[14,105,.52,2],[19,80,.66,3],
    [22,89,.46,2],[18,136,.26,8],[20,155,.06,14],
    [30,148,.19,13],[41,101,.56,6],[57,92,.07,2],[76,133,0,0]
  ],
  [
    [-191,383,0,8],[-156,329,.03,3],[-134,295,.49,2],
    [-124,301,.36,4],[-117,381,.03,10],[-104,401,.03,14],
    [-97,323,.24,12],[-96,254,.39,7],[-92,221,.42,3],
    [-85,252,.16,7],[-72,330,.012,11],[-65,405,.23,6],
    [-59,369,.41,2],[-55,278,.20,1],[-44,229,.02,7],
    [-34,289,.05,12],[-28,368,.35,9],[-24,356,.28,4],
    [-26,301,.12,5],[-17,267,.05,9],[-8,309,.18,8],
    [-3,342,.22,4],[6,335,.08,7],[15,280,.018,10],
    [24,236,.07,12],[31,265,.37,4],[42,334,.23,3],[67,412,0,8]
  ]
];
function ribbonGeometry(fine) {
  const points=[], flow=[], normals=[], indices=[];
  const lanes=fine ? [[0,.32],[.43,.176],[-.58,.168],[1.13,.10],[-1.42,.092],[1.82,.05],[-2.27,.052],[3.07,.021],[-3.81,.021]]
                   : [[0,.72],[.74,.14],[-.74,.14]];
  const rows=fine?5:3;
  for(let sheet=0;sheet<arcs.length;sheet++) {
    const knots=arcs[sheet], count=knots.length-1;
    const curve=new THREE.CatmullRomCurve3(knots.map(([az,km])=>{
      const angle=az*Math.PI/180;
      return new THREE.Vector3(km*Math.sin(angle),0,-11-km*Math.cos(angle));
    }));
    curve.arcLengthDivisions=4096;
    const length=curve.getLength();
    const steps=Math.ceil(length*(fine?3.1:1.65));
    const dist=length/steps;
    let last=curve.getPoint(0),distance=sheet*439+38;
    for(let i=0;i<=steps;i++){
      const u=curve.getUtoTmapping(i/steps);
      const v=curve.getPoint(u);
      const dir=curve.getTangent(u);
      const q=i*dist+sheet*39;
      // Secondary ripples decorate a fold without obscuring its larger curl.
      const r=2.9*Math.sin(.112*q+.52*Math.sin(.19*q))+.84*Math.sin(.265*q)+.31*Math.cos(.523*q);
      v.x+=dir.z*r;
      v.z-=dir.x*r;
      distance+=v.distanceTo(last);
      last=v;
      const x=v.x,z=v.z,nx=dir.z,nz=-dir.x;
      const k=Math.min(Math.floor(u*count),count-1);
      const a=THREE.MathUtils.smoothstep(u*count-k,0,1);
      const envelope=THREE.MathUtils.lerp(knots[k][2],knots[k+1][2],a);
      const lift=THREE.MathUtils.lerp(knots[k][3],knots[k+1][3],a);
      for(const [offset,weight] of lanes) {
        for(let j=0;j<=rows;j++) {
          const k=points.length/3;
          points.push(x+nx*offset,99+153*j/rows,z+nz*offset);
          normals.push(nx,nz);
          flow.push(distance,weight*envelope,offset,lift);
          if(j>0&&i>0) {
            const a=k-lanes.length*(rows+1);
            indices.push(a-1,a,k-1,k-1,a,k);
          }
        }
      }
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  g.setAttribute('flow',new THREE.Float32BufferAttribute(flow,4));
  g.setAttribute('arcNormal',new THREE.Float32BufferAttribute(normals,2));
  g.setIndex(indices);
  return g;
}

const vertexShader=/* glsl */`
  attribute vec4 flow;
  attribute vec2 arcNormal;
  uniform float clock, sea;
  varying vec4 F;
  varying vec3 ray;
  varying float h;
  void main(){
    h=position.y;
    F=flow;
    float p=flow.x;
    // Current sheets drift slowly across the footprint. Every column
    // follows a tilted local field rather than following screen vertical.
    vec2 foot=position.xz;
    float altitudeScale=(h-99.)/153.;
    foot+=arcNormal*(1.28*sin(.52*clock+.033*p)+.47*sin(.81*clock+.127*p)
      +.22*F.z*sin(.19*p+F.z)+altitudeScale*(3.36*sin(.052*p+clock*.72)+1.18*sin(.171*p)));
    vec2 point=foot*(1.+(h-108.)/6308.)+vec2(-.087,.039)*(h-108.);
    float y=sqrt((6200.+h)*(6200.+h)-dot(point,point))-6200.;
    vec3 world=vec3(point.x,y,point.y)*1000.+vec3(0.,sea,0.);
    ray=world-cameraPosition;
    // Keep sky emissions at cleared depth even with a short near-pass
    // far plane. The camera projection still resolves physical parallax.
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    gl_Position.z=gl_Position.w;
  }
`;

const fragmentShader=/* glsl */`
  uniform float clock, activity;
  uniform sampler2D flux;
  varying vec4 F;
  varying vec3 ray;
  varying float h;
  float bell(float x){return exp(-x*x);}
  void main(){
    float x=F.x+clock*1.12;
    float smear=abs(F.z);
    vec4 cell=texture2D(flux,vec2(x/1230.,.5));
    float d=x+clock*.42+.81*sin(x*.07+.3*clock)
              +(h-130.)*(cell.g-.5)*.023;
    vec4 strand=texture2D(flux,vec2(d/1230.,.5),smear*1.66);
    float patchiness=smoothstep(.21,.79,cell.r*.52+cell.g*.48);
    float pulse=.86+.14*sin(.056*x+1.33*clock+.9*cell.b);
    float source=(.285+1.05*patchiness)*pulse;
    float filament=.27+.72*strand.b+1.33*strand.a;
    float base=101.+F.w+5.9*cell.r+2.2*cell.g+.48*cell.b+1.43*sin(.116*x+2.1*cell.r);
    float above=h-base;
    float run=15.+23.*cell.g+16.*strand.b+10.*patchiness;
    float envelope=smoothstep(99.,103.,h)*(1.-smoothstep(182.,250.,h));
    float onset=smoothstep(-1.35-smear,3.3+smear,above);
    float green=onset*exp(-max(above,0.)/run);
    float rim=bell((above-2.4)/(1.85+smear));
    float hem=bell((above+1.2)/(1.52+smear));
    float red=smoothstep(15.,49.,above)*bell((above-56.)/(18.+22.*cell.g));
    // Bright, slender lower edge, with field-aligned plumes falling off
    // independently according to particle energy. Tall rays are rarer.
    vec3 tint=mix(vec3(.025,1.,.283),vec3(.017,.78,.74),cell.g);
    vec3 color=tint*(.86*green+.62*rim)
              +vec3(.1,.048,.29)*hem
              +vec3(.181,.046,.168)*red*(.32+.75*strand.b)
              +vec3(.012,.064,.109)*bell((above-61.)/42.)*onset*patchiness;
    vec3 localNormal=normalize(cross(dFdx(ray),dFdy(ray)));
    float facing=abs(dot(normalize(ray),localNormal));
    float pathLength=inversesqrt(.32+facing*facing)*smoothstep(.02,.367,facing);
    float weight=activity*F.y*envelope*source*pathLength*.92;
    weight*=smoothstep(1200.,12500.,length(ray));
    gl_FragColor=vec4(color*filament*weight,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #ifdef TONE_MAPPING
      gl_FragColor.a=.33;
    #endif
  }
`;

export function createAurora({seed=73193,quality='preview'}={}){
  const object=new THREE.Group();
  object.name='Thermospheric emissions';
  const uniforms={
    origin:{value:new THREE.Vector3(0,6295,0)},invP:{value:new THREE.Matrix4()},
    flux:{value:precipitation(seed)},clock:{value:0},sea:{value:0},
    brightness:{value:0},activity:{value:0}
  };
  const shell=shellMesh(uniforms);
  const material=new THREE.ShaderMaterial({
    name:'Field-aligned curtains',uniforms,vertexShader,fragmentShader,
    transparent:true,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
    depthTest:true,depthWrite:false
  });
  material.forceSinglePass=true;
  const curtains=new THREE.Mesh(ribbonGeometry(quality==='final'),material);
  curtains.frustumCulled=false;
  curtains.renderOrder=-800;
  curtains.name='Auroral arcs • 100–250 km';
  object.add(shell,curtains);
  object.visible=false;

  function update({t,altitude,cameraPos}){
    const h=altitude*.001;
    const step=THREE.MathUtils.smoothstep;
    const entry=t<20?.24:1;
    const air=step(h,54,91)*(1-step(h,99,216))*(1-.76*step(h,99,129));
    const current=step(h,94,122)*(1-step(h,229,313));
    shell.visible=air>0;
    curtains.visible=current>0;
    object.visible=shell.visible||curtains.visible;
    uniforms.origin.value.set(cameraPos.x*.001,6200+h,cameraPos.z*.001);
    uniforms.clock.value=t-24;
    uniforms.sea.value=cameraPos.y-altitude;
    uniforms.brightness.value=air*entry;
    uniforms.activity.value=current*entry;
  }
  return {object,update};
}