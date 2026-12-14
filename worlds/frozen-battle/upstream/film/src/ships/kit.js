// The greeble kit: small mechanisms that are instanced by the thousand over every hull.
// Convention: sits on y = 0, grows toward +y, footprint about 1 x 1, long axis along x.
import { rng } from '../gfx/noise.js';
import { part, merge, box, cyl, torus, sphere, lathe, tube, chamferBox } from './geo.js';

const H = Math.PI / 2;
const DARK = 0.42, MID = 0.82, LIGHT = 1.18;

function build() {
  const r = rng(99);
  const K = {};
  const add = (name, parts, group) => { K[name] = { geo: merge(parts), group }; };

  // ---- flat details ----
  add('vent', [
    part(chamferBox(1.0, 0.1, 0.66, 0.03), MID, [0, 0.05, 0]),
    ...Array.from({ length: 7 }, (_, i) => part(box(0.055, 0.07, 0.54), DARK, [-0.39 + i * 0.13, 0.12, 0], [0, 0, 0.5])),
    part(box(0.98, 0.05, 0.05), LIGHT, [0, 0.12, 0.3]), part(box(0.98, 0.05, 0.05), LIGHT, [0, 0.12, -0.3]),
  ], 'flat');
  add('hatch', [
    part(cyl(0.4, 0.43, 0.07, 18), MID, [0, 0.035, 0]), part(torus(0.34, 0.035, 5, 20), LIGHT, [0, 0.08, 0], [H, 0, 0]),
    part(cyl(0.26, 0.26, 0.05, 16), DARK, [0, 0.09, 0]), part(box(0.34, 0.03, 0.05), LIGHT, [0, 0.13, 0]), part(box(0.05, 0.03, 0.34), LIGHT, [0, 0.13, 0]),
    ...Array.from({ length: 8 }, (_, i) => part(box(0.05, 0.05, 0.05), DARK, [Math.cos(i * 0.785) * 0.4, 0.09, Math.sin(i * 0.785) * 0.4])),
  ], 'flat');
  add('panelBox', [
    part(chamferBox(0.9, 0.16, 0.9, 0.04), MID, [0, 0.08, 0]), part(chamferBox(0.4, 0.07, 0.62, 0.02), DARK, [-0.2, 0.18, 0]),
    part(chamferBox(0.28, 0.09, 0.28, 0.02), LIGHT, [0.22, 0.2, 0.2]), part(chamferBox(0.28, 0.05, 0.22, 0.015), MID, [0.22, 0.18, -0.2]),
    ...Array.from({ length: 4 }, (_, i) => part(cyl(0.025, 0.025, 0.06, 6), LIGHT, [(i % 2 ? 1 : -1) * 0.38, 0.18, (i < 2 ? 1 : -1) * 0.38])),
  ], 'flat');
  add('hatchRow', [
    ...[-0.33, 0, 0.33].flatMap((x) => [part(chamferBox(0.28, 0.08, 0.5, 0.025), MID, [x, 0.04, 0]), part(box(0.18, 0.035, 0.36), DARK, [x, 0.095, 0])]),
  ], 'flat');

  // ---- pipes and conduits ----
  add('pipes', [
    ...[-0.22, -0.07, 0.1, 0.24].map((z, i) => part(cyl(0.035 + (i % 2) * 0.02, 0.035 + (i % 2) * 0.02, 1.0, 8), i === 2 ? DARK : MID, [0, 0.09, z], [0, 0, H])),
    ...[-0.42, 0, 0.42].map((x) => part(box(0.07, 0.15, 0.6), DARK, [x, 0.07, 0.01])),
    ...[-0.2, 0.22].map((x) => part(cyl(0.075, 0.075, 0.09, 8), LIGHT, [x, 0.09, -0.07], [0, 0, H])),
  ], 'pipe');
  add('elbow', [
    part(tube([[-0.5, 0.1, -0.2], [-0.12, 0.1, -0.2], [0.02, 0.1, -0.08], [0.02, 0.1, 0.5]], 0.065, 14, 7), MID),
    part(tube([[-0.5, 0.1, -0.36], [0.06, 0.1, -0.36], [0.2, 0.1, -0.22], [0.2, 0.1, 0.5]], 0.04, 14, 6), DARK),
    part(cyl(0.1, 0.1, 0.08, 10), LIGHT, [-0.34, 0.1, -0.2], [0, 0, H]), part(cyl(0.1, 0.1, 0.08, 10), LIGHT, [0.02, 0.1, 0.26], [H, 0, 0]),
  ], 'pipe');
  add('trunk', [
    part(chamferBox(1.0, 0.16, 0.26, 0.05), MID, [0, 0.1, 0]),
    ...Array.from({ length: 9 }, (_, i) => part(box(0.03, 0.19, 0.3), DARK, [-0.44 + i * 0.11, 0.1, 0])),
    part(cyl(0.028, 0.028, 1.0, 6), LIGHT, [0, 0.05, 0.19], [0, 0, H]),
  ], 'pipe');
  add('cables', [
    ...[0, 1, 2, 3, 4].map((i) => part(tube([[-0.5, 0.03, -0.2 + i * 0.1], [-0.2, 0.06 + r() * 0.12, -0.2 + i * 0.1 + (r() - 0.5) * 0.18], [0.2, 0.05 + r() * 0.1, -0.2 + i * 0.1 + (r() - 0.5) * 0.18], [0.5, 0.03, -0.2 + i * 0.1]], 0.018, 12, 4), i % 2 ? DARK : MID)),
    part(box(0.08, 0.06, 0.56), LIGHT, [-0.46, 0.04, 0]), part(box(0.08, 0.06, 0.56), LIGHT, [0.46, 0.04, 0]),
  ], 'pipe');

  // ---- machinery ----
  add('tank', [
    part(cyl(0.18, 0.18, 0.62, 14), LIGHT, [0, 0.24, 0], [0, 0, H]),
    part(sphere(0.18, 14, 6, 0, Math.PI * 2, 0, H), LIGHT, [0.31, 0.24, 0], [0, 0, -H]),
    part(sphere(0.18, 14, 6, 0, Math.PI * 2, 0, H), LIGHT, [-0.31, 0.24, 0], [0, 0, H]),
    ...[-0.2, 0.2].flatMap((x) => [part(torus(0.19, 0.022, 4, 18), DARK, [x, 0.24, 0], [0, H, 0]), part(box(0.07, 0.14, 0.34), DARK, [x, 0.07, 0])]),
    part(tube([[0.36, 0.24, 0], [0.48, 0.2, 0.05], [0.48, 0.02, 0.08]], 0.025, 8, 5), MID),
  ], 'machine');
  add('machine', [
    part(chamferBox(0.62, 0.3, 0.5, 0.05), MID, [-0.12, 0.15, 0]), part(chamferBox(0.34, 0.18, 0.34, 0.03), DARK, [-0.16, 0.38, 0.03]),
    part(chamferBox(0.26, 0.2, 0.7, 0.04), LIGHT, [0.34, 0.1, 0]), part(cyl(0.11, 0.11, 0.12, 12), MID, [0.02, 0.35, -0.12]),
    part(cyl(0.05, 0.05, 0.1, 8), LIGHT, [0.02, 0.44, -0.12]), part(box(0.1, 0.05, 0.5), DARK, [0.14, 0.27, 0]),
    ...[-0.18, -0.06, 0.06, 0.18].map((z) => part(box(0.03, 0.2, 0.045), DARK, [-0.44, 0.15, z])),
    part(tube([[-0.16, 0.46, 0.1], [0.1, 0.56, 0.2], [0.34, 0.2, 0.26]], 0.022, 10, 5), DARK),
  ], 'machine');
  add('stack', [
    part(chamferBox(0.8, 0.14, 0.8, 0.03), MID, [0, 0.07, 0]), part(chamferBox(0.56, 0.2, 0.56, 0.04), LIGHT, [0.05, 0.23, 0]),
    part(chamferBox(0.34, 0.16, 0.42, 0.03), MID, [-0.04, 0.4, 0.02]), part(chamferBox(0.18, 0.14, 0.18, 0.025), DARK, [0.02, 0.54, -0.04]),
    part(cyl(0.016, 0.016, 0.34, 5), LIGHT, [-0.12, 0.64, 0.14]), part(cyl(0.012, 0.012, 0.22, 5), DARK, [0.12, 0.58, 0.1]),
    ...[-0.3, 0.3].map((x) => part(cyl(0.05, 0.05, 0.3, 8), DARK, [x, 0.17, 0.32], [H, 0, 0])),
  ], 'machine');
  add('fins', [
    part(chamferBox(0.9, 0.08, 0.7, 0.02), DARK, [0, 0.04, 0]),
    ...Array.from({ length: 11 }, (_, i) => part(box(0.022, 0.3, 0.62), i % 2 ? MID : LIGHT, [-0.4 + i * 0.08, 0.22, 0])),
    part(cyl(0.03, 0.03, 0.9, 6), MID, [0, 0.3, 0.2], [0, 0, H]),
  ], 'machine');
  add('block', [
    part(chamferBox(0.96, 0.3, 0.72, 0.11), MID, [0, 0.15, 0]), part(chamferBox(0.6, 0.06, 0.4, 0.02), LIGHT, [0, 0.32, 0]),
    part(box(0.98, 0.04, 0.74), DARK, [0, 0.05, 0]), part(box(0.05, 0.05, 0.5), DARK, [0.2, 0.34, 0]), part(box(0.05, 0.05, 0.5), DARK, [-0.2, 0.34, 0]),
  ], 'machine');

  // ---- sensors ----
  add('dome', [
    part(cyl(0.34, 0.38, 0.14, 18), MID, [0, 0.07, 0]), part(sphere(0.29, 18, 9, 0, Math.PI * 2, 0, H), LIGHT, [0, 0.14, 0]),
    part(torus(0.3, 0.02, 4, 24), DARK, [0, 0.15, 0], [H, 0, 0]), part(torus(0.24, 0.012, 4, 24), DARK, [0, 0.3, 0], [H, 0, 0]),
  ], 'sensor');
  add('dish', [
    part(cyl(0.09, 0.14, 0.26, 10), DARK, [0, 0.13, 0]), part(box(0.08, 0.2, 0.2), MID, [0, 0.32, 0]),
    part(lathe([[0.0, 0.0], [0.18, 0.03], [0.34, 0.11], [0.44, 0.2], [0.42, 0.22], [0.3, 0.13], [0.0, 0.03]], 22), LIGHT, [0, 0.36, 0], [0, 0, 0.55]),
    part(cyl(0.008, 0.008, 0.36, 4), MID, [-0.1, 0.55, 0], [0, 0, 0.55]), part(sphere(0.035, 6, 4), DARK, [-0.19, 0.7, 0]),
  ], 'sensor');
  add('mast', [
    part(chamferBox(0.3, 0.12, 0.3, 0.03), MID, [0, 0.06, 0]), part(cyl(0.025, 0.045, 1.4, 6), MID, [0, 0.76, 0]),
    ...[0.5, 0.86, 1.18].flatMap((y, i) => [part(box(0.52 - i * 0.12, 0.022, 0.022), DARK, [0, y, 0]), part(box(0.022, 0.022, 0.36 - i * 0.08), DARK, [0, y + 0.05, 0])]),
    part(cyl(0.008, 0.008, 0.6, 4), LIGHT, [0, 1.74, 0]), part(cyl(0.012, 0.012, 0.7, 4), DARK, [0.18, 0.45, 0.1]),
  ], 'sensor');
  add('array', [
    part(chamferBox(0.86, 0.1, 0.66, 0.02), DARK, [0, 0.05, 0]),
    ...Array.from({ length: 20 }, (_, i) => part(chamferBox(0.13, 0.09 + (i % 3) * 0.025, 0.12, 0.015), i % 5 === 0 ? LIGHT : MID, [-0.32 + (i % 5) * 0.16, 0.13, -0.22 + Math.floor(i / 5) * 0.148])),
  ], 'sensor');
  add('whips', [
    ...Array.from({ length: 6 }, () => part(cyl(0.006, 0.014, 0.5 + r() * 1.1, 4), r() < 0.5 ? DARK : MID, [(r() - 0.5) * 0.8, 0.4 + r() * 0.2, (r() - 0.5) * 0.8], [(r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3])),
    part(chamferBox(0.7, 0.06, 0.7, 0.02), DARK, [0, 0.03, 0]),
  ], 'sensor');

  // ---- weapons and fittings ----
  add('pdt', [
    part(cyl(0.3, 0.36, 0.12, 16), DARK, [0, 0.06, 0]), part(sphere(0.24, 14, 8, 0, Math.PI * 2, 0, H), MID, [0, 0.12, 0]),
    part(chamferBox(0.3, 0.16, 0.3, 0.04), LIGHT, [0.02, 0.3, 0]),
    ...[[0.07, 0.045], [0.07, -0.045], [-0.01, 0.045], [-0.01, -0.045]].map(([y, z]) => part(cyl(0.016, 0.016, 0.66, 6), DARK, [0.46, 0.3 + y - 0.03, z], [0, 0, H])),
    part(box(0.06, 0.13, 0.17), DARK, [0.66, 0.3, 0]), part(sphere(0.05, 8, 5), DARK, [-0.04, 0.42, 0.08]),
  ], 'weapon');
  add('silo', [
    part(chamferBox(0.96, 0.12, 0.7, 0.03), MID, [0, 0.06, 0]),
    ...Array.from({ length: 8 }, (_, i) => [
      part(torus(0.095, 0.02, 4, 14), LIGHT, [-0.33 + (i % 4) * 0.22, 0.13, -0.17 + Math.floor(i / 4) * 0.34], [H, 0, 0]),
      part(cyl(0.08, 0.08, 0.02, 12), DARK, [-0.33 + (i % 4) * 0.22, 0.125, -0.17 + Math.floor(i / 4) * 0.34]),
    ]).flat(),
  ], 'weapon');
  add('rail', [
    ...Array.from({ length: 6 }, (_, i) => part(cyl(0.012, 0.012, 0.22, 4), MID, [-0.48 + i * 0.192, 0.11, 0])),
    part(cyl(0.012, 0.012, 1.0, 4), LIGHT, [0, 0.22, 0], [0, 0, H]), part(cyl(0.008, 0.008, 1.0, 4), MID, [0, 0.13, 0], [0, 0, H]),
  ], 'fitting');
  add('ladder', [
    part(box(1.0, 0.025, 0.025), MID, [0, 0.05, 0.09]), part(box(1.0, 0.025, 0.025), MID, [0, 0.05, -0.09]),
    ...Array.from({ length: 13 }, (_, i) => part(box(0.018, 0.018, 0.18), LIGHT, [-0.46 + i * 0.077, 0.055, 0])),
  ], 'fitting');
  add('thrusters', [
    part(chamferBox(0.6, 0.2, 0.6, 0.05), MID, [0, 0.1, 0]),
    ...[[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]].flatMap(([x, z]) => [
      part(cyl(0.11, 0.06, 0.16, 12, true), DARK, [x, 0.27, z]), part(torus(0.108, 0.012, 4, 14), LIGHT, [x, 0.35, z], [H, 0, 0]),
    ]),
  ], 'fitting');
  add('braces', [
    part(box(1.0, 0.06, 0.07), MID, [0, 0.2, 0.22]), part(box(1.0, 0.06, 0.07), MID, [0, 0.2, -0.22]),
    ...[-0.46, -0.16, 0.16, 0.46].map((x) => part(box(0.06, 0.22, 0.5), DARK, [x, 0.1, 0])),
    ...[-0.31, 0, 0.31].map((x, i) => part(box(0.5, 0.03, 0.035), LIGHT, [x, 0.2, 0], [0, i % 2 ? 0.95 : -0.95, 0])),
  ], 'fitting');
  return K;
}

let kit;
export function greebleKit() {
  kit ||= build();
  return kit;
}
