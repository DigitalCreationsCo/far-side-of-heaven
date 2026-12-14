import * as T from 'three';
import { mercerVehicle } from './mercer-vehicle.js';

const forward = (yaw, amount = 1) => ({ x: Math.sin(yaw) * amount, z: Math.cos(yaw) * amount });
const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const approach = (value, target, delta) => value + Math.sign(target - value) * Math.min(Math.abs(target - value), delta);

export function driveAxis(keys, positive, positiveArrow, negative, negativeArrow) {
  return Number(keys.has(positive) || keys.has(positiveArrow)) - Number(keys.has(negative) || keys.has(negativeArrow));
}

const BOARD_DISTANCE = 3.75;
const BOARD_HEIGHT_TOLERANCE = 0.85;
const HIGHLIGHT_VISIBLE_DISTANCE = 14;

function addHeadlights(group, length) {
  const beam = new T.SpotLight(0xffdbac, 0, 19, .34, .5, 1.25);
  beam.position.set(0, .72, length / 2 - .12);
  beam.target.position.set(0, .15, 9);
  group.add(beam, beam.target);
  return beam;
}

function addInteractiveHighlight(group, length, width) {
  const root = new T.Group();
  root.name = 'Player vehicle interactive indicator';
  root.userData.ciwCharacterLayer = true;
  const disposables = [];

  const ringMat = new T.MeshBasicMaterial({
    color: 0xf4c55c,
    transparent: true,
    opacity: 0.36,
    side: T.DoubleSide,
    depthWrite: false,
  });
  const outerMat = new T.MeshBasicMaterial({
    color: 0x4de2cc,
    transparent: true,
    opacity: 0.24,
    side: T.DoubleSide,
    depthWrite: false,
  });
  const beaconMat = new T.MeshBasicMaterial({
    color: 0xf7cf6b,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  disposables.push(ringMat, outerMat, beaconMat);

  // Sleek rectangular ground perimeter outline around the drivable car.
  const perimeter = new T.Group();
  perimeter.position.y = 0.055;
  const halfW = width / 2 + .28, halfL = length / 2 + .4, border = .085;
  const sideGeo = new T.PlaneGeometry(border, halfL * 2 + border);
  sideGeo.rotateX(-Math.PI / 2);
  const endGeo = new T.PlaneGeometry(halfW * 2 - border, border);
  endGeo.rotateX(-Math.PI / 2);
  disposables.push(sideGeo, endGeo);
  for (const sx of [-1, 1]) {
    const strip = new T.Mesh(sideGeo, ringMat);
    strip.position.x = sx * halfW;
    strip.renderOrder = 2;
    perimeter.add(strip);
  }
  for (const sz of [-1, 1]) {
    const strip = new T.Mesh(endGeo, ringMat);
    strip.position.z = sz * halfL;
    strip.renderOrder = 2;
    perimeter.add(strip);
  }

  // Subtle soft glow pad under the door approach zone.
  const haloGeo = new T.RingGeometry(1.92, 2.16, 40);
  haloGeo.rotateX(-Math.PI / 2);
  haloGeo.scale(halfW / 2 + .08, 1, halfL / 2 + .04);
  disposables.push(haloGeo);
  const halo = new T.Mesh(haloGeo, outerMat);
  halo.position.y = 0.03;
  halo.renderOrder = 1;

  // Floating diamond beacon above the car roof so players immediately spot their drivable car.
  const beaconGeo = new T.OctahedronGeometry(0.14, 0);
  disposables.push(beaconGeo);
  const beacon = new T.Mesh(beaconGeo, beaconMat);
  beacon.position.set(0, 1.94, -0.08);
  beacon.scale.set(0.85, 1.35, 0.85);
  beacon.renderOrder = 3;

  root.visible = false;
  root.add(perimeter, halo, beacon);
  group.add(root);

  return {
    root,
    update(time, { driving, distance, canBoard }) {
      if (driving) {
        root.visible = false;
        return;
      }
      const close = Boolean(canBoard);
      const visible = distance <= HIGHLIGHT_VISIBLE_DISTANCE;
      root.visible = visible;
      if (!visible) return;
      const pulse = 0.5 + 0.5 * Math.sin(time * (close ? 5.2 : 2.6));
      const fade = Number.isFinite(distance)
        ? T.MathUtils.clamp(1 - Math.max(0, distance - 5) / (HIGHLIGHT_VISIBLE_DISTANCE - 5), 0.18, 1)
        : 0.7;
      perimeter.visible = close;
      halo.visible = close;
      ringMat.opacity = (.62 + .3 * pulse) * fade;
      outerMat.opacity = (.34 + .22 * pulse) * fade;
      const scale = close ? 1 + 0.025 * pulse : 1;
      perimeter.scale.set(scale, 1, scale);
      halo.scale.set(1 + 0.04 * pulse, 1, 1 + 0.04 * pulse);
      beacon.position.y = 1.92 + Math.sin(time * 3.1) * 0.075;
      beacon.rotation.y = time * (close ? 2.4 : 1.15);
      beaconMat.opacity = (close ? 0.94 : 0.55) * fade;
    },
    dispose() {
      root.removeFromParent();
      for (const item of disposables) item.dispose();
    },
  };
}

export function createPlayerVehicle({
  scene, start, model = mercerVehicle(scene), floorAt, blocked,
  isDrivable = () => true, permitMove, emit, getResidents = () => [],
}) {
  const { group, wheels = [], headMat, tailMat, length = 3.6, width = 1.8 } = model;
  const beam = addHeadlights(group, length);
  const highlight = addInteractiveHighlight(group, length, width);
  const initial = start.position || start;
  const position = group.position.set(initial.x, initial.y || 0, initial.z);
  let yaw = Number.isFinite(start.yaw) ? start.yaw : 0;
  let speed = 0;
  let steerCurrent = 0;
  let driving = false;
  let lights = false;
  let signalTime = 0;
  let lastHorn = -Infinity;
  let audio;
  let disposed = false;
  const seen = new Map();
  group.rotation.y = yaw;
  headMat.emissiveIntensity = .35;
  tailMat.emissiveIntensity = .26;
  scene.add(group);

  const lateralClearance = width / 2;
  const longitudinalClearance = length / 2;
  const frontClearance = Math.max(0, longitudinalClearance - .4);
  const collisionSamples = [-frontClearance, 0, frontClearance];

  function canBoard(playerPosition) {
    if (disposed || driving || !playerPosition) return false;
    return near(position, playerPosition) <= BOARD_DISTANCE &&
      Math.abs(position.y - playerPosition.y) <= BOARD_HEIGHT_TOLERANCE;
  }

  function distanceTo(playerPosition) {
    return playerPosition ? near(position, playerPosition) : Infinity;
  }

  function openSpace(x, z, previousY, radius) {
    const height = floorAt(x, z);
    if (!Number.isFinite(height) || Math.abs(height - previousY) > .28) return null;
    const point = { x, y: height, z };
    return blocked(point, radius) ? null : point;
  }

  function carClear(point, heading, residents) {
    for (const distance of collisionSamples) {
      const { x, z } = forward(heading, distance);
      const sample = { x: point.x + x, y: point.y, z: point.z + z };
      if (!isDrivable(sample, lateralClearance) || blocked(sample, lateralClearance)) return false;
    }
    const axis = forward(heading);
    return !residents.some(({ position: other, radius = .3 }) => {
      if (!other || Math.abs(other.y - point.y) >= 1.4) return false;
      const dx = other.x - point.x;
      const dz = other.z - point.z;
      return Math.abs(dx * axis.x + dz * axis.z) <= longitudinalClearance + radius &&
        Math.abs(dx * axis.z - dz * axis.x) <= lateralClearance + radius;
    });
  }

  function announceNearMiss(residents, heading) {
    const vector = forward(heading, Math.sign(speed));
    for (const { id, position: other } of residents) {
      if (!other || Math.abs(other.y - position.y) > 1.3 || signalTime - (seen.get(id) ?? -Infinity) < 2.7) continue;
      const dx = other.x - position.x, dz = other.z - position.z;
      const ahead = dx * vector.x + dz * vector.z;
      const lateral = Math.abs(dx * vector.z - dz * vector.x);
      if (ahead < 0 || ahead > 3.05 || lateral > 1.42) continue;
      seen.set(id, signalTime);
      emit?.({ type: 'near_miss_car', sourceId: 'player-car', targetId: id,
        position: { x: position.x, y: position.y, z: position.z }, summary: '一辆车从街边近距离擦过。' });
    }
  }

  function tick(dt, { throttle = 0, steer = 0, brake = false, locked = false, playerPosition } = {}) {
    if (disposed || !Number.isFinite(dt) || dt < 0) return;
    dt = Math.min(dt, 1);
    signalTime += dt;
    for (const [id, time] of seen) if (signalTime - time > 3) seen.delete(id);
    const dist = playerPosition ? near(position, playerPosition) : Infinity;
    highlight.update(signalTime, { driving, distance: dist, canBoard: canBoard(playerPosition) });
    if (!driving || locked) {
      speed = 0;
      tailMat.emissiveIntensity = lights ? .65 : .26;
      return;
    }
    throttle = T.MathUtils.clamp(Number(throttle) || 0, -1, 1);
    steer = T.MathUtils.clamp(Number(steer) || 0, -1, 1);
    steerCurrent += (steer - steerCurrent) * -Math.expm1(-10 * dt);
    group.rotation.z = -.028 * steerCurrent * Math.min(1, Math.abs(speed) / 5);
    const desired = brake ? 0 : throttle * (throttle >= 0 ? 9.1 : 3.45);
    const braking = brake || (throttle !== 0 && speed * throttle < 0);
    const rate = brake ? 14.5 : braking ? 8.5 : throttle ? 5.3 : 2.15;
    tailMat.emissiveIntensity = braking ? 2.35 : lights ? .65 : .26;
    if (dt === 0 || (speed === 0 && desired === 0)) return;
    const residents = getResidents();
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(speed), Math.abs(desired)) * dt / .16));
    const segment = dt / steps;
    for (let index = 0; index < steps; index++) {
      speed = approach(speed, desired, rate * segment);
      if (speed === 0) continue;
      const turn = steerCurrent * Math.sign(speed) * Math.min(1.55, Math.abs(speed) * .55) / (1 + Math.abs(speed) * .045);
      const nextYaw = yaw + turn * segment;
      const offset = forward(nextYaw, speed * segment);
      if (Math.abs(speed) > 1.85) announceNearMiss(residents, nextYaw);
      const candidate = (dx, dz, heading) => {
        const point = openSpace(position.x + dx, position.z + dz, position.y, .61);
        return point && carClear(point, heading, residents) && (!permitMove || permitMove(point, heading)) ? point : null;
      };
      let next = candidate(offset.x, offset.z, nextYaw);
      if (next) yaw = nextYaw;
      else {
        // Follow the dominant road axis only for a glancing contact.
        const alongX = Math.abs(offset.x) > Math.abs(offset.z);
        next = alongX ? candidate(offset.x, 0, yaw) : candidate(0, offset.z, yaw);
        if (!next) {
          speed = 0;
          tailMat.emissiveIntensity = 2.4;
          break;
        }
        speed *= Math.exp(-4 * segment);
      }
      position.copy(next);
      group.rotation.y = yaw;
      for (const wheel of wheels) wheel.rotateX(speed * segment / .282);
    }
  }

  function exit(force) {
    if (!driving) return { handled: false };
    if (!force && Math.abs(speed) > 1.6) return { handled: true, blockedReason: 'speed' };

    const door = lateralClearance + .58;
    const wide = lateralClearance + 1.15;
    const far = lateralClearance + 1.6;
    const bumper = longitudinalClearance + .5;
    const candidates = [
      [door, 0], [-door, 0], [-wide, 0], [wide, 0],
      [-door, .85], [door, .85], [-door, -.85], [door, -.85],
      [-far, 0], [far, 0], [0, -bumper], [0, bumper],
    ];
    const residents = getResidents();
    for (const [lateral, longitudinal] of candidates) {
      const side = forward(yaw + Math.PI / 2, lateral);
      const along = forward(yaw, longitudinal);
      const point = openSpace(position.x + side.x + along.x, position.z + side.z + along.z, position.y, .3);
      if (!point || residents.some(({ position: other, radius = .3 }) => other &&
        Math.abs(other.y - point.y) < 1.4 && near(point, other) < radius + .3)) continue;
      driving = false;
      group.rotation.z = 0;
      steerCurrent = 0;
      speed = 0;
      tailMat.emissiveIntensity = lights ? .65 : .26;
      return { handled: true, position: point, yaw };
    }
    if (force) {
      driving = false;
      group.rotation.z = 0;
      steerCurrent = 0;
      speed = 0;
      tailMat.emissiveIntensity = lights ? .65 : .26;
    }
    return { handled: true, blockedReason: 'door' };
  }

  function toggle(playerPosition) {
    if (driving) return exit(false);
    if (!canBoard(playerPosition)) return { handled: false };
    steerCurrent = 0;
    group.rotation.z = 0;
    driving = true;
    speed = 0;
    highlight.update(signalTime, { driving: true, distance: 0, canBoard: false });
    return { handled: true, position: { x: position.x, y: position.y, z: position.z }, yaw };
  }

  function honk() {
    if (disposed || !driving || signalTime - lastHorn < .35) return false;
    lastHorn = signalTime;
    emit?.({ type: 'horn_honk', sourceId: 'player-car',
      position: { x: position.x, y: position.y, z: position.z }, summary: '街上响起了一声车喇叭。' });
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Audio) return true;
    try {
      audio ||= new Audio();
      if (audio.state === 'suspended') void audio.resume().catch(() => {});
      const now = audio.currentTime;
      const gain = audio.createGain();
      gain.gain.setValueAtTime(.003, now);
      gain.gain.linearRampToValueAtTime(.065, now + .032);
      gain.gain.exponentialRampToValueAtTime(.002, now + .37);
      gain.connect(audio.destination);
      const notes = [318, 405];
      let playing = notes.length;
      for (const hz of notes) {
        const voice = audio.createOscillator();
        voice.type = 'triangle';
        voice.frequency.value = hz;
        voice.connect(gain);
        voice.start(now);
        voice.stop(now + .38);
        voice.onended = () => {
          voice.disconnect();
          if (--playing === 0) gain.disconnect();
        };
      }
    } catch { /* The street event works on devices without audio playback. */ }
    return true;
  }

  return {
    group, position, tick, toggle, honk, canBoard, distanceTo,
    forceExit() { return exit(true); },
    get yaw() { return yaw; },
    get lights() { return lights; },
    get driving() { return driving; },
    get steerCurrent() { return steerCurrent; },
    get speed() { return speed; },
    setPose(point, heading = yaw) {
      position.set(point.x, point.y, point.z);
      yaw = heading;
      group.rotation.y = yaw;
      speed = 0;
    },
    toggleLights() {
      if (!driving) return lights;
      lights = !lights;
      beam.intensity = lights ? 26 : 0;
      headMat.emissiveIntensity = lights ? 2.6 : .35;
      return lights;
    },
    dynamicEntity() {
      const velocity = forward(yaw, speed);
      return { id: 'player-car', type: 'vehicle', position: { x: position.x, y: position.y, z: position.z },
        radius: Math.hypot(lateralClearance, longitudinalClearance), width, length, yaw,
        height: 1.42, velocity: { ...velocity, y: 0 } };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      driving = false;
      group.rotation.z = 0;
      steerCurrent = 0;
      speed = 0;
      seen.clear();
      highlight.dispose();
      beam.dispose();
      beam.removeFromParent();
      beam.target.removeFromParent();
      model.dispose();
      if (audio && audio.state !== 'closed') void audio.close().catch(() => {});
    },
  };
}
