// The rest of the engagement: escort warships, fighter squadrons, and one fighter caught mid-kill.
import * as THREE from 'three';
import { rng } from '../gfx/noise.js';
import { V, part, merge, paint, box, cyl, torus, chamferBox, loft, crossSection, tube, tornPlate, sphere, prism } from './geo.js';
import { hullMaterial, glowMat } from './hullmat.js';
import { Dresser, palette } from './dress.js';
import { turret, engines, glow } from './fittings.js';
import { cameraAt, battleTime, GUN, HIT } from '../timeline.js';
import { TARGETS, KILL_AT } from '../gunnery.js';
import { NF, fighterPaths, fighterAt } from './fighterpaths.js';

function materials(pal, panel) {
  const base = { accent: pal.accent, winColor: pal.window };
  return {
    hull: hullMaterial({ ...base, windows: 1.0, panel, side: THREE.DoubleSide }),
    plate: hullMaterial({ ...base, windows: 0.7, panel }),
    part: hullMaterial({ ...base, panel: 0.6 }),
    lamp: glowMat(pal.window.r * 3.2, pal.window.g * 3.2, pal.window.b * 3.2),
  };
}

function warship(seed, L, kind, M, pal) {
  const D = new Dresser(seed, pal), r = D.r;
  const w = L * (0.15 + r() * 0.05), h = L * (0.1 + r() * 0.04);
  const enemy = kind === 'enemy';
  const st = enemy
    ? [[-L * 0.5, w * 1.1, h, h * 0.3], [-L * 0.34, w * 1.35, h * 1.15, h * 0.36], [-L * 0.05, w * 0.85, h, h * 0.3], [L * 0.06, w * 1.05, h * 0.8, h * 0.28], [L * 0.5, w * 0.16, h * 0.18, h * 0.05]]
    : [[-L * 0.5, w * 0.85, h * 0.85, h * 0.2], [-L * 0.42, w, h, h * 0.28], [-L * 0.12, w * 0.8, h * 0.8, h * 0.22], [L * 0.1, w * 0.92, h * 0.9, h * 0.25], [L * 0.38, w * 0.45, h * 0.5, h * 0.14], [L * 0.5, w * 0.14, h * 0.2, h * 0.05]];
  const hull = [paint(loft(st, -L * 0.5, L * 0.5), pal.hull)], fit = [], lamps = [];
  const k = THREE.MathUtils.clamp(L / 62, 1, 1.9);
  D.skin(st, -L * 0.49, L * 0.45, { scale: k * 1.15, fine: 0.55, armour: 0.7 });
  for (const f of [7, 3]) D.run(st, f, 0.5, -L * 0.45, L * 0.2, 'pipes', 2.6 * k);
  D.scatter(st, -L * 0.45, L * 0.35, [0, 1, 2, 4, 5, 6], ['mast', 'whips', 'dome', 'pdt', 'dish', 'array', 'silo'], 14, 5, 1.1 * k);
  const top = (x) => crossSection(st, x).h / 2;
  // superstructure: tapering terraces under an overhanging bridge
  let y = top(-L * 0.28) - 0.4;
  let bw = L * 0.22, bd = w * 0.6;
  const block = (y1, lo, hi, tone, opts) => {
    hull.push(paint(prism(y, lo, y1, hi), tone));
    D.prismSkin(y, lo, y1, hi, { scale: k * 0.9, lights: lamps, ...opts });
    y = y1;
  };
  const tiers = 2 + Math.floor(r() * 2);
  for (let i = 0; i < tiers; i++) {
    const x = -L * 0.3 - i * L * 0.008;
    block(y + h * (0.22 + r() * 0.1), [x, bw, bd, bd * 0.26], [x - bw * 0.04, bw * 0.78, bd * 0.74, bd * 0.2], i % 2 ? pal.light : pal.hull, { band: 0.3, gear: 1.3, ports: i ? 0.62 : null });
    bw *= 0.68; bd *= 0.7;
  }
  block(y + h * 0.26, [-L * 0.31, bw * 0.6, bd * 0.6, bd * 0.15], [-L * 0.31, bw * 0.52, bd * 0.52, bd * 0.12], pal.hull, { panels: 0.8 });
  block(y + h * 0.17, [-L * 0.31, bw * 0.7, bd * 1.0, bd * 0.2], [-L * 0.307, bw * 0.95, bd * 1.9, bd * 0.34], pal.hull, { gear: 0.2, ports: 0.6 });
  D.put('mast', V(-L * 0.32, y, 0), V(0, 1, 0), V(1, 0, 0), h * 0.5, h * 0.7, h * 0.5);
  // side pods or wings
  for (const s of [1, -1]) {
    if (enemy) {
      const blade = [[-L * 0.46, w * 0.28, h * 0.3, h * 0.08], [-L * 0.1, w * 0.18, h * 0.2, h * 0.05], [L * 0.2, w * 0.04, h * 0.05, 0.1]];
      const g = paint(loft(blade, -L * 0.46, L * 0.2), pal.dark.clone().multiplyScalar(1.6));
      g.translate(0, -h * 0.25, s * w * 0.9);
      hull.push(g);
      fit.push(part(chamferBox(L * 0.1, h * 0.14, w * 0.45, h * 0.04), pal.dark, [-L * 0.3, -h * 0.2, s * w * 0.65]));
    } else {
      hull.push(part(chamferBox(L * 0.24, h * 0.42, w * 0.26, h * 0.1), pal.hull, [-L * 0.28, -h * 0.1, s * w * 0.6]));
      D.boxSkin(-L * 0.28, -h * 0.1, s * w * 0.6, L * 0.23, h * 0.4, w * 0.26, k);
    }
  }
  for (const x of [-L * 0.08, L * 0.1, L * 0.24]) fit.push(turret(D, pal, x, top(x) + 0.2, 0, k * 0.85, 1, 0, 2));
  fit.push(turret(D, pal, 0, -top(0) - 0.2, 0, k * 0.8, -1, 0, 2));
  const R = h * 0.24;
  const e = engines(pal, -L * 0.5, [[0, w * 0.22, R], [0, -w * 0.22, R], [h * 0.22, 0, R * 0.7]], enemy ? new THREE.Color(12, 2.8, 0.8) : new THREE.Color(2.2, 6, 14));
  fit.push(...e.parts);

  const group = new THREE.Group();
  const mesh = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };
  const glowing = new THREE.Mesh(merge(lamps), M.lamp);
  group.add(mesh(merge(hull), M.hull), mesh(merge(fit), M.part), D.build(M.plate, M.part), e.extras, glowing);
  return { group, count: D.count, engines: e.extras, windows: glowing, w, h };
}

// A warship that can break in two: two copies, each cut away along a ragged pair of planes, that drift
// apart and tumble from the moment it dies. Everything is posed from the battle clock, so it rewinds.
function breaking(T, pal) {
  const L = T.len, cut = -L * 0.04, r = rng(2400);
  const planes = (list) => list.map(([x, y, z, c]) => new THREE.Plane(V(x, y, z), c).normalize());
  const halves = [0, 1].map((side) => {
    const M = materials(pal, 1.4);
    const ship = warship(24, L, 'enemy', M, pal);
    const local = side === 0
      ? planes([[-1, 0, 0.35, cut], [-1, -0.45, 0, cut]])     // keeps what is behind both
      : planes([[1, 0, -0.35, -cut], [1, 0.45, 0, -cut]]);    // keeps what is ahead of either
    const world = local.map((p) => p.clone());
    for (const m of [M.hull, M.plate, M.part, M.lamp]) {
      m.clippingPlanes = world;
      m.clipShadows = true;
      m.clipIntersection = side === 1;
    }
    for (const m of [M.hull, M.plate, M.part]) {
      // the insides, seen through the break, are dark
      const before = m.onBeforeCompile;
      m.onBeforeCompile = (s, renderer) => {
        before(s, renderer);
        s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'if (!gl_FrontFacing) outgoingLight *= 0.05;\n#include <opaque_fragment>');
      };
      const key = m.customProgramCacheKey();
      m.customProgramCacheKey = () => `${key}|broken`;
    }
    // torn plating around the break
    const torn = [];
    for (let i = 0; i < 70; i++) {
      const a = r() * Math.PI * 2, y = Math.sin(a) * ship.h * (0.2 + r() * 0.35), z = Math.cos(a) * ship.w * (0.2 + r() * 0.35);
      const g = tornPlate(r, 0.8 + r() * r() * 4, 0.15, 0.8);
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.12 + r() * 0.2), 3));
      g.rotateX(r() * 6); g.rotateY(r() * 6); g.rotateZ(r() * 6);
      g.translate(cut + (side === 0 ? -0.35 * z : 0.35 * z) * 0.3 + (r() - 0.5) * 3, y, z);
      torn.push(g);
    }
    const ragged = new THREE.Mesh(merge(torn), hullMaterial({ panel: 0.4, side: THREE.DoubleSide }));
    ragged.visible = false;
    const content = new THREE.Group(), outer = new THREE.Group();
    const pivot = V((side === 0 ? -0.27 : 0.23) * L, 0, 0);
    content.add(ship.group, ragged);
    content.position.copy(pivot).negate();
    outer.add(content);
    return { side, outer, content, ship, ragged, local, world, pivot, count: ship.count };
  });
  const group = new THREE.Group();
  group.add(...halves.map((p) => p.outer));
  const base = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), T.yaw), spin = new THREE.Quaternion();
  const drift = [V(-3.4, -1.3, 0.7), V(4.6, 1.7, -0.9)];
  const axes = [V(0.5, 0.2, 1).normalize(), V(-0.3, 0.4, -1).normalize()];
  function update(tau) {
    const age = tau - KILL_AT, dead = age >= 0, t = Math.max(0, age);
    for (const p of halves) {
      p.outer.visible = p.side === 0 || dead;
      p.ragged.visible = dead;
      p.ship.engines.visible = !dead && p.side === 0;
      p.ship.windows.visible = !dead;
      p.outer.quaternion.copy(base).multiply(spin.setFromAxisAngle(axes[p.side], (p.side ? 0.1 : -0.13) * t));
      p.outer.position.copy(p.pivot).applyQuaternion(base).add(T.p).addScaledVector(drift[p.side].clone().applyQuaternion(base), t);
      p.outer.updateMatrixWorld(true);
      p.world.forEach((plane, i) => {
        if (dead) plane.copy(p.local[i]).applyMatrix4(p.content.matrixWorld);
        else plane.set(V(0, 1, 0), 1e6);      // whole until it dies
      });
    }
  }
  return { group, update, count: halves[0].count };
}

// a one-seat fighter; `fine` adds the close-up fittings used on the hero
function fighterParts(kind, fine) {
  const pal = palette(kind), enemy = kind === 'enemy';
  const r = rng(enemy ? 61 : 60);
  const body = [[-2.6, 0.9, 0.7, 0.2], [-1.4, 1.15, 0.85, 0.28], [0.4, 0.85, 0.65, 0.2], [2.2, 0.4, 0.34, 0.1], [3.4, 0.08, 0.08, 0.02]];
  const parts = [paint(loft(body, -2.6, 3.4), pal.light)];
  const wing = (s) => {
    const sweep = enemy ? 1.5 : -1.5;
    const pts = [[-1.9, 0.5], [0.5, 0.5], [-0.9 + sweep, 2.7], [-1.7 + sweep, 2.7]];
    const tris = [];
    const P = ([x, z], y) => [x, y, s * z];
    const quad = (a, b, c, d) => tris.push(...a, ...b, ...c, ...a, ...c, ...d);
    quad(P(pts[0], 0.07), P(pts[1], 0.07), P(pts[2], 0.03), P(pts[3], 0.03));
    quad(P(pts[3], -0.03), P(pts[2], -0.03), P(pts[1], -0.07), P(pts[0], -0.07));
    for (let i = 0; i < 4; i++) { const a = pts[i], b = pts[(i + 1) % 4]; const ya = i === 0 || i === 3 ? 0.07 : 0.03; quad(P(a, ya), P(b, ya), P(b, -ya), P(a, -ya)); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
    g.computeVertexNormals();
    return paint(g, pal.hull);
  };
  for (const s of [1, -1]) {
    parts.push(wing(s));
    const tip = enemy ? 0.4 : -2.5;
    parts.push(
      part(chamferBox(1.7, 0.22, 0.24, 0.06), pal.dark, [tip, 0, s * 2.7]),
      part(cyl(0.045, 0.06, 1.5, 8), pal.dark, [tip + 1.4, 0, s * 2.7], [0, 0, Math.PI / 2]),
      part(chamferBox(2.0, 0.5, 0.48, 0.14), pal.hull, [-1.7, -0.05, s * 0.82]),
      part(cyl(0.2, 0.28, 0.5, 14, true), pal.dark, [-2.9, -0.05, s * 0.82], [0, 0, Math.PI / 2]),
      part(torus(0.24, 0.035, 5, 16), pal.light, [-2.72, -0.05, s * 0.82], [0, Math.PI / 2, 0]),
      part(box(0.9, 0.7, 0.06), pal.accent, [-2.1, 0.62, s * 0.4], [s * 0.35, 0, 0.35]),
      part(box(0.8, 0.16, 0.05), pal.accent, [-0.9, 0.09, s * 1.4], [0, s * (enemy ? -0.9 : 0.9), 0]),
    );
    if (fine) {
      for (const [z, x] of [[1.25, -0.9], [1.75, -1.2]]) {
        parts.push(part(cyl(0.07, 0.07, 1.3, 10), pal.light, [x, -0.2, s * z], [0, 0, Math.PI / 2]), part(cyl(0.001, 0.07, 0.25, 10), pal.accent, [x + 0.77, -0.2, s * z], [0, 0, -Math.PI / 2]), part(box(0.5, 0.14, 0.04), pal.dark, [x - 0.1, -0.1, s * z]));
        for (let f = 0; f < 4; f++) parts.push(part(box(0.18, 0.012, 0.22), pal.dark, [x - 0.58, -0.2, s * z], [f * Math.PI / 4, 0, 0]));
      }
      for (let i = 0; i < 30; i++) parts.push(part(chamferBox(0.08 + r() * 0.3, 0.03 + r() * 0.05, 0.05 + r() * 0.18, 0.012), r() < 0.3 ? pal.dark : pal.hull, [-2.3 + r() * 2.6, 0.38 + (r() - 0.7) * 0.08, s * r() * 0.42]));
      for (let i = 0; i < 7; i++) parts.push(part(cyl(0.02, 0.02, 1.4 + r(), 6), pal.dark, [-1.2 + r() * 0.6, -0.34 - r() * 0.08, s * r() * 0.4], [0, 0, Math.PI / 2]));
    }
  }
  // canopy frame and cockpit
  parts.push(part(sphere(0.36, 20, 12), new THREE.Color(0.012, 0.02, 0.035), [0, 0, 0]).scale(2.1, 0.7, 0.85).translate(0.75, 0.3, 0));
  for (const x of [0.35, 0.85, 1.3]) parts.push(part(torus(0.3 - (x - 0.35) * 0.1, 0.022, 4, 20, Math.PI), pal.hull, [x, 0.3, 0], [0, Math.PI / 2, 0]));
  parts.push(part(box(0.5, 0.18, 0.5), pal.dark, [-2.55, 0.1, 0]), part(cyl(0.03, 0.03, 1.1, 6), pal.dark, [3.6, -0.06, 0], [0, 0, Math.PI / 2]));
  return merge(parts);
}

export function buildFleet() {
  const group = new THREE.Group();
  let count = 0;
  const palF = palette('friend'), palE = palette('enemy');
  const MF = materials(palF, 1.3), ME = materials(palE, 1.4);

  const variants = {
    friend: [[11, 62], [12, 76], [13, 92]].map(([s, L]) => ({ ...warship(s, L, 'friend', MF, palF), L })),
    enemy: [[21, 72], [22, 96], [23, 124]].map(([s, L]) => ({ ...warship(s, L, 'enemy', ME, palE), L })),
  };
  const places = [
    ['friend', 0, [-120, 45, -140], 0.06], ['friend', 1, [192, -34, -218], -0.12], ['friend', 0, [-325, 22, -58], 0.1],
    ['friend', 2, [150, 72, -420], -0.2], ['friend', 1, [-82, -22, -520], 0.15], ['friend', 0, [150, 20, 60], 0.05],
    ['enemy', 1, [322, 40, -515], Math.PI - 0.5], ['enemy', 2, [-420, 62, -600], 0.55], ['enemy', 2, [62, -48, -800], 1.5],
    ['enemy', 0, [-520, -8, 150], 0.1], ['enemy', 1, [420, 92, 62], Math.PI + 0.15],
  ];
  for (const [kind, i, p, yaw] of places) {
    const v = variants[kind][i];
    const s = v.group.clone();
    s.position.set(...p);
    s.rotation.y = yaw;
    group.add(s);
    count += v.count;
  }

  // ---------- the flagship's own targets, close enough to read; one of them dies ----------
  for (const [key, i] of [['T1', 1], ['T3', 0]]) {
    const T = TARGETS[key], v = variants.enemy[i], s = v.group.clone();
    s.position.copy(T.p);
    s.rotation.y = T.yaw;
    group.add(s);
    count += v.count;
  }
  const doomed = breaking(TARGETS.K, palE);
  group.add(doomed.group);
  count += doomed.count;

  // ---------- escorts screening the shooter ----------
  // placed off the camera's own path, so each one slides into frame as the ride home passes it and drops away
  const heading = HIT.clone().sub(GUN).normalize();
  const escorts = [[1, 33.35, 44, -17], [0, 33.8, -40, 13], [2, 34.1, 52, 30]].map(([i, t, across, above]) => {
    const c = cameraAt(t);
    const fwd = c.aim.clone().sub(c.pos).normalize(), right = fwd.clone().cross(V(0, 1, 0)).normalize(), up = right.clone().cross(fwd).normalize();
    const base = c.pos.clone().addScaledVector(right, across).addScaledVector(up, above);
    const ship = variants.enemy[i].group.clone();
    ship.rotation.order = 'YZX';
    ship.rotation.set(0, Math.atan2(-heading.z, heading.x), Math.asin(heading.y));
    group.add(ship);
    count += variants.enemy[i].count;
    return { ship, base, tau: battleTime(t) };
  });

  // ---------- fighters ----------
  const wings = ['friend', 'enemy'].map((kind) => {
    const pal = kind === 'friend' ? palF : palE;
    const mesh = new THREE.InstancedMesh(fighterParts(kind, false), hullMaterial({ accent: pal.accent, panel: 0.3, side: THREE.DoubleSide }), NF);
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    const flame = new THREE.InstancedMesh(paint(new THREE.BoxGeometry(1, 0.16, 0.16), 1), new THREE.MeshBasicMaterial({
      color: kind === 'friend' ? new THREE.Color(0.8, 2.4, 6) : new THREE.Color(6, 1.5, 0.4),
      transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false,
    }), NF);
    flame.frustumCulled = false;
    group.add(mesh, flame);
    return { mesh, flame, paths: fighterPaths(kind) };
  });

  // ---------- the fighter caught in the moment of its death ----------
  const caught = new THREE.Group();
  {
    const mat = hullMaterial({ accent: palF.accent, panel: 0.28, side: THREE.DoubleSide, damage: [{ c: [-1.4, 0.2, -2.0], r: 1.5, t: 10.9 }], hot: true });
    const g = fighterParts('friend', true);
    g.setAttribute('aHot', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count), 1));
    const body = new THREE.Mesh(g, mat);
    body.castShadow = body.receiveShadow = true;
    caught.add(body);
    // pilot's helmet under the canopy glass is implied by a small lamp; fragments bursting from the hit wing
    const r = rng(4141);
    const bits = Array.from({ length: 70 }, () => {
      const t = tornPlate(r, 0.08 + r() * r() * 0.4, 0.025, 0.9);
      paint(t, r() < 0.3 ? palF.dark : palF.hull);
      const m = new THREE.Mesh(t, mat);
      m.castShadow = true;
      const dir = V(r() - 0.75, r() - 0.4, -r()).normalize();
      const v = dir.multiplyScalar(0.6 + r() * r() * 5);
      const axis = V(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
      caught.add(m);
      return { m, v, axis, spin: (r() - 0.5) * 5, p0: V(-1.4 + (r() - 0.5), (r() - 0.5) * 0.3, -1.7 + (r() - 0.5)) };
    });
    caught.userData.bits = bits;
  }
  caught.scale.setScalar(1.7);
  group.add(caught);

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), p2 = new THREE.Vector3(), X = V(1, 0, 0);
  function update(tau, camera) {
    doomed.update(tau);
    for (const e of escorts) e.ship.position.copy(e.base).addScaledVector(heading, (tau - e.tau) * 14);
    for (const w of wings) {
      w.paths.forEach((path, i) => {
        fighterAt(path, tau, p);
        fighterAt(path, tau + 0.05, p2).sub(p).normalize();
        q.setFromUnitVectors(X, p2);
        s.setScalar(1);
        w.mesh.setMatrixAt(i, m.compose(p, q, s));
        p.addScaledVector(p2, -4.1);
        s.set(2.4, 1, 1);
        w.flame.setMatrixAt(i, m.compose(p, q, s));
      });
      w.mesh.instanceMatrix.needsUpdate = w.flame.instanceMatrix.needsUpdate = true;
    }
    const a = tau - 10.9;
    caught.position.set(33, 11, 46).addScaledVector(V(34, -2, -6), a < 0 ? a : a * 0.1);
    caught.rotation.set(0.15 + Math.max(0, a) * 1.2, -0.1 - Math.max(0, a) * 0.5, -0.22 + Math.max(0, a) * 0.8);
    for (const bit of caught.userData.bits) {
      bit.m.visible = a > 0;
      bit.m.position.copy(bit.p0).addScaledVector(bit.v, Math.max(0, a));
      bit.m.quaternion.setFromAxisAngle(bit.axis, bit.spin * Math.max(0, a));
    }
  }

  return { group, update, count };
}
