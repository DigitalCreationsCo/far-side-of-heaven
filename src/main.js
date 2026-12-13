// Colonies host: one renderer, one camera pose, one animation loop for every world.
import * as THREE from '../vendor/three/three.module.js';
import { createAtlas, blendAt, cellsNear, metersInCell, toWorldFrame, EYE_HEIGHT_METERS } from './atlas.js';
import { createWorldHost, fetchManifests } from './worlds.js';
import { createCompositor } from './compositor.js';
import { createPlayer } from './player.js';
import { createHud } from './hud.js';

const FOV_DEGREES = 60, PIXEL_RATIO_MAX = 1.5, PIXELS_MAX = 2.4e6, FRAME_SECONDS_MAX = 0.1;
const PREFETCH_METERS = 70;       // start loading a neighbour this far before its border
const EYE_FOLLOW_RATE = 9;        // how quickly the eye settles on a new ground height, per second
const log = (level, ...args) => console[level]('[colonies]', ...args);

async function start() {
  const canvas = document.getElementById('view'), elementHud = document.getElementById('hud');
  const query = new URLSearchParams(location.search);
  const urlWorlds = new URL('../worlds/', import.meta.url);

  const idsOnly = query.get('worlds')?.split(',').filter(Boolean);   // ?worlds=a,b limits the map, for debugging
  const manifests = (await fetchManifests(urlWorlds)).filter(manifest => !idsOnly || idsOnly.includes(manifest.id));
  if (!manifests.length) throw new Error('No valid worlds are registered in worlds/registry.json');
  const atlas = createAtlas(manifests, {
    matching: query.get('matching') === 'random' ? 'random' : 'similar',
    seed: Number(query.get('seed')) || 0,
    start: manifests.some(manifest => manifest.id === query.get('start')) ? query.get('start') : null,
  });
  if (query.get('start') && !manifests.some(manifest => manifest.id === query.get('start'))) {
    log('warn', `?start=${query.get('start')} is not a registered world; starting at the default cell`);
  }
  const halfSizeAt = (i, j) => atlas.worldAt(i, j).halfSize;
  const worldsNear = (position, meters) => cellsNear(position, meters, halfSizeAt).map(([i, j]) => atlas.worldAt(i, j).id)
    .filter((id, index, ids) => ids.indexOf(id) === index);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  const hud = createHud(elementHud, manifests);
  const host = createWorldHost({ renderer, canvas, urlWorlds, manifests, onStatus: world => hud.showStatus(world) });
  const compositor = createCompositor(renderer);
  const number = (name, fallback) => (query.has(name) && Number.isFinite(Number(query.get(name))) ? Number(query.get(name)) : fallback);
  const player = createPlayer(canvas, halfSizeAt, {
    position: { u: number('u', 0), v: number('v', 0) }, heading: number('heading', 0), pitch: number('pitch', 0), lift: number('lift', 0),
  });

  function resize() {
    const width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight);
    const pixelRatio = Math.min(devicePixelRatio, PIXEL_RATIO_MAX, Math.sqrt(PIXELS_MAX / (width * height))) * number('scale', 1);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    host.resize();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  let previous = performance.now(), time = 0, cellKey = '';
  const eyeHeights = new Map();   // smoothed eye height per visible cell, in that world's units
  const frameInfo = { visible: [], fps: 0 };

  function frame(now) {
    const dt = Math.min(FRAME_SECONDS_MAX, Math.max(0, (now - previous) / 1000));
    previous = now; time += dt;
    frameInfo.fps += ((dt > 0 ? 1 / dt : 0) - frameInfo.fps) * 0.05;
    const { position, heading, pitch, lift } = player.update(dt);

    // Load the worlds the player is in or walking toward, and let go of the rest. Worlds are heavy
    // (some hold hundreds of MB of GPU data), so only the cells around the nearest borders are kept.
    const idsNeeded = worldsNear(position, PREFETCH_METERS), idsKept = worldsNear(position, PREFETCH_METERS * 2);
    const key = idsNeeded.join(',') + '|' + idsKept.join(',');
    if (key !== cellKey) {
      cellKey = key;
      host.request(idsNeeded);
      host.release(idsKept);
      log('debug', `in cell ${position.i},${position.j} ("${atlas.worldAt(position.i, position.j).id}"); loading ${idsNeeded.join(', ')}`);
    }

    host.tick(dt);
    const blend = blendAt(position, halfSizeAt);
    const drawsPerWorld = new Map();
    const slots = blend.slots.map(slot => {
      if (!slot.visible) return null;
      const manifest = atlas.worldAt(slot.i, slot.j), world = host.worlds.get(manifest.id);
      const meters = metersInCell(position, slot.i, slot.j, halfSizeAt);
      const anchor = world.adoption?.anchor, unitsPerMeter = manifest.unitsPerMeter ?? 1;
      const pose = anchor
        ? toWorldFrame({ unitsPerMeter, yaw: anchor.heading, origin: [anchor.x, anchor.z] }, meters, heading, lift,
          () => anchor.y - EYE_HEIGHT_METERS * unitsPerMeter)
        : toWorldFrame(manifest, meters, heading, lift, world.instance?.groundAt?.bind(world.instance));
      const keySlot = `${slot.i},${slot.j}`, eyePrevious = eyeHeights.get(keySlot);
      pose.y = eyePrevious === undefined ? pose.y : eyePrevious + (pose.y - eyePrevious) * (1 - Math.exp(-dt * EYE_FOLLOW_RATE));
      eyeHeights.set(keySlot, pose.y);
      const ordinal = drawsPerWorld.get(world) ?? 0;
      drawsPerWorld.set(world, ordinal + 1);
      const texture = host.draw(world, { ...pose, pitch, fov: FOV_DEGREES }, { time, dt, weight: slot.weight }, ordinal);
      return { texture, reveal: world.reveal, manifest, weight: slot.weight };
    });
    for (const keySlot of eyeHeights.keys()) {
      if (!blend.slots.some(slot => slot.visible && `${slot.i},${slot.j}` === keySlot)) eyeHeights.delete(keySlot);
    }
    host.releaseRenderer();
    compositor.draw(slots, {
      phaseX: blend.phaseX, phaseZ: blend.phaseZ, heading, pitch, fov: FOV_DEGREES,
      aspect: canvas.clientWidth / Math.max(1, canvas.clientHeight), time,
    });

    frameInfo.visible = slots.filter(Boolean).filter(slot => slot.weight > 0.02)
      .map(slot => ({ manifest: slot.manifest, weight: slot.weight }));
    hud.showCredits(frameInfo.visible);
  }
  renderer.setAnimationLoop(frame);

  // For previews, tests and debugging from the console.
  window.colonies = { atlas, host, player, renderer, frameInfo, frame };
  document.documentElement.dataset.ready = 'true';
}

start().catch(error => {
  log('error', 'failed to start:', error);
  const elementError = document.getElementById('fatal');
  elementError.hidden = false;
  elementError.textContent = `Colonies could not start: ${error.message}`;
});
