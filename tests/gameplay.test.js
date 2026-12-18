import { readFile } from 'node:fs/promises';
import { expect, it, vi } from 'vitest';
import { Group, MeshBasicMaterial } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/meshoptimizer/meshopt_decoder.mjs';
import { createWalking } from '../src/freeblock-walking.js';
import { createGameplay } from '../src/gameplay.js';
import { createCellPlacement } from '../src/atlas.js';
import { createBoundaryPlot } from '../src/boundaries.js';
import { boundary } from '../worlds/freeblock/world.js';
import { boundary as narrowsBoundary } from '../worlds/the-narrows/world.js';

function runtime(instance) {
  const plot = createBoundaryPlot(boundary, {});
  const atlas = { worldAt: () => ({ id: 'street', plot, boundary }) };
  const host = { worlds: new Map([['street', { status: 'ready', instance }]]) };
  const plotAt = () => plot;
  return createGameplay(atlas, host, createCellPlacement(plotAt), plotAt);
}

it.each([
  ['east', 1, 0, .999, 0], ['west', -1, 0, -.999, 0],
  ['south', 0, 1, 0, .999], ['north', 0, -1, 0, -.999],
])('walks from the Narrows into FreeBlock at its %s seam without flying', (_side, di, dj, u, v) => {
  const narrows = { id: 'the-narrows', boundary: narrowsBoundary, plot: createBoundaryPlot(narrowsBoundary, {}) };
  const street = { id: 'freeblock', boundary, plot: createBoundaryPlot(boundary, {}) };
  const worldAt = (i, j) => i === di && j === dj ? street : narrows;
  const plotAt = (i, j) => worldAt(i, j).plot;
  const placement = createCellPlacement(plotAt, { worldIdAt: (i, j) => worldAt(i, j).id });
  const physics = { curbStepClearance: .21, blocks: () => false };
  const host = { worlds: new Map([
    ['the-narrows', { status: 'ready', instance: { groundDatum: 0, groundAt: () => 0 } }],
    ['freeblock', { status: 'ready', instance: { groundAt: () => 0, physics } }],
  ]) };
  const game = createGameplay({ worldAt }, host, placement, plotAt);
  const start = { i: 0, j: 0, u, v };
  const elevation = narrowsBoundary.floor * 64;
  const crossed = game.move({ position: start, elevation }, di, dj);
  expect([crossed.i, crossed.j]).toEqual([di, dj]);
  expect(placement.height(crossed, di, dj)).toBeCloseTo(elevation);
  const returned = game.move({ position: crossed, elevation }, -di, -dj);
  expect([returned.i, returned.j]).toEqual([0, 0]);
});

it('updates only the occupied cell and switches control on a repeated-world crossing', () => {
  const gameplay = { enter: vi.fn(), leave: vi.fn(), update: vi.fn() };
  const game = runtime({ gameplay });
  for (const i of [0, 0, 1]) game.tick({ position: { i, j: 0 } }, .016, {});
  expect(gameplay.enter).toHaveBeenCalledTimes(2);
  expect(gameplay.leave).toHaveBeenCalledWith({ i: 0, j: 0 });
  expect(gameplay.update).toHaveBeenCalledTimes(3);
});

it('walks Mercer Street with the shipped street and shop collision meshes', async () => {
  const dir = 'worlds/freeblock/upstream/public/worlds/assets/mercer/';
  const manifest = JSON.parse(await readFile(dir + 'street-slots.json', 'utf8'));
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .register(() => ({ name: 'geometry-only', loadMaterial: async () => new MeshBasicMaterial() }));
  const root = new Group(), modules = [];
  for (const spec of [manifest, ...manifest.slots]) {
    const bytes = await readFile(dir + spec.moduleId + '.glb');
    const { scene } = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
    if (spec.position) {
      scene.position.fromArray(spec.position);
      scene.rotation.fromArray(spec.rotationEulerRad);
    }
    scene.traverse(node => { if (manifest.slots.some(slot => slot.proxyNodeName === node.name)) node.visible = false; });
    root.add(scene);
    modules.push({ id: spec.moduleId, root: scene });
  }
  const physics = await createWalking({ root, modules }, { thresholdClearance: .08 });
  try {
    const game = runtime({ physics, groundAt: physics.floorAt });
    const walk = (x, z, dx, dz = 0) => {
      const position = { i: 0, j: 0, u: (x + .25) / 24, v: (z + 14) / 43.5 };
      return game.move({ position, elevation: physics.floorAt(x, z) }, dx, dz).u * 24 - .25;
    };
    expect(physics.floorAt(0, -14)).toBeCloseTo(-.16, 1);
    expect(physics.floorAt(-6, -14)).toBeCloseTo(0, 1);
    expect(walk(0, -14, -6)).toBeCloseTo(-6); // road to sidewalk
    expect(walk(-7, -5, -6)).toBeGreaterThan(-8.8); // storefront wall at speed
    expect(walk(-7, -1.5, -3)).toBeCloseTo(-10); // offset store door
    expect(walk(-7, -12, -4)).toBeCloseTo(-11); // bank
    expect(walk(7, -2.75, 4)).toBeCloseTo(11); // bar
  } finally {
    physics.dispose();
  }
}, 20000);
