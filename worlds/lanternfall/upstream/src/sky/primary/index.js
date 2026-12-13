// Integrate Planck radiance against the analytic CIE 1931 observer fit of
// Wyman, Sloan & Shirley. The common radiometric scale cancels at normalization.
// These are *linear* sRGB ratios for both THREE.Color and the photosphere.
export function blackbody(kelvin = 5500) {
  const T = Math.min(100000, Math.max(800, kelvin));
  let X = 0, Y = 0, Z = 0;
  for (let nm = 380; nm <= 780; nm += 5) {
    const B = 1 / ((nm / 550) ** 5 * Math.expm1(1.438776877e7 / (nm * T)));
    const g = (mean, left, right) =>
      Math.exp(-0.5 * ((nm - mean) * (nm < mean ? left : right)) ** 2);
    X += B * (0.362 * g(442, 0.0624, 0.0374) + 1.056 * g(599.8, 0.0264, 0.0323)
      - 0.065 * g(501.1, 0.049, 0.0382));
    Y += B * (0.821 * g(568.8, 0.0213, 0.0247) + 0.286 * g(530.9, 0.0613, 0.0322));
    Z += B * (1.217 * g(437, 0.0845, 0.0278) + 0.681 * g(459, 0.0385, 0.0725));
  }
  const rgb = [
    3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z,
    -0.969266 * X + 1.8760108 * Y + 0.041556 * Z,
    0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z,
  ];
  const peak = Math.max(...rgb);
  return rgb.map(value => Math.max(0, value / peak));
}

export const primaryGLSL = /* glsl */ `
// The primary's discs and streamers live in a fixed stellar tangent frame.
// The far camera may roll through 360 degrees, and d may be gravitationally
// deflected. No camera-relative ghosts are drawn here.
float lfSunHash(vec2 p) {
  vec3 v = fract(p.xyx * vec3(.1031, .1030, .0973));
  v += dot(v, v.yzx + 19.19);
  return fract((v.x + v.y) * v.z);
}

float lfSunNoise(vec2 p) {
  vec2 i = floor(p), v = fract(p);
  v = v*v*(3.0 - 2.0*v);
  return mix(mix(lfSunHash(i), lfSunHash(i+vec2(1,0)), v.x),
             mix(lfSunHash(i+vec2(0,1)), lfSunHash(i+vec2(1,1)), v.x), v.y);
}

// Resolve detail as a function of the angular pixel footprint, including
// where the lens magnifies or compresses the star. Average unresolved noise.
float lfSunFiltered(vec2 p, float footprint) {
  if (footprint >= 1.35) return .5;
  return mix(lfSunNoise(p), .5, smoothstep(.38, 1.35, footprint));
}

float lfSunLine(float distanceToLine, float sigma, float pixel) {
  float width = sqrt(sigma*sigma + .08333333*pixel*pixel);
  float x = distanceToLine / width;
  return sigma / width * exp(-.5*x*x);
}

// Nested threads of hydrogen suspended along one group of field loops.
// x is distance along the limb, y is height out of the photosphere.
float lfSunArcade(vec2 p, float pixel) {
  if (abs(p.x) > .53 || p.y > .48) return 0.;
  p.x += p.y * (.23 + .18*p.y);
  float eddies = lfSunFiltered(p*15. + skySeed*57., pixel*15.);
  float thread = lfSunFiltered(p*54. + 9.8, pixel*54.);
  p.y += .041*(eddies-.5) + .013*(thread-.5);
  float a = length(vec2(p.x, .76*(p.y+.048)));
  float b = length(vec2(p.x+.135, .95*(p.y+.015)));
  float c = length(vec2(p.x-.192, .79*(p.y+.004)));
  float arc = .37*lfSunLine(a-.237, .021, pixel)
            + .55*lfSunLine(a-.214, .008, pixel)
            + .61*lfSunLine(a-.197, .004, pixel)
            + .94*lfSunLine(b-.152, .012, pixel)
            + .49*lfSunLine(b-.128, .005, pixel)
            + .8*lfSunLine(c-.067, .007, pixel);
  return arc * (.18 + 1.55*eddies*thread) * (1.0 - smoothstep(.16,.38,p.y));
}

vec3 skySun(vec3 d, float pixel) {
  float alignment = dot(d, skySunDir);
  if (alignment <= .965925826) return vec3(0);

  // Avoid acos(dot) losing precision across a small disc.
  vec3 up = abs(skySunDir.y) < .995 ? vec3(0,1,0) : vec3(0,0,1);
  vec3 east = normalize(cross(skySunDir, up));
  vec3 north = cross(east, skySunDir);
  float radius = max(1.e-6, sin(skySunRadius));
  vec2 uv = vec2(dot(d,east), dot(d,north)) / radius;
  float tilt = -.51 + .38*skySeed;
  vec2 axis = vec2(cos(tilt), sin(tilt));
  uv = mat2(axis.x,-axis.y,axis.y,axis.x) * uv;
  float r = length(uv);
  float px = max(pixel/radius, 1.e-5);
  float h = max(0., r-1.);
  vec3 warm = skySunColor * vec3(1.0, .84, .68);

  // Circumsolar forward scatter. Very broad component goes to zero
  // smoothly before the early return. Film owns bloom and lens ghosts.
  vec3 glow = mix(warm, skySunColor, smoothstep(1., 7., r))
            * (.53 / (.46 + r*r) + .112 / (.46 + r*r*r*r))
            * smoothstep(.965925826, .982, alignment);
  if (r > 8.) return glow;

  float coverage = 1. - smoothstep(1.-.56*px, 1.+.56*px, r);
  vec3 disc = vec3(0);
  if (coverage > 0.) {
    float mu = sqrt(max(0., 1. - r*r));
    // Limb darkening is stronger at shorter wavelengths.
    vec3 limb = vec3(1.) - vec3(.51,.61,.72)*(1.-mu);
    vec2 p = uv / (1. + mu*.43) + vec2(skySeed*29., 2.);
    float fp = px/max(mu,.10);
    float cells = lfSunFiltered(p*27., fp*27.);
    float granules = lfSunFiltered(p*153., fp*153.);
    float faculae = lfSunFiltered(p*8.6, fp*8.6);
    float flux = 1. + .096*(cells-.5) + .18*(granules-.5)
               + .21*smoothstep(.59,.97,faculae)*(1.-mu);
    disc = 37. * skySunColor * limb * flux;
    if (coverage >= 1.) return disc + glow;
  }

  // Coronal streamers diverge from the active latitudes and turn outward.
  // Sampling with unit vectors avoids a polar seam or a repeated spoke motif.
  vec2 n = uv / max(r, 1.e-6);
  float bending = h/(1.+h);
  vec2 cone = n + vec2(-n.y,n.x) * (.31*n.x*n.y + .066) * bending;
  vec2 st = cone + vec2(skySeed*11., 7.);
  float footprint = px/max(r, 1.);
  float streamer = lfSunFiltered(st*5.3, 5.3*footprint);
  float plume = lfSunFiltered(st*21.4, 21.4*footprint);
  float fibres = lfSunFiltered(st*86., 86.*footprint);
  float belt = exp(-2.8*n.y*n.y);
  float density = .19 + (.22 + 1.5*belt) * (.22 + streamer*streamer)
                * (.42 + .59*plume + .57*fibres);
  float cor = .91 * exp(-3.7*h) + density * (.82*exp(-2.85*h)
            + .42/(1.+2.7*h+h*h)) * (1.-smoothstep(4.,8.,r));
  vec3 corona = cor * mix(warm, skySunColor, smoothstep(.07,1.15,h));
  if (h < .5) {
    float tuft = lfSunFiltered(st*158., 158.*footprint);
    // Magnetic flux emerges in groups of spicules, with much quieter
    // stretches of the limb between them. Threads bend together in a tuft.
    float activity = smoothstep(.28,.77,.74*streamer+.26*plume);
    float lane = smoothstep(.29,.79,lfSunFiltered(st*17.2+5.,17.2*footprint));
    vec2 hook = vec2(-n.y,n.x) * h * (.14+.85*plume);
    float strands = lfSunFiltered(290.*(st+hook), 290.*footprint);
    float lengthScale = .46*tuft + .29*strands + .25*plume;
    float locale = .12 + .88*max(activity,.69*lane);
    float heightScale = .004 + (.006+.091*locale)*lengthScale*lengthScale;
    float fringe = lfSunLine(h,heightScale,px)*(.25+.75*locale)*(.49+strands);
    fringe += .22*lfSunLine(h,.007,px);
    vec2 west = vec2(.9779,.2091);
    vec2 eastward = vec2(-.8849,-.4658);
    float loops = lfSunArcade(vec2(dot(uv,vec2(-west.y,west.x)), dot(uv,west)-1.),px)
                * smoothstep(.7,.9,dot(n,west))
                + .62*lfSunArcade(1.45*vec2(dot(uv,vec2(-eastward.y,eastward.x)),
                    dot(uv,eastward)-1.),px*1.45) * smoothstep(.7,.9,dot(n,eastward));
    corona += vec3(1., .26, .095) * (2.64*loops + 1.73*fringe*(.56+plume));
  }
  return glow + mix(corona, disc, coverage);
}
`;
