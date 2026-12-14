// The flagship's fight before the killing shot: what it aims at, where its barrels end, when it fires,
// and the enemy ship that goes down to its guns. Plain data and arithmetic, shared by ships and effects.
import * as THREE from 'three';
import { rng } from './gfx/noise.js';
import { T_HIT, T_FREEZE } from './timeline.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export const KILL_AT = 4.6;     // battle clock: ship K breaks up under the flagship's fire
export const SHELL_SPEED = 340;

// K, T1 and T3 are placed where the camera sees them while the flagship is alive; eB and eC are the fleet's own
export const TARGETS = {
  K: { p: V(-13, 59, -324), yaw: Math.PI - 0.35, len: 80 },
  T1: { p: V(-366, 66, -166), yaw: 0.3, len: 96 },
  T3: { p: V(-238, -103, -30), yaw: Math.PI + 0.2, len: 72 },
  eB: { p: V(-420, 62, -600), yaw: 0.55, len: 124 },
  eC: { p: V(62, -48, -800), yaw: 1.5, len: 124 },
};
const axisOf = (t) => V(Math.cos(t.yaw), 0, -Math.sin(t.yaw));
const along = (key, u, up = 0, near = 0) => {
  const t = TARGETS[key];
  // `near` steps toward the flagship's side of the hull, so a burst is not buried inside it
  return t.p.clone().addScaledVector(axisOf(t), u).add(V(0, up, 0)).addScaledVector(t.p.clone().negate().normalize(), near);
};

// a turret's barrels hinge at (HINGE, RISE) in turret units and end at TIP
export const HINGE = 2.4, TIP = 8.3, RISE = 1.6;

export function aim(x, y, z, flip, key) {
  const t = TARGETS[key].p, dx = t.x - x, dy = t.y - y, dz = t.z - z;
  return {
    yaw: Math.atan2(-dz * flip, dx),
    pitch: THREE.MathUtils.clamp(Math.atan2(dy * flip, Math.hypot(dx, dz)), -0.03, 0.42),
  };
}

export function muzzles(x, y, z, s, flip, yaw, pitch, guns = 3) {
  const m = new THREE.Matrix4().makeRotationY(yaw);
  if (flip < 0) m.premultiply(new THREE.Matrix4().makeRotationX(Math.PI));
  m.setPosition(x, y, z);
  const reach = (TIP - HINGE) * s;
  return Array.from({ length: guns }, (_, i) => V(HINGE * s + reach * Math.cos(pitch), RISE * s + reach * Math.sin(pitch), (i - (guns - 1) / 2) * s).applyMatrix4(m));
}

// every main-gun salvo up to the moment the flagship is hit: three shells, one per barrel
export function salvos(guns) {
  const r = rng(6201), out = [];
  guns.forEach((g, n) => {
    const period = 1.0 + r() * 0.45;
    // spread the first rounds so the broadside is already running when the film opens
    for (let t = -3 + ((n * 0.618) % 1) * period; t < T_HIT; t += period + (r() - 0.5) * 0.25) {
      // the guns laid on K stop once it breaks up
      if (g.key === 'K' && t > KILL_AT + 0.3) break;
      const T = TARGETS[g.key];
      const spot = (r() - 0.5) * T.len * 0.7, up = (r() - 0.4) * 5;
      const shells = g.muzzles.map((s, i) => {
        const e = along(g.key, spot + (r() - 0.5) * 18, up + (r() - 0.5) * 7, T.len * 0.07);
        const t0 = t + i * 0.055;
        return { s, e, t0, hit: t0 + s.distanceTo(e) / SHELL_SPEED };
      });
      out.push({ t, size: g.s, key: g.key, shells });
    }
  });
  return out;
}

// short rapid bursts from the small guns, sweeping across the sky around the ship
const POINT_GUNS = [[-62, 11.5, 8], [-45, 24.5, 0], [-20, 10.5, -9], [-8, 11, 9], [14, 11, -8], [24, 9.5, 9], [48, 7, -7], [66, 5, 4], [-70, 11, -9], [36, -8, 8]];
export function pointDefence() {
  const r = rng(6302), shots = [];
  const look = { core: [6.5, 7.5, 9], glow: [0.3, 1.3, 4.5] };
  POINT_GUNS.forEach((p, n) => {
    const s = V(...p);
    for (let t = -1 + r() * 1.4; t < T_HIT - 0.1; t += 0.9 + r() * 1.1) {
      const from = V((r() - 0.5) * 2, (p[1] < 0 ? -1 : 1) * (0.15 + r() * 0.8), (r() < 0.5 ? -1 : 1) * (0.2 + r())).normalize();
      const sweep = V(r() - 0.5, (r() - 0.5) * 0.4, r() - 0.5).normalize().multiplyScalar(0.035);
      const range = 120 + r() * 150, rounds = 7 + Math.floor(r() * 7);
      for (let i = 0; i < rounds; i++) {
        const d = from.clone().addScaledVector(sweep, i).add(V((r() - 0.5) * 0.02, (r() - 0.5) * 0.02, (r() - 0.5) * 0.02)).normalize();
        const t0 = t + i * 0.06 + n * 0.001;
        if (t0 < T_HIT) shots.push({ s, e: s.clone().addScaledVector(d, range), t0, period: 1000, speed: 430, len: 6, width: 0.34, ...look });
      }
    }
  });
  return shots;
}

// the new ships shoot back, past the flagship at the rest of its fleet; K stops when it dies
export function returnFire() {
  const r = rng(6403), shots = [], spine = new THREE.Line3(), nearest = V(), wreck = V(0, 2, 4);
  const look = { core: [8.5, 5.2, 2.2], glow: [5.6, 0.7, 0.08] };
  const duels = [['K', [150, 72, -420]], ['K', [192, -34, -218]], ['T1', [-120, 45, -140]], ['T1', [150, 72, -420]], ['T3', [-325, 22, -58]], ['T3', [-120, 45, -140]]];
  for (const [key, to] of duels) {
    const until = key === 'K' ? KILL_AT - 0.1 : 1e6;
    for (let t = -2 + r() * 2; t < Math.min(until, 18); t += 1.5 + r() * 1.3) {
      const s = along(key, (r() - 0.5) * TARGETS[key].len * 0.5, 3 + r() * 3);
      const e = V(...to).add(V((r() - 0.5) * 50, (r() - 0.5) * 20, (r() - 0.5) * 40));
      for (let j = 0; j < 3; j++) {
        const shot = { s, e, t0: t + j * 0.17, period: 1000, speed: 330, len: 15, width: 1.15, ...look };
        // none may hang near the wreck while time is stopped
        const d = (T_FREEZE - shot.t0) * shot.speed, L = s.distanceTo(e);
        if (d > 0 && d - shot.len < L) {
          spine.set(s.clone().lerp(e, Math.max(0, d - shot.len) / L), s.clone().lerp(e, Math.min(1, d / L)));
          if (spine.closestPointToPoint(wreck, true, nearest).distanceTo(wreck) < 80) continue;
        }
        shots.push(shot);
      }
    }
  }
  return shots;
}

// fires the flagship's shells leave on enemy hulls, then the death of K
const hitFire = (key, u, t, R) => ({ c: along(key, u, 2, TARGETS[key].len * 0.09).toArray(), t, R, trails: 6, fade: 0.45, life: 9 });
const kill = (u, up, dt, R, extra = {}) => ({ c: along('K', u, up, 4).toArray(), t: KILL_AT + dt, R, broad: 1, life: 10, ...extra });
export const GUNNERY_FIRES = [
  hitFire('K', 18, 1.5, 5), hitFire('K', -22, 2.6, 6.5), hitFire('K', 4, 3.5, 8), hitFire('K', -8, 4.1, 9),
  hitFire('T1', 22, 2.2, 7), hitFire('T1', -14, 5.3, 9), hitFire('T1', 30, 8.1, 8),
  hitFire('T3', -12, 3.0, 6), hitFire('T3', 18, 6.6, 8), hitFire('T3', 2, 9.2, 7),
  hitFire('eB', 20, 4.4, 12), hitFire('eB', -30, 7.7, 13), hitFire('eC', 8, 6.0, 12),
  kill(0, 0, 0, 30, { core: 1, trails: 44, fade: 0.34 }),
  kill(20, 5, 0.22, 17, { trails: 18, fade: 0.4 }), kill(-24, -3, 0.5, 15, { trails: 18, fade: 0.4 }),
  kill(6, 8, 1.1, 20, { fade: 0.4 }),
  // still burning when time stops
  kill(-14, 0, 2.6, 12, { fade: 0.3, life: 11 }), kill(26, 2, 4.2, 9, { fade: 0.3, life: 11 }),
];
