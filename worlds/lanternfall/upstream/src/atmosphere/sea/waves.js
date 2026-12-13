// A stationary train in deep water. The two less energetic crossing seas
// break the long wind-driven wave fronts into short, irregular crests.
const TAU = 2 * Math.PI;
const Q = 1.64;
const modes = [
  // wavelength in metres, amplitude in metres, heading relative to -Z, phase
  [76.4, .331,  28, 5.51], [52.7, .328,  13, 3.16], [41.1, .259, -50, 1.82],
  [34.6, .226,  39, 1.48], [28.9, .207,   4, 0.05], [24.5, .166,  25, 2.73],
  [20.3, .153, -28, 5.59], [17.4, .126,  51, 4.57], [15.2, .119,  11, 1.37],
  [12.3, .101,  32, 4.45], [10.1, .083,  79, 3.06], [8.72, .069,  -5, 2.98],
  [7.19, .058,  22, 3.75], [6.33, .051, -36, 6.14], [5.40, .044,  34, 5.02],
  [4.66, .038, -18, 2.06], [4.11, .032,  13, 1.26], [3.43, .026,  62, 1.32],
  [2.95, .023,  36, 4.35], [2.58, .020, -37, 5.43], [2.23, .017,  48, 0.38],
  [1.96, .014,  11, 1.22], [1.63, .012, -53, 4.38], [1.33, .009,  24, 2.81]
].map(([wavelength, a, theta, p]) => {
  const k = TAU / wavelength, angle = theta * TAU / 360;
  return { k, x:Math.sin(angle), z:-Math.cos(angle), a, p, omega:Math.sqrt(9.81 * k) };
});

// Invert the horizontal component of the Gerstner displacement. This lets
// independently authored breakers, spray and boats ride the actual surface.
export function waveHeight(x,z,t) {
  let u=x, v=z, h=0;
  for (let j=0; j<5; j++) {
    let dx=0, dz=0;
    h=0;
    for (const w of modes) {
      const phase = w.k * (u*w.x + v*w.z) + w.p - t*w.omega;
      const d = Q * w.a * Math.cos(phase);
      h += w.a * Math.sin(phase);
      dx += d*w.x;
      dz += d*w.z;
    }
    u = x - dx;
    v = z - dz;
  }
  return h;
}

export const waveGLSL = /* glsl */`
const int N_WAVES = ${modes.length};
const float ORBIT = ${Q};
uniform vec4 uTrain[N_WAVES]; // unit heading, wave number and amplitude
uniform vec2 uPhase[N_WAVES]; // starting phase and angular frequency

// A change of variables from Lagrangian to world coordinates. D.xy
// is horizontal displacement. D.z stores the actual surface elevation.
vec3 surface(vec2 anchor, float t, float spacing, out vec3 N, out vec2 compression) {
  vec3 D = vec3(0.);
  vec3 J = vec3(1.,0.,1.);  // xx, xz and zz of dP/d(anchor)
  vec2 slope = vec2(0.);
  float longPressure = 0.;
  for (int j=0; j<N_WAVES; j++) {
    vec4 wave = uTrain[j];
    vec2 dir = wave.xy;
    float k = wave.z;
    float phase = dot(dir,anchor) * k + uPhase[j].x - uPhase[j].y * t;
    float a = wave.w * (1. - smoothstep(.69,2.08,k*spacing));
    vec2 yx = a * vec2(sin(phase), cos(phase));
    D += vec3(dir * (ORBIT * yx.y), yx.x);
    slope += dir * (k * yx.y);
    float contracted = ORBIT * k * yx.x;
    J -= vec3(dir.x*dir.x, dir.x*dir.y, dir.y*dir.y) * contracted;
    if (j<10) longPressure += contracted;
  }
  float jacobian = J.x * J.z - J.y * J.y;
  N = vec3(J.y*slope.y - J.z*slope.x, max(.10,jacobian), J.y*slope.x - J.x*slope.y);
  compression = vec2(1.-jacobian,longPressure);
  return D;
}`;

export const waveUniforms = () => ({
  uTrain: {value: new Float32Array(modes.flatMap(w=>[w.x,w.z,w.k,w.a]))},
  uPhase: {value: new Float32Array(modes.flatMap(w=>[w.p,w.omega]))},
});

