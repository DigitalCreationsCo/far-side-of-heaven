// Orbital ocean. All fields live in planet-fixed kilometres, including the
// moving weather. No equirectangular seams or dependence on frame history.
function weatherLattice(THREE, seed) {
  const side = 64;
  const bytes = new Uint8Array(side ** 3 * 4);
  let state = (seed | 0) ^ 0x3f43c59b;
  for (let k = 0; k < bytes.length; ++k) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    bytes[k] = state >>> 24;
  }
  const tex = new THREE.Data3DTexture(bytes, side, side, side);
  tex.name = 'Ocean · signed turbulence lattice';
  tex.format = THREE.RGBAFormat;
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping;
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

const vertexShader = /* glsl */`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 vRay;
  varying vec3 vOrigin;
  void main() {
    // Back surface of a proxy shell. The fragment shader intersects the near
    // surface analytically, even while the camera is inside the atmosphere.
    vOrigin = (cameraPosition - modelMatrix[3].xyz) * .001;
    vRay = mat3(modelMatrix) * position * .001 - vOrigin;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    #include <logdepthbuf_vertex>
  }
`;

const fragmentShader = /* glsl */`
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec3 vRay;
  varying vec3 vOrigin;
  uniform float uTime, uRadius;
  uniform vec3 uLight;
  uniform highp sampler3D uNoise;

  const vec3 star = vec3(1., .932, .832);
  const mat3 turn = mat3(
     .00, -.80, -.60,
     .80,  .36, -.48,
     .60, -.48,  .64
  );

  // One trilinear fetch gives four decorrelated, smooth value fields. Fade
  // frequencies at the pixel footprint to protect the limb during ascent.
  vec4 field(vec3 p) {
    vec3 f = fract(p);
    vec3 st = floor(p) + f * f * (3. - 2. * f);
    return textureLod(uNoise, (st + .5) / 64., 0.) * 2. - 1.;
  }
  float resolved(float footprint, float wavelength) {
    return 1. - smoothstep(.3, 1.25, footprint / wavelength);
  }
  float sq(float x) { return x * x; }
  float bell(float x) { return exp(-x * x); }
  vec3 surfaceNormal(vec3 displaced, vec3 radial) {
    vec3 c = cross(dFdx(displaced), dFdy(displaced));
    if (dot(c, radial) < 0.) c = -c;
    return normalize(c + radial * 1.e-10);
  }
  float footprint(vec3 p) {
    return max(length(dFdx(p)), length(dFdy(p)));
  }

  // Continental shield, fractured shelf and a convergent range along its
  // margin. The local archipelago opens a strait under the eye and a second
  // passage to the east where the orbit sees the star reflected.
  vec4 geography(vec3 p, float px) {
    vec3 q = p + field(p / 167. + 4.8).xyz * 41.;
    q += field(p / 48. + 3.1).xyz * 13. + field(p / 14.).xyz * 3.5;
    vec4 a = field(q / 1020.);
    vec4 b = field(turn * q / 492. + 9.2);
    vec4 c = field(q / 227. + 2.);
    float continental = 365. * a.y + 191. * b.y + 94. * c.y - 88.;
    float west = -q.x - 127. + 94. * sin(q.z / 104. + 1.13) + c.z * 105.;
    float east = q.x - 143. + 66. * sin(q.z / 86. + .15) + c.x * 76.;
    float trough = length((q.xz - vec2(354., -312.)) * vec2(.78, 1.)) - 113.;
    float strait = min(max(west, east), trough);
    strait = min(strait, length(q.xz - vec2(24., -316.)) - 127.);
    float local = (1. - smoothstep(404., 842., length(p.xz + vec2(0., 180.)))) *
                  smoothstep(.88, .99, p.y / uRadius);
    float h = mix(continental, strait, local);
    float ridge = 0., mineral = 0., wavelength = 84., aH = 49.;
    vec3 uv = q / wavelength;
    for (int i = 0; i < 11; ++i) {
      vec4 f = field(uv);
      float aa = resolved(px, wavelength);
      h += f.r * aH * aa;
      ridge += sq(1. - abs(f.b)) * aH * resolved(px * 2.2, wavelength);
      mineral += f.g * sqrt(aH) * aa;
      uv = turn * (uv + f.gbr * .077) * 2.09 + 8.7;
      aH *= .565;
      wavelength *= .4785;
    }
    float cordillera = bell((h - 55. + 65. * c.b) / 56.);
    float peaks = max(0., ridge - 37.) * (.028 + .085 * cordillera);
    float uplift = smoothstep(0., 34., h) * (.26 + peaks);
    return vec4(h, uplift, mineral * .11, c.a);
  }

  // Background weather outside the cyclone. The colour and coverage can
  // resolve smaller features than the relief used to shade the cloud tops.
  vec4 weather(vec3 p, float px, bool shadow) {
    vec3 q = p - vec3(.022, 0., -.011) * (uTime - 11.);
    vec4 syn = field(q / 360. + 31.);
    vec4 curl = field(turn * q / 112.);
    vec3 v = q + 57. * syn.xyz + 18. * curl.zyx;
    vec4 front = field(v / 146.);
    vec4 shear = field(v / 39. + 5.);
    vec4 puffs = field(turn * v / 17. + 6.);
    float weatherMap = .56 * syn.b + .38 * front.g + .37 * curl.r;
    float crest = .6 * front.a + .3 * shear.g + .21 * curl.g;
    float north = smoothstep(.9, .98, p.y / uRadius);
    float seaStorm = exp(-sq(length(vec2(q.x + .52*q.z, q.z * .56)) / 46.)) * north;
    weatherMap += 1.16 * seaStorm;
    float roll = 0., towers = 0., amp = .48, wavelength = 32.;
    float relief = 0.;
    vec3 uv = turn * v / wavelength + 19.5;
    for (int i = 0; i < CLOUD_OCTAVES; ++i) {
      if (shadow && i >= 5) break;
      vec4 cells = field(uv);
      float weight = amp * resolved(px * 1.85, wavelength);
      roll += cells.r * weight;
      towers += (.28 - abs(cells.g)) * weight;
      relief += amp * resolved(px * 3.3, wavelength) * (cells.r - .42 * abs(cells.b));
      uv = turn * (uv + cells.bga * .105) * 2.16 + 9.24;
      wavelength *= .463;
      amp *= .636;
    }
    float bulk = weatherMap + roll + towers * .82 + .21 * crest + .17 * puffs.a;
    float clouds = smoothstep(.10, .70, bulk);
    float thin = smoothstep(.29, .87, crest + .55 * roll + .27 * weatherMap);
    vec4 crown = field(turn * q / 5.1 + puffs.rgb * .5);
    vec4 clumps = field(q / 2.36 + crown.gra * .35);
    float thickness = 2.4 + 3.7 * smoothstep(-.11, .66, weatherMap + relief)
                    + 1.7 * relief + .65 * puffs.b
                    + .89 * crown.a * resolved(1.6 * px, 5.1)
                    + .53 * clumps.g * resolved(1.6 * px, 2.36);
    return vec4(clouds, thickness, thin, towers * .43 + relief * .48 + puffs.r * .13);
  }

  // The cyclone has depth. Its eyewall slopes outward by about 8 km
  // between the sea and the tropopause. Only the synoptic moisture field
  // spirals. Individual billows are sampled in unsheared kilometre space.
  const vec2 eyeCentre = vec2(24., -316.);
  float cyclone(vec2 delta, float h, float px, bool coarse) {
    vec2 d = delta - vec2(.022, -.011) * (uTime - 11.);
    float r = length(d);
    vec4 shear = field(vec3(d / 42., 8.7 + h * .021));
    vec4 storm = field(vec3(d / 19. + shear.rb * .43, 4.3 + h * .042));
    vec3 q = vec3(d, h * .77) + storm.rgb * 1.58;
    vec4 cells = field(turn * q / 7.9 + 18.8);
    vec4 crowns = field(q / 3.64 + cells.bgr * .39 + 12.7);
    float tufts = .26 * crowns.a + .13 * (.31 - abs(crowns.r));
    if (!coarse) {
      vec4 ice = field(turn * q / 1.73 + .38 * crowns.rag);
      vec4 curl = field(q / .81 + .28 * ice.rgb);
      tufts += .17 * ice.z * resolved(1.3 * px, 1.73)
             + .10 * curl.g * resolved(1.4 * px, .81);
    }
    float az = 2.75 * log(1. + r * .049) + .18 * shear.g - .69 - uTime * .0008;
    vec2 axis = mat2(cos(az), sin(az), -sin(az), cos(az)) * d / max(r, .01);
    float wave = 2. * axis.x * axis.y + .31 * shear.z + .14 * storm.b;
    float bands = (.97 + .19 * axis.x) * smoothstep(.10, 1.06, wave)
                + .51 * smoothstep(.48, 1.07, -wave - .27 * shear.b);
    float rim = length(d * vec2(.962, 1.039)) + 1.29 * cells.g + 1.03 * storm.g + 1.83 * tufts;
    float wall = bell((rim - 18. - .33 * h) * .113);
    float inner = smoothstep(-1.65, 1.75, rim - 7.8 - h * .57);
    float central = bell(r / 64.);
    float moisture = .67 * central + .45 * wall + bands * bell(r / 224.)
                   + .21 * shear.r + .22 * storm.r + .21 * cells.b;
    // Narrow, broken ice veils above the deep convection. They thin out
    // between squalls and cast a soft shadow over the towers underneath.
    float anvil = bell((h - 13.48 - .87 * cells.r) / 1.83);
    float cirrus = anvil * .123 * smoothstep(.21, 1.08, moisture + .33 * storm.b + 1.6 * tufts);
    float top = 1.4 + 9.86 * smoothstep(.10, 1.03, moisture) + 2.92 * wall
              + 1.22 * cells.r + 5.19 * tufts;
    float cloud = smoothstep(.23, .68, moisture + .64 * tufts)
                * smoothstep(-1.8, 1.16, top - h) * smoothstep(.19, 2.8, h);
    float scud = .26 * bell((h - 1.81) * .94) * smoothstep(-.19, .47, cells.a + tufts);
    return inner * (.73 * cloud + cirrus) + scud * (1. - inner);
  }

  // Front-to-back extinction through the hurricane and two independent
  // samples along the solar ray for self-shadowing. All lengths in km.
  vec4 cycloneVolume(vec3 cp, vec3 nc, vec3 V, float px, float day) {
    float mu = max(.22, dot(V, nc));
    float sunCos = dot(nc, uLight);
    float stepH = 16.5 / float(STORM_STEPS);
    float dz = stepH / mu;
    float transmission = 1.;
    vec3 radiance = vec3(0.);
    vec3 sunKey = mix(vec3(.96,.32,.12), star, smoothstep(-.03,.24,sunCos))
                * smoothstep(-.04,.12,sunCos);
    vec3 ambient = mix(vec3(.008,.015,.034),vec3(.132,.196,.293),day);
    // Interleave the ray origins across adjacent pixels. This breaks up
    // sampling planes in side views of the eye without temporal noise.
    float phase = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
    for (int i = 0; i < STORM_STEPS; ++i) {
      float h = 16.8 - (float(i) + .03 + .94 * phase) * stepH;
      vec2 d = cp.xz - eyeCentre + V.xz * ((h - 8.) / mu);
      float mist = cyclone(d, h, px, false);
      if (mist < .001) continue;
      float a = cyclone(d + uLight.xz * 1.72, h + sunCos * 1.72, px, true);
      float b = cyclone(d + uLight.xz * 6.9, h + sunCos * 6.9, px, true);
      float visibility = exp(-3.06 * a - 4.23 * b);
      float density = 1. - exp(-mist * dz);
      vec3 light = ambient * (.37 + .048 * h + .14 * visibility)
                 + sunKey * (.054 + 1.09 * visibility);
      radiance += transmission * density * light;
      transmission *= 1. - density;
      if (transmission < .008) break;
    }
    return vec4(radiance, 1. - transmission);
  }

  // Unresolved gravity-wave slopes. The Fresnel lobe broadens over exposed
  // water, narrows by shore and tears into smaller glints in wind lanes.
  vec3 water(vec3 p, vec3 n, vec3 view, vec4 geo, float px, float mu) {
    vec4 gyre = field(p * .028 + 8.3);
    vec4 eddy = field(p * .146 + gyre.xyz * 2.9);
    vec4 tide = field(p * 1.4 + eddy.xyz * 3.7);
    float shallows = smoothstep(-86., 2., geo.x + 6. * gyre.z + 3. * eddy.g);
    float lagoon = smoothstep(-27., -1., geo.x + 4. * eddy.b + 1.8 * tide.x);
    vec3 deepSea = mix(vec3(.004,.042,.104), vec3(.009,.148,.222), .46 + .44 * gyre.y + .13 * eddy.z);
    vec3 sea = mix(deepSea, vec3(.008,.42,.48), shallows * shallows);
    sea = mix(sea, vec3(.141,.85,.726), lagoon * (.87 + .13 * tide.z));
    sea += vec3(.26,.31,.265) * bell(geo.x / 1.05) * (.7 + .3 * tide.y);
    vec3 halfV = normalize(view + uLight);
    float slope = max(.001, dot(n, halfV));
    float variance = .022 + .009 * gyre.r + .007 * eddy.r + .004 * tide.y * resolved(px, .7);
    variance = max(.006, variance * (1. - lagoon * .44));
    float fresnel = .022 + .978 * pow(1. - clamp(dot(view, halfV), 0., 1.), 5.);
    float lobe = exp((1. - 1. / sq(slope)) / variance) / (PI * variance * sq(sq(slope)));
    float wind = .37 * field(p * 6.6 + tide.rgb).b * resolved(px, .15);
    vec3 glint = star * (fresnel * lobe * (1. + wind) * 1.42 / max(.17, dot(view,n)));
    return sea * (star * (1.28 * max(0., mu)) + vec3(.056,.106,.19))
         + glint * smoothstep(.0, .13, mu);
  }

  vec3 land(vec3 p, vec3 n, vec4 geo, float mu) {
    vec3 slope = surfaceNormal(p + n * geo.y, n);
    float canopy = smoothstep(-.52, .83, geo.z * 1.23 + geo.w * .72 - .21 * geo.y);
    vec3 soil = mix(vec3(.098,.036,.139), vec3(.244,.043,.062), canopy);
    soil *= .91 + .17 * geo.z;
    soil = mix(soil, vec3(.214,.105,.127), smoothstep(1.4, 3.6, geo.y));
    soil = mix(soil, vec3(.68,.63,.72), smoothstep(4.4, 6.3, geo.y));
    soil = mix(vec3(.64,.47,.34), soil, smoothstep(-.2, 1.2, geo.x));
    float direct = mix(max(0., mu), max(0., dot(slope,uLight)), .81);
    return soil * (star * 1.65 * direct * smoothstep(-.03, .045, mu) + vec3(.108,.112,.224));
  }

  // Cell-local staggered pulses, visible through the clouds on the night side.
  float lightning(vec3 p) {
    vec3 g = p / 177.;
    vec4 seed = field(floor(g));
    vec3 d = fract(g) - .5 - seed.xyz * .29;
    float cycle = fract(uTime / (3.9 + seed.z) + seed.w * 9.4);
    float pulse = bell((cycle - .46) * 49.) + .36 * bell((cycle - .512) * 65.);
    return pulse * (6.2 * exp(-74. * dot(d,d)) + .65 * exp(-23. * dot(d,d)));
  }

  void main() {
    vec3 rd = normalize(vRay);
    vec3 V = -rd;
    float along = dot(vOrigin, V);
    if (along < 0.) discard;
    vec3 closest = vOrigin + rd * along;
    float impact = length(closest);
    float altitude = impact - uRadius;
    if (altitude > 89.) discard;
    float span = sqrt(max(0., -altitude * (impact + uRadius)));
    float dist = max(.001, along - span);
    vec3 ground = vOrigin + rd * dist;
    vec3 n = normalize(ground);
    float light = dot(n, uLight);
    float ndv = clamp(dot(n, V), 0., 1.);
    float day = smoothstep(-.115, .16, light);
    float edge = max(.04, fwidth(altitude));
    float solid = 1. - smoothstep(-edge * .5, edge * .5, altitude);
    float cameraHeight = length(vOrigin) - uRadius;
    float px = footprint(ground);
    vec3 colour = vec3(0.);

    // Cloud tops are a separate curved layer. Offset source positions along
    // both view and sun rays, so neither the cloud deck nor its shadow swims.
    float cloudBase = 8.;
    float cloudRadius = uRadius + cloudBase;
    float nearCloud = along - sqrt(max(0., (cloudBase - altitude) * (cloudRadius + impact)));
    vec3 cp = vOrigin + rd * max(0., nearCloud);
    vec3 nc = normalize(cp);
    float cloudPx = footprint(cp);
    float cloudFade = smoothstep(9., 20., cameraHeight) * (1. - smoothstep(4., 8., altitude));
    float stormWeight = (1. - smoothstep(170., 268., length(cp.xz - eyeCentre)))
                        * smoothstep(.88,.97,nc.y) * smoothstep(.09,.28,dot(nc,V));
    vec4 cloud = vec4(0.);
    vec3 cloudLit = vec3(0.);
    if (cloudFade > .0) {
      cloud = weather(cp, cloudPx, false);
      float sunCos = dot(nc, uLight);
      // Sample the height field along the solar azimuth over a physical
      // baseline. Screen derivatives of cloud noise can produce quads and
      // streaks when the line of sight skims the deck during entry.
      vec3 tangent = uLight - nc * sunCos;
      float baseline = max(1.54, 2.3 * cloudPx);
      vec4 adjacent = weather(cp + tangent * baseline, cloudPx, false);
      float slope = (cloud.y - adjacent.y + .72 * (cloud.w - adjacent.w)) / baseline;
      float illumination = clamp(.17 + .76 * sunCos + .69 * slope, .035, 1.03);
      float cloudDay = smoothstep(-.064, .11, sunCos);
      vec3 lightTint = mix(vec3(1.,.37,.15), star, smoothstep(-.04,.23,sunCos));
      vec3 key = lightTint * illumination * cloudDay * (.97 + .047 * cloud.y);
      vec3 shade = mix(vec3(.015,.024,.068), vec3(.139,.206,.319), day);
      cloudLit = key + shade * (.59 + .055 * cloud.y + .28 * cloud.w);
      if (day < .999) cloudLit += vec3(.48,.66,1.45) * lightning(cp) * (1. - day);
    }

    if (solid > 0.) {
      vec4 geo = geography(ground, px);
      float coast = max(.24, fwidth(geo.x) * .64);
      float isLand = smoothstep(-coast, coast, geo.x);
      vec3 ocean = water(ground,n,V,geo,px,light);
      vec3 massif = land(ground,n,geo,light);
      colour = mix(ocean, massif, isLand);
      colour *= mix(vec3(.17,.23,.42), vec3(1.), day);
      vec3 surfaceLight = colour;
      if (light > -.035 && cloudFade > .0) {
        float h = uRadius * light;
        float d = sqrt(h*h + cloudBase * (cloudRadius + uRadius)) - h;
        vec4 cover = weather(ground + d * uLight, max(px, .8), true);
        float optical = (.74 * cover.x + .085 * cover.z) * cloudFade;
        colour *= 1. - vec3(1.,.93,.80) * optical;
      }
      colour = mix(colour, cloudLit, cloud.x * cloudFade);
      colour = mix(colour, .24 * cloudLit + vec3(.55,.63,.79) * (.027 + day),
                   cloud.z * cloudFade * .62 * (1. - .8 * cloud.x));
      if (stormWeight > .001 && cloudFade > .001) {
        vec4 columnLight = cycloneVolume(cp, nc, V, cloudPx, day);
        if (light > .0) {
          vec2 toSun = uLight.xz / max(.085,light);
          vec2 delta = ground.xz - eyeCentre;
          float low = cyclone(delta + 4.8 * toSun, 4.8, max(px,.72), true);
          float high = cyclone(delta + 11.6 * toSun, 11.6, max(px,.72), true);
          float shadow = 1. - exp(-4.1 * low - 4.8 * high);
          surfaceLight *= 1. - vec3(.86,.82,.70) * shadow;
        }
        if (day < .999) columnLight.rgb += vec3(.48,.66,1.45) * lightning(cp)
                                        * (1. - day) * columnLight.a;
        vec3 weatherLight = surfaceLight * (1. - columnLight.a) + columnLight.rgb;
        colour = mix(colour, weatherLight, stormWeight * cloudFade);
      }
      // Optical path over a finite curved atmosphere. Red falls out first
      // near the tangent; the sky above the limb falls off in scale heights.
      float path = inversesqrt(ndv * ndv + .0013);
      float column = path * (1. - exp(-max(cameraHeight, 0.) * .134));
      vec3 transmission = exp(-vec3(.052,.091,.183) * column);
      vec3 inscatter = mix(vec3(.008,.028,.098), vec3(.161,.362,.723), day);
      float forward = pow(max(0.,dot(rd,uLight)), 12.);
      inscatter += star * (day * .25 * forward);
      colour = colour * transmission + inscatter * (1. - transmission);
    }

    float optical = 6.4 * exp(-max(altitude, 0.) * .117);
    float atmosphere = 1. - exp(-optical);
    vec3 blue = mix(vec3(.009,.031,.126), vec3(.109,.364,.846), day);
    float upper = smoothstep(1.,29.,altitude);
    blue *= mix(vec3(1.), vec3(.16,.38,.98), upper);
    vec3 rim = mix(vec3(.003,.022,.070), vec3(.083,.261,.39), day);
    colour = mix(blue, colour, solid);
    colour += rim * exp(-abs(altitude + 1.6) * .096);
    float alpha = mix(atmosphere, 1., solid);
    if (alpha < .002) discard;
    #include <logdepthbuf_fragment>
    #if defined(USE_LOGARITHMIC_DEPTH_BUFFER)
      float depth = dist * 1000. * max(.00001, -(viewMatrix * vec4(rd,0.)).z);
      gl_FragDepth = log2(1. + depth) * logDepthBufFC * .5;
    #endif
    gl_FragColor = vec4(max(vec3(0.), colour), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function makeOcean({ THREE, quality, seed, sun, radius }) {
  const uniforms = {
    uRadius: { value: radius / 1000 },
    uTime: { value: 0 },
    uLight: { value: sun },
    uNoise: { value: weatherLattice(THREE, seed) }
  };
  const material = new THREE.ShaderMaterial({
    name: 'Pelagic shelves, storm front and upper atmosphere',
    defines: { CLOUD_OCTAVES: quality === 'preview' ? 7 : 9, STORM_STEPS: quality === 'preview' ? 11 : 19 },
    uniforms, vertexShader, fragmentShader,
    side: THREE.BackSide,
    transparent: true,
    depthTest: true,
    depthWrite: true
  });
  const object = new THREE.Mesh(new THREE.SphereGeometry(radius + 116000, 96, 72), material);
  object.name = 'Ocean world · orbit';
  object.renderOrder = 10;
  object.userData.hurricane = new THREE.Vector3(24000, radius + 8000, -316000).setLength(radius + 8000);
  function update(t, cameraPos) {
    // Position comes from the owner at render time, also in free orbit.
    uniforms.uTime.value = t;
  }
  return { object, update };
}

