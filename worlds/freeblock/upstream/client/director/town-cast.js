import {
  Box3, CanvasTexture, Group, MathUtils, Mesh, MeshBasicMaterial, PlaneGeometry, Sprite,
  SpriteMaterial, SRGBColorSpace, Vector3,
} from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { LocomotionMixer, loadStreetMocap } from '../npc/locomotion-mixer.js';
import { STREET_MOTIONS } from '../npc/core-motions.js';
import { createCoffeeProps } from '../world/coffee-props.js';
import { disposeModelAssets } from '../world/dispose-assets.js';
import { createWalkGrid } from '../world/walk-grid.js';

export const PROFILES = [
  { id: 'riley', name: { en: 'Riley', zh: '莱利' }, role: { en: 'Short-tempered coffee regular', zh: '暴躁咖啡客' },
    temper: 78, gossip: 30, color: 0xe76f51, x: -5.4, z: -4.4 },
  { id: 'jia', name: { en: 'Jia', zh: '小嘉' }, role: { en: 'Gossip-loving student', zh: '爱吃瓜的学生' },
    temper: 32, gossip: 95, color: 0xf4c44e, x: -6.6, z: -6.8 },
  { id: 'mika', name: { en: 'Mika', zh: '米卡' }, role: { en: 'Proud shop clerk', zh: '傲娇店员' },
    temper: 64, gossip: 66, color: 0xc77dff, x: -5.4, z: -9.6 },
  { id: 'chen', name: { en: 'Chen', zh: '老陈' }, role: { en: 'Sleepy night-shift courier', zh: '困倦夜班跑腿' },
    temper: 55, gossip: 42, color: 0x38bdf8, x: -5.4, z: -12.8 },
  { id: 'zoe', name: { en: 'Zoe', zh: '佐伊' }, role: { en: 'Live-streaming vlogger', zh: '街拍直播博主' },
    temper: 48, gossip: 91, color: 0xf472b6, x: -5.4, z: -16.0 },
  { id: 'leo', name: { en: 'Leo', zh: '利奥' }, role: { en: 'Over-caffeinated trader', zh: '焦虑操盘手' },
    temper: 72, gossip: 52, color: 0xfb923c, x: 5.4, z: -4.0 },
  { id: 'morgan', name: { en: 'Morgan', zh: '摩根' }, role: { en: 'Stone-faced security guard', zh: '冷面保安' },
    temper: 46, gossip: 18, color: 0x5c85e6, x: 6.2, z: -7.6 },
  { id: 'rio', name: { en: 'Rio', zh: '里奥' }, role: { en: 'Nosy bartender', zh: '八卦酒保' },
    temper: 38, gossip: 88, color: 0x34d399, x: 5.4, z: -10.0 },
  { id: 'eli', name: { en: 'Eli', zh: '伊莱' }, role: { en: 'Easygoing office worker', zh: '佛系上班族' },
    temper: 22, gossip: 48, color: 0x94a3b8, x: 6.2, z: -13.2 },
  { id: 'nora', name: { en: 'Nora', zh: '诺拉' }, role: { en: 'Fast-walking dog sitter', zh: '急性子代遛员' },
    temper: 58, gossip: 74, color: 0xa3e635, x: 5.4, z: -16.4 },
];

export const PACE_SPEEDS = Object.freeze({
  snatch: 3.85,
  holder: 2.85,
  panic: 2.7,
  chase: 2.45,
  brisk: 1.78,
  wander: 0.85,
});

function wrapText(context, text, width) {
  const lines = [];
  let line = '';
  for (const word of text.match(/[a-zA-Z0-9’'-]+|[^a-zA-Z0-9’'-]/gu) || []) {
    if (line && context.measureText(line + word).width > width) {
      lines.push(line.trimEnd());
      line = '';
    }
    if (line || word.trim()) line += word;
  }
  if (line) lines.push(line.trimEnd());
  return lines;
}

function makeBubble() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const material = new SpriteMaterial({
    map: texture, depthTest: false, depthWrite: false, toneMapped: false,
  });
  const sprite = new Sprite(material);
  sprite.name = 'Town dialogue';
  sprite.scale.set(2.8, .7, 1);
  sprite.renderOrder = 15;
  return {
    sprite,
    text: '',
    draw(text) {
      this.text = text;
      const { width, height } = canvas;
      context.clearRect(0, 0, width, height);
      context.beginPath();
      context.roundRect(3, 3, width - 6, height - 17, 21);
      context.moveTo(width / 2 - 14, height - 15);
      context.lineTo(width / 2, height - 2);
      context.lineTo(width / 2 + 14, height - 15);
      context.closePath();
      context.fillStyle = '#111820';
      context.fill();
      context.strokeStyle = '#efcc8a';
      context.lineWidth = 3;
      context.stroke();
      let fontSize = 36;
      let lines = [];
      do {
        context.font = `600 ${fontSize}px system-ui, sans-serif`;
        lines = wrapText(context, text, width - 40);
        if (lines.length * (fontSize + 3) <= height - 29) break;
        fontSize -= 2;
      } while (fontSize >= 18);
      context.fillStyle = '#fff8eb';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      for (const [index, line] of lines.entries()) {
        const y = (height - 14) / 2 + (index - (lines.length - 1) / 2) * (fontSize + 3);
        context.fillText(line, width / 2, y, width - 40);
      }
      texture.needsUpdate = true;
    },
    dispose() {
      sprite.removeFromParent();
      material.dispose();
      texture.dispose();
    },
  };
}

function tintClothes(model, color) {
  model.traverse(node => {
    if (/briefcase/i.test(node.name)) node.visible = false;
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    if (node.isSkinnedMesh) node.frustumCulled = false;
    if (!/blazer/i.test(node.name)) return;
    const tint = source => {
      const material = source.clone();
      material.color.setHex(color);
      return material;
    };
    node.material = Array.isArray(node.material) ? node.material.map(tint) : tint(node.material);
  });
}

const travelClips = new Set(['walk', 'walk_brisk', 'jog', 'flee_run']);
const WALK_BOUNDS = { minX: -10, maxX: 10, minZ: -20, maxZ: 4 };
const sidesteps = [Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2];
const horizontal = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

function buildWalkGrid(floorAt, blocked) {
  const { minX, maxX, minZ, maxZ } = WALK_BOUNDS;
  const footprint = new Mesh(new PlaneGeometry(maxX - minX, maxZ - minZ), new MeshBasicMaterial());
  footprint.rotation.x = -Math.PI / 2;
  footprint.position.set((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
  footprint.updateMatrixWorld(true);
  try {
    return createWalkGrid([footprint], {
      raycastGround: (x, z) => floorAt(x, z),
      hasBodyClearance: (point, radius) => !blocked(point, radius),
    }, { gridCellSize: .3, npcRadius: .31, walkBounds: WALK_BOUNDS });
  } finally {
    footprint.geometry.dispose();
    footprint.material.dispose();
  }
}

function resolveStride(citizen) {
  if (Number.isFinite(citizen.moveSpeed) && citizen.moveSpeed > 0) return citizen.moveSpeed;
  if (citizen.pace && PACE_SPEEDS[citizen.pace]) return PACE_SPEEDS[citizen.pace];
  if (citizen.hasCoffee && citizen.busy && citizen.goal) return PACE_SPEEDS.holder;
  if (citizen.action === 'flee_run') return PACE_SPEEDS.panic;
  if (citizen.action === 'jog') return PACE_SPEEDS.chase;
  if (citizen.busy) return PACE_SPEEDS.brisk;
  return PACE_SPEEDS.wander;
}

function resolveGait(action, stride, busy) {
  if (travelClips.has(action)) return action;
  if (stride >= 2.6) return 'flee_run';
  if (stride >= 2.15) return 'jog';
  if (busy || stride >= 1.35) return 'walk_brisk';
  return 'walk';
}

export async function createTownCast({
  scene, loader, modelUrl, mocapUrl, floorAt = () => 0, blocked = () => false, dynamicBlocked = () => false,
}) {
  const [modelLoad, mocapLoad] = await Promise.allSettled([loader.loadAsync(modelUrl), loadStreetMocap(mocapUrl)]);
  if (modelLoad.status === 'rejected') throw modelLoad.reason;
  const source = modelLoad.value.scene;
  if (mocapLoad.status === 'rejected') {
    disposeModelAssets(source);
    throw mocapLoad.reason;
  }
  const mocap = mocapLoad.value;
  const root = new Group();
  root.name = 'FreeBlock town citizens';
  root.userData.ciwCharacterLayer = true;
  root.userData.ciwNavigationExcluded = true;
  const coffeeProps = createCoffeeProps({ parent: root, floorAt });
  const cast = [];
  let elapsed = 0;
  let disposed = false;

  function dispose() {
    if (disposed) return;
    disposed = true;
    coffeeProps.dispose();
    root.removeFromParent();
    for (const actor of cast) {
      actor.mixer.dispose();
      actor.dialogue?.dispose();
    }
    disposeModelAssets([source, root]);
    root.clear();
  }

  try {
    for (const [index, { id, name, role, temper, gossip, color, x, z }] of PROFILES.entries()) {
      const model = clone(source);
      tintClothes(model, color);
      const anchor = new Group();
      anchor.name = id;
      const rawY = floorAt(x, z);
      const y = Number.isFinite(rawY) ? rawY : 0;
      anchor.position.set(x, y, z);
      const homeYaw = x < 0 ? .21 : -.22;
      anchor.rotation.y = homeYaw;
      anchor.add(model);
      root.add(anchor);
      anchor.updateMatrixWorld(true);
      const mixer = new LocomotionMixer({ scene: model, userData: {} }, mocap, { groundY: anchor.position.y });
      const citizen = {
        id,
        name,
        role,
        temper,
        initialTemper: temper,
        gossip,
        color,
        home: { x, y, z, yaw: homeYaw },
        position: anchor.position,
        radius: .32,
        mood: 'calm',
        relations: {},
        bubble: null,
        goal: null,
        facing: null,
        action: null,
        busy: false,
        pace: null,
        moveSpeed: null,
        hasCoffee: false,
        gesture: null,
        knockback: null,
      };
      const actor = {
        citizen,
        anchor,
        mixer,
        index,
        x,
        z,
        moving: false,
        dialogue: null,
        wander: null,
        route: null,
        routedGoal: null,
        nextRepath: 0,
        nextWalk: 2.2 + index * .85,
        actionPoseClock: 0,
        lastPoseAction: null,
      };
      cast.push(actor);
      mixer.update(.02, null, { ik: true, springs: false });
    }
    scene.add(root);
  } catch (error) {
    dispose();
    throw error;
  }

  const citizens = cast.map(actor => actor.citizen);
  let walkGrid;

  function openPoint(position, x, z, { ignoreCitizens = false, minCitizenGap = .58 } = {}) {
    if (x < WALK_BOUNDS.minX + .25 || x > WALK_BOUNDS.maxX - .25 ||
        z < WALK_BOUNDS.minZ + .25 || z > WALK_BOUNDS.maxZ - .25) {
      return null;
    }
    const y = floorAt(x, z);
    if (!Number.isFinite(y)) return null;
    const point = { x, y, z };
    if (blocked(point, .28) || dynamicBlocked(point, .28)) return null;
    if (ignoreCitizens) return point;
    return citizens.some(other => other.position !== position &&
      horizontal(other.position, point) < minCitizenGap &&
      horizontal(other.position, point) < horizontal(other.position, position)) ? null : point;
  }

  function routeTo(position, goal) {
    walkGrid ??= buildWalkGrid(floorAt, blocked);
    const nearby = [{ x: goal.x, z: goal.z }];
    for (const distance of [.38, .72, 1.15]) {
      for (let step = 0; step < 8; step++) {
        const angle = step * Math.PI / 4;
        nearby.push({ x: goal.x + distance * Math.cos(angle), z: goal.z + distance * Math.sin(angle) });
      }
    }
    nearby.sort((a, b) => horizontal(a, goal) + .12 * horizontal(a, position) -
      horizontal(b, goal) - .12 * horizontal(b, position));
    for (const { x, z } of nearby) {
      const point = openPoint(position, x, z, { ignoreCitizens: true });
      if (!point) continue;
      const route = walkGrid.route(position, point, { maxVisited: 2200 });
      if (route.points?.length) return route.points;
    }
    return [];
  }

  function moveToward(position, target, step, minCitizenGap = .58) {
    const dx = target.x - position.x;
    const dz = target.z - position.z;
    const distance = Math.hypot(dx, dz);
    const stride = Math.min(distance, step);
    if (stride <= 0) return null;
    const scale = stride / distance;
    const stepX = position.x + dx * scale;
    const stepZ = position.z + dz * scale;
    const direct = openPoint(position, stepX, stepZ, { minCitizenGap });
    if (direct && Math.abs(direct.y - position.y) <= .26) return direct;

    const heading = Math.atan2(dz, dx);
    for (const turn of sidesteps) {
      const axisX = Math.cos(heading + turn);
      const axisZ = Math.sin(heading + turn);
      const adjacent = openPoint(position, position.x + axisX * .3, position.z + axisZ * .3, { minCitizenGap });
      if (!adjacent || Math.abs(adjacent.y - position.y) > .26) continue;
      const next = openPoint(position, position.x + axisX * stride, position.z + axisZ * stride, { minCitizenGap });
      if (next && Math.abs(next.y - position.y) <= .26) return next;
    }
    return null;
  }

  function applyKnockbackStep(citizen, dt) {
    const kb = citizen.knockback;
    if (!kb || !(kb.remaining > 0)) {
      citizen.knockback = null;
      return false;
    }
    const len = Math.hypot(kb.dirX || 0, kb.dirZ || 0);
    if (len < 1e-5) {
      citizen.knockback = null;
      return false;
    }
    const nx = kb.dirX / len;
    const nz = kb.dirZ / len;
    const speed = kb.speed || 3.4;
    const step = Math.min(kb.remaining, dt * speed);
    kb.remaining -= step;
    const next = openPoint(citizen.position, citizen.position.x + nx * step, citizen.position.z + nz * step, {
      ignoreCitizens: true,
    });
    if (next && Math.abs(next.y - citizen.position.y) <= .26) {
      citizen.position.copy(next);
      if (kb.remaining <= 1e-4) citizen.knockback = null;
      return true;
    }
    citizen.knockback = null;
    return false;
  }

  function knockback(targetOrId, dirX, dirZ, distance = 0.65, speed = 3.6) {
    const citizen = typeof targetOrId === 'string'
      ? citizens.find(c => c.id === targetOrId)
      : targetOrId;
    if (!citizen) return false;
    const len = Math.hypot(dirX, dirZ);
    if (len < 1e-5) return false;
    citizen.knockback = {
      dirX: dirX / len,
      dirZ: dirZ / len,
      remaining: Math.max(0.1, Math.min(1.8, distance)),
      speed,
    };
    return true;
  }

  function tick(dt) {
    if (disposed || !root.visible || !Number.isFinite(dt) || dt < 0) return;
    dt = Math.min(dt, .1);
    elapsed += dt;
    let holderActor = null;

    for (const actor of cast) {
      const { citizen, anchor, mixer } = actor;
      if (citizen.hasCoffee && !holderActor) holderActor = actor;

      // Advance or expire explicit procedural limb gestures.
      let gesturePose = null;
      let gestureElapsed = 0;
      let gestureDuration = 1;
      let lockMove = false;
      if (citizen.gesture?.pose) {
        const dur = Math.max(.25, citizen.gesture.duration || STREET_MOTIONS[citizen.gesture.pose]?.duration || .8);
        if ((citizen.gesture.elapsed || 0) >= dur) {
          citizen.gesture = null;
        } else {
          citizen.gesture.elapsed = Math.min(dur, (citizen.gesture.elapsed || 0) + dt);
          gesturePose = citizen.gesture.pose;
          gestureElapsed = citizen.gesture.elapsed;
          gestureDuration = dur;
          lockMove = Boolean(citizen.gesture.lockMove);
        }
      }

      applyKnockbackStep(citizen, dt);

      const { position, busy, action, facing, mood } = citizen;
      if (!gesturePose && STREET_MOTIONS[action]?.pose) {
        actor.actionPoseClock = actor.lastPoseAction === action ? actor.actionPoseClock + dt : dt;
        actor.lastPoseAction = action;
        gesturePose = STREET_MOTIONS[action].pose;
        gestureElapsed = actor.actionPoseClock;
        gestureDuration = STREET_MOTIONS[action].duration || 1.2;
      } else if (!STREET_MOTIONS[action]?.pose) {
        actor.actionPoseClock = 0;
        actor.lastPoseAction = null;
      }

      if (!busy && !actor.wander && elapsed >= actor.nextWalk) {
        const swing = (Math.floor(elapsed / 4 + actor.index) % 2) * 2 - 1;
        const offset = swing * (1.1 + (actor.index % 4) * .25);
        const rawZ = Math.abs(position.x - actor.x) > .2 ? actor.z : actor.z + offset;
        const z = MathUtils.clamp(rawZ, WALK_BOUNDS.minZ + 1.2, WALK_BOUNDS.maxZ - 1.2);
        actor.wander = { x: actor.x, z };
      }

      const goal = !lockMove ? (citizen.goal || (!busy && actor.wander)) : null;
      const stride = resolveStride(citizen);
      const gait = resolveGait(action, stride, busy);
      let moving = false;
      let dx = 0;
      let dz = 0;

      if (goal) {
        const distToGoal = horizontal(goal, position);
        const fastPursuit = citizen.pace === 'snatch' || citizen.pace === 'chase' || citizen.hasCoffee;
        const citizenGap = (citizen.hasCoffee || citizen.pace === 'holder' || citizen.pace === 'snatch')
          ? .34
          : (citizen.pace === 'chase' ? .44 : .56);
        if (distToGoal > .09) {
          let target = goal;
          if (busy) {
            const repathThreshold = citizen.pace === 'snatch' ? .45 : .75;
            const repathCooldown = citizen.pace === 'snatch' ? .18 : .36;
            const goalMoved = !actor.routedGoal || horizontal(actor.routedGoal, goal) > repathThreshold;
            if ((goalMoved && elapsed >= actor.nextRepath) || (!actor.route?.length && elapsed >= actor.nextRepath)) {
              actor.routedGoal = { x: goal.x, z: goal.z };
              actor.route = routeTo(position, goal);
              actor.nextRepath = elapsed + (actor.route.length ? repathCooldown : .65);
            }
            while (actor.route?.length && horizontal(actor.route[0], position) <= (fastPursuit ? .18 : .11)) {
              actor.route.shift();
            }
            target = (citizen.pace === 'snatch' && distToGoal < 2.1)
              ? goal
              : (actor.route?.[0] || (distToGoal < 2.2 ? goal : null));
          }
          const next = target && horizontal(target, position) > .09 &&
            moveToward(position, target, dt * stride, citizenGap);
          if (next) {
            dx = next.x - position.x;
            dz = next.z - position.z;
            position.copy(next);
            moving = true;
          }
        }
        if (!moving && actor.wander === goal) {
          actor.wander = null;
          actor.nextWalk = elapsed + 2.1 + (actor.index % 5) * .32;
        }
      } else {
        actor.route = null;
        actor.routedGoal = null;
      }

      actor.moving = moving;
      if (!moving && facing) {
        dx = facing.x - position.x;
        dz = facing.z - position.z;
      }
      if ((moving || facing) && Math.hypot(dx, dz) > .05) {
        const angle = Math.atan2(dx, dz) - anchor.rotation.y;
        const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
        const turnRate = stride > 2.2 ? 9.5 : 6.4;
        anchor.rotation.y += MathUtils.clamp(turn, -dt * turnRate, dt * turnRate);
      }
      const motion = STREET_MOTIONS[action];
      const base = moving ? gait : motion?.base || 'idle_neutral';
      const upper = moving ? null : motion?.upper;
      mixer.play(base, .18);
      mixer.play(upper || null, .16, true);
      mixer.speed = moving ? stride : null;
      mixer.groundY = position.y;
      anchor.updateMatrixWorld(true);
      mixer.update(dt, null, {
        ik: true,
        springs: false,
        posture: {
          mood,
          moving,
          gesturePose,
          gestureElapsed,
          gestureDuration,
        },
      });
    }

    coffeeProps.update(dt, holderActor);
  }

  function reset() {
    coffeeProps.reset();
    for (const actor of cast) {
      const { citizen, anchor, mixer } = actor;
      const { home } = citizen;
      anchor.position.set(home.x, home.y, home.z);
      anchor.rotation.y = home.yaw;
      citizen.temper = citizen.initialTemper;
      citizen.mood = 'calm';
      citizen.relations = {};
      citizen.bubble = null;
      citizen.goal = null;
      citizen.facing = null;
      citizen.action = null;
      citizen.busy = false;
      citizen.pace = null;
      citizen.moveSpeed = null;
      citizen.hasCoffee = false;
      citizen.gesture = null;
      citizen.knockback = null;
      actor.moving = false;
      actor.wander = null;
      actor.route = null;
      actor.routedGoal = null;
      actor.nextRepath = 0;
      actor.nextWalk = elapsed + 1.8 + actor.index * .55;
      if (actor.dialogue) actor.dialogue.sprite.visible = false;
      mixer.groundY = home.y;
      mixer.play('idle_neutral', 0);
      mixer.play(null, 0, true);
      anchor.updateMatrixWorld(true);
      mixer.update(.02, null, { ik: true, springs: false, posture: { mood: 'calm', moving: false } });
    }
  }

  const hitBox = new Box3();
  const hit = new Vector3();
  const world = new Vector3();
  function pick(raycaster) {
    if (disposed || !root.visible) return null;
    let nearest = null;
    let distance = Infinity;
    for (const { citizen, anchor } of cast) {
      anchor.getWorldPosition(world);
      hitBox.min.set(world.x - .5, world.y, world.z - .5);
      hitBox.max.set(world.x + .5, world.y + 2.02, world.z + .5);
      if (!raycaster.ray.intersectBox(hitBox, hit)) continue;
      const range = raycaster.ray.origin.distanceTo(hit);
      if (range >= distance || range < raycaster.near || range > raycaster.far) continue;
      distance = range;
      nearest = citizen;
    }
    return nearest;
  }

  const cameraPoint = new Vector3();
  const screen = new Vector3();
  function layoutBubbles(camera, lang) {
    if (disposed) return;
    const positions = [];
    const viewWidth = globalThis.innerWidth || 1440;
    const viewHeight = globalThis.innerHeight || 900;
    const mobile = viewWidth <= 560;
    const upper = 1 - 2 * (mobile ? 56 : 84) / viewHeight;
    const lower = -1 + 2 * (mobile ? 64 : 88) / viewHeight;
    const minWidth = Math.min(mobile ? .62 : .22, 176 / viewWidth);
    const maxWidth = mobile ? .62 : .22;
    camera.updateWorldMatrix(true, false);
    for (const actor of cast) {
      const { anchor, citizen } = actor;
      const text = citizen.bubble?.[lang] || citizen.bubble?.en;
      if (actor.dialogue) actor.dialogue.sprite.visible = false;
      if (!root.visible || !text) continue;
      if (!actor.dialogue) {
        actor.dialogue = makeBubble();
        root.add(actor.dialogue.sprite);
      }
      const { dialogue } = actor;
      if (dialogue.text !== text) dialogue.draw(text);
      anchor.getWorldPosition(world);
      world.y += 2.24;
      cameraPoint.copy(world).applyMatrix4(camera.matrixWorldInverse);
      screen.copy(world).project(camera);
      if (cameraPoint.z >= -.85 || screen.z > 1 || Math.abs(screen.x) > 1.04 || Math.abs(screen.y) > 1.1) continue;
      const depth = camera.isPerspectiveCamera ? -cameraPoint.z : 1;
      const projectionX = camera.projectionMatrix.elements[0];
      const projectionY = camera.projectionMatrix.elements[5];
      const halfWidth = MathUtils.clamp(1.4 * projectionX / depth, minWidth, maxWidth);
      const width = halfWidth * 2 * depth / projectionX;
      const halfHeight = width * projectionY / (8 * depth);
      dialogue.sprite.scale.set(width, width / 4, 1);
      const x = MathUtils.clamp(screen.x, -.96 + halfWidth, .96 - halfWidth);
      const y = MathUtils.clamp(screen.y, lower + halfHeight, upper - halfHeight);
      positions.push({ dialogue, x, y, z: screen.z, halfWidth, halfHeight });
    }
    positions.sort((a, b) => a.z - b.z);
    const laidOut = [];
    for (const item of positions) {
      const { x, z, halfWidth, halfHeight, dialogue } = item;
      const candidates = [item.y];
      const sharesColumns = other => Math.abs(x - other.x) < halfWidth + other.halfWidth;
      for (const other of laidOut) {
        if (!sharesColumns(other)) continue;
        const gap = halfHeight + other.halfHeight + .018;
        candidates.push(other.y + gap, other.y - gap);
      }
      candidates.sort((a, b) => Math.abs(a - item.y) - Math.abs(b - item.y));
      const y = candidates.find(candidate => candidate + halfHeight <= upper + 1e-6 &&
        candidate - halfHeight >= lower - 1e-6 && laidOut.every(other => !sharesColumns(other) ||
          Math.abs(candidate - other.y) >= halfHeight + other.halfHeight + .017));
      if (y === undefined) continue;
      laidOut.push({ ...item, y });
      world.set(x, y, z).unproject(camera);
      dialogue.sprite.position.copy(root.worldToLocal(world));
      dialogue.sprite.visible = true;
    }
  }

  return { root, citizens, coffeeProps, tick, reset, knockback, dispose, pick, layoutBubbles };
}
