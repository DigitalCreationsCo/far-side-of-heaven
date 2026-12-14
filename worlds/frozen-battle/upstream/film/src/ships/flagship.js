// The flagship. Aft and bow come apart as two great sections with their decks laid open;
// the midships shatters into shell panels and lit deck blocks.
import * as THREE from 'three';
import { rng } from '../gfx/noise.js';
import { V, part, merge, paint, box, cyl, torus, tube, chamferBox, loft, crossSection, surfacePoint, fromTris, tornPlate, prism } from './geo.js';
import { hullMaterial, glowMat } from './hullmat.js';
import { Dresser, palette } from './dress.js';
import { turret, engines, hangar, lettering } from './fittings.js';
import { cameraAt, T_FREEZE } from '../timeline.js';
import { aim, muzzles } from '../gunnery.js';

export const FLAGSHIP_STATIONS = [
  [-80, 22, 16, 5], [-74, 29, 21, 6], [-48, 31, 22, 6], [-40, 26, 17, 5], [-14, 26, 17, 5],
  [-6, 29, 19, 5.5], [10, 29, 19, 5.5], [18, 25, 16, 5], [42, 20, 13, 4], [63, 14, 9, 3], [77, 8, 6, 2], [85, 3.5, 3, 1],
];
const ST = FLAGSHIP_STATIONS;
const BLAST = V(3, 1, 3);

// half width of the hull at height y
function halfWidth(x, y) {
  const s = crossSection(ST, x);
  const dy = Math.abs(y - s.y), flat = s.h / 2 - s.c;
  return dy <= flat ? s.w / 2 : s.w / 2 - (dy - flat);
}

function mats() {
  const damage = [
    { c: [6, 3, 15], r: 7, t: 10.0 }, { c: [2, 5, 0], r: 11, t: 10.08 }, { c: [-14, 0, 0], r: 8, t: 10.3 }, { c: [18, 0, 0], r: 8, t: 10.25 },
    { c: [-46, 11, 8], r: 8, t: 11.9 }, { c: [52, 0, -5], r: 8, t: 12.7 }, { c: [-70, 1, 0], r: 12, t: 13.3 }, { c: [0, 4, 0], r: 24, t: 13.9 },
    // burns running along the bow section where the camera skims past it
    { c: [-18, 3, 13], r: 4.6, t: 10.35 }, { c: [-25, -5, 14], r: 3.2, t: 10.45 },
  ];
  const M = {
    hull: hullMaterial({ windows: 1.0, damage, side: THREE.DoubleSide, stripe: 1 }),
    plate: hullMaterial({ windows: 0.75, damage, stripe: 1 }),
    part: hullMaterial({ damage, panel: 0.55 }),
    inner: hullMaterial({ panel: 0.45, side: THREE.DoubleSide, hot: true }),
    warm: glowMat(2.6, 1.6, 0.75), cool: glowMat(0.7, 1.4, 2.4), red: glowMat(4.0, 0.35, 0.15), hot: glowMat(8, 2.2, 0.3),
  };
  return M;
}

// ---------- the laid-open decks at a break face ----------
// x = cut plane, dir = which way the opening faces. Structure runs `depth` back into the hull.
function breakFace(M, pal, x, dir, seed, depth = 10) {
  const r = rng(seed);
  const solid = [], hotParts = [], warm = [], cool = [], red = [], plates = [];
  const D = new Dresser(seed + 5, pal);
  const sec = crossSection(ST, x);
  const top = sec.h / 2 - 1.1;
  const deckGap = 1.45;
  // which rooms are lit, as a small map the interior material looks up
  const ZN = 64, DN = 16, lampData = new Float32Array(ZN * DN * 4);
  const lamp = (deck, z0, z1, col, k) => {
    for (let i = 0; i < ZN; i++) {
      const zc = ((i + 0.5) / ZN) * 48 - 24;
      if (zc >= z0 && zc < z1 && deck >= 0 && deck < DN) lampData.set([col[0] * k, col[1] * k, col[2] * k, 1], (deck * ZN + i) * 4);
    }
  };
  const inX = (d) => x - dir * d;
  const withHot = (g, v) => { g.setAttribute('aHot', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1)); return g; };
  const add = (g, h = 0) => solid.push(withHot(g, h));

  for (let y = -top; y <= top; y += deckGap) {
    const hw = halfWidth(x, y) - 0.5;
    for (let z = -hw; z < hw - 0.4;) {
      const wz = Math.min(0.8 + r() * 2.4, hw - z);
      const ragged = r() < 0.16 ? 2.2 + r() * 3.6 : r() * r() * 2.0;
      const x0 = inX(depth), x1 = x + dir * ragged;
      add(part(box(Math.abs(x1 - x0), 0.13, wz - 0.05), pal.hull.clone().multiplyScalar(0.55 + r() * 0.5), [(x0 + x1) / 2, y, z + wz / 2]));
      // torn lip of the floor, still glowing
      const lip = tornPlate(r, 0.5 + r() * 0.9, 0.09, 0.8);
      lip.rotateZ((r() - 0.5) * 0.9); lip.rotateY((r() - 0.5) * 1.2);
      lip.translate(x1, y - 0.04, z + wz / 2);
      lip.setAttribute('color', new THREE.BufferAttribute(new Float32Array(lip.attributes.position.count * 3).fill(0.18), 3));
      solid.push(lip);
      // joists under the floor
      for (let k = 0; k < 2; k++) add(part(box(depth + ragged * 0.6, 0.12, 0.07), pal.dark, [inX((depth - ragged * 0.6) / 2), y - 0.13, z + (k + 0.5) * (wz / 2)]));
      // rooms: lights, furniture, a back wall
      const lit = r();
      const deep = 1.5 + r() * 5;
      if (lit < 0.62) {
        const list = lit < 0.38 ? warm : lit < 0.54 ? cool : red;
        lamp(Math.round((y + top) / deckGap), z, z + wz, lit < 0.44 ? [1.0, 0.64, 0.34] : lit < 0.55 ? [0.66, 0.8, 1.0] : [0.7, 0.13, 0.05], 0.3 + r() * 0.8);
        for (let k = 0; k < 3; k++) {
          if (r() < 0.75) list.push(part(box(0.5 + r() * 0.5, 0.035, 0.09), 1, [inX(0.5 + k * deep * 0.3), y + deckGap - 0.22, z + wz * (0.2 + r() * 0.6)]));
        }
        if (r() < 0.55) list.push(part(box(0.03, 0.22, wz * 0.5), 1, [inX(deep - 0.12), y + 0.7, z + wz / 2]));
      }
      add(part(box(0.1, deckGap - 0.15, wz - 0.1), pal.dark.clone().multiplyScalar(1.4), [inX(deep), y + deckGap / 2, z + wz / 2]));
      // side partition
      if (r() < 0.8) add(part(box(deep * (0.5 + r() * 0.5), deckGap - 0.18, 0.08), pal.hull.clone().multiplyScalar(0.7), [inX(deep * 0.62), y + deckGap / 2 - 0.02, z]));
      // door frames, consoles, lockers, people-sized things for scale
      const items = Math.floor(r() * 6);
      for (let k = 0; k < items; k++) {
        const s = 0.22 + r() * 0.5;
        D.put(['panelBox', 'machine', 'stack', 'tank', 'array', 'block', 'ladder', 'braces'][Math.floor(r() * 8)],
          V(inX(r() * deep * 0.9), y + 0.07, z + wz * (0.1 + r() * 0.8)), V(0, 1, 0), V(1, 0, 0), s, s * (0.7 + r()), s, (Math.floor(r() * 4) * Math.PI) / 2);
      }
      // stencil-yellow rail along the broken edge
      if (r() < 0.35) D.put('rail', V(x + dir * Math.min(ragged, 0.5), y + 0.06, z + wz / 2), V(0, 1, 0), V(0, 0, 1), wz, 1.6, 1, 0, pal.accent.clone());
      z += wz;
    }
    // pipes along the ceiling, some torn long
    for (let k = 0; k < 6; k++) {
      const z = (r() - 0.5) * hw * 1.9, rad = 0.04 + r() * r() * 0.16, out = r() < 0.2 ? 2 + r() * 4 : r() * 1.2;
      add(part(cyl(rad, rad, depth + out, 8), r() < 0.2 ? pal.accent : pal.light.clone().multiplyScalar(0.5 + r() * 0.5), [inX((depth - out) / 2), y + deckGap - 0.3 - r() * 0.2, z], [0, 0, Math.PI / 2]));
    }
  }
  // frames (ribs) following the hull outline
  for (const d of [0.3, 3.4, 6.8]) {
    const s = crossSection(ST, THREE.MathUtils.clamp(inX(d), -80, 85));
    for (let i = 0; i < 8; i++) {
      const a = s.pts[i], b = s.pts[(i + 1) % 8];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[0] - a[0], b[1] - a[1]);
      add(part(box(0.32, 0.55, len * 0.99), pal.light.clone().multiplyScalar(0.55), [inX(d), ((a[0] + b[0]) / 2) * 0.95, ((a[1] + b[1]) / 2) * 0.95], [-ang, 0, 0]), d < 1 && r() < 0.35 ? 1 : 0);
    }
  }
  // stanchions and diagonal braces
  for (let k = 0; k < 40; k++) {
    const y = -top + Math.floor(r() * ((2 * top) / deckGap)) * deckGap, z = (r() - 0.5) * (halfWidth(x, y) - 1) * 2, d = r() * 4;
    add(part(box(0.12, deckGap, 0.12), pal.hull, [inX(d), y + deckGap / 2, z], r() < 0.3 ? [(r() - 0.5) * 1.2, 0, 0] : [0, 0, 0]));
  }
  // longitudinal girders punching out of the wound
  for (let k = 0; k < 18; k++) {
    const y = (r() - 0.5) * top * 2, z = (r() - 0.5) * (halfWidth(x, y) - 0.6) * 2, out = 1 + r() * r() * 7;
    const g = merge([part(box(out + 3, 0.07, 0.34), pal.hull, [0, 0.17, 0]), part(box(out + 3, 0.34, 0.07), pal.hull, [0, 0, 0]), part(box(out + 3, 0.07, 0.34), pal.hull, [0, -0.17, 0])]);
    g.rotateZ((r() - 0.5) * 0.25); g.rotateY((r() - 0.5) * 0.25);
    g.translate(x + dir * ((out - 3) / 2), y, z);
    add(g);
    hotParts.push(part(box(0.08, 0.36, 0.36), 1, [x + dir * (out - 0.02), y, z]));
  }
  // cables whipping out into vacuum
  for (let k = 0; k < 55; k++) {
    const y = (r() - 0.5) * top * 2, z = (r() - 0.5) * (halfWidth(x, y) - 0.8) * 2;
    const len = 1 + r() * r() * 8;
    const pts = [[inX(0.8), y, z]];
    let py = y, pz = z;
    for (let s = 1; s <= 4; s++) {
      py += (r() - 0.5) * len * 0.35; pz += (r() - 0.5) * len * 0.35;
      pts.push([x + dir * (len * s) / 4, py, pz]);
    }
    add(part(tube(pts, 0.018 + r() * 0.05, 18, 5), r() < 0.14 ? pal.accent : pal.dark));
    if (r() < 0.22) hotParts.push(part(box(0.09, 0.09, 0.09), 1, pts[4]));
  }
  // the ragged skin around the rim
  for (let i = 0; i < 150; i++) {
    const face = Math.floor(r() * 8), v = r();
    const a = sec.pts[face], b = sec.pts[(face + 1) % 8];
    const py = a[0] + (b[0] - a[0]) * v, pz = a[1] + (b[1] - a[1]) * v;
    const g = tornPlate(r, 0.35 + r() * r() * 2.6, 0.14 + r() * 0.12, 0.9);
    const ang = Math.atan2(b[0] - a[0], b[1] - a[1]);
    g.rotateY((r() - 0.5) * 0.8);
    g.rotateZ(dir * (r() - 0.5) * 0.7);
    g.rotateX(-ang + (r() - 0.5) * 0.7);
    g.translate(x + dir * (r() * r() * 2.4 - 0.5), py, pz);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.2 + r() * 0.3), 3));
    plates.push(g);
  }
  // bulkhead deep inside so nobody sees clean through
  add(part(box(0.3, sec.h - 1.4, sec.w - 5), pal.dark.clone().multiplyScalar(0.8), [inX(depth), sec.y, 0]));
  // glowing embers
  for (let i = 0; i < 110; i++) {
    const y = (r() - 0.5) * top * 2, z = (r() - 0.5) * halfWidth(x, y) * 1.9;
    hotParts.push(part(box(0.03 + r() * r() * 0.3, 0.025 + r() * 0.08, 0.03 + r() * r() * 0.4), 1, [inX(r() * 3 - 0.8), y, z], [r(), r(), r()]));
  }

  const map = new THREE.DataTexture(lampData, ZN, DN, THREE.RGBAFormat, THREE.FloatType);
  map.needsUpdate = true;
  const lit = hullMaterial({ panel: 0.45, side: THREE.DoubleSide, hot: true, rooms: { map, y0: -top, pitch: deckGap, x, dir } });
  const group = new THREE.Group();
  const mesh = (list, mat) => { if (!list.length) return; const m = new THREE.Mesh(merge(list), mat); m.castShadow = m.receiveShadow = !!mat.isMeshStandardMaterial; group.add(m); };
  mesh([...solid, ...plates], lit);
  mesh(warm, M.warm); mesh(cool, M.cool); mesh(red, M.red); mesh(hotParts, M.hot);
  group.add(D.build(lit, lit));
  return group;
}

// ---------- hull sections ----------
// a main turret trained on one of the flagship's targets; GUNS records where its barrels end
const GUNS = [];
function gun(D, pal, x, y, z, size, flip, key) {
  const { yaw, pitch } = aim(x, y, z, flip, key);
  GUNS.push({ s: size, key, muzzles: muzzles(x, y, z, size, flip, yaw, pitch) });
  return turret(D, pal, x, y, z, size, flip, yaw, 3, pitch);
}

function hullGroup(M, hullParts, dresser, extras = []) {
  const group = new THREE.Group();
  const hull = new THREE.Mesh(merge(hullParts.hull), M.hull);
  hull.castShadow = hull.receiveShadow = true;
  group.add(hull);
  if (hullParts.fittings.length) {
    const f = new THREE.Mesh(merge(hullParts.fittings), M.part);
    f.castShadow = f.receiveShadow = true;
    group.add(f);
  }
  group.add(dresser.build(M.plate, M.part), ...extras);
  group.userData.count = dresser.count;
  return group;
}

function section(content, pivot, torn) {
  const outer = new THREE.Group();
  content.position.copy(pivot).negate();
  outer.add(content);
  outer.position.copy(pivot);
  if (torn) { torn.visible = false; content.add(torn); }
  return { object: outer, torn, pivot };
}

function sideBand(D, x0, x1) {
  // pipe trenches, ladders and rails running the length of both flanks
  for (const face of [7, 3]) {
    D.run(ST, face, 0.5, x0, x1, 'pipes', 1.5);
    D.run(ST, face, 0.08, x0, x1, 'trunk', 2.2);
    D.run(ST, face, 0.93, x0, x1, 'rail', 1.0);
  }
  D.run(ST, 1, 0.04, x0, x1, 'rail', 1.0);
  D.run(ST, 1, 0.96, x0, x1, 'rail', 1.0);
  D.run(ST, 1, 0.5, x0, x1, 'trunk', 2.0);
  D.run(ST, 5, 0.5, x0, x1, 'pipes', 2.4);
}

function aft(M, pal) {
  const D = new Dresser(101, pal), r = D.r;
  const hull = [paint(loft(ST, -80, -14, { cap1: false }), pal.hull)];
  const fit = [];
  D.skin(ST, -80, -14, { fine: 0.9 });
  for (const v of [0.2, 0.74]) D.groove(ST, 1, v, v + 0.07, -76, -16);
  sideBand(D, -76, -16);
  D.scatter(ST, -76, -18, [1, 5, 0, 2], ['mast', 'whips', 'dish', 'dome', 'pdt', 'array', 'thrusters', 'silo'], 24, 9, 1.0);

  // the island: a broad citadel, a stepped deckhouse, a waisted neck and a bridge that overhangs it
  const extras = [];
  const bridge = [];
  const block = (y0, lo, y1, hi, tone, opts) => {
    hull.push(paint(prism(y0, lo, y1, hi), tone));
    D.prismSkin(y0, lo, y1, hi, { lights: bridge, ...opts });
  };
  block(10.4, [-48, 31, 19, 5], 14.0, [-48.5, 24, 13.5, 3.5], pal.hull, { scale: 1.1, gear: 1.8, band: 0.3, panels: 1.6, ports: 0.66 });
  block(14.0, [-49.5, 19, 11.5, 3], 16.6, [-50, 15, 8.5, 2.2], pal.hull, { scale: 0.85, gear: 1.4, band: 0.26, panels: 1.5, ports: 0.62 });
  block(16.6, [-48.5, 7.5, 5.5, 1.6], 20.8, [-47.8, 5.6, 4.2, 1.2], pal.hull, { scale: 0.65, panels: 1.0, gear: 1.4, band: 0.55 });
  block(20.8, [-47.4, 5.8, 9, 1.6], 22.8, [-46.8, 8.6, 16, 2.4], pal.hull, { scale: 0.7, gear: 0.15, ports: 0.6 });
  block(22.8, [-46.8, 8.6, 16, 2.4], 23.7, [-47.4, 6.4, 12.5, 2], pal.light, { scale: 0.65, panels: 1.4, gear: 0.4 });
  // fins bracing the neck, and the painted brow under the bridge windows
  for (const z of [1, -1]) {
    hull.push(part(chamferBox(5.2, 4.2, 0.35, 0.12), pal.dark, [-50.6, 18.6, z * 2.0], [0, 0, -0.16]));
    hull.push(part(chamferBox(3.4, 0.45, 0.5, 0.1), pal.accent, [-46.8, 22.75, z * 7.9]));
    D.put('dome', V(-47.4, 23.6, z * 4.6), V(0, 1, 0), V(1, 0, 0), 2.8, 3.0, 2.8);
  }
  extras.push(new THREE.Mesh(merge(bridge), M.warm));
  const up = V(0, 1, 0), fwd = V(1, 0, 0);
  D.put('mast', V(-49, 23.6, 1.2), up, fwd, 5, 6.5, 5);
  D.put('mast', V(-55, 16.5, -3), up, fwd, 3.5, 4.5, 3.5);
  D.put('mast', V(-46, 23.6, -1.4), up, fwd, 3, 3.4, 3);
  D.put('dish', V(-43.6, 23.6, 0), up, fwd, 2.2, 2.2, 2.2, 0.3);
  D.put('dish', V(-57.5, 14.2, 3.6), up, fwd, 4.0, 4.0, 4.0, 2.4);
  D.put('dome', V(-39.5, 13.9, 0), up, fwd, 3.0, 2.6, 3.0);
  for (let i = 0; i < 40; i++) D.put('whips', V(-47.4 + (r() - 0.5) * 5.6, 23.6, (r() - 0.5) * 11), up, fwd, 0.8, 0.6 + r() * 0.9, 0.8);

  // side sponsons carrying the hangar bays
  for (const s of [1, -1]) {
    hull.push(part(chamferBox(31, 7.4, 6.4, 1.3), pal.hull, [-58, -2.2, s * 17.2]));
    D.boxSkin(-58, -2.2, s * 17.2, 28, 6.0, 6.4, 1.0, { bottom: true });
    const h = hangar(pal, -58, -2.4, s * 20.5, 13, 3.6, s, 7 + s);
    fit.push(...h.parts); extras.push(h.extras);
    const name = lettering('ASV ASTRAEA', -66, 3.3, s * 15.9, 2.3, s);
    hull.push(part(box(name.width + 1, 2.7, 0.5), pal.hull.clone().multiplyScalar(0.72), [-66, 3.3, s * 15.55]));
    extras.push(name.mesh);
  }
  // keel fin
  hull.push(part(chamferBox(24, 7.5, 1.7, 0.5), pal.dark, [-52, -14.4, 0]), part(chamferBox(15, 3.4, 2.6, 0.7), pal.hull, [-52, -18.4, 0]));
  D.boxSkin(-52, -14.4, 0, 22, 6.5, 1.8, 0.8, { bottom: true });
  D.boxSkin(-52, -18.4, 0, 13, 3.2, 2.7, 0.7, { bottom: true });
  for (let i = 0; i < 26; i++) D.put('mast', V(-62 + r() * 20, -20, (r() - 0.5) * 2), V(0, -1, 0), fwd, 0.9, 1.2 + r() * 2, 0.9);

  fit.push(gun(D, pal, -27, 8.4, 6, 1.0, 1, 'K'), gun(D, pal, -27, 8.4, -6, 1.0, 1, 'K'), gun(D, pal, -66, 10.4, 0, 1.15, 1, 'T1'), gun(D, pal, -30, -8.4, 0, 1.25, -1, 'T3'));
  const e = engines(pal, -80, [[2.6, 6.4, 4.3], [2.6, -6.4, 4.3], [-5.4, 0, 3.3], [-1.5, 17.2, 2.3], [-1.5, -17.2, 2.3]], new THREE.Color(2.2, 6, 14));
  fit.push(...e.parts); extras.push(e.extras);
  return hullGroup(M, { hull, fittings: fit }, D, extras);
}

function fore(M, pal) {
  const D = new Dresser(202, pal), r = D.r;
  const hull = [paint(loft(ST, 18, 85, { cap0: false }), pal.hull)];
  const fit = [], extras = [];
  D.skin(ST, 18, 84, { fine: 0.9 });
  for (const v of [0.2, 0.74]) D.groove(ST, 1, v, v + 0.07, 20, 72);
  sideBand(D, 20, 74);
  D.scatter(ST, 20, 80, [1, 5, 0, 2, 4, 6], ['mast', 'whips', 'dome', 'pdt', 'pdt', 'array', 'thrusters', 'silo'], 26, 8, 0.85);
  const surfaceY = (x) => crossSection(ST, x).h / 2;
  for (const [x, s, key] of [[26.5, 1.45, 'K'], [40, 1.25, 'T1'], [55, 0.95, 'eB']]) fit.push(gun(D, pal, x, surfaceY(x) + 0.3, 0, s, 1, key));
  fit.push(gun(D, pal, 33, -surfaceY(33) - 0.3, 0, 1.25, -1, 'eC'), gun(D, pal, 52, -surfaceY(52) - 0.2, 0, 0.9, -1, 'T3'));
  for (const s of [1, -1]) {
    const z = s * (halfWidth(31, -1) + 0.2);
    const h = hangar(pal, 31, -1.2, z - s * 0.2, 7.5, 2.5, s, 31 + s);
    fit.push(...h.parts); extras.push(h.extras);
    const num = lettering('07', 48, 0.6, s * (halfWidth(48, 0.6) + 0.72), 3.6, s);
    num.mesh.rotation.y += -s * Math.atan2(halfWidth(42, 0) - halfWidth(54, 0), 12) * 0.9;
    hull.push(part(box(num.width + 0.8, 3.9, 0.4), pal.accent.clone().multiplyScalar(0.8), [48, 0.6, s * (halfWidth(48, 0.6) + 0.45)], [0, num.mesh.rotation.y - (s < 0 ? Math.PI : 0), 0]));
    extras.push(num.mesh);
  }
  // prow: rails of the spinal battery and sensor spines
  for (const s of [1, -1]) {
    fit.push(part(chamferBox(20, 1.0, 0.8, 0.2), pal.dark, [88, 0, s * 1.7]), part(chamferBox(12, 0.5, 1.2, 0.15), pal.hull, [84, 0, s * 1.9]));
    for (let x = 80; x < 98; x += 1.5) fit.push(part(box(0.3, 1.35, 1.1), pal.light, [x, 0, s * 1.7]));
  }
  for (let i = 0; i < 30; i++) D.put('mast', V(70 + r() * 12, surfaceY(70 + r() * 8) * (r() < 0.5 ? 0.8 : -0.8), (r() - 0.5) * 4), V(0, r() < 0.5 ? 1 : -1, 0), V(1, 0, 0), 0.7, 0.8 + r() * 1.6, 0.7);
  return hullGroup(M, { hull, fittings: fit }, D, extras);
}

// midships: the shell cracks into irregular shards, each carrying its armour, ribs and plumbing
function midships(M, pal) {
  const r = rng(303);
  const X0 = -14, X1 = 18;
  const seeds = [];
  for (let tries = 0; tries < 4000 && seeds.length < 34; tries++) {
    const p = surfacePoint(ST, Math.floor(r() * 8), X0 + r() * (X1 - X0), r()).p;
    if (seeds.every((q) => q.distanceTo(p) > 5.2)) seeds.push(p);
  }
  const q = V();
  const pick = (p) => {
    // a wandering distance field gives the break lines their jagged shape
    q.set(
      p.x + 1.5 * Math.sin(p.y * 1.31 + p.z * 0.77) + 0.6 * Math.sin(p.z * 3.1 + p.y * 2.3),
      p.y + 1.5 * Math.sin(p.z * 1.13 + p.x * 0.91) + 0.6 * Math.sin(p.x * 2.7 + p.z * 2.9),
      p.z + 1.5 * Math.sin(p.x * 1.07 + p.y * 1.19) + 0.6 * Math.sin(p.y * 3.3 + p.x * 2.1),
    );
    let best = 0, d = Infinity;
    seeds.forEach((s, i) => { const dd = s.distanceToSquared(q); if (dd < d) { d = dd; best = i; } });
    return best;
  };
  const shards = seeds.map(() => ({ tris: [], fittings: [], ragged: [], centre: V(), n: 0, top: false }));
  const tone = (g, k) => g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(k), 3));
  const flat = (g) => { if (!g.attributes.aHot) g.setAttribute('aHot', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count), 1)); return g; };

  const NX = 40, dx = (X1 - X0) / NX;
  for (let face = 0; face < 8; face++) {
    const NV = Math.max(2, Math.round(surfacePoint(ST, face, 2, 0.5).width / dx));
    const owner = [];
    for (let i = 0; i < NX; i++) {
      owner.push([]);
      for (let j = 0; j < NV; j++) owner[i].push(pick(surfacePoint(ST, face, X0 + (i + 0.5) * dx, (j + 0.5) / NV).p));
    }
    for (let i = 0; i < NX; i++) {
      for (let j = 0; j < NV; j++) {
        const sh = shards[owner[i][j]];
        const at = (ii, jj) => surfacePoint(ST, face, X0 + ii * dx, jj / NV).p.toArray();
        const a0 = at(i, j), a1 = at(i, j + 1), b0 = at(i + 1, j), b1 = at(i + 1, j + 1);
        sh.tris.push(...a0, ...b0, ...b1, ...a0, ...b1, ...a1);
        const s = surfacePoint(ST, face, X0 + (i + 0.5) * dx, (j + 0.5) / NV);
        sh.centre.add(s.p); sh.n++;
        if (face === 1) sh.top = true;
        const across = s.n.clone().cross(s.t).normalize();
        const basis = new THREE.Matrix4().makeBasis(s.t, s.n, across);
        const place = (g, depth, along = 0, side = 0) => {
          g.applyMatrix4(basis);
          const p = s.p.clone().addScaledVector(s.n, -depth).addScaledVector(s.t, along).addScaledVector(across, side);
          g.translate(p.x, p.y, p.z);
          return g;
        };
        // ribs, stringers and plumbing on the inside face
        if (i % 4 === 0) sh.ragged.push(flat(place(part(box(0.22, 0.6, (s.width / NV) * 1.02), pal.light.clone().multiplyScalar(0.55)), 0.34)));
        if (j % 3 === 0) sh.ragged.push(flat(place(part(box(dx * 1.02, 0.26, 0.14), pal.hull.clone().multiplyScalar(0.8)), 0.18)));
        if (r() < 0.2) sh.ragged.push(flat(place(part(cyl(0.05 + r() * 0.1, 0.05 + r() * 0.1, dx * (1 + r() * 2.5), 6), r() < 0.15 ? pal.accent : pal.light.clone().multiplyScalar(0.7), [0, 0, 0], [0, 0, Math.PI / 2]), 0.55 + r() * 0.4, (r() - 0.5), (r() - 0.5))));
        if (r() < 0.16) sh.ragged.push(flat(place(part(chamferBox(0.3 + r() * 0.7, 0.2 + r() * 0.5, 0.3 + r() * 0.7, 0.06), pal.dark.clone().multiplyScalar(1.5)), 0.45 + r() * 0.3)));
        if (r() < 0.03) sh.ragged.push(flat(place(part(box(1.4 + r() * 2.2, 0.12, 1.0 + r() * 1.8), pal.hull.clone().multiplyScalar(0.6)), 1.1 + r() * 1.2)));
        // torn metal along every break line
        const edges = [[i > 0 && owner[i - 1][j], -dx / 2, 0, Math.PI / 2], [i < NX - 1 && owner[i + 1][j], dx / 2, 0, Math.PI / 2], [j > 0 && owner[i][j - 1], 0, -s.width / NV / 2, 0], [j < NV - 1 && owner[i][j + 1], 0, s.width / NV / 2, 0]];
        edges.forEach(([other, along, side, turn], e) => {
          const border = e === 0 ? i === 0 : e === 1 ? i === NX - 1 : false;
          if (!border && (other === false || other === owner[i][j])) return;
          for (let k = 0; k < 2; k++) {
            if (r() < 0.4) continue;
            const g = tornPlate(r, 0.28 + r() * r() * 1.1, 0.08 + r() * 0.1, 0.9);
            tone(g, 0.22 + r() * 0.35);
            g.rotateY(turn + (r() - 0.5) * 1.4);
            g.rotateZ((r() - 0.5) * 0.7);
            g.rotateX((r() - 0.5) * 0.7);
            sh.ragged.push(place(g, r() * 0.35 - 0.05, along + (r() - 0.5) * 0.4, side + (r() - 0.5) * 0.4));
          }
          if (r() < 0.18) {
            const g = part(tube([[0, 0, 0], [along * 1.4 + (r() - 0.5), -0.3 - r() * 0.8, side * 1.4 + (r() - 0.5)], [along * 3 + (r() - 0.5) * 2, -0.4 - r() * 1.6, side * 3 + (r() - 0.5) * 2]], 0.025 + r() * 0.04, 8, 4), pal.dark);
            sh.ragged.push(flat(place(g, 0.3)));
          }
        });
      }
    }
  }

  const D = new Dresser(400, pal);
  D.skin(ST, X0, X1, { fine: 1.5, scale: 0.8, armour: 0.54 });
  D.scatter(ST, X0, X1, [7, 3, 6, 4], ['panelBox', 'machine', 'tank', 'array', 'fins', 'stack', 'dome'], 22, 7, 0.75);
  D.scatter(ST, X0, X1, [1, 0, 2], ['mast', 'whips', 'dome', 'pdt', 'array'], 8, 6, 0.9);
  for (const f of [7, 3]) { D.run(ST, f, 0.5, X0, X1, 'pipes', 1.4); D.run(ST, f, 0.08, X0, X1, 'trunk', 2.0); }
  for (const [x, y, z, size, flip, key] of [[2, -9.4, 5, 1.2, -1, 'T3'], [6, 9.4, -5, 1.2, 1, 'K'], [-1, 9.4, 4, 1.0, 1, 'eB']]) {
    shards[pick(V(x, y, z))].fittings.push(gun(D, pal, x, y, z, size, flip, key));
  }
  const dressers = D.split(seeds.length, pick);

  const pieces = [];
  shards.forEach((sh, i) => {
    if (!sh.n) return;
    const centre = sh.centre.divideScalar(sh.n);
    const hull = fromTris(sh.tris);
    paint(hull, pal.hull);
    const ragged = new THREE.Mesh(merge(sh.ragged), M.inner);
    ragged.castShadow = ragged.receiveShadow = true;
    const content = hullGroup(M, { hull: [hull], fittings: sh.fittings }, dressers[i], [ragged]);
    const away = centre.clone().sub(BLAST).normalize();
    const near = Math.max(0, 1 - centre.distanceTo(V(6, 3, 14)) / 22);
    const speed = 2.2 + r() * 3.0 + near * 9;
    const light = Math.min(1.6, Math.sqrt(40 / sh.n));
    ragged.visible = false;
    pieces.push({
      ragged,
      ...section(content, centre, null),
      v: away.multiplyScalar(speed).add(V((r() - 0.5) * 2.2, sh.top ? 3.2 : 0.8 * r(), (r() - 0.5) * 2.2)),
      axis: V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), spin: (0.07 + r() * 0.18 + near * 0.35) * light * (r() < 0.5 ? -1 : 1),
      delay: near > 0.3 ? 0 : 0.03 + r() * 0.12,
    });
  });
  // blocks of interior decking with their lamps still on
  for (let i = 0; i < 16; i++) {
    const c = V(-11 + r() * 26, (r() - 0.5) * 10, (r() - 0.5) * 17);
    const solid = [], warm = [], hot = [];
    const D = new Dresser(600 + i, pal);
    const w = 2.5 + r() * 4, d = 2.2 + r() * 3.5, floors = 1 + Math.floor(r() * 3);
    for (let f = 0; f <= floors; f++) {
      const y = f * 1.45 - floors * 0.72;
      solid.push(part(box(w * (0.7 + r() * 0.3), 0.13, d * (0.7 + r() * 0.3)), pal.hull.clone().multiplyScalar(0.6 + r() * 0.4), [(r() - 0.5) * 0.8, y, (r() - 0.5) * 0.8]));
      for (let k = 0; k < 7; k++) {
        const g = tornPlate(r, 0.4 + r(), 0.08, 0.8);
        g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.25), 3));
        g.rotateY(r() * 6);
        g.translate((r() < 0.5 ? -1 : 1) * w * 0.42, y, (r() - 0.5) * d);
        solid.push(g);
      }
      if (f < floors) {
        for (let k = 0; k < 4; k++) solid.push(part(box(0.1, 1.45, 0.1), pal.hull, [(r() - 0.5) * w * 0.8, y + 0.72, (r() - 0.5) * d * 0.8]));
        solid.push(part(box(0.08, 1.3, d * 0.6), pal.dark, [(r() - 0.5) * w * 0.5, y + 0.72, 0]));
        if (r() < 0.7) warm.push(part(box(0.7, 0.035, 0.09), 1, [(r() - 0.5) * w * 0.4, y + 1.28, (r() - 0.5) * d * 0.4]));
        for (let k = 0; k < 5; k++) {
          const s = 0.25 + r() * 0.45;
          D.put(['panelBox', 'machine', 'stack', 'tank', 'block'][Math.floor(r() * 5)], V((r() - 0.5) * w * 0.7, y + 0.07, (r() - 0.5) * d * 0.7), V(0, 1, 0), V(1, 0, 0), s, s, s, r() * 6);
        }
      }
    }
    for (let k = 0; k < 14; k++) {
      const a = [(r() - 0.5) * w, (r() - 0.5) * floors, (r() - 0.5) * d];
      solid.push(part(tube([a, [a[0] + (r() - 0.5) * 2, a[1] + (r() - 0.5) * 2, a[2] + (r() - 0.5) * 2], [a[0] + (r() - 0.5) * 4, a[1] + (r() - 0.5) * 3, a[2] + (r() - 0.5) * 4]], 0.025 + r() * 0.04, 10, 4), pal.dark));
      hot.push(part(box(0.06 + r() * 0.14, 0.05, 0.06 + r() * 0.2), 1, [(r() < 0.5 ? -1 : 1) * w * 0.45, (r() - 0.5) * floors, (r() - 0.5) * d]));
    }
    for (const g of solid) if (!g.attributes.aHot) g.setAttribute('aHot', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count), 1));
    const content = new THREE.Group();
    const mk = (list, mat) => { if (list.length) { const m = new THREE.Mesh(merge(list), mat); m.castShadow = m.receiveShadow = !!mat.isMeshStandardMaterial; content.add(m); } };
    mk(solid, M.inner); mk(warm, M.warm); mk(hot, M.hot);
    content.add(D.build(M.part, M.part));
    const outer = new THREE.Group();
    outer.add(content);
    outer.position.copy(c);
    outer.visible = false;
    const away = c.clone().sub(BLAST).normalize();
    pieces.push({
      object: outer, pivot: c, torn: null, block: true,
      v: away.multiplyScalar(4 + r() * 13).add(V((r() - 0.5) * 4, (r() - 0.5) * 4, (r() - 0.5) * 4)),
      axis: V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), spin: (0.2 + r() * 0.8) * (r() < 0.5 ? -1 : 1), delay: r() * 0.15,
    });
  }
  return pieces;
}

// While time is stopped the camera flies through the break: turn any shard that would hang in
// its way onto a path that misses it. Only the launch velocity changes, so rewind stays exact.
function clearLane(pieces, T_HIT) {
  const MARGIN = 4.5, path = [];
  for (let t = 12.6; t <= 31; t += 0.05) path.push(cameraAt(t).pos);
  const q = new THREE.Quaternion(), m = new THREE.Matrix4(), box = new THREE.Box3(), sphere = new THREE.Sphere(), v = V();
  for (const p of pieces) {
    const age = Math.max(0.05, T_FREEZE - T_HIT - p.delay);
    for (let pass = 0; pass < 8; pass++) {
      p.object.position.copy(p.pivot).addScaledVector(p.v, age);
      p.object.quaternion.copy(q.setFromAxisAngle(p.axis, p.spin * age));
      p.object.updateMatrixWorld(true);
      box.setFromObject(p.object).getBoundingSphere(sphere);
      const near = path.filter((c) => c.distanceTo(sphere.center) < sphere.radius + MARGIN);
      if (!near.length) break;
      let best = MARGIN, from = null;
      const test = () => { for (const c of near) { const d = v.distanceTo(c); if (d < best) { best = d; from = c; } } };
      p.object.traverse((o) => {
        if (o.isInstancedMesh) {
          for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); v.setFromMatrixPosition(m.premultiply(o.matrixWorld)); test(); }
        } else if (o.isMesh) {
          const a = o.geometry.attributes.position;
          for (let i = 0; i < a.count; i += 2) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); test(); }
        }
      });
      if (!from) break;
      p.v.addScaledVector(sphere.center.clone().sub(from).normalize(), (MARGIN - best + 0.8) / age);
    }
    p.object.position.copy(p.pivot);
    p.object.quaternion.identity();
  }
}

export function buildFlagship(T_HIT = 10) {
  const M = mats(), pal = palette('friend');
  GUNS.length = 0;
  const a = aft(M, pal), f = fore(M, pal);
  const aftS = section(a, V(-47, 0, 0), breakFace(M, pal, -14, 1, 71));
  const foreS = section(f, V(50, 0, 0), breakFace(M, pal, 18, -1, 72));
  const mid = midships(M, pal);
  clearLane(mid, T_HIT);
  const group = new THREE.Group();
  group.add(aftS.object, foreS.object, ...mid.map((p) => p.object));
  const count = a.userData.count + f.userData.count;

  const q = new THREE.Quaternion();
  function update(tau) {
    const t = Math.max(0, tau - T_HIT);
    aftS.object.position.copy(aftS.pivot).add(V(-3.5, 0.5, 0.8).multiplyScalar(t));
    aftS.object.rotation.set(0.02 * t, 0, 0.04 * t);
    foreS.object.position.copy(foreS.pivot).add(V(6, -1.2, -1.5).multiplyScalar(t));
    foreS.object.rotation.set(0, 0.035 * t, -0.06 * t);
    aftS.torn.visible = foreS.torn.visible = tau >= T_HIT;
    for (const p of mid) {
      const age = Math.max(0, tau - T_HIT - p.delay);
      p.object.position.copy(p.pivot).addScaledVector(p.v, age);
      p.object.quaternion.copy(q.setFromAxisAngle(p.axis, p.spin * age));
      if (p.block) p.object.visible = age > 0;
      if (p.ragged) p.ragged.visible = age > 0;      // torn metal exists only once the hull has torn
    }
  }
  return { group, update, count, guns: GUNS.slice() };
}
