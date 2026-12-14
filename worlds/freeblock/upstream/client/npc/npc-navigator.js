import { Group, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

import { LocomotionMixer, loadStreetMocap } from './locomotion-mixer.js';

function shortestAngleDelta(from, to) {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Convert an array of `{ x, y, z }` A* waypoints into an arc-length parameterized polyline.
 */
export function buildPolylinePath(waypoints) {
  const segments = [];
  let totalLength = 0;
  if (!Array.isArray(waypoints) || waypoints.length < 2) {
    return { waypoints: [], segments, totalLength: 0 };
  }
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = new Vector3(waypoints[i].x, waypoints[i].y, waypoints[i].z);
    const b = new Vector3(waypoints[i + 1].x, waypoints[i + 1].y, waypoints[i + 1].z);
    const length = a.distanceTo(b);
    if (length < 1e-4) continue;
    segments.push({ a, b, startDist: totalLength, length });
    totalLength += length;
  }
  return { waypoints, segments, totalLength };
}

/**
 * Sample position, heading yaw, and planar direction at arc-length `dist` along a polyline.
 */
export function samplePolylinePath(pathData, dist, fallbackYaw = 0) {
  if (!pathData?.segments?.length) return null;
  const { segments, totalLength } = pathData;
  const clamped = Math.max(0, Math.min(totalLength, dist));
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (clamped <= seg.startDist + seg.length || i === segments.length - 1) {
      const localT = seg.length > 1e-4 ? Math.max(0, Math.min(1, (clamped - seg.startDist) / seg.length)) : 0;
      const x = seg.a.x + (seg.b.x - seg.a.x) * localT;
      const y = seg.a.y + (seg.b.y - seg.a.y) * localT;
      const z = seg.a.z + (seg.b.z - seg.a.z) * localT;
      const dx = seg.b.x - seg.a.x;
      const dz = seg.b.z - seg.a.z;
      const planar = Math.hypot(dx, dz);
      const yaw = planar > 1e-4 ? Math.atan2(dx, dz) : fallbackYaw;
      return {
        x,
        y,
        z,
        yaw,
        dirX: planar > 1e-4 ? dx / planar : Math.sin(yaw),
        dirZ: planar > 1e-4 ? dz / planar : Math.cos(yaw),
      };
    }
  }
  return null;
}

/**
 * Standalone, zero-UI-coupling NPC pathfinder & mocap locomotion controller.
 * Drops a rigged human GLB + motion-capture clip library directly onto any FreeBlock `walk-grid`
 * (or compatible `{ project, route }` grid) with WebGPU-safe per-frame skeleton matrix flushing.
 */
export function createNpcNavigator({
  grid,
  parent = null,
  modelUrl,
  mocapUrl,
  loader = null,
  hideMeshPattern = /briefcase|公文包/i,
  defaultSpeed = 2.35,
  onArrive = null,
} = {}) {
  const root = new Group();
  root.name = 'freeblock_npc_navigator';
  root.userData.ciwNavigationExcluded = true;
  root.userData.__ignoreStats = true;
  if (parent) parent.add(root);

  const gltfLoader = loader || new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  let activeGrid = grid || null;
  let modelRoot = null;
  let locomotion = null;
  let skeletons = [];
  let loaded = false;
  let loadPromise = null;

  let currentPath = null;
  let dist = 0;
  let speed = 0;
  let targetSpeed = defaultSpeed;
  let yaw = 0;
  let targetYaw = 0;
  let moving = false;
  let arrived = false;
  let loop = false;
  let behavior = 'idle'; // 'idle' | 'prompt' | 'nodding' | 'walking' | 'arrived'
  let nodTimer = 0;
  let postureMood = 'calm';

  function resolveAnchor(point) {
    if (!point) return null;
    if (!activeGrid) return { x: point.x, y: point.y ?? 0, z: point.z };
    return activeGrid.project?.(point) || activeGrid.spawnNear?.(point) || null;
  }

  function applyAnimState() {
    if (!locomotion) return;
    if (behavior === 'prompt') {
      locomotion.speed = 0;
      locomotion.play('idle_neutral', 0.22, false);
      locomotion.play('wave_greet', 0.28, true);
      postureMood = 'happy';
    } else if (behavior === 'nodding') {
      locomotion.speed = 0;
      locomotion.play('idle_neutral', 0.15, false);
      locomotion.play('nod_agree', 0.14, true);
      postureMood = 'happy';
    } else if (behavior === 'walking') {
      locomotion.play(null, 0.22, true);
      const clip = targetSpeed >= 1.25 ? 'walk_brisk' : 'walk';
      locomotion.play(clip, 0.22, false);
      locomotion.speed = Math.max(0.5, speed);
      postureMood = 'calm';
    } else if (behavior === 'arrived') {
      locomotion.speed = 0;
      locomotion.play('idle_neutral', 0.28, false);
      locomotion.play('nod_agree', 0.22, true);
      postureMood = 'happy';
    } else {
      locomotion.speed = 0;
      locomotion.play(null, 0.25, true);
      locomotion.play('idle_neutral', 0.25, false);
      postureMood = 'calm';
    }
  }

  function tickLocomotion(dt) {
    if (!locomotion) return;
    root.updateMatrixWorld(true);
    locomotion.groundY = root.position.y;
    locomotion.speed = moving ? Math.max(0.45, speed) : 0;
    locomotion.update(dt, null, {
      ik: true,
      posture: { mood: postureMood, moving },
    });
    // Explicitly flush boneMatrices so Three.js WebGPURenderer SkinningNode never serves stale poses.
    for (let i = 0; i < skeletons.length; i++) {
      skeletons[i].update();
    }
  }

  async function load() {
    if (loaded) return api;
    if (loadPromise) return loadPromise;
    if (!modelUrl || !mocapUrl) {
      throw new Error('createNpcNavigator requires both modelUrl and mocapUrl');
    }

    loadPromise = (async () => {
      const [gltf, mocapLib] = await Promise.all([
        gltfLoader.loadAsync(modelUrl),
        loadStreetMocap(mocapUrl),
      ]);

      modelRoot = gltf.scene;
      const skelSet = new Set();
      modelRoot.traverse(node => {
        node.userData.ciwNavigationExcluded = true;
        node.userData.__ignoreStats = true;
        if (hideMeshPattern && hideMeshPattern.test(node.name || '')) {
          node.visible = false;
        }
        if (node.isMesh) {
          node.castShadow = true;
          node.receiveShadow = true;
          if (node.isSkinnedMesh) {
            node.frustumCulled = false;
            if (node.skeleton) skelSet.add(node.skeleton);
          }
        }
      });

      root.add(modelRoot);
      root.updateMatrixWorld(true);

      locomotion = new LocomotionMixer(gltf, mocapLib, { groundY: root.position.y });
      for (const clipName of ['idle_neutral', 'walk', 'walk_brisk']) {
        try { locomotion.play(clipName, 0, false); } catch { /* clip optional */ }
      }
      locomotion.play('idle_neutral', 0, false);
      locomotion.update(1 / 60, null, { ik: true, posture: { mood: 'happy', moving: false } });

      skeletons = [...skelSet];
      loaded = true;
      for (const skel of skeletons) skel.update();
      applyAnimState();
      return api;
    })().catch(err => {
      loadPromise = null;
      throw err;
    });

    return loadPromise;
  }

  function setGrid(nextGrid) {
    activeGrid = nextGrid;
  }

  function place(point, nextYaw = 0) {
    const anchor = resolveAnchor(point) || { x: point.x, y: point.y ?? 0, z: point.z };
    root.position.set(anchor.x, anchor.y, anchor.z);
    yaw = nextYaw;
    targetYaw = nextYaw;
    root.rotation.y = yaw;
    dist = 0;
    speed = 0;
    moving = false;
    arrived = false;
    currentPath = null;
    tickLocomotion(1 / 60);
    return anchor;
  }

  function setBehavior(nextBehavior, { nodDuration = 0.42 } = {}) {
    behavior = nextBehavior;
    if (behavior === 'nodding') nodTimer = nodDuration;
    applyAnimState();
  }

  function moveTo(
    targetPos,
    {
      from = null,
      speed: nextSpeed = defaultSpeed,
      loop: shouldLoop = false,
      snapToStart = false,
      startWithNod = false,
      nodDuration = 0.42,
    } = {},
  ) {
    if (!activeGrid) {
      return { status: 'blocked', waypoints: [], segments: [], totalLength: 0 };
    }
    const rawFrom = from || { x: root.position.x, y: root.position.y, z: root.position.z };
    const start = resolveAnchor(rawFrom);
    const goal = resolveAnchor(targetPos);
    if (!start || !goal) {
      return { status: 'blocked', waypoints: [], segments: [], totalLength: 0 };
    }
    const res = activeGrid.route(start, goal);
    const waypoints = Array.isArray(res?.points) && res.points.length ? [start, ...res.points] : [];
    const built = buildPolylinePath(waypoints);
    const status = built.segments.length ? 'ok' : 'blocked';
    if (status !== 'ok') {
      return { status: 'blocked', waypoints: [], segments: [], totalLength: 0 };
    }

    currentPath = { ...built, from: start, to: goal };
    dist = 0;
    arrived = false;
    loop = Boolean(shouldLoop);
    targetSpeed = nextSpeed;

    const first = samplePolylinePath(currentPath, 0, yaw);
    if (startWithNod) {
      speed = 0;
      moving = false;
      behavior = 'nodding';
      nodTimer = nodDuration;
      if (first) targetYaw = first.yaw;
      applyAnimState();
    } else if (snapToStart && first) {
      root.position.set(first.x, first.y, first.z);
      yaw = first.yaw;
      targetYaw = first.yaw;
      root.rotation.y = yaw;
      speed = nextSpeed * 0.7;
      behavior = 'walking';
      applyAnimState();
    } else {
      speed = Math.max(speed, nextSpeed * 0.55);
      behavior = 'walking';
      if (first) targetYaw = first.yaw;
      applyAnimState();
    }
    tickLocomotion(1 / 60);
    return { status: 'ok', ...currentPath };
  }

  function update(dt) {
    const stepDt = Math.min(0.1, Math.max(0, dt));

    if (behavior === 'nodding') {
      nodTimer -= stepDt;
      speed = 0;
      moving = false;
      yaw += shortestAngleDelta(yaw, targetYaw) * (1 - Math.exp(-5.0 * stepDt));
      root.rotation.y = yaw;
      if (nodTimer <= 0) {
        behavior = 'walking';
        applyAnimState();
      }
      tickLocomotion(stepDt);
      return;
    }

    if (!currentPath?.segments?.length || currentPath.totalLength <= 1e-4 || behavior === 'prompt') {
      speed = 0;
      moving = false;
      yaw += shortestAngleDelta(yaw, targetYaw) * (1 - Math.exp(-7.0 * stepDt));
      root.rotation.y = yaw;
      tickLocomotion(stepDt);
      return;
    }

    const { totalLength } = currentPath;
    const remaining = totalLength - dist;
    if (!loop && remaining <= 0.04) {
      dist = totalLength;
      speed = Math.max(0, speed - stepDt * 10);
      moving = false;
      const endSample = samplePolylinePath(currentPath, totalLength, yaw);
      if (endSample) root.position.set(endSample.x, endSample.y, endSample.z);
      if (!arrived) {
        arrived = true;
        behavior = 'arrived';
        applyAnimState();
        if (typeof onArrive === 'function') onArrive(getPose());
      }
      yaw += shortestAngleDelta(yaw, targetYaw) * (1 - Math.exp(-6.5 * stepDt));
      root.rotation.y = yaw;
      tickLocomotion(stepDt);
      return;
    }

    if (behavior !== 'walking') {
      behavior = 'walking';
      applyAnimState();
    }

    const decelScale = !loop && remaining < 1.15 ? Math.max(0.32, remaining / 1.15) : 1.0;
    speed += (targetSpeed * decelScale - speed) * (1 - Math.exp(-7.5 * stepDt));
    moving = speed > 0.1;
    arrived = false;

    const nextDist = loop
      ? (((dist + speed * stepDt) % totalLength) + totalLength) % totalLength
      : Math.min(totalLength, dist + speed * stepDt);
    const wrapped = loop && nextDist < dist;
    dist = nextDist;

    const sample = samplePolylinePath(currentPath, dist, yaw);
    if (!sample) return;
    root.position.set(sample.x, sample.y, sample.z);

    const lookDist = loop ? ((dist + 0.55) % totalLength) : Math.min(totalLength, dist + 0.55);
    const look = samplePolylinePath(currentPath, lookDist, sample.yaw) || sample;
    const ldx = look.x - sample.x;
    const ldz = look.z - sample.z;
    targetYaw = Math.hypot(ldx, ldz) > 0.08 ? Math.atan2(ldx, ldz) : sample.yaw;

    yaw = wrapped ? targetYaw : yaw + shortestAngleDelta(yaw, targetYaw) * (1 - Math.exp(-9.0 * stepDt));
    root.rotation.y = yaw;
    tickLocomotion(stepDt);
  }

  function getWorldPos() {
    return { x: root.position.x, y: root.position.y, z: root.position.z };
  }

  function getPose() {
    const totalLength = currentPath?.totalLength ?? 0;
    return {
      x: Number(root.position.x.toFixed(3)),
      y: Number(root.position.y.toFixed(3)),
      z: Number(root.position.z.toFixed(3)),
      yaw: Number(yaw.toFixed(4)),
      speed: Number(speed.toFixed(2)),
      dist: Number(dist.toFixed(2)),
      progress: totalLength > 1e-4 ? Number((dist / totalLength).toFixed(4)) : 0,
      moving,
      arrived,
      behavior,
      loaded,
    };
  }

  function dispose() {
    locomotion?.dispose();
    locomotion = null;
    skeletons = [];
    loaded = false;
    root.parent?.remove(root);
  }

  const api = {
    root,
    load,
    setGrid,
    place,
    setBehavior,
    moveTo,
    update,
    getWorldPos,
    getPose,
    getPath: () => currentPath,
    samplePathAt: d => samplePolylinePath(currentPath, d, yaw),
    dispose,
  };
  return api;
}
