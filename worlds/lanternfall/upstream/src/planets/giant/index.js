// Deep belts of ammonia ice over absorbing ochre clouds. The texture is a
// periodic velocity potential and its analytic curl, never a surface map.
function flowTable(THREE, seed) {
  const cells = 32, size = cells * 8;
  let bits = (seed ^ 0x732be9a7) >>> 0;
  const random = () => {
    bits ^= bits << 13;
    bits ^= bits >>> 17;
    bits ^= bits << 5;
    return (bits >>> 0) / 2147483648 - 1;
  };
  const data = new Uint8Array(size * size * 4);
  const fields = Float32Array.from({length: 2 * cells * cells}, random);
  // Catmull–Rom basis and its derivative, evaluated at texel centres.
  const basis = Array.from({length: 8}, (_, i) => {
    const u = (i + .5) / 8, v = u * u;
    return [
      [-.5*u + v - .5*u*v, 1 - 2.5*v + 1.5*u*v, .5*u + 2*v - 1.5*u*v, -.5*v + .5*u*v],
      [-.5 + 2*u - 1.5*v, -5*u + 4.5*v, .5 + 4*u - 4.5*v, -u + 1.5*v]
    ];
  });
  const pack = f => Math.max(0, Math.min(255, Math.round(127.5 + f * 127.5)));
  for (let j = 0, idx = 0; j < size; ++j) {
    const [by, dy] = basis[j & 7];
    for (let i = 0; i < size; ++i) {
      const [bx, dx] = basis[i & 7];
      let x = 0, y = 0, a = 0, b = 0;
      for (let s = 0; s < 4; ++s) {
        for (let r = 0; r < 4; ++r) {
          const id = (((j >> 3) + s - 1) & 31) * cells + (((i >> 3) + r - 1) & 31);
          const p = fields[id];
          x += bx[r] * dy[s] * p;
          y -= dx[r] * by[s] * p;
          a += bx[r] * by[s] * p;
          b += bx[r] * by[s] * fields[id + cells*cells];
        }
      }
      data[idx++] = pack(x * .54);
      data[idx++] = pack(y * .54);
      data[idx++] = pack(a);
      data[idx++] = pack(b);
    }
  }
  const map = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  map.name = 'Giant / periodic velocity and tracer fields';
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

const vertex = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform vec3 uSunDir;
  uniform float uRadius;
  varying vec3 gP, gView, gSun;
  varying vec2 gGeo;
  void main(){
    vec4 w = modelMatrix * vec4(position, 1.);
    // Transform both vectors into the equatorial frame of the parent.
    gView = ((cameraPosition-w.xyz) * mat3(modelMatrix)) / uRadius;
    gSun = normalize(uSunDir * mat3(modelMatrix));
    gP = position / uRadius;
    // Interpolate unwrapped longitude to avoid a derivative seam in the flow.
    gGeo = (uv-vec2(.25,.5))*vec2(PI2, PI);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    #include <logdepthbuf_vertex>
  }
`;

const common = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec3 gP, gView, gSun;
  varying vec2 gGeo;
  const float gPolar = .935;
  const vec3 gBasis = vec3(1.,1./gPolar,1.);
`;

const weather = /* glsl */ `
  uniform sampler2D uCurrents;
  uniform float uTime;
  vec4 flow(vec2 p, float east, float north){
    // Integer longitudinal frequencies make this domain periodic.
    return texture2D(uCurrents,p*vec2(east,north)*RECIPROCAL_PI2)*2.-1.;
  }
  mat2 turn(float a){
    float c=cos(a),s=sin(a);
    return mat2(c,s,-s,c);
  }
  float vortex(inout vec2 q, vec2 centre, vec2 scale, float power){
    vec2 p=q-centre;
    p.x=mod(p.x+PI,PI2)-PI;
    vec2 d=p/scale;
    float r=dot(d,d);
    // Differential rotation captures and stretches adjacent jet streamers.
    float twist=power*exp(-1.26*r);
    q+=(turn(twist)*d-d)*scale;
    return sqrt(r);
  }
  float zone(float y,float centre,float w,float feather){
    return 1.-smoothstep(w-feather,w+feather,abs(y-centre));
  }
  vec3 giantWeather(vec3 n, out float relief){
    vec2 q=gGeo;
    float lat=q.y;
    float polar=smoothstep(1.14,1.47,abs(lat));
    // Drift follows the giant's rotation, and reverses slightly across jets.
    q.x-=uTime*(.000208+.000012*sin(lat*42.));
    q.y+=.0060*sin(5.*q.x+13.*lat)+.0031*sin(11.*q.x-28.*lat);
    vec4 eddy=flow(q,1.,2.1);
    q.y+=.007*eddy.w+.003*flow(q,3.,5.5).z;
    // Storms distort a common set of underlying bands. The smaller white
    // ovals wander around opposite sides of the two temperate jet streams.
    float major=vortex(q,vec2(.75,.266),vec2(.168,.092),6.7);
    major=min(major,vortex(q,vec2(.915,-.245),vec2(.128,.074),-5.7));
    float pearl=vortex(q,vec2(.457,.218),vec2(.060,.037),-5.7);
    pearl=min(pearl,vortex(q,vec2(1.012,.336),vec2(.053,.038),-5.2));
    pearl=min(pearl,vortex(q,vec2(.201,-.306),vec2(.106,.062),-6.5));
    pearl=min(pearl,vortex(q,vec2(-.130,-.287),vec2(.047,.030),-4.8));
    pearl=min(pearl,vortex(q,vec2(-.670,.483),vec2(.093,.073),6.35));
    pearl=min(pearl,vortex(q,vec2(1.612,-.515),vec2(.086,.054),-5.9));
    pearl=min(pearl,vortex(q,vec2(-2.235,.223),vec2(.124,.076),6.6));

    float t=abs(q.y);
    float fronts=clamp(.45 + zone(t,.232,.077,.045)*.55
                          + zone(t,.492,.057,.041)*.46
                          - zone(t,.051,.064,.041)*.30, .15, 1.);
    float activeJet=fronts*(.84+.27*eddy.z);
    vec2 p=q;
    // Integrate a frozen velocity field backward. Sub-stepping retains the
    // rolled-up edges of eddies that a single noise displacement would lose.
    vec2 stepSize=activeJet*vec2(.055,.024);
    for (int i=0;i<3;++i) {
      vec2 w=flow(p,2.,4.45).xy;
      p-=stepSize*flow(p-w*stepSize*.5,2.,4.45).xy;
    }
    vec4 s=flow(p,4.,8.5);
    p+=s.xy*vec2(.020,.008)*fronts;
    vec4 loose=flow(p,7.,12.9);
    p+=vec2(.010,.004)*loose.xy*fronts;
    p+=flow(p,15.,28.).xy*vec2(.0037,.0019);
    float y=p.y;
    // Broad absorbing belts separated by high, bright cloud shelves.
    float belt=.39*zone(y,.021,.091,.021)
              -.56*zone(y,.206,.078,.025)
              +.25*zone(y,.312,.022,.018)
              -.34*zone(y,.440,.056,.023)
              -.42*zone(y,-.185,.047,.023)
              -.24*zone(y,-.312,.058,.035)
              +.20*zone(y,-.440,.044,.019)
              -.36*zone(y,-.550,.031,.016);
    vec4 broad=flow(vec2(p.x,y),1.,8.1);
    vec4 high=flow(p,3.,23.);
    vec4 lace=flow(p,8.,54.);
    vec4 wisps=flow(p,19.,108.);
    vec4 foam=flow(p,44.,179.);
    vec4 ice=flow(q,86.,235.);
    // A narrow turbulent wave train rides inside each differently coloured zone.
    float streak=.21*broad.z+.17*high.z+.118*lace.z+.093*wisps.z
                +.070*foam.z+.042*ice.z;
    float pigment=.51+belt+streak+.14*s.z+.088*loose.w;
    vec3 cold=vec3(.118,.052,.061);
    vec3 colour=mix(cold,vec3(.543,.180,.065),smoothstep(-.20,.36,pigment));
    colour=mix(colour,vec3(.906,.546,.243),smoothstep(.23,.68,pigment));
    colour=mix(colour,vec3(1.055,.911,.697),smoothstep(.53,1.06,pigment));
    // Dark, colder air wells up through incisions in the pale cloud deck.
    float holes=smoothstep(.42,.84,-broad.w*.58-high.w*.54-lace.w*.23);
    colour=mix(colour,vec3(.071,.126,.179),holes*.72);
    float blue=smoothstep(.59,1.22,abs(y)+.09*broad.z+.06*high.z);
    colour=mix(colour,vec3(.125,.257,.356)*(.86+.72*pigment),blue*.82);

    // Thin, irregular white collar and torn ochre interior of the great oval.
    float r=major+.074*lace.w+.075*loose.z+.043*wisps.w;
    float wall=zone(r,1.03,.105,.095);
    float core=1.-smoothstep(.68,1.04,r);
    vec3 umber=mix(vec3(.453,.060,.027),vec3(1.08,.315,.080),
                   smoothstep(-.37,.33,streak+.24*loose.w-.12*high.w));
    colour=mix(colour,umber,core*.88);
    colour=mix(colour,vec3(1.11,.90,.65),wall*(.61+.20*high.w));
    float oval=1.-smoothstep(.48,1.,pearl+.16*streak+.09*loose.z);
    colour=mix(colour,vec3(1.07,.91,.75),oval*.82);
    float towers=smoothstep(.38,.825,.48*lace.w+.42*wisps.w+.36*foam.w+.19*ice.w);
    colour=mix(colour,vec3(1.15,.985,.820),towers*fronts*.72);
    // A polar projection takes over before longitude degenerates.
    vec2 pole=turn(11.*length(n.xz))*n.xz;
    pole+=flow(pole,5.,5.).xy*.025;
    float cap=.24*flow(pole,9.,10.).z+.16*flow(pole,27.,32.).z+.08*flow(pole,64.,78.).z;
    colour=mix(colour,vec3(.149,.249,.323)*(1.+cap*1.65),polar);
    relief=mix(.25*pigment+.34*towers+.19*foam.w+.14*ice.w+.15*wisps.w,cap,polar);
    return colour * (1.+(.14*loose.z+.095*wisps.z+.079*foam.z+.055*ice.z)*(1.-polar));
  }
`;

const surface = /* glsl */ `
  float gTransmission(vec3 pos,vec3 sun){
    // Intersect the ray towards the star with the equatorial plane. Project
    // the star's finite angular radius onto the ring plane for the penumbra.
    float sy=max(.001,abs(sun.y));
    float t=abs(pos.y)/sy;
    vec2 hit=pos.xz+t*sun.xz;
    float r=length(hit);
    float slope=dot(hit/max(r,.001),sun.xz)/sy;
    float w=.0092*t*sqrt(1.+slope*slope);
    float a=ringOpacity(r)*.32
           +(ringOpacity(r-.413*w)+ringOpacity(r+.413*w))*.224
           +(ringOpacity(r-.794*w)+ringOpacity(r+.794*w))*.116;
    a*=step(pos.y*sun.y,0.);
    return pow(clamp(1.-a,.006,1.),clamp(.85/sy,1.,2.6));
  }

  void main(){
    #include <logdepthbuf_fragment>
    vec3 n=normalize(gP*gBasis);
    vec3 pos=n/gBasis;
    vec3 N=normalize(n*gBasis);
    vec3 V=normalize(gView), L=normalize(gSun);
    float h;
    vec3 cloud=giantWeather(n,h);
    float mu=dot(N,L), limb=max(dot(N,V),0.);
    float trans=gTransmission(pos,L);
    // Directional microrelief of billowing tops using projected derivatives.
    vec3 pixelX=normalize(dFdx(pos)),pixelY=normalize(dFdy(pos));
    float tilt=dot(vec2(dFdx(h),dFdy(h)),vec2(dot(pixelX,L),dot(pixelY,L)));
    float daylight=smoothstep(-.043,.047,mu);
    float insolation=daylight*(.113+1.27*pow(max(mu,0.),.72));
    insolation*=clamp(1.-tilt*.64,.72,1.27);
    float dusk=exp(-abs(mu)*10.);
    vec3 direct=mix(vec3(1.,.957,.881),vec3(1.10,.602,.334),dusk);
    // Reflected blue ring light and diffuse sky irradiance on the dark side.
    float bounce=.49+.51*exp(-abs(n.y)*4.);
    vec3 fill=vec3(.049,.073,.148)*bounce;
    vec3 base=mix(cloud,vec3(dot(cloud,vec3(.29,.57,.14))),.58);
    vec3 rgb=cloud*direct*trans*insolation + base*fill;
    float twilight=smoothstep(-.227,.25,mu);
    float forward=pow(max(0.,dot(-V,L)),6.);
    float rim=exp(-limb*limb*19.);
    vec3 scatter=vec3(.148,.343,.603)*(.047+(twilight*.72+.81*forward)*trans);
    rgb=mix(rgb,scatter,.42*rim)+scatter*exp(-limb*limb*164.)*.71;
    rgb+=vec3(.009,.014,.031)*(1.-daylight)*(.5+.5*bounce);
    gl_FragColor=vec4(max(rgb,vec3(0.)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const limb = /* glsl */ `
  void main(){
    #include <logdepthbuf_fragment>
    // The opaque disc masks the far side of the shell. Impact parameter in
    // ellipsoidal space gives tangent altitude without a long ray march.
    vec3 view=normalize(gView*gBasis);
    vec3 p=gP*gBasis*1.009;
    vec3 tangent=p-view*dot(p,view);
    float altitude=max(length(tangent)-1.,0.);
    float mu=dot(normalize(tangent*gBasis),normalize(gSun));
    float intensity=smoothstep(-.22,.29,mu);
    float forward=pow(max(dot(-normalize(gView),normalize(gSun)),0.),6.);
    float alpha=exp(-altitude*641.)*(.08+.78*intensity+.15*forward);
    gl_FragColor=vec4(vec3(.243,.562,.960)*(.23+.77*intensity+.9*forward),alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function makeGiant({THREE, quality, seed, sun, radius, ringGLSL}) {
  const segments = quality === 'preview' ? 256 : 448;
  const shape = new THREE.SphereGeometry(radius, segments, segments / 2);
  shape.scale(1, .935, 1);
  const uniforms = {
    uCurrents: {value: flowTable(THREE, seed)},
    uSunDir: {value: sun},
    uRadius: {value: radius},
    uTime: {value: 0}
  };
  const object = new THREE.Mesh(shape, new THREE.ShaderMaterial({
    name: 'Giant / cloud tops and ring penumbra',
    uniforms,
    vertexShader: vertex,
    fragmentShader: common + '\n' + ringGLSL + '\n' + weather + surface
  }));
  object.name = 'Giant / equatorial frame';
  const haze = new THREE.Mesh(shape, new THREE.ShaderMaterial({
    name: 'Giant / stratospheric haze',
    uniforms,
    vertexShader: vertex,
    fragmentShader: common + limb,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false
  }));
  haze.name = 'Giant / atmospheric limb';
  haze.scale.setScalar(1.009);
  object.add(haze);
  return {
    object,
    update(t) {
      // Exact wrap. Near the cut, dt/dt_film is unity on both sides.
      const phase = (t % 48) * Math.PI / 24;
      uniforms.uTime.value = Math.sin(phase) * 24 / Math.PI;
    }
  };
}
