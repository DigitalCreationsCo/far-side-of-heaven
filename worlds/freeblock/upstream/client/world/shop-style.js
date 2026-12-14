import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Vector2,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { townRandom } from './world-blueprint.js';
import catalog from '../../public/worlds/room-catalog.json' with { type: 'json' };

// Entrance dimensions are authored in meters relative to the threshold.
export const shopProfiles = {
  mod_convenience_store: { jamb: 1.1, offset: -1.3, sill: 0.28, top: 2.63, protect: 'pos_screen_emissive' },
  mod_bank_lobby: { jamb: 1.55, sill: 0.36, top: 3.12, protect: 'Mat_SecurityRedGlow', portal: true },
  mod_afterglow_bar: { jamb: 1.12, sill: 0.38, top: 2.61, protect: 'emissive_sign_afterglow', portal: true },
  mod_ramen_shop: { jamb: 0.95, sill: 0.86, top: 2.38, protect: 'emissive_kitchen_hood' },
  mod_retro_arcade: { jamb: 0.9, sill: 0.54, top: 2.68, protect: 'emissive_arcade_crt_01' },
  mod_laundromat: { jamb: 0.85, sill: 0.56, top: 2.66, protect: 'emissive_washer_led' },
  mod_barber_shop: { jamb: 0.8, sill: 0.58, top: 2.74, protect: 'emissive_barber_pole' },
  mod_antique_shop: { jamb: 0.81, sill: 0.62, top: 2.86, protect: 'emissive_banker_lamp' },
  mod_corner_cafe: { jamb: 0.8, sill: 0.44, top: 2.78, protect: 'emissive_espresso_indicator' },
};
export const finishes = {
  ny_neon_dusk: { frame: 0x123c36, edge: 0xdca660, light: 0xffcf82, wall: 0xf6cd99, glass: 0xc8d9c2, fill: 0xffbf88 },
  tokyo_shibuya_rain: {
    frame: 0x172448,
    edge: 0x97b7ce,
    light: 0x68ebff,
    wall: 0xc4d7ee,
    glass: 0x83dafa,
    fill: 0xc0dcff,
  },
  sunlit_coastal: { frame: 0xffedc5, edge: 0x46a399, light: 0xffebc2, wall: 0xfff6dd, glass: 0x9fefdc, fill: 0xfff1d6 },
  neon_chinatown: { frame: 0x891d19, edge: 0xe8b358, light: 0xff984a, wall: 0xf0ba85, glass: 0xffdcad, fill: 0xffb476 },
};
const ids = new Map(catalog.filter((r) => r.url).map((r) => [r.url, r.url.split('/').pop().slice(0, -4)]));
export function shopIdentity(room) {
  return room?.profile === 'mercer_shop' && ids.get(room.source) === room.moduleId ? room.moduleId : null;
}

// One opaque batch and one luminous batch per visible shop. Keep these out of physics and seat scans.
function craft() {
  const parts = [[], []];
  function put(geometry, x, y, z, color, lit = false) {
    geometry.translate(x, y, z);
    const tint = new Color(color),
      count = geometry.attributes.position.count;
    const colors = new Float32Array(3 * count);
    for (let i = 0; i < count; i++) tint.toArray(colors, 3 * i);
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    parts[Number(lit)].push(geometry);
  }
  function rail(x, y, z, w, h, d, color, lit = false, tilt = 0) {
    put(new BoxGeometry(w, h, d).rotateX(tilt), x, y, z, color, lit);
  }
  function pendant(x, y, z, r, frame, glow) {
    const profile = [
      [0.48, -1.12],
      [0.8, -0.9],
      [1, -0.48],
      [1, 0.5],
      [0.8, 0.92],
      [0.48, 1.1],
    ].map(([a, b]) => new Vector2(a * r, b * r));
    put(new LatheGeometry(profile, 20), x, y, z, glow, true);
    for (let i = -4; i <= 4; i++) {
      const radius = r * (Math.abs(i) === 4 ? 0.69 : Math.abs(i) === 3 ? 0.91 : 1.015);
      put(new CylinderGeometry(radius, radius, i % 4 === 0 ? 0.038 : 0.009, 20), x, y + i * r * 0.244, z, frame);
    }
    rail(x, y + r * 1.52, z, 0.021, r, 0.021, frame);
    rail(x, y - r * 1.47, z, 0.035, r * 0.8, 0.035, frame);
  }
  function dial(x, y, z, r, base, accent, clock) {
    function disc(size, d, c) {
      put(new CylinderGeometry(size, size, 0.018, 48).rotateX(Math.PI / 2), x, y, z + d, c);
    }
    disc(r + 0.027, 0, accent);
    disc(r, 0.02, base);
    if (clock) {
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        put(
          new BoxGeometry(0.018, 0.062, 0.01).rotateZ(-a),
          x + Math.sin(a) * r * 0.8,
          y + Math.cos(a) * r * 0.8,
          z + 0.036,
          accent,
        );
      }
      for (const [a, length] of [
        [-0.98, 0.19],
        [1.1, 0.265],
      ]) {
        put(
          new BoxGeometry(0.022, length, 0.014).rotateZ(-a),
          x + (Math.sin(a) * length) / 2,
          y + (Math.cos(a) * length) / 2,
          z + 0.05,
          accent,
        );
      }
      disc(0.035, 0.065, accent);
    } else {
      // A stepped horizon in the round window.
      for (let i = -3; i < 4; i++) {
        const dy = i * 0.073;
        rail(x, y + dy, z + 0.04, Math.sqrt(r * r - dy * dy) * 1.8, 0.025, 0.015, accent);
      }
    }
  }
  function finish() {
    const group = new Group();
    group.name = 'Street joinery';
    parts.forEach((items, i) => {
      if (!items.length) return;
      const geometry = mergeGeometries(items);
      items.forEach((g) => g.dispose());
      const mesh = new Mesh(
        geometry,
        i
          ? new MeshBasicMaterial({ vertexColors: true })
          : new MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.18 }),
      );
      mesh.receiveShadow = !i;
      group.add(mesh);
    });
    return group;
  }
  return { rail, pendant, finish, dial };
}

export function dressShop(room, blueprint) {
  const id = shopIdentity(room),
    profile = shopProfiles[id],
    style = finishes[blueprint?.theme];
  if (!profile || !style || room.slot.native) return;
  const mats = new Set();
  room.model.traverse((n) => {
    if (n.isMesh) for (const m of [].concat(n.material)) mats.add(m);
  });
  if (![...mats].some((m) => m.name === profile.protect)) return;
  const { frame, edge, light, wall, glass } = style;
  const ny = style === finishes.ny_neon_dusk,
    coast = style === finishes.sunlit_coastal,
    tokyo = style === finishes.tokyo_shibuya_rain;
  const market = style === finishes.neon_chinatown;
  // Each room is parsed independently. The near batch shares its own source materials for shop FX.
  for (const mat of mats) {
    const name = mat.name;
    // Keep the original dark contrast behind Afterglow’s amber neon on the pale coast.
    if (coast && id === 'mod_afterglow_bar' && name === 'mat_fascia_matte_black') continue;
    if (/glass_?storefront/i.test(name)) {
      mat.color.setHex(glass);
      mat.roughness = 0.11;
      mat.opacity = Math.min(0.23, mat.opacity);
    } else if (/plaster|ceiling_matte/i.test(name)) mat.color.multiply(new Color(wall));
    else if (/wood_beam|metal_dark_bronze|dark_aluminum|charred_cedar|fascia_matte/i.test(name)) {
      mat.color.setHex(frame).multiplyScalar(coast ? 3 : 1.4);
      mat.roughness = tokyo ? 0.29 : 0.64;
    } else if (/brick|wall_tile/i.test(name) && !ny) {
      // Keep the original mortar, normal map and roughness of the GLB.
      mat.color.setRGB(...(coast ? [2.2, 4.8, 5.4] : tokyo ? [0.25, 0.73, 1.5] : [1.15, 0.58, 0.38]));
    }
  }
  const { rail, pendant, finish, dial } = craft();
  const { jamb, sill, top } = profile;
  const w = room.slot.width / 2;
  const rng = townRandom(
    Array.from(room.slot.tileId + ':jamb').reduce((s, c) => Math.imul(s, 31) + c.charCodeAt(0), blueprint.meta.seed),
  );
  for (const sign of [-1, 1]) {
    const x = sign * jamb + (profile.offset ?? 0),
      mid = (x + sign * w) / 2,
      span = w - sign * x;
    if (profile.portal) {
      // Preserve the colonnade, patio and the original neon above the entry.
      const side = sign * (w - 0.12);
      rail(side, top / 2, 0.09, 0.125, top, 0.17, frame);
      for (const h of [0.18, top - 0.15]) rail(side, h, 0.1, 0.165, 0.065, 0.19, edge);
      if (market) pendant(side, top - 0.48, 0.29, 0.19, frame, light);
      if (tokyo) rail(side, top / 2, 0.18, 0.032, top, 0.02, light, true);
      continue;
    }
    // Deep reveals, folded edge, toe kick and metal rail.
    rail(x, top / 2, 0.036, 0.1, top, 0.19, frame);
    rail(x + sign * 0.04, top / 2, 0.135, 0.017, top, 0.012, edge);
    rail(mid, sill, 0.079, span, 0.078, 0.22, frame);
    rail(mid, sill + 0.04, 0.17, span, 0.012, 0.032, edge);
    rail(mid, 0.095, 0.061, span, 0.16, 0.12, frame);
    rail(mid, top - 0.048, 0.082, span, 0.094, 0.2, frame);
    if (ny) {
      rail(x, 1.16, 0.195, 0.032, 0.59, 0.035, edge);
      for (const h of [0.89, 1.43]) rail(x, h, 0.15, 0.045, 0.035, 0.1, edge);
      for (let i = 0; i < 6; i++)
        rail(x + sign * (0.12 + (i * (span - 0.2)) / 5), top - 0.223, 0.065, 0.022, 0.35, 0.034, edge);
      rail(mid, top - 0.4, 0.06, span, 0.033, 0.042, frame);
      for (let i = 0; i < 4; i++) rail(mid, 0.16 + i * 0.065, 0.13, span, 0.014, 0.025, edge);
    } else if (tokyo) {
      for (let i = 0; i < 3; i++)
        rail(sign * (w - 0.17 - i * 0.069), top / 2, 0.12, 0.04, top, 0.24, i === 1 ? light : edge, i === 1);
      rail(mid, top - 0.123, 0.15, span, 0.028, 0.043, light, true);
      rail(x, top / 2, 0.14, 0.023, top, 0.02, light, true);
      rail(mid, sill + 0.11, 0.065, span, 0.014, 0.016, edge);
    } else if (coast) {
      for (let i = 0; i < 6; i++) rail(mid, top - 0.12 - i * 0.091, 0.134, span, 0.038, 0.233, frame, false, 0.35);
      for (let i = 0; i < 7; i++)
        rail(x + sign * (0.16 + (i * (span - 0.27)) / 6), top - 0.35, 0.24, 0.018, 0.64, 0.018, edge);
      for (let i = 0; i < 4; i++) rail(mid, 0.145 + i * 0.077, 0.096, span, 0.063, 0.06, i % 2 ? 0xe5c592 : frame);
    } else {
      for (let i = 0; i < 9; i++) {
        const cx = x + sign * (((i + 0.5) * span) / 9);
        rail(cx, top - 0.24, 0.068, 0.04, 0.47, 0.072, frame);
        rail(cx, top - 0.25, 0.109, 0.09, 0.04, 0.016, edge);
      }
      for (let i = 0; i < 3; i++) rail(mid, top - 0.06 - i * 0.195, 0.074, span, 0.04, 0.072, frame);
      rail(mid, top + 0.08, 0.22, 0.05, 0.055, 0.46, frame);
      pendant(mid, top - 0.3, 0.38, 0.19, 0x542111, light);
    }
  }
  // Distinct interior ceiling silhouettes visible above the counter, clear of seated heads.
  const y = room.slot.height - 0.52;
  for (let n = 0; n < 3; n++) {
    const z = -1.9 - n * 1.83;
    for (const x of [-0.89, 0.89]) rail(x, y + 0.28, z, 0.016, 0.55, 0.016, frame);
    if (market) {
      const spread = id === 'mod_ramen_shop' ? 0.65 : 0.93;
      for (const x of [-spread, spread]) pendant(x, y - 0.26, z, 0.2, frame, light);
      rail(0, y + 0.025, z, 2.65, 0.056, 0.08, frame);
    } else if (tokyo) {
      rail(0, y, z, 2.46, 0.063, 0.08, frame);
      rail(0, y - 0.03, z + 0.02, 2.4, 0.036, 0.058, n === 1 ? 0xff70ac : light, true);
      for (const x of [-1.2, 1.2]) rail(x, y + 0.18, z, 0.02, 0.36, 0.02, edge);
    } else if (coast) {
      for (let i = 0; i < 7; i++)
        rail(0.35, y, z - i * 0.185, 2.8, 0.052, 0.108, i % 2 ? 0xf0d4a0 : frame, false, 0.22);
      for (const x of [-0.98, 1.68]) rail(x, y + 0.11, z - 0.54, 0.045, 0.16, 1.4, edge);
    } else {
      rail(0.25, y, z, 2.74, 0.106, 0.16, frame);
      if (id === 'mod_ramen_shop' && n === 2) {
        rail(0.2, y - 0.19, z, 0.035, 0.34, 0.04, edge);
        dial(0.2, y - 0.59, z, 0.265, 0xffe4b0, 0x261909, true);
      }
      for (const x of [-1, 1.5]) {
        rail(x, y + 0.13, z, 0.04, 0.31, 0.045, edge);
        rail(x, y - 0.07, z, 0.163, 0.06, 0.16, edge);
      }
    }
  }
  if (id === 'mod_corner_cafe') {
    // Recessed millwork around the alcove, respecting the rear storage door.
    const cx = -0.74;
    for (let i = 0; i < 14; i++) {
      const x = cx - 0.65 + i * 0.1;
      rail(
        x,
        1.65,
        -7.03,
        0.087,
        2.96,
        0.052,
        i % 3 === 0 ? frame : new Color(frame).multiplyScalar(0.73 + rng() * 0.24),
      );
    }
    for (const h of [0.38, 2.89]) rail(cx, h, -6.99, 1.38, 0.021, 0.045, edge);
    if (ny) dial(cx, 2.02, -6.95, 0.37, 0xfbe8c3, 0x382013, true);
    if (coast) dial(cx, 1.79, -6.94, 0.52, 0x28949b, 0xfff1c6, false);
    if (market) for (let i = 0; i < 10; i++) rail(cx, 0.52 + i * 0.246, -6.974, 1.39, 0.038, 0.09, edge);
    if (tokyo) for (const x of [-1.31, -1.18, -1.05]) rail(x, 1.61, -6.987, 0.033, 2.16, 0.021, light, true);
  }
  return finish();
}
