import * as THREE from 'three';
import {makeShutter,velocityGLSL} from '../shutter.js';

// Piecewise approximation to the emitted spectrum from white-hot droplets
// down through orange oxide and finally a barely incandescent dark red.
const cooling = /* glsl */ `
vec3 incandescence(float h) {
  vec3 v = vec3(1.0,.024,.002);
  v = mix(v,vec3(1.0,.255,.024),smoothstep(.21,.69,h));
  v = mix(v,vec3(1.0,.85,.62),smoothstep(.66,.985,h));
  return v * (h*h*(1.25+6.5*h));
}
`;

export function hullMaterial() {
  const mat = new THREE.MeshStandardMaterial({vertexColors:true});
  mat.name='Peeled titanium, soot and surviving insulation';
  mat.onBeforeCompile = shader => {
    shader.vertexShader = /* glsl */ `
      attribute vec3 finish;
      attribute vec4 thermal;
      varying vec3 vSkin, vLocalPt;
      varying vec4 vThermal;
    ` + shader.vertexShader.replace('#include <begin_vertex>', /* glsl */ `
      #include <begin_vertex>
      vSkin=finish;
      vLocalPt=position;
      vThermal=thermal;
    `);
    shader.fragmentShader = /* glsl */ `
      varying vec3 vSkin, vLocalPt;
      varying vec4 vThermal;
      float shrapnelHash(vec3 q) {
        q=fract(q*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float flakeNoise(vec3 p) {
        vec3 q=floor(p), u=fract(p);
        u=u*u*(3.-2.*u);
        vec2 x=vec2(1.,0.);
        return mix(
          mix(mix(shrapnelHash(q),shrapnelHash(q+x.xyy),u.x),
              mix(shrapnelHash(q+x.yxy),shrapnelHash(q+x.xxy),u.x),u.y),
          mix(mix(shrapnelHash(q+x.yyx),shrapnelHash(q+x.xyx),u.x),
              mix(shrapnelHash(q+x.yxx),shrapnelHash(q+1.),u.x),u.y),u.z);
      }
      ${cooling}
    ` + shader.fragmentShader.replace('#include <metalnessmap_fragment>', /* glsl */ `
      #include <metalnessmap_fragment>
      if(vThermal.w<.999 && shrapnelHash(vec3(floor(gl_FragCoord.xy),vThermal.z))>vThermal.w) discard;
      vec3 point=vLocalPt + vec3(.61,1.,.92)*vThermal.z;
      float texel = length(fwidth(vLocalPt));
      float fields = flakeNoise(point*8.)*.59 + flakeNoise(point*31.)*.41;
      float grain = .5;
      if(texel<.018) {
        grain=mix(flakeNoise(point*123.),.5,smoothstep(.0007,.018,texel));
      }
      float torn = clamp(smoothstep(.03,.51,vLocalPt.x + .61*(fields-.48)+.075*(grain-.5))+.68*vSkin.z,0.,1.);
      float charred = smoothstep(.09,.72,torn+.28*(fields-.5));
      float scratches = .0;
      if(texel < .008) {
        float etch=flakeNoise(point*vec3(22.,230.,813.));
        scratches=smoothstep(.79,.94,etch)*(1.-smoothstep(.001,.008,texel));
      }
      float pitting = smoothstep(.67,.88,grain);
      diffuseColor.rgb *= mix(.49,1.52,fields)*mix(.68,1.23,grain);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.026,.019,.017),charred*.85);
      diffuseColor.rgb += (scratches*.33+pitting*.18)*vec3(.81,.88,.97);
      roughnessFactor = clamp(vSkin.x+.24*charred+.43*(grain-.5)-.24*scratches,.2,.97);
      metalnessFactor = clamp(vSkin.y-.39*charred+.37*pitting,0.,1.);
      float hot = clamp(torn*(.7+.29*fields)+.3*vSkin.z+.28*(grain-.5),0.,1.);
      totalEmissiveRadiance += vThermal.y * (.91*incandescence(hot*vThermal.x) +
         vec3(1.,.26,.074)*(.104*vThermal.x*vThermal.x));
    `);
  };
  return mat;
}

const chipHeader = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec4 placement;
  attribute vec4 axle;
  attribute vec4 temper;
  varying vec3 vLight;
  ${cooling}
`;
const chipVertex = chipHeader + /* glsl */ `
  void main() {
    vec3 axis=axle.xyz;
    // Rodrigues rotation, applied to each face so molten droplets turn
    // with their cold cores. The axle remains fixed after ejection.
    float s=sin(axle.w), c=cos(axle.w);
    vec3 a=axis*s;
    float tail=1.-c;
    vec3 p=c*position+cross(a,position)+axis*dot(axis,position)*tail;
    vec3 n=c*normal+cross(a,normal)+axis*dot(axis,normal)*tail;
    vec3 world=placement.xyz+placement.w*p;
    vec3 sun=normalize(vec3(.68,.46,-.57));
    vec3 eye=normalize(cameraPosition-world);
    float spec=pow(max(0.,dot(n,normalize(eye+sun))),22.);
    float lit=max(0.,dot(n,sun));
    vec3 cold=vec3(.027,.045,.071)+lit*vec3(.40,.35,.30)+spec*vec3(2.7,2.4,2.05);
    float face=.72+.27*normal.y+.11*normal.z;
    vLight=temper.y*incandescence(temper.x)*face + cold*mix(.35,1.,temper.z);
    if(temper.w<1.) vLight*=temper.w;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);
    #include <logdepthbuf_vertex>
  }
`;
const sparkVertex = chipHeader + velocityGLSL + /* glsl */ `
  attribute vec3 drift;
  varying vec2 vRad;
  void main() {
    vec4 centre=modelViewMatrix*vec4(placement.xyz,1.);
    // Unresolved hot specks retain a little flux even when their solids
    // cover only a fraction of a pixel. Bound the solid angle at the lens.
    float radius=placement.w;
    float pix=0.00113*max(.001,-centre.z)/projectionMatrix[1][1];
    float scale=min(radius*3.1+1.55*pix,52.*pix);
    float coverage=smoothstep(.02,.79,radius/max(.00001,pix));
    float glow=coverage*(1.-smoothstep(2.,12.,radius/max(pix,.00001)));
    float flicker=.69+.24*axle.x*sin(axle.w)+.15*axle.y*cos(axle.w);
    vLight=temper.w*temper.y*incandescence(temper.x)*glow*flicker;
    vRad=position.xy;
    if(tapStep>0.){
      float gain;
      vec2 delta=displacement(placement.xyz,drift,centre.xyz);
      centre.xy+=integrateSpot(vRad,scale,delta,gain);
      vLight*=gain;
    }else centre.xy+=scale*vRad;
    gl_Position=projectionMatrix*centre;
    #include <logdepthbuf_vertex>
  }
`;
const chipFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  varying vec3 vLight;
  void main() {
    #include <logdepthbuf_fragment>
    gl_FragColor=vec4(vLight,1.);
  }
`;
const sparkFragment = /* glsl */ `
  #include <logdepthbuf_pars_fragment>
  varying vec3 vLight;
  varying vec2 vRad;
  void main() {
    #include <logdepthbuf_fragment>
    float r=dot(vRad,vRad);
    float glow=.61*exp2(-24.*r)+.077*exp2(-6.4*r);
    gl_FragColor=vec4(vLight*glow,1.);
  }
`;

export function chipPair(max) {
  const solid=new THREE.InstancedBufferGeometry();
  // Irregular cleaved faces, including the thicker bulb at the surviving end.
  const pts = [[.035,.41,.19],[0,-.29,-.13],[1.21,.014,.04],[-.45,.05,-.6],[-.91,-.03,.11],[-.33,.04,.72]];
  const data=[];
  for (let j=2;j<6;j++) {
    const k=j===5 ? 2 : j+1;
    data.push(...pts[0],...pts[j],...pts[k],...pts[1],...pts[k],...pts[j]);
  }
  solid.setAttribute('position',new THREE.Float32BufferAttribute(data,3));
  solid.computeVertexNormals();
  const halo=new THREE.InstancedBufferGeometry();
  const quad=new THREE.PlaneGeometry(2,2);
  halo.setAttribute('position',quad.attributes.position);
  halo.setIndex(quad.index);
  const attributes={};
  for(const key of ['placement','axle','temper']) {
    const a=new THREE.InstancedBufferAttribute(new Float32Array(max*4),4).setUsage(THREE.DynamicDrawUsage);
    attributes[key]=a;
    solid.setAttribute(key,a); halo.setAttribute(key,a);
  }
  const chip=new THREE.Mesh(solid,new THREE.ShaderMaterial({
    vertexShader:chipVertex, fragmentShader:chipFragment,
  }));
  const shutter=makeShutter();
  const drift=new THREE.InstancedBufferAttribute(new Float32Array(max*3),3).setUsage(THREE.DynamicDrawUsage);
  halo.setAttribute('drift',drift);
  const glow=new THREE.Mesh(halo,new THREE.ShaderMaterial({
    uniforms:shutter.uniforms,
    vertexShader:sparkVertex, fragmentShader:sparkFragment,
    blending:THREE.AdditiveBlending, transparent:true, depthWrite:false, toneMapped:false,
  }));
  chip.frustumCulled=glow.frustumCulled=false;
  chip.name='Shrapnel • Cinders';
  glow.name='Shrapnel • Hot flecks';
  solid.instanceCount=halo.instanceCount=0;
  return {chip,glow,drift,shutter,...attributes};
}
