// Lanternfall by RezAIT00. upstream/src is the original source, unmodified. This file replaces
// upstream/src/main.js: same assembly, but with the host's renderer, and the battle held at the
// moment the carrier crosses so the player can walk (or float) among the ships at true scale.
import * as THREE from 'three';
import { createFighters } from './upstream/src/fighters/index.js';
import { createWarden } from './upstream/src/warden/index.js';
import { createHollow } from './upstream/src/hollow/index.js';
import { createPlanets } from './upstream/src/planets/index.js';
import { createAtmosphere } from './upstream/src/atmosphere/index.js';
import { createSky } from './upstream/src/sky/index.js';
import { createVFX } from './upstream/src/vfx/index.js';
import { createFilm } from './upstream/src/film/index.js';
import { reserves } from './upstream/src/stubs/reserves.js';

const HELD_TIME = 29, DRIFT_SECONDS = 1.2;   // the carrier pass; a slow back-and-forth keeps it alive

export async function create({ renderer, followCameras, breathe }) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  renderer.autoClear = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x080f21);
  const ctx = { renderer, seed: 73193, quality: 'preview', width: size.x, height: size.y };
  const scenes = { near: new THREE.Scene(), far: new THREE.Scene() };
  const cameras = { near: new THREE.PerspectiveCamera(45, size.x / size.y, 0.04, 2e7),
    far: new THREE.PerspectiveCamera(45, size.x / size.y, 50, 1e10) };
  const modules = {};
  for (const [name, factory] of Object.entries({ fighters: createFighters, warden: createWarden, hollow: createHollow,
    planets: createPlanets, atmosphere: createAtmosphere, sky: createSky, vfx: createVFX })) {
    modules[name] = await factory(ctx);
    await breathe();
  }
  scenes.far.add(modules.sky.far, modules.planets.far);
  scenes.near.add(modules.atmosphere.near, modules.vfx.near);
  const drawPasses = (target = null) => {
    renderer.setRenderTarget(target); renderer.clear(true, true, true);
    renderer.render(scenes.far, cameras.far); renderer.clearDepth(); renderer.render(scenes.near, cameras.near);
  };
  const cfg = { samples: 1, reserves: 'on' };
  const params = { ...ctx, scenes, cameras, modules, drawPasses, role: '', camera: '', object: '', cfg };
  const film = await createFilm(params);
  reserves(params, film);
  followCameras();
  await film.render(HELD_TIME);
  return {
    frame: ({ time }) => film.render(HELD_TIME + DRIFT_SECONDS * Math.sin(time * 0.2)),
  };
}
