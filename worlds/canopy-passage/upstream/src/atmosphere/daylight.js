import * as THREE from 'three';
import { noise2, smoothstep, terrainY } from '../world/trail.js';
import { cliffFace, cliffTop } from '../world/cliff.js';

const TAU = Math.PI * 2;
const mix = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;
const direction = new THREE.Vector3(-.47, .72, -.49).normalize();
const moonDirection = new THREE.Vector3(-.438, .748, -.493).normalize();

// Both panoramas share a sky. The second includes diffuse light and small
// bright openings seen by wet surfaces under a high, irregular canopy.
function radianceMaps() {
  const width = 512, height = 256, length = width * height * 4;
  const sky = new Uint16Array(length), forest = new Uint16Array(length);
  const nightSky = new Uint16Array(length), nightForest = new Uint16Array(length);
  function write(data, at, red, green, blue) {
    data[at] = THREE.DataUtils.toHalfFloat(red);
    data[at+1] = THREE.DataUtils.toHalfFloat(green);
    data[at+2] = THREE.DataUtils.toHalfFloat(blue);
    data[at+3] = 15360;
  }
  function map(data, name) {
    const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
    tex.name = name;
    tex.colorSpace = THREE.LinearSRGBColorSpace;
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.wrapS = THREE.RepeatWrapping;
    tex.magFilter = tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }
  const azimuths = Array.from({length:width}, (_, i) => {
    const phi=((i+.5)/width-.5)*TAU;
    const cx=Math.cos(phi), cz=Math.sin(phi);
    const ridge=.032+.040*noise2(cx*4+12,cz*4+15)+.034*noise2(cx*13,cz*13)
      +.009*noise2(cx*74,cz*74);
    return {cx,cz,ridge};
  });
  for (let j=0;j<height;j++) {
    const elevation=((j+.5)/height-.5)*Math.PI;
    const y=Math.sin(elevation), flat=Math.cos(elevation), up=Math.max(0,y);
    for (let i=0;i<width;i++) {
      const {cx,cz,ridge}=azimuths[i], x=cx*flat, z=cz*flat;
      const facing=clamp(x*direction.x+y*direction.y+z*direction.z,-1,1);
      const angle=Math.acos(facing), at=(j*width+i)*4;
      const low=Math.pow(1-up,.78), zenith=Math.pow(up,.54);
      // Project clouds onto a high layer, avoiding a seam at due west.
      const u=x/(up+.31), v=z/(up+.31);
      const cloud=smoothstep(.41,.73,.54*noise2(3.1*u+17,3.1*v+8)
        +.30*noise2(7.5*u+13,7.5*v+3)+.16*noise2(19*u,19*v+12));
      const aureole=Math.exp(-angle*angle*4.7)*(.56+.18*cloud);
      const highHaze=Math.exp(-angle*angle*95)*.83+Math.exp(-angle*angle*1280)*1.7;
      const disc=(1-smoothstep(.0038,.0085,angle))*21;
      const veil=(cloud*.45+.10)*(.60+.4*up);
      let red=mix(.94-.47*zenith,1.88,veil)+aureole*.85+highHaze+disc;
      let green=mix(1.05-.31*zenith,1.91,veil)+aureole*.75+highHaze*.91+disc*.96;
      let blue=mix(1.10-.10*zenith,1.91,veil)+aureole*.55+highHaze*.72+disc*.81;
      const horizon=smoothstep(ridge-.008,ridge+.009,y);
      const ridgeVariation=noise2(cx*16+3,cz*16+4)*.043+.038*low;
      red=mix(.206+ridgeVariation,red,horizon);
      green=mix(.296+ridgeVariation,green,horizon);
      blue=mix(.272+ridgeVariation,blue,horizon);
      write(sky,at,red,green,blue);

      const patch=.55*noise2(u*3.5+39,v*3.5+17)+.27*noise2(u*9+8,v*9+25)
        +.12*noise2(u*24+6,v*24+11)+.06*noise2(u*59,v*59+63);
      const apertures=smoothstep(.47,.61,patch+.17*up-.065)*smoothstep(-.02,.25,y);
      const bark=.075+.15*noise2(x*7+y*5+11,z*7+y*3);
      const leaf=.036+Math.max(0,patch-.33)*.42;
      const canopy=mix(bark,leaf,smoothstep(-.79,.23,y));
      const through=mix(.015,.99,apertures);
      write(forest,at,mix(canopy*.83,red*1.61,through),mix(canopy*1.10,green*1.61,through),
        mix(canopy*.75,blue*1.61,through));
      // Airglow and forward scattering through the same cloud layer. The alpha
      // channel is the clear-sky fraction for the distant stars and lunar disc.
      const moonDistance=2*Math.max(0,1-(x*moonDirection.x+y*moonDirection.y+z*moonDirection.z));
      const clear=(1-.78*cloud)*horizon;
      const halo=(.022*Math.exp(-15*moonDistance)+.073*Math.exp(-140*moonDistance)
        +.14*Math.exp(-1490*moonDistance))*(.57+.43*cloud)*horizon;
      const air=(1-.49*cloud)*horizon;
      const nr=.0025+(.0075+.015*low)*air+halo*.77;
      const ng=.0045+(.015+.022*low)*air+halo*.93;
      const nb=.0070+(.029+.028*low)*air+halo*1.07;
      write(nightSky,at,nr,ng,nb);
      nightSky[at+3]=THREE.DataUtils.toHalfFloat(clear);
      // Integrate the unresolved moon into the roughness-filtered light probe.
      const lunar=1.15*Math.exp(-moonDistance/.000057)*clear;
      write(nightForest,at,mix(canopy*.067,(nr+lunar)*2.05,through),
        mix(canopy*.101,(ng+lunar)*2.05,through),mix(canopy*.110,(nb+lunar)*2.05,through));
    }
  }
  return {sky:map(sky,'Humid morning sky'),forest:map(forest,'Canopy radiance'),
    nightSky:map(nightSky,'Moonlit cloud and airglow'),nightForest:map(nightForest,'Night canopy radiance')};
}

function skyDome(maps,nightAmount) {
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,36,22),new THREE.ShaderMaterial({
    uniforms:{panorama:{value:maps.sky},nightSky:{value:maps.nightSky},moonDir:{value:moonDirection},nightAmount},
    side:THREE.BackSide, depthTest:false, depthWrite:false, fog:false,
    vertexShader:`
      varying vec3 vSkyDirection;
      void main(){
        vSkyDirection=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }`,
    fragmentShader:`
      uniform sampler2D panorama,nightSky;
      uniform vec3 moonDir;
      uniform float nightAmount;
      varying vec3 vSkyDirection;
      float starHash(vec2 p){
        vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        h+=dot(h,h.yzx+33.33);
        return fract((h.x+h.y)*h.z);
      }
      void main(){
        vec3 d=normalize(vSkyDirection);
        vec2 uv=vec2(atan(d.z,d.x)*.159154943+.5,asin(clamp(d.y,-1.,1.))*.318309886+.5);
        vec3 light=texture2D(panorama,uv).rgb;
        if(nightAmount>0.){
          vec4 sky=texture2D(nightSky,uv);
          vec3 east=normalize(cross(vec3(0.,1.,0.),moonDir)),north=cross(moonDir,east);
          vec2 disc=vec2(dot(d,east),dot(d,north))/.00465;
          float radius=length(d-moonDir),pixel=max(.00002,fwidth(radius));
          float moon=1.-smoothstep(.00465-.62*pixel,.00465+.62*pixel,radius);
          float maria=.91-.18*exp(-dot(disc-vec2(-.13,.19),disc-vec2(-.13,.19))*6.);
          vec2 st=uv*vec2(348.,174.),cell=mod(floor(st),vec2(348.,174.));
          vec2 delta=fract(st)-(.12+.76*vec2(starHash(cell+5.),starHash(cell+31.)));
          vec2 footprint=max(vec2(.032),fwidth(st)*.56);
          float magnitude=starHash(cell+72.);
          float star=exp(-dot(delta/footprint,delta/footprint))*min(1.,.006/(footprint.x*footprint.y))
            *smoothstep(.966,.998,magnitude)*smoothstep(.05,.43,d.y)*smoothstep(.04,.22,radius);
          vec3 night=sky.rgb+sky.a*(moon*maria*vec3(3.7,3.8,3.7)+star*vec3(.40,.49,.55));
          light=mix(light,night,nightAmount);
        }
        gl_FragColor=vec4(light,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.name='Sky above the forest';
  mesh.renderOrder=-10000;
  mesh.frustumCulled=false;
  return mesh;
}

function bakeSkyVisibility(scene,forest,openLight) {
  const w=256,h=460, minX=-43,minZ=-133,spanX=86,spanZ=161, count=w*h;
  const dx=spanX/w,dz=spanZ/h;
  const crownMass=new Float32Array(count), canopyTop=new Float32Array(count);
  const contact=new Float32Array(count), blockerHeight=new Float32Array(count), floor=new Float32Array(count);
  const data=new Uint8Array(count*4);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++)floor[j*w+i]=terrainY(minX+(i+.5)*dx,minZ+(j+.5)*dz);
  function splat(x,z,radius,paint){
    const i0=Math.max(0,Math.floor((x-radius-minX)/dx)),i1=Math.min(w-1,Math.floor((x+radius-minX)/dx));
    const j0=Math.max(0,Math.floor((z-radius-minZ)/dz)),j1=Math.min(h-1,Math.floor((z+radius-minZ)/dz));
    for(let j=j0;j<=j1;j++){
      const zz=minZ+(j+.5)*dz-z;
      for(let i=i0;i<=i1;i++){
        const xx=minX+(i+.5)*dx-x,dist2=(xx*xx+zz*zz)/(radius*radius);
        if(dist2<1)paint(j*w+i,dist2);
      }
    }
  }
  for(const tree of forest.trees) {
    // The bole intercepts one side of the hemisphere even a little way up the bank.
    const r=tree.radius,spread=r*3.1+.38;
    splat(tree.x,tree.z,spread,(k,q)=>{
      const strength=clamp(r*1.35+.22,.24,1);
      const falloff=(1-q)*(1-q);
      contact[k]=Math.max(contact[k],falloff*strength);
      if(q<(r*r)/(spread*spread))blockerHeight[k]=Math.max(blockerHeight[k],Math.min(tree.height,4.5));
    });
  }
  for(const c of forest.crowns) {
    const spread=1.4*c.radius+.42+.045*Math.max(0,c.y);
    const area=c.radius*c.radius/(spread*spread);
    splat(c.x,c.z,spread,(k,q)=>{
      const weight=(1-q)*(1-q)*area;
      crownMass[k]+=weight;
      if(weight>.014)canopyTop[k]=Math.max(canopyTop[k],c.y-floor[k]);
    });
  }
  // Stones, roots and logs intercept lateral skylight at their feet. Only the
  // lower courses enter this horizon, so the sky through the doorway stays open.
  scene.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const stone=mesh.userData.ruinMasonry;
    if(!stone && !/Fissured bark|Pale and exfoliating|nurse log|fallen log/i.test(mesh.name))return;
    mesh.updateWorldMatrix(true,false);
    const pos=mesh.geometry.attributes.position,p=new THREE.Vector3();
    for(let i=0;i<pos.count;i++){
      p.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
      const x=Math.floor((p.x-minX)/dx),z=Math.floor((p.z-minZ)/dz);
      if(x<0||x>=w||z<0||z>=h)continue;
      const k=z*w+x,above=p.y-floor[k];
      if(above>.055&&above<(stone?3.05:4.5))blockerHeight[k]=Math.max(blockerHeight[k],above);
    }
  });
  const rim=[];
  if(scene.getObjectByName('Sandstone escarpment')){
    let last;
    for(let x=-42;x<=42;x+=3.5){
      const y=cliffTop(x),z=cliffFace(x,y);
      if(last)rim.push({x:(x+last.x)*.5,z:(z+last.z)*.5,y:(y+last.y)*.5,dx:x-last.x,dz:z-last.z});
      last={x,y,z};
    }
  }
  const rays=[];
  for(let n=0;n<12;n++){
    const a=(n+.375)*TAU/12,ux=Math.cos(a),uz=Math.sin(a);
    rays.push([.39,.83,1.48,2.55,4.0].map(d=>[Math.round(ux*d/dx),Math.round(uz*d/dz),d]));
  }
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const k=j*w+i;
    let horizon=0;
    for(const ray of rays){
      let blocked=0;
      for(const [ox,oz,d] of ray){
        const x=i+ox,z=j+oz;if(x<0||x>=w||z<0||z>=h)continue;
        const q=z*w+x,rise=Math.max(0,blockerHeight[q]+floor[q]-floor[k]-.045);
        // Cosine-weighted solid angle blocked by this azimuth's highest silhouette.
        const val=rise*rise/(rise*rise+d*d);
        if(val>blocked)blocked=val;
      }
      horizon+=blocked;
    }
    const groundOcclusion=Math.max(.21,(1-.85*horizon/rays.length)*(1-contact[k]*.47));
    const worldX=minX+(i+.5)*dx,worldZ=minZ+(j+.5)*dz;
    const glade=smoothstep(58,76,-worldZ);
    let ridgeOcclusion=0;
    if(glade>0)for(const ledge of rim){
      const rx=ledge.x-worldX,rz=ledge.z-worldZ;
      if(rz>=0)continue;
      const horizontal=rx*rx+rz*rz+1.;
      const rise=Math.max(0,ledge.y-floor[k]);
      // Integrate the skyline's projected azimuth and cosine-weighted elevation.
      // The open strip of sky overhead remains bright above the shadowed basin.
      const azimuth=Math.min(.6,Math.abs(ledge.dx*rz-ledge.dz*rx)/horizontal);
      ridgeOcclusion+=azimuth*rise*rise/(horizontal+rise*rise);
    }
    ridgeOcclusion=glade*Math.min(.62,ridgeOcclusion/TAU);
    data[k*4]=255*(.20+.80*Math.exp(-crownMass[k]*1.14))*(1-ridgeOcclusion);
    data[k*4+1]=255*groundOcclusion;
    data[k*4+2]=255*clamp(Math.max(canopyTop[k],Math.min(21,105*ridgeOcclusion))/40,0,1);
    data[k*4+3]=255*clamp((floor[k]+4)/36,0,1);
  }
  const tex=new THREE.DataTexture(data,w,h,THREE.RGBAFormat);
  tex.name='Forest hemisphere visibility';tex.minFilter=tex.magFilter=THREE.LinearFilter;tex.needsUpdate=true;
  const patched=new Map();
  function include(group){
    group.traverse(mesh=>{
      if(!mesh.isMesh)return;
      for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
        if(!material?.isMeshStandardMaterial||patched.has(material))continue;
        const hook=material.onBeforeCompile, key=material.customProgramCacheKey;
        const baseKey=key===THREE.Material.prototype.customProgramCacheKey?()=>hook.toString():()=>key.call(material);
        patched.set(material,{hook,key});
        material.customProgramCacheKey=()=>baseKey()+'-forest-sky-visibility';
        material.onBeforeCompile=function(shader,renderer){
          hook.call(this,shader,renderer);
          shader.uniforms.forestVisibility={value:tex};
          shader.uniforms.openLight=openLight;
          shader.vertexShader='varying vec3 vForestSurface;\n'+shader.vertexShader;
          shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
            vec4 forestP=vec4(transformed,1.);
            #ifdef USE_BATCHING
              forestP=batchingMatrix*forestP;
            #endif
            #ifdef USE_INSTANCING
              forestP=instanceMatrix*forestP;
            #endif
            vForestSurface=(modelMatrix*forestP).xyz;`);
          shader.fragmentShader='uniform sampler2D forestVisibility; uniform vec3 openLight; varying vec3 vForestSurface;\n'+shader.fragmentShader;
          const masonryShelter=shader.fragmentShader.includes('varying float vStoneSky;') ? `
            // The vertex bake measures the visible hemisphere between the actual
            // stones. Recesses also miss the first bounce from their neighbours.
            reflectedLight.indirectDiffuse*=mix(.37,1.,vStoneSky);
            reflectedLight.indirectSpecular*=mix(.65,1.,vStoneSky);
            // The sunlit approach reflects soft, earthen light onto the faces
            // looking out of the gate. Occluded joints receive little of it.
            vec3 stoneNormalWorld=inverseTransformDirection(normal,viewMatrix);
            float courtFacing=max(0.,dot(stoneNormalWorld,vec3(.085,-.29,.953)));
            float viewOfCourt=(.16+.84*courtFacing)*smoothstep(.31,.85,vStoneSky);
            reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.235,.211,.184)*openLight
              *viewOfCourt*mix(.58,1.,footReach);` : '';
          shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
            vec4 enclosure=texture2D(forestVisibility,(vForestSurface.xz+vec2(43.,133.))/vec2(86.,161.));
            float forestH=max(0.,vForestSurface.y-(enclosure.a*36.-4.));
            float skyReach=mix(enclosure.r,1.,smoothstep(2.2,max(5.5,enclosure.b*40.),forestH));
            float footReach=mix(enclosure.g,1.,smoothstep(.06,2.95,forestH));
            float diffuseReach=mix(.32,1.,skyReach)*footReach;
            reflectedLight.indirectDiffuse*=diffuseReach*mix(vec3(.92,.99,1.025),vec3(1.),skyReach);
            reflectedLight.indirectSpecular*=mix(.45,1.,skyReach)*mix(.62,1.,footReach);
            ${masonryShelter}
          `);
        };
        material.needsUpdate=true;
      }
    });
  }
  include(scene);
  return {texture:tex,include,dispose(){
    for(const [material,saved] of patched){
      material.onBeforeCompile=saved.hook;material.customProgramCacheKey=saved.key;material.needsUpdate=true;
    }
    tex.dispose();
  }};
}

export function createDaylight(renderer,scene,camera,forest,economy=false,nightAmount={value:0}) {
  const maps=radianceMaps();
  const pmrem=new THREE.PMREMGenerator(renderer);
  const environment=pmrem.fromEquirectangular(maps.forest);
  const moonEnvironment=pmrem.fromEquirectangular(maps.nightForest);
  maps.forest.dispose();maps.nightForest.dispose();
  pmrem.dispose();
  scene.environment=environment.texture;
  scene.environmentIntensity=.58;
  scene.background=new THREE.Color(0xaabdb7);
  scene.fog=null;
  const sky=skyDome(maps,nightAmount);
  scene.add(sky);

  const sunDirection=direction.clone();
  const sun=new THREE.DirectionalLight(0xffe9c9,4.55);
  sun.name='Direct sun and moon light';
  const ambient=new THREE.HemisphereLight(0xe2eded,0x78806c,.78);
  const forestSun=sun.color.clone(),openSun=new THREE.Color(0xfff1d9);
  const forestSky=ambient.color.clone(),openSky=new THREE.Color(0xd6e4ef);
  const forestBounce=ambient.groundColor.clone(),openBounce=new THREE.Color(0x444f47);
  const moonColor=new THREE.Color(0xb9d1ef),nightSkyColor=new THREE.Color(0xa5bcd5),nightGround=new THREE.Color(0x667a77);
  const openLight={value:new THREE.Vector3(1,1,1)};
  ambient.name='Open sky and diffuse forest bounce';
  scene.add(sun,sun.target,ambient);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFShadowMap;
  sun.castShadow=true;
  const shadow=sun.shadow;
  const mapSize=Math.min(economy ? 1024 : 2048,renderer.capabilities.maxTextureSize);
  const half=29;
  shadow.mapSize.set(mapSize,mapSize);
  Object.assign(shadow.camera,{left:-half,right:half,bottom:-half,top:half,near:1,far:129});
  shadow.camera.updateProjectionMatrix();
  shadow.bias=-.00011;
  shadow.normalBias=.027;
  shadow.radius=1.15;
  shadow.autoUpdate=false;

  const horizontal=new THREE.Vector3(),vertical=new THREE.Vector3();
  const desired=new THREE.Vector3(), previous=new THREE.Vector3(Infinity,Infinity,Infinity);
  const texel=half*2/mapSize;
  const moveThreshold=economy ? 2 : .55, refreshPeriod=economy ? 4.5 : 1.5;
  const visibility=forest?bakeSkyVisibility(scene,forest,openLight):null;
  let refreshed=-Infinity,shadowNight=-1;
  function update(seconds,observer=camera) {
    const p=observer.position, clearing=smoothstep(58,76,-p.z),night=nightAmount.value;
    // The gorge admits diffuse skylight from above and little ground bounce
    // from its wet banks. Thin high cloud softens the sun over the clearing.
    sunDirection.lerpVectors(direction,moonDirection,night).normalize();
    sun.color.lerpColors(forestSun,openSun,clearing).lerp(moonColor,night);
    sun.intensity=mix(mix(4.55,3.38,clearing),mix(1.17,1.12,clearing),night);
    ambient.color.lerpColors(forestSky,openSky,clearing).lerp(nightSkyColor,night);
    ambient.groundColor.lerpColors(forestBounce,openBounce,clearing).lerp(nightGround,night);
    ambient.intensity=mix(mix(.78,.85,clearing),mix(.76,.54,clearing),night);
    // Cross the two prefiltered probes at zero contribution. Both share the
    // same canopy apertures. Direct and hemispheric light remain continuous.
    scene.environment=night<.5?environment.texture:moonEnvironment.texture;
    scene.environmentIntensity=night<.5?mix(.58,.65,clearing)*(1-smoothstep(.02,.50,night))
      :mix(1.22,1.36,clearing)*smoothstep(.50,.97,night);
    openLight.value.set(mix(1,.104,night),mix(1,.151,night),mix(1,.201,night));
    shadow.radius=mix(mix(1.15,1.64,clearing),1.25,night);
    const directionChanged=Math.abs(night-shadowNight)>.055 || (night!==shadowNight && (night===0 || night===1));
    if(!directionChanged && p.distanceToSquared(previous)<moveThreshold*moveThreshold && seconds-refreshed<refreshPeriod)return;
    horizontal.crossVectors(THREE.Object3D.DEFAULT_UP,sunDirection).normalize();
    vertical.crossVectors(sunDirection,horizontal).normalize();
    desired.set(p.x,p.y+4.6,p.z-8.0);
    // Quantizing in the light's projection plane keeps shadow pixels in world space.
    const u=desired.dot(horizontal), v=desired.dot(vertical);
    desired.addScaledVector(horizontal,Math.round(u/texel)*texel-u);
    desired.addScaledVector(vertical,Math.round(v/texel)*texel-v);
    sun.target.position.copy(desired);
    sun.position.copy(desired).addScaledVector(sunDirection,64);
    sun.target.updateMatrixWorld();
    sun.updateMatrixWorld();
    shadow.needsUpdate=true;
    renderer.shadowMap.needsUpdate=true;
    previous.copy(p); refreshed=seconds;shadowNight=night;
  }
  update(0,camera);
  return {sun,sunDirection,dayDirection:direction,nightAmount,openLight,update,skyTexture:maps.sky,nightSkyTexture:maps.nightSky,visibility,dispose(){
    scene.remove(sun,sun.target,ambient,sky);
    if(scene.environment===environment.texture||scene.environment===moonEnvironment.texture)scene.environment=null;
    visibility?.dispose();shadow.dispose();sky.geometry.dispose();sky.material.dispose();maps.sky.dispose();maps.nightSky.dispose();
    environment.dispose();moonEnvironment.dispose();
  }};
}
