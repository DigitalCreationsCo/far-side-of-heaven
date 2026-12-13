// Distances in the volume shader are in local nozzle radii. Only the final
// projection and depth conversion need metres.
const params = /* glsl */ `
varying vec3 vBack;
varying vec3 vSight;
varying vec4 vShape;
varying vec4 vTint;
varying vec4 vPulse;
varying vec3 vDepth;
const float throat = 1.24;
const float lip = -0.112;
`;

export const vertexShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 nozzle;
attribute vec4 spin;
attribute vec4 shape;
attribute vec4 tint;
attribute vec4 pulse;
${params}
vec3 rotateJet(vec3 v) {
  return v+2.0*cross(spin.xyz,cross(spin.xyz,v)+spin.w*v);
}
void main() {
  float z = mix(lip,shape.x,position.z);
  vec3 p = vec3(position.xy*(throat+shape.y*z),z);
  mat3 frame = mat3(modelViewMatrix)*mat3(
    rotateJet(vec3(1,0,0)),rotateJet(vec3(0,1,0)),rotateJet(vec3(0,0,1))
  );
  vec3 origin = (modelViewMatrix*vec4(nozzle.xyz,1.0)).xyz;
  vec3 eye = origin + frame*p*nozzle.w;
  vBack = p;
  vSight = isOrthographic ? vec3(0,0,-1)*frame : (eye*frame)/nozzle.w;
  vShape = shape;
  vTint = tint;
  vPulse = pulse;
  vDepth = vec3(nozzle.w,projectionMatrix[2].zw);
  gl_Position = projectionMatrix*vec4(eye,1.);
  #include <logdepthbuf_vertex>
}`;

export const fragmentShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform highp sampler3D gasNoise;
${params}

// The interpolated back face is the exit point. Intersect the reverse ray
// with all six half spaces of the frustum. This also works inside a plume.
float chord(vec3 p, vec3 ray, float cap) {
  vec4 margins = throat+vShape.y*p.z+vec4(-p.xy,p.xy);
  vec4 approach = vShape.y*ray.z+vec4(-ray.xy,ray.xy);
  vec4 bound = mix(vec4(cap),max(margins,0.0)/max(approach,1e-6),step(1e-6,approach));
  if(ray.z>1e-6) cap=min(cap,(p.z-lip)/ray.z);
  if(ray.z< -1e-6) cap=min(cap,(p.z-vShape.x)/ray.z);
  return min(cap,min(min(bound.x,bound.y),min(bound.z,bound.w)));
}

float fluctuation(vec3 p) {
  return textureLod(gasNoise,p,0.0).r*2.0-1.0;
}

// An outer expanding, cooling sheet and a high-temperature axial population.
// Flow coordinates advect shear instabilities along diverging streamlines.
vec3 radiance(vec3 p) {
  float z = max(p.z,0.0);
  float x = z/vShape.x;
  float air = vShape.z;
  float rcs = step(0.0,vPulse.z);
  float width = mix(.61,.78,air)+z*vShape.y*.62;
  vec2 stream = p.xy/width;
  if (dot(stream,stream)>2.40) return vec3(0);
  float transport = vPulse.x;
  vec3 uvw = vec3(stream*.037,z*.008-transport)+vPulse.y*vec3(2,3,5);
  float turbulence = 0., ribs = 0., grain = 0.;
  if (vPulse.w>0.0) {
    turbulence = fluctuation(uvw)*vPulse.w;
    ribs = fluctuation(uvw*vec3(3.1,3.1,2.0)+vec3(turbulence*.022,.0,transport))*vPulse.w;
    grain = fluctuation(uvw*vec3(10.5,10.5,4.0)+vec3(.0,ribs*.013,2.*transport))*vPulse.w;
  }
  float edge = 1.0 + (.044+.17*x)*(turbulence+.50*ribs+.26*grain);
  float radial = length(stream)/edge;
  float rr = radial*radial;
  float turbulent = max(.12,1.+.46*turbulence+.29*ribs+.17*grain);
  float fade = (1.-smoothstep(.54,1.,x)) * smoothstep(lip,.065,p.z)
    * (1.-smoothstep(1.09,1.47,length(stream)));
  float cooling = exp2(-2.95*x)/pow(width,1.48);
  float core = exp2(-6.2*rr);
  float warm = exp2(-2.26*rr);
  float veil = exp2(-36.*pow2(radial-.78));
  float hot = (3.56*exp2(-9.5*rr)+.59*veil)*exp2(-1.85*z);
  float emission = (.36*warm+.19*veil+.31*core)*cooling;
  // Bundles of emitting plasma climb different field lines as the hot
  // throat decompresses. Break the outer sheath into uneven filaments.
  float theta=atan(stream.y,stream.x+.00001);
  float thread=pow(.5+.5*sin(17.*theta+z*.56+1.5*turbulence+1.1*ribs),6.);
  float braid=pow(.5+.5*cos(7.*theta-.13*z+turbulence),3.1);
  float flux=max(0.,.19+.34*braid+thread*(1.+.61*turbulence));
  emission*=mix(.3+flux,1.,max(air,rcs));
  emission+=veil*thread*(.99+.36*grain)*exp2(-.89*z);
  hot*=.8+.5*braid;
  float shock = 0.;
  if (air>.001 && rcs<.5) {
    // Barrel shock and reflected cone converge at a Mach disk. Entrained
    // gas shortens the cell spacing and diffuses the downstream boundaries.
    float cell = z*(.294+.0045*z)/(.76+.24*vShape.w)+.042*turbulence;
    float leg = 2.*abs(fract(cell)-.5);
    float boundary = .14 + .66*leg;
    float shell = exp2(-pow2((radial-boundary)/(.075+.13*x)));
    float disk = exp2(-39.*leg*leg-7.3*rr);
    float inside = exp2(-1.48*rr/(.12+boundary*boundary));
    shock = air*exp2(-3.7*x)*(1.51*shell+2.12*disk+.31*inside);
    emission += .31*air*warm*exp2(-3.7*x);
  }
  if (rcs>.5) {
    float front = .17+.78*vPulse.z;
    float head = exp2(-62.*pow2(x-front)-1.86*rr);
    float release = smoothstep(.38,1.,vPulse.z);
    hot *= 1.0-release;
    emission = emission*(1.0-release)*(1.-smoothstep(front,front+.19,x))
      + head*turbulent*.34;
  }
  vec3 white = mix(vTint.rgb,vec3(1.0),.64);
  vec3 energy = vTint.rgb*emission + white*hot
    + mix(vTint.rgb,white,.42)*shock;
  return energy*fade*turbulent;
}

void main() {
  #include <logdepthbuf_fragment>
  float sight = length(vSight);
  vec3 ray = vSight/max(sight,1e-6);
  float span = chord(vBack,ray,isOrthographic ? 200. : sight);
  if (span<1e-5) discard;
  // Bias quadrature toward the hot throat when the sightline is nearly axial.
  float dz = abs(ray.z)*span;
  float reverse = step(0.,ray.z);
  float bias = min(.86,dz*.072);
  float n = floor(mix(6.,float(SAMPLES)+min(dz*1.6,24.),vPulse.w));
  float invN = 1./n;
  float jitter = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec3 light = vec3(0.);
  float weight = 0., moment = 0.;
  for(int i=0;i<SAMPLES+24;i++) {
    if(float(i)>=n) break;
    float u = (float(i)+.5+.76*(jitter-.5))*invN;
    float a = mix(u,u*u,bias);
    float dist = mix(a,1.-a,reverse)*span;
    vec3 dL = radiance(vBack-ray*dist)*(span*invN*(1.+bias*(2.*u-1.)));
    float energy = max3(dL);
    moment += energy*dist;
    weight += energy;
    light += dL;
  }
  if (weight<.00004) discard;
  // Write the luminous centre of the ray, never the remote back wall. This
  // matters when a chase camera sees the engine bell through the entire plume.
  float depthStep = (moment/weight)*(isOrthographic ? vDepth.x : 1./(gl_FragCoord.w*sight));
  vec2 zw = vec2(2.*gl_FragCoord.z-1.,1.)/gl_FragCoord.w + vDepth.yz*depthStep;
  gl_FragDepth = clamp(.5+.5*zw.x/zw.y,0.,1.);
  #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
    if (vIsPerspective!=0.) gl_FragDepth=log2(max(1.,vFragDepth-depthStep))*logDepthBufFC*.5;
  #endif
  light *= vTint.w;
  gl_FragColor = vec4(light/(1.+.094*max3(light)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
