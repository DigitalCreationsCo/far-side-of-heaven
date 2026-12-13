import * as THREE from 'three';
import { noiseField, randomStream } from '../procedural.js';
import { pathX, terrainY } from './trail.js';

const tau = 2 * Math.PI;
const up = new THREE.Vector3(0, 1, 0);
const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const rgb = hex => new THREE.Color(hex);
const rootPalette = [0x705d47, 0x695843, 0x74634d, 0x5e533d].map(rgb);
const leafPalette = [0x596c40, 0x536943, 0x697b48, 0x50623b, 0x657b4c, 0x788550].map(rgb);
const mossPalette = [0x677047, 0x55633c, 0x717949, 0x566541, 0x626b43].map(rgb);
const choose = (list, rand) => list[Math.floor(rand() * list.length)];
const batch = () => ({ p: [], c: [], uv: [], i: [] });

function vertex(b, p, color, value, u, v) {
  b.p.push(p.x, p.y, p.z);
  b.c.push(color.r * value, color.g * value, color.b * value);
  b.uv.push(u, v);
}

function finalize(b, material, group, name) {
  if (!b.i.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  g.setIndex(b.i);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, material);
  mesh.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}

function seedFor(site) {
  return Math.imul(Math.round(site.x * 397), 73856093) ^
    Math.imul(Math.round(site.y * 311), 19349663) ^
    Math.imul(Math.round(site.z * 277), 83492791);
}

function skinMaps(wood) {
  const size = 192, data = new Uint8Array(size * size * 4);
  const heights = new Float32Array(size * size);
  const normal = new Uint8Array(data.length);
  const noise = noiseField(wood ? 58719 : 31371);
  for (let y = 0; y < size; ++y) for (let x = 0; x < size; ++x) {
    const u = x / size, v = y / size, i = y * size + x;
    const grain = noise(u, v, 79), stain = noise(u, v, 9);
    let value, height;
    if (wood) {
      const twist = (noise(u, v, 5) - .5) * .056;
      const corrugation = Math.sin(tau * (18 * (u + twist) + .28 * Math.sin(tau * v)));
      const fissure = Math.pow(Math.max(0, corrugation), 5) * (.30 + .70 * noise(u, v, 12));
      const lenticel = Math.pow(noise(u, v, 38), 6);
      value = 186 + (stain - .5) * 30 + (grain - .5) * 22 - 45 * fissure + 30 * lenticel;
      height = .5 - fissure * .27 + (noise(u, v, 34) - .5) * .10 + grain * .035;
    } else {
      const lateral = Math.abs(2 * u - 1);
      const midrib = Math.exp(-lateral * lateral * (550 + v * 2800));
      const veinV = v - lateral * (.075 + .095 * (1 - v)) - lateral * lateral * .069;
      const ridge = Math.pow(.5 + .5 * Math.cos(tau * (veinV * 8.5 + .085 * stain)), 14) * (1 - .35 * lateral);
      const fine = Math.pow(.5 + .5 * Math.cos(tau * (veinV * 39 + u * 1.8)), 5);
      value = 204 + stain * 17 + grain * 7 + 20 * midrib + 10 * ridge - 7 * lateral;
      height = .30 + midrib * .46 + ridge * .13 + fine * .035 + grain * .025;
    }
    heights[i] = height;
    const l = clamp(value, 1, 252);
    data.set([l, l, wood ? Math.max(0, l - 3) : l, 255], i * 4);
  }
  for (let y = 0; y < size; ++y) for (let x = 0; x < size; ++x) {
    const at = (xx, yy) => heights[((yy + size) % size) * size + (xx + size) % size];
    const dx = (at(x - 1, y) - at(x + 1, y)) * (wood ? 2.7 : 1.8);
    const dy = (at(x, y - 1) - at(x, y + 1)) * 1.5, inv = 1 / Math.hypot(dx, dy, 1);
    normal.set([128 + 126 * dx * inv, 128 + 126 * dy * inv, 128 + 126 * inv, 255], (x + y * size) * 4);
  }
  function make(bytes, color) {
    const tex = new THREE.DataTexture(bytes, size, size);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true; tex.anisotropy = 4;
    if (color) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }
  return { map: make(data, true), normalMap: make(normal, false) };
}

function frame(site) {
  const normal = vec(site.normalX, 0, site.normalZ).normalize();
  const side = vec(normal.z, 0, -normal.x);
  const local = (u, h, d) => vec(site.x + side.x * u + normal.x * d, h, site.z + side.z * u + normal.z * d);
  return { normal, side, local };
}

// Project the completed stone faces into the little patch of facade beneath a fig.
// A root can follow the noses of protruding courses, then slip back into the next joint.
function facade(site, system, masonry) {
  const { normal, side } = system, tris = [];
  const window = Math.min(2.5, Math.max(1.2, site.width * .85));
  const floor = terrainY(site.x, site.z);
  const point = vec();
  for (const item of masonry) {
    const geometry = item.geometry, pos = geometry.attributes.position;
    const ix = geometry.index?.array;
    const coord = new Float32Array(pos.count * 3);
    let relevant = false;
    for (let j = 0; j < pos.count; j++) {
      point.fromBufferAttribute(pos, j).applyMatrix4(item.matrixWorld);
      const dx = point.x - site.x, dz = point.z - site.z;
      const u = dx * side.x + dz * side.z, d = dx * normal.x + dz * normal.z;
      coord[j * 3] = u; coord[j * 3 + 1] = point.y; coord[j * 3 + 2] = d;
      if (Math.abs(u) < window + 1 && Math.abs(d) < 1.3 && point.y < site.y + .6) relevant = true;
    }
    if (!relevant) continue;
    const n = ix ? ix.length : pos.count;
    for (let j = 0; j < n; j += 3) {
      const a = 3 * (ix ? ix[j] : j), b = 3 * (ix ? ix[j + 1] : j + 1), c = 3 * (ix ? ix[j + 2] : j + 2);
      const ua = coord[a], va = coord[a + 1], da = coord[a + 2];
      const ub = coord[b], vb = coord[b + 1], db = coord[b + 2];
      const uc = coord[c], vc = coord[c + 1], dc = coord[c + 2];
      const loU = Math.min(ua, ub, uc), hiU = Math.max(ua, ub, uc), loV = Math.min(va, vb, vc), hiV = Math.max(va, vb, vc);
      if (loU > window || hiU < -window || loV > site.y + .23 || hiV < floor - .2 ||
          Math.min(da, db, dc) > 1.24 || Math.max(da, db, dc) < -1.05) continue;
      const du1 = ub - ua, dv1 = vb - va, du2 = uc - ua, dv2 = vc - va, area = du1 * dv2 - dv1 * du2;
      if (Math.abs(area) < .00001) continue;
      tris.push([loU, hiU, loV, hiV, ua, va, da, du1, dv1, du2, dv2, db - da, dc - da, 1 / area]);
    }
  }
  return (u, y, fallback = 0) => {
    let front = -Infinity;
    for (const t of tris) {
      if (u < t[0] || u > t[1] || y < t[2] || y > t[3]) continue;
      const du = u - t[4], dv = y - t[5];
      const b = (du * t[10] - dv * t[9]) * t[13], c = (t[7] * dv - t[8] * du) * t[13];
      if (b < -.001 || c < -.001 || b + c > 1.001) continue;
      const d = t[6] + b * t[11] + c * t[12];
      if (d < 1.25 && d > -1.05) front = Math.max(front, d);
    }
    return Number.isFinite(front) ? front : fallback;
  };
}

function tube(b, points, radius, color, outward, n, flatten, seed) {
  if (points.length < 2) return;
  const first = b.p.length / 3, nLast = points.length - 1;
  let previous = null, dist = 0;
  for (let j = 0; j <= nLast; j++) {
    const p = points[j], t = j / nLast;
    const d = points[Math.min(j + 1, nLast)].clone().sub(points[Math.max(0, j - 1)]).normalize();
    const across = outward.clone().cross(d);
    if (across.lengthSq() < .012) {
      if (previous) across.copy(previous).addScaledVector(d, -d.dot(previous));
      else across.copy(up).cross(d);
    }
    if (across.lengthSq() < .001) across.copy(vec(1, 0, 0)).cross(d);
    across.normalize();
    if (previous && across.dot(previous) < 0) across.negate();
    const deep = d.clone().cross(across).normalize();
    previous = across;
    if (j) dist += p.distanceTo(points[j - 1]);
    const r = radius[j] ?? radius[0];
    for (let k = 0; k <= n; k++) {
      const a = k / n * tau, rat = 1 + .07 * Math.sin(3 * a + t * 5 + seed) + .045 * Math.sin(5 * a - dist + seed);
      const q = p.clone().addScaledVector(across, Math.cos(a) * r * rat)
        .addScaledVector(deep, Math.sin(a) * r * flatten * rat);
      const exposed = .76 + .20 * Math.sin(a) * deep.dot(outward) + .07 * Math.sin(a * 4 + seed + t);
      vertex(b, q, color, exposed, k / n + (seed % 1), dist * 1.35 + seed);
      if (j && k) {
        const c = first + j * (n + 1) + k, b0 = c - (n + 1), a0 = b0 - 1;
        b.i.push(a0, b0, c - 1, b0, c, c - 1);
      }
    }
  }
}

function leaf(b, rand, base, mid, tip, width, outward, color, kind = 'heart') {
  const first = b.p.length / 3, rows = kind === 'pinna' ? 5 : 10;
  const phase = rand() * tau, twist = (rand() - .5) * .45, asym = (rand() - .5) * .22;
  const curve = new THREE.QuadraticBezierCurve3(base, mid, tip);
  const notch = rand() < .14 ? 2 + Math.floor(rand() * (rows - 3)) : -1;
  const cols = kind === 'pinna' ? 2 : 4;
  for (let j = 0; j <= rows; j++) {
    const t = j / rows, center = curve.getPoint(t), d = curve.getTangent(t);
    const widthAxis = d.clone().cross(outward);
    if (widthAxis.lengthSq() < .005) widthAxis.copy(d).cross(up);
    widthAxis.normalize().applyAxisAngle(d, twist * (t - .45));
    const face = widthAxis.clone().cross(d).normalize();
    const shape = kind === 'heart'
      ? .42 * (1 - t) ** 2.8 + Math.sin(Math.PI * t) ** .74 * (1.23 - .43 * t)
      : Math.sin(Math.PI * t) ** .70 * (1.16 - .41 * t);
    for (let k = 0; k <= cols; k++) {
      const f = k / cols * 2 - 1, edge = Math.abs(f), w = width * (.009 + shape);
      const cut = j === notch && f > .8 ? .72 : 1;
      const q = center.clone().addScaledVector(widthAxis, w * f * cut * (1 + asym * f));
      q.addScaledVector(face, w * (.14 * (1 - edge) - .18 * edge * edge + .065 * edge * Math.sin(t * 27 + phase + f)));
      if (kind === 'heart') q.addScaledVector(d, -width * .30 * edge * edge * (1 - t) ** 3);
      vertex(b, q, color, (.80 + .17 * t) * (1 - .07 * edge) * (1 + .05 * f), k / cols, t);
      if (k && j) {
        const q0 = first + j * (cols + 1) + k, p0 = q0 - cols - 2;
        b.i.push(p0, p0 + 1, q0 - 1, p0 + 1, q0, q0 - 1);
      }
    }
  }
}

function mossPatch(b, rand, site, system, u, extent) {
  const clumps = 6 + Math.floor(rand() * 8);
  for (let i = 0; i < clumps; i++) {
    const x = u + (rand() + rand() - 1) * extent * .52, d = -.025 - rand() * extent * .27;
    const center = system.local(x, site.y + .005, d), size = extent * (.065 + rand() * .18);
    const color = choose(mossPalette, rand), phase = rand() * tau;
    const first = b.p.length / 3, rings = 3, n = 10;
    for (let j = 0; j <= rings; j++) for (let k = 0; k < n; k++) {
      const a = tau * k / n, rad = size * j / rings * (.86 + .11 * Math.sin(a * 3 + phase) + .08 * Math.sin(a * 5 + phase * 2));
      const p = center.clone().addScaledVector(system.side, Math.cos(a) * rad)
        .addScaledVector(system.normal, Math.sin(a) * rad * .64);
      p.y += (1 - (j / rings) ** 1.3) * size * .27 - .013 + (rand() - .5) * size * .043;
      vertex(b, p, color, (.58 + .36 * (1 - j / rings)) * (.91 + rand() * .22), Math.cos(a) * rad * 9, Math.sin(a) * rad * 9);
      if (j) {
        const a0 = first + (j - 1) * n + k, next = first + (j - 1) * n + (k + 1) % n;
        b.i.push(a0, next, a0 + n, next, next + n, a0 + n);
      }
    }
    for (let j = 0; j < 13; j++) {
      const a = rand() * tau, rr = Math.sqrt(rand()) * size * .82;
      const p = center.clone().addScaledVector(system.side, rr * Math.cos(a))
        .addScaledVector(system.normal, rr * .64 * Math.sin(a));
      p.y += size * .24 * (1 - (rr / size) ** 1.55) - .007;
      const h = .007 + rand() * .019, width = .002 + rand() * .0025, first = b.p.length / 3;
      vertex(b, p.clone().addScaledVector(system.side, -width), color, .66, 0, 0);
      vertex(b, p.clone().addScaledVector(system.side, width), color, .71, 1, 0);
      p.y += h; p.addScaledVector(system.normal, h * .27);
      vertex(b, p, color, 1.11 + rand() * .22, .5, 1);
      b.i.push(first, first + 1, first + 2);
    }
  }
}

function fernlet(b, wood, rand, p, scale, normal) {
  const count = 4 + Math.floor(rand() * 4), turn = rand() * tau;
  for (let j = 0; j < count; j++) {
    const a = turn + j * 2.399 + rand() * .4, out = vec(Math.cos(a), 0, Math.sin(a));
    const across = vec(-out.z, 0, out.x), len = scale * (.57 + .54 * rand());
    const line = t => p.clone().addScaledVector(out, len * t).addScaledVector(up, len * (.81 * t - .68 * t * t));
    const points = Array.from({ length: 9 }, (_, k) => line(k / 8));
    const green = choose(leafPalette, rand);
    tube(wood, points, points.map((_, k) => .0025 * (1 - .88 * k / 8)), green, normal, 4, .94, rand() * tau);
    for (let k = 0; k < 7; k++) for (const sign of [-1, 1]) {
      const t = .20 + k * .105 + (sign > 0 ? .016 : 0);
      const start = line(t), span = len * (.11 + .17 * Math.sin(Math.PI * t)) * (1.1 - .42 * t);
      const tip = start.clone().addScaledVector(across, sign * span).addScaledVector(out, span * .51);
      tip.y -= span * .25;
      const mid = start.clone().lerp(tip, .5); mid.y += span * .13;
      leaf(b, rand, start, mid, tip, span * (.12 + rand() * .04), up, green, 'pinna');
    }
  }
}

function tendril(b, foliage, rand, site, f, anchor, length, faceAt, maturity=1) {
  const seed = rand() * tau, n = Math.max(7, Math.ceil(length / .12)), p = [];
  const drift = (rand() - .5) * Math.min(.68, site.width * .43);
  const hue = choose(leafPalette, rand), amplitude = .025 + rand() * .08;
  const uAt = t => anchor + t * drift + amplitude * Math.sin(t * 5.1 + seed) + .021 * Math.sin(t * 11 + seed);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u=uAt(t),y=site.y+.018-length*t;
    // A climbing stem lies over the projecting arris before slipping back
    // towards the mortar joint. Free pendant ends hang a little farther out.
    const face=faceAt?Math.max(faceAt(u,y,0),faceAt(u,y+.075,0)-.04):0;
    p.push(f.local(u,y,face+.032+.052*Math.sin(t*Math.PI)+t*t*.056));
  }
  const radius = .005 + rand() * .006;
  tube(b, p, p.map((_, i) => radius * (1 - .84 * i / n)), choose(rootPalette, rand), f.normal, 5, .9, seed);
  const nodes = Math.floor(length / (.13 + rand() * .08)), startSide = rand() < .5 ? 1 : -1;
  for (let j = 0; j < nodes; j++) {
    if (rand() < .19) continue;
    const t = (j + .35 + rand() * .36) / nodes, k = Math.min(n - 1, Math.floor(t * n));
    const at = p[k].clone().lerp(p[k + 1], t * n - k);
    const sign = (j % 2 ? 1 : -1) * startSide, l = (.12 + rand() * .14) * maturity * (1 - .52 * t);
    const axis = f.side.clone().multiplyScalar(sign).addScaledVector(f.normal, .35 + rand() * .55).normalize();
    const pet = at.clone().addScaledVector(axis, l * (.22 + rand() * .16)); pet.y += l * .11;
    tube(b, [at, pet], [.0032, .0019], hue, f.normal, 4, .9, seed);
    const tip = pet.clone().addScaledVector(axis, l * .49).addScaledVector(up, -l * (.50 + rand() * .36));
    const mid = pet.clone().lerp(tip, .47).addScaledVector(axis, l * .11).addScaledVector(up, l * .11);
    const facing = f.normal.clone().addScaledVector(up, .22 + rand() * .60).addScaledVector(f.side, (rand() - .5) * .49).normalize();
    leaf(foliage, rand, pet, mid, tip, l * (.21 + rand() * .13), facing, rand() < .80 ? hue : choose(leafPalette, rand));
  }
}

function figRoots(b, leaves, site, system, faceAt, rand) {
  const { local, side, normal } = system;
  const phase = rand() * tau;
  const floor = terrainY(site.x, site.z), fullDrop = site.y - floor + .06;
  const width = Math.min(1.55, Math.max(.78, site.width));
  const outside = Math.sign((site.x - pathX(-site.z)) * side.x) || -1;
  const eased = t => t * t * (3 - 2 * t);
  const profile = (t, stops) => {
    let k = 1;
    while (k < stops.length - 1 && t > stops[k][0]) k++;
    const [a, p] = stops[k - 1], [z, q] = stops[k];
    return lerp(p, q, eased(clamp((t - a) / (z - a), 0, 1)));
  };
  const coursePath = [[0,-.07],[.12,.14],[.30,.19],[.45,.48],[.57,.61],[.74,.80],[.90,.68],[1,.82]];
  const sway = t => outside * width * (profile(t, coursePath) + .045 * Math.sin(phase + t * 10));
  let fall = fullDrop;
  if (fullDrop > site.drop + .36) {
    let lowerCourses = 0;
    for (let k = 0; k < 5; k++) {
      const walk = lerp(site.drop, fullDrop - .14, (k + .45) / 5);
      if (Number.isFinite(faceAt(sway(walk / fullDrop), site.y - walk, NaN))) ++lowerCourses;
    }
    if (lowerCourses < 3) fall = Math.min(fullDrop, site.drop + .12);
  }
  if (fall < .9) return;
  const hue = rgb(0x9f8e76), branchHue = rgb(0x918069);
  const r0 = clamp(.22 + fall * .032, .29, .455);
  const run = (first, last, offset, getRadius, color, sides, taper) => {
    const count = Math.ceil((last - first) * fall * 9) + 1;
    const nodes = [], extents = [], slices = [];
    let lastContact = .018;
    for (let i = 0; i <= count; i++) {
      const v = i / count, t = lerp(first, last, v), y = site.y - fall * t;
      const u = sway(t) + offset(v, t), radius = getRadius(v, t);
      lastContact = faceAt(u, y, lastContact);
      nodes.push([u, y]); slices.push(radius); extents.push(lastContact + .32 * radius);
    }
    // A thick root bridges a recessed joint until its body can bend back against the stone.
    for (let i = 1; i < extents.length; i++)
      extents[i] = Math.max(extents[i], extents[i - 1] - fall * (last - first) / count * 1.05);
    for (let i = extents.length - 2; i >= 0; i--)
      extents[i] = Math.max(extents[i], extents[i + 1] - fall * (last - first) / count * 1.05);
    const points = nodes.map(([u, y], i) => local(u, y, extents[i]));
    tube(b, points, slices, color, normal, sides, taper, phase + first * 3);
  };
  // The mature roots spread into irregular buttress sheets against the ashlar.
  // Each flank samples the stone beneath it, including a contact lip buried in the course.
  const shoulder = [[0,1.03],[.10,1.19],[.27,.83],[.43,1.06],[.56,.84],[.69,.51],[.85,.62],[1,.76]];
  function plate(start, end, position, breadth, pigment, seed, entersJoint) {
    const rows = Math.max(11, Math.ceil((end - start) * fall / .085)), cols = 14;
    const first = b.p.length / 3, centers = [];
    let front = .012;
    for (let j = 0; j <= rows; j++) {
      const v = j / rows, t = lerp(start, end, v), u = position(v, t), y = site.y - fall * t;
      front = faceAt(u, y, front);
      centers.push({u, y, d:front, r:breadth(v, t)});
    }
    const smooth = centers.map(p => p.d);
    const stride = (end - start) * fall / rows;
    for (let j = 1; j <= rows; ++j) smooth[j] = Math.max(smooth[j], smooth[j - 1] - stride * .95);
    for (let j = rows - 1; j >= 0; --j) smooth[j] = Math.max(smooth[j], smooth[j + 1] - stride * .95);
    for (let j = 0; j <= rows; j++) {
      const v = j / rows, c = centers[j], before = centers[Math.max(0, j - 1)], after = centers[Math.min(rows, j + 1)];
      const dx = after.u - before.u, dy = after.y - before.y, inv = 1 / Math.max(.001, Math.hypot(dx, dy));
      const asymmetric = .17 * Math.sin(v * 8.7 + seed);
      const burial = entersJoint ? Math.max(0, (v - .82) / .18) : Math.max(0, (v - .972) / .028) * .47;
      for (let k = 0; k <= cols; k++) {
        const f = k / cols * 2 - 1, edge = Math.abs(f);
        const spread = c.r * f * (1 + asymmetric * f + .047 * Math.sin(v * 18 + f * 3 + seed));
        const u = c.u - dy * inv * spread, y = c.y + dx * inv * spread;
        const surface = faceAt(u, y, c.d);
        const outerSkin = Math.max(0, 1 - edge ** 1.62) ** .69;
        const knuckle = .17 * Math.exp(-((f - .40 * Math.sin(v * 8 + seed)) ** 2) * 38);
        const flute = .15 * Math.cos(f * 8.8 + Math.sin(v * 11 + seed) * 1.45) + knuckle;
        const height = c.r * outerSkin * (.38 + flute + .08 * Math.sin(v * 8 + seed));
        const d = lerp(smooth[j], surface, .53 + .47 * edge * edge) + height - .019 - burial * (.15 + .46 * c.r);
        const p = local(u, y, d);
        const shade = (.53 + .43 * outerSkin + .12 * Math.cos(f * 7.2 - v * 7 + seed)) *
          (1 - .11 * Math.exp(-((f + .76) ** 2) / .015));
        vertex(b, p, pigment, shade, (f + 1) * .46 + .055 * Math.sin(v * 6 + seed), (start + v * (end - start)) * fall * 1.35 + seed);
        if (j && k) {
          const q = first + j * (cols + 1) + k, a = q - cols - 2;
          b.i.push(a, q - 1, a + 1, a + 1, q - 1, q);
        }
      }
    }
    return centers;
  }
  const radius = (_v, t) => r0 * profile(t, shoulder);
  const primary = plate(0, 1, (_v, t) => sway(t), radius, hue, phase, fall < fullDrop - .31);
  // A secondary buttress forks sharply at a bed, carries mass independently, then roots at the toe.
  const innerFork = (v, t) => sway(t) - outside * width * profile(v, [[0,0],[.20,.15],[.47,.44],[.74,.56],[1,.73]]);
  const fork = plate(.31, 1, innerFork, v => r0 * (.63 - .38 * v + .15 * Math.sin(v * Math.PI)),
    branchHue, phase + 1.4, fall < fullDrop - .31);
  // A flattened side branch dives sideways along an actual inset bedding joint.
  plate(.49, .70, (v, t) => sway(t) + outside * width * (.61 * eased(v)),
    v => r0 * (.47 * (1 - v) ** .71 + .035), branchHue, phase + 3.7, true);
  const edge = primary[0], crown = local(edge.u, edge.y, edge.d + .045);
  const seat = crown.clone().addScaledVector(normal, -.58).addScaledVector(side, outside * .32);
  seat.y += .12;
  const topLine = [seat.clone().addScaledVector(normal, -.12).addScaledVector(up, .12), seat,
    seat.clone().lerp(crown, .50).addScaledVector(up, .09), crown.clone().addScaledVector(up, .035),
    local(primary[2].u, primary[2].y, primary[2].d + .05)];
  tube(b, topLine, [r0 * .76, r0 * .87, r0 * 1.03, r0, r0 * .68], hue, normal, 18, .58, phase);
  if (fall >= fullDrop - .31) {
    for (const [system, fac, dir] of [[primary, .94, outside], [fork, .62, -outside]]) {
      const tip = system[system.length - 1], bottom = local(tip.u, tip.y, tip.d + .02);
      const pts = [], sizes = [];
      for (let j = 0; j <= 12; j++) {
        const t = j / 12, p = bottom.clone().addScaledVector(normal, .15 + t * (fac * .85))
          .addScaledVector(side, dir * t * (.48 + .18 * t));
        p.y = terrainY(p.x, p.z) + tip.r * (.17 * (1 - t) - .44 * t * t);
        pts.push(p); sizes.push(tip.r * (.025 + .96 * (1 - t) ** .72));
      }
      tube(b, pts, sizes, hue, up, 13, .50, phase + dir);
    }
  }
  run(.17, .47, (v, t) => -outside * width * (.17 * Math.sin(v * Math.PI) + .06 * Math.sin((t - .17) * 10)),
    v => r0 * (.09 + .20 * Math.sin(Math.PI * v) ** .55), branchHue, 9, .62);
  for (let j = 0; j < 4; j++) {
    const a = .16 + rand() * .58, end = Math.min(.97, a + .11 + rand() * .20);
    const sign = rand() < .5 ? -1 : 1;
    run(a, end, v => sign * width * (.16 + .25 * v) * Math.sin(v * 2.5),
      v => r0 * .105 * (1.02 - v), branchHue, 6, .60);
  }
  const origin = seat.clone();
  const peak = origin.clone().addScaledVector(normal, -.36).addScaledVector(side, outside * .79); peak.y += 2.52;
  const mid = origin.clone().lerp(peak, .48).addScaledVector(side, outside * .18);
  tube(b, [origin, origin.clone().lerp(mid, .36), mid, mid.clone().lerp(peak, .65), peak],
    [r0 * .85, r0 * .61, r0 * .38, r0 * .16, .019], hue, normal, 16, .87, phase);
  for (let j = 0; j < 5; j++) {
    const turn = phase + j * 2.39, axis = vec(Math.cos(turn), 0, Math.sin(turn));
    const start = mid.clone().lerp(peak, .12 + j * .16);
    const end = start.clone().addScaledVector(axis, .59 + rand() * .53).addScaledVector(up, .27 + rand() * .41);
    const elbow = start.clone().lerp(end, .47).addScaledVector(up, -.05);
    tube(b, [start, elbow, end], [.030, .017, .004], hue, normal, 6, .96, phase + j);
    const lateral = vec(-axis.z, 0, axis.x);
    for (let k = 0; k < 8; k++) {
      const n = elbow.clone().lerp(end, (k + .2) / 8);
      const branch = axis.clone().multiplyScalar(.55).addScaledVector(lateral, k % 2 ? .92 : -.92).normalize();
      const len = .15 + rand() * .12;
      const m = n.clone().addScaledVector(branch, len * .5).addScaledVector(up, .022);
      const e = n.clone().addScaledVector(branch, len).addScaledVector(up, -len * (.16 + rand() * .33));
      leaf(leaves, rand, n, m, e, len * .23, up, choose(leafPalette, rand), 'lance');
    }
  }
}

export function buildRuinPlants(scene, plantSites) {
  const group = new THREE.Group();
  group.name = 'Sanctuary root and ledge vegetation';
  scene.add(group);
  const sites = (plantSites || []).filter(s => Number.isFinite(s.x + s.y + s.z + s.normalX + s.normalZ + s.width + s.drop) &&
    s.width > .05 && s.drop > .08 && Math.hypot(s.normalX, s.normalZ) > .8);
  if (!sites.length) return group;
  const wood = batch(), blades = batch(), moss = batch();
  const masonry = [];
  scene.updateMatrixWorld(true);
  scene.traverse(o => { if (o.isMesh && o.userData.ruinMasonry) masonry.push(o); });
  const clearance = s => Math.abs(s.x - pathX(-s.z));
  const score = s => Math.min(4.7, s.drop) * .65 + Math.min(2.2, s.width) * .7 + .72 * s.normalZ +
    (s.x < pathX(-s.z) ? .68 : 0) - .033 * Math.abs(-s.z - 81) + randomStream(seedFor(s))() * .38;
  const ranked = sites.filter(s => s.width > .64 && s.drop > 1.5 && clearance(s) > 2.03).sort((a, b) => score(b) - score(a));
  const primary = ranked[0];
  const crevices=new Set([primary]);
  for(const side of [-1,1]){
    const front=ranked.filter(s=>s.normalZ>.48 && Math.sign(s.x-pathX(-s.z))===side);
    if(front[0])crevices.add(front[0]);
    if(front[1] && Math.abs(front[1].x-front[0].x)>2.1)crevices.add(front[1]);
  }
  for (const site of sites) {
    const rand = randomStream(seedFor(site)), f = frame(site);
    const hero = site === primary;
    const colony=crevices.has(site),faceAt=colony?facade(site,f,masonry):null;
    if (hero) figRoots(wood, blades, site, f, faceAt, rand);
    if (!colony && rand() < .27) continue;
    const span = Math.min(1.42, site.width);
    const anchor = (rand() - .5) * span * .42;
    if (hero || rand() < .68) mossPatch(moss, rand, site, f, anchor, span);
    if (site.width > .48 && (hero || rand() < .28))
      fernlet(blades, wood, rand, f.local(anchor + span * .14, site.y + .018, -.095), .21 + rand() * .34, f.normal);
    const verticalRoom = clearance(site) < 1.86 ? Math.max(0, site.y - terrainY(site.x, site.z) - 3.7) : site.drop;
    if (verticalRoom > .24 && (colony || rand() < .59)) {
      const count = colony ? 3+Math.floor(rand()*3) : rand() < .26 ? 2 : 1;
      for (let k = 0; k < count; k++) {
        const at = anchor + (rand() - .5) * span * (colony?1.04:.45);
        const len = Math.min(verticalRoom * (.47 + .37 * rand()), colony?.99+rand()*2.38:.57+rand()*1.54);
        tendril(wood, blades, rand, site, f, at, len,faceAt,colony?1.32+rand()*.47:1);
      }
    }
  }
  const stem = new THREE.MeshStandardMaterial({ ...skinMaps(true), vertexColors: true, roughness: .74,
    normalScale: new THREE.Vector2(.72, .72) });
  const foliage = new THREE.MeshStandardMaterial({ ...skinMaps(false), vertexColors: true, side: THREE.DoubleSide,
    roughness: .50, normalScale: new THREE.Vector2(.48, .48) });
  finalize(wood, stem, group, 'Fluted fig roots and clinging stems');
  finalize(blades, foliage, group, 'Ledge ferns and trailing blades');
  finalize(moss, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .97, side: THREE.DoubleSide }),
    group, 'Moss cushions in stone joints');
  return group;
}
