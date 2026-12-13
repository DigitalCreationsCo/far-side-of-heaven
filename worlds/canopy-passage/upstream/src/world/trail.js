// Distance along the walk increases toward negative world Z. All dimensions are metres.
const bends = [
  // Longitudinal distance, centre X, tangent dX/ds.
  [-20, -1.3, 0.02], [0, 0, 0.035], [10, 1.52, 0.24], [19, 3.38, -0.025],
  [33, -1.94, -0.38], [43, -3.39, 0.15], [56, 1.81, 0.38], [65, 3.24, -0.1],
  [78, -0.55, -0.23], [88, -1.05, 0.13], [96, 0.04, 0.035], [112, 0.25, 0],
];

export function smoothstep(low, high, value) {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

export function pathX(s) {
  if (s <= bends[0][0]) return bends[0][1];
  for (let i = 1; i < bends.length; i++) {
    const end = bends[i];
    if (s > end[0]) continue;
    const start = bends[i - 1];
    const span = end[0] - start[0];
    const t = (s - start[0]) / span;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * start[1] + (t3 - 2 * t2 + t) * span * start[2]
      + (3 * t2 - 2 * t3) * end[1] + (t3 - t2) * span * end[2];
  }
  return bends[bends.length - 1][1];
}

export function trailWidth(s) {
  const throat = smoothstep(9, 35, s) * (1 - smoothstep(54, 70, s));
  const clearing = smoothstep(63, 80, s);
  return 1.46 - throat * 0.4 + clearing * 2.15
    + (1 - clearing) * (0.045 * Math.sin(s * 0.21) + 0.025 * Math.sin(s * 0.47));
}

export function pathDistance(x, z) {
  return Math.abs(x - pathX(-z));
}

// Deterministic integer lattice hash. Zero and negative coordinates are ordinary cells.
export function hash2(x, z) {
  let h = Math.imul(x ^ 0x6e624eb7, 0x1f1f1f1f) ^ Math.imul(z ^ 0x5bd1e995, 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function noise2(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  let u = x - ix;
  let v = z - iz;
  u = u * u * u * (u * (u * 6 - 15) + 10);
  v = v * v * v * (v * (v * 6 - 15) + 10);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function terrainY(x, z) {
  const s = -z;
  const distance = pathDistance(x, z);
  const width = trailWidth(s);
  const clearing = smoothstep(59, 76, s);
  const rim = 0.6 * (noise2(x * 0.39 + 4, z * 0.41) - 0.5);
  const offTrail = smoothstep(width * 0.66, width + 1.05, distance + rim);
  const rise = smoothstep(width + 0.55, width + 7.5, distance + rim * 1.8);
  const highBank = smoothstep(7, 25, distance);
  const knoll = noise2(x * 0.085 + 15, z * 0.076);
  const soil = noise2(x * 0.81, z * 0.72) - 0.5;
  const gravel = noise2(x * 2.2, z * 2.1) - 0.5;
  const longGrade = (0.23 * Math.sin(s * 0.074) - 0.10 * Math.sin(s * 0.109)) * (1 - clearing);
  let ground = longGrade + (noise2(x * 0.28, z * 0.23) - 0.5) * 0.118
    + soil * (0.038 + offTrail * 0.13) + gravel * (0.011 + offTrail * 0.048);
  ground += offTrail * (0.055 + 0.23 * knoll) - 0.033 * (1 - offTrail);
  // Rain cuts one edge of the benched footway. The higher side changes at each bend.
  const signed=x-pathX(s);
  const bankSide=(1+Math.tanh(signed*1.8)*Math.cos(s*.085-.4))*.5;
  ground += (1-clearing)*bankSide*(.17+.20*knoll)*smoothstep(width*.82,width+1.5,distance+rim);
  const wash=(signed-width*(.60+.17*Math.sin(s*.32))-.20*Math.sin(s*.7))/.30;
  ground -= .048*Math.exp(-wash*wash)*(1-clearing)*(.45+.55*noise2(1,s*.18));
  ground += rise * (0.32 + 1.75 * knoll) * (1 - 0.91 * clearing);
  ground += highBank * (0.4 + 3.5 * knoll) * (1 - 0.94 * clearing);

  if (s > 64) {
    // The outlet sweeps away on the right as the walker reaches the pool's near shore.
    const streamX = 10 + (96 - s) * 0.137 + 1.65 * Math.sin((s - 92) * 0.155);
    const outlet = (1 - smoothstep(0.78, 2.4, Math.abs(x - streamX) + 0.3 * soil))
      * smoothstep(64, 75, s) * (1 - smoothstep(103, 112, s));
    const poolX = (x - 1.4) / 14;
    const poolZ = (s - 107.5) / 10.2;
    const pool = 1 - smoothstep(0.79, 1.17, Math.hypot(poolX, poolZ) + 0.035 * soil);
    const erosion = Math.max(outlet, pool);
    const bed = -1.31 - 0.34 * pool + knoll * 0.16 + soil * 0.07;
    ground += (bed - ground) * erosion;
  }
  return ground;
}
