// Linear radiance and background-star transmission. Evaluated during the cubemap
// bake only. skyNoise is a repeating 128³ RGBA volume, with independent channels.
export const nebulaGLSL = /* glsl */`
const mat3 nbTurn = mat3(0.00, 0.80, 0.60,
                       -0.80, 0.36,-0.48,
                       -0.60,-0.48, 0.64);

vec4 nbNoise(vec3 p) {
  return textureLod(skyNoise, (p + 0.5) / 128.0, 0.0) * 2.0 - 1.0;
}

// Round the lattice corners on the large scales. The cascade uses cheap
// trilinear samples after the first few octaves.
vec4 nbSoft(vec3 p) {
  vec3 f = fract(p);
  return nbNoise(floor(p) + f*f*(3.0 - 2.0*f));
}

float nbSq(vec3 p) { return dot(p, p); }

// Wind-blown interlocking cavities. Their outer swept-up layers are thin
// relative to the diffuse gas. Distances are in units of the gas sheet radius.
float nbPressure(vec3 p, float ambient) {
  float a = length((p - vec3(-0.126, 0.222,-0.974)) * vec3(0.46,1.00,0.87)) - 0.179;
  float b = length((p - vec3( 0.162, 0.266,-0.928)) * vec3(0.82,0.79,0.94)) - 0.135;
  float c = length((p - vec3( 0.864,-0.405,-0.207)) * vec3(0.98,0.66,0.55)) - 0.153;
  float e = length((p - vec3(-0.395,-0.273, 0.886)) * vec3(0.59,1.14,0.82)) - 0.189;
  float f = length((p - vec3(-0.849, 0.436, 0.149)) * vec3(0.73,0.61,1.01)) - 0.156;
  return min(min(min(a,b), min(c,e)), min(f, ambient));
}

// Anisotropic turbulence. The xy shear is strongest in compressed gas.
// z and w evolve independently, so the cold dust doesn't trace every hot knot.
vec4 nbCascade(vec3 p, float shear) {
  p.xy *= mix(vec2(1.0), vec2(0.52,1.51), shear);
  vec4 a = nbSoft(p);
  p = nbTurn * p * 2.071 + 0.54*a.zxy;
  vec4 b = nbSoft(p);
  p = nbTurn * p * 2.017 + 0.42*b.yzx;
  vec4 c = nbNoise(p);
  p = nbTurn * p * 2.097 + 0.35*c.wyz;
  vec4 e = nbNoise(p);
  p = nbTurn * p * 2.059 + 0.29*e.yxw;
  vec4 f = nbNoise(p);
  vec4 g = nbNoise(nbTurn * p * 1.953 + 0.20*f.zyw);
  return a + 0.701*b + 0.461*c + 0.325*e + 0.214*f + 0.144*g;
}

// A folded molecular sheet at the near edge of the cloud. Extinction is
// stronger at short wavelengths. Warm scattered light catches the exposed
// face, with fine ripples following the direction of the local shear.
void nbVeil(vec3 q, vec3 noiseOrigin, float edge, float strength,
            inout vec3 light, inout float transmission) {
  vec4 a = nbCascade(q*15.1 + noiseOrigin, 0.82);
  vec3 p = q + a.xyw * vec3(0.006,0.0021,0.0035);
  vec4 b = nbCascade(p*51.0 + noiseOrigin.yzx, 0.96);
  float ridge = edge + 0.023*a.x + 0.0047*b.x;
  float g = 0.78*a.y + 0.44*b.w;
  float depth = strength * exp2(clamp(2.46*g + 1.2 - 63.0*abs(ridge), -14.0, 3.6));
  vec3 filterRGB = exp2(-depth * vec3(0.95,1.38,1.91));
  float irradiance = exp2(clamp(1.75*a.z + 0.84*b.z, -3.2, 2.3));
  float face = smoothstep(-0.011,0.018,ridge);
  float seam = exp2(-192.0*abs(ridge - 0.021 - 0.006*b.y));
  float filigree = exp2(-470.0*abs(ridge - 0.032 + 0.003*b.z));
  vec3 albedo = mix(vec3(0.49,0.114,0.051), vec3(1.00,0.55,0.153),
                    smoothstep(-0.86,0.85,0.48*a.w + b.y + 0.4*face));
  vec3 scatter = albedo * irradiance * (0.014 + 0.083*face + 0.42*seam + 0.23*filigree);
  light = light * filterRGB + (1.0 - filterRGB) * scatter;
  transmission *= filterRGB.g;
}

vec4 skyNebula(vec3 d) {
  vec3 u = vec3(0.857493*d.x + 0.514496*d.y, -0.514496*d.x + 0.857493*d.y, d.z);
  vec3 origin = vec3(65.2,20.7,82.6) + skySeed * vec3(27.3,61.8,24.7);

  // The largest eddies carry the smaller ones with them. All noise lives in
  // 3-space, including the foreground sheets, to avoid poles or face seams.
  vec4 bank = nbSoft(2.91*u + origin);
  vec3 q = u + 0.062*bank.xyz;
  vec4 curl1 = nbSoft(6.83*nbTurn*q + origin.zxy);
  q += 0.036*curl1.yzx;
  vec4 curl2 = nbSoft(14.97*q + origin.yzx);
  q += 0.0128*curl2.zwx;
  vec4 stream = nbCascade(mix(q,u,0.38)*29.5 + origin.yxz, 0.52);
  q += 0.0053 * stream.xyw;
  vec4 gas = nbSoft(q*4.11 + origin.xzy) + 0.49*curl1 + 0.28*curl2 + 0.19*stream;

  // Sculpt a large shell across the opening view. Away from this complex,
  // other sources pick out overlapping lobes of the surrounding H II region.
  float hook = smoothstep(0.65,0.92,-u.z);
  float pressure = mix(0.051,0.101,hook) + 0.139*gas.x;
  float r0 = nbPressure(q, pressure);
  float compression = exp2(-13.2*abs(r0));
  float broad = exp2(clamp(1.83*gas.y + 0.64*gas.w, -2.8, 2.07));
  float nursery = 1.0 / (1.0 + 2080.0*nbSq(d - normalize(vec3(-0.0095,0.330,-1.0))));
  float knot = 1.0 / (1.0 + nbSq((q - vec3(-0.158,0.170,-0.981))*vec3(18.0,24.0,12.0)));
  knot += 0.63 / (1.0 + nbSq((q - vec3(0.212,0.278,-0.950))*vec3(31.,19.,15.)));
  knot += 0.61 / (1.0 + nbSq((q - vec3(-0.389,-0.234,0.895))*vec3(26.,16.,18.)));

  vec3 light = vec3(0.0);
  float transmission = 1.0;
  // Front-to-back transport through the swept-up gas. Sight lines grazing a
  // cavity wall cross a longer column of its bright, compressed boundary.
  for (int i = 0; i < 14; i++) {
    float z = (float(i) - 6.5) * 0.022;
    vec3 pos = q + z*u;
    vec4 n = nbCascade(10.75*pos + origin.zyx, 0.76);
    vec3 fluid = pos + 0.018*n.zxy;
    vec4 clump = nbCascade(40.6*(fluid + 0.33*(u-q)) + origin, 0.48);
    float front = nbPressure(fluid, pressure + 0.052*n.x) + 0.0053*clump.x;
    float skin = exp2(-58.0*abs(front));
    float sheet = exp2(-209.0*abs(front + 0.003*n.w));
    float thick = exp2(-17.5*abs(front));
    float excitation = smoothstep(-0.054,0.018,-front + 0.026*n.x);
    float cloud = exp2(clamp(1.55*n.y + 1.41*clump.g + 0.65*gas.w, -3.5, 3.1));
    float column = cloud * (1.0 - 30.0*z*z);

    // H-alpha plus the blue Balmer lines, then doubly ionized oxygen.
    vec3 h = mix(vec3(1.0,0.087,0.184), vec3(0.64,0.085,0.65),
                 smoothstep(-0.58,0.90,gas.z + n.w*0.57));
    vec3 o = mix(vec3(0.048,0.74,0.64), vec3(0.059,0.429,0.98),
                 smoothstep(-0.54,0.86,gas.x + clump.w*0.74));
    vec3 line = mix(h,o,excitation);
    vec3 glow = line * (0.0043 + 0.010*thick + 0.017*skin + 0.037*sheet);
    glow += vec3(0.129,0.368,1.00) * (0.009 + 0.023*excitation) * knot;
    glow += vec3(1.0,0.38,0.205) * 0.009*skin*smoothstep(-0.2,0.80,clump.w);
    float depth = 0.021 * column * exp2(clamp(1.82*n.z + 1.53*gas.z, -2.5, 3.3));
    float scatter = exp2(-depth);
    light += transmission * column * glow * (0.5 + 0.5*scatter);
    transmission *= scatter;
  }

  // Quiet pockets of thin gas sit between the bright knots. An independent
  // sheet casts fine molecular shadows across the larger wind-blown volumes.
  vec4 filament = nbCascade(u*28.9 + origin*0.76, 0.27);
  float plume = exp2(-7.5*abs(filament.x + 0.62*stream.w - 0.26));
  float obscurer = plume * smoothstep(-0.15,0.78,filament.z + 0.53*gas.z);
  float vacuum = (1.0 - smoothstep(0.24,0.94,compression)) *
                 smoothstep(-0.5,0.68,bank.z + 0.61*curl1.w);
  light *= 0.812 * broad * (1.0 - 0.55*vacuum) * (1.0 - 0.48*obscurer);
  transmission *= 1.0 - 0.33*obscurer;
  // A broken skin of ionized wisps on the near face, colder [O III] on
  // one edge, salmon H-alpha on the other. Keep gaps between the tendrils.
  vec4 lace = nbCascade(q*64.7 + origin.zxy, 0.96);
  float ripple = r0 + 0.026*stream.y + 0.0047*lace.x;
  float veil = exp2(-218.0 * abs(ripple + 0.026));
  float fold = exp2(-379.0 * abs(ripple - 0.007 + 0.006*lace.z));
  float curls = smoothstep(-0.36,0.87,stream.w + 0.58*lace.w);
  fold *= 0.26 + 0.96*smoothstep(-0.69,0.69,curl2.g + 0.62*filament.r);
  light += (0.53 + 0.47*broad) * curls *
           (vec3(0.15,0.84,0.93)*0.31*veil + vec3(1.0,0.29,0.24)*0.31*fold);
  light += vec3(0.011,0.027,0.083) * (0.045 + 0.12*compression + 0.57*knot) *
           exp2(clamp(1.62*gas.z + 1.07*stream.z,-2.9,2.7));

  float edge = q.y + 0.077 + 0.092*bank.w + 0.038*curl1.w + 0.015*stream.z;
  float edge2 = gas.z*0.18 - 0.085 + 0.057*curl2.z;
  nbVeil(q, origin + 16.55, edge, 0.67 + 0.55*compression, light, transmission);
  nbVeil(nbTurn*q, origin.zxy + 22.15, edge2, 0.32*(1.0 - 0.97*nursery), light, transmission);

  // An embedded OB association illuminates the blue scattering shell. The
  // individual stellar cores come from the separate stellar population.
  light += vec3(0.20,0.52,1.0) * nursery * (0.28 + 0.27*nursery) *
           exp2(0.83*filament.w + 0.36*lace.y);

  // Low blue-violet diffuse field. Preserve highlights for bloom and let
  // the film pass choose exposure and tone mapping.
  light += vec3(0.0025,0.0041,0.0130);
  float luma = dot(light,vec3(0.2126,0.7152,0.0722));
  light = mix(light,vec3(luma),0.11);
  float hot = smoothstep(0.25,1.08,filament.y + 0.62*lace.w);
  return vec4(light / (1.0 + (0.75 - 0.56*hot)*luma), transmission);
}
`;
