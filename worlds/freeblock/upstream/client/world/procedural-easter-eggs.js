// FreeBlock Day 2 — Zero-KB Procedural High-Contrast Easter Egg Slot Modules.
// Pure Three.js geometry + PBR/emissive materials; fits strictly inside any slot's
// local coordinate frame: X in [-W/2, +W/2], Y in [0, H], Z in [-D, 0].
import {
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  EdgesGeometry,
  Group,
  IcosahedronGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  PlaneGeometry,
  PointLight,
  SRGBColorSpace,
  TorusGeometry,
} from 'three';

function resolveDims(slotSpec) {
  const d = slotSpec?.dimensions || slotSpec || {};
  return {
    width: Math.max(2.5, Number(d.width) || 8.0),
    depth: Math.max(2.5, Number(d.depth) || 7.0),
    height: Math.max(2.2, Number(d.height) || 3.4),
  };
}

function makeCanvasTexture(width, height, drawFn) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  drawFn(ctx, width, height);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildSignTexture() {
  return makeCanvasTexture(1024, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#090d1a');
    grad.addColorStop(0.5, '#13102a');
    grad.addColorStop(1, '#091a24');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#38f8e8';
    ctx.lineWidth = 8;
    ctx.strokeRect(14, 14, w - 28, h - 28);

    ctx.strokeStyle = '#ff2e93';
    ctx.lineWidth = 4;
    ctx.strokeRect(28, 28, w - 56, h - 56);

    ctx.font = '900 84px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#38f8e8';
    ctx.shadowBlur = 26;
    ctx.fillStyle = '#e6fffe';
    ctx.fillText('NEON 24H VENDING', w * 0.5, h * 0.44);

    ctx.font = '700 34px ui-monospace, monospace';
    ctx.shadowColor = '#ff2e93';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#ff9fd0';
    ctx.fillText('CYBER DRINKS  ·  RAMEN  ·  HYPER COFFEE', w * 0.5, h * 0.78);
  });
}

function buildVendingDisplayTexture(accentHex, secondaryHex) {
  return makeCanvasTexture(256, 384, (ctx, w, h) => {
    ctx.fillStyle = '#0e1624';
    ctx.fillRect(0, 0, w, h);

    const rows = 5;
    const cols = 5;
    const padX = 16;
    const padY = 20;
    const rowH = (h - padY * 2) / rows;
    const colW = (w - padX * 2) / cols;
    const palette = [accentHex, secondaryHex, '#ffe066', '#49f2df', '#ff5ea8', '#f8fafc'];

    for (let r = 0; r < rows; r++) {
      const shelfY = padY + (r + 1) * rowH - 4;
      ctx.fillStyle = '#243248';
      ctx.fillRect(10, shelfY, w - 20, 6);
      ctx.fillStyle = accentHex;
      ctx.fillRect(10, shelfY - 2, w - 20, 2);

      for (let c = 0; c < cols; c++) {
        const cx = padX + c * colW + 4;
        const cy = padY + r * rowH + 10;
        const canW = colW - 10;
        const canH = rowH - 18;
        ctx.fillStyle = palette[(r * 3 + c) % palette.length];
        ctx.fillRect(cx, cy, canW, canH);
        ctx.fillStyle = 'rgba(255,255,255,0.42)';
        ctx.fillRect(cx + 3, cy + 3, Math.max(3, canW * 0.25), canH - 6);
      }
    }
  });
}

function buildGalleryGridTexture() {
  return makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#080b14';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(56, 248, 232, 0.22)';
    ctx.lineWidth = 2;
    const step = 32;
    for (let x = 0; x <= w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.35)';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, w - 36, h - 36);
  });
}

function markShadows(mesh, cast = true, receive = true) {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

/**
 * Easter Egg #1: Neon Vending Hub (`egg_vending_hub`)
 * High-contrast retro-futuristic automated drink & snack alcove with illuminated canopy,
 * five colorful vending machines, reflective deck, and neon signage.
 */
export function createVendingHubEasterEgg(slotSpec) {
  const { width, depth, height } = resolveDims(slotSpec);
  const root = new Group();
  root.name = 'egg_vending_hub';
  root.userData.moduleId = 'egg_vending_hub';
  root.userData.label = 'Neon Vending Hub';

  const padX = 0.08;
  const padZ = 0.08;
  const usableW = width - padX * 2;
  const usableD = depth - padZ * 2;
  const usableH = height - 0.04;

  const deckMat = new MeshStandardMaterial({
    color: 0x151c28,
    roughness: 0.24,
    metalness: 0.72,
  });
  const wallMat = new MeshStandardMaterial({
    color: 0x182030,
    roughness: 0.45,
    metalness: 0.35,
  });
  const canopyMat = new MeshStandardMaterial({
    color: 0x101724,
    roughness: 0.32,
    metalness: 0.78,
  });
  const cyanNeonMat = new MeshStandardMaterial({
    color: 0x38f8e8,
    emissive: new Color(0x28f0e0),
    emissiveIntensity: 2.6,
    roughness: 0.2,
    metalness: 0.1,
  });
  const pinkNeonMat = new MeshStandardMaterial({
    color: 0xff3b9a,
    emissive: new Color(0xff2e93),
    emissiveIntensity: 2.5,
    roughness: 0.2,
    metalness: 0.1,
  });
  const goldNeonMat = new MeshStandardMaterial({
    color: 0xffcf54,
    emissive: new Color(0xffbe3b),
    emissiveIntensity: 2.2,
    roughness: 0.2,
    metalness: 0.1,
  });

  // Reflective dark deck floor sitting cleanly on Y = 0.
  const deckH = 0.12;
  const deck = markShadows(new Mesh(new BoxGeometry(usableW, deckH, usableD), deckMat), false, true);
  deck.position.set(0, deckH / 2, -depth / 2);
  root.add(deck);

  // Front neon floor trim strip.
  const frontTrim = new Mesh(new BoxGeometry(usableW - 0.06, 0.04, 0.06), cyanNeonMat);
  frontTrim.position.set(0, deckH + 0.02, -padZ - 0.04);
  root.add(frontTrim);

  // Architectural alcove shell (rear wall + side walls + ceiling soffit).
  const wallT = 0.14;
  const backWall = markShadows(new Mesh(new BoxGeometry(usableW, usableH - deckH, wallT), wallMat));
  backWall.position.set(0, deckH + (usableH - deckH) / 2, -depth + padZ + wallT / 2);
  root.add(backWall);

  for (const side of [-1, 1]) {
    const sideWall = markShadows(new Mesh(new BoxGeometry(wallT, usableH - deckH, usableD), wallMat));
    sideWall.position.set(side * (usableW / 2 - wallT / 2), deckH + (usableH - deckH) / 2, -depth / 2);
    root.add(sideWall);

    // Vertical neon accent pillar strips near entrance.
    const pillarStrip = new Mesh(
      new BoxGeometry(0.05, usableH - 0.5, 0.05),
      side < 0 ? cyanNeonMat : pinkNeonMat,
    );
    pillarStrip.position.set(side * (usableW / 2 - wallT - 0.04), deckH + (usableH - 0.5) / 2, -padZ - 0.18);
    root.add(pillarStrip);
  }

  // Overhead canopy + glowing light ribs.
  const canopyH = 0.24;
  const canopy = markShadows(new Mesh(new BoxGeometry(usableW, canopyH, usableD), canopyMat));
  canopy.position.set(0, usableH - canopyH / 2, -depth / 2);
  root.add(canopy);

  const ribCount = 4;
  const animatedRibs = [];
  for (let i = 0; i < ribCount; i++) {
    const frac = (i + 0.5) / ribCount;
    const zPos = -padZ - 0.55 - frac * (usableD - 1.1);
    const ribMat = (i % 2 === 0 ? cyanNeonMat : pinkNeonMat).clone();
    const rib = new Mesh(new BoxGeometry(usableW - 0.6, 0.045, 0.08), ribMat);
    rib.position.set(0, usableH - canopyH - 0.03, zPos);
    root.add(rib);
    animatedRibs.push({ mat: ribMat, phase: i * 1.1, base: 2.3 });
  }

  // Front illuminated marquee lightbox sign.
  const signW = Math.min(usableW - 0.5, 6.4);
  const signH = Math.min(0.72, usableH * 0.22);
  const signBox = markShadows(new Mesh(new BoxGeometry(signW, signH, 0.16), canopyMat));
  signBox.position.set(0, usableH - canopyH - signH / 2 + 0.04, -padZ - 0.1);
  root.add(signBox);

  const signTex = buildSignTexture();
  const signFaceMat = new MeshStandardMaterial({
    color: 0xffffff,
    map: signTex,
    emissive: new Color(0xffffff),
    emissiveMap: signTex,
    emissiveIntensity: 1.8,
    roughness: 0.25,
    metalness: 0.1,
  });
  const signFace = new Mesh(new PlaneGeometry(signW - 0.08, signH - 0.08), signFaceMat);
  signFace.position.set(0, signBox.position.y, signBox.position.z + 0.085);
  root.add(signFace);

  // Row of 5 vibrant vending machines recessed neatly along the back bay.
  const machineStyles = [
    { body: 0x0e63d8, accent: '#38f8e8', secondary: '#ff4da6' },
    { body: 0xd9264f, accent: '#ffcf54', secondary: '#38f8e8' },
    { body: 0x10a396, accent: '#e0ff4f', secondary: '#ff4da6' },
    { body: 0xe68a19, accent: '#ffffff', secondary: '#38f8e8' },
    { body: 0x7b3fe4, accent: '#ff4da6', secondary: '#49f2df' },
  ];
  const machineCount = machineStyles.length;
  const bayW = usableW - 0.8;
  const gap = 0.14;
  const machW = Math.min(1.22, (bayW - gap * (machineCount - 1)) / machineCount);
  const machH = Math.min(2.05, usableH - canopyH - signH - 0.15);
  const machD = Math.min(0.95, usableD * 0.22);
  const rowSpan = machineCount * machW + (machineCount - 1) * gap;
  const machZ = -Math.min(depth - padZ - wallT - machD / 2 - 0.25, depth * 0.58);

  const darkTrimMat = new MeshStandardMaterial({ color: 0x141820, roughness: 0.4, metalness: 0.65 });

  machineStyles.forEach((style, idx) => {
    const mx = -rowSpan / 2 + machW / 2 + idx * (machW + gap);
    const machineGroup = new Group();
    machineGroup.position.set(mx, deckH, machZ);

    const bodyMat = new MeshStandardMaterial({
      color: style.body,
      roughness: 0.34,
      metalness: 0.48,
    });
    const body = markShadows(new Mesh(new BoxGeometry(machW, machH, machD), bodyMat));
    body.position.y = machH / 2;
    machineGroup.add(body);

    // Glowing product showcase display window.
    const dispTex = buildVendingDisplayTexture(style.accent, style.secondary);
    const dispMat = new MeshStandardMaterial({
      color: 0xffffff,
      map: dispTex,
      emissive: new Color(0xffffff),
      emissiveMap: dispTex,
      emissiveIntensity: 1.55,
      roughness: 0.18,
      metalness: 0.1,
    });
    const dispW = machW * 0.72;
    const dispH = machH * 0.56;
    const display = new Mesh(new PlaneGeometry(dispW, dispH), dispMat);
    display.position.set(-machW * 0.08, machH * 0.63, machD / 2 + 0.008);
    machineGroup.add(display);

    // Keypad / coin panel on right side.
    const keypad = new Mesh(new BoxGeometry(machW * 0.16, machH * 0.3, 0.03), darkTrimMat);
    keypad.position.set(machW * 0.36, machH * 0.58, machD / 2 + 0.01);
    machineGroup.add(keypad);

    // Glowing push-button LED bar.
    const ledMat = new MeshStandardMaterial({
      color: style.accent,
      emissive: new Color(style.accent),
      emissiveIntensity: 2.2,
    });
    const led = new Mesh(new BoxGeometry(machW * 0.1, 0.12, 0.035), ledMat);
    led.position.set(machW * 0.36, machH * 0.64, machD / 2 + 0.018);
    machineGroup.add(led);

    // Lower pickup chute.
    const chute = new Mesh(new BoxGeometry(machW * 0.72, machH * 0.18, 0.05), darkTrimMat);
    chute.position.set(0, machH * 0.2, machD / 2 + 0.01);
    machineGroup.add(chute);

    // Top crown glowing bar.
    const crown = new Mesh(new BoxGeometry(machW * 0.9, 0.05, 0.04), ledMat);
    crown.position.set(0, machH - 0.05, machD / 2 + 0.012);
    machineGroup.add(crown);

    root.add(machineGroup);
  });

  // Two sleek glowing standing bistro tables + neon recycling bin near the front patio bay.
  const tableZ = Math.min(-padZ - 1.15, machZ + machD / 2 + 1.5);
  for (const side of [-1, 1]) {
    const tx = side * Math.min(usableW * 0.28, 2.1);
    const pole = markShadows(new Mesh(new CylinderGeometry(0.05, 0.07, 1.02, 16), darkTrimMat));
    pole.position.set(tx, deckH + 0.51, tableZ);
    root.add(pole);

    const top = markShadows(new Mesh(new CylinderGeometry(0.38, 0.38, 0.06, 24), canopyMat));
    top.position.set(tx, deckH + 1.04, tableZ);
    root.add(top);

    const ring = new Mesh(new TorusGeometry(0.38, 0.018, 10, 28), side < 0 ? goldNeonMat : cyanNeonMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(tx, deckH + 1.04, tableZ);
    root.add(ring);
  }

  // Interior neon bay lights for rich reflections on street & machines.
  const leftLight = new PointLight(0x38f8e8, 12.0, 14, 1.6);
  leftLight.position.set(-usableW * 0.24, usableH - 0.65, -depth * 0.35);
  root.add(leftLight);

  const rightLight = new PointLight(0xff3b9a, 11.0, 14, 1.6);
  rightLight.position.set(usableW * 0.24, usableH - 0.65, -depth * 0.35);
  root.add(rightLight);

  root.userData.animate = elapsed => {
    for (const r of animatedRibs) {
      r.mat.emissiveIntensity = r.base + Math.sin(elapsed * 2.6 + r.phase) * 0.55;
    }
    signFaceMat.emissiveIntensity = 1.65 + Math.sin(elapsed * 3.1) * 0.25;
  };

  return root;
}

/**
 * Easter Egg #2: Giant Glowing Cyber Cube Sculpture Gallery (`egg_cyber_cube`)
 * Obsidian exhibition pavilion framing a levitating, counter-rotating nested neon
 * cyber-cube sculpture with orbiting energy rings and glowing core.
 */
export function createCyberCubeEasterEgg(slotSpec) {
  const { width, depth, height } = resolveDims(slotSpec);
  const root = new Group();
  root.name = 'egg_cyber_cube';
  root.userData.moduleId = 'egg_cyber_cube';
  root.userData.label = 'Cyber Cube Gallery';

  const pad = 0.08;
  const usableW = width - pad * 2;
  const usableD = depth - pad * 2;
  const usableH = height - 0.04;
  const centerZ = -depth / 2;

  const obsidianMat = new MeshStandardMaterial({
    color: 0x0b101b,
    roughness: 0.22,
    metalness: 0.78,
  });
  const frameMat = new MeshStandardMaterial({
    color: 0x161f30,
    roughness: 0.32,
    metalness: 0.82,
  });
  const cyanGlowMat = new MeshStandardMaterial({
    color: 0x3ef8ea,
    emissive: new Color(0x22f3e6),
    emissiveIntensity: 3.0,
    roughness: 0.15,
    metalness: 0.1,
  });
  const violetGlowMat = new MeshStandardMaterial({
    color: 0xc084fc,
    emissive: new Color(0x9333ea),
    emissiveIntensity: 2.8,
    roughness: 0.18,
    metalness: 0.2,
  });

  // Obsidian exhibition plinth resting on Y = 0.
  const floorH = 0.14;
  const floor = markShadows(new Mesh(new BoxGeometry(usableW, floorH, usableD), obsidianMat), false, true);
  floor.position.set(0, floorH / 2, centerZ);
  root.add(floor);

  // Rear gallery grid backdrop wall for dramatic neon contrast.
  const gridTex = buildGalleryGridTexture();
  const backdropMat = new MeshStandardMaterial({
    color: 0x1a2438,
    map: gridTex,
    emissive: new Color(0x4af0ff),
    emissiveMap: gridTex,
    emissiveIntensity: 0.85,
    roughness: 0.45,
    metalness: 0.3,
  });
  const backWall = markShadows(new Mesh(new BoxGeometry(usableW - 0.12, usableH - floorH, 0.14), backdropMat));
  backWall.position.set(0, floorH + (usableH - floorH) / 2, -depth + pad + 0.08);
  root.add(backWall);

  // Subtle dark interior side panels so no sky leaks through the side alcoves.
  for (const side of [-1, 1]) {
    const sidePanel = markShadows(new Mesh(new BoxGeometry(0.1, usableH - floorH, usableD * 0.72), obsidianMat));
    sidePanel.position.set(
      side * (usableW / 2 - 0.07),
      floorH + (usableH - floorH) / 2,
      -depth + pad + (usableD * 0.72) / 2,
    );
    root.add(sidePanel);
  }

  // 4 sleek exhibition corner pillars + top portal frame.
  const pillarW = 0.22;
  const pillarPositions = [
    [-usableW / 2 + pillarW / 2, -pad - pillarW / 2],
    [usableW / 2 - pillarW / 2, -pad - pillarW / 2],
    [-usableW / 2 + pillarW / 2, -depth + pad + pillarW / 2],
    [usableW / 2 - pillarW / 2, -depth + pad + pillarW / 2],
  ];
  for (const [px, pz] of pillarPositions) {
    const pillar = markShadows(new Mesh(new BoxGeometry(pillarW, usableH - floorH, pillarW), frameMat));
    pillar.position.set(px, floorH + (usableH - floorH) / 2, pz);
    root.add(pillar);
  }

  const beamH = 0.18;
  const frontBeam = markShadows(new Mesh(new BoxGeometry(usableW, beamH, 0.22), frameMat));
  frontBeam.position.set(0, usableH - beamH / 2, -pad - 0.11);
  root.add(frontBeam);

  const frontBeamGlow = new Mesh(new BoxGeometry(usableW - 0.5, 0.04, 0.04), cyanGlowMat);
  frontBeamGlow.position.set(0, usableH - beamH - 0.015, -pad - 0.02);
  root.add(frontBeamGlow);

  const ceilingFrame = markShadows(new Mesh(new BoxGeometry(usableW, 0.1, usableD), obsidianMat));
  ceilingFrame.position.set(0, usableH - 0.05, centerZ);
  root.add(ceilingFrame);

  // Illuminated circular levitation pedestal directly beneath the floating sculpture.
  const pedRadius = Math.min(usableW, usableD) * 0.28;
  const ped = markShadows(new Mesh(new CylinderGeometry(pedRadius, pedRadius * 1.12, 0.16, 36), frameMat));
  ped.position.set(0, floorH + 0.08, centerZ + 0.35);
  root.add(ped);

  const pedRingOuter = new Mesh(new TorusGeometry(pedRadius * 1.02, 0.03, 12, 48), cyanGlowMat);
  pedRingOuter.rotation.x = Math.PI / 2;
  pedRingOuter.position.set(0, floorH + 0.16, centerZ + 0.35);
  root.add(pedRingOuter);

  const pedRingInner = new Mesh(new TorusGeometry(pedRadius * 0.68, 0.024, 10, 40), violetGlowMat);
  pedRingInner.rotation.x = Math.PI / 2;
  pedRingInner.position.set(0, floorH + 0.17, centerZ + 0.35);
  root.add(pedRingInner);

  // Floating multi-layer Cyber Cube Sculpture.
  const cubeCenterY = floorH + (usableH - floorH - beamH) * 0.52;
  const maxCubeSpan = Math.min(usableW * 0.42, usableD * 0.44, (usableH - floorH - beamH) * 0.68);
  const outerSize = Math.max(0.95, Math.min(1.65, maxCubeSpan));

  const sculptureGroup = new Group();
  sculptureGroup.name = 'cyber_cube_sculpture';
  sculptureGroup.position.set(0, cubeCenterY, centerZ + 0.35);
  root.add(sculptureGroup);

  // Layer 1: Outer skeletal exo-cube built from 12 metallic/neon edge struts + 8 glowing corner nodes.
  const outerLayer = new Group();
  sculptureGroup.add(outerLayer);

  const half = outerSize / 2;
  const strutT = outerSize * 0.055;
  const edgeMat = new MeshStandardMaterial({
    color: 0x1d2b40,
    emissive: new Color(0x14d4cc),
    emissiveIntensity: 0.75,
    roughness: 0.25,
    metalness: 0.85,
  });

  const strutGeoX = new BoxGeometry(outerSize, strutT, strutT);
  const strutGeoY = new BoxGeometry(strutT, outerSize, strutT);
  const strutGeoZ = new BoxGeometry(strutT, strutT, outerSize);

  for (const a of [-half, half]) {
    for (const b of [-half, half]) {
      const sx = new Mesh(strutGeoX, edgeMat);
      sx.position.set(0, a, b);
      outerLayer.add(sx);

      const sy = new Mesh(strutGeoY, edgeMat);
      sy.position.set(a, 0, b);
      outerLayer.add(sy);

      const sz = new Mesh(strutGeoZ, edgeMat);
      sz.position.set(a, b, 0);
      outerLayer.add(sz);
    }
  }

  const cornerGeo = new BoxGeometry(strutT * 1.85, strutT * 1.85, strutT * 1.85);
  for (const x of [-half, half]) {
    for (const y of [-half, half]) {
      for (const z of [-half, half]) {
        const node = new Mesh(cornerGeo, cyanGlowMat);
        node.position.set(x, y, z);
        outerLayer.add(node);
      }
    }
  }

  // Layer 2: Counter-rotating translucent violet/cyan energy cube with crisp neon edges.
  const midLayer = new Group();
  sculptureGroup.add(midLayer);
  const midSize = outerSize * 0.64;
  const midBoxGeo = new BoxGeometry(midSize, midSize, midSize);
  const midBoxMat = new MeshStandardMaterial({
    color: 0x6d28d9,
    emissive: new Color(0x8b5cf6),
    emissiveIntensity: 1.45,
    roughness: 0.14,
    metalness: 0.3,
    transparent: true,
    opacity: 0.78,
  });
  const midMesh = new Mesh(midBoxGeo, midBoxMat);
  midLayer.add(midMesh);

  const midEdges = new LineSegments(
    new EdgesGeometry(midBoxGeo),
    new LineBasicMaterial({ color: 0x5efcf2 }),
  );
  midEdges.scale.setScalar(1.015);
  midLayer.add(midEdges);

  // Layer 3: Blazing inner plasma core.
  const coreMat = new MeshStandardMaterial({
    color: 0xe6fffe,
    emissive: new Color(0x38f8e8),
    emissiveIntensity: 3.6,
    roughness: 0.1,
    metalness: 0.1,
  });
  const core = new Mesh(new OctahedronGeometry(outerSize * 0.25, 0), coreMat);
  sculptureGroup.add(core);

  const coreHalo = new Mesh(
    new IcosahedronGeometry(outerSize * 0.34, 1),
    new MeshBasicMaterial({ color: 0xc084fc, wireframe: true, transparent: true, opacity: 0.55 }),
  );
  sculptureGroup.add(coreHalo);

  // Two tilted orbiting energy rings around the cube.
  const ring1 = new Mesh(new TorusGeometry(outerSize * 0.86, 0.026, 12, 56), cyanGlowMat);
  ring1.rotation.set(Math.PI * 0.36, 0.25, 0);
  sculptureGroup.add(ring1);

  const ring2 = new Mesh(new TorusGeometry(outerSize * 0.78, 0.022, 12, 56), violetGlowMat);
  ring2.rotation.set(-Math.PI * 0.32, -0.4, Math.PI * 0.25);
  sculptureGroup.add(ring2);

  // Dramatic dual-tone gallery lights.
  const cyanLight = new PointLight(0x2ef2e8, 16.0, 15, 1.5);
  cyanLight.position.set(0, cubeCenterY + 0.3, centerZ + 1.0);
  root.add(cyanLight);

  const violetLight = new PointLight(0xa855f7, 13.0, 14, 1.6);
  violetLight.position.set(0, floorH + 0.55, centerZ - 0.4);
  root.add(violetLight);

  // Initial iconic angled pose so even frame 0 looks dynamic.
  outerLayer.rotation.set(0.42, 0.65, 0.18);
  midLayer.rotation.set(-0.35, -0.5, 0.45);

  root.userData.animate = elapsed => {
    sculptureGroup.position.y = cubeCenterY + Math.sin(elapsed * 2.1) * 0.12;
    outerLayer.rotation.y = 0.65 + elapsed * 0.72;
    outerLayer.rotation.x = 0.42 + Math.sin(elapsed * 0.9) * 0.22;
    midLayer.rotation.y = -0.5 - elapsed * 1.15;
    midLayer.rotation.z = 0.45 + elapsed * 0.68;
    core.rotation.y = elapsed * 1.8;
    core.rotation.x = elapsed * 1.1;
    coreHalo.rotation.y = -elapsed * 1.4;
    ring1.rotation.z = elapsed * 0.95;
    ring2.rotation.z = -elapsed * 1.15;
    coreMat.emissiveIntensity = 3.2 + Math.sin(elapsed * 4.0) * 0.75;
  };

  return root;
}

export const EASTER_EGG_CATALOG = {
  egg_vending_hub: {
    id: 'egg_vending_hub',
    labelEn: 'Neon Vending Hub (Egg)',
    labelZh: '霓虹贩卖机小站（彩蛋）',
    create: createVendingHubEasterEgg,
  },
  egg_cyber_cube: {
    id: 'egg_cyber_cube',
    labelEn: 'Cyber Cube Gallery (Egg)',
    labelZh: '发光赛博魔方馆（彩蛋）',
    create: createCyberCubeEasterEgg,
  },
};
