// Covers lofted hulls with layered armour plates and thousands of kit parts, then instances them.
import * as THREE from 'three';
import { rng } from '../gfx/noise.js';
import { greebleKit } from './kit.js';
import { chamferBox, paint, part, box, prismRing, surfacePoint, V } from './geo.js';

let plateGeos;
function plates() {
  plateGeos ||= [paint(chamferBox(1, 1, 1, 0.09), 1), paint(chamferBox(1, 1, 1, 0.22), 1)];
  return plateGeos;
}

export function palette(kind) {
  const C = (r, g, b) => new THREE.Color(r, g, b);
  return kind === 'enemy'
    ? { hull: C(0.17, 0.16, 0.165), light: C(0.3, 0.27, 0.255), dark: C(0.06, 0.058, 0.062), accent: C(0.36, 0.028, 0.018), window: C(1.0, 0.2, 0.08) }
    : { hull: C(0.46, 0.475, 0.5), light: C(0.68, 0.665, 0.63), dark: C(0.17, 0.18, 0.2), accent: C(0.62, 0.2, 0.035), window: C(1.0, 0.72, 0.42) };
}

export class Dresser {
  constructor(seed, pal) {
    this.r = rng(seed);
    this.pal = pal;
    this.bins = new Map();
    this.m = new THREE.Matrix4();
    this.q = new THREE.Matrix4();
  }

  tint(accentChance = 0.002) {
    const r = this.r, p = this.pal, k = r();
    const c = k < accentChance ? p.accent.clone() : k < 0.8 ? p.hull.clone() : k < 0.9 ? p.hull.clone().lerp(p.light, 0.4) : p.hull.clone().lerp(p.dark, 0.4);
    return c.multiplyScalar(0.96 + r() * 0.08);
  }

  // hand every placed part to one of several dressers, by where it sits
  split(count, pick) {
    const out = Array.from({ length: count }, () => new Dresser(1, this.pal));
    const p = new THREE.Vector3();
    for (const [name, list] of this.bins) {
      for (const item of list) {
        const d = out[pick(p.setFromMatrixPosition(item.m))];
        let bin = d.bins.get(name);
        if (!bin) d.bins.set(name, (bin = []));
        bin.push(item);
      }
    }
    return out;
  }

  // put kit part `name` at p, standing along n, its long axis along t (turned by yaw)
  put(name, p, n, t, sx, sy, sz, yaw = 0, color = this.tint()) {
    const tt = t.clone().addScaledVector(n, -t.dot(n)).normalize();
    const b = tt.clone().cross(n);
    const m = new THREE.Matrix4().makeBasis(tt, n, b);
    if (yaw) m.multiply(this.q.makeRotationY(yaw));
    m.multiply(this.q.makeScale(sx, sy, sz)).setPosition(p);
    let bin = this.bins.get(name);
    if (!bin) this.bins.set(name, (bin = []));
    bin.push({ m, color });
  }

  plate(p, n, t, len, thick, wide, color = this.tint(0.0)) {
    this.put(this.r() < 0.75 ? 'plate0' : 'plate1', p.clone().addScaledVector(n, thick / 2 - 0.04), n, t, len, thick, wide, 0, color);
  }

  // a rectangle of machinery filling one slot between armour plates
  machinery(stations, face, x, len, v0, v1, scale) {
    const r = this.r;
    const mid = surfacePoint(stations, face, x + len / 2, (v0 + v1) / 2);
    const wide = (v1 - v0) * mid.width;
    const style = r();
    const cell = (0.55 + r() * 0.75) * scale;
    const nx = Math.max(1, Math.round(len / cell)), nv = Math.max(1, Math.round(wide / cell));
    const names = style < 0.32 ? ['pipes', 'pipes', 'trunk', 'elbow', 'cables']
      : style < 0.62 ? ['machine', 'stack', 'tank', 'block', 'panelBox']
        : style < 0.8 ? ['fins', 'vent', 'braces', 'panelBox', 'hatchRow']
          : ['machine', 'pipes', 'elbow', 'fins', 'tank', 'silo', 'stack'];
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nv; j++) {
        if (r() < 0.06) continue;
        const s = surfacePoint(stations, face, x + ((i + 0.5) / nx) * len, v0 + ((j + 0.5) / nv) * (v1 - v0));
        const name = names[Math.floor(r() * names.length)];
        const turn = style < 0.32 ? (r() < 0.12 ? Math.PI / 2 : 0) : (Math.floor(r() * 4) * Math.PI) / 2;
        const w = (len / nx) * 0.96, d = (wide / nv) * 0.96;
        const odd = Math.abs(Math.sin(turn)) > 0.5;
        this.put(name, s.p, s.n, s.t, odd ? d : w, Math.min(w, d) * (0.45 + r() * 0.8), odd ? w : d, turn);
      }
    }
  }

  // armour belts, machinery slots, surface fittings
  skin(stations, x0, x1, { faces = [0, 1, 2, 3, 4, 5, 6, 7], scale = 1, armour = 0.66, fine = 1 } = {}) {
    const r = this.r;
    for (const face of faces) {
      const trench = face === 3 || face === 7;
      const cover = trench ? 0.2 : Math.min(0.92, armour + 0.2);
      const wideAt = surfacePoint(stations, face, (x0 + x1) / 2, 0.5).width;
      if (wideAt < 0.4) continue;
      // strips across the face, each marched along the hull
      const cuts = [0];
      while (cuts[cuts.length - 1] < 1) cuts.push(cuts[cuts.length - 1] + ((trench ? 1.1 + r() * 2.3 : 2.4 + r() * 3.4) * scale) / Math.max(wideAt, 1));
      cuts[cuts.length - 1] = 1;
      for (let k = 0; k < cuts.length - 1; k++) {
        const v0 = cuts[k], v1 = cuts[k + 1];
        if (v1 - v0 < 0.04) continue;
        let x = x0 + r() * 0.4;
        while (x < x1 - 0.3) {
          const len = Math.min((trench ? 0.9 + r() * r() * 7.5 : 2.4 + r() * r() * 11) * scale, x1 - x);
          const s = surfacePoint(stations, face, x + len / 2, (v0 + v1) / 2);
          const wide = (v1 - v0) * s.width;
          if (r() < cover) {
            const thick = (trench ? 0.1 + r() * r() * 0.42 : 0.14 + r() * r() * 0.22) * scale;
            this.plate(s.p, s.n, s.t, Math.max(0.2, len - 0.14 * scale), thick, Math.max(0.15, wide - 0.12 * scale));
            // fittings that sit on the armour
            const extra = Math.floor(r() * (trench ? 3.4 : 1.5) * fine * Math.min(2, (len * wide) / (6 * scale * scale)));
            for (let i = 0; i < extra; i++) {
              const sp = surfacePoint(stations, face, x + r() * len, v0 + r() * (v1 - v0));
              const kinds = ['hatch', 'vent', 'panelBox', 'panelBox', 'block', 'hatchRow', 'ladder', 'dome', 'cables'];
              const size = (0.22 + r() * 0.55) * scale;
              this.put(kinds[Math.floor(r() * kinds.length)], sp.p.addScaledVector(sp.n, thick - 0.05), sp.n, sp.t, size, size * (0.6 + r() * 0.6), size, (Math.floor(r() * 4) * Math.PI) / 2);
            }
            // a second, thinner layer of plate on some of them
            if (r() < 0.16) this.plate(s.p.clone().addScaledVector(s.n, thick - 0.03), s.n, s.t, len * (0.3 + r() * 0.45), thick * 0.55, wide * (0.35 + r() * 0.4));
          } else {
            this.machinery(stations, face, x + 0.05, Math.max(0.2, len - 0.1), v0 + 0.004, v1 - 0.004, scale);
          }
          x += len;
        }
      }
    }
  }

  // a groove of dense machinery running the length of one face
  groove(stations, face, v0, v1, x0, x1, scale = 0.6) {
    for (let x = x0; x < x1 - 1;) {
      const len = Math.min(2.5 + this.r() * 5, x1 - x);
      this.machinery(stations, face, x, len - 0.2, v0, v1, scale);
      x += len;
    }
  }

  // continuous lines of pipe, rail or conduit running along one face
  run(stations, face, v, x0, x1, name, size) {
    for (let x = x0; x < x1 - size * 0.5; x += size) {
      const s = surfacePoint(stations, face, x + size / 2, v);
      this.put(name, s.p.addScaledVector(s.n, 0.28), s.n, s.t, size * 1.02, size * 0.9, size * 0.7, 0, this.pal.dark.clone().lerp(this.pal.hull, this.r()));
    }
  }

  scatter(stations, x0, x1, faces, names, clusters, perCluster, size, radius = 2.4) {
    const r = this.r;
    for (let c = 0; c < clusters; c++) {
      const face = faces[Math.floor(r() * faces.length)];
      const cx = x0 + r() * (x1 - x0), cv = 0.15 + r() * 0.7;
      for (let i = 0; i < perCluster; i++) {
        const x = THREE.MathUtils.clamp(cx + (r() - 0.5) * radius * 2, x0, x1);
        const s = surfacePoint(stations, face, x, THREE.MathUtils.clamp(cv + (r() - 0.5) * 0.4, 0.04, 0.96));
        const k = size * (0.45 + r() * r() * 1.4);
        this.put(names[Math.floor(r() * names.length)], s.p.addScaledVector(s.n, 0.22), s.n, s.t, k, k, k, (Math.floor(r() * 4) * Math.PI) / 2);
      }
    }
  }

  // dress a free-standing box: every face gets plates and parts
  boxSkin(cx, cy, cz, w, h, d, scale = 1, { bottom = false } = {}) {
    const r = this.r;
    const sides = [
      [V(0, 1, 0), V(1, 0, 0), V(0, 0, 1), w, d, h / 2],
      [V(0, 0, 1), V(1, 0, 0), V(0, 1, 0), w, h, d / 2],
      [V(0, 0, -1), V(1, 0, 0), V(0, 1, 0), w, h, d / 2],
      [V(1, 0, 0), V(0, 0, 1), V(0, 1, 0), d, h, w / 2],
      [V(-1, 0, 0), V(0, 0, 1), V(0, 1, 0), d, h, w / 2],
    ];
    if (bottom) sides.push([V(0, -1, 0), V(1, 0, 0), V(0, 0, 1), w, d, h / 2]);
    const centre = V(cx, cy, cz);
    for (const [n, t, u, lt, lu, off] of sides) {
      const count = Math.max(2, Math.floor((lt * lu) / (1.1 * scale * scale)));
      for (let i = 0; i < count; i++) {
        const size = (0.2 + r() * r() * 1.0) * scale;
        const p = centre.clone().addScaledVector(n, off)
          .addScaledVector(t, (r() - 0.5) * Math.max(0, lt - size)).addScaledVector(u, (r() - 0.5) * Math.max(0, lu - size));
        if (r() < 0.38) this.plate(p, n, t, size * (1 + r() * 2), 0.08 + r() * 0.14, size);
        else {
          const kinds = ['vent', 'panelBox', 'hatch', 'block', 'pipes', 'machine', 'braces', 'array', 'ladder', 'fins', 'trunk'];
          this.put(kinds[Math.floor(r() * kinds.length)], p, n, t, size, size * (0.5 + r() * 0.7), size, (Math.floor(r() * 4) * Math.PI) / 2);
        }
      }
    }
  }

  // the sloped faces of a prism: a few large panels, small gear along the foot, an optional row of lit ports
  prismSkin(y0, bottom, y1, top, { scale = 1, panels = 1, gear = 1, ports = null, band = null, lights = [] } = {}) {
    const r = this.r;
    const lo = prismRing(bottom, y0).map((p) => V(...p)), hi = prismRing(top, y1).map((p) => V(...p));
    const middle = V((bottom[0] + top[0]) / 2, (y0 + y1) / 2, 0);
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      const along = lo[j].clone().sub(lo[i]);
      const wide = along.length();
      if (wide < 0.3) continue;
      along.normalize();
      const upEdge = hi[i].clone().add(hi[j]).sub(lo[i]).sub(lo[j]).multiplyScalar(0.5);
      const tall = upEdge.length();
      const n = along.clone().cross(upEdge).normalize();
      const at = (u, v) => lo[i].clone().lerp(lo[j], u).lerp(hi[i].clone().lerp(hi[j], u), v);
      if (n.dot(at(0.5, 0.5).sub(middle)) < 0) n.negate();
      const count = Math.floor((wide * tall * panels) / (7 * scale * scale) + r());
      for (let k = 0; k < count; k++) {
        const w = Math.min(wide * 0.45, (1 + r() * 2.2) * scale), h = Math.min(tall * 0.5, (0.5 + r()) * scale);
        const p = at((w / 2 + r() * (wide - w)) / wide, 0.15 + r() * 0.7);
        this.plate(p, n, along, w, 0.07 + r() * 0.09, h);
      }
      const bits = Math.floor((wide * gear) / (0.9 * scale));
      for (let k = 0; k < bits; k++) {
        const kinds = ['vent', 'panelBox', 'block', 'hatch', 'machine', 'trunk'];
        const size = (0.2 + r() * 0.4) * scale;
        this.put(kinds[Math.floor(r() * kinds.length)], at(r(), 0.02 + r() * r() * 0.22), n, along, size, size * (0.5 + r() * 0.5), size, (Math.floor(r() * 4) * Math.PI) / 2);
      }
      // a recessed service band packed with small gear, the way a studio model hides its busiest parts
      if (band !== null) {
        this.plate(at(0.5, band), n, along, wide * 0.9, 0.05, 0.85 * scale, this.pal.dark.clone().multiplyScalar(0.7));
        for (let q = 0.2 * scale; q < wide * 0.94 - 0.2 * scale; q += 0.4 * scale) {
          const kinds = ['pipes', 'machine', 'vent', 'fins', 'stack', 'braces', 'trunk', 'elbow'];
          const size = (0.42 + r() * 0.34) * scale;
          this.put(kinds[Math.floor(r() * kinds.length)], at(q / wide + 0.03, band + (r() - 0.5) * 0.05), n, along, size, size * (0.55 + r() * 0.6), size * 1.25, 0, this.pal.dark.clone().lerp(this.pal.hull, r() * 0.75));
        }
      }
      if (ports !== null) {
        const u = n.clone().cross(along).normalize();
        if (u.y < 0) u.negate();
        const t = u.clone().cross(n).normalize();
        // small ports in runs of a few, with long dark gaps between them
        for (let q = 0.5; q < wide - 0.4; q += 0.36) {
          if (r() > 0.8 || Math.sin(q * 2.3 + i * 1.9 + y0) < 0.05) continue;
          const g = part(box(0.17, 0.12, 0.1), 0.4 + r() * 0.5);
          g.applyMatrix4(new THREE.Matrix4().makeBasis(t, u, n).setPosition(at(q / wide, ports).addScaledVector(n, 0.07)));
          lights.push(g);
        }
      }
    }
    return lights;
  }

  // plateMat carries windows; partMat does not
  build(plateMat, partMat, { shadows = true } = {}) {
    const kit = greebleKit(), pg = plates();
    const group = new THREE.Group();
    for (const [name, list] of this.bins) {
      const isPlate = name.startsWith('plate');
      const geo = isPlate ? pg[Number(name[5])] : kit[name].geo;
      const mesh = new THREE.InstancedMesh(geo, isPlate ? plateMat : partMat, list.length);
      list.forEach((it, i) => { mesh.setMatrixAt(i, it.m); mesh.setColorAt(i, it.color); });
      mesh.castShadow = mesh.receiveShadow = shadows;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
    this.count = [...this.bins.values()].reduce((s, l) => s + l.length, 0);
    return group;
  }
}
