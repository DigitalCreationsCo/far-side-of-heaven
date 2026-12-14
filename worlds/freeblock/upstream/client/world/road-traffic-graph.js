import { DynamicDrawUsage, Float32BufferAttribute, MeshStandardMaterial, Group, InstancedMesh, Matrix4 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bakeStaticGeometry } from './static-mesh-batch.js';
import { mercerVehicle } from './mercer-vehicle.js';

const CAR_LENGTH = 3.6;
const CAR_WIDTH = 1.65;
const LANE_OFFSET = 1.65;
const MAX_SPEED = 4.6;
const PHASE_LENGTH = 7;
const modelNames = ['veh_nyc_yellow_taxi', 'veh_sedan_dark_west', 'veh_coupe_crimson_east'];
const laneKey = (from, to) => JSON.stringify([from.id, to.id]);
const heading = (x, z) => Math.atan2(x, z);

export function roadSignalPhase(node, time) {
  if (!Number.isFinite(node.signalOffset) && (node.neighbors?.length ?? 0) < 3) return 'uncontrolled';
  const period = PHASE_LENGTH * 2;
  const phase = ((time + (node.signalOffset ?? 0)) % period + period) % period;
  const phaseTime = phase % PHASE_LENGTH;
  if (phaseTime >= PHASE_LENGTH - 1) return 'all_red';
  return phase < PHASE_LENGTH ? 'east_west' : 'north_south';
}

function compileLanes(roadGraph) {
  const nodes = new Map(roadGraph.nodes.map(node => [node.id, node]));
  const lanes = new Map();
  for (const { from, to } of roadGraph.edges) {
    for (const [start, end] of [[nodes.get(from), nodes.get(to)], [nodes.get(to), nodes.get(from)]]) {
      if (!start || !end) continue;
      const length = Math.hypot(end.x - start.x, end.z - start.z);
      if (length < CAR_LENGTH + 1) continue;
      const reach = Math.min(4.65, length * .30);
      const dx = (end.x - start.x) / length;
      const dz = (end.z - start.z) / length;
      const lane = {
        key: laneKey(start, end), start, end, dx, dz, length, reach,
        x: start.x - dz * LANE_OFFSET, z: start.z + dx * LANE_OFFSET,
        axis: Math.abs(dx) >= Math.abs(dz) ? 'east_west' : 'north_south',
      };
      lane.distance = length - 2 * reach;
      lanes.set(lane.key, lane);
    }
  }
  const departures = new Map();
  for (const lane of lanes.values()) {
    if (!departures.has(lane.start.id)) departures.set(lane.start.id, []);
    departures.get(lane.start.id).push(lane);
  }
  for (const lane of lanes.values()) {
    const outgoing = departures.get(lane.end.id) ?? [];
    const onward = outgoing.filter(next => next.end.id !== lane.start.id);
    lane.outgoing = onward.length ? onward : outgoing;
    lane.outgoing.sort((a, b) => Math.atan2(a.dx, a.dz) - Math.atan2(b.dx, b.dz));
  }
  return [...lanes.values()];
}

function makeTurn(from, to) {
  const ax = from.x + from.dx * (from.length - from.reach);
  const az = from.z + from.dz * (from.length - from.reach);
  const bx = to.x + to.dx * to.reach;
  const bz = to.z + to.dz * to.reach;
  const bend = Math.min(from.reach, to.reach) * 1.15;
  const c = { x: ax + from.dx * bend, z: az + from.dz * bend };
  const d = { x: bx - to.dx * bend, z: bz - to.dz * bend };
  const points = [];
  let length = 0;
  for (let index = 0; index <= 12; index++) {
    const t = index / 12, s = 1 - t;
    const x = s ** 3 * ax + 3 * s * s * t * c.x + 3 * s * t * t * d.x + t ** 3 * bx;
    const z = s ** 3 * az + 3 * s * s * t * c.z + 3 * s * t * t * d.z + t ** 3 * bz;
    if (index) length += Math.hypot(x - points[index - 1].x, z - points[index - 1].z);
    points.push({ x, z, length });
  }
  return { points, length, to };
}

function locateCar(car, y) {
  const { lane, turn, progress, model } = car;
  if (turn) {
    const index = Math.max(1, turn.points.findIndex(point => point.length >= progress));
    const a = turn.points[index - 1], b = turn.points[index];
    const t = (progress - a.length) / (b.length - a.length);
    model.group.position.set(a.x + (b.x - a.x) * t, y, a.z + (b.z - a.z) * t);
    car.yaw = heading(b.x - a.x, b.z - a.z);
  } else {
    const distance = lane.reach + progress;
    model.group.position.set(lane.x + lane.dx * distance, y, lane.z + lane.dz * distance);
    car.yaw = heading(lane.dx, lane.dz);
  }
  model.group.rotation.y = car.yaw;
}

// The authored fleet uses solid paints, metals and trims. Keep their individual
// PBR response in vertex attributes so each make needs just one opaque body pass.
function fleetBodyMaterial() {
  const material = new MeshStandardMaterial({vertexColors:true});
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec2 fleetSurface; varying vec2 vFleetSurface;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFleetSurface = fleetSurface;');
    shader.fragmentShader = 'varying vec2 vFleetSurface;\n' + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFleetSurface.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFleetSurface.y;');
  };
  return material;
}

function bakeFleetSurface(part, material) {
  const count = part.attributes.position.count;
  const colors = new Float32Array(count * 3), surface = new Float32Array(count * 2);
  for (let i=0;i<count;i++) {
    material.color.toArray(colors,i*3);
    surface[i*2]=material.roughness;
    surface[i*2+1]=material.metalness;
  }
  for (const name of Object.keys(part.attributes)) {
    if (name !== 'position' && name !== 'normal') part.deleteAttribute(name);
  }
  part.setAttribute('color',new Float32BufferAttribute(colors,3));
  part.setAttribute('fleetSurface',new Float32BufferAttribute(surface,2));
}

// Cars of the same make share batched body parts. Tail lights retain independent intensity.
function batchFleet(root, cars) {
  const batches = [];
  const bodyMaterial = fleetBodyMaterial();
  const pose = new Matrix4();
  for (const name of modelNames) {
    const fleet = cars.filter(car => car.model.group.name === name);
    if (!fleet.length) continue;
    const source = fleet[0].model;
    source.group.updateMatrixWorld(true);
    const byMaterial = new Map();
    source.group.traverse(node => {
      if (!node.isMesh || node.material === source.tailMat) return;
      const original = node.material;
      const solid = original.isMeshStandardMaterial && !original.transparent && !original.map && !original.normalMap
        && !original.emissive?.getHex() && !original.vertexColors && !original.metalnessMap && !original.roughnessMap;
      const part = bakeStaticGeometry(node,node.matrixWorld);
      const material = solid ? bodyMaterial : original;
      if (solid) bakeFleetSurface(part,original);
      if (!byMaterial.has(material)) byMaterial.set(material,[]);
      byMaterial.get(material).push(part);
    });
    for (const [material, parts] of byMaterial) {
      const geometry = mergeGeometries(parts);
      for (const part of parts) part.dispose();
      const batch = new InstancedMesh(geometry, material, Math.max(1001, fleet.length));
      batch.count = fleet.length;
      batch.instanceMatrix.setUsage(DynamicDrawUsage);
      batch.castShadow = true;
      batch.receiveShadow = true;
      batch.frustumCulled = false;
      root.add(batch);
      batches.push({ batch, fleet });
    }
    for (const car of fleet) {
      const lights = new Group();
      car.model.group.traverse(node => {
        if (!node.isMesh || node.material !== car.model.tailMat) return;
        node.updateWorldMatrix(true, false);
        const light = node.clone(false);
        light.matrix.copy(node.matrixWorld);
        light.castShadow = false;
        light.receiveShadow = false;
        light.matrixAutoUpdate = false;
        lights.add(light);
      });
      root.add(lights);
      car.lights = lights;
    }
  }
  return {
    update() {
      for (const { batch, fleet } of batches) {
        fleet.forEach((car, index) => {
          const group = car.model.group;
          pose.compose(group.position, group.quaternion, group.scale);
          batch.setMatrixAt(index, pose);
        });
        batch.instanceMatrix.needsUpdate = true;
      }
      for (const car of cars) {
        car.lights.position.copy(car.model.group.position);
        car.lights.quaternion.copy(car.model.group.quaternion);
      }
    },
    dispose() {
      bodyMaterial.dispose();
      for (const { batch } of batches) {
        batch.geometry.dispose();
        batch.dispose();
      }
    },
  };
}

export function createRoadTrafficGraph(roadGraph, { street, count = 6, onEvent, batch = !street } = {}) {
  const root = new Group();
  root.name = 'Generated town traffic';
  root.userData.ciwNavigationExcluded = true;
  const lanes = compileLanes(roadGraph);
  const maxCars = Math.min(Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 6, lanes.length, 64);
  const surfaceY = roadGraph.surfaceY ?? 0;
  const cars = Array.from({ length: maxCars }, (_, index) => {
    const lane = lanes[Math.floor(index * lanes.length / maxCars)];
    const model = mercerVehicle(street, modelNames[index % modelNames.length], CAR_LENGTH, CAR_WIDTH);
    model.group.rotation.order = 'YXZ';
    return { index, model, home: lane, steps: 0, traveled: 0, speed: 0 };
  });
  const visuals = batch ? batchFleet(root, cars) : null;
  if (!visuals) root.add(...cars.map(car => car.model.group));
  const reservations = new Map();
  let playerJunction = null;
  const junctions = roadGraph.nodes.filter(node => node.neighbors.length >= 3);
  function permitPlayer(point, yaw) {
    const junction = junctions.find(node => Math.max(Math.abs(point.x - node.x), Math.abs(point.z - node.z)) < 6.6);
    if (!junction) {
      playerJunction = null;
      return true;
    }
    if (playerJunction === junction.id) return true;
    const axis = Math.abs(Math.sin(yaw)) > Math.abs(Math.cos(yaw)) ? 'east_west' : 'north_south';
    if (reservations.has(junction.id) || roadSignalPhase(junction, clock) !== axis) return false;
    playerJunction = junction.id;
    return true;
  }
  let clock = 0;
  let disposed = false;

  function reset() {
    if (disposed) return;
    clock = 0;
    playerJunction = null;
    reservations.clear();
    for (const car of cars) {
      Object.assign(car, {
        lane: car.home, progress: car.home.distance * .48, turn: null,
        steps: 0, traveled: 0, speed: 2.6, pitch: 0, dive: 0, jamTime: 0,
        jam: false, reason: null, lastBrake: -Infinity, lastHorn: -Infinity,
        lastStop: null, hornUntil: 0, hornsHeard: 0,
      });
      car.model.group.rotation.x = 0;
      car.model.tailMat.emissiveIntensity = .28;
      locateCar(car, surfaceY);
    }
    visuals?.update();
  }

  function nextLane(car) {
    const choices = car.lane.outgoing;
    const index = (car.index + car.steps) % choices.length;
    return choices[index];
  }

  function gapAhead(car, player, pedestrians) {
    const position = car.model.group.position;
    const dx = Math.sin(car.yaw), dz = Math.cos(car.yaw);
    let gap = Infinity;
    let reason = null;
    function obstacle(distance, cause) {
      if (distance >= gap) return;
      gap = distance;
      reason = cause;
    }
    function checkBody(center, radius, halfLength = 0, yaw = 0) {
      const x = center.x - position.x, z = center.z - position.z;
      const longitudinal = x * dx + z * dz;
      const lateral = x * dz - z * dx;
      const rotation = yaw - car.yaw;
      const width = Math.abs(Math.cos(rotation)) * radius + Math.abs(Math.sin(rotation)) * halfLength;
      const extent = Math.abs(Math.cos(rotation)) * halfLength + Math.abs(Math.sin(rotation)) * radius;
      if (Math.abs(lateral) < CAR_WIDTH / 2 + width && longitudinal >= -extent) {
        obstacle(longitudinal - extent - CAR_LENGTH / 2, 'obstacle');
      }
    }
    if (player?.position) checkBody(player.position, (player.width ?? CAR_WIDTH) / 2, (player.length ?? CAR_LENGTH) / 2, player.yaw ?? 0);
    for (const pedestrian of pedestrians) {
      if (pedestrian) checkBody(pedestrian.position ?? pedestrian, pedestrian.radius ?? .4);
    }
    if (!car.turn) {
      for (const other of cars) {
        if (other !== car && !other.turn && other.lane === car.lane && other.progress > car.progress) {
          obstacle(other.progress - car.progress - CAR_LENGTH, other.jam ? 'obstacle' : 'queue');
        }
      }
      if (car.lane.distance - car.progress < 6) {
        const phase = roadSignalPhase(car.lane.end, clock);
        const owner = reservations.get(car.lane.end.id) || playerJunction === car.lane.end.id;
        const next = nextLane(car);
        const outgoingBlocked = cars.some(other => other !== car && !other.turn && other.lane === next && other.progress < CAR_LENGTH + .65);
        if (!next || owner || outgoingBlocked || (phase !== 'uncontrolled' && phase !== car.lane.axis)) {
          obstacle(car.lane.distance - car.progress, owner || outgoingBlocked ? 'crossing' : 'signal');
        }
      }
    }
    return { gap, reason };
  }

  function emit(type, car) {
    const { x, y, z } = car.model.group.position;
    onEvent?.({ type, position: { x, y, z }, carIndex: car.index });
  }

  function advance(car, dt, player, pedestrians) {
    const { gap, reason } = gapAhead(car, player, pedestrians);
    const previous = car.speed;
    const pace = clock < car.hornUntil ? 1.2 : car.turn ? 3.2 : MAX_SPEED;
    // A short gap limits both following speed and the maximum swept distance.
    const target = Math.max(0, Math.min(pace, Math.sqrt(2 * 6 * Math.max(0, gap - .36))));
    const braking = target < previous;
    car.speed = braking ? Math.max(target, previous - dt * 9.2) : Math.min(target, previous + dt * 2.8);
    if (gap < .38) car.speed = 0;
    if (reason === 'obstacle' && previous > 1.6 && target < .6 && clock - car.lastBrake > 1.6) {
      car.lastBrake = clock;
      car.dive = .085;
      emit('car_brake', car);
    }
    car.jam = reason === 'obstacle' && car.speed < .25;
    car.reason = car.speed < .3 ? reason : null;
    if (car.reason) car.lastStop = car.reason;
    car.jamTime = car.jam ? car.jamTime + dt : 0;
    if (car.jamTime >= .8 && clock - car.lastHorn >= 3.2) {
      car.lastHorn = clock;
      emit('traffic_horn', car);
    }
    car.dive = Math.max(0, car.dive - dt * .24);
    const decel = Math.max(0, previous - car.speed) / dt;
    const targetPitch = Math.min(.098, decel * .007 + car.dive);
    car.pitch += (targetPitch - car.pitch) * Math.min(1, dt * 14);
    car.model.group.rotation.x = car.pitch;
    car.model.tailMat.emissiveIntensity = braking || car.reason ? 3.2 : .28;

    let distance = Math.min(car.speed * dt, Math.max(0, gap - .35));
    if (car.turn) {
      distance = Math.min(distance, car.turn.length - car.progress);
      car.progress += distance;
      if (car.progress >= car.turn.length - 1e-6) {
        reservations.delete(car.lane.end.id);
        car.lane = car.turn.to;
        car.turn = null;
        car.progress = 0;
        car.steps++;
      }
    } else {
      distance = Math.min(distance, car.lane.distance - car.progress);
      car.progress += distance;
      if (car.progress >= car.lane.distance - 1e-6) {
        const next = nextLane(car);
        reservations.set(car.lane.end.id, car);
        car.turn = makeTurn(car.lane, next);
        car.progress = 0;
      }
    }
    car.traveled += distance;
    locateCar(car, surfaceY);
  }

  reset();
  return {
    root,
    step(dt, player, pedestrians = []) {
      if (disposed || !Number.isFinite(dt) || dt <= 0) return;
      // Bound work after background tabs resume and substep traffic collisions.
      let remaining = Math.min(dt, 2);
      while (remaining > 1e-6) {
        const slice = Math.min(1 / 30, remaining);
        clock += slice;
        remaining -= slice;
        for (const car of cars) advance(car, slice, player, pedestrians);
      }
      visuals?.update();
    },
    reset,
    permitPlayer,
    hearHorn(point) {
      for (const car of cars) {
        const p = car.model.group.position;
        if (Math.hypot(point.x - p.x, point.z - p.z) > 24) continue;
        car.hornUntil = clock + 1.6;
        car.hornsHeard++;
      }
    },
    isBlocked(x, z, radius = .35) {
      return !disposed && cars.some(car => {
        const p = car.model.group.position;
        const dx = x - p.x, dz = z - p.z;
        const sin = Math.sin(car.yaw), cos = Math.cos(car.yaw);
        return Math.abs(dx * cos - dz * sin) < CAR_WIDTH / 2 + radius &&
          Math.abs(dx * sin + dz * cos) < CAR_LENGTH / 2 + radius;
      });
    },
    stats() {
      return {
        time: clock,
        blocked: cars.filter(car => car.jam).length,
        signals: Object.fromEntries(roadGraph.nodes.map(node => [node.id, roadSignalPhase(node, clock)])),
        cars: cars.map(car => ({
          x: car.model.group.position.x, z: car.model.group.position.z,
          speed: car.speed, yaw: car.yaw, pitch: car.pitch, jam: car.jam, reason: car.reason,
          lastStop: car.lastStop, hornsHeard: car.hornsHeard, from: car.lane.start.id, to: car.lane.end.id,
          crossings: car.steps, traveled: car.traveled, direction: Math.sign(car.lane.dz || car.lane.dx),
        })),
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      visuals?.dispose();
      for (const car of cars) car.model.dispose();
      root.clear();
      root.removeFromParent();
    },
  };
}
