// A cached camera and its raster form one impostor. A new camera can sample it by
// transforming its view rays into the original camera's coordinates.
import * as THREE from '../vendor/three/three.module.js';
import { edgesOf } from './boundaries.js';
import { CONFIG } from './config.js';

export const MINIATURE_VIEW_PADDING = CONFIG.portal.miniatureViewPadding;
export const SNAPSHOT_WAIT_FRAME_MS = CONFIG.portal.snapshotWaitFrameMs;
export const SNAPSHOT_MAX_WAIT_MS = CONFIG.portal.snapshotMaxWaitMs;

export function viewTransform(pose) {
  return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pose.pitch, pose.heading, 0, 'YXZ'))
    .setPosition(pose.x, pose.y, pose.z);
}

export function impostorView(pose) {
  const inverse = viewTransform(pose).invert();
  return { pose, toSource: next => new THREE.Matrix4().multiplyMatrices(inverse, viewTransform(next)) };
}

// A fixed north-up camera keeps every edge in view. Project the marker on the
// same ground plane as the miniature, independently of player altitude.
export function miniatureView(plot, padding = CONFIG.portal.miniatureViewPadding) {
  const { west, east, north, south } = edgesOf(plot);
  const span = Math.max(west + east, north + south) * padding;
  const pitch = -Math.PI / 2;
  const pose = { x: (east - west) / 2, y: 0, z: (south - north) / 2, heading: 0, pitch };
  const view = impostorView(pose);
  return {
    span, pose,
    project(x, z) {
      const offset = view.toSource({ ...pose, x, z }).elements;
      return { x: 0.5 + offset[12] / span, y: 0.5 - offset[13] / span };
    },
  };
}

// Capture once per visited world. Wait for headroom but don't starve slow devices.
// Only a single asynchronous GPU readback can be in flight at any time.
export function createSnapshotCache(capture, {
  waitFrameMs = CONFIG.portal.snapshotWaitFrameMs,
  maxWaitMs = CONFIG.portal.snapshotMaxWaitMs,
} = {}) {
  const entries = new Map();
  let pending = false, waitingSince;
  return {
    get: id => entries.get(id),
    update(world, now, frameMs) {
      if (pending || !world?.drawn || world.status !== 'ready' || entries.has(world.id)) return;
      waitingSince ??= now;
      if (frameMs > waitFrameMs && now - waitingSince < maxWaitMs) return;
      pending = true;
      waitingSince = undefined;
      return Promise.resolve().then(() => capture(world)).then(image => {
        entries.set(world.id, image);
      }).catch(error => {
        entries.set(world.id, null);
        console.warn('Miniature unavailable', error);
      }).finally(() => { pending = false; });
    },
  };
}
