import * as THREE from 'three';

// One upload per event, not per chip. The divisor replicates a compact event record
// for its entire shower; the shader reconstructs each trajectory in closed form.
export function shower({name, base, capacity, count, vertex, fragment, additive=false, side=THREE.FrontSide, order=9}) {
  const geo=new THREE.InstancedBufferGeometry().copy(base);
  const data=new THREE.InstancedInterleavedBuffer(new Float32Array(capacity*16),16,count).setUsage(THREE.DynamicDrawUsage);
  ['place','normalAge','motion','extra'].forEach((key,j)=>{
    geo.setAttribute(key,new THREE.InterleavedBufferAttribute(data,4,4*j));
  });
  const material=new THREE.ShaderMaterial({
    vertexShader:`#include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec4 place,normalAge,motion,extra;
      #define R place.w
      #define AGE normalAge.w
      #define NPER ${count}
      #define U motion.w
      #define ENERGY extra.x
      #define KIND extra.z
      #define SPAN extra.w
      vec3 worldOrigin(){ return place.xyz + motion.xyz*AGE; }
      uint rng;
      void initStream(int id) {
        rng = (uint(id)+floatBitsToUint(extra.y))*2246822519u+17u;
      }
      float rand1(){
        rng=rng*747796405u+2891336453u;
        uint f=((rng>>((rng>>28u)+4u))^rng)*277803737u;
        return float((f>>22u)^f)*(1./4294967296.);
      }
      vec3 unitDir(){
        float a=rand1()*6.2831853;
        float z=rand1()*2.-1.;
        return vec3(sqrt(max(0.,1.-z*z))*vec2(cos(a),sin(a)),z);
      }
      mat3 axes(vec3 n) {
        vec3 x=normalize(cross(n,abs(n.y)>.9 ? vec3(1,0,0) : vec3(0,1,0)));
        return mat3(x,cross(n,x),n);
      }
      mat3 rotation(vec3 n,float a) {
        vec3 ca=cos(a)*vec3(1),sa=sin(a)*n;
        return mat3(ca.x,sa.z,-sa.y, -sa.z,ca.y,sa.x, sa.y,-sa.x,ca.z)
             + (1.-ca.x)*outerProduct(n,n);
      }
      ${vertex}
    `,
    fragmentShader:`#include <common>
      #include <logdepthbuf_pars_fragment>
      ${fragment}
      void main(){
        #include <logdepthbuf_fragment>
        gl_FragColor=surface();
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent:additive, depthWrite:!additive, side,
    blending:additive?THREE.AdditiveBlending:THREE.NoBlending,
  });
  geo.instanceCount=0;
  const object=new THREE.Mesh(geo,material);
  object.name=name; object.renderOrder=additive?order:0; object.frustumCulled=false;
  function update(events){
    let n=0;
    for (const e of events){
      if(n>=capacity)break;
      const offset=n++*16, buf=data.array;
      e.pos.toArray(buf,offset);buf[offset+3]=e.size;
      e.dir.toArray(buf,offset+4);buf[offset+7]=e.age;
      e.vel.toArray(buf,offset+8);buf[offset+11]=e.u;
      buf[offset+12]=e.strength;buf[offset+13]=e.seed/4294967296;
      buf[offset+14]=e.type==='ice'?0:e.type==='vent'?1:e.type==='impact'?2:3;
      buf[offset+15]=e.duration;
    }
    geo.instanceCount=n*count; object.visible=n>0;
    if(n) {
      data.clearUpdateRanges();data.addUpdateRange(0,n*16);data.needsUpdate=true;
    }
  }
  return {object,update};
}
export const noise3=`
  float hash3(vec3 p) {
    p=fract(p*.1031);p+=dot(p,p.zyx+33.33);
    return fract((p.x+p.y)*p.z);
  }
  float noise3(vec3 p) {
    vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
               mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+1.),f.x),f.y),f.z);
  }
  float detail(vec3 p) {
    return noise3(p)*.55+noise3(p*2.11+5.)*.25+noise3(p*4.31-3.)*.13+noise3(p*9.7)*.07;
  }
`;
