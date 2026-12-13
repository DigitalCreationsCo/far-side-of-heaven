import * as THREE from 'three';

// A periodic field of water-vapour concentration. The three length scales share
// a volume texture so changing wind direction never reveals a camera-facing sheet.
function humidityTexture() {
  let seed = 0x71a29fc1;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  function octave(n) {
    const grid = Float32Array.from({ length: n ** 3 }, random);
    const at = (x, y, z) => grid[(x % n) + n * ((y % n) + n * (z % n))];
    const eased = t => t * t * (3 - 2 * t);
    const mix = (a, b, t) => a + (b - a) * t;
    return (u, v, w) => {
      const X = u * n, Y = v * n, Z = w * n;
      const x = Math.floor(X), y = Math.floor(Y), z = Math.floor(Z);
      const dx = eased(X - x), dy = eased(Y - y), dz = eased(Z - z);
      const plane = k => mix(
        mix(at(x, y, k), at(x + 1, y, k), dx),
        mix(at(x, y + 1, k), at(x + 1, y + 1, k), dx), dy);
      return mix(plane(z), plane(z + 1), dz);
    };
  }
  const broad = octave(3), curls = octave(8), wisps = octave(17);
  const size = 48, data = new Uint8Array(size ** 3);
  let index = 0;
  for (let z = 0; z < size; z++) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size, v = y / size, w = z / size;
        data[index++] = Math.round(255 * (
          .58 * broad(u, v, w) + .30 * curls(u, v, w) + .12 * wisps(u, v, w)));
      }
    }
  }
  const texture = new THREE.Data3DTexture(data, size, size, size);
  texture.format = THREE.RedFormat;
  texture.type = THREE.UnsignedByteType;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

const vertexShader = `
  out vec2 screenUV;
  void main() {
    screenUV = position.xy * .5 + .5;
    gl_Position = vec4(position.xy, 0., 1.);
  }
`;

const fragmentShader = `
  precision highp sampler3D;
  #include <packing>
  uniform sampler2D sceneDepth;
  uniform sampler2D sunShadow;
  uniform sampler3D humidity;
  uniform mat4 inverseProjection;
  uniform mat4 cameraToWorld;
  uniform mat4 worldToShadow;
  uniform vec3 sunDirection;
  uniform vec3 sunColor;
  uniform vec3 openLight;
  uniform vec2 shadowTexel;
  uniform float sunStrength;
  uniform float clock;
  uniform float hasShadow;
  uniform vec3 impactCentre;
  uniform float hasFall;
  in vec2 screenUV;
  out vec4 fogOutput;

  float clearToSun(vec3 uvz, vec2 offset) {
    float blockingDepth = unpackRGBAToDepth(texture(sunShadow, uvz.xy + offset * shadowTexel));
    return smoothstep(-.00036, .00025, blockingDepth - uvz.z);
  }

  float sunlight(vec3 world, float opening) {
    float surroundings = mix(.22, .69, opening);
    if (hasShadow < .5) return surroundings;
    vec4 q = worldToShadow * vec4(world, 1.);
    vec3 uvz = q.xyz / q.w;
    vec3 border = min(uvz, 1. - uvz);
    float inside = smoothstep(.0005, .035, min(min(border.x, border.y), border.z));
    if (inside <= 0.) return surroundings;
    float penumbra=5.4+3.2*(.5+.5*sin(world.y*.54+world.x*.31+world.z*.21));
    float visible = .22 * clearToSun(uvz, vec2(0.));
    visible += .16 * clearToSun(uvz, penumbra*vec2(.88,-.35));
    visible += .16 * clearToSun(uvz, penumbra*vec2(-.71,-.53));
    visible += .16 * clearToSun(uvz, penumbra*vec2(-.11,.95));
    visible += .15 * clearToSun(uvz, penumbra*vec2(.50,.47));
    visible += .15 * clearToSun(uvz, penumbra*vec2(-.53,.24));
    return mix(surroundings, visible, inside);
  }

  void main() {
    float depth = texture(sceneDepth, screenUV).r;
    vec4 endView = inverseProjection * vec4(screenUV * 2. - 1., depth * 2. - 1., 1.);
    vec3 endPoint = endView.xyz / endView.w;
    float distanceToSurface = min(length(endPoint), 94.);
    vec3 direction = normalize(mat3(cameraToWorld) * endPoint);
    vec3 origin = cameraToWorld[3].xyz;
    float cosine = dot(direction, sunDirection);
    // The forward lobe increases when the observer turns toward the sun.
    const float anisotropy = .51;
    float phase = (1. - anisotropy * anisotropy)
      / pow(1. + anisotropy * anisotropy - 2. * anisotropy * cosine, 1.5);
    vec3 daylight = sunColor * sunStrength * (.13 + .30 * phase);
    float transmittance = 1.;
    vec3 scattered = vec3(0.);
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    float previousDistance = 0.;
    const int steps = 23;
    for (int i = 0; i < steps; ++i) {
      float fi = float(i + 1) / float(steps);
      float nextDistance = distanceToSurface * fi * (.43 + .57 * fi);
      float lengthOfStep = nextDistance - previousDistance;
      float sampleAt = previousDistance + lengthOfStep *
        (.22 + .56 * fract(jitter + .618034 * float(i)));
      previousDistance = nextDistance;
      vec3 world = origin + direction * sampleAt;
      float low = exp(-max(.0, world.y - .5) * .105);
      float opening = smoothstep(58., 72., -world.z);
      float sheltered = 1. - opening;
      vec3 advected = world * vec3(.038, .067, .034) + vec3(-clock * .0017, .19, clock * .0008);
      float vapor = .72*texture(humidity, advected).r
        + .28*texture(humidity, advected*2.53+vec3(.41,.12,-.18)).r;
      float drawn = smoothstep(.24, .74, vapor);
      vec2 gorge = (world.xz - vec2(1.4, -108.)) / vec2(10.,12.);
      float spindrift = exp(-dot(gorge, gorge)) * exp(-max(0., world.y) * .20);
      // The wind clears the low air through the gate. Moisture collects along
      // the treetops and in the pool basin, each with its own incident light.
      float forestAir=.0028 + low * (.0039 + sheltered * .0016)+(.0036+.0075*low)*drawn;
      float crownHeight=smoothstep(6.,19.,world.y);
      float openAir=.00058+.00105*drawn+crownHeight*(.00094+.0023*drawn);
      float air=mix(forestAir,openAir,opening);
      float basinMist=.015*spindrift*(.32+drawn);
      float extinction=air+basinMist;
      float visibility = sunlight(world, opening);
      vec3 forestLight=vec3(.049,.074,.076)*(.86+.15*(1.-low)+.10*drawn)*openLight
        +daylight*visibility*(.72+.28*drawn);
      vec3 clearingLight=mix(vec3(.105,.149,.178),vec3(.20,.265,.31),crownHeight)*openLight
        +daylight*visibility*(.074+.080*crownHeight);
      vec3 sprayLight=vec3(.46,.56,.605)*openLight+daylight*visibility*.075;
      vec3 radiance=(mix(forestLight,clearingLight,opening)*air+sprayLight*basinMist)/extinction;
      if(hasFall>.5 && world.z<-101. && world.y<18.5 && world.y>-.5){
        // Fine airborne water follows the free jet before the cross-breeze
        // carries it out over the pool. Density is integrated along the same
        // camera ray as the forest air so distant rock shows through the spray.
        float h=clamp(world.y/21.,0.,1.),flight=sqrt(1.-h);
        vec3 centre=impactCentre+vec3(-.62-1.05*h,world.y-impactCentre.y,-2.95*(1.-flight));
        vec3 d=world-centre;
        vec3 cell=world*vec3(.26,.19,.33)+vec3(-clock*.05,clock*.39,clock*.014);
        float curl=texture(humidity,cell).r;
        vec2 column=vec2(d.x-.39*(1.-h)-.59*(curl-.5),d.z-.46*(1.-h))/vec2(1.65+.56*flight,.81+.38*flight);
        float airborne=.14*exp(-dot(column,column))*(.22+.78*smoothstep(.18,.77,curl))*(1.-smoothstep(.45,.90,h));
        radiance=(radiance*extinction+airborne*(vec3(.51,.615,.65)*openLight+daylight*.10*visibility))/(extinction+airborne);
        extinction+=airborne;
      }
      if(hasFall>.5 && world.z<-100. && world.y<6.8){
        vec3 d=world-impactCentre;
        float h=max(d.y,0.);
        vec3 advect=world*vec3(.12,.14,.13)+vec3(-clock*.015,-clock*.032,clock*.007);
        float swirl=texture(humidity,advect).r;
        d.x-=.19*h+.51*sin(h*.89+clock*.30);
        d.z-=.33*h;
        vec3 ell=d/vec3(3.25+h*.32,2.15,.99+h*.33);
        float veil=exp(-dot(ell,ell))*(.44+.56*smoothstep(.23,.71,swirl))*.72;
        vec3 side=vec3((d.x-2.6)/2.65,(d.y-.55)/1.28,(d.z-1.85)/1.46);
        veil+=exp(-dot(side,side))*.14*swirl;
        veil*=smoothstep(-.35,.19,d.y);
        radiance=(radiance*extinction+(vec3(.51,.61,.635)*openLight+daylight*.12*visibility)*veil)/(extinction+veil);
        extinction+=veil;
      }
      float attenuation = exp(-extinction * lengthOfStep);
      scattered += transmittance * (1. - attenuation) * radiance;
      transmittance *= attenuation;
    }
    fogOutput = vec4(scattered, transmittance);
  }
`;

export function createVolume(renderer, camera, daylight, economy=false) {
  const vapor = humidityTexture();
  const resolutionScale=economy ? .26 : .4;
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    depthBuffer: false, stencilBuffer: false, generateMipmaps: false,
  });
  target.texture.name = 'Incident light and atmospheric transmittance';
  const filtered=target.clone();
  filtered.texture.name='Continuous air scattering';
  const uniforms = {
    sceneDepth: { value: null }, sunShadow: { value: null }, humidity: { value: vapor },
    inverseProjection: { value: camera.projectionMatrixInverse }, cameraToWorld: { value: camera.matrixWorld },
    worldToShadow: { value: daylight.sun.shadow.matrix }, sunDirection: { value: daylight.sunDirection },
    sunColor: { value: daylight.sun.color }, sunStrength: { value: 1 }, clock: { value: 0 },openLight:daylight.openLight,
    hasShadow: { value: 0 }, shadowTexel: { value: new THREE.Vector2(1, 1) },
    impactCentre:{value:new THREE.Vector3(1.4,-.48,-109.4)},hasFall:{value:0},
  };
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, glslVersion: THREE.GLSL3,
    depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
  });
  const filter=new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,vertexShader,
    uniforms:{source:{value:target.texture},depthMap:{value:null},texel:{value:new THREE.Vector2(1,1)},
      clipPlanes:{value:new THREE.Vector2(camera.near,camera.far)}},
    depthTest:false,depthWrite:false,blending:THREE.NoBlending,toneMapped:false,
    fragmentShader:`uniform sampler2D source,depthMap;uniform vec2 texel,clipPlanes;
      in vec2 screenUV;out vec4 light;
      float distanceAt(vec2 coord){float z=texture(depthMap,coord).r;
        return clipPlanes.x*clipPlanes.y/(clipPlanes.y-z*(clipPlanes.y-clipPlanes.x));}
      void main(){
        float center=distanceAt(screenUV),total=1.;vec4 sum=texture(source,screenUV);
        for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
          if(i==0&&j==0)continue;
          vec2 q=screenUV+vec2(float(i),float(j))*texel*1.24;
          float w=.58*exp(-abs(center-distanceAt(q))/(.32+.075*center));
          sum+=texture(source,q)*w;total+=w;
        }
        light=sum/total;
      }`});
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0], 3));
  const screen = new THREE.Mesh(geometry, material);
  screen.frustumCulled = false;
  const quadScene = new THREE.Scene();
  quadScene.add(screen);
  const quadCamera = new THREE.Camera();

  return {
    setImpact(p){uniforms.impactCentre.value.set(p.x,p.y,p.z);uniforms.hasFall.value=1;},
    resize(pixelWidth, pixelHeight) {
      target.setSize(Math.max(1, Math.ceil(pixelWidth * resolutionScale)), Math.max(1, Math.ceil(pixelHeight * resolutionScale)));
      filtered.setSize(target.width,target.height);
      filter.uniforms.texel.value.set(1/target.width,1/target.height);
    },
    render(colorTarget, seconds) {
      const light = daylight.sun;
      const shadowTarget = light.shadow.map;
      uniforms.sceneDepth.value = colorTarget.depthTexture;
      uniforms.clock.value = seconds;
      uniforms.sunStrength.value = Math.min(light.intensity*.61,2.80)*(1-.39*daylight.nightAmount.value);
      uniforms.hasShadow.value = shadowTarget ? 1 : 0;
      uniforms.sunShadow.value = shadowTarget?.texture ?? colorTarget.texture;
      if (shadowTarget) uniforms.shadowTexel.value.set(1 / shadowTarget.width, 1 / shadowTarget.height);
      const previous = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      try {
        renderer.render(quadScene, quadCamera);
        filter.uniforms.depthMap.value=colorTarget.depthTexture;
        screen.material=filter;renderer.setRenderTarget(filtered);renderer.render(quadScene,quadCamera);
      } finally { screen.material=material;renderer.setRenderTarget(previous); }
      return filtered.texture;
    },
    dispose() {
      geometry.dispose(); material.dispose();filter.dispose();vapor.dispose();target.dispose();filtered.dispose();
    },
  };
}
