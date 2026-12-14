// The enemy capital ship: the one that fires the killing shot. Local frame: the muzzle is at the
// origin, +X points at the target, the hull trails back 300 units.
import * as THREE from 'three';
import { rng } from '../gfx/noise.js';
import { V, part, merge, paint, box, cyl, torus, chamferBox, loft, crossSection, surfacePoint, prism } from './geo.js';
import { hullMaterial, glowMat } from './hullmat.js';
import { Dresser, palette } from './dress.js';
import { turret, engines, hangar, glow } from './fittings.js';
import { GUN, HIT, T_FIRE } from '../timeline.js';

const BODY = [
  [-300, 78, 26, 8], [-286, 96, 34, 10], [-252, 104, 37, 11], [-208, 80, 33, 10],
  [-172, 74, 33, 10], [-114, 52, 26, 8], [-90, 40, 21, 6.5],
];
const PRONG = [[-104, 13, 15, 4], [-62, 11.5, 12.5, 3.4], [-24, 9, 10, 2.8], [-8, 7, 8.5, 2.2], [3, 3.2, 4.2, 1]];
const PRONG_Z = 12.5;

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const mesh = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; return m; };

export function buildCapital() {
  const pal = palette('enemy');
  const base = { accent: pal.accent, winColor: pal.window };
  const M = {
    hull: hullMaterial({ ...base, windows: 0.9, panel: 1.8, side: THREE.DoubleSide }),
    plate: hullMaterial({ ...base, windows: 0.6, panel: 1.5 }),
    part: hullMaterial({ ...base, panel: 0.8 }),
    ember: glowMat(5.5, 0.45, 0.12),
    window: glowMat(3.4, 0.35, 0.1),
  };
  const group = new THREE.Group();
  const D = new Dresser(911, pal), r = D.r;
  const hull = [], fit = [], lamps = [], embers = [], extras = [];
  const up = V(0, 1, 0), fwd = V(1, 0, 0);

  // ---------- main body ----------
  hull.push(paint(loft(BODY, -300, -90), pal.hull));
  D.skin(BODY, -298, -91, { scale: 1.75, fine: 1.0, armour: 0.6 });
  for (const f of [7, 3]) {
    D.run(BODY, f, 0.5, -294, -94, 'pipes', 3.4);
    D.run(BODY, f, 0.06, -294, -94, 'trunk', 4.2);
  }
  D.run(BODY, 1, 0.5, -290, -94, 'trunk', 3.6);
  D.run(BODY, 5, 0.5, -290, -94, 'pipes', 4.5);
  D.run(BODY, 1, 0.03, -294, -94, 'rail', 2.0);
  D.run(BODY, 1, 0.97, -294, -94, 'rail', 2.0);
  D.scatter(BODY, -296, -96, [0, 1, 2, 4, 5, 6], ['mast', 'whips', 'dome', 'pdt', 'pdt', 'array', 'silo', 'thrusters', 'dish'], 70, 8, 1.7, 5);

  // overlapping armour scales down both flanks, with furnace light between them
  for (const s of [1, -1]) {
    for (let x = -280; x < -104; x += 14.5) {
      const sec = crossSection(BODY, x);
      const z = s * (sec.w / 2 + 0.6), h = sec.h * 0.62;
      const slope = Math.atan2(crossSection(BODY, x + 7).w - crossSection(BODY, x - 7).w, 28);
      const slab = chamferBox(13, h, 2.6, 0.9);
      fit.push(part(slab, r() < 0.2 ? pal.dark : pal.hull, [x, 0.6, z + s * 1.0], [0, -s * (slope + 0.09), 0]));
      fit.push(part(chamferBox(9, h * 0.5, 1.2, 0.35), pal.light.clone().multiplyScalar(0.8), [x - 0.8, 0.6, z + s * 2.35], [0, -s * (slope + 0.09), 0]));
      D.boxSkin(x - 0.8, 0.6, z + s * 2.1, 8.5, h * 0.48, 1.4, 1.5);
      for (let k = 0; k < 5; k++) embers.push(part(box(0.35, h * 0.55, 0.3), 1, [x + 7.1 + (k % 2) * 0.1, 0.6 + (k - 2) * 0.02, z + s * (0.1 + k * 0.14) - s * 0.5], [0, -s * slope, 0]));
      for (let k = -2; k <= 2; k++) fit.push(part(box(1.8, 0.45, 2.0), pal.dark, [x + 7.2, 0.6 + k * h * 0.12, z + s * 0.1], [0, -s * slope, 0]));
    }
  }

  // ---------- the command tower: black terraces, a waisted neck, a hammerhead bridge, horns ----------
  const block = (y0, lo, y1, hi, tone, opts) => {
    hull.push(paint(prism(y0, lo, y1, hi), tone));
    D.prismSkin(y0, lo, y1, hi, { lights: lamps, ...opts });
  };
  block(16, [-236, 88, 48, 15], 27, [-240, 66, 32, 10], pal.hull, { scale: 2.2, gear: 1.8, band: 0.3, panels: 1.6, ports: 0.68 });
  block(27, [-243, 54, 30, 9], 35, [-246, 42, 21, 7], pal.hull, { scale: 1.8, gear: 1.5, band: 0.3, panels: 1.5, ports: 0.66 });
  block(35, [-249, 32, 19, 6], 44, [-251, 22, 13, 4.5], pal.dark.clone().multiplyScalar(2.2), { scale: 1.5, gear: 1.3, band: 0.55, ports: 0.28 });
  block(44, [-251.5, 12, 9, 3], 53.5, [-252.5, 9, 7, 2.2], pal.hull, { scale: 1.2, panels: 0.9, band: 0.5 });
  block(53.5, [-252, 11, 14, 3.5], 57.5, [-250.5, 17, 31, 5], pal.hull, { scale: 1.1, gear: 0.2, ports: 0.62 });
  block(57.5, [-250.5, 17, 31, 5], 59.5, [-251.5, 12, 23, 4], pal.dark.clone().multiplyScalar(2.2), { scale: 1.0, panels: 1.6, gear: 0.5 });
  for (const z of [1, -1]) {
    hull.push(part(chamferBox(10, 9, 0.8, 0.3), pal.dark, [-257, 48, z * 3.6], [0, 0, -0.17]));
    hull.push(part(chamferBox(7, 0.9, 1.1, 0.25), pal.accent, [-250.4, 57.4, z * 15.4]));
    D.put('dome', V(-251.5, 59.3, z * 8.5), up, fwd, 5.5, 6, 5.5);
  }
  D.put('mast', V(-253, 59, 0), up, fwd, 11, 16, 11);
  D.put('mast', V(-262, 49, 5), up, fwd, 6, 9, 6);
  D.put('mast', V(-232, 34.8, -7), up, fwd, 5, 8, 5);
  D.put('dish', V(-266, 34.8, -4), up, fwd, 6, 6, 6, 2.2);
  D.put('dish', V(-216, 26.8, 8), up, fwd, 7, 7, 7, 0.4);
  for (let i = 0; i < 90; i++) {
    const [x, y, w, d] = [[-246, 35, 30, 17], [-251.5, 59.5, 11, 21]][Math.floor(r() * 2)];
    D.put('whips', V(x + (r() - 0.5) * w * 0.92, y, (r() - 0.5) * d * 0.92), up, fwd, 2, 1.6 + r() * 2.4, 2);
  }
  for (const s of [1, -1]) {
    // swept horns
    const horn = [[-262, 3.4, 9, 1], [-225, 2.6, 6, 0.8], [-186, 0.8, 1.6, 0.25]];
    const g = loft(horn, -262, -186);
    paint(g, pal.dark.clone().multiplyScalar(1.3));
    g.rotateX(-s * 0.55);
    g.rotateZ(0.2);
    g.translate(48, 84, s * 24);
    hull.push(g);
    fit.push(part(box(40, 0.8, 0.8), pal.accent, [-176, 33, s * 25], [-s * 0.55, 0, 0.2]));
  }

  // ---------- ventral keel and under-tower ----------
  hull.push(part(chamferBox(110, 20, 5, 1.5), pal.dark, [-190, -24, 0]), part(chamferBox(66, 12, 10, 2.4), pal.hull, [-206, -22, 0]), part(chamferBox(36, 8, 7, 1.8), pal.dark, [-214, -37, 0]));
  D.boxSkin(-190, -24, 0, 104, 18, 5.2, 1.7, { bottom: true });
  D.boxSkin(-206, -22, 0, 62, 11, 10.2, 1.5, { bottom: true });
  D.boxSkin(-214, -37, 0, 32, 7, 7.2, 1.2, { bottom: true });
  for (let i = 0; i < 60; i++) D.put('mast', V(-232 + r() * 38, -41, (r() - 0.5) * 6), V(0, -1, 0), fwd, 2, 2 + r() * 7, 2);
  for (let x = -188; x < -140; x += 3.4) lamps.push(part(box(1.6, 0.4, 0.2), 1, [x, -29, 2.75]), part(box(1.6, 0.4, 0.2), 1, [x, -29, -2.75]));

  // ---------- wings with hangar decks ----------
  for (const s of [1, -1]) {
    const wing = [[-296, 15, 14, 4], [-250, 20, 16, 5], [-196, 12, 10, 3], [-168, 3, 4, 1]];
    const g = paint(loft(wing, -296, -168), pal.hull);
    g.translate(0, -6, s * 64);
    hull.push(g);
    const W = new Dresser(960 + s, pal);
    W.skin(wing, -294, -170, { scale: 1.4, fine: 0.9 });
    W.run(wing, 1, 0.5, -292, -180, 'trunk', 3);
    W.scatter(wing, -290, -180, [0, 1, 2, 4, 5, 6], ['mast', 'pdt', 'dome', 'array', 'silo', 'whips'], 16, 6, 1.4, 4);
    const wg = W.build(M.plate, M.part);
    wg.position.set(0, -6, s * 64);
    extras.push(wg);
    D.count = (D.count || 0);
    // struts into the hull
    for (const x of [-276, -250, -224, -200]) {
      fit.push(part(chamferBox(8, 6, 18, 1.4), pal.dark, [x, -4, s * 50]));
      for (let k = -1; k <= 1; k++) fit.push(part(cyl(0.7, 0.7, 18, 8), pal.light, [x + k * 5.2, -1.5 + k, s * 50], [Math.PI / 2, 0, 0]));
    }
    const h = hangar(pal, -246, -6, s * 73.6, 30, 7.5, s, 60 + s);
    fit.push(...h.parts);
    h.extras.children[0].material = M.window;
    h.extras.children[1].material = glowMat(0.5, 0.06, 0.02);
    extras.push(h.extras);
  }

  // ---------- batteries ----------
  const deckY = (x) => crossSection(BODY, x).h / 2;
  for (const [x, z, k] of [[-196, 18, 2.2], [-196, -18, 2.2], [-168, 0, 3.0], [-142, 0, 2.7], [-118, 0, 2.2], [-150, 17, 1.7], [-150, -17, 1.7], [-282, 0, 2.6]]) {
    fit.push(turret(D, pal, x, deckY(x) + 0.6, z, k, 1, 0));
  }
  for (const [x, z, k] of [[-150, 8, 2.3], [-150, -8, 2.3], [-122, 0, 2.4], [-268, 14, 2.2], [-268, -14, 2.2]]) fit.push(turret(D, pal, x, -deckY(x) - 0.6, z, k, -1, 0));

  // ---------- the cannon: two prongs, rails, capacitor rings ----------
  for (const s of [1, -1]) {
    const g = paint(loft(PRONG, -104, 3), pal.hull);
    g.translate(0, 0, s * PRONG_Z);
    hull.push(g);
    const P = new Dresser(930 + s, pal);
    P.skin(PRONG, -100, 0, { scale: 1.0, fine: 1.2 });
    P.run(PRONG, 1, 0.5, -98, -6, 'trunk', 2.4);
    P.run(PRONG, 5, 0.5, -98, -6, 'pipes', 2.4);
    P.run(PRONG, s > 0 ? 7 : 3, 0.5, -98, -6, 'pipes', 2.0);
    P.scatter(PRONG, -96, -6, [0, 1, 2, 4, 5, 6], ['mast', 'whips', 'dome', 'pdt', 'array'], 22, 5, 0.9, 3);
    const pg = P.build(M.plate, M.part);
    pg.position.z = s * PRONG_Z;
    extras.push(pg);
    // rail and busbar facing the bore
    fit.push(part(chamferBox(100, 2.2, 1.4, 0.4), pal.light, [-52, 0, s * 5.6]));
    for (let x = -99; x < -4; x += 2.6) {
      fit.push(part(box(1.1, 4.6, 1.1), r() < 0.15 ? pal.accent : pal.dark, [x, 0, s * 6.6]));
      fit.push(part(cyl(0.55, 0.55, 2.4, 10), pal.light.clone().multiplyScalar(0.7), [x + 1.3, 3.6, s * 7.4], [Math.PI / 2, 0, 0]));
      fit.push(part(cyl(0.55, 0.55, 2.4, 10), pal.light.clone().multiplyScalar(0.7), [x + 1.3, -3.6, s * 7.4], [Math.PI / 2, 0, 0]));
    }
    for (const y of [2.2, -2.2]) fit.push(part(cyl(0.32, 0.32, 100, 8), pal.dark, [-52, y, s * 5.0], [0, 0, Math.PI / 2]));
    for (let i = 0; i < 22; i++) D.put('mast', V(-6 + r() * 8, (r() - 0.5) * 4, s * (PRONG_Z + (r() - 0.5) * 3)), V(1, (r() - 0.5) * 0.8, (r() - 0.5) * 0.8).normalize(), up, 1.2, 2 + r() * 5, 1.2);
  }
  // breech block where the prongs meet the body
  hull.push(part(chamferBox(18, 26, 40, 4), pal.dark, [-100, 0, 0]));
  D.boxSkin(-100, 0, 0, 18, 26, 40, 1.4, { bottom: true });

  const rings = [], ringGlows = [];
  const ringMat = glowMat(1, 1, 1);
  for (let i = 0; i < 8; i++) {
    const x = -88 + i * 11, R = 8.6 - i * 0.28;
    fit.push(part(torus(R, 0.85, 8, 40), pal.hull, [x, 0, 0], [0, Math.PI / 2, 0]));
    fit.push(part(torus(R + 0.95, 0.28, 6, 40), pal.light, [x, 0, 0], [0, Math.PI / 2, 0]));
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      fit.push(part(box(2.4, 1.5, 1.2), k % 4 ? pal.dark : pal.accent, [x, Math.cos(a) * (R + 0.35), Math.sin(a) * (R + 0.35)], [a, 0, 0]));
    }
    const g = new THREE.Mesh(paint(new THREE.TorusGeometry(R - 0.85, 0.22, 6, 48), 1), ringMat.clone());
    g.rotation.y = Math.PI / 2;
    g.position.x = x;
    rings.push(g);
    const halo = glow(new THREE.Color(), 22);
    halo.position.x = x;
    ringGlows.push(halo);
  }
  // power conduits feeding the breech
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    fit.push(part(cyl(0.6, 0.6, 22, 8), i % 3 ? pal.dark : pal.light, [-114, Math.cos(a) * 12, Math.sin(a) * 18], [0, 0, Math.PI / 2]));
  }

  const e = engines(pal, -300, [[1, 0, 10], [1, 24, 7], [1, -24, 7], [-6, 64, 5.5], [-6, -64, 5.5], [12, 11, 3], [12, -11, 3]], new THREE.Color(13, 3.0, 0.9));
  fit.push(...e.parts);

  group.add(mesh(merge(hull), M.hull), mesh(merge(fit), M.part), D.build(M.plate, M.part), ...extras, e.extras, ...rings, ...ringGlows);
  group.add(new THREE.Mesh(merge(lamps), M.window), new THREE.Mesh(merge(embers), M.ember));

  // arcs crawling between the rails while it charges
  const arcMat = glowMat(2.6, 3.6, 9);
  const arcs = Array.from({ length: 7 }, () => {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), arcMat);
    m.frustumCulled = false;
    group.add(m);
    return m;
  });
  function arcsAt(tau, charge) {
    const frame = Math.floor(tau * 24);
    arcs.forEach((arc, i) => {
      const a = rng(frame * 31 + i * 7919 + 5);
      arc.visible = charge > 0.15 && a() < charge;
      if (!arc.visible) return;
      const x = -90 + a() * 86;
      const pts = [];
      for (let k = 0; k <= 7; k++) {
        const u = k / 7, j = Math.sin(u * Math.PI);
        pts.push(V(x + (a() - 0.5) * 5 * j, (a() - 0.5) * 6 * j + (a() - 0.5), -5 + 10 * u + (a() - 0.5) * 1.5 * j));
      }
      arc.geometry.dispose();
      arc.geometry = paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.1), 28, 0.07 + a() * 0.09, 4), 1);
    });
  }

  const dir = HIT.clone().sub(GUN).normalize();
  const side = dir.clone().cross(V(0, 1, 0)).normalize();
  const top = side.clone().cross(dir).normalize();
  group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(dir, top, side));
  group.position.copy(GUN);

  // 0..1 build-up before the shot, then a fading afterglow
  function chargeAt(tau) {
    if (tau < T_FIRE) return Math.pow(clamp01((tau - 2.5) / (T_FIRE - 2.5)), 1.6);
    return Math.exp(-(tau - T_FIRE) * 1.4);
  }
  function update(tau) {
    const c = chargeAt(tau);
    rings.forEach((ring, i) => {
      const wave = 0.75 + 0.25 * Math.sin(tau * 22 - i * 1.4);
      const k = 0.05 + c * wave * (0.45 + 0.55 * clamp01(c * 9 - i));
      ring.material.color.setRGB(k * 2.2, k * 3.4, k * 10);
      ringGlows[i].material.uniforms.uColor.value.setRGB(c * c * 0.05, c * c * 0.09, c * c * 0.3);
    });
    arcsAt(tau, tau < T_FIRE ? c : c * 0.7);
  }

  const world = (x, y = 0, z = 0) => V(x, y, z).applyQuaternion(group.quaternion).add(GUN);
  return { group, update, chargeAt, world, dir, side, top, count: D.count };
}
