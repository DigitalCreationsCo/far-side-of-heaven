import * as T from 'three';
import { target } from './atmosphere.js';

// Match three r187's native PMREM cubemap layout. Two faces per frame after
// initialisation. A mipmapped source captures one instant for all six faces.
const filter = /* glsl */`
  uniform sampler2D source;
  uniform int face;
  uniform float alphaSq, lodOffset;
  vec3 direction(vec2 p) {
    if(face==0) return vec3(1.,-p.y,-p.x);
    if(face==1) return vec3(-1.,-p.y,p.x);
    if(face==2) return vec3(p.x,1.,p.y);
    if(face==3) return vec3(p.x,-1.,-p.y);
    if(face==4) return vec3(p.x,-p.y,1.);
    return vec3(-p.x,-p.y,-1.);
  }
  vec3 sampleSky(vec3 L,float mip) {
    return textureLod(source,vec2(atan(L.z,L.x)*.15915494+.5,asin(clamp(L.y,-1.,1.))*.31830989+.5),mip).rgb;
  }
  void main() {
    vec3 N=normalize(direction(uv0*2.-1.));
    if(alphaSq==0.) { gl_FragColor=vec4(sampleSky(N,0.),1.); return; }
    vec3 X=normalize(cross(N,abs(N.y)<.99?vec3(0.,1.,0.):vec3(1.,0.,0.)));
    vec3 Y=cross(N,X);
    vec3 result=vec3(0.);
    float weight=0.;
    // GGX half-vector importance sampling with V=N and solid-angle LOD.
    for(int i=0;i<48;i++) {
      float u=(float(i)+.5)/48.;
      float az=float(i)*2.39996323;
      float hh=(1.-u)/(1.+(alphaSq-1.)*u);
      float nl=2.*hh-1.;
      if(nl<=0.) break;
      vec3 L=nl*N+sqrt(max(0.,1.-nl*nl))*(X*cos(az)+Y*sin(az));
      float mip=lodOffset+log2(hh*(alphaSq-1.)+1.);
      result+=sampleSky(L,mip)*nl;
      weight+=nl;
    }
    gl_FragColor=vec4(result/max(.0001,weight),1.);
  }
`;

export function createProbe(game, pass, uniforms, skyShader) {
  const size = 128, maxMip = Math.log2(size) - 3;
  const source = target(size * 4, size * 2, {
    minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true, wrapS: T.RepeatWrapping,
  });
  const cube = new T.WebGLCubeRenderTarget(size, {
    type: T.HalfFloatType, minFilter: T.LinearMipmapLinearFilter,
    generateMipmaps: false, depthBuffer: false, colorSpace: T.LinearSRGBColorSpace,
  });
  const tex = cube.texture;
  tex.isPMREMTexture = true;
  tex.name = 'Marine sky PMREM';
  for (let i = 0; i <= maxMip; i++) tex.mipmaps.push({ width: size >> i, height: size >> i });
  const params = {
    source: { value: source.texture }, face: { value: 0 },
    alphaSq: { value: 0 }, lodOffset: { value: 0 },
  };
  const convolve = pass('Wet and dry surface radiance', params, filter);
  const capture = pass('Probe capture', uniforms, skyShader + /* glsl */`
    void main() {
      float az=(uv0.x-.5)*2.*PI_A, el=(uv0.y-.5)*PI_A;
      vec3 dir=vec3(cos(az)*cos(el),sin(el),sin(az)*cos(el));
      // A diffuse sand / pavement bounce fills the lower hemisphere.
      vec3 ground=uSkyAmbient*vec3(.35,.29,.25)+uSunColor*.043*max(.0,uSunDir.y);
      vec3 sky=dir.y<-.04?ground:skyRadiance(dir,true);
      gl_FragColor=vec4(mix(ground,min(sky,vec3(6.)),smoothstep(-.04,.01,dir.y)),1.);
    }`);
  let mip = -1, face = 0, lastY, lastCover, travel = 0, initialized = false;
  const lastDir = new T.Vector3(), lastPosition = new T.Vector3();
  return (dt, snap) => {
    const h = uniforms.uSunDir.value.y, c = uniforms.cover.value;
    travel += uniforms.uWind.value.length() * dt;
    const cut = snap && (lastDir.distanceToSquared(uniforms.uSunDir.value) > 1e-6 || c !== lastCover);
    const moved = travel > 78 || lastPosition.distanceToSquared(game.camera.position) > 14400;
    const changed = Math.abs(h - lastY) > .003 + .016 * Math.abs(h) || Math.abs(c - lastCover) > .025;
    if (cut || (mip < 0 && (moved || changed))) {
      mip = face = 0;
      lastDir.copy(uniforms.uSunDir.value);
      lastPosition.copy(game.camera.position);
      lastY = h;
      lastCover = c;
      travel = 0;
      capture(source);
    }
    if (mip < 0) return;
    do {
      const roughness = T.PMREMGenerator.lodToRoughness(mip, maxMip);
      params.alphaSq.value = roughness ** 4;
      params.lodOffset.value = roughness ? Math.log2(size * Math.sqrt(6 / (48 * roughness ** 4))) + .45 : 0;
      cube.viewport.set(0, 0, size >> mip, size >> mip);
      for (let i = 0; i < 2; i++) {
        params.face.value = face;
        convolve(cube, face++, mip);
      }
      if (face === 6) {
        face = 0;
        mip++;
      }
      if (mip > maxMip) {
        mip = -1;
        if (!initialized) game.render.setEnvironment(tex);
        initialized = true;
      }
    } while (!initialized && mip >= 0);
  };
}