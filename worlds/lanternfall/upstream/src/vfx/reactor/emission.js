import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const T = 2 * Math.PI;
const range = (x, a, b) => a + (b - a) * x;

// Hollow rig (ship space, metres). A parcel released by a rotating breach
// inherits both the section translation and omega x r. After that it's free.
const segments = [
  [-709, [-184, 126, -363], [.305, -.36, .48]],
  [25, [257, -225, -13], [-.34, .13, -.79]],
  [733, [-94, 112, 390], [.46, .56, 1.08]]
].map(([pivot, drift, turn]) => ({
  pivot: V(0, 0, pivot), drift: V(...drift), axis: V(...turn).normalize(),
  angle: V(...turn).length(), omega: V(...turn).divideScalar(3.75)
}));

// [section, position, axis, ignition, blowdown time, launch speed,
// fan angle, width ratio, hue fraction, weight]. Opposed jets of very
// unequal strengths, followed by a secondary failure at the citadel.
const hot = [
  [2, [39, 83, 602], [.39, 1, -.14], .035, 1.55, 1390, .179, .72, .05, 6.2],
  [2, [-35, -94, 642], [-.73, -1, .47], .163, .89, 1110, .24, .83, .17, 2.15],
  [2, [112, -11, 589], [.87, -.65, .33], .29, .63, 880, .31, .61, .82, 1.28],
  [2, [-103, 9, 663], [-1, .13, -.46], .475, .51, 730, .28, .51, .72, 1.06],
  [1, [31, 74, 365], [.59, .67, .44], .548, 1.24, 770, .218, .6, .78, 1.83],
  [1, [-85, -36, -314], [-1, -.23, -.51], .88, 1.02, 819, .14, .46, .98, 1.62]
];

// The jets vent in flattened sheets from split seals, not a spherical cloud.
// Later emission follows each severed bulkhead through its own rotation.
const cold = [
  [2, [35, 98, 611], [.33, 1, -.12], .10, 1.64, 582, .55, .55, .81, 2.8],
  [2, [-49, -97, 649], [-.39, -1, .06], .15, 1.70, 470, .67, .47, .76, 2.2],
  [2, [102, -8, 405], [1, .11, -.47], .25, 2.28, 461, .75, .29, .41, 2.45],
  [2, [-109, 12, 408], [-1, .18, -.33], .22, 1.99, 514, .66, .33, .62, 2.6],
  [1, [51, -59, 361], [.29, -.78, .71], .38, 2.43, 325, .78, .50, .72, 1.58],
  [1, [-18, 77, 372], [-.26, .57, 1], .32, 2.66, 372, .88, .35, .92, 1.43],
  [1, [-89, -27, -317], [-1, -.19, -.54], .64, 2.18, 433, .65, .35, .90, 1.85],
  [0, [80, 56, -344], [.93, .72, .41], .76, 2.12, 396, .69, .4, .67, 1.89],
  [0, [5, -65, -340], [.11, -.8, .57], .81, 1.86, 305, .61, .33, .8, 1.39]
];

function generator(seed) {
  let state = seed | 0;
  return () => {
    state = state + 0x6d2b79f5 | 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function outlets(list, seed) {
  const rnd = generator(seed);
  let total = 0;
  const vents = list.map(([index, contact, dir, start, span, speed, angle, depth, tint, weight]) => {
    const normal = V(...dir).normalize();
    const right = V().crossVectors(normal, V(0, 0, 1)).normalize().applyAxisAngle(normal, rnd() * T);
    const up = V().crossVectors(right, normal);
    total += weight;
    // Narrow sub-jets and velocity caustics shared by the diffuse ice and
    // the individually resolved prisms. Neighbouring parcels follow striae.
    const seeds = Array.from({length: 27}, () => {
      const phase = rnd() * T;
      const radius = Math.pow(rnd(), .75);
      return [radius * Math.cos(phase), radius * Math.sin(phase), .7 + .45 * rnd(), rnd() * T];
    });
    return {segment: segments[index], start, span, speed, angle, depth, tint, normal,
      right, up, seeds, point: V(...contact), cutoff: total};
  });
  return p => vents.find(v => v.cutoff > total * p);
}

export function field(kind, count, seed, exposure) {
  const plasma = kind === 'jet';
  const outlet = outlets(plasma ? hot : cold, seed ^ 179);
  const rnd = generator(seed ^ {jet: 713, veil: 977, glitter: 859, prisms: 569}[kind]);
  const jitter = () => rnd() + rnd() + rnd() - 1.5;
  const birth = new Float32Array(count * 4);
  const motion = new Float32Array(count * 4);
  const grain = new Float32Array(count * 4);
  const position = V(), velocity = V(), r = V(), q = new THREE.Quaternion();

  for (let i = 0; i < count; i++) {
    const vent = outlet(rnd());
    const {segment: seg, start, span, speed, angle, depth, tint, normal, right, up, seeds, point} = vent;
    const [x,y,pace,phase] = seeds[(rnd() * seeds.length) | 0];
    const when = rnd() ** (plasma ? 1.21 : 1.47);
    const time = start + when * span;
    const sweep = when * (plasma ? 8.4 : 4.1) + phase;
    const stria = rnd() < .74;
    const grainWidth = plasma ? .078 : .12;
    const lateral = stria ? x + grainWidth * jitter() : 1.05 * jitter();
    const vertical = stria ? y + grainWidth * jitter() : 1.05 * jitter();
    const launchSpeed = speed * (stria ? pace + .09 * jitter() : .62 + .51 * rnd()) * (1 - .33 * when);
    const pressure = (1 - when * when) * (.74 + .26 * Math.cos(sweep));
    const p = THREE.MathUtils.clamp((time - .15) / 3.75, 0, 1);
    q.setFromAxisAngle(seg.axis, seg.angle * p);
    const throat = plasma ? 11 : 21;
    r.copy(point).sub(seg.pivot).addScaledVector(right, throat * (lateral + .36 * jitter()))
      .addScaledVector(up, throat * (.7 * vertical + .25 * jitter())).applyQuaternion(q);
    position.copy(r).add(seg.pivot).addScaledVector(seg.drift, p);
    position.z -= 624;

    velocity.copy(normal)
      .addScaledVector(right, angle * (lateral + .19 * Math.cos(sweep)))
      .addScaledVector(up, angle * depth * (vertical + .12 * Math.sin(sweep)))
      .normalize().multiplyScalar(launchSpeed).applyQuaternion(q);
    if (p > 0 && p < 1) velocity.addScaledVector(seg.drift, 1/3.75).add(r.crossVectors(seg.omega, r));
    position.toArray(birth, i * 4);
    birth[i * 4 + 3] = time;
    velocity.toArray(motion, i * 4);
    let width, a, b, c;
    if (plasma) {
      width = 3.9 + 13 * rnd() ** 2;
      a = range(rnd(), 22, 98);
      b = (.45 + rnd()) * pressure * exposure * (.44 + .56 * Math.cos(15 * sweep)**2);
      c = THREE.MathUtils.clamp(tint + .19 * jitter(), 0, 1);
    } else if (kind === 'veil') {
      width = 5 + 18 * rnd() ** 2;
      a = 1.6 + 3.4 * rnd();
      b = (.47 + rnd()) * pressure * exposure;
      c = tint;
    } else if (kind === 'glitter') {
      width = .28 + 2.8 * rnd() ** 4;
      a = rnd() * T;
      b = (.44 + .69 * rnd()) * Math.sqrt(pressure) * exposure;
      c = .83 + 2.0 * rnd();
    } else {
      width = .28 + 2.56 * rnd() ** 3;
      a = rnd() * T;
      b = .24 + rnd() ** 2 * 1.79;
      c = (.39 + 2.72 * rnd()) * (rnd() < .5 ? -1 : 1);
    }
    motion[i * 4 + 3] = width;
    grain.set([a,b,c,rnd()], i * 4);
  }

  const g = new THREE.InstancedBufferGeometry();
  if (kind === 'prisms') {
    g.setAttribute('position', prism());
    g.computeVertexNormals();
  } else {
    g.setAttribute('position', new THREE.Float32BufferAttribute(
      [-1,-1,0, 1,-1,0, 1,1,0, -1,1,0], 3));
    g.setIndex([0,1,2, 0,2,3]);
  }
  g.setAttribute('birth', new THREE.InstancedBufferAttribute(birth, 4));
  g.setAttribute('motion', new THREE.InstancedBufferAttribute(motion, 4));
  g.setAttribute('grain', new THREE.InstancedBufferAttribute(grain, 4));
  g.instanceCount = count;
  return g;
}

// Broken hexagonal prism with chamfered ends and an irregular basal plane.
function prism() {
  const xyz = [];
  const ring = (radius, z, skew) => Array.from({length:6}, (_, i) => {
    const a = T * i / 6, x = radius * Math.cos(a), y = radius * Math.sin(a);
    return [x + z * .038, y, z + skew * x];
  });
  const loops = [ring(.67,-1,-.24), ring(1,-.71,-.22), ring(1,.79,.16), ring(.79,1,.14)];
  for (let j = 0; j < 3; j++) {
    const lower = loops[j], upper = loops[j+1];
    for (let i = 0; i < 6; i++) {
      const k = (i+1) % 6;
      xyz.push(...lower[i], ...lower[k], ...upper[k], ...lower[i], ...upper[k], ...upper[i]);
    }
  }
  for (let i=1; i<5; i++) {
    xyz.push(...loops[0][0], ...loops[0][i+1], ...loops[0][i]);
    xyz.push(...loops[3][0], ...loops[3][i], ...loops[3][i+1]);
  }
  return new THREE.Float32BufferAttribute(xyz,3);
}
