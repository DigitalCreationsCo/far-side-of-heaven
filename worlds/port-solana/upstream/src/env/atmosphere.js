import * as T from 'three';

// A unit triangle avoids a derivative discontinuity along the diagonal of a quad.
export function createPasses(renderer) {
  const camera = new T.Camera();
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const vertexShader = `
    varying vec2 uv0;
    void main() {
      uv0 = position.xy * 0.5 + 0.5;
      gl_Position = vec4(position.xy,0.,1.);
    }`;
  return function pass(name, uniforms, fragmentShader, defines = {}) {
    const quad = new T.Mesh(geometry, new T.ShaderMaterial({
      vertexShader, fragmentShader: 'varying vec2 uv0;\n' + fragmentShader, name,
      uniforms, defines, blending: T.NoBlending, depthTest: false, depthWrite: false, toneMapped: false,
    }));
    quad.frustumCulled = false;
    return (target, layer = 0, mip = 0) => {
      const prev = renderer.getRenderTarget();
      const face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
      renderer.setRenderTarget(target, layer, mip);
      renderer.render(quad, camera);
      renderer.setRenderTarget(prev, face, level);
    };
  };
}

export function target(w, h, extra) {
  return new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, depthBuffer: false, ...extra });
}

// Spherical Earth. Lengths in kilometres, extinction coefficients in km^-1.
// Resolve the horizon and the marine boundary layer with nonlinear LUT axes.
const medium = /* glsl */`
  const float earth = 6360.;
  const float air = 100.;
  const float pi = 3.14159265;
  float pathLength(float radius, float mu) {
    float b = radius * mu, top = earth + air;
    return sqrt(b*b + (top-radius)*(top+radius))-b;
  }
  vec3 coefficients(float h, out vec3 rayleigh, out float mie) {
    rayleigh = vec3(.005802,.013558,.03310)*exp(-h/8.);
    mie = .0065*exp(-h/1.045);
    float ozone = max(0.,1.-abs(h-25.)/15.);
    return rayleigh + 1.12*mie + ozone*vec3(.00065,.00188,.000085);
  }
  float sq(float x) { return x*x; }
  float muFromUv(float x) { return sign(x-.5)*sq(x*2.-1.); }
  vec2 lookup(float r, float mu){
    return vec2(.5+.5*sign(mu)*sqrt(abs(mu)),sqrt(max(0.,(r-earth)/air)));
  }
`;

const transmittance = medium + /* glsl */`
  void main(){
    float h = air*sq(uv0.y), mu = muFromUv(uv0.x);
    float r = earth+h;
    if(mu < -sqrt(h*(2.*earth+h))/r) { gl_FragColor=vec4(0.); return; }
    float ds = pathLength(r,mu)/64.;
    vec3 tau=vec3(0.);
    for(int i=0;i<64;i++){
      float d=(float(i)+.5)*ds;
      float alt=sqrt(r*r+d*(d+2.*r*mu))-earth;
      vec3 rr; float mm;
      tau+=coefficients(max(alt,0.),rr,mm)*ds;
    }
    gl_FragColor = vec4(exp(-tau),1.);
  }
`;

// Isotropic closure for orders >= 2. Average first-order incident radiance and
// scattering albedo over a Fibonacci sphere, then sum the geometric series.
const multiscatter = medium + /* glsl */`
  uniform sampler2D optical;
  void main(){
    float h=air*sq(uv0.y), r=earth+h, mu=muFromUv(uv0.x);
    vec3 sun=vec3(sqrt(1.-mu*mu),mu,0.);
    vec3 meanLight=vec3(0.), meanScatter=vec3(0.);
    for(int i=0;i<24;i++){
      float y=(float(i)+.5)/12.-1., a=float(i)*2.3999632;
      vec3 dir=vec3(cos(a)*sqrt(1.-y*y),y,sin(a)*sqrt(1.-y*y));
      float det=sq(r*y)-h*(r+earth);
      bool ground=y<0.&&det>0.;
      float ds=(ground ? -r*y-sqrt(det) : pathLength(r,y))/18.;
      vec3 T=vec3(1.);
      for(int j=0;j<18;j++){
        vec3 pos=vec3(0.,r,0.)+dir*((float(j)+.5)*ds);
        float rad=length(pos);
        vec3 ray; float mie;
        vec3 extinction=coefficients(max(0.,rad-earth),ray,mie);
        vec3 stepT=exp(-ds*extinction);
        vec3 W=T*(1.-stepT)*(ray+mie)/max(extinction,vec3(1e-8));
        meanLight+=W*texture2D(optical,lookup(rad,dot(pos,sun)/rad)).rgb/(4.*pi);
        meanScatter+=W;
        T*=stepT;
      }
      if(ground) meanLight+=T*(.13/pi)*max(0.,mu)*texture2D(optical,lookup(earth,mu)).rgb;
    }
    gl_FragColor=vec4(meanLight/max(vec3(1.),24.-meanScatter),1.);
  }
`;

const skyView = medium + /* glsl */`
  uniform sampler2D optical, scatter;
  uniform vec3 uSunDir,uFogColor;
  uniform float uNight, stratus, urban;
  void main(){
    float elevation=sq(uv0.y)*(.5*pi);
    float az=uv0.x*pi;
    vec3 ray=vec3(cos(az)*cos(elevation),sin(elevation),sin(az)*cos(elevation));
    float h=uSunDir.y;
    vec3 sun=vec3(sqrt(max(0.,1.-h*h)),h,0.);
    float cosTheta=dot(ray,sun);
    float phaseR=3./(16.*pi)*(1.+cosTheta*cosTheta);
    const float g=.79;
    float phaseM=(1.-g*g)/(4.*pi*pow(1.+g*g-2.*g*cosTheta,1.5));
    float radius=earth+.008, lengthToTop=pathLength(radius,ray.y);
    vec3 L=vec3(0.), T=vec3(1.);
    // Quadratic spacing concentrates samples in the aerosol layer.
    for(int i=0;i<36;i++){
      float d=lengthToTop*sq((float(i)+.5)/36.);
      float ds=lengthToTop*(float(i)*2.+1.)/(36.*36.);
      vec3 pos=vec3(0.,radius,0.)+ray*d;
      float r=length(pos);
      vec2 tc=lookup(r,dot(pos,sun)/r);
      vec3 rayleigh; float mie;
      vec3 extinction=coefficients(max(0.,r-earth),rayleigh,mie);
      vec3 source=texture2D(optical,tc).rgb*(phaseR*rayleigh+phaseM*mie)
                  +texture2D(scatter,tc).rgb*(rayleigh+mie);
      vec3 stepT=exp(-ds*extinction);
      L+=T*source*(1.-stepT)/max(extinction,vec3(1e-8));
      T*=stepT;
    }
    L*=vec3(14.8,18.9,21.);
    L*=1.-.13*pow(max(0.,cosTheta),18.)*(1.-smoothstep(.24,.5,h));
    // Long slant paths at sunrise are strongly filtered by maritime aerosol.
    float lowSun=1.-smoothstep(.0,.57,h);
    float horizon=exp(-ray.y*4.1);
    float facing=smoothstep(-.64,.92,cosTheta);
    float tint=lowSun*max(horizon*(.27+.73*facing),.85*pow(max(0.,cosTheta),5.));
    L*=mix(vec3(1.),vec3(1.14,.43,.098),tint);
    float day=smoothstep(-.08,.06,h);
    float belt=exp(-sq((ray.y-.12)/.175))*lowSun*day;
    // Warm aerosol layer. Preserve a cooler, darker antisolar zenith.
    L=mix(L,vec3(1.18,.419,.183),belt*(.081+.32*facing+.32*max(0.,cosTheta)));
    L*=mix(vec3(1.),vec3(.91,.79,.73),lowSun*day);
    L+=vec3(.48,.115,.027)*lowSun*horizon*(.09+.91*facing)*smoothstep(-.107,.015,h);
    L+=vec3(.69,.115,.018)*exp(-pow(max(0.,1.-cosTheta),.7)*17.)*smoothstep(-.13,.02,h)*lowSun;
    // Twilight glow on the far side of the planet, with a cool shadow below it.
    float band = exp(-sq((ray.y-.102+min(0.,h)*.19)/.047));
    float dusk = exp(-sq((h+.018)/.115));
    L+=vec3(.122,.065,.049)*band*dusk*smoothstep(.05,.9,-cosTheta);
    L+=vec3(.014,.068,.177)*exp(-sq((h+.068)/.077))*(.55+.45*ray.y);
    vec3 dark=vec3(.0025,.004,.01)+vec3(.016,.017,.024)*exp(-ray.y*6.);
    vec3 sodium=vec3(.0075,.011,.017)+vec3(.022,.036,.062)*exp(-ray.y*6.)
               +vec3(.089,.032,.009)*exp(-ray.y*27.);
    L+=uNight*mix(dark,sodium,urban);
    // Pale pink aerosol under a still-cool upper sky on the Atlantic side.
    float dawn=smoothstep(0.,.85,uSunDir.x)*(1.-smoothstep(.028,.32,h))*smoothstep(-.122,-.024,h);
    L*=mix(vec3(1.),vec3(.92,.937,1.075),dawn);
    L=mix(L,vec3(.073,.174,.391),dawn*smoothstep(.058,.57,ray.y)*.63);
    L+=dawn*vec3(.023,.013,.068)*smoothstep(.02,.24,ray.y);
    // Low altitude salt aerosol and the urban light dome.
    L=mix(L,uFogColor*(1.-.58*ray.y),stratus*.994);
    L=mix(L,uFogColor,(.85-.65*max(cosTheta,0.))*exp(-ray.y*29.));
    // Last grazing light under the cool shadow belt. Keep this narrow
    // return on the horizon itself, away from the diffuse material fog.
    float afterglow=exp(-sq((h+.079)/.068));
    float slant=exp(-sq((ray.y-.019)/.026));
    float quay=urban*uNight*exp(-sq((ray.y-.012)/.017));
    L=mix(L,vec3(.326,.187,.103),afterglow*slant*(.43+.18*facing)*(1.-stratus));
    L+=vec3(.038,.012,.002)*quay*(1.-stratus*.8);
    gl_FragColor=vec4(L,1.);
  }
`;

export const sampleAtmosphere = /* glsl */`
  uniform vec3 uSunDir, uSunColor, uMoonDir, uSkyAmbient, uFogColor;
  uniform float uNight, stratus, cover, storm, flash, urban;
  uniform sampler2D skyView;
  const float PI_A=3.14159265;
  vec3 airLight(vec3 ray){
    float ca=dot(normalize(ray.xz+vec2(1e-7)),normalize(uSunDir.xz));
    vec2 coord=vec2(acos(clamp(ca,-1.,1.))/PI_A,sqrt(asin(clamp(ray.y,0.,1.))*(2./PI_A)));
    return texture2D(skyView,coord).rgb;
  }
`;

export function bakeAir(pass, uniforms) {
  const optical = target(384, 128), scatter = target(48, 32), sky = target(256, 128);
  pass('Atmospheric transmittance', {}, transmittance)(optical);
  uniforms.optical = { value: optical.texture };
  pass('Multiple scattering', uniforms, multiscatter)(scatter);
  uniforms.scatter = { value: scatter.texture };
  const compute = pass('Sky view', uniforms, skyView);
  uniforms.skyView = { value: sky.texture };
  let altitude, cloud, glow, east;
  return () => {
    const y = uniforms.uSunDir.value.y, c = uniforms.stratus.value;
    const city = uniforms.urban.value * uniforms.uNight.value;
    const morning = uniforms.uSunDir.value.x > 0;
    if (east === morning && Math.abs(y - altitude) < .00055 && Math.abs(cloud - c) < .005 && Math.abs(glow - city) < .015) return;
    glow = city;
    east = morning;
    compute(sky);
    altitude = y;
    cloud = c;
  };
}