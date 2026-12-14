// Where the fighter squadrons fly. Plain arithmetic, so tools/fighter-clear.mjs checks the very paths the film uses.
import * as THREE from 'three';
import { rng } from '../gfx/noise.js';

export const NF = 45;     // per side, flying in squadrons of five

// Squadrons that would cross the flagship's wreck bank away before the shot lands, so none ever has to be
// switched off. Offsets found by tools/fighter-clear.mjs, keyed by side and squadron number.
export const AWAY = {
  friend0: [-38, -12, -19], friend1: [-1, 11, -17], friend2: [7, 41, -15], friend6: [-32, -47, -37],
  enemy6: [-16, -8, -27], enemy8: [9, 19, -34],
};
// how far through that turn the battle clock is
export const turned = (tau) => THREE.MathUtils.smoothstep(tau, 6, 9.8);

export function fighterPaths(kind, offsets = AWAY) {
  const r = rng(kind === 'friend' ? 7 : 8);
  return Array.from({ length: NF }, (_, i) => {
    const sq = rng(300 + Math.floor(i / 5) + (kind === 'enemy' ? 50 : 0)), v = new THREE.Vector3();
    const away = offsets[`${kind}${Math.floor(i / 5)}`];
    return {
      c: v.clone().set((sq() - 0.5) * 280, (sq() - 0.4) * 90, (sq() - 0.5) * 300),
      rx: 70 + sq() * 130, ry: 8 + sq() * 30, rz: 60 + sq() * 120,
      w: (0.16 + sq() * 0.22) * (sq() < 0.5 ? 1 : -1), w2: 0.3 + sq() * 0.4,
      ph: sq() * 6.28 + (i % 5) * 0.07, off: v.clone().set((r() - 0.5) * 14, (r() - 0.5) * 8, (r() - 0.5) * 14),
      away: away ? v.clone().fromArray(away) : null,
    };
  });
}

export function fighterAt(p, tau, out) {
  out.set(
    p.c.x + p.off.x + Math.cos(p.w * tau + p.ph) * p.rx,
    p.c.y + p.off.y + Math.sin(p.w2 * tau + p.ph) * p.ry,
    p.c.z + p.off.z + Math.sin(p.w * tau + p.ph) * p.rz,
  );
  if (p.away) out.addScaledVector(p.away, turned(tau));
  return out;
}
