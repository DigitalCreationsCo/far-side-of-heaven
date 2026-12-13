import * as THREE from 'three';

const smooth = THREE.MathUtils.smoothstep;
const v = new THREE.Vector3();
const side = new THREE.Vector3();
export function spriteBatch(capacity,name) {
  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2,2));
  const data = new THREE.InstancedInterleavedBuffer(new Float32Array(capacity*8),8).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('originSize',new THREE.InterleavedBufferAttribute(data,4,0));
  geo.setAttribute('energy',new THREE.InterleavedBufferAttribute(data,4,4));
  geo.instanceCount = 0;
  const mesh=new THREE.Mesh(geo,new THREE.ShaderMaterial({
    transparent:true, blending:THREE.AdditiveBlending, depthWrite:false, 
    vertexShader:`#include <common>
    #include <logdepthbuf_pars_vertex>
    attribute vec4 originSize, energy;
    varying vec2 p;
    varying vec4 flux;
    void main(){
      vec4 view = modelViewMatrix*vec4(originSize.xyz,1.);
      p = position.xy;
      float perspective = projectionMatrix[1][1];
      float r = originSize.w;
      float safe = max(0.,-view.z) / perspective;
      flux = energy;
      // In very close flybys, preserve enough of the image even at peak ignition.
      flux.rgb *= smoothstep(0.,.85,safe/r);
      view.xy += p * min(r,1.27*safe);
      gl_Position=projectionMatrix*view;
      #include <logdepthbuf_vertex>
    }`,
    fragmentShader:`#include <common>
    #include <logdepthbuf_pars_fragment>
    varying vec2 p;
    varying vec4 flux;
    void main(){
      #include <logdepthbuf_fragment>
      float d = dot(p,p);
      if(d>=1.) discard;
      float centre=exp(-48.*d)+.19*exp(-12.*d)+.028*exp(-4.*d);
      float falloff = mix(exp(-5.*d),centre,flux.w);
      gl_FragColor=vec4(flux.rgb * falloff*(1.-smoothstep(.68,1.,d)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  }));
  mesh.name=name; mesh.frustumCulled=false; mesh.renderOrder=14;
  let n=0;
  function add(pt,r,a,b,c,q,sharp=1){
    if(n>=capacity || r<=0 || q<=0) return;
    const base=(n++)*8, dataArray=data.array;
    dataArray[base]=pt.x; dataArray[base+1]=pt.y; dataArray[base+2]=pt.z; dataArray[base+3]=r;
    dataArray[base+4]=a*q; dataArray[base+5]=b*q; dataArray[base+6]=c*q; dataArray[base+7]=sharp;
  }
  function finish() {
    geo.instanceCount=n;
    mesh.visible=!!n;
    data.clearUpdateRanges(); data.addUpdateRange(0,n*8);
    data.needsUpdate=true; n=0;
  }
  return {mesh,add,finish};
}
export function createFlashes(){
  const {mesh,add,finish}=spriteBatch(1536,'Ignition • optical scatter');
  const object=new THREE.Group();object.add(mesh);
  function update(events,t,camera) {
    for(const e of events){
      const {type,pos,vel,size,age,duration,strength}=e;
      const big=type==='reactor', ice=type==='ice';
      const rise=Math.min(big?.2:ice?.096:.069,duration*.41);
      const air=e.air>.5;
      const end=Math.min(duration,big?.83:ice?.258:air?.16:.26);
      if(age>=end)continue;
      const env=smooth(age,0,rise)*(1-smooth(age,rise,end));
      v.copy(pos).addScaledVector(vel,age);
      const cool=big||ice, q=env*strength*(big?9:ice?2.42:air?1.85:4);
      const r=size*(big?2.4:ice?1.56:air?1.4:3.2)*(.68+.32*env);
      if(big){
        // The flash escapes through uneven breaches in the upper and lower
        // pressure vessels. Depth-test each lobe against the real armour.
        for(const [dx,dy,dz,spread,power] of [
          [.24,.68,-.17,.76,.81],[-.3,-.55,.12,.54,.6],[.67,.06,.08,.69,.42]
        ]){
          side.set(dx,dy,dz).applyQuaternion(e.quat).multiplyScalar(size).add(v);
          add(side,r*spread,.58,.8,1.,q*power);
          add(side,r*spread*.38,1,.96,.86,q*power*2.);
        }
      }
      add(v,r,cool?.63:1,cool?.85:.56,cool?1:.23,q*(big?.54:1));
      add(v,r*.39,1,.96,.82,q*1.9);
    }
    finish();
  }
  return {object,update};
}
