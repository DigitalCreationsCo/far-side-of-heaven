import { Vector3 } from 'three';

export function recenterDriveYaw(offset, speed, idleMs, dt) {
  if (idleMs <= 2200 || Math.abs(speed) <= .8) return offset;
  return offset * Math.exp(-.55 * dt);
}

export function createDriveCamera() {
  let driveCamYawOffset = 0, driveCamPitch = .32, lastLook = 0;
  let initialized = false;
  const driveCamPos = new Vector3(), driveCamLook = new Vector3();
  const targetPos = new Vector3(), pivot = new Vector3(), probe = new Vector3();
  function update(camera, car, walking, dt) {
    const blend = initialized ? -Math.expm1(-12 * dt) : 1;
    driveCamYawOffset = recenterDriveYaw(driveCamYawOffset, car.speed, performance.now() - lastLook, dt);
    const angle = car.yaw + driveCamYawOffset;
    pivot.copy(car.position);
    pivot.y += 1;
    const distance = 5.4 * Math.cos(driveCamPitch);
    targetPos.set(-Math.sin(angle) * distance, 5.4 * Math.sin(driveCamPitch), -Math.cos(angle) * distance).add(pivot);
    driveCamLook.lerp(pivot, blend);
    driveCamPos.lerp(targetPos, blend);
    const steps = Math.ceil(pivot.distanceTo(driveCamPos) / .24);
    for (let step = 1; step <= steps; step++) {
      probe.lerpVectors(pivot, driveCamPos, step / steps);
      if (walking?.blocks(probe, .14, .3)) {
        driveCamPos.lerpVectors(pivot, driveCamPos, (step - 1) / steps);
        break;
      }
    }
    camera.position.copy(driveCamPos);
    camera.lookAt(driveCamLook);
    initialized = true;
  }
  function reset() {
    initialized = false;
    driveCamYawOffset = 0;
    driveCamPitch = .32;
  }
  function look(dx, dy) {
    const angle = driveCamYawOffset - dx * .006;
    driveCamYawOffset = Math.atan2(Math.sin(angle), Math.cos(angle));
    driveCamPitch = Math.max(.12, Math.min(.62, driveCamPitch + dy * .004));
    lastLook = performance.now();
  }
  return { update, look, reset, get yawOffset() { return driveCamYawOffset; }, get pitch() { return driveCamPitch; } };
}
