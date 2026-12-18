import { it, expect, vi } from 'vitest';
import { Group, Matrix4, MeshBasicMaterial } from 'three';
import { city } from '../worlds/vespera/upstream/film/city.js';
import { BoxGeometry, InstancedMesh } from 'three';
import { createCityPhysics } from '../src/vespera-physics.js';
import { boundary } from '../worlds/vespera/world.js';
import { metersFromNormalised, createBoundaryPlot } from '../src/boundaries.js';
import { createCellPlacement } from '../src/atlas.js';
import { createGameplay } from '../src/gameplay.js';
vi.mock('../worlds/vespera/upstream/film/light.js', () => ({ material: new MeshBasicMaterial(), u: {}, math: '' }));
it('samples the east bank', async () => {
  const blocks = new Group();
  city(blocks);
  const physics = await createCityPhysics(blocks, boundary.shape, .24, 1.14);
  try {
    const game = runtime(physics);
    const player = { position: { i: 0, j: 0, u: 0, v: 0 }, lift: 0 };
    game.spawn(player);
    expect(player.elevation).toBeCloseTo(0, 2);
    const plot = createBoundaryPlot(boundary, { unitsPerMeter: .24 });
    const offset = metersFromNormalised(player.position.u, player.position.v, plot);
    const x = 24 + offset.x * .24, z = -8 + offset.z * .24;
    expect(physics.blocks({x, y: 1.14, z})).toBe(false);
    expect(physics.supportAt(x, z)).toBeCloseTo(1.14);
    // Each inner seam midpoint has clear space on both sides for a reversible crossing.
    for (const [sx, sz, dx, dz] of [[12, -8, 1, 0], [33.6, -8, 1, 0], [24, -23, 0, 1], [24, 7, 0, 1]]) {
      for (const offset of [-.12, 0, .12]) {
        expect(physics.blocks({ x: sx + dx * offset, y: 1.14, z: sz + dz * offset }), `${sx},${sz} at ${offset}`).toBe(false);
      }
    }
    expect(physics.supportAt(21.62, -7, 100)).toBeGreaterThan(4);
  } finally { physics.dispose(); }
},20000);


function runtime(physics) {
  const plot = createBoundaryPlot(boundary, { unitsPerMeter: .24 });
  const atlas = { worldAt: () => ({ id: 'city', plot, boundary }) };
  const host = { worlds: new Map([['city', { status: 'ready', instance: { physics, groundDatum: 1.14 } }]]) };
  return createGameplay(atlas, host, createCellPlacement(() => plot), () => plot);
}

it('separates the road, overhead deck and harbor at city scale', async () => {
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 2);
  mesh.name = 'cube';
  for (const i of [0,1]) mesh.setMatrixAt(i, new Matrix4().makeScale(4,.1,4).setPosition(24,1.09+i,-8));
  const physics = await createCityPhysics(mesh, boundary.shape, .24, 1.14);
  try {
    expect(physics.supportAt(24,-8,1.14)).toBeCloseTo(1.14);
    expect(physics.supportAt(24,-8,3)).toBeCloseTo(2.14);
    expect(physics.supportAt(30,-8,3)).toBe(0);
    const game = runtime(physics);
    const position = { i:0,j:0,u:0,v:0 };
    expect(game.rise(position,0,10)).toBeCloseTo(1.9,1);
    const player = { position, localHeight: 2.14, lift: 0 };
    game.spawn(player);
    expect(player.elevation).toBeCloseTo(1/.24);
  } finally { physics.dispose(); }
});

it.each([1.69, 1.7, 2.5])('checks a %s metre wall against eye level at sprint speed', async height => {
  const mesh = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 2);
  mesh.name = 'cube';
  mesh.setMatrixAt(0, new Matrix4().makeScale(6, .1, 4).setPosition(24, 1.09, -8));
  mesh.setMatrixAt(1, new Matrix4().makeScale(.7, height * .24, 3).setPosition(25, 1.14 + height * .12, -8));
  const physics = await createCityPhysics(mesh, boundary.shape, .24, 1.14);
  try {
    const game = runtime(physics);
    const player = { position: { i: 0, j: 0, u: 0, v: 0 }, grounded: true, elevation: 0 };
    const next = game.move(player, 4, 0);
    const plot = createBoundaryPlot(boundary, { unitsPerMeter: .24 });
    const { x } = metersFromNormalised(next.u, next.v, plot);
    if (height < 1.7) {
      expect(x).toBeCloseTo(4);
      expect(player.elevation).toBeCloseTo(height);
    } else {
      expect(x).toBeLessThan(2.71);
      expect(player.elevation).toBe(0);
    }
  } finally { physics.dispose(); }
});
