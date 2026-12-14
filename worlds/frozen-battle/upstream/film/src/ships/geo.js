// Geometry building blocks. Everything is non-indexed, flat shaded, with a vertex colour per part.
import * as THREE from 'three';
import { mergeGeometries } from '../../vendor/BufferGeometryUtils.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function fromTris(tris) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
  g.computeVertexNormals();
  return g;
}

function plain(g) {
  const n = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k);
  if (!n.attributes.normal) n.computeVertexNormals();
  n.clearGroups();
  return n;
}

export function paint(g, c) {
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  const col = typeof c === 'number' ? { r: c, g: c, b: c } : c;
  for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

// part(geometry, tone, position, rotation)
export function part(g, tone = 1, p = [0, 0, 0], r = [0, 0, 0]) {
  const n = plain(g);
  if (r[0]) n.rotateX(r[0]);
  if (r[1]) n.rotateY(r[1]);
  if (r[2]) n.rotateZ(r[2]);
  n.translate(p[0], p[1], p[2]);
  return paint(n, tone);
}

export function merge(parts) {
  return mergeGeometries(parts, false);
}

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (r0, r1, h, seg = 10, open = false) => new THREE.CylinderGeometry(r0, r1, h, seg, 1, open);
export const torus = (R, r, a = 6, b = 20, arc) => new THREE.TorusGeometry(R, r, a, b, arc);
export const sphere = (r, a = 12, b = 8, p0, p1, t0, t1) => new THREE.SphereGeometry(r, a, b, p0, p1, t0, t1);
export const lathe = (pts, seg = 20) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
export const tube = (points, r, seg = 12, rad = 5) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => V(...p))), seg, r, rad, false);

// convex solid centred on the origin: every triangle is wound to face outward
function outward(tris) {
  const a = V(), b = V(), c = V(), n = V(), m = V();
  for (let i = 0; i < tris.length; i += 9) {
    a.fromArray(tris, i); b.fromArray(tris, i + 3); c.fromArray(tris, i + 6);
    n.subVectors(b, a).cross(m.subVectors(c, a));
    if (n.dot(m.copy(a).add(b).add(c)) < 0) {
      for (let k = 0; k < 3; k++) { const t = tris[i + 3 + k]; tris[i + 3 + k] = tris[i + 6 + k]; tris[i + 6 + k] = t; }
    }
  }
  return tris;
}

// a faceted, tapering block: an eight-sided plan [x centre, length, width, chamfer] at height y0, another at y1
export function prismRing([x, len, wid, ch], y) {
  const a = len / 2, b = wid / 2, c = Math.min(ch, a * 0.9, b * 0.9);
  return [[x + a, y, b - c], [x + a - c, y, b], [x - a + c, y, b], [x - a, y, b - c], [x - a, y, -(b - c)], [x - a + c, y, -b], [x + a - c, y, -b], [x + a, y, -(b - c)]];
}

export function prism(y0, bottom, y1, top) {
  const lo = prismRing(bottom, y0), hi = prismRing(top, y1);
  const mid = [(bottom[0] + top[0]) / 2, (y0 + y1) / 2, 0];
  const t = [];
  const tri = (a, b, c) => { for (const p of [a, b, c]) t.push(p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]); };
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    tri(lo[i], lo[j], hi[j]); tri(lo[i], hi[j], hi[i]);
    tri([top[0], y1, 0], hi[i], hi[j]); tri([bottom[0], y0, 0], lo[j], lo[i]);
  }
  const g = fromTris(outward(t));
  g.translate(...mid);
  return g;
}

export function chamferBox(w, h, d, c) {
  c = Math.min(c, w * 0.45, h * 0.45, d * 0.45);
  const P = (sx, sy, sz, axis) => [
    sx * (w / 2 - (axis === 0 ? 0 : c)), sy * (h / 2 - (axis === 1 ? 0 : c)), sz * (d / 2 - (axis === 2 ? 0 : c)),
  ];
  const t = [];
  const quad = (a, b, cc, dd) => t.push(...a, ...b, ...cc, ...a, ...cc, ...dd);
  for (const s of [-1, 1]) {
    quad(P(s, -1, -1, 0), P(s, 1, -1, 0), P(s, 1, 1, 0), P(s, -1, 1, 0));
    quad(P(-1, s, -1, 1), P(1, s, -1, 1), P(1, s, 1, 1), P(-1, s, 1, 1));
    quad(P(-1, -1, s, 2), P(1, -1, s, 2), P(1, 1, s, 2), P(-1, 1, s, 2));
  }
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) {
      quad(P(a, b, -1, 0), P(a, b, -1, 1), P(a, b, 1, 1), P(a, b, 1, 0));
      quad(P(a, -1, b, 0), P(a, -1, b, 2), P(a, 1, b, 2), P(a, 1, b, 0));
      quad(P(-1, a, b, 1), P(-1, a, b, 2), P(1, a, b, 2), P(1, a, b, 1));
      for (const cz of [-1, 1]) t.push(...P(a, b, cz, 0), ...P(a, b, cz, 1), ...P(a, b, cz, 2));
    }
  }
  return fromTris(outward(t));
}

// ---------- lofted hulls ----------
// stations: [x, width, height, chamfer, yOffset]. Cross-section points run [y, z].
export function crossSection(stations, x) {
  let i = 0;
  while (i < stations.length - 2 && x > stations[i + 1][0]) i++;
  const A = stations[i], B = stations[i + 1];
  const u = Math.min(1, Math.max(0, (x - A[0]) / (B[0] - A[0] || 1)));
  const [w, h, c, y] = [1, 2, 3, 4].map((k) => (A[k] || 0) + ((B[k] || 0) - (A[k] || 0)) * u);
  const a = w / 2, b = h / 2;
  return {
    w, h, c, y,
    pts: [[b - c, a], [b, a - c], [b, -(a - c)], [b - c, -a], [-(b - c), -a], [-b, -(a - c)], [-b, a - c], [-(b - c), a]]
      .map(([py, pz]) => [py + y, pz]),
  };
}

export function stationXs(stations, x0, x1) {
  return [x0, ...stations.map((s) => s[0]).filter((x) => x > x0 + 1e-6 && x < x1 - 1e-6), x1];
}

// faces: which of the 8 sides to build (0 = upper +z chamfer, 1 = top, 3 = -z side, 5 = bottom, 7 = +z side)
export function loft(stations, x0, x1, { faces = [0, 1, 2, 3, 4, 5, 6, 7], cap0 = true, cap1 = true, tone = () => 1 } = {}) {
  const xs = stationXs(stations, x0, x1);
  const secs = xs.map((x) => crossSection(stations, x));
  const pos = [], col = [];
  const tri = (a, b, c, t) => {
    pos.push(...a, ...b, ...c);
    const k = typeof t === 'number' ? { r: t, g: t, b: t } : t;
    for (let i = 0; i < 3; i++) col.push(k.r, k.g, k.b);
  };
  for (let s = 0; s < xs.length - 1; s++) {
    for (const i of faces) {
      const j = (i + 1) % 8;
      const a0 = [xs[s], ...secs[s].pts[i]], a1 = [xs[s], ...secs[s].pts[j]];
      const b0 = [xs[s + 1], ...secs[s + 1].pts[i]], b1 = [xs[s + 1], ...secs[s + 1].pts[j]];
      const t = tone(i, s);
      tri(a0, b0, b1, t); tri(a0, b1, a1, t);
    }
  }
  const cap = (k, flip) => {
    const sec = secs[k], c = [xs[k], sec.y, 0];
    for (let i = 0; i < 8; i++) {
      const p = [xs[k], ...sec.pts[i]], q = [xs[k], ...sec.pts[(i + 1) % 8]];
      if (flip) tri(c, q, p, tone(i, 0)); else tri(c, p, q, tone(i, 0));
    }
  };
  if (cap0) cap(0, false);
  if (cap1) cap(xs.length - 1, true);
  const g = fromTris(pos);
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

// a point on side `face` of a lofted hull, with its outward normal and the along-hull tangent
export function surfacePoint(stations, face, x, v) {
  const at = (xx) => {
    const s = crossSection(stations, xx), p = s.pts[face], q = s.pts[(face + 1) % 8];
    return { s, p: V(xx, p[0] + (q[0] - p[0]) * v, p[1] + (q[1] - p[1]) * v), across: V(0, q[0] - p[0], q[1] - p[1]) };
  };
  const here = at(x), a = at(x - 0.05), b = at(x + 0.05);
  const t = b.p.clone().sub(a.p).normalize();
  const n = here.across.clone().cross(t).normalize();
  if (n.dot(here.p.clone().sub(V(x, here.s.y, 0))) < 0) n.negate();
  return { p: here.p, n, t, width: here.across.length() };
}

// irregular torn plate: a jagged polygon with thickness, slightly bent. Edge faces are marked hot.
export function tornPlate(r, size, thickness, bend = 0.25) {
  const n = 7 + Math.floor(r() * 8);
  const outline = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + (r() - 0.5) * 0.8) / n) * Math.PI * 2;
    const rad = size * (0.25 + r() * 0.55 + (r() < 0.2 ? 0.45 : 0));
    outline.push([Math.cos(a) * rad, Math.sin(a) * rad * (0.45 + r() * 0.2)]);
  }
  const bx = (r() - 0.5) * bend, bz = (r() - 0.5) * bend;
  const yAt = (x, z) => (x * x * bx + z * z * bz * 3) / size;
  const P = ([x, z], s) => [x, yAt(x, z) + (s * thickness) / 2, z];
  const pos = [], hot = [];
  const tri = (a, b, c, h) => { pos.push(...a, ...b, ...c); hot.push(h, h, h); };
  for (let i = 0; i < n; i++) {
    const a = outline[i], b = outline[(i + 1) % n];
    tri(P([0, 0], 1), P(b, 1), P(a, 1), 0);
    tri(P([0, 0], -1), P(a, -1), P(b, -1), 0);
    const h = r() < 0.55 ? 1 : 0;
    tri(P(a, 1), P(b, 1), P(b, -1), h);
    tri(P(a, 1), P(b, -1), P(a, -1), h);
  }
  const g = fromTris(pos);
  paint(g, 1);
  g.setAttribute('aHot', new THREE.Float32BufferAttribute(hot, 1));
  return g;
}
