import * as THREE from 'three';

// Oxygen nightglow. Distances in km. Use a smooth emissivity in the shell
// itself so a camera crossing it never clips against the inside of a sphere.
const vertexShader = /* glsl */ `
  uniform mat4 invP;
  varying vec3 dir;
  void main(){
    dir=(invP*vec4(position.xy,0.,1.)).xyz*mat3(viewMatrix);
    gl_Position=vec4(position.xy,1.,1.);
  }
`;
const fragmentShader = /* glsl */ `
  uniform vec3 origin;
  uniform float brightness;
  varying vec3 dir;
  const float R=6200.;
  float densitySample(vec4 t,float delta,float width) {
    // Four-point Gauss-Legendre quadrature of the compact radial profile.
    vec4 u=(t*t+delta)/width;
    vec4 q=max(vec4(0.),1.-u*u);
    return dot(q*q,vec4(.34785485,.65214515,.65214515,.34785485));
  }
  float column(float left,float right,float delta,float width){
    float span=.5*max(0.,right-left);
    vec4 t=.5*(right+left)+span*vec4(-.86113631,-.33998104,.33998104,.86113631);
    return span*densitySample(t,delta,width);
  }
  float shell(float delta,float width,float b,float stop,float farSide) {
    float outerT=sqrt(max(0.,width-delta)), innerT=sqrt(max(0.,-width-delta));
    return column(max(b,-outerT),min(stop,-innerT),delta,width)
      + farSide*column(max(b,innerT),min(stop,outerT),delta,width);
  }
  void main(){
    vec3 ray=normalize(dir);
    float b=dot(ray,origin);
    vec3 tangent=origin-b*ray;
    float r=length(tangent);
    float stop=b<0.&&r<R ? -sqrt(max(0.,(R-r)*(R+r))) : 50000.;
    // A ray that would have to cross the dense lower atmosphere cannot
    // pick up the far-side emission. Close grazing chords retain both halves.
    float farSide=b>0.?1.:smoothstep(4.,56.,r-R);
    float d=(r-(R+95.))*(r+R+95.);
    float core=shell(d,2.*(R+95.)*1.55,b,stop,farSide);
    float mainBand=shell(d,2.*(R+95.)*3.7,b,stop,farSide);
    float wings=shell(d,2.*(R+95.)*7.7,b,stop,farSide);
    if(wings<.0001) discard;
    vec2 p=(origin+max(0.,-b-sqrt(max(0.,-d)))*ray).xz;
    float gravity=.89+.078*sin(.0091*p.x+.013*p.y+sin(.005*p.y))
                      +.04*sin(.022*p.x-.032*p.y+.8*sin(.018*p.x));
    vec3 light=(core*vec3(.054,.53,.142)+mainBand*vec3(.066,.82,.197)
                +wings*vec3(.019,.072,.048))*.00267;
    gl_FragColor=vec4(light*gravity*brightness,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #ifdef TONE_MAPPING
      gl_FragColor.a=.74;
    #endif
  }
`;

export function shellMesh(uniforms){
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  const object=new THREE.Mesh(geometry,new THREE.ShaderMaterial({
    name:'Oxygen 557.7 nm',uniforms,vertexShader,fragmentShader,
    transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,depthTest:true
  }));
  object.frustumCulled=false;
  object.renderOrder=-800;
  object.name='Mesopause • 95 km oxygen nightglow';
  object.onBeforeRender=(_,__,camera)=>uniforms.invP.value.copy(camera.projectionMatrixInverse);
  return object;
}