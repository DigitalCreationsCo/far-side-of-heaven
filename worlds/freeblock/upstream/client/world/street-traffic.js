// Distances are measured along FreeBlock Street, with one lane in each direction.
import { Group } from 'three';
import { mercerVehicle } from './mercer-vehicle.js';

const start = -70, end = 11, length = end - start;
const ahead = (z, otherZ, sign) => ((otherZ - z) * sign + length) % length;

export function createStreetTraffic(street, { onEvent = null } = {}) {
  const root = new Group();
  root.name = 'FreeBlock traffic';
  const cars = Array.from({ length: 6 }, (_, i) => {
    const sign = i % 2 ? 1 : -1;
    const model = mercerVehicle(
      street,
      ['veh_nyc_yellow_taxi', 'veh_sedan_dark_west', 'veh_coupe_crimson_east'][i % 3],
      3.7,
      1.65,
    );
    root.add(model.group);
    const homeX = -sign * 1.7;
    const homeY = -0.16;
    const homeZ = -48 + Math.floor(i / 2) * 24 + (i % 2) * 4;
    model.group.rotation.order = 'YXZ';
    model.group.position.set(homeX, homeY, homeZ);
    model.group.rotation.y = sign > 0 ? 0 : Math.PI;
    return {
      index: i,
      model,
      sign,
      homeX,
      homeY,
      homeZ,
      pos: model.group.position,
      speed: 3,
      approachSpeed: 3,
      pitch: 0,
      brakeDive: 0,
      jam: false,
      hardBraking: false,
      brakedForObstacle: false,
      jamTime: 0,
      lastBrakeEvent: -Infinity,
      lastHornEvent: -Infinity,
    };
  });

  const lamps = new Set();
  street?.traverse?.(node => {
    for (const material of [].concat(node.material || [])) {
      if (/^emissive_traffic_(red|green)$/.test(material.name)) lamps.add(material);
    }
  });

  let clock = 0;

  function step(dt, player, pedestrians = []) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    clock += dt;
    const red = clock % 18 > 13;
    for (const lamp of lamps) {
      lamp.emissiveIntensity = (lamp.name === 'emissive_traffic_red') === red ? 2.4 : 0;
    }

    for (const car of cars) {
      const { pos, sign } = car;
      let gap = Infinity;
      let cause = false;
      function obstacle(distance, isLiveBlock = false) {
        if (distance < gap) {
          gap = distance;
          cause = isLiveBlock;
        }
      }

      if (player) {
        const angle = player.yaw || 0;
        const lateral = Math.abs(Math.sin(angle)) * 1.9 + Math.abs(Math.cos(angle)) * .85;
        const extent = Math.abs(Math.cos(angle)) * 1.9 + Math.abs(Math.sin(angle)) * .85;
        const d = (player.position.z - pos.z) * sign;
        if (Math.abs(player.position.x - pos.x) < .86 + lateral && d >= -extent) {
          obstacle(d - extent - 1.9, true);
        }
      }

      for (const p of pedestrians) {
        if (!p) continue;
        const d = (p.z - pos.z) * sign;
        if (Math.abs(p.x - pos.x) < 1.24 && d >= -0.35) {
          obstacle(d - 2.25, true);
        }
      }

      for (const other of cars) {
        if (other !== car && other.sign === sign) {
          obstacle(ahead(pos.z, other.pos.z, sign) - 3.8, other.jam || other.hardBraking);
        }
      }

      if (red) {
        for (const center of [-21, 5]) {
          const crossing = (center - 1.4 * sign - pos.z) * sign;
          if (crossing > 0) obstacle(crossing - 2, false);
        }
      }

      const prevSpeed = car.speed;
      if (!cause || prevSpeed > 1.5) {
        car.approachSpeed = Math.max(prevSpeed, cause ? car.approachSpeed : prevSpeed);
      }
      if (!cause && prevSpeed > 1.6) {
        car.brakedForObstacle = false;
      }
      const target = Math.max(0, Math.min(4.2, (gap - 1) * 1.8));
      const braking = target < prevSpeed || target < .2;
      car.speed += Math.sign(target - car.speed) * Math.min(Math.abs(target - car.speed), dt * (braking ? 9.2 : 2.6));

      const suddenStop = (prevSpeed > 1.2 && target < 0.35) ||
        (!car.brakedForObstacle && car.approachSpeed > 1.2 && target < 0.55 && car.speed < 1.1);
      if (cause && braking && suddenStop) {
        car.brakedForObstacle = true;
        car.brakeDive = Math.max(car.brakeDive, 0.088);
        car.hardBraking = true;
        if (clock - car.lastBrakeEvent > 1.6) {
          car.lastBrakeEvent = clock;
          onEvent?.({
            type: 'car_brake',
            position: { x: pos.x, y: pos.y, z: pos.z },
            carIndex: car.index,
          });
        }
      }

      // Animate forward nose-dive pitch on hard deceleration and rebound smoothly.
      const decel = Math.max(0, (prevSpeed - car.speed) / Math.max(dt, 1e-3));
      car.brakeDive = Math.max(0, car.brakeDive - dt * 0.24);
      const desiredPitch = Math.min(0.098, decel * 0.007 + car.brakeDive);
      car.pitch += (desiredPitch - car.pitch) * Math.min(1, dt * 14);
      car.model.group.rotation.x = car.pitch;

      car.jam = cause && car.speed < .26;
      if (car.jam) {
        car.jamTime += dt;
        if (car.jamTime >= 0.8 && clock - car.lastHornEvent >= 3.2) {
          car.lastHornEvent = clock;
          onEvent?.({
            type: 'traffic_horn',
            position: { x: pos.x, y: pos.y, z: pos.z },
            carIndex: car.index,
          });
        }
      } else {
        car.jamTime = 0;
        if (car.speed > 1.5) {
          car.hardBraking = false;
          car.brakedForObstacle = false;
        }
      }

      const distance = Math.min(car.speed * dt, Math.max(0, gap - .8));
      pos.z = start + ((pos.z - start + distance * sign + length) % length);
      car.model.tailMat.emissiveIntensity = (braking || car.jam) ? 3.2 : .28;
    }
  }

  function reset() {
    clock = 0;
    for (const lamp of lamps) {
      lamp.emissiveIntensity = lamp.name === 'emissive_traffic_red' ? 0 : 2.4;
    }
    for (const car of cars) {
      car.pos.set(car.homeX, car.homeY, car.homeZ);
      car.speed = 3;
      car.approachSpeed = 3;
      car.pitch = 0;
      car.brakeDive = 0;
      car.jam = false;
      car.hardBraking = false;
      car.brakedForObstacle = false;
      car.jamTime = 0;
      car.lastBrakeEvent = -Infinity;
      car.lastHornEvent = -Infinity;
      car.model.group.rotation.x = 0;
      car.model.tailMat.emissiveIntensity = .28;
    }
  }

  return {
    root,
    step,
    reset,
    isBlocked(x, z, radius = .35) {
      return cars.some(({ pos }) => Math.abs(pos.x - x) < .83 + radius && Math.abs(pos.z - z) < 1.85 + radius);
    },
    stats() {
      return {
        blocked: cars.filter(c => c.jam).length,
        cars: cars.map(c => ({
          x: c.pos.x,
          z: c.pos.z,
          speed: c.speed,
          pitch: c.pitch,
          jam: c.jam,
          direction: c.sign,
        })),
      };
    },
    dispose() {
      for (const car of cars) car.model.dispose();
      root.removeFromParent();
    },
  };
}
