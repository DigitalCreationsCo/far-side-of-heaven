import { createShopEvents } from '../client/director/shop-events.js';
import { stories } from '../client/director/shop-stories.js';
import { shopIdentity } from '../client/world/shop-style.js';
import { roomContains } from '../client/world/world-zones.js';
import {
  CanvasTexture, Group, Mesh, MeshBasicMaterial, SphereGeometry,
  Sprite, SpriteMaterial, SRGBColorSpace,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { createCitizenTour } from '../client/director/autonomous-citizen.js';
import { createActions } from '../client/world/mercer/actions.js';
import { loadStreetMocap, LocomotionMixer } from '../client/npc/locomotion-mixer.js';
import { disposeModelAssets } from '../client/world/dispose-assets.js';
import { createSoulLife, soulVisitSpawn } from './soul-life.js';

const NPC_ASSETS = './worlds/assets/mercer/npc/';
const RADIUS = 0.32;
const CUES = {
  seat: { en: 'Taking a break', zh: '坐下歇一会儿' },
  stand: { en: 'Back on your feet', zh: '起身继续走' },
  alarmOn: { en: 'Bank alarm active', zh: '银行警报已开启' },
  alarmOff: { en: 'Bank alarm reset', zh: '银行警报已重置' },
  musicOn: { en: 'Afterglow jazz is playing', zh: 'Afterglow Bar 正在播放爵士乐' },
  musicOff: { en: 'Jukebox switched off', zh: '点唱机已关闭' },
  bell: { en: 'Shop bell rang', zh: '便利店门铃响了' },
  cafe_espresso: { en: 'Espresso steam & extraction started', zh: '意式浓缩咖啡机蒸汽萃取中' },
  ramen_noren: { en: 'Ramen shop chime & simmering broth', zh: '拉面馆招客门铃响起，热汤翻滚' },
  arcade_coin: { en: 'Arcade demo · Screens on', zh: '街机演示 · 屏幕已点亮' },
  findToken: { en: 'Demo · Try the washer for a token', zh: '街机演示 · 去洗衣房启动滚筒找游戏币' },
  laundromat_drum: { en: 'Washer drum spin cycle started', zh: '滚筒洗衣机已启动运转' },
  barber_clipper: { en: 'Barber pole lit & clippers humming', zh: '三色灯柱亮起，复古剪发器启动' },
  antique_clock: { en: 'Grandfather clock chimes & gramophone plays', zh: '老座钟报时，留声机响起复古旋律' },
};
const SHOP_FX_SPECS = Object.freeze({
  cafe_espresso: {
    pattern: /emissive_(espresso|pendant|sign_corner_cafe)|light_cove/i,
    duration: 3.4,
    notes: [[587.33, 0.08, 0.14, 'sine', 0], [880, 0.14, 0.16, 'sine', 0.12]],
    steamNoise: true,
    flicker: t => 1.35 + 0.45 * Math.sin(t * 28) + 0.25 * Math.cos(t * 11),
  },
  ramen_noren: {
    pattern: /emissive_(lantern|kitchen_hood|sign_ramen)|light_cove/i,
    duration: 3.4,
    notes: [[659.25, 0.16, 0.16, 'triangle', 0], [987.77, 0.24, 0.18, 'sine', 0.14], [783.99, 0.28, 0.14, 'sine', 0.30]],
    steamNoise: true,
    flicker: t => 1.3 + 0.4 * Math.sin(t * 7),
  },
  arcade_coin: {
    pattern: /emissive_(arcade_crt|neon_|marquee|token_led|sign_retro_arcade)|light_cove/i,
    duration: 3.6,
    notes: [[987.77, 0.07, 0.16, 'square', 0], [1318.51, 0.18, 0.16, 'square', 0.075], [1567.98, 0.12, 0.13, 'square', 0.26]],
    flicker: t => 1.45 + 0.75 * Math.sin(t * 18),
  },
  laundromat_drum: {
    pattern: /emissive_(washer_led|dryer_warm|vending_led|sign_laundromat)/i,
    duration: 4.0,
    notes: [[110, 0.45, 0.18, 'triangle', 0], [146.83, 0.45, 0.15, 'triangle', 0.45], [523.25, 0.08, 0.12, 'sine', 0.05]],
    flicker: t => 1.5 + 0.85 * Math.abs(Math.sin(t * 9)),
  },
  barber_clipper: {
    pattern: /emissive_(barber_pole|pendant|sign_barber)/i,
    duration: 3.4,
    notes: [[120, 0.35, 0.14, 'sawtooth', 0], [124, 0.35, 0.12, 'sawtooth', 0.36], [440, 0.12, 0.12, 'sine', 0.02]],
    flicker: t => 1.4 + 0.65 * Math.sin(t * 14),
  },
  antique_clock: {
    pattern: /emissive_(banker_lamp|chandelier|table_lamp|sign_antique)|light_cove/i,
    duration: 4.2,
    notes: [
      [659.25, 0.42, 0.16, 'sine', 0],
      [523.25, 0.42, 0.16, 'sine', 0.36],
      [587.33, 0.42, 0.16, 'sine', 0.72],
      [392.0, 0.68, 0.20, 'triangle', 1.08],
    ],
    flicker: t => 1.35 + 0.35 * Math.cos(t * 5),
  },
});
const CHECKOUT_FX = {
  pattern: /pos_screen_emissive/,
  duration: 1.6,
  flicker: elapsed => 1.8 + Math.cos(elapsed * 18) * .85,
};
const horizontal = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const point = ({ x, y, z }) => ({ x, y, z });

export function preloadAmbient({
  loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),
  modelUrl = `${NPC_ASSETS}office.glb`,
  mocapUrl = `${NPC_ASSETS}street-mocap.glb`,
} = {}) {
  // Mocap is cached by its loader. The model belongs to this pending world only.
  const pending = Promise.allSettled([
    Promise.resolve().then(() => loader.loadAsync(modelUrl)),
    Promise.resolve().then(() => loadStreetMocap(mocapUrl)),
  ]).then(([model, mocap]) => {
    if (model.status === 'rejected') return { error: model.reason };
    if (mocap.status === 'rejected') {
      disposeModelAssets(model.value.scene);
      return { error: mocap.reason };
    }
    return { scene: model.value.scene, library: mocap.value };
  });
  let claimed = false;
  let cancelled = false;
  return {
    async take() {
      const data = await pending;
      if (claimed || cancelled) return {};
      claimed = true;
      return data;
    },
    dispose() {
      if (claimed || cancelled) return;
      cancelled = true;
      void pending.then(({ scene }) => disposeModelAssets(scene));
    },
  };
}

function reactionBubble() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 96;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const material = new SpriteMaterial({ map: texture, depthWrite: false, toneMapped: false });
  const sprite = new Sprite(material);
  sprite.name = 'Street dialogue';
  sprite.position.y = 1.99;
  sprite.scale.set(1.95, 0.49, 1);
  sprite.visible = false;
  let previous = '';
  return {
    sprite,
    draw(text) {
      sprite.visible = Boolean(text);
      if (!text || text === previous) return;
      previous = text;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.beginPath();
      context.roundRect(4, 4, 376, 76, 16);
      context.moveTo(175, 78);
      context.lineTo(191, 94);
      context.lineTo(207, 78);
      context.fillStyle = '#172231';
      context.fill();
      context.strokeStyle = '#f4d6a5';
      context.lineWidth = 3;
      context.stroke();
      context.fillStyle = '#fff7e6';
      context.font = '600 33px system-ui, sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(text, 192, 41, 340);
      texture.needsUpdate = true;
    },
    dispose() {
      sprite.removeFromParent();
      texture.dispose();
      material.dispose();
    },
  };
}

function spawnCitizen(root, scene, library, position, id, owned = false) {
  const anchor = new Group();
  const model = owned ? scene : clone(scene);
  anchor.name = id;
  anchor.position.copy(position);
  model.traverse(node => {
    if (/briefcase/i.test(node.name)) node.visible = false;
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
    if (node.isSkinnedMesh) node.frustumCulled = false;
    if (owned || !/blazer/i.test(node.name)) return;
    const tint = material => {
      const copy = material.clone();
      copy.color.setHex(0x587d7a);
      return copy;
    };
    node.material = Array.isArray(node.material) ? node.material.map(tint) : tint(node.material);
  });
  anchor.add(model);
  root.add(anchor);
  anchor.updateMatrixWorld(true);
  const mixer = new LocomotionMixer({ scene: model, userData: {} }, library, { groundY: anchor.position.y });
  const bubble = reactionBubble();
  if (bubble) anchor.add(bubble.sprite);
  return { id, anchor, mixer, bubble, position: anchor.position, radius: RADIUS };
}

export async function createStudioAmbient({ town, rooms, walking, grid, traffic, getAudioInput, warn = () => {}, preloaded = preloadAmbient(), soul }) {
  const { scene, library, error } = await preloaded.take();
  const root = new Group();
  root.name = 'Studio street life';
  root.userData.ciwNavigationExcluded = true;
  town.root.add(root);
  let actor, tour, soulLife;
  let elapsed = 0;
  let perched = null;
  let horns = 0;
  let feedback = null;
  let disposed = false;
  let fxAudio = null;
  let fxBus = null;
  const shopFxActive = new Map();
  const shopFxCounts = {};
  const interactions = [...(town.interactables ?? [])];
  let detectedRoomSeats = 0;
  if (rooms?.values) {
    for (const room of rooms.values()) {
      const doorway = interactions.find(item => item.id === room.slot.id);
      if (doorway) {
        interactions.push({ ...doorway, id: room.slot.id + '-threshold', point: room.entry.inside });
      }
      for (const [index, seat] of (room.affordances?.seats ?? []).entries()) {
        detectedRoomSeats += 1;
        const approach = seat.standUpPosition ?? seat.seatPosition;
        const yaw = seat.sitFacing ? Math.atan2(seat.sitFacing.x, seat.sitFacing.z) : room.slot.yaw ?? 0;
        interactions.push({
          id: `${room.slot.id}-seat-${index + 1}`,
          slotId: room.slot.id,
          type: 'bench',
          position: point(approach),
          point: point(approach),
          yaw,
          seat: point(seat.seatPosition),
        });
      }
    }
  }
  const bank = interactions.find(item => item.type === 'bank_alarm');
  const alarm = bank ? new Mesh(new SphereGeometry(0.18, 14, 10),
    new MeshBasicMaterial({ color: 0xff281c, toneMapped: false })) : null;
  if (alarm) {
    alarm.name = 'Bank alarm light';
    alarm.position.copy(bank.position);
    alarm.position.y += 2.38;
    const yaw = bank.yaw ?? 0;
    alarm.position.x += Math.cos(yaw) * 1.24;
    alarm.position.z -= Math.sin(yaw) * 1.24;
    alarm.visible = false;
    root.add(alarm);
  }
  const effects = createActions({
    manifest: { landmarks: [], interactions: [
      { action: 'sit_booth' },
      { action: 'trigger_bank_alarm' },
      { action: 'reset_bank_alarm' },
      { action: 'toggle_jukebox' },
      { action: 'use_checkout', tone: [784, .19, .25, 'sine'] },
    ] },
    modules: [],
  }, { getAudioInput, spatialJukebox: true });
  let jukebox;
  let record;
  let jukeboxLights = [];
  if (error) warn(`Could not load city pedestrians: ${error.message ?? error}`);
  const spec = town.blueprint.spawns.autonomousNpcs[0];
  try {
    if (soul && library) {
      const avatar = await soul.createAvatar();
      if (!avatar?.isGroup) throw Error('Character avatar must be a Three.js Group');
      const home = spec?.x !== undefined ? spec : soul.spawnNear ?? town.blueprint.spawns.player ?? town.spawn;
      const entrance = spec?.x === undefined && soulVisitSpawn({
        rooms, grid, walking, near: home, getBinding,
        blocked: at => traffic?.isBlocked(at.x, at.z, RADIUS),
      });
      const at = entrance || grid.project({ ...home, y: home.y ?? 0 }) || town.spawn;
      actor = spawnCitizen(root, avatar, library, at, spec?.id ?? 'studio-citizen-1', true);
      const benches = interactions.filter(item => item.type === 'bench' && !item.slotId).map(item => ({
        id: item.id, kind: 'seat', label: { en: 'bench', zh: '长椅' }, fallback: item.fallback,
        views: [{ position: item.point }],
        seat: { seatPosition: item.seat, standUpPosition: item.point,
          sitFacing: { x: Math.sin(item.yaw), z: Math.cos(item.yaw) } },
      }));
      soulLife = createSoulLife({ actor, soul, rooms, grid, walking, benches, occupiedSeat, getBinding, operate });
    } else if (!soul && scene && library && town.blueprint.spawns.citizenEnabled !== false) {
      const all = rooms.values();
      const first = all.find(r=>r.slot.id === spec?.targetSlotId) ?? all.find(r=>r.moduleId === 'mod_corner_cafe')
        ?? all.find(r=>r.moduleId === 'mod_ramen_shop') ?? all[0];
      const home = spec?.x !== undefined ? spec : first?.entry.outside ?? town.spawn;
      const at = grid.project({...home,y:home.y ?? 0}) ?? town.spawn;
      actor = spawnCitizen(root,scene,library,at,spec?.id ?? 'studio-citizen-1');
      tour = createCitizenTour({ actor, rooms, grid, walking, town, spawn: spec, occupiedSeat });
    }
  } catch (failure) {
    warn(`Could not add all city pedestrians: ${failure.message}`);
  }
  const road = (town.groundSurfaces ?? []).filter(surface => surface.surface === 'road');
  const onRoad = ({ x, z }) => road.some(bounds => x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ);
  const residents = actor ? [{id:actor.id,position:actor.position,radius:RADIUS}] : [];

  function occupiedSeat(seat) {
    return perched && seat && horizontal(perched.target.seat ?? perched.origin, seat.seatPosition) < 0.5;
  }

  function nearest(position) {
    if (disposed || !position) return null;
    if (perched) return { ...perched.target, type: 'stand', distance: 0 };
    let result = null;
    let range = 1.8;
    for (const interaction of interactions) {
      if (interaction.fallback && !interaction.fallback.visible) continue;
      if (interaction.seat && soulLife?.occupiesSeat(interaction.seat)) continue;
      const location = interaction.point ?? interaction.position;
      const distance = Math.hypot(horizontal(position, location), (position.y ?? location.y) - location.y);
      if (distance >= range) continue;
      range = distance;
      const { id, slotId, type, yaw, seat } = interaction;
      result = { id, slotId, type, yaw, seat, position: location, distance };
    }
    return result;
  }

  function showFeedback(type, label) {
    feedback = { type, label, until: elapsed + 2.6 };
  }

  function collectRoomEmissives(slotId, pattern) {
    const room = rooms?.get?.(slotId);
    if (!room) return [];
    const found = [];
    const seen = new Set();
    const scan = target => {
      target?.traverse?.(node => {
        for (const material of [].concat(node.material || [])) {
          if (!material || seen.has(material) || !material.emissive) continue;
          if (!pattern.test(material.name || '')) continue;
          seen.add(material);
          found.push({ material, base: material.emissiveIntensity ?? 1 });
        }
      });
    };
    scan(room.model);
    scan(room.root);
    return found;
  }

  function activateShopFx(key, type, spec) {
    for (const item of shopFxActive.get(key)?.materials ?? []) {
      item.material.emissiveIntensity = item.base;
    }
    const materials = collectRoomEmissives(key, spec.pattern);
    shopFxActive.set(key, { type, spec, materials, until: elapsed + spec.duration });
    shopFxCounts[type] = (shopFxCounts[type] || 0) + 1;
    return materials.length;
  }

  function playShopAudio(spec) {
    const input = getAudioInput?.();
    if (!input) return;
    try {
      if (!fxAudio) {
        fxAudio = input.context;
        fxBus = fxAudio.createGain();
        fxBus.gain.value = 0.11;
        fxBus.connect(input);
      }
      if (!fxAudio) return;
      if (fxAudio.state === 'suspended') fxAudio.resume().catch(() => {});
      const baseTime = fxAudio.currentTime;
      for (const [freq, dur, gain, wave, offset] of spec.notes ?? []) {
        const osc = fxAudio.createOscillator();
        const env = fxAudio.createGain();
        osc.type = wave;
        osc.frequency.value = freq;
        const t0 = baseTime + offset;
        env.gain.setValueAtTime(0.0001, t0);
        env.gain.exponentialRampToValueAtTime(gain, t0 + 0.025);
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(env).connect(fxBus);
        osc.onended = () => { osc.disconnect(); env.disconnect(); };
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
      }
      if (spec.steamNoise) {
        const sampleRate = fxAudio.sampleRate;
        const length = Math.floor(sampleRate * 0.55);
        const buf = fxAudio.createBuffer(1, length, sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.sin((i / length) * Math.PI);
        const src = fxAudio.createBufferSource();
        src.buffer = buf;
        const filter = fxAudio.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 2400;
        filter.Q.value = 1.4;
        const env = fxAudio.createGain();
        env.gain.value = 0.16;
        src.connect(filter).connect(env).connect(fxBus);
        src.onended = () => { src.disconnect(); filter.disconnect(); env.disconnect(); };
        src.start(baseTime);
      }
    } catch {
      // Ignore audio policy errors in non-interactive headless contexts.
    }
  }

  // Only accept the action actually bound to an attached, catalog-backed room.
  const venues = new Map();
  for (const room of rooms.values()) {
    const binding = getBinding(room);
    if (binding) venues.set(room.slot.id, { room, type: binding.type });
  }
  function getBinding(room) {
    const moduleId = shopIdentity(room);
    return moduleId && interactions.find(i => i.id === room.slot.id && i.moduleId === moduleId);
  }
  function destination(action, from) {
    const start = venues.get(from).room.entry.outside;
    const candidates = [];
    for (const [id, venue] of venues) {
      if (venue.type !== action) continue;
      const goal = venue.room.entry;
      const path = grid.route(start, goal.outside, {maxVisited:18000}).points;
      if (!path || !grid.route(goal.outside, goal.inside, {maxVisited:18000}).points) continue;
      let length = 0, last = start;
      for (const node of path) {
        length += horizontal(last, node);
        last = node;
      }
      candidates.push({ id, length });
    }
    candidates.sort((a,b)=>a.length-b.length || a.id.localeCompare(b.id));
    return candidates[0]?.id;
  }
  let storyRevision = 0;
  function storyEffect({type,target,story}) {
    storyRevision++;
    if (type === 'playing' || type === 'track') tour?.skipMeeting();
    if (type === 'guide') {
      tour?.guide(target,story.lead,events.source);
      playShopAudio({notes:[[988,.11,.18,'sine',0],[1318,.15,.15,'sine',.09]]});
    } else if (type === 'track') {
      record = story.notes;
      jukebox.notes = record;
    } else if (type === 'playing') {
      const fx=shopFxActive.get(target);
      if (fx) {
        fx.until=elapsed+5.1;
        fx.spec={flicker:()=>.58};
      }
    } else if (type === 'flash' || type === 'won') {
      const fx=shopFxActive.get(target);
      if (fx) {
        fx.flash=elapsed+(type==='won'?2:.3);
        fx.until=Math.max(fx.until, fx.flash);
      }
      playShopAudio({notes:(type==='won'?[523,659,784,1047]:[880]).map((f,i)=>[f,.13,.17,'triangle',i*.11])});
    } else if (type === 'interrupted') {
      const fx=shopFxActive.get(target);
      if(fx) fx.until=elapsed;
    }
  }
  const events=createShopEvents(stories,destination,storyEffect);
  function insideTarget(player) {
    const venue=venues.get(events.target);
    return Boolean(venue && roomContains(venue.room,player));
  }
  function trigger(player) {
    if (events.playing && insideTarget(player) && events.hit()) return {type:'beat'};
    const receipt=originalTrigger(player);
    const venue=venues.get(receipt?.slotId);
    if (venue && receipt.type===venue.type && roomContains(venue.room,player)) events.accept(receipt);
    return receipt;
  }

  function originalTrigger(position) {
    const target = nearest(position);
    if (!target) return null;
    const { id, slotId, type, yaw, seat } = target;
    if (type === 'stand') {
      const destination = perched.origin;
      perched = null;
      effects.triggerAction('sit_booth');
      showFeedback(type, CUES.stand);
      return { id, type, position: destination, yaw };
    }
    if (type === 'bench' && seat) {
      perched = { target, origin: { x: position.x, y: position.y ?? target.position.y, z: position.z } };
      effects.triggerAction('sit_booth');
      showFeedback('seat', CUES.seat);
      return { id, type: 'seat', position: point(seat), yaw };
    }
    return performDevice(target);
  }

  function operate({ binding, room }, position) {
    if (rooms.get(room.slot.id) !== room || !roomContains(room, position) || getBinding(room) !== binding) return null;
    return performDevice(binding, false);
  }

  function performDevice(target, playerAction = true) {
    const { id, slotId, type } = target;
    if (type === 'bank_alarm') {
      const active = !effects.state.alarm;
      effects.triggerAction(active ? 'trigger_bank_alarm' : 'reset_bank_alarm');
      if (alarm) alarm.visible = active;
      if (active) (soulLife ?? tour)?.react('alarm',target.position);
      if (playerAction) showFeedback(type, active ? CUES.alarmOn : CUES.alarmOff);
      return { id, slotId, type, active };
    }
    if (type === 'bar_music') {
      const same = jukebox?.id === slotId;
      if (!same && effects.state.jukebox) effects.triggerAction('toggle_jukebox');
      effects.triggerAction('toggle_jukebox');
      const active = effects.state.jukebox;
      for (const item of jukeboxLights) item.material.emissiveIntensity = item.base;
      jukeboxLights = active ? collectRoomEmissives(slotId, /emissive_jukebox/) : [];
      jukebox = { id: slotId, active, notes: record };
      if (playerAction) showFeedback(type, active ? (record ? { en: 'Vinyl playing', zh: '黑胶唱片播放中' } : CUES.musicOn) : CUES.musicOff);
      return { id, slotId, type, active };
    }
    const shopSpec = SHOP_FX_SPECS[type];
    if (shopSpec) {
      const key = slotId || id;
      const materialsAnimated = activateShopFx(key, type, shopSpec);
      playShopAudio(shopSpec);
      if (playerAction) {
        const hint = type === 'arcade_coin' && !events.target && venues.has(key)
          && [...venues.values()].some(v => v.type === 'laundromat_drum')
          && !events.snapshot().completed.includes('token');
        showFeedback(type, hint ? CUES.findToken : CUES[type]);
      }
      return { id, slotId: key, type, active: true, materialsAnimated };
    }
    if (type !== 'shop_bell') return null;
    effects.triggerAction('use_checkout');
    if (playerAction) {
      showFeedback(type, CUES.bell);
      return { id, type };
    }
    const materialsAnimated = activateShopFx(slotId, type, CHECKOUT_FX);
    return { id, slotId, type, active: true, materialsAnimated };
  }

  function honk(position) {
    if (disposed || !position) return 0;
    horns += 1;
    return (soulLife ?? tour)?.react('horn', position) ?? 0;
  }

  function tick(dt, player, language = 'en', firstPersonEye = null) {
    if (disposed || !Number.isFinite(dt) || dt <= 0) return;
    const frame = Math.min(0.1, dt);
    elapsed += frame;
    if (events.playing && !insideTarget(player)) events.interrupt();
    events.step(frame);
    if (alarm?.visible) {
      const pulse = 0.5 + 0.5 * Math.cos(elapsed * 12);
      alarm.scale.setScalar(.84 + .55 * pulse);
      alarm.material.color.setRGB(.35 + 1.5 * pulse, .015, .012);
    }
    for (const [key, entry] of shopFxActive.entries()) {
      if (elapsed >= entry.until) {
        for (const item of entry.materials) item.material.emissiveIntensity = item.base;
        shopFxActive.delete(key);
      } else {
        const mult = entry.flash > elapsed ? 4.6 : entry.spec.flicker(elapsed);
        for (const item of entry.materials) item.material.emissiveIntensity = Math.max(0.4, item.base) * mult;
      }
    }
    // The synthesized loops end naturally when the scene pauses or loses the player.
    if (player && effects.state.alarm) effects.update(elapsed);
    if (jukeboxLights.length) {
      const pulse = 1.5 + 0.65 * Math.cos(elapsed * 2 * Math.PI / .43);
      for (const item of jukeboxLights) item.material.emissiveIntensity = Math.max(item.base, 1) * pulse;
    }
    let cars;
    function stopAtRoad(current, next, goal) {
      if (onRoad(current)) return false; // Once across the curb, finish clearing the lane.
      if (traffic?.isBlocked(next.x, next.z, RADIUS + .16)) return true;
      if (!onRoad(next)) return false;
      cars ??= traffic?.stats().cars ?? [];
      return cars.some(car => {
        for (const sample of [next, { x: (next.x + goal.x) * .5, z: (next.z + goal.z) * .5 }]) {
          const dx = sample.x - car.x, dz = sample.z - car.z;
          const sin = Math.sin(car.yaw), cos = Math.cos(car.yaw);
          if (Math.abs(dx * cos - dz * sin) < 1.38) {
            const along = dx * sin + dz * cos;
            if (along >= -2.5 && along <= 2.5 + car.speed * 1.5) return true;
          }
        }
        return false;
      });
    }
    (soulLife ?? tour)?.tick(frame, language, stopAtRoad, firstPersonEye, player);
    if (actor?.bubble && soul && !firstPersonEye) {
      const scale = Math.min(1, window.innerWidth / window.innerHeight * 1.45);
      actor.bubble.sprite.scale.set(1.95 * scale, .49 * scale, 1);
    }
    if (actor?.bubble && firstPersonEye) {
      // Cap the apparent size as the player passes the speaker in a doorway.
      const scale = Math.min(1, horizontal(firstPersonEye, actor.position) / 4);
      actor.bubble.sprite.scale.set(1.95 * scale, .49 * scale, 1);
      if (scale < .37) actor.bubble.sprite.visible = false;
    }
  }

  return {
    get jukebox() { return jukebox; },
    get storyRevision() { return storyRevision; },
    get storySource() { return events.source; },
    get storyTarget() { return events.target; },
    get playing() { return events.playing; },
    get announcing() { return events.announcing; },
    storyState: events.snapshot,
    cancelChallenge: events.interrupt,
    prompt(lang, player) {
      const inside = insideTarget(player);
      if (events.target && !inside && nearest(player)?.slotId === events.target) {
        return lang === 'zh' ? '进店后按 F 使用物品' : 'Step inside and press F to use your item';
      }
      return events.prompt(lang, inside);
    },
    get seated() { return Boolean(perched); },
    tick,
    nearest,
    trigger,
    honk,
    wave: at => disposed ? 0 : (soulLife?.react('wave', at) ?? 0),
    soulState: (language = 'en') => soulLife?.getState(language) ?? null,
    alarm(at) {
      effects.triggerAction('trigger_bank_alarm');
      if (alarm) alarm.visible = true;
      (soulLife ?? tour)?.react('alarm', at);
    },
    citizenState: () => soulLife ? [soulLife.getState()] : tour ? [tour.getState()] : [],
    residents: () => disposed ? [] : residents,
    getState: () => ({
      seated: Boolean(perched), seatId: perched?.target.id ?? null,
      alarm: effects.state.alarm, music: effects.state.jukebox, jukeboxLights: jukeboxLights.length, horns,
      detectedRoomSeats,
      shopFxCounts: { ...shopFxCounts },
      activeShopFx: [...shopFxActive.values()].map(entry => entry.type),
      citizens: soulLife ? [soulLife.getState()] : tour ? [tour.getState()] : [],
      feedback: feedback?.until > elapsed
        ? { type: feedback.type, label: { ...feedback.label }, timeRemaining: feedback.until - elapsed }
        : null,
    }),
    dispose() {
      if (disposed) return;
      disposed = true;
      effects.dispose();
      for (const item of jukeboxLights) item.material.emissiveIntensity = item.base;
      jukeboxLights = [];
      for (const entry of shopFxActive.values()) {
        for (const item of entry.materials) item.material.emissiveIntensity = item.base;
      }
      shopFxActive.clear();
      fxBus?.disconnect();
      fxAudio = null;
      fxBus = null;
      perched = null;
      feedback = null;
      effects.state.alarm = false;
      effects.state.jukebox = false;
      actor?.mixer.dispose();
      actor?.bubble?.dispose();
      disposeModelAssets([scene, root]);
      tour = null;
      soulLife = null;
      residents.length = 0;
      root.clear();
      root.removeFromParent();
    },
  };
}
