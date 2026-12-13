import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const up = V(0, 1, 0), forward = V(0, 0, -1);
const smooth = (a, b, t) => THREE.MathUtils.smoothstep(t, a, b);
const hit = 7.85, splash = 9.6, g = 1.8;
const z = t => -380 * (t - 5);
const { sin, cos } = Math;

// Cubic Hermite segments share tangents in seconds, including on unequal spans.
function at(keys, t) {
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1][0] < t) ++i;
  const a = keys[Math.max(0, i - 1)], b = keys[i], c = keys[i + 1];
  const d = keys[Math.min(keys.length - 1, i + 2)];
  const dt = c[0] - b[0];
  const s = THREE.MathUtils.clamp((t - b[0]) / dt, 0, 1);
  return b.slice(1).map((p, j) => {
    const k = j + 1, q = c[k];
    const m = (q - a[k]) * dt / (c[0] - a[0]);
    const n = (d[k] - p) * dt / (d[0] - b[0]);
    return p + (q - p) * s*s * (3 - 2*s) + s*(1-s) * ((1-s)*m - s*n);
  });
}

function heroPos(t) {
  const s = t - 5;
  return V(18 * sin(2.24*s - 0.51) + 4 * sin(1.4*s),
    200 + 6 * cos(1.81*s - 0.32) - 4 * sin(2.95*s), z(t));
}

function pursuerPos(t) {
  const s = t - 5;
  return V(-17 + 13*sin(2.2*s - 0.83) + 7*(1 - smooth(5.75, 6.82, t))
      - 16*smooth(8.65, 9.65, t),
    201 + 11*sin(1.95*s - 0.94) + 6*(smooth(6.5, 7.23, t) - smooth(7.42, 8.2, t))
      - 64*(smooth(8.12, 9.57, t)-smooth(9.83, 11.44, t)),
    z(t) + 72 + 13*cos(1.34*s - 0.5) - 23*(1-smooth(5.8, 7.4, t)));
}

// Match both position and velocity across the hit. The Hollow dives under
// power before the strike, then follows a low-gravity ballistic arc, coasting
// at ~409 m/s along -Z. It intersects the molten lake at (80, 0, -1748).
const intercept = V(24, 164, z(hit) + 50);
const flight = splash - hit;
const drift = V((80 - intercept.x) / flight,
  -intercept.y / flight + 0.5*g*flight, -380 - 50 / flight);
const diveLength = 0.88;
function divingPos(t) {
  const dt = t - hit;
  if (dt >= 0) {
    const p = intercept.clone().addScaledVector(drift, dt);
    p.y -= 0.5*g*dt*dt;
    return p;
  }
  const u = Math.max(0, 1 + dt / diveLength);
  const dist = 0.5 * diveLength * (u*u - 1);
  const track = 1 - smooth(5.95, hit - diveLength, t);
  return V(intercept.x + drift.x*dist + track*(13 + 25*sin(1.52*(t-5))),
    intercept.y + drift.y*dist + track*(-13 + 5*cos(2.2*(t-5))),
    z(t) + 50 + (drift.z + 380)*dist - track*16);
}

// Attitude follows the leading tangent, with independent yaw/pitch trim.
// No coordinated rolls in vacuum. Only the wounded pursuer loses roll control.
function attitude(route, t, yaw = 0, pitch = 0) {
  const dir = route(t + 0.025).sub(route(t - 0.025)).normalize();
  return new THREE.Quaternion().setFromUnitVectors(forward, dir)
    .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0)));
}
const tumbleAxis = V(-0.55, 0.38, 0.74).normalize();

// Camera truck relative to the Warden, vertical FOV, hero centre in the
// 4:5 gate (top-left origin), roll. One continuous pass from engines to nose.
const lens = [
  [5.00,   9,  -8, 161, 53, .49, .39, -0.065],
  [5.52,   4,  -8, 140, 58, .53, .40, -0.046],
  [6.08,   6, -25,  75, 62, .48, .43,  0.012],
  [6.48,  27, -18,  20, 57, .46, .43,  0.065],
  [6.88,  32,  -4, -11, 55, .52, .41,  0.075],
  [7.35,  12,   5, -40, 51, .52, .40,  0.020],
  [7.85,   8,  11, -68, 54, .57, .31, -0.030],
  [8.48, -22,  46, -82, 59, .64, .24, -0.085],
  [9.15, -10,  64, -73, 63, .67, .23, -0.075],
  [9.60,   1,  79, -63, 62, .69, .24, -0.048],
  [9.98,  -6,  32, -66, 55, .68, .28, -0.020],
  [10.45, -6,   7, -44, 51, .65, .35,  0.024],
  [11.00, 11,   6, -29, 52, .51, .43,  0.050]
];
function trackCamera(t, subject) {
  const [dx, dy, dz, fov, u, v, roll] = at(lens, t);
  const pos = subject.clone().add(V(dx, dy, dz));
  const focus = pos.distanceTo(subject);
  const scale = Math.tan(THREE.MathUtils.degToRad(fov * 0.5));
  const ray = V((2*u-1)*.8*scale, (1-2*v)*scale, -1).normalize();
  const orientation = new THREE.Quaternion()
    .setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, subject, up))
    .multiply(new THREE.Quaternion().setFromAxisAngle(forward, roll))
    .multiply(new THREE.Quaternion().setFromUnitVectors(ray, forward));
  const target = pos.clone().addScaledVector(forward.clone().applyQuaternion(orientation), focus);
  return {pos, target, up: up.clone().applyQuaternion(orientation), fov, focus};
}

export function volcano(t) {
  const s = t - 5, age = Math.max(0, t - hit);
  const hero = {
    pos: heroPos(t), quat: attitude(heroPos, t, 0.09*sin(2.24*s - 0.51), -0.025*cos(1.81*s)),
    throttle: 0.48 + 0.14*cos(3*s) + 0.33*smooth(9.8, 10.6, t), wings: 0.18
  };
  const enemyA = t > splash ? null : {
    pos: divingPos(t), quat: attitude(divingPos, Math.min(t, hit))
      .multiply(new THREE.Quaternion().setFromAxisAngle(tumbleAxis, age*5.45)),
    throttle: (0.41 + 0.43*smooth(6.85, 7.42, t))*(1-smooth(hit, hit+0.13, t)),
    wings: 0.1, damage: smooth(hit, hit+0.21, t)
  };
  const enemyB = {
    pos: pursuerPos(t), quat: attitude(pursuerPos, t, -0.095, 0.03*cos(2*s)),
    throttle: 0.52 + 0.16*sin(3.15*s), wings: 0.14
  };
  const camera = trackCamera(t, hero.pos);
  return {hero, enemyA, enemyB, camera, exposure: 1, altitude: camera.pos.y};
}
