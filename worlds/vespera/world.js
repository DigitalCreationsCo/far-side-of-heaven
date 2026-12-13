// Vespera, the Floating City by Zach Miller (millZach), MIT.
// https://github.com/millZach/agent-demos/tree/main/prompts/vespera-floating-city
// upstream/film is the original second-cut scene, unmodified apart from vendor/three.module.js, which
// now forwards to the host's three.js (the same r187). This file replaces upstream/film/main.js:
// the scripted flight is gone and the host's camera walks the city instead.
import * as T from 'three';
import { u, sky, shadows, reflections } from './upstream/film/light.js';
import { foundation, cascades, ocean } from './upstream/film/tide.js';
import { city } from './upstream/film/city.js';
import { Lens } from './upstream/film/lens.js';
import { duration } from './upstream/film/flight.js';
import { illuminate } from './upstream/film/district.js';
import { plant } from './upstream/film/canopy.js';
import { traffic } from './upstream/film/traffic.js';

const ISLAND_RADIUS = 112, HIGHEST_ROOF = 130, HARBOR_LEVEL = 0;

export async function create({ renderer, camera, breathe, bakeGround, disposeScene }) {
  const quality = !matchMedia('(pointer: coarse)').matches;
  const size = renderer.getDrawingBufferSize(new T.Vector2());
  const lens = new Lens(renderer, size.x, size.y, quality);
  const world = new T.Scene(), blocks = new T.Group(), surface = new T.Group();
  foundation(blocks);
  await breathe();
  city(blocks);
  await breathe();
  const animate = traffic(blocks, world);
  shadows(renderer, blocks, quality);
  const dome = sky();
  world.add(blocks, dome, surface);
  plant(world); illuminate(world);
  animate(0);
  await breathe();
  reflections(renderer, world, quality);
  ocean(surface); cascades(surface);
  await breathe();

  // The film has no walkable-ground data, so stand on whatever is topmost: streets, decks and roofs.
  const hidden = world.children.filter(child => child !== blocks && child !== surface && child.visible);
  for (const child of hidden) child.visible = false;
  const groundAt = bakeGround(world, {
    bounds: { minX: -ISLAND_RADIUS, maxX: ISLAND_RADIUS, minZ: -ISLAND_RADIUS, maxZ: ISLAND_RADIUS },
    top: HIGHEST_ROOF, bottom: -5, resolution: 2048, fallback: HARBOR_LEVEL,
  });
  for (const child of hidden) child.visible = true;
  camera.far = 1450;

  return {
    groundAt,
    resize: (width, height) => lens.resize(width, height),
    frame({ time }) {
      const clock = time % duration;
      u.clock.value = clock;
      animate(clock);
      // Upstream pushes the near plane out as the camera leaves the island, to keep depth precision.
      camera.near = Math.min(3.5, 0.095 + Math.max(0, camera.position.length() - 119) * 0.015);
      camera.updateProjectionMatrix();
      lens.draw(world, camera, surface);
    },
    dispose() {
      disposeScene(world);
      [lens.main, lens.ref, ...lens.chain.flat()].forEach(target => target.dispose());
    },
  };
}
