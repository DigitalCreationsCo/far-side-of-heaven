// Tens of thousands of pieces of the flagship, each a rigid body flying on its own line.
// Positions are worked out on the GPU from the battle clock, so freezing and rewinding are exact.
import * as THREE from 'three';
import { rng } from '../gfx/noise.js';
import { V, part, merge, paint, box, cyl, chamferBox, tube, tornPlate, sphere } from '../ships/geo.js';
import { hullMaterial, ballisticDepthMaterial } from '../ships/hullmat.js';
import { greebleKit } from '../ships/kit.js';
import { palette } from '../ships/dress.js';
import { T_FREEZE, cameraKeepOut, cameraAt } from '../timeline.js';
import { TARGETS, KILL_AT } from '../gunnery.js';

const BLAST = V(4, 2, 7);

function shapes(pal) {
  const r = rng(4040);
  const hot = (g, v = 0) => { if (!g.attributes.aHot) g.setAttribute('aHot', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1)); return g; };
  const join = (list) => merge(list.map((g) => hot(g)));
  const tinted = (g, c) => paint(g, c);
  const centre = (g) => { g.computeBoundingBox(); const c = g.boundingBox.getCenter(V()); g.translate(-c.x, -c.y, -c.z); return g; };

  const plates = [0, 1, 2, 3].map((i) => tinted(tornPlate(r, 0.75, 0.09 + i * 0.03, 0.5 + i * 0.25), i === 3 ? pal.light : i === 2 ? pal.dark.clone().multiplyScalar(1.6) : pal.hull));
  const beam = join([
    part(box(1.6, 0.04, 0.2), pal.hull, [0, 0.1, 0]), part(box(1.5, 0.2, 0.04), pal.hull), part(box(1.35, 0.04, 0.2), pal.hull, [0.06, -0.1, 0]),
    ...[-0.5, 0, 0.5].map((x) => part(box(0.04, 0.2, 0.18), pal.dark, [x, 0, 0])),
  ]);
  const pipe = join([
    part(tube([[-0.8, 0, 0], [-0.2, 0.02, 0.02], [0.25, 0.18, -0.05], [0.7, 0.55, 0.1]], 0.06, 16, 7), pal.light),
    part(tube([[-0.7, -0.14, 0.05], [0.1, -0.12, 0.05], [0.45, -0.3, 0.2]], 0.035, 12, 6), pal.dark),
    part(cyl(0.095, 0.095, 0.07, 10), pal.accent, [-0.45, 0.005, 0.005], [0, 0, Math.PI / 2]),
  ]);
  const grate = join([
    ...[-0.4, 0.4].map((z) => part(box(1.2, 0.07, 0.07), pal.hull, [0, 0, z])),
    ...Array.from({ length: 8 }, (_, i) => part(box(0.045, 0.045, 0.82), pal.dark, [-0.55 + i * 0.157, 0, 0])),
    part(box(0.07, 0.07, 0.84), pal.hull, [0.57, 0, 0]),
  ]);
  const deck = (() => {
    const slab = tinted(tornPlate(r, 0.95, 0.08, 0.35), pal.hull.clone().multiplyScalar(0.8));
    const bits = [slab];
    for (let i = 0; i < 12; i++) bits.push(part(chamferBox(0.08 + r() * 0.22, 0.06 + r() * 0.24, 0.08 + r() * 0.22, 0.02), r() < 0.2 ? pal.light : pal.dark, [(r() - 0.5) * 0.9, 0.1 + r() * 0.06, (r() - 0.5) * 0.5]));
    for (let i = 0; i < 5; i++) bits.push(part(cyl(0.018, 0.018, 0.5 + r() * 0.7, 5), pal.light, [(r() - 0.5) * 0.8, -0.1, (r() - 0.5) * 0.5], [r() - 0.5, r() * 3, Math.PI / 2]));
    return join(bits);
  })();
  const rib = join([-2, -1, 0, 1, 2].flatMap((i) => {
    const a = i * 0.22;
    return [part(box(0.3, 0.07, 0.14), pal.light.clone().multiplyScalar(0.6), [Math.sin(a) * 1.2, Math.cos(a) * 1.2 - 1.15, 0], [0, 0, -a]), part(box(0.04, 0.16, 0.05), pal.dark, [Math.sin(a) * 1.1, Math.cos(a) * 1.1 - 1.15, 0], [0, 0, -a])];
  }));
  const cable = join([0, 1, 2].map((k) => part(tube(Array.from({ length: 6 }, (_, i) => [-0.8 + i * 0.32, (r() - 0.5) * 0.45, (r() - 0.5) * 0.45]), 0.012 + k * 0.006, 20, 4), k ? pal.dark : pal.accent)));
  const chunk = (seed) => {
    const q = rng(seed), bits = [];
    for (let i = 0; i < 9; i++) bits.push(part(chamferBox(0.2 + q() * 0.55, 0.15 + q() * 0.35, 0.2 + q() * 0.5, 0.05), q() < 0.3 ? pal.dark : q() < 0.5 ? pal.light : pal.hull, [(q() - 0.5) * 0.7, (q() - 0.5) * 0.45, (q() - 0.5) * 0.6], [(q() - 0.5) * 0.8, (q() - 0.5) * 0.8, (q() - 0.5) * 0.8]));
    for (let i = 0; i < 4; i++) { const t = tinted(tornPlate(q, 0.4, 0.05, 0.7), pal.hull); t.rotateX(q() * 6); t.rotateZ(q() * 6); t.translate((q() - 0.5) * 0.7, (q() - 0.5) * 0.5, (q() - 0.5) * 0.7); bits.push(t); }
    return join(bits);
  };
  const kit = greebleKit();
  const fromKit = (name, tone) => { const g = kit[name].geo.clone(); const c = g.attributes.color; for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * tone.r, c.getY(i) * tone.g, c.getZ(i) * tone.b); return centre(g); };
  const dim = pal.dark.clone().multiplyScalar(1.5);
  const shard = (() => { const g = new THREE.TetrahedronGeometry(0.7); g.scale(1.3, 0.45, 0.8); const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); n.computeVertexNormals(); return hot(paint(n, dim)); })();
  const sliver = hot(paint((() => { const g = new THREE.BoxGeometry(1.3, 0.07, 0.16).toNonIndexed(); g.deleteAttribute('uv'); return g; })(), pal.hull));

  const crew = (() => {
    const suit = new THREE.Color(0.75, 0.73, 0.68), pack = new THREE.Color(0.25, 0.26, 0.28), visor = new THREE.Color(0.02, 0.03, 0.05);
    const limb = (x, y, z, len, rz, rx, w) => part(new THREE.CapsuleGeometry(w, len, 3, 8), suit, [x, y, z], [rx, 0, rz]);
    return join([
      part(new THREE.CapsuleGeometry(0.13, 0.2, 4, 10), suit),
      part(sphere(0.12, 12, 9), suit, [0, 0.33, 0]), part(sphere(0.085, 10, 8), visor, [0.055, 0.335, 0]),
      part(chamferBox(0.12, 0.28, 0.22, 0.03), pack, [-0.15, 0.04, 0]), part(box(0.03, 0.06, 0.09), pal.accent, [0.13, 0.08, 0]),
      limb(0.04, 0.12, 0.23, 0.26, -0.5, -0.9, 0.048), limb(-0.02, 0.06, -0.24, 0.26, 0.7, 0.8, 0.048),
      limb(0.09, -0.33, 0.09, 0.3, 0.55, -0.12, 0.06), limb(-0.04, -0.35, -0.09, 0.3, -0.2, 0.15, 0.06),
    ]);
  })();

  return {
    big: [deck, chunk(1), chunk(2), rib, plates[0], plates[2]],
    mid: [plates[0], plates[1], plates[2], plates[3], beam, pipe, grate, deck, chunk(3), rib, cable, fromKit('machine', pal.hull), fromKit('tank', pal.light), fromKit('panelBox', pal.hull), fromKit('stack', pal.dark.clone().multiplyScalar(2))],
    small: [plates[1], plates[3], beam, pipe, cable, fromKit('vent', pal.hull), fromKit('hatch', pal.light), shard, sliver],
    shard: [shard, sliver],
    crew: [crew],
  };
}

// where the pieces come from: centre, spread, moment, speed, and how many of each size
const SOURCES = [
  { c: [6, 3, 13], spread: 7, t: 10.0, speed: 27, big: 10, mid: 380, small: 1300, shard: 2800, heat: 0.55 },
  { c: [2, 2, -1], spread: 20, t: 10.08, speed: 17, big: 34, mid: 700, small: 2100, shard: 2600, heat: 0.3 },
  { c: [-13, 0, 1], spread: 11, t: 10.2, speed: 14, big: 8, mid: 200, small: 650, shard: 850, heat: 0.4 },
  { c: [17, 0, 1], spread: 11, t: 10.2, speed: 14, big: 8, mid: 200, small: 650, shard: 850, heat: 0.4 },
  { c: [-46, 10, 8], spread: 10, t: 11.9, speed: 20, big: 6, mid: 220, small: 900, shard: 2500, heat: 0.6 },
  { c: [52, 0, -4], spread: 10, t: 12.7, speed: 22, big: 8, mid: 260, small: 900, shard: 2500, heat: 0.6 },
  { c: [-68, 1, 0], spread: 16, t: 13.35, speed: 28, big: 16, mid: 420, small: 1400, shard: 3500, heat: 0.6 },
  { c: [0, 4, 0], spread: 30, t: 13.9, speed: 36, big: 24, mid: 700, small: 2200, shard: 5000, heat: 0.6 },
];

const SIZE = { big: [2.2, 3.6, 2], mid: [0.45, 1.5, 2.4], small: [0.16, 0.42, 1.5], shard: [0.035, 0.11, 2] };

export function makeDebris() {
  const pal = palette('friend');
  const lib = shapes(pal);
  const r = rng(8181);
  const bins = new Map();
  const put = (geo, shadows, item) => {
    let bin = bins.get(geo);
    if (!bin) bins.set(geo, (bin = { items: [], shadows }));
    bin.items.push(item);
  };
  const dir = V(), jitter = V();
  const random = (v) => { do v.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); while (v.lengthSq() > 1 || v.lengthSq() < 0.05); return v; };

  const emit = (s) => {
    const centre = V(...s.c), from = s.from ?? BLAST;
    for (const cls of ['big', 'mid', 'small', 'shard']) {
      const [lo, extra, power] = SIZE[cls];
      for (let i = 0; i < s[cls]; i++) {
        const p0 = random(V()).multiplyScalar(s.spread * 0.75).add(centre);
        dir.copy(p0).sub(centre).normalize().addScaledVector(random(jitter), 0.9).add(p0.clone().sub(from).normalize().multiplyScalar(0.7)).normalize();
        let speed = s.speed * (0.05 + Math.pow(r(), 2.2) * 1.25);
        if (cls === 'big') speed *= 0.55;
        if (cls === 'shard') speed *= 1.35;
        const v = dir.clone().multiplyScalar(speed);
        const size = lo + Math.pow(r(), power) * extra;
        const birth = s.t + p0.distanceTo(centre) / 90 + r() * 0.18;
        if (birth < T_FREEZE) {
          // keep a clear lane for the camera through the frozen cloud
          const at = p0.clone().addScaledVector(v, T_FREEZE - birth);
          const clear = cls === 'big' ? 4 + size * 2.4 : cls === 'mid' ? 3 + size * 2.4 : cls === 'small' ? 2.8 : 2.0;
          if (cameraKeepOut(at) < clear) continue;
        }
        const pool = lib[cls];
        const geo = pool[Math.floor(r() * pool.length)];
        const rate = (r() * 2.6) / (0.6 + size);
        const axis = random(V()).normalize().multiplyScalar(rate);
        const squash = 0.7 + r() * 0.6;
        put(geo, cls === 'big' || cls === 'mid', {
          p0, v, birth, scale: [size * (0.8 + r() * 0.5), size * squash, size * (0.8 + r() * 0.5)],
          spin: [axis.x, axis.y, axis.z, r() * 6.28], heat: r() < s.heat * (cls === 'big' ? 0.4 : 1) ? 1 : 0,
        });
      }
    }
  };
  SOURCES.forEach(emit);

  // crew adrift near the lens as the camera passes through
  for (const [t, ahead, right, up] of [[16.2, 11, -2.4, 0.4], [17.6, 9, 3.0, -1.2], [18.8, 13, -3.5, 2.0], [20.1, 8, 2.2, 1.0], [22.9, 14, 4, -2.5], [26.9, 12, -3, 1]]) {
    const c = cameraAt(t);
    const f = c.aim.clone().sub(c.pos).normalize(), s = f.clone().cross(V(0, 1, 0)).normalize(), u = s.clone().cross(f);
    for (let k = 0; k < 2; k++) {
      const at = c.pos.clone().addScaledVector(f, ahead + k * 4.5).addScaledVector(s, right * (1 + k * 0.6)).addScaledVector(u, up - k * 1.3);
      const v = at.clone().sub(BLAST).normalize().multiplyScalar(2.4 + r() * 3);
      const birth = 10.2 + r() * 0.2;
      const axis = random(V()).normalize().multiplyScalar(0.25 + r() * 0.5);
      put(lib.crew[0], true, { p0: at.addScaledVector(v, -(T_FREEZE - birth)), v, birth, scale: [1.05, 1.05, 1.05], spin: [axis.x, axis.y, axis.z, r() * 6.28], heat: 0 });
    }
  }

  // the enemy ship the flagship destroys (emitted last, so everything above keeps its random draws)
  const k = TARGETS.K.p;
  emit({ c: k.toArray(), from: k, spread: 22, t: KILL_AT, speed: 20, big: 10, mid: 170, small: 450, shard: 700, heat: 0.55 });

  const material = hullMaterial({ ballistic: true, hot: true, panel: 0.3, side: THREE.DoubleSide });
  const depthMaterial = ballisticDepthMaterial();
  const group = new THREE.Group();
  let count = 0;
  for (const [geo, bin] of bins) {
    const g = new THREE.InstancedBufferGeometry();
    for (const [name, attr] of Object.entries(geo.attributes)) if (name !== 'aHot') g.setAttribute(name, attr);
    const n = bin.items.length;
    const P = new Float32Array(n * 3), Vl = new Float32Array(n * 3), S = new Float32Array(n * 3), R = new Float32Array(n * 4), B = new Float32Array(n);
    bin.items.forEach((it, i) => {
      P.set(it.p0.toArray(), i * 3); Vl.set(it.v.toArray(), i * 3); S.set(it.scale, i * 3); R.set(it.spin, i * 4); B[i] = it.birth;
    });
    // which edges glow is a property of the shape; a cold piece gets none
    for (const hotOn of [0, 1]) {
      const pick = bin.items.map((it, i) => (it.heat === hotOn ? i : -1)).filter((i) => i >= 0);
      if (!pick.length) continue;
      const gg = new THREE.InstancedBufferGeometry();
      for (const name of Object.keys(g.attributes)) gg.setAttribute(name, g.attributes[name]);
      const src = geo.attributes.aHot;
      const hotAttr = hotOn && src ? src : new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count), 1);
      gg.setAttribute('aHot', hotAttr);
      const sub = (data, size) => { const out = new Float32Array(pick.length * size); pick.forEach((i, k) => out.set(data.subarray(i * size, i * size + size), k * size)); return new THREE.InstancedBufferAttribute(out, size); };
      gg.setAttribute('aP0', sub(P, 3)); gg.setAttribute('aV', sub(Vl, 3)); gg.setAttribute('aScale', sub(S, 3)); gg.setAttribute('aSpin', sub(R, 4)); gg.setAttribute('aBirth', sub(B, 1));
      gg.instanceCount = pick.length;
      const mesh = new THREE.Mesh(gg, material);
      mesh.frustumCulled = false;
      mesh.castShadow = bin.shadows;
      mesh.receiveShadow = true;
      mesh.customDepthMaterial = depthMaterial;
      group.add(mesh);
    }
    count += n;
  }
  return { group, count };
}
