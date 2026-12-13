import * as THREE from 'three';

// Periodic gradient and cellular fields. All four channels are filtered together
// so distant sun samples can integrate several hundred metres of water at once.
function generator(seed) {
    let n = (seed ^ 0x1f52f8a3) | 0;
    return () => {
        n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d);
        n = Math.imul(n ^ (n >>> 12), 0x297a2d39);
        n = ((n ^ (n >>> 15)) + 0x6d2b79f5) | 0;
        return (n >>> 0) / 4294967296;
    };
}

function gradientField(N, cells, rand) {
    const grad = new Float32Array(3 * cells ** 3);
    for (let i = 0; i < grad.length; i += 3) {
        const a = 6.283185307 * rand(), b = rand() * 2 - 1, r = Math.sqrt(1 - b * b);
        grad[i] = Math.cos(a) * r;
        grad[i + 1] = Math.sin(a) * r;
        grad[i + 2] = b;
    }
    const dots = (i, x, y, z) => grad[i] * x + grad[i + 1] * y + grad[i + 2] * z;
    const fade = t => t * t * t * (10 + t * (-15 + t * 6));
    const lerp = (a, b, t) => a + (b - a) * t;
    const field = new Float32Array(N ** 3);
    let idx = 0;
    for (let k = 0; k < N; k++) {
        const z = k * cells / N, iz = z | 0, tz = z - iz;
        const k0 = iz * cells * cells, k1 = ((iz + 1) % cells) * cells * cells;
        for (let j = 0; j < N; j++) {
            const y = j * cells / N, iy = y | 0, ty = y - iy;
            const j0 = iy * cells, j1 = ((iy + 1) % cells) * cells;
            for (let i = 0; i < N; i++) {
                const x = i * cells / N, ix = x | 0, tx = x - ix;
                const ix1 = (ix + 1) % cells;
                const sx = fade(tx), sy = fade(ty), sz = fade(tz);
                const d00 = lerp(dots(3 * (k0 + j0 + ix), tx, ty, tz),
                                 dots(3 * (k0 + j0 + ix1), tx - 1, ty, tz), sx);
                const d01 = lerp(dots(3 * (k0 + j1 + ix), tx, ty - 1, tz),
                                 dots(3 * (k0 + j1 + ix1), tx - 1, ty - 1, tz), sx);
                const d10 = lerp(dots(3 * (k1 + j0 + ix), tx, ty, tz - 1),
                                 dots(3 * (k1 + j0 + ix1), tx - 1, ty, tz - 1), sx);
                const d11 = lerp(dots(3 * (k1 + j1 + ix), tx, ty - 1, tz - 1),
                                 dots(3 * (k1 + j1 + ix1), tx - 1, ty - 1, tz - 1), sx);
                field[idx++] = lerp(lerp(d00, d01, sy), lerp(d10, d11, sy), sz);
            }
        }
    }
    return field;
}

// Draw each jittered seed into its small 3D neighbourhood. Distances over a
// lattice cell are saturated, so the search is exact for the useful range.
function cellularField(N, cells, rand) {
    const field = new Float32Array(N ** 3).fill(1);
    const spacing = N / cells, scale = 1 / (spacing * spacing);
    for (let k = 0; k < cells; k++) {
        for (let j = 0; j < cells; j++) {
            for (let i = 0; i < cells; i++) {
                const fx = (i + rand()) * spacing, fy = (j + rand()) * spacing, fz = (k + rand()) * spacing;
                for (let z = Math.ceil(fz - spacing); z < fz + spacing; z++) {
                    const dz2 = (z - fz) ** 2;
                    const z0 = ((z + N) % N) * N * N;
                    for (let y = Math.ceil(fy - spacing); y < fy + spacing; y++) {
                        const d2 = (y - fy) ** 2 + dz2;
                        const row = z0 + ((y + N) % N) * N;
                        for (let x = Math.ceil(fx - spacing); x < fx + spacing; x++) {
                            const idx = row + (x + N) % N;
                            const r2 = ((x - fx) ** 2 + d2) * scale;
                            if (r2 < field[idx]) field[idx] = r2;
                        }
                    }
                }
            }
        }
    }
    for (let i = 0; i < field.length; i++) field[i] = .519 - Math.sqrt(field[i]);
    return field;
}

export function makeVolume(seed, N = 96) {
    const rand = generator(seed);
    const p = gradientField(N, 5, rand), q = gradientField(N, 9, rand);
    const a = cellularField(N, 5, rand), b = cellularField(N, 10, rand);
    const c = cellularField(N, 20, rand), d = cellularField(N, 40, rand);
    const data = new Uint8ClampedArray(4 * p.length);
    for (let i = 0; i < p.length; i++) {
        data[4 * i]     = 127.5 + 255 * (.56 * p[i] + .53 * a[i] + .26 * b[i] + .12 * c[i] + .065 * d[i]);
        data[4 * i + 1] = 127.5 + 255 * (.76 * b[i] + .37 * c[i] + .18 * d[i]);
        data[4 * i + 2] = 127.5 + 255 * (.78 * p[i] + .36 * q[i]);
        data[4 * i + 3] = 127.5 + 255 * (.73 * c[i] + .37 * d[i]);
    }
    const texture = new THREE.Data3DTexture(new Uint8Array(data.buffer), N, N, N);
    texture.name = 'Clouds / liquid water, erosion, advection and billows';
    texture.format = THREE.RGBAFormat;
    texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    return texture;
}

