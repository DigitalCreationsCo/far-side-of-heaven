import {
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  Quaternion,
  RingGeometry,
  SphereGeometry,
} from 'three';

const MAX_SPILLS = 8;
const SPLASH_POOL_SIZE = 32;
const SPLASH_BURST_COUNT = 14;
const GRAVITY = -9.4;

export function createCoffeeProps({ parent = null, floorAt = () => 0 } = {}) {
  const root = new Group();
  root.name = 'FreeBlock coffee props';
  root.userData.ciwCharacterLayer = true;
  root.userData.ciwNavigationExcluded = true;
  root.userData.__ignoreStats = true;
  if (parent) parent.add(root);

  const disposables = [];
  const track = resource => {
    disposables.push(resource);
    return resource;
  };

  // Shared materials and geometries for the handheld cup, droplets, and ground spills.
  const cupBodyMat = track(new MeshStandardMaterial({ color: 0xfbf6ee, roughness: 0.62, metalness: 0.02 }));
  const sleeveMat = track(new MeshStandardMaterial({ color: 0xd96b27, roughness: 0.76, metalness: 0.02 }));
  const lidMat = track(new MeshStandardMaterial({ color: 0x26211e, roughness: 0.42, metalness: 0.08 }));
  const puddleMat = track(new MeshStandardMaterial({
    color: 0x43200e,
    roughness: 0.18,
    metalness: 0.06,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  }));
  const dropDarkMat = track(new MeshBasicMaterial({ color: 0x5c2e14 }));
  const dropFoamMat = track(new MeshBasicMaterial({ color: 0xd98a46 }));
  const beaconRingMat = track(new MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.82,
    side: DoubleSide,
    depthWrite: false,
  }));
  const beaconFillMat = track(new MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.16,
    side: DoubleSide,
    depthWrite: false,
  }));
  const beaconCrownMat = track(new MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  }));

  const cupBodyGeo = track(new CylinderGeometry(0.058, 0.042, 0.145, 16));
  const sleeveGeo = track(new CylinderGeometry(0.056, 0.048, 0.068, 16));
  const lidBaseGeo = track(new CylinderGeometry(0.063, 0.065, 0.02, 16));
  const lidRimGeo = track(new CylinderGeometry(0.05, 0.058, 0.014, 16));
  const steamGeo = track(new SphereGeometry(0.02, 8, 6));
  const dropGeo = track(new SphereGeometry(0.034, 6, 5));
  const puddleMainGeo = track(new CircleGeometry(0.36, 20));
  puddleMainGeo.rotateX(-Math.PI / 2);
  const puddleSplatGeo = track(new CircleGeometry(0.13, 12));
  puddleSplatGeo.rotateX(-Math.PI / 2);
  const haloRingGeo = track(new RingGeometry(0.38, 0.52, 32));
  haloRingGeo.rotateX(-Math.PI / 2);
  const haloFillGeo = track(new CircleGeometry(0.38, 24));
  haloFillGeo.rotateX(-Math.PI / 2);
  const crownGeo = track(new OctahedronGeometry(0.11, 0));

  function buildCupMesh({ withSteam = false } = {}) {
    const cup = new Group();
    const body = new Mesh(cupBodyGeo, cupBodyMat);
    body.castShadow = true;
    const sleeve = new Mesh(sleeveGeo, sleeveMat);
    sleeve.position.y = -0.004;
    const lidBase = new Mesh(lidBaseGeo, lidMat);
    lidBase.position.y = 0.078;
    const lidRim = new Mesh(lidRimGeo, lidMat);
    lidRim.position.y = 0.092;
    cup.add(body, sleeve, lidBase, lidRim);

    const steamPuffs = [];
    if (withSteam) {
      for (let i = 0; i < 4; i++) {
        const mat = track(new MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.5,
          depthWrite: false,
        }));
        const puff = new Mesh(steamGeo, mat);
        puff.renderOrder = 12;
        cup.add(puff);
        steamPuffs.push({ mesh: puff, mat, phase: i * 0.25 });
      }
    }
    return { cup, steamPuffs };
  }

  // Handheld cup mount attached directly to the holder's rightHand bone (or actor anchor fallback).
  const cupAnchor = new Group();
  cupAnchor.name = 'Coffee cup hand mount';
  cupAnchor.userData.ciwCharacterLayer = true;
  cupAnchor.userData.ciwNavigationExcluded = true;
  cupAnchor.userData.__ignoreStats = true;
  cupAnchor.visible = false;
  const { cup: handheldCup, steamPuffs } = buildCupMesh({ withSteam: true });
  cupAnchor.add(handheldCup);

  // Unmistakable ground halo and overhead diamond beacon for both street and 45-degree god views.
  const holderBeacon = new Group();
  holderBeacon.name = 'Coffee holder beacon';
  holderBeacon.visible = false;
  const haloRing = new Mesh(haloRingGeo, beaconRingMat);
  haloRing.position.y = 0.035;
  haloRing.renderOrder = 4;
  const haloFill = new Mesh(haloFillGeo, beaconFillMat);
  haloFill.position.y = 0.028;
  haloFill.renderOrder = 3;
  const crown = new Mesh(crownGeo, beaconCrownMat);
  crown.position.y = 1.98;
  crown.scale.set(0.88, 1.34, 0.88);
  crown.renderOrder = 6;
  holderBeacon.add(haloFill, haloRing, crown);
  root.add(holderBeacon);

  // Reusable splash droplet pool.
  const splashGroup = new Group();
  splashGroup.name = 'Coffee splash particles';
  root.add(splashGroup);
  const droplets = Array.from({ length: SPLASH_POOL_SIZE }, (_, i) => {
    const mesh = new Mesh(dropGeo, i % 3 === 0 ? dropFoamMat : dropDarkMat);
    mesh.visible = false;
    splashGroup.add(mesh);
    return {
      mesh,
      active: false,
      age: 0,
      life: 0.6,
      floorY: 0,
      vx: 0,
      vy: 0,
      vz: 0,
    };
  });

  // Ring-buffered ground coffee spills with toppled empty cups (capped at 8).
  const spillsGroup = new Group();
  spillsGroup.name = 'Coffee ground spills';
  root.add(spillsGroup);
  const spills = Array.from({ length: MAX_SPILLS }, (_, i) => {
    const slot = new Group();
    slot.name = `Coffee spill ${i}`;
    slot.visible = false;

    const mainPuddle = new Mesh(puddleMainGeo, puddleMat);
    mainPuddle.position.y = 0.018;
    mainPuddle.scale.set(1.14, 1, 0.88);
    mainPuddle.renderOrder = 2;

    const splatA = new Mesh(puddleSplatGeo, puddleMat);
    splatA.position.set(0.32, 0.019, -0.16);
    splatA.renderOrder = 2;

    const splatB = new Mesh(puddleSplatGeo, puddleMat);
    splatB.position.set(-0.28, 0.019, 0.22);
    splatB.scale.setScalar(0.74);
    splatB.renderOrder = 2;

    const { cup: toppledCup } = buildCupMesh({ withSteam: false });
    toppledCup.position.set(0.18, 0.054, 0.09);
    toppledCup.rotation.set(0.24, 0.5, Math.PI / 2 - 0.14);

    slot.add(mainPuddle, splatA, splatB, toppledCup);
    spillsGroup.add(slot);
    return { slot, age: 0 };
  });

  let clock = 0;
  let splashCursor = 0;
  let spillCursor = 0;
  let totalSpills = 0;
  let mountedParent = null;
  let mountedToBone = false;
  let disposed = false;

  const parentWorldQuat = new Quaternion();
  const desiredQuat = new Quaternion();
  const scratchEuler = new Euler(0, 0, 0, 'YXZ');

  function detachCup() {
    if (mountedParent) {
      cupAnchor.removeFromParent();
      mountedParent = null;
    }
    mountedToBone = false;
    cupAnchor.visible = false;
    holderBeacon.visible = false;
  }

  function resolveFloorY(position, explicitFloorY) {
    if (Number.isFinite(explicitFloorY)) return explicitFloorY;
    const sampled = floorAt(position.x, position.z);
    if (Number.isFinite(sampled)) return sampled;
    return Number.isFinite(position.y) ? position.y : 0;
  }

  function spawnSplash(position, count = SPLASH_BURST_COUNT) {
    if (disposed || !position) return 0;
    const baseFloor = resolveFloorY(position);
    const originY = (Number.isFinite(position.y) ? position.y : baseFloor) + 1.04;
    const burst = Math.min(SPLASH_POOL_SIZE, Math.max(4, count));
    for (let i = 0; i < burst; i++) {
      const drop = droplets[splashCursor % SPLASH_POOL_SIZE];
      splashCursor += 1;
      const angle = (i / burst) * Math.PI * 2 + (splashCursor % 5) * 0.19;
      const radial = 1.05 + ((i * 7 + splashCursor) % 9) * 0.16;
      drop.active = true;
      drop.age = 0;
      drop.life = 0.52 + (i % 4) * 0.07;
      drop.floorY = baseFloor;
      drop.vx = Math.cos(angle) * radial;
      drop.vy = 1.55 + (i % 5) * 0.34;
      drop.vz = Math.sin(angle) * radial;
      drop.mesh.position.set(
        position.x + Math.cos(angle) * 0.08,
        originY,
        position.z + Math.sin(angle) * 0.08,
      );
      drop.mesh.scale.setScalar(1);
      drop.mesh.visible = true;
    }
    return burst;
  }

  function spawnSpill(position, explicitFloorY) {
    if (disposed || !position) return null;
    const slotEntry = spills[spillCursor % MAX_SPILLS];
    const index = spillCursor % MAX_SPILLS;
    spillCursor += 1;
    totalSpills += 1;
    const y = resolveFloorY(position, explicitFloorY);
    slotEntry.age = 0;
    slotEntry.slot.position.set(position.x, y, position.z);
    slotEntry.slot.rotation.y = (spillCursor * 1.93) % (Math.PI * 2);
    slotEntry.slot.scale.setScalar(0.35);
    slotEntry.slot.visible = true;
    return index;
  }

  function update(dt, holderActor = null) {
    if (disposed || !Number.isFinite(dt) || dt < 0) return;
    clock += dt;

    if (holderActor?.anchor) {
      const handBone = holderActor.mixer?.bones?.get('rightHand') || null;
      const targetMount = handBone || holderActor.anchor;
      if (mountedParent !== targetMount) {
        if (mountedParent) cupAnchor.removeFromParent();
        targetMount.add(cupAnchor);
        mountedParent = targetMount;
        mountedToBone = Boolean(handBone);
      }
      cupAnchor.visible = true;

      const moving = Boolean(holderActor.moving);
      const bobRate = moving ? 11.5 : 2.6;
      const tiltAmp = moving ? 0.13 : 0.025;
      const yaw = holderActor.anchor.rotation.y || 0;

      if (mountedToBone) {
        cupAnchor.position.set(0, 0.065, 0.02);
        targetMount.updateWorldMatrix(true, false);
        targetMount.getWorldQuaternion(parentWorldQuat);
        scratchEuler.set(
          0.08 + Math.sin(clock * bobRate) * tiltAmp,
          yaw,
          Math.cos(clock * bobRate * 0.8) * tiltAmp * 0.75,
          'YXZ',
        );
        desiredQuat.setFromEuler(scratchEuler);
        cupAnchor.quaternion.copy(parentWorldQuat).invert().multiply(desiredQuat);
      } else {
        cupAnchor.position.set(-0.28, 1.04 + Math.sin(clock * bobRate) * 0.025, 0.26);
        cupAnchor.rotation.set(0.08 + Math.sin(clock * bobRate) * tiltAmp, 0, 0);
      }

      for (const puff of steamPuffs) {
        const cycle = (clock * 0.95 + puff.phase) % 1;
        puff.mesh.position.set(
          Math.sin(clock * 3.2 + puff.phase * 8) * 0.018 * cycle,
          0.105 + cycle * 0.22,
          Math.cos(clock * 2.7 + puff.phase * 6) * 0.016 * cycle,
        );
        puff.mesh.scale.setScalar(0.55 + cycle * 0.95);
        puff.mat.opacity = Math.sin(cycle * Math.PI) * 0.52;
      }

      holderBeacon.visible = true;
      holderBeacon.position.copy(holderActor.anchor.position);
      const pulse = 0.5 + 0.5 * Math.sin(clock * 5.2);
      const ringScale = 0.96 + pulse * 0.14;
      haloRing.scale.set(ringScale, 1, ringScale);
      beaconRingMat.opacity = 0.62 + pulse * 0.28;
      beaconFillMat.opacity = 0.11 + pulse * 0.09;
      crown.position.y = 1.96 + Math.sin(clock * 4.2) * 0.06;
      crown.rotation.y = clock * 2.4;
    } else {
      detachCup();
    }

    for (const drop of droplets) {
      if (!drop.active) continue;
      drop.age += dt;
      if (drop.age >= drop.life) {
        drop.active = false;
        drop.mesh.visible = false;
        continue;
      }
      drop.vy += GRAVITY * dt;
      drop.mesh.position.x += drop.vx * dt;
      drop.mesh.position.y += drop.vy * dt;
      drop.mesh.position.z += drop.vz * dt;
      if (drop.mesh.position.y <= drop.floorY + 0.02) {
        drop.active = false;
        drop.mesh.visible = false;
        continue;
      }
      const remain = 1 - drop.age / drop.life;
      drop.mesh.scale.setScalar(Math.max(0.25, remain));
    }

    for (const entry of spills) {
      if (!entry.slot.visible || entry.age >= 0.22) continue;
      entry.age = Math.min(0.22, entry.age + dt);
      const k = MathUtils.smoothstep(entry.age, 0, 0.22);
      entry.slot.scale.setScalar(0.35 + 0.65 * k);
    }
  }

  function reset() {
    detachCup();
    splashCursor = 0;
    spillCursor = 0;
    totalSpills = 0;
    for (const drop of droplets) {
      drop.active = false;
      drop.mesh.visible = false;
    }
    for (const entry of spills) {
      entry.age = 0;
      entry.slot.visible = false;
    }
  }

  function getState() {
    return {
      hasHolder: cupAnchor.visible,
      attachedToBone: mountedToBone,
      activeSplashes: droplets.filter(d => d.active).length,
      activeSpills: spills.filter(s => s.slot.visible).length,
      totalSpills,
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    detachCup();
    root.removeFromParent();
    for (const item of disposables) item.dispose();
  }

  return {
    root,
    cupAnchor,
    holderBeacon,
    spawnSplash,
    spawnSpill,
    update,
    reset,
    getState,
    dispose,
  };
}
