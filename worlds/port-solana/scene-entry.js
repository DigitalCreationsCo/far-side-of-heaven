// The game modules are initialized by the atlas adapter instead of the
// standalone game's DOM, input, renderer, boot loop and separate camera.
import { createPhysics } from './upstream/src/core/physics.js';
import { rng } from './upstream/src/core/parallel.js';
import { materialTools } from './upstream/src/render/materials.js';
import { createLights } from './upstream/src/render/lights.js';
import env from './upstream/src/env/index.js';
import materials from './upstream/src/materials/index.js';
import city from './upstream/src/world/city/index.js';
import buildings from './upstream/src/world/buildings/index.js';
import nature from './upstream/src/nature/index.js';
import { aviation } from './upstream/src/gameplay/aviation.js';
import { createAir } from './upstream/src/gameplay/air.js';
import vehicles from './upstream/src/vehicles/index.js';
import characters from './upstream/src/characters/index.js';
import { createTraffic } from './upstream/src/gameplay/traffic.js';
import { createPeds } from './upstream/src/gameplay/peds.js';

export { createPhysics, rng, materialTools, createLights, env, materials, city, buildings, nature, aviation, createAir, vehicles, characters, createTraffic, createPeds };
