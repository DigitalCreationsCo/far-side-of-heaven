import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three';
import { cityStreetSigns } from '../client/world/street-signs.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { generateTown } from '../client/world/town-generator.js';
import { createRoomSlotAdapter } from '../client/world/room-slot-adapter.js';
import { createRoadTrafficGraph } from '../client/world/road-traffic-graph.js';
import { mercerVehicle } from '../client/world/mercer-vehicle.js';
import { createWalking } from '../client/world/mercer/walking.js';
import { createWalkGrid } from '../client/world/walk-grid.js';
import { createPlayerVehicle } from '../client/world/player-vehicle.js';
import { createStudioAmbient, preloadAmbient } from './studio-ambient.js';
import catalog from '../public/worlds/room-catalog.json' with { type: 'json' };
import { disposeModelAssets } from '../client/world/dispose-assets.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(cityStreetSigns);

function carStart(town, traffic) {
  const graph = town.roadGraph;
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const candidates = [];
  for (const node of graph.nodes) {
    for (const id of node.neighbors) {
      const next = nodes.get(id);
      const dx = Math.sign(next.x - node.x),
        dz = Math.sign(next.z - node.z);
      // Park on the paved approach beyond the terminal turning arc. The car
      // can wait here while the simulation runs, then join the inbound lane.
      const terminal = node.neighbors.length === 1;
      const offset = terminal ? (town.blueprint.baseLayout === 'mercer_flagship' ? -1.4 : -5.5) : 5;
      const x = node.x + dx * offset - dz * 1.65,
        z = node.z + dz * offset + dx * 1.65;
      const ahead = next.neighbors.some((id) => {
        const other = nodes.get(id);
        return dx * (other.x - next.x) + dz * (other.z - next.z) > 0;
      });
      const score =
        (terminal ? 0 : 1000) +
        (ahead ? 0 : 50) +
        (traffic.isBlocked(x, z, 1.9) ? 10000 : 0) +
        Math.hypot(x - town.spawn.x, z - town.spawn.z);
      candidates.push({ x, y: graph.surfaceY, z, yaw: Math.atan2(dx, dz), score });
    }
  }
  return candidates.sort((a, b) => a.score - b.score)[0];
}

export async function loadTownRooms(slots, rooms, { requiredSlot, warn, onRoomProgress, language = 'en' }) {
  const pending = slots.filter(slot => slot.url && slot.profile !== 'procedural');
  let loaded = 0;
  const report = slot => onRoomProgress?.({
    loaded, total: pending.length, slotId: slot?.id ?? null,
    label: slot?.label ?? catalog.find(room => room.url === slot?.url)?.label[language] ?? slot?.id ?? '',
  });
  report();
  const results = await Promise.allSettled(pending.map(async slot => {
    try {
      await rooms.attach(slot.id, slot.url, slot.profile);
    } catch (error) {
      if (requiredSlot === slot.id) throw error;
      warn(slot.id + ' · ' + error.message);
    } finally {
      loaded++;
      report(slot);
    }
  }));
  const failure = results.find(result => result.status === 'rejected');
  if (failure) throw failure.reason;
}

export async function compileTown(blueprint, warn, { requiredSlot, language, soul, getAudioInput, onHorn, onBaseReady, onRoomProgress } = {}) {
  const town = generateTown(blueprint, { language });
  const { root } = town;
  const bounds = town.groundBounds ?? town.walkBounds;
  let native, vehicleSource, walking, grid, traffic, vehicle, ambient, preloaded;
  const collision = new Group();
  const material = new MeshBasicMaterial();
  const boxes = [];
  function box(x, y, z, w, h, d) {
    const mesh = new Mesh(new BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    collision.add(mesh);
    boxes.push(mesh);
    return mesh;
  }
  const floor = box(
    (bounds.minX + bounds.maxX) / 2,
    -0.12,
    (bounds.minZ + bounds.maxZ) / 2,
    bounds.maxX - bounds.minX,
    0.24,
    bounds.maxZ - bounds.minZ,
  );
  floor.position.y -= 0.16;
  for (const surface of town.groundSurfaces ?? []) {
    if (surface.maxY <= -0.16) continue;
    const mesh = box(
      (surface.minX + surface.maxX) / 2,
      surface.maxY - 0.08,
      (surface.minZ + surface.maxZ) / 2,
      surface.maxX - surface.minX,
      0.16,
      surface.maxZ - surface.minZ,
    );
    mesh.userData.ciwStreetGround = true;
  }
  floor.userData.ciwStreetGround = true;
  const rooms = createRoomSlotAdapter({ root, roomSlots: town.roomSlots, loader, blueprint });
  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    preloaded?.dispose();
    ambient?.dispose();
    walking?.dispose();
    traffic?.dispose();
    vehicle?.dispose();
    rooms.dispose();
    if (vehicleSource && vehicleSource !== native) disposeModelAssets(vehicleSource);
    if (native) {
      native.removeFromParent();
      disposeModelAssets(native);
    }
    boxes.forEach((mesh) => mesh.geometry.dispose());
    material.dispose();
    town.dispose();
    root.removeFromParent();
  }
  try {
    onBaseReady?.(town, rooms);
    preloaded = preloadAmbient();
    // Wait for every sibling before reclaiming a partially compiled town.
    const loads = [
      loader
        .loadAsync('./worlds/assets/mercer/mod_base_street.glb')
        .then(({ scene }) => {
          vehicleSource = scene;
          if (blueprint.baseLayout !== 'mercer_flagship') return;
          native = scene;
          native.traverse((node) => {
            if (/^proxy_/.test(node.name) || node.name === 'veh_templates') node.visible = false;
            if (node.isMesh) {
              node.receiveShadow = true;
              node.castShadow = /building|overpass|foliage/.test(node.parent?.name + node.name);
            }
          });
          root.add(native);
        })
        .catch((error) => {
          if (blueprint.baseLayout === 'mercer_flagship') throw error;
          warn(error.message);
        }),
      loadTownRooms(town.roomSlots, rooms, { requiredSlot, warn, onRoomProgress, language }),
    ];
    const results = await Promise.allSettled(loads);
    const failure = results.find((result) => result.status === 'rejected');
    if (failure) throw failure.reason;
    for (const b of town.buildingColliders) {
      if (b.slotId && rooms.get(b.slotId)) continue;
      box(
        (b.minX + b.maxX) / 2,
        (b.minY + b.maxY) / 2,
        (b.minZ + b.maxZ) / 2,
        b.maxX - b.minX,
        b.maxY - b.minY,
        b.maxZ - b.minZ,
      );
    }
    root.updateMatrixWorld(true);
    collision.updateMatrixWorld(true);
    const modules = [{ id: 'generated', root: collision }];
    if (native) modules.push({ id: 'mod_base_street', root: native });
    for (const room of rooms.values()) {
      modules.push({ id: 'room', root: room.root });
    }
    // Preserve head clearance while stepping over the shallow GLB door sills.
    walking = await createWalking({ root, modules }, { thresholdClearance: 0.08 });
    grid = createWalkGrid(
      boxes.filter((mesh) => mesh.userData.ciwStreetGround),
      {
        raycastGround: (x, z, y, far) => walking.floorAt(x, z, y, far),
        hasBodyClearance: (point, r, h) => !walking.blocks(point, r, h),
      },
      { gridCellSize: 0.6 },
    );
    traffic = createRoadTrafficGraph(town.roadGraph, {
      street: vehicleSource,
      batch: !native,
      count: blueprint.spawns.trafficCount,
    });
    root.add(traffic.root);
    ambient = await createStudioAmbient({ town, rooms, walking, grid, traffic, getAudioInput, warn, preloaded, soul });
    const start = carStart(town, traffic);
    const floorAt = (x, z) => walking.floorAt(x, z, 0.38, 1.2);
    const inside = (x, z) => x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ;
    const road = town.groundSurfaces.filter((surface) => surface.surface === 'road');
    const onRoad = (x, z) => road.some(r => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ);
    vehicle = createPlayerVehicle({
      scene: root,
      model: mercerVehicle(vehicleSource),
      start,
      floorAt,
      blocked: (point, radius) =>
        !inside(point.x, point.z) ||
        walking.blocks(point, radius) ||
        traffic.isBlocked(point.x, point.z, Math.min(radius, 0.38)),
      isDrivable: ({ x, z }, radius) => native ? Math.abs(x) + radius < 4.5 :
        onRoad(x - radius, z) && onRoad(x + radius, z) && onRoad(x, z - radius) && onRoad(x, z + radius),
      permitMove: (point, heading) => traffic.permitPlayer(point, heading),
      getResidents: () => ambient.residents(),
      emit: (event) => {
        if (event.type === 'horn_honk') {
          traffic.hearHorn(event.position);
          ambient.honk(event.position);
          onHorn?.(event.position);
        }
      },
    });
    return { ...town, blueprint, proxies: boxes, rooms, walking, grid, traffic, vehicle, ambient, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
