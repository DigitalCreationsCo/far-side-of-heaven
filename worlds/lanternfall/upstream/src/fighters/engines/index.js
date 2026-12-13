import * as THREE from 'three';

const TAU = Math.PI * 2;
const polar = (r, a, z) => new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), z);
const Z = new THREE.Vector3(0, 0, 1);
const color = hex => new THREE.Color(hex);
const { sin, cos, max, min } = Math;

function noise(seed = 0x6ec74) {
  return () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
}

// One procedural finish atlas in linear space. The streaks follow the tool path,
// and the green channel also drives the roughness of the brushed metal.
function patina() {
  const w = 512, h = 512, pixels = new Uint8Array(w * h * 4);
  const random = noise();
  const grit = Float32Array.from({ length: w * h }, () => random() - 0.5);
  const at = (x, y) => grit[(y & 511) * w + (x & 511)];
  const lerp = (a, b, t) => a + t * (b - a);
  const grain = (x, y, sx, sy) => {
    const u = x % sx / sx, v = y % sy / sy;
    x -= x % sx; y -= y % sy;
    return lerp(lerp(at(x, y), at(x + sx, y), u), lerp(at(x, y + sy), at(x + sx, y + sy), u), v);
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const mottling = grain(x, y, 16, 16) * 0.4 + grain(x, y, 4, 4) * 0.24;
      const oxide = mottling > 0.2 ? (mottling - 0.2) * 760 : 0;
      const v = 220 + 51 * at(x, y) + 30 * grain(x, y, 64, 2) - oxide + 82 * mottling;
      const k = (y * w + x) * 4;
      const scorch = max(0, grain(x,y,32,64) - 0.12) * 80;
      pixels[k] = min(255, v - scorch); pixels[k + 1] = min(255, v - oxide * 0.28 - scorch);
      pixels[k + 2] = min(255, v - oxide * 0.59 - scorch); pixels[k + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(pixels, w, h);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

// Bake two gradients in local nozzle coordinates. The throat has a tight
// plasma core, a radial shear layer and a darker rim. The reflected arc-light
// inside the ceramic bore falls off toward the lip and between the windings.
function glowTexture(bore) {
  const size = 512, data = new Uint8Array(size * size * 4);
  const random = noise(783);
  const gaussian = (x, centre, w) => Math.exp(-(((x - centre) / w) ** 2));
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5) / size, y = (j + 0.5) / size, index = (i + j * size) * 4;
      let r, g, b;
      if (bore) {
        const z = 8.2 + y * 1.25;
        const light = 0.72 * gaussian(z, 8.46, 0.317) + 0.22 * gaussian(z, 8.96, 0.12)
          + 0.13 * gaussian(z, 9.13, 0.054) + 0.08 * gaussian(z, 9.365, 0.072);
        const angular = 0.81 - 0.13 * cos(x * TAU * 24) + 0.1 * random();
        b = light * angular; g = b * 0.42; r = b * 0.112;
      } else {
        const radial = Math.hypot(2 * x - 1, 2 * y - 1), a = Math.atan2(2 * y - 1, 2 * x - 1);
        const flow = sin(13 * a + radial * 7) * 0.015 + sin(a * 33 - radial * 12) * 0.011
          + sin(a * 8 + radial * 9) * 0.02 + (random() - 0.5) * 0.013;
        const d = radial + flow * radial;
        const hot = gaussian(d, 0, 0.338), shell = gaussian(d, 0.498, 0.175);
        r = hot * 0.846;
        g = hot + shell * 0.175;
        b = hot + shell * 0.69 + 0.11;
      }
      data[index] = min(255, r * 255);
      data[index + 1] = min(255, g * 255);
      data[index + 2] = min(255, b * 255);
      data[index + 3] = 255;
    }
  }
  const m = new THREE.DataTexture(data, size, size);
  m.magFilter = THREE.LinearFilter;
  m.generateMipmaps = true;
  m.minFilter = THREE.LinearMipmapLinearFilter;
  m.needsUpdate = true;
  return m;
}

// Lopsided deposits entrained down the nozzle and across the rims. A slow
// variation sets the damaged quadrant; fine dragged streaks follow local flow.
function exhaustWear() {
  const width = 2048, height = 256, data = new Uint8Array(width * height * 4);
  const dice = noise(0xe6652);
  const track = Float32Array.from({ length: width }, () => dice());
  const line = (x, k) => {
    const ix = Math.floor(x / k) * k, frac = (x - ix) / k;
    return track[ix & 2047] * (1 - frac) + track[(ix + k) & 2047] * frac;
  };
  for (let y = 0; y < height; y++) {
    const t = y / (height - 1);
    for (let x = 0; x < width; x++) {
      const angle = x / width * TAU;
      const bend = x + t * (18 + 8 * sin(7 * angle)) + sin(17 * angle + t * 19) * 0.88;
      const load = 0.35 + 0.22 * sin(angle + 0.54) + 0.18 * cos(3 * angle + 1.1)
        + 0.35 * line(bend, 32) + 0.38 * line(bend, 8) + 0.41 * line(bend, 2);
      const carbon = min(0.88, max(0, load * 1.105 + t * 0.88 - 1.395 + 0.109 * (dice() - 0.5)));
      const copper = max(0, 1 - Math.abs(0.37 - carbon) * 2.85) * 0.117;
      const rough = 0.73 + 0.27 * dice() + 0.14 * line(x, 6);
      const k = (y * width + x) * 4;
      data[k] = min(255, 255 * rough * (1 - carbon * 0.96 + copper * 0.42));
      data[k + 1] = min(255, 255 * rough * (1 - carbon - copper * 0.45));
      data[k + 2] = min(255, 255 * rough * (1 - carbon * 0.88 - copper * 0.71));
      data[k + 3] = 255;
    }
  }
  const m = new THREE.DataTexture(data, width, height);
  m.wrapS = THREE.RepeatWrapping;
  m.magFilter = THREE.LinearFilter;
  m.generateMipmaps = true;
  m.minFilter = THREE.LinearMipmapLinearFilter;
  m.anisotropy = 4;
  m.needsUpdate = true;
  return m;
}

function heatPosition(r, z) {
  if (r > 0.94) return (1.27 - r) * 2.45 + 0.23;
  return (z - 8.2) * 0.523 + max(0, 0.88 - r) * 2.38 * min(1, max(0, (z - 9.395) * 30));
}

// Closed surfaces of revolution, clipped to sectors for the removable petals.
// Every bevel has its own profile normal, each arc is smooth in circumference.
// Subassemblies are indexed into a single draw per finish, regardless of part count.
class Forge {
  constructor() {
    this.buffers = new Map();
    this.parts = 0;
  }
  batch(m) {
    if (!this.buffers.has(m)) this.buffers.set(m, { p: [], n: [], c: [], u: [], i: [] });
    return this.buffers.get(m);
  }
  arc(finish, tint, path, n = 64, a = 0, b = TAU, axis = null) {
    const batch = this.batch(finish);
    const full = b - a > TAU - 1e-6;
    const samples = path.length;
    const base = color(tint);
    const radUV = Math.max(1, Math.round(path[0][0] * TAU * 1.15)) / TAU;
    const uvBias = (++this.parts * 0.618034) % 1;
    const colours = path.map(t => t[2] !== undefined ? color(t[2]).multiply(base) : base);
    const point = new THREE.Vector3(), normal = new THREE.Vector3();
    const emit = (k, ca, sa, nr, nz, v, u) => {
      const [r, z] = path[k];
      point.set(r * ca, r * sa, z);
      normal.set(ca * nr, sa * nr, nz);
      if (axis) {
        point.applyQuaternion(axis.q).add(axis.origin);
        normal.applyQuaternion(axis.q);
      }
      batch.p.push(point.x, point.y, point.z);
      batch.n.push(normal.x, normal.y, normal.z);
      batch.c.push(colours[k].r, colours[k].g, colours[k].b);
      if (finish === 'core') batch.u.push(0.5 + point.x, 0.5 + point.y);
      else if (finish === 'bore') batch.u.push((u - uvBias) / (radUV * TAU), (z - 8.2) * 0.8);
      else if (finish === 'burnt') batch.u.push((u - uvBias) / (radUV * TAU), heatPosition(r,z));
      else batch.u.push(u, v);
    };
    let v = uvBias;
    for (let k = 0; k < samples; k++) {
      const l = (k + 1) % samples;
      const dr = path[l][0] - path[k][0], dz = path[l][1] - path[k][1];
      const len = Math.hypot(dr, dz);
      if (len < 1e-7) continue;
      const nr = dz / len, nz = -dr / len;
      const off = batch.p.length / 3;
      for (let j = 0; j <= n; j++) {
        const theta = a + j * (b - a) / n, ca = cos(theta), sa = sin(theta);
        const u = radUV * theta + uvBias;
        emit(k, ca, sa, nr, nz, v, u);
        emit(l, ca, sa, nr, nz, v + len, u);
        if (j === n) continue;
        const i = off + 2 * j;
        if (path[k][0]) batch.i.push(i, i + 2, i + 3);
        if (path[l][0]) batch.i.push(i, i + 3, i + 1);
      }
      v += len;
    }
    if (!full) {
      const shape = path.map(([r, z]) => new THREE.Vector2(r, z));
      const triangles = THREE.ShapeUtils.triangulateShape(shape, []);
      for (const theta of [a, b]) {
        const off = batch.p.length / 3;
        const c = cos(theta), s = sin(theta);
        for (let j = 0; j < samples; j++) {
          const [r, z] = path[j];
          batch.p.push(r * c, r * s, z);
          batch.n.push(...(theta === a ? [s, -c, 0] : [-s, c, 0]));
          batch.c.push(colours[j].r, colours[j].g, colours[j].b);
          if (finish === 'burnt') batch.u.push(theta / TAU, heatPosition(r, z));
          else batch.u.push(r, z);
        }
        for (const [x, y, z] of triangles) {
          if (theta === a) batch.i.push(off + x, off + y, off + z);
          else batch.i.push(off + z, off + y, off + x);
        }
      }
    }
  }
  band(finish, tint, r0, r1, z0, z1, bevel = 0.01, n = 64, a = 0, b = TAU) {
    const d = min(bevel, (r1 - r0) * 0.46, (z1 - z0) * 0.46);
    const path = d > 0 ? [[r0, z0], [r1-d, z0], [r1, z0+d], [r1, z1-d], [r1-d, z1], [r0, z1]]
      : [[r0, z0], [r1, z0], [r1, z1], [r0, z1]];
    this.arc(finish, tint, path, n, a, b);
  }
  axle(tint, start, end, r, next = r, n = 8, bevel = 0, finish = 'metal') {
    const axis = end.clone().sub(start), len = axis.length();
    const q = new THREE.Quaternion().setFromUnitVectors(Z, axis.normalize());
    const d = min(bevel, len * 0.4);
    const path = d > 0 ? [[0, 0], [r-d, 0], [r, d], [next, len-d], [next-d, len], [0, len]]
      : [[0, 0], [r, 0], [next, len], [0, len]];
    this.arc(finish, tint, path, n, 0, TAU, { q, origin: start });
  }
  hose(tint, r, knots, n = 12) {
    const curve = new THREE.CatmullRomCurve3(knots);
    const geom = new THREE.TubeGeometry(curve, n, r, 6, false);
    const batch = this.batch('metal'), off = batch.p.length / 3;
    const c = color(tint);
    batch.p.push(...geom.attributes.position.array);
    batch.n.push(...geom.attributes.normal.array);
    batch.u.push(...geom.attributes.uv.array);
    for (const i of geom.index.array) batch.i.push(off + i);
    for (let i = 0; i < geom.attributes.position.count; i++) batch.c.push(c.r, c.g, c.b);
    geom.dispose();
    this.parts++;
  }
  build(materials, name, pivot = 0) {
    const group = new THREE.Group();
    group.name = name;
    group.userData.parts = this.parts;
    group.position.z = pivot;
    for (const [id, b] of this.buffers) {
      // Static occlusion inside the cooling jackets and against the collars.
      // This also keeps the mechanism legible under a broad planet fill.
      if (id === 'metal' || id === 'tile' || id === 'burnt') {
        for (let k = 0; k < b.p.length; k += 3) {
          const x = b.p[k], y = b.p[k + 1], z = b.p[k + 2], r = Math.hypot(x, y);
          const radial = (x * b.n[k] + y * b.n[k + 1]) / (r || 1);
          const collar = min(Math.abs(z - 6.545), Math.abs(z - 7.982), Math.abs(z - 8.975));
          const cavity = min(1, max(0, (1.276 - r) * 3.6));
          const ao = (1 - 0.42 * cavity * Math.exp(-collar * 5.7))
            * (1 - 0.29 * cavity) * (1 - 0.31 * max(0, -radial));
          b.c[k] *= ao; b.c[k + 1] *= ao; b.c[k + 2] *= 0.95 * ao + 0.05;
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.u, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
      g.setIndex(b.i);
      if (pivot) g.translate(0, 0, -pivot);
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, materials[id]);
      mesh.name = name + ' / ' + id;
      mesh.castShadow = mesh.receiveShadow = id === 'metal' || id === 'tile' || id === 'burnt';
      group.add(mesh);
    }
    return group;
  }
}

const nickel = 0xb5b7bc, dark = 0x252636, titanium = 0x737888, carbide = 0x3b424f;
const brass = 0xd79056, copper = 0xbf6840, porcelain = 0xe5dcc4, blue = 0x174895;

function mount(f) {
  // Tapered reaction chamber and interrupted heat shields.
  f.arc('metal', 0xffffff, [
    [0, 5.75, dark], [1.26, 5.75, titanium], [1.31, 5.82, titanium],
    [1.284, 6.19, dark], [1.15, 6.55, carbide], [0.93, 6.8, dark],
    [0.833, 7.14, carbide], [0.83, 7.71, dark], [0.64, 8.3, titanium], [0, 8.3, dark]
  ]);
  f.band('metal', nickel, 1.28, 1.332, 5.955, 6.005, 0.014, 80);
  f.band('metal', nickel, 1.105, 1.19, 6.562, 6.626);
  f.band('metal', dark, 0.952, 1.08, 6.731, 6.823);
  for (let i = 0; i < 8; i++) {
    const a = TAU * (i + 0.5) / 8;
    const span = 0.377, narrow = span - 0.029;
    const t = i % 4 === 0 || i % 4 === 3;
    const paint = i % 3 ? 0xdcd9cd : 0xeee7d7;
    f.arc('tile', paint, [
      [1.277, 6.02, 0x6b6460], [1.317, 6.02], [1.331, 6.036],
      [1.327, 6.267], [1.311, 6.29], [1.254, 6.29, 0x695e52]
    ], 10, a - span, a + span);
    f.arc('tile', t ? blue : paint, [
      [1.242, 6.301], [1.302, 6.301], [1.317, 6.319],
      [1.241, 6.55, 0xe4e7e9], [1.214, 6.564], [1.138, 6.562, 0x56453b]
    ], 10, a - narrow, a + narrow);
    f.band('tile', t ? porcelain : blue, 1.287, 1.304, 6.379, 6.406, 0.004, 10, a - narrow, a + narrow);
    for (const s of [-1, 1]) {
      const c = a + s * 0.208;
      f.band('metal', 0x6d6c68, 1.315, 1.334, 6.075, 6.232, 0.005, 3, c - 0.07, c + 0.07);
      f.band('tile', paint, 1.33, 1.339, 6.082, 6.225, 0.003, 3, c - 0.065, c + 0.065);
      f.axle(0x5b5459, polar(1.327, c, 6.119), polar(1.347, c, 6.119), 0.014, 0.014, 6);
    }
    f.band('metal', carbide, 1.314, 1.342, 6.068, 6.19, 0.01, 3, a - 0.107, a + 0.107);
    for (let l = 0; l < 3; l++) {
      const z = 6.092 + l * 0.033;
      f.band('metal', titanium, 1.335, 1.354, z, z + 0.012, 0, 3, a - 0.085, a + 0.085);
    }
    for (const edge of [-1, 1]) {
      const angle = a + edge * 0.325;
      f.axle(carbide, polar(1.316, angle, 6.105), polar(1.339, angle, 6.105), 0.027, 0.024, 8);
      f.axle(nickel, polar(1.332, angle, 6.105), polar(1.348, angle, 6.105), 0.016, 0.015, 6);
    }
  }

  // Series injector windings separated by ceramic stand-offs.
  f.band('metal', carbide, 0.854, 0.965, 6.78, 7.209, 0.025);
  for (let j = 0; j < 6; j++) {
    const z = 6.843 + 0.056 * j;
    f.band('metal', j % 3 ? copper : brass, 0.957, 0.994, z, z + 0.048, 0.011, 48);
  }
  f.band('metal', nickel, 0.822, 1.053, 7.189, 7.246, 0.014);
  f.band('metal', titanium, 0.81, 0.911, 7.516, 7.634, 0.017);
  f.band('metal', copper, 0.805, 0.863, 7.666, 7.813, 0.014);
  f.band('metal', nickel, 0.738, 0.811, 7.904, 7.973, 0.012);
  for (let j = 0; j < 12; j++) {
    const a = TAU * j / 12;
    f.band('tile', porcelain, 0.94, 1.019, 6.874, 7.153, 0.014, 2, a - 0.044, a + 0.044);
    const p = polar(0.919, a - 0.084, 7.235), q = polar(0.823, a + 0.088, 7.902);
    f.axle(titanium, p, q, 0.044);
    f.axle(brass, p, p.clone().lerp(q, 0.148), 0.066, 0.061, 6);
    f.axle(carbide, q, q.clone().lerp(p, 0.128), 0.064, 0.062, 6);
  }
}

function systems(f) {
  // Four long contracting cylinders sit under bifurcated manifold fairings.
  for (let i = 0; i < 4; i++) {
    const a = TAU * i / 4;
    f.arc('metal', titanium, [[1.036,6.488], [1.214,6.488], [1.262,6.57],
      [1.265,6.734], [1.211,6.813], [1.02,6.813]], 4, a - 0.158, a + 0.158);
    f.band('tile', blue, 1.213, 1.28, 6.558, 6.719, 0.021, 4, a - 0.115, a + 0.115);
    const begin = polar(1.159, a, 6.72), end = polar(1.101, a, 7.965);
    const t = u => begin.clone().lerp(end, u);
    f.axle(carbide, begin, end, 0.117, 0.083, 12, 0.021);
    f.axle(titanium, t(0.04), t(0.59), 0.147, 0.137, 12, 0.013);
    f.axle(nickel, t(0.566), t(0.89), 0.106, 0.106, 12);
    for (const u of [0.145, 0.508, 0.84]) {
      const r = u > 0.8 ? 0.124 : 0.157;
      f.axle(u < 0.2 ? nickel : brass, t(u), t(u + 0.045), r, r, 12, 0.009);
    }
    for (const s of [-1, 1]) {
      const side = a + s * 0.282;
      f.hose(s > 0 ? copper : titanium, 0.035, [
        polar(1.101, side, 6.61), polar(1.218, side, 6.686), polar(1.244, side + s * 0.14, 7.047),
        polar(1.202, side + s * 0.18, 7.317), polar(1.116, side + s * 0.135, 7.525),
        polar(1.038, side, 7.697), polar(0.953, side, 8.09)
      ], 14);
      f.hose(s > 0 ? titanium : brass, 0.021, [
        polar(1.092, side - s * 0.067, 6.61), polar(1.199, side - s * 0.059, 6.689),
        polar(1.218, side + s * 0.074, 7.053), polar(1.185, side + s * 0.113, 7.341),
        polar(1.105, side + s * 0.054, 7.532), polar(0.835, a + 0.17 * s, 7.862)
      ], 14);
      f.axle(carbide, polar(1.094, side, 6.581), polar(1.204, side, 6.679), 0.078, 0.067, 8);
      f.axle(nickel, polar(1.184, side, 6.658), polar(1.239, side, 6.741), 0.059, 0.05, 6);
      f.axle(titanium, polar(1.179, side - s * 0.057, 6.66), polar(1.214, side - s * 0.051, 6.75), 0.042, 0.035, 6);
      f.axle(brass, polar(1.061, side, 7.629), polar(1.011, side, 7.777), 0.045, 0.06, 8);
      f.axle(carbide, polar(1.034, side, 7.724), polar(0.972, side, 7.995), 0.066, 0.081, 8);
      f.axle(nickel, polar(1.226, side + 0.164 * s, 7.131), polar(1.217, side + 0.174 * s, 7.202), 0.051, 0.054, 8);
    }
    const angle = a + TAU / 8;
    f.arc('tile', i % 2 ? blue : porcelain, [[1.028,6.496], [1.234,6.496], [1.261,6.583],
      [1.182,7.007], [1.126,7.097], [1.052,7.097], [1.044,6.771]], 5, angle - 0.178, angle + 0.178);
    f.axle(titanium, polar(1.096, angle, 7.063), polar(1.014, angle, 7.959), 0.072, 0.038, 10);
    f.axle(brass, polar(1.096, angle, 7.089), polar(1.081, angle, 7.206), 0.085, 0.083, 10, 0.008);
    f.band('metal', carbide, 1.173, 1.24, 6.735, 6.911, 0.012, 4, angle - 0.108, angle + 0.108);
    for (let l = 0; l < 4; l++) {
      const z = 6.753 + l * 0.039;
      f.band('metal', l % 2 ? titanium : nickel, 1.232, 1.252, z, z + 0.015, 0, 3, angle - 0.09, angle + 0.09);
    }
    for (const s of [-1,1]) {
      const c = angle + 0.139 * s;
      f.axle(carbide, polar(1.211, c, 6.672), polar(1.253, c, 6.672), 0.023, 0.021, 6);
      f.axle(nickel, polar(1.245, c, 6.672), polar(1.259, c, 6.672), 0.013, 0.011, 6);
    }
  }
}


function gimbal(yoke, cradle) {
  // Two orthogonal races independently aim the containment coils. The fixed
  // extraction collar and the centre of the exit always stay on the VFX axis.
  yoke.arc('metal', 0xffffff, [
    [1.025, 7.912, dark], [1.166, 7.912, titanium], [1.207, 7.953, nickel],
    [1.207, 8.129, titanium], [1.165, 8.179, nickel], [1.044, 8.179, carbide],
    [1.025, 8.157, titanium]
  ], 80);
  yoke.band('metal', dark, 1.198, 1.219, 7.997, 8.086, 0.005);
  yoke.band('metal', brass, 1.212, 1.226, 8.012, 8.062, 0);
  cradle.band('metal', titanium, 0.826, 0.998, 7.971, 8.243, 0.03);
  cradle.band('metal', nickel, 0.902, 1.019, 8.106, 8.209, 0.015);
  cradle.band('metal', brass, 0.862, 0.92, 8.229, 8.258, 0.01);
  for (let i = 0; i < 4; i++) {
    const a = TAU * i / 4;
    const point = (r, dz = 0) => polar(r, a, 8.048 + dz);
    const f = i % 2 ? cradle : yoke;
    f.axle(carbide, point(0.844), point(1.246), 0.171, 0.184, 16, 0.013);
    f.axle(nickel, point(1.207), point(1.31), 0.181, 0.177, 16, 0.018);
    f.axle(dark, point(1.306), point(1.333), 0.138, 0.134, 16);
    f.axle(brass, point(1.326), point(1.353), 0.101, 0.078, 12, 0.007);
    f.axle(titanium, point(1.35), point(1.363), 0.057, 0.057, 6);
    f.axle(dark, point(1.362), point(1.367), 0.034, 0.03, 6);
    for (let k = 0; k < 8; k++) {
      const theta = k * TAU / 8, b = 0.114 * sin(theta), c = 0.114 * cos(theta);
      const pos = r => point(r, b).add(polar(c, a + Math.PI * 0.5, 0));
      f.axle(nickel, pos(1.327), pos(1.344), 0.014, 0.012, 6);
    }
    for (const s of [-1, 1]) {
      const c = a + s * 0.244;
      yoke.band('metal', 0x8c9095, 1.08, 1.235, 7.918, 8.178, 0.018, 3, c - 0.057, c + 0.057);
      yoke.axle(carbide, polar(1.144, c, 8.166), polar(1.144, c, 8.205), 0.044, 0.042, 6);
      yoke.axle(dark, polar(1.215, c, 8.049), polar(1.245, c, 8.049), 0.044, 0.036, 8);
      yoke.axle(nickel, polar(1.24, c, 8.049), polar(1.26, c, 8.049), 0.024, 0.022, 6);
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = TAU * (i + 0.5) / 8;
    cradle.axle(nickel, polar(0.865, a, 8.169), polar(0.775, a, 8.433), 0.062, 0.054);
  }
}

function nozzle(f) {
  // A dark inner ceramic bell backs the interrupted luminous conductors. Narrow
  // nested inlays sit proud of the wall, so their depth reads from oblique views.
  f.arc('bore', 0xffffff, [
    [0.446,8.235,carbide], [0.69,8.235,titanium], [0.751,8.504,dark],
    [0.737,8.834,carbide], [0.829,9.408,carbide], [0.793,9.421,nickel],
    [0.75,9.421,carbide], [0.731,9.411,0x3a5379], [0.695,9.101,0x253d68],
    [0.576,8.759,0x788da9], [0.5,8.621,0x455271], [0.456,8.584,0x263653]
  ], 80);
  f.arc('core', 0xffffff, [
    [0,8.35], [0.498,8.35], [0.499,8.518], [0.369,8.472],
    [0.306,8.458], [0.298,8.469], [0.278,8.467], [0.27,8.448],
    [0.23,8.44], [0.22,8.452], [0.205,8.451], [0.198,8.434],
    [0.15,8.424], [0.13,8.408], [0,8.398]
  ], 80);
  f.band('metal', 0x627488, 0.413, 0.456, 8.474, 8.54, 0.005, 80);
  f.band('flux', 0xffffff, 0.403, 0.419, 8.513, 8.536, 0.005, 80);
  f.band('flux', 0xffffff, 0.445, 0.51, 8.555, 8.604, 0.013, 80);
  f.band('flux', 0xffffff, 0.521, 0.564, 8.687, 8.719, 0.006, 80);
  f.band('metal', 0x6894ad, 0.584, 0.614, 8.832, 8.853, 0.008, 80);
  f.band('flux', 0xffffff, 0.632, 0.661, 8.945, 8.962, 0.005, 80);
  f.band('metal', 0x7187a2, 0.704, 0.736, 9.271, 9.293, 0.007, 80);
  f.band('metal', 0x534c50, 0.75, 0.829, 9.397, 9.429, 0.008, 96);

  const dice = noise(62214);
  for (let i = 0; i < 24; i++) {
    const a = TAU * i / 24;
    const shift = dice() * 0.065 - 0.025;
    const patina = 0.75 + dice() * 0.32;
    f.band('burnt', i % 3 ? 0xb1aaa0 : 0x989489, 0.747, 0.855, 9.425, 9.443, 0.006, 5, a - 0.128, a + 0.128);
    f.axle(dark, polar(0.824, a, 9.439), polar(0.824, a, 9.445), 0.019, 0.017, 8);
    f.axle(nickel, polar(0.824, a, 9.443), polar(0.824, a, 9.45), 0.011, 0.01, 6);
    f.band('burnt', 0x776b65, 0.777, 0.782, 9.442, 9.447, 0, 4, a - 0.123, a + 0.123);
    f.band('metal', carbide, 0.35, 0.427, 8.474, 8.508, 0.006, 3, a - 0.085, a + 0.085);
    f.band('metal', titanium, 0.359, 0.391, 8.497, 8.518, 0.005, 2, a - 0.033, a + 0.033);
    // Titanium oxide progression, into carbon and a bright abraded lip.
    f.arc('burnt', new THREE.Color(patina, patina, patina), [
      [0.66, 8.277, dark], [0.781, 8.277, titanium], [0.809, 8.309, nickel],
      [0.807, 8.472, 0xe1c58e], [0.796, 8.629 + shift, 0xb38250],
      [0.79, 8.72 + shift, 0x9f5760], [0.789, 8.799 + shift, 0x6a548c],
      [0.8, 8.91 + shift, 0x386ba3], [0.817, 9.003 + shift, 0x6590a4],
      [0.866, 9.322 + shift * 0.32, 0x554f50], [0.879, 9.406, 0x302b30],
      [0.872, 9.426, nickel], [0.813, 9.426, 0x534959], [0.718, 8.795, dark]
    ], 4, a - 0.126, a + 0.126);
    f.arc('metal', 0xffffff, [
      [0.711,8.659,carbide], [0.805,8.659,0x917047],
      [0.804,8.83,0x665084], [0.842,9.054,0x7492aa],
      [0.874,9.309,0x625b5b], [0.812,9.347,dark]
    ], 1, a - 0.009, a + 0.009);
    f.arc('metal', 0xffffff, [
      [0.562,8.761,0x28458c], [0.598,8.761,dark], [0.744,9.347,carbide],
      [0.703,9.347,0x536b90], [0.669,9.098,0x5976ae]
    ], 1, a - 0.015, a + 0.015);
    f.band('flux', 0xffffff, 0.687, 0.733, 9.117, 9.15, 0.005, 3, a - 0.108, a + 0.108);
    f.band('flux', 0xffffff, 0.72, 0.75, 9.368, 9.385, 0.003, 3, a - 0.107, a + 0.107);
  }
}

function magnet(f) {
  // An open exit magnet. Four split triangulated outriggers carry the outer
  // field winding behind the vanes, with daylight through both annular gaps.
  f.arc('burnt', 0xffffff, [
    [0.981,8.883,dark], [1.121,8.883,titanium], [1.154,8.907,nickel],
    [1.154,9.111,titanium], [1.125,9.15,nickel], [1.032,9.15,carbide],
    [0.981,9.106,0x8b99a1]
  ], 80);
  f.band('metal', nickel, 0.983, 1.18, 8.844, 8.902, 0.012, 80);
  f.band('burnt', nickel, 1.06, 1.18, 9.111, 9.164, 0.012, 80);
  for (let i = 0; i < 4; i++) {
    const z = 8.908 + i * 0.05;
    f.band('metal', i % 2 ? 0xc97744 : 0x9a4e2b, 1.15, 1.173, z, z + 0.042, 0.009);
  }
  for (let i = 0; i < 8; i++) {
    const a = TAU * (i + 0.5) / 8;
    f.band('metal', carbide, 0.958, 1.209, 8.831, 9.198, 0.027, 4, a - 0.116, a + 0.116);
    f.band('tile', i % 2 ? 0xc6bfb3 : 0x7d8287, 1.16, 1.223, 8.898, 9.138, 0.01, 4, a - 0.092, a + 0.092);
    f.band('burnt', 0xa6a4a4, 1.021, 1.147, 9.175, 9.222, 0.01, 3, a - 0.084, a + 0.084);
    f.axle(dark, polar(1.084,a,9.209), polar(1.084,a,9.234), 0.047, 0.043, 8);
    f.axle(brass, polar(1.084,a,9.229), polar(1.084,a,9.242), 0.029, 0.024, 6);
    f.axle(dark, polar(1.084,a,9.24), polar(1.084,a,9.245), 0.015, 0.014, 6);
    f.band('metal', carbide, 1.212, 1.228, 8.974, 9.07, 0.005, 3, a - 0.049, a + 0.049);
    f.band('metal', nickel, 1.226, 1.244, 8.991, 9.051, 0.004, 3, a - 0.038, a + 0.038);
    for (const s of [-1, 1]) {
      const c = a + 0.068 * s;
      f.axle(carbide, polar(1.213,c,9.089), polar(1.236,c,9.089), 0.014, 0.014, 6);
      f.axle(carbide, polar(1.213,c,8.94), polar(1.236,c,8.94), 0.014, 0.014, 6);
      f.axle(titanium, polar(1.176,c,9.188), polar(1.176,c,9.21), 0.018, 0.015, 6);
    }
    const mid = a + 0.392699;
    // Interleaved ceramic washers and the clamped face of the return bus.
    f.band('metal', dark, 1.079,1.154,9.16,9.171,0.004,10,mid-0.269,mid+0.269);
    f.band('burnt', 0x878790,1.096,1.147,9.168,9.179,0.003,10,mid-0.264,mid+0.264);
    for (const dx of [-0.212, -0.113, 0, 0.113, 0.212]) {
      const angle = mid + dx;
      f.axle(0x3b3840, polar(1.121,angle,9.174), polar(1.121,angle,9.183), 0.019, 0.018, 8);
      f.axle(nickel, polar(1.121,angle,9.18), polar(1.121,angle,9.189), 0.011, 0.01, 6);
    }
    f.band('metal', carbide, 1.136, 1.194, 8.872, 9.151, 0.011, 2, mid - 0.038, mid + 0.038);
    f.band('metal', 0x999899, 1.174, 1.202, 8.904, 9.127, 0.007, 2, mid - 0.026, mid + 0.026);
    f.hose(i % 2 ? titanium : 0x8e533d, 0.014, [
      polar(1.132, a + 0.04, 8.849), polar(1.176, a + 0.165, 8.813),
      polar(1.148, mid, 8.797), polar(1.162, mid + 0.177, 8.821),
      polar(1.159, mid + 0.367, 8.866)
    ], 10);
    f.band('flux', 0xffffff, 0.987, 1.018, 9.09, 9.141, 0.007, 7, a + 0.136, a + 0.649);
    if (i % 2) {
      f.axle(titanium, polar(0.72, a - 0.135, 8.462), polar(1.038, a, 8.915), 0.052, 0.061, 8);
      f.axle(titanium, polar(0.72, a + 0.135, 8.462), polar(1.038, a, 8.915), 0.052, 0.061, 8);
    } else {
      for (const s of [-1, 1]) {
        f.axle(0x9c9ca2, polar(1.119,a + s * 0.175,8.119), polar(1.072,a + s * 0.049,8.881), 0.061, 0.047, 10);
        f.axle(carbide, polar(1.119,a + s * 0.175,8.129), polar(1.109,a + s * 0.153,8.265), 0.077, 0.082, 8);
      }
      f.axle(titanium, polar(1.119, a, 8.12), polar(1.175, a, 8.237), 0.048, 0.04, 6);
      f.axle(carbide, polar(1.132, a, 8.859), polar(1.151, a, 8.743), 0.057, 0.041, 6);
      f.hose(copper, 0.029, [polar(1.119,a,8.149), polar(1.18,a,8.278),
        polar(1.148,a,8.665), polar(1.135,a,8.87)], 10);
    }
  }
}

let toolpath, plasma, bounce, soot;
export function engines() {
  const pair = new THREE.Group();
  pair.name = 'Warden • twin fusion drives';
  const map = toolpath ??= patina();
  const metal = new THREE.MeshStandardMaterial({
    vertexColors: true, metalness: 0.56, roughness: 0.42, map, roughnessMap: map, bumpMap: map, bumpScale: 0.00064
  });
  const burnt = new THREE.MeshStandardMaterial({
    vertexColors: true, metalness: 0.54, roughness: 0.42, map: soot ??= exhaustWear(),
    bumpMap: soot, bumpScale: 0.00053
  });
  const tile = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.49, metalness: 0.11, map, bumpMap: map, bumpScale: 0.00044
  });
  const core = new THREE.MeshStandardMaterial({
    color: 0x222839, emissive: 0xecffff, emissiveMap: plasma ??= glowTexture(false), roughness: 0.53
  });
  const bore = new THREE.MeshStandardMaterial({
    vertexColors: true, metalness: 0.53, emissive: 0xffffff, emissiveMap: bounce ??= glowTexture(true), roughness: 0.45
  });
  const flux = new THREE.MeshStandardMaterial({ color: 0x1b3557, emissive: 0x418dff, roughness: 0.48 });
  const finishes = { metal, tile, core, flux, bore, burnt };
  const mountings = new Forge(), race = new Forge(), gim = new Forge();
  mount(mountings);
  systems(mountings);
  gimbal(race, gim);
  nozzle(mountings);
  magnet(mountings);
  const first = mountings.build(finishes, 'Warden • port thrust chamber');
  const yoke = race.build(finishes, 'Outer gimbal', 8.048);
  const cradle = gim.build(finishes, 'Magnetic steering trunnion', 8.048);
  first.add(yoke, cradle);
  first.position.x = -2.05;
  const second = first.clone();
  second.name = 'Warden • starboard thrust chamber';
  second.position.x = 2.05;
  second.rotation.z = Math.PI;
  pair.add(first, second);
  const oppositeYoke = second.getObjectByName(yoke.name);
  const oppositeCradle = second.getObjectByName(cradle.name);
  pair.userData.parts = 2 * (mountings.parts + race.parts + gim.parts);
  pair.userData.throttle = p => {
    p = min(1, max(0, p));
    const load = p * (2 - p);
    core.emissiveIntensity = 0.07 + 5.2 * load;
    bore.emissiveIntensity = 0.012 + 1.12 * load;
    flux.emissiveIntensity = 0.042 + 3.56 * load;
    yoke.rotation.x = oppositeYoke.rotation.x = -0.064 * (1 - load);
    cradle.rotation.y = oppositeCradle.rotation.y = 0.082 * (1 - load);
  };
  pair.userData.throttle(0);
  return pair;
}

