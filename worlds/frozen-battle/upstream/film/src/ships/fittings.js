// Larger fittings shared by every ship: gun turrets, engines, hangar bays, hull lettering.
import * as THREE from 'three';
import { rng } from '../gfx/noise.js';
import { part, merge, paint, box, cyl, torus, lathe, chamferBox, V } from './geo.js';
import { glowMat } from './hullmat.js';

const H = Math.PI / 2;

let glowGeo;
export function glow(color, size) {
  glowGeo ||= new THREE.PlaneGeometry(1, 1);
  const m = new THREE.Mesh(glowGeo, new THREE.ShaderMaterial({
    uniforms: { uColor: { value: color }, uSize: { value: size } },
    vertexShader: `uniform float uSize; varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0;
      vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float s = uSize * length(modelMatrix[0].xyz);
      mv.xyz *= 1.0 - min(s * 0.2 / max(length(mv.xyz), 0.001), 0.5); mv.xy += position.xy * s; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; varying vec2 vU; void main(){ float d = length(vU);
      gl_FragColor = vec4(uColor * (pow(max(1.0 - d, 0.0), 3.0) + smoothstep(0.2, 0.09, d) * 0.8), 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  m.frustumCulled = false;
  return m;
}

// a heavy turret: barbette, armoured house, `guns` barrels. Returns parts for the windowless hull material
// and records fittings on the dresser.
export function turret(dresser, pal, x, y, z, s = 1, flip = 1, yaw = 0, guns = 3, pitch = 0) {
  const t = pal.hull.clone(), d = pal.dark.clone(), l = pal.light.clone();
  const parts = [
    part(cyl(2.45 * s, 2.8 * s, 0.7 * s, 24), d, [0, 0.35 * s, 0]),
    part(torus(2.35 * s, 0.16 * s, 6, 32), l, [0, 0.74 * s, 0], [H, 0, 0]),
    part(chamferBox(4.2 * s, 1.5 * s, 3.6 * s, 0.5 * s), t, [-0.2 * s, 1.6 * s, 0]),
    part(chamferBox(2.6 * s, 0.55 * s, 2.6 * s, 0.2 * s), l, [-0.8 * s, 2.5 * s, 0]),
    part(chamferBox(1.2 * s, 0.9 * s, 3.2 * s, 0.25 * s), d, [1.9 * s, 1.55 * s, 0]),
    part(cyl(0.3 * s, 0.3 * s, 4.9 * s, 12), d, [-0.9 * s, 1.9 * s, 0], [H, 0, 0]),
    part(chamferBox(0.9 * s, 0.6 * s, 0.7 * s, 0.14 * s), l, [-0.9 * s, 1.9 * s, 2.5 * s]),
    part(chamferBox(0.9 * s, 0.6 * s, 0.7 * s, 0.14 * s), l, [-0.9 * s, 1.9 * s, -2.5 * s]),
  ];
  for (let i = 0; i < guns; i++) {
    const bz = (i - (guns - 1) / 2) * 1.0 * s;
    const barrel = [
      part(cyl(0.3 * s, 0.36 * s, 1.4 * s, 12), t, [3.0 * s, 1.6 * s, bz], [0, 0, H]),
      part(cyl(0.17 * s, 0.2 * s, 4.6 * s, 10), d, [5.6 * s, 1.6 * s, bz], [0, 0, H]),
      part(cyl(0.24 * s, 0.24 * s, 0.55 * s, 10), l, [6.1 * s, 1.6 * s, bz], [0, 0, H]),
      part(cyl(0.25 * s, 0.25 * s, 0.7 * s, 10), d, [7.9 * s, 1.6 * s, bz], [0, 0, H]),
      part(box(0.18 * s, 0.56 * s, 0.1 * s), d, [8.0 * s, 1.6 * s, bz]),
    ];
    // elevate about the trunnion (see HINGE and RISE in gunnery.js)
    if (pitch) for (const g of barrel) g.translate(-2.4 * s, -1.6 * s, 0).rotateZ(pitch).translate(2.4 * s, 1.6 * s, 0);
    parts.push(...barrel);
  }
  const g = merge(parts);
  const m = new THREE.Matrix4().makeRotationY(yaw);
  if (flip < 0) m.premultiply(new THREE.Matrix4().makeRotationX(Math.PI));
  m.setPosition(x, y, z);
  g.applyMatrix4(m);
  // hatches, vents and rails on the house
  const r = dresser.r;
  const up = V(0, flip, 0), fwd = V(1, 0, 0).applyAxisAngle(V(0, 1, 0), yaw);
  for (let i = 0; i < 16; i++) {
    const p = V((r() - 0.5) * 3.4 * s - 0.4 * s, 2.38 * s, (r() - 0.5) * 3.0 * s).applyMatrix4(m);
    const k = (0.25 + r() * 0.5) * s;
    dresser.put(['hatch', 'vent', 'panelBox', 'block', 'dome', 'whips'][Math.floor(r() * 6)], p, up, fwd, k, k * 0.8, k, (Math.floor(r() * 4) * Math.PI) / 2);
  }
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const p = V(Math.cos(a) * 3.1 * s, 0.05, Math.sin(a) * 3.1 * s).applyMatrix4(m);
    const tang = V(-Math.sin(a), 0, Math.cos(a)).applyAxisAngle(V(0, 1, 0), yaw);
    dresser.put('rail', p, up, tang, 1.4 * s, 1.4 * s, s);
  }
  return g;
}

// ion exhaust: a soft cone with shock diamonds, brightest at the nozzle
let plumeGeo;
function plume(color, R) {
  if (!plumeGeo) {
    plumeGeo = new THREE.CylinderGeometry(1, 0.42, 1, 40, 24, true);
    plumeGeo.rotateZ(-H);
    plumeGeo.translate(-0.5, 0, 0);
  }
  const m = new THREE.Mesh(plumeGeo, new THREE.ShaderMaterial({
    uniforms: { uColor: { value: color.clone().multiplyScalar(0.16) } },
    vertexShader: `varying vec3 vN, vV; varying float vU;
      void main(){ vU = -position.x; vec3 p = position; float taper = mix(0.62, 0.24, vU) / mix(0.42, 1.0, vU); p.yz *= taper;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * vec3(0.0, position.y, position.z)); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; varying vec3 vN, vV; varying float vU;
      void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);
        float diamonds = 0.7 + 0.5 * pow(abs(sin(vU * 26.0)), 6.0) * (1.0 - vU);
        gl_FragColor = vec4(uColor * f * pow(1.0 - vU, 2.4) * diamonds * smoothstep(0.0, 0.03, vU), 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  }));
  m.scale.set(R * 8, R, R);
  m.frustumCulled = false;
  return m;
}

// engines at the stern (pointing -x). list: [y, z, radius]
export function engines(pal, x, list, color) {
  const parts = [], extras = new THREE.Group();
  const hot = glowMat(color.r, color.g, color.b);
  const dim = glowMat(color.r * 0.22, color.g * 0.22, color.b * 0.22);
  for (const [y, z, R] of list) {
    const bell = lathe([[R * 0.62, 0], [R * 0.8, R * 0.45], [R * 0.98, R * 1.15], [R * 1.07, R * 1.35], [R * 0.98, R * 1.38], [R * 0.88, R * 1.12], [R * 0.7, R * 0.45], [R * 0.52, R * 0.06]], 40);
    parts.push(part(bell, pal.dark, [x, y, z], [0, 0, H]));
    parts.push(part(cyl(R * 0.92, R * 1.02, R * 0.5, 32), pal.hull, [x + R * 0.2, y, z], [0, 0, H]));
    for (const [off, rad, thick] of [[0.15, 0.95, 0.08], [0.55, 0.86, 0.05], [0.95, 0.99, 0.06], [1.32, 1.07, 0.04]]) {
      parts.push(part(torus(R * rad, R * thick, 6, 40), pal.light, [x - R * off, y, z], [0, H, 0]));
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, cy = Math.cos(a), sz = Math.sin(a);
      parts.push(part(box(R * 1.1, R * 0.07, R * 0.12), i % 2 ? pal.dark : pal.light, [x - R * 0.55, y + cy * R * 0.93, z + sz * R * 0.93], [a, 0, 0]));
      parts.push(part(cyl(R * 0.028, R * 0.028, R * 1.3, 6), pal.hull, [x - R * 0.45, y + Math.cos(a + 0.2) * R * 1.04, z + Math.sin(a + 0.2) * R * 1.04], [0, 0, H + 0.16 * cy]));
    }
    const core = new THREE.Mesh(paint(new THREE.CircleGeometry(R * 0.56, 32), 1), hot);
    core.rotation.y = -H; core.position.set(x - R * 0.1, y, z);
    const throat = new THREE.Mesh(paint(new THREE.CylinderGeometry(R * 0.78, R * 0.54, R * 0.7, 32, 1, true), 1), dim);
    throat.rotation.z = H; throat.position.set(x - R * 0.42, y, z);
    throat.material.side = THREE.BackSide;
    for (let k = 1; k <= 3; k++) {
      const ring = new THREE.Mesh(paint(new THREE.TorusGeometry(R * (0.18 + k * 0.1), R * 0.018, 4, 32), 1), hot);
      ring.rotation.y = H; ring.position.set(x - R * (0.14 + k * 0.03), y, z);
      extras.add(ring);
    }
    const halo = glow(color.clone().multiplyScalar(0.05), R * 3.4);
    halo.position.set(x - R * 0.5, y, z);
    const jet = plume(color, R);
    jet.position.set(x - R * 0.2, y, z);
    extras.add(core, throat, halo, jet);
  }
  return { parts, extras };
}

// a lit hangar mouth on a flat face looking along +z or -z (side = ±1)
export function hangar(pal, cx, cy, cz, w, h, side, seed) {
  const r = rng(seed);
  const parts = [];
  const lamps = [], dimLamps = [];
  const z = (d) => cz + side * d;
  parts.push(
    part(chamferBox(w + 1.2, 0.5, 1.4, 0.14), pal.light, [cx, cy + h / 2 + 0.2, z(0.4)]),
    part(chamferBox(w + 1.2, 0.5, 1.7, 0.14), pal.light, [cx, cy - h / 2 - 0.2, z(0.55)]),
    part(chamferBox(0.55, h + 0.9, 1.3, 0.14), pal.hull, [cx - w / 2 - 0.3, cy, z(0.35)]),
    part(chamferBox(0.55, h + 0.9, 1.3, 0.14), pal.hull, [cx + w / 2 + 0.3, cy, z(0.35)]),
  );
  const back = new THREE.PlaneGeometry(w, h);
  if (side < 0) back.rotateY(Math.PI);
  parts.push(part(back, pal.dark.clone().multiplyScalar(0.35), [0, 0, 0]));
  parts[parts.length - 1].translate(cx, cy, z(0.05));
  // inner ribs, gantries, deck lighting
  for (let i = 0; i <= 8; i++) {
    const x = cx - w / 2 + (i / 8) * w;
    parts.push(part(box(0.09, h, 0.12), pal.hull, [x, cy, z(0.14)]));
    if (i < 8) {
      lamps.push(part(box(0.5, 0.045, 0.05), 1, [x + w / 16, cy + h / 2 - 0.16, z(0.2 + r() * 0.3)]));
      dimLamps.push(part(box(0.16, h * 0.3, 0.03), 1, [x + w / 16, cy + (r() - 0.5) * h * 0.3, z(0.09)]));
    }
  }
  for (const gy of [-0.12, 0.22]) parts.push(part(box(w, 0.06, 0.5), pal.hull, [cx, cy + h * gy, z(0.3)]));
  for (let i = 0; i < 24; i++) lamps.push(part(box(0.07, 0.03, 0.07), 1, [cx - w / 2 + ((i + 0.5) / 24) * w, cy - h / 2 + 0.08, z(1.3)]));
  // parked craft
  for (let i = 0; i < 4; i++) {
    const px = cx - w * 0.36 + i * w * 0.24, py = cy - h / 2 + 0.36;
    parts.push(
      part(chamferBox(0.8, 0.24, 0.4, 0.08), pal.light, [px, py, z(0.7)]), part(box(0.34, 0.04, 1.0), pal.hull, [px - 0.1, py - 0.02, z(0.7)]),
      part(box(0.2, 0.2, 0.05), pal.accent, [px - 0.34, py + 0.18, z(0.7)]),
    );
  }
  for (let i = 0; i < 40; i++) parts.push(part(box(0.1 + r() * 0.3, 0.08 + r() * 0.25, 0.1 + r() * 0.2), pal.dark, [cx + (r() - 0.5) * w, cy - h / 2 + 0.15 + r() * h * 0.5, z(0.2)]));
  const group = new THREE.Group();
  group.add(new THREE.Mesh(merge(lamps), glowMat(4.5, 3.6, 2.4)));
  group.add(new THREE.Mesh(merge(dimLamps), glowMat(0.55, 0.4, 0.22)));
  return { parts, extras: group };
}

// painted lettering on its own smooth plate. normal is ±z.
export function lettering(text, cx, cy, cz, height, side, color = 'rgba(232,228,216,0.92)') {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const font = '700 200px "Arial Narrow", "Roboto Condensed", Arial, sans-serif';
  ctx.font = font;
  const wide = Math.ceil(ctx.measureText(text).width) + 80;
  c.width = wide; c.height = 256;
  ctx.font = font; ctx.fillStyle = color; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
  ctx.fillText(text, wide / 2, 134);
  // stencil gaps and wear
  const r = rng(text.length * 77);
  ctx.globalCompositeOperation = 'destination-out';
  for (let x = 90; x < wide; x += 96) ctx.fillRect(x, 0, 7, 256);
  for (let i = 0; i < 700; i++) { ctx.globalAlpha = r() * 0.7; ctx.fillRect(r() * wide, r() * 256, 1 + r() * 14, 1 + r() * 4); }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  const w = (height * wide) / 256;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, height), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.6, metalness: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  mesh.position.set(cx, cy, cz);
  if (side < 0) mesh.rotation.y = Math.PI;
  mesh.receiveShadow = true;
  return { mesh, width: w };
}
