// The 45 s edit: film time -> battle clock, and the camera.
import * as THREE from 'three';

export const DURATION = 45;
export const T_FIRE = 7.5;   // battle clock: the dead frigate fires
export const T_HIT = 10.0;   // battle clock: the slug strikes
export const T_FREEZE = 11.4;
export const GUN = new THREE.Vector3(-250, -50, 500);
export const HIT = new THREE.Vector3(6, 3, 14);

export const SHOTS = [
  { t0: 0, t1: 7, name: 'The engagement' },
  { t0: 7, t1: 14, name: 'The kill, then freeze' },
  { t0: 14, t1: 21, name: 'Inside the instant' },
  { t0: 21, t1: 28, name: 'Around the wreck' },
  { t0: 28, t1: 36, name: 'Rewind to the shooter' },
  { t0: 36, t1: 45, name: 'Release' },
];

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };

export function battleTime(t) {
  if (t <= T_HIT) return t;
  if (t < 12.6) {                      // time grinds to a halt
    const u = (t - T_HIT) / 2.6, u2 = u * u, u3 = u2 * u;
    return T_HIT + (u3 - 2 * u2 + u) * 2.6 + (-2 * u3 + 3 * u2) * (T_FREEZE - T_HIT);
  }
  if (t < 28) return T_FREEZE;
  if (t < 36) {                        // backwards: reassembly first, then chase the slug home
    const u = (t - 28) / 8;
    if (u < 0.38) return T_FREEZE - (T_FREEZE - T_HIT) * Math.pow(u / 0.38, 1.7);
    if (u < 0.92) return T_HIT - (T_HIT - T_FIRE) * smooth((u - 0.38) / 0.54);
    return T_FIRE - 0.2 * smooth((u - 0.92) / 0.08);
  }
  return T_FIRE - 0.2 + Math.max(0, t - 36.4);
}

export function clockState(t) {
  if (t <= T_HIT) return 'LIVE';
  if (t < 12.6) return 'SLOWING';
  if (t < 28) return 'FROZEN';
  if (t < 36) return 'REWINDING';
  return t < 36.4 ? 'FROZEN' : 'LIVE';
}

// Hermite spline through keys [time, x, y, z]
function track(keys, t) {
  const n = keys.length;
  if (t <= keys[0][0]) return new THREE.Vector3(...keys[0].slice(1));
  if (t >= keys[n - 1][0]) return new THREE.Vector3(...keys[n - 1].slice(1));
  let i = 0;
  while (t > keys[i + 1][0]) i++;
  const a = keys[i], b = keys[i + 1], h = b[0] - a[0], u = (t - a[0]) / h, u2 = u * u, u3 = u2 * u;
  const out = [];
  for (let k = 1; k <= 3; k++) {
    const m = (j) => (j <= 0 || j >= n - 1 ? 0 : (keys[j + 1][k] - keys[j - 1][k]) / (keys[j + 1][0] - keys[j - 1][0]));
    out.push((2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * h * m(i) + (-2 * u3 + 3 * u2) * b[k] + (u3 - u2) * h * m(i + 1));
  }
  return new THREE.Vector3(...out);
}
const track1 = (keys, t) => track(keys.map(([a, b]) => [a, b, 0, 0]), t).x;

const OPEN_POS = [[0, 275, 86, 372], [7, 182, 52, 256]];
const OPEN_AIM = [[0, -12, 0, -22], [7, 2, 2, 0]];

const POS = [
  [7, 112, 26, 128], [10, 84, 18, 104], [12.6, 70, 15, 92], [14, 63, 12, 84], [16.5, 38, 3, 55],
  [19, 16, -4, 29], [21, 5, -3, 15], [22.6, -30, 3, 46], [24, -52, 36, 84], [25.3, -14, 31, 98],
  [26.6, 25, 11, 80], [28, 56, 20, 74], [31, 80, 30, 86],
];
const AIM = [
  [7, 8, 2, 4], [12.6, 8, 3, 8], [14, 6, 4, 6], [16.5, -6, 2, 1], [19, -17, 1, -3],
  [21, -15, 1, -7], [22.6, -15, 4, 0], [24, 2, 3, 4], [25.3, 10, 6, 16], [26.6, 29, 10, 44],
  [28, -4, 2, 28], [31, -2, 3, 18],
];
// capital ship frame: x = toward the target, y = up, z = to its side
const DIR = HIT.clone().sub(GUN).normalize();
const SIDE = DIR.clone().cross(new THREE.Vector3(0, 1, 0)).normalize();
const TOP = SIDE.clone().cross(DIR).normalize();
const c = (x, y, z) => GUN.clone().addScaledVector(DIR, x).addScaledVector(TOP, y).addScaledVector(SIDE, z).toArray();

// the ride home: swing in behind the slug, then swing round to face the ship that fired it
const RIDE = 30.4;
const turn = (a, b, w) => a.clone().applyQuaternion(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(a, b), w));
const reach = (p, a) => { const d = a.clone().sub(p); return { len: d.length(), dir: d.normalize() }; };

export const CUT = 38.4;     // from the shooter to its target
const REVEAL_POS = [[36, ...c(24, 13, -38)], [36.8, ...c(34, 24, -68)], [37.6, ...c(-26, 66, -165)], [38.4, ...c(-96, 82, -216)]];
const REVEAL_AIM = [[36, ...c(-26, -2, 0)], [36.8, ...c(-40, -2, 0)], [37.6, ...c(-100, 0, 0)], [38.4, ...c(-118, -4, 0)]];
const KILL_POS = [[38.4, 22, 26, 128], [39.4, 48, 30, 156], [42, 140, 58, 268], [45, 262, 104, 402]];
const KILL_AIM = [[38.4, -14, -2, 36], [39.4, 2, 3, 8], [42, 2, 2, 0], [45, 0, -4, 0]];
const FOV = [[7, 40], [12.6, 40], [16.5, 46], [19, 54], [21, 58], [24, 46], [28, 44], [31, 44], [33.5, 54], [36, 46], [38.38, 44], [38.4, 44], [41, 40], [45, 38]];
const ROLL = [[7, 0], [14, 0], [19, 0.13], [21.5, 0.2], [24.5, -0.07], [28, 0], [31, 0], [33.5, 0.24], [36, 0], [45, 0]];

// lens opening (world units): shallow focus when the camera is among the debris
const APERTURE = [[0, 0], [7, 0], [9, 0.22], [13, 0.22], [15.5, 0.035], [19, 0.03], [21.5, 0.03], [24, 0.05], [28, 0.05], [30.5, 0], [45, 0]];

const slugAt = (tau) => GUN.clone().lerp(HIT, clamp01((tau - T_FIRE) / (T_HIT - T_FIRE)));
const back = GUN.clone().sub(HIT).normalize();           // from the wound toward the shooter
const side = back.clone().cross(new THREE.Vector3(0, 1, 0)).normalize();   // sunlit side

export function cameraAt(t) {
  let pos, aim, fov, roll = 0;
  if (t < 7) {
    pos = track(OPEN_POS, t); aim = track(OPEN_AIM, t); fov = 34;
  } else if (t < RIDE) {
    pos = track(POS, t); aim = track(AIM, t); fov = track1(FOV, t); roll = track1(ROLL, t);
  } else if (t < 36) {
    const at = slugAt(battleTime(t));
    const chasePos = at.clone().addScaledVector(back, 19).addScaledVector(side, 11).add(new THREE.Vector3(0, 7, 0));
    const chaseAim = at.clone().addScaledVector(back, -14);
    const into = smooth((t - RIDE) / 2.6), out = smooth((t - 33.2) / 2.8);
    const from = track(POS, t), home = track(REVEAL_POS, 36);
    const a0 = reach(from, track(AIM, t)), a1 = reach(chasePos, chaseAim), a2 = reach(home, track(REVEAL_AIM, 36));
    pos = from.lerp(chasePos, into).lerp(home, out);
    // turn the view by angle, never by sliding the aim point, so the swing has a bounded speed
    const len = THREE.MathUtils.lerp(THREE.MathUtils.lerp(a0.len, a1.len, into), a2.len, out);
    aim = pos.clone().addScaledVector(turn(turn(a0.dir, a1.dir, into), a2.dir, out), len);
    fov = track1(FOV, t); roll = track1(ROLL, t);
  } else if (t < CUT) {
    pos = track(REVEAL_POS, t); aim = track(REVEAL_AIM, t); fov = track1(FOV, t);
  } else {
    pos = track(KILL_POS, t); aim = track(KILL_AIM, t); fov = track1(FOV, t);
  }

  // shake only while time is moving
  const tau = battleTime(t);
  let amp = 0;
  if (t > T_HIT && t < 12.6) amp = 0.8 * Math.exp(-(tau - T_HIT) * 3.2);
  if (t > 36.4) {
    for (const [at, a] of [[T_FIRE, 0.7], [T_HIT, 0.9], [13.3, 1.4], [13.9, 2.2]]) if (tau > at) amp += a * Math.exp(-(tau - at) * 3.5);
  }
  if (amp > 0.001) pos.add(new THREE.Vector3(Math.sin(tau * 83), Math.sin(tau * 97 + 2), Math.sin(tau * 71 + 4)).multiplyScalar(amp));
  // the shooter and its escorts are dark hulls against dark space: open up for them
  // (open for the escorts, ease off past the bright charge, open again for the broadside)
  const exposure = t >= 32.6 && t < CUT ? 1 + 0.4 * smooth((t - 32.6) / 0.9) - 0.35 * smooth((t - 34.2) / 0.6) + 0.3 * smooth((t - 35.2) / 0.8) : 1;
  return { pos, aim, fov, roll, aperture: track1(APERTURE, t), exposure };
}

let samples;
export function cameraKeepOut(p) {
  if (!samples) {
    samples = [];
    for (let t = 0; t <= DURATION; t += 0.1) samples.push(cameraAt(t).pos);
  }
  let best = Infinity;
  for (const s of samples) best = Math.min(best, s.distanceToSquared(p));
  return Math.sqrt(best);
}
