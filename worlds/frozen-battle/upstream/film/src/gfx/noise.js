// Seeded random numbers and one tileable 3D noise texture shared by every shader.
// R: value fbm, G: billows (inverted Worley fbm), B: a second value fbm, A: fine grain.
import * as THREE from 'three';

export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const N = 96;

function valueFbm(seed, base, octaves) {
  const out = new Float32Array(N * N * N);
  const r = rng(seed);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const P = base << o;
    const lat = Float32Array.from({ length: P * P * P }, () => r());
    const i0 = new Int32Array(N), i1 = new Int32Array(N), f = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const x = (i / N) * P, k = Math.floor(x), u = x - k;
      i0[i] = k % P; i1[i] = (k + 1) % P; f[i] = u * u * (3 - 2 * u);
    }
    let n = 0;
    for (let z = 0; z < N; z++) {
      for (let y = 0; y < N; y++) {
        const a = (i0[z] * P + i0[y]) * P, b = (i0[z] * P + i1[y]) * P, c = (i1[z] * P + i0[y]) * P, d = (i1[z] * P + i1[y]) * P;
        for (let x = 0; x < N; x++, n++) {
          const p = i0[x], q = i1[x], u = f[x];
          const ab = lat[a + p] + (lat[a + q] - lat[a + p]) * u, bb = lat[b + p] + (lat[b + q] - lat[b + p]) * u;
          const cb = lat[c + p] + (lat[c + q] - lat[c + p]) * u, db = lat[d + p] + (lat[d + q] - lat[d + p]) * u;
          const front = ab + (bb - ab) * f[y], back = cb + (db - cb) * f[y];
          out[n] += (front + (back - front) * f[z]) * amp;
        }
      }
    }
    total += amp; amp *= 0.55;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

function worley(seed, C) {
  const r = rng(seed);
  const pts = Float32Array.from({ length: C * C * C * 3 }, () => r());
  const out = new Float32Array(N * N * N);
  let n = 0;
  for (let z = 0; z < N; z++) {
    const pz = (z / N) * C, cz = Math.floor(pz);
    for (let y = 0; y < N; y++) {
      const py = (y / N) * C, cy = Math.floor(py);
      for (let x = 0; x < N; x++, n++) {
        const px = (x / N) * C, cx = Math.floor(px);
        let best = 9;
        for (let dz = -1; dz <= 1; dz++) {
          const kz = (cz + dz + C) % C;
          for (let dy = -1; dy <= 1; dy++) {
            const ky = (cy + dy + C) % C;
            for (let dx = -1; dx <= 1; dx++) {
              const j = ((kz * C + ky) * C + ((cx + dx + C) % C)) * 3;
              const ex = cx + dx + pts[j] - px, ey = cy + dy + pts[j + 1] - py, ez = cz + dz + pts[j + 2] - pz;
              const d = ex * ex + ey * ey + ez * ez;
              if (d < best) best = d;
            }
          }
        }
        out[n] = Math.max(0, 1 - Math.sqrt(best));
      }
    }
  }
  return out;
}

let tex;
export function noise3D() {
  if (tex) return tex;
  const a = valueFbm(11, 4, 4), b = valueFbm(23, 4, 4), g = valueFbm(37, 24, 2);
  const w1 = worley(41, 5), w2 = worley(43, 10), w3 = worley(47, 20);
  const data = new Uint8Array(N * N * N * 4);
  const stretch = (v, k) => Math.max(0, Math.min(255, Math.round(((v - 0.5) * k + 0.5) * 255)));
  for (let i = 0; i < N * N * N; i++) {
    data[i * 4] = stretch(a[i], 1.7);
    data[i * 4 + 1] = Math.min(255, Math.round((w1[i] * 0.6 + w2[i] * 0.28 + w3[i] * 0.12) * 330));
    data[i * 4 + 2] = stretch(b[i], 1.7);
    data[i * 4 + 3] = stretch(g[i], 1.5);
  }
  tex = new THREE.Data3DTexture(data, N, N, N);
  tex.format = THREE.RGBAFormat;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}
