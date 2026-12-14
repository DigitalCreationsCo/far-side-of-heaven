import { createRadarMinimap } from '../client/world/radar-minimap.js';
import { createSpatialSoundscape } from '../client/audio/spatial-soundscape.js';
import { createWorldController } from '../client/world/world-controller.js';
import { createCanvasBuilder } from '../client/world/canvas-builder.js';
import { createWorldZones } from '../client/world/world-zones.js';
import { connectStudioLive } from './studio-live.js';
import { createDriveCamera } from '../client/world/drive-camera.js';
import { driveAxis } from '../client/world/player-vehicle.js';
import { MathUtils, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  WORLD_SCALES,
  WORLD_TIMES,
  WORLD_WEATHERS_KIND,
  composeWeatherPreset,
  decodeBlueprintFromHash,
  defaultShopUrlForSlot,
  isRoadTile,
  splitWeatherPreset,
  validateAndRepairBlueprint,
} from '../client/world/world-blueprint.js';
import { DEFAULT_TOWN_THEME, TOWN_THEMES, TOWN_THEME_IDS } from '../client/world/town-themes.js';
import { loadWorldCatalog } from '../client/world/world-catalog.js';
import { compileTown } from './studio-world.js';
import { createStudioLighting } from './studio-lighting.js';
import { createStudioSlotPicker } from './studio-slot-picker.js';

import { createVisit } from './soul/visit.js';
const params = new URLSearchParams(location.search);
const canvas = document.querySelector('#viewport');
const hud = document.createElement('main');
hud.id = 'studio';
document.body.replaceChildren(canvas, hud);

const icon = name => `<span aria-hidden="true" class="icon-box"><re-icon icon="${name}"></re-icon></span>`;
const action = (id, glyph, extra = '') =>
  `<button type="button" data-id="${id}" ${extra}>${icon(glyph)}<span data-id="${id}-label"></span></button>`;

hud.innerHTML = `<header class="studio-topbar"><a href="?mode=play">FreeBlock ↗</a><strong>World Studio</strong>
<button type="button" data-id="view"></button>${action('lang', 'globe')}</header>
${action('reopen', 'sidebar', 'id="studio-reopen-btn" aria-controls="studio-dock" hidden')}
<aside id="studio-dock" class="studio-dock" hidden>
<div class="studio-heading"><strong>World Studio</strong><span data-id="seed-number"></span>${action('fold', 'sidebar', 'aria-controls="studio-dock"')}</div>
${action('seed', 'shuffle', 'class="primary-btn"')}
<div class="studio-grid studio-cities" data-id="preset" role="group"></div>
<div class="studio-grid studio-seg-4" data-id="scale" role="group"></div>
<div class="studio-grid studio-seg-3" data-id="time" role="group"></div>
<div class="studio-grid studio-seg-4" data-id="weather-kind" role="group"></div>
<button type="button" data-id="rooms" class="studio-drawer-btn" aria-controls="studio-rooms"><span data-id="rooms-label"></span>${icon('chevron-down')}</button>
<div id="studio-rooms" hidden>
<div class="studio-slot-map" data-id="slot-map" role="group"></div>
<div class="studio-slot-heading" data-id="slot-title"></div>
<div class="studio-grid studio-catalog" data-id="catalog-list" role="group"></div>
${action('room', 'upload')}
</div>
<button type="button" data-id="edit" class="studio-drawer-btn" aria-controls="studio-tools"></button>
<div id="studio-tools" hidden>
<div class="studio-grid studio-cities" data-id="tools" role="group"></div>
<div class="studio-grid studio-cities studio-history">
<button type="button" data-id="undo"></button><button type="button" data-id="redo"></button>
</div>
</div>
${action('export', 'download', 'class="studio-export-btn"')}
</aside>
<div class="studio-navigation" hidden><canvas class="studio-radar" aria-label="Town radar"></canvas><button type="button" data-id="sound"></button></div>
<input hidden type="file" accept=".glb" data-id="file"><output aria-live="polite"></output>
<span class="studio-load" role="status"></span><span class="studio-cross" hidden>+</span><span class="studio-help" hidden></span><span class="studio-context" hidden></span>`;

const el = id => hud.querySelector(`[data-id="${id}"]`);
const radarCanvas = hud.querySelector('.studio-radar');
const radar = createRadarMinimap(radarCanvas);
const sound = createSpatialSoundscape();
let audioWanted = false;
const state = {
  lang: params.get('lang') === 'zh' ? 'zh' : 'en',
  view: params.get('view') === 'build' ? 'build' : 'play',
  fold: false,
  roomsOpen: false, editOpen: false, tool: 'view',
  ghost: false,
};
const tr = (en, zh) => (state.lang === 'zh' ? zh : en);

const SCALE_LABELS = {
  single_street: ['1×·3', '单街·3'],
  crossroads: ['Cross·4', '十字·4'],
  district_2x2: ['2×2·6', '2×2·6'],
  town_3x3: ['3×3·9', '3×3·9'],
};
const TIME_LABELS = {
  day: ['Day', '白天'],
  dusk: ['Dusk', '黄昏'],
  night: ['Night', '夜晚'],
};
const WEATHER_KIND_LABELS = {
  clear: ['Clear', '晴'],
  overcast: ['Cloudy', '阴雾'],
  rain: ['Rain', '雨'],
  snow: ['Snow', '雪'],
};
const LEGACY_WEATHERS = new Set([
  'day_clear', 'sunny_day', 'overcast_day', 'day_rain',
  'golden_afternoon', 'dusk_overcast', 'dusk_wet', 'dusk_snow',
  'neon_blaze', 'full_moon', 'night_overcast', 'night_rain', 'night_snow',
  'snow_blizzard', 'snow_storm', 'winter_snow', 'blizzard',
]);

const scene = new Scene();
const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.info.autoReset = false;
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
const lighting = createStudioLighting(renderer, scene);
const picker = createStudioSlotPicker(scene);
const camera = new PerspectiveCamera(54, 1, 0.08, 900);
const orbit = new OrbitControls(camera, canvas);
orbit.maxPolarAngle = Math.PI * 0.49;

const position = new Vector3();
const keys = new Set();
const localUrls = new Set();
const catalog = await loadWorldCatalog();

let controller;
let zones;
let disconnectLive;
let world;
let blueprint;
let ticket = 0;
let yaw = 0;
let pitch = 0;
let message = '';
let messageTimer;
let helpUntil = 0;
let loading = false;
let preview;
let progress;
let closed = false;
let slotId;
let context = '';
let previousTime = 0;
let hudClock = 0;
let cameraTween = null;

function cancelCameraTween() {
  cameraTween = null;
}
orbit.addEventListener('start', cancelCameraTween);

function animateCameraTo(targetPos, targetLookAt, duration = 0.42) {
  if (duration <= 0) {
    cancelCameraTween();
    camera.position.copy(targetPos);
    orbit.target.copy(targetLookAt);
    orbit.update();
    return;
  }
  cameraTween = {
    fromPos: camera.position.clone(),
    toPos: targetPos.clone(),
    fromTarget: orbit.target.clone(),
    toTarget: targetLookAt.clone(),
    elapsed: 0,
    duration,
  };
}

function stepCameraTween(dt) {
  if (!cameraTween) return;
  cameraTween.elapsed += dt;
  const t = Math.min(1, cameraTween.elapsed / cameraTween.duration);
  const eased = 1 - (1 - t) ** 3;
  camera.position.lerpVectors(cameraTween.fromPos, cameraTween.toPos, eased);
  orbit.target.lerpVectors(cameraTween.fromTarget, cameraTween.toTarget, eased);
  orbit.update();
  if (t >= 1) cameraTween = null;
}

function notify(value) {
  message = value;
  clearTimeout(messageTimer);
  messageTimer = setTimeout(() => {
    message = '';
    sync();
  }, 5500);
  sync();
}

function choices(id, entries, selected, groupLabel) {
  const group = el(id);
  group.setAttribute('aria-label', groupLabel);
  const signature = JSON.stringify(entries);
  if (group.dataset.options !== signature) {
    group.replaceChildren(...entries.map(([value, label]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.value = value;
      button.textContent = label;
      return button;
    }));
    group.dataset.options = signature;
  }
  for (const button of group.children) {
    button.ariaPressed = String(Boolean(button.value) && button.value === selected);
  }
}

function activeCityEntry(bp) {
  if (!bp) return undefined;
  return catalog.presets.find(p => p.id === bp.presetId && p.blueprint.theme === bp.theme)
    ?? catalog.presets.find(p => p.blueprint.theme === bp.theme);
}

function currentRoomInfo(bp, slots, targetSlotId) {
  const index = slots.findIndex(s => s.id === targetSlotId);
  const ordinal = index >= 0 ? index + 1 : 1;
  const spec = bp.roomSlots.find(s => s.id === targetSlotId);
  const slotObj = slots[index];
  if (spec?.profile === 'procedural') {
    const procRoom = catalog.rooms.find(r => r.profile === 'procedural');
    return {
      ordinal,
      catalogId: procRoom?.id ?? 'procedural_shop',
      label: procRoom?.label[state.lang] ?? tr('Procedural Shop', '程序化店铺'),
    };
  }
  const url = spec?.url ?? slotObj?.url;
  const matched = url ? catalog.rooms.find(r => r.url && r.url === url) : null;
  if (matched) {
    return {
      ordinal,
      catalogId: matched.id,
      label: matched.label[state.lang],
    };
  }
  if (url) {
    return {
      ordinal,
      catalogId: '',
      label: tr('Custom .glb', '自定义 .glb'),
    };
  }
  const fallbackDefault = catalog.rooms.find(r => r.defaultSlot === targetSlotId);
  return {
    ordinal,
    catalogId: fallbackDefault?.id ?? 'procedural_shop',
    label: fallbackDefault?.label[state.lang] ?? tr('Procedural Shop', '程序化店铺'),
  };
}

function renderSlotMap(bp, slots) {
  const container = el('slot-map');
  container.setAttribute('aria-label', tr('2D block map', '2D 街区位图'));
  const ordinalById = new Map(slots.map((s, idx) => [s.id, idx + 1]));
  const signature = JSON.stringify([
    bp.grid.width,
    bp.grid.height,
    bp.grid.tiles.map(t => [t.type, t.slotId ?? '']),
  ]);
  if (container.dataset.signature !== signature) {
    container.style.gridTemplateColumns = `repeat(${bp.grid.width}, minmax(0, 1fr))`;
    container.dataset.gridSize = String(bp.grid.width);
    container.replaceChildren(...bp.grid.tiles.map(tile => {
      if (tile.type === 'lot_shop') {
        const ordinal = ordinalById.get(tile.slotId) ?? 1;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'studio-map-shop';
        btn.value = tile.slotId;
        btn.dataset.slotId = tile.slotId;
        btn.textContent = String(ordinal);
        return btn;
      }
      const cell = document.createElement('span');
      const kind = isRoadTile(tile.type) ? 'is-road' : tile.type === 'plaza' ? 'is-plaza' : 'is-lot';
      cell.className = `studio-map-cell ${kind}`;
      cell.setAttribute('aria-hidden', 'true');
      return cell;
    }));
    container.dataset.signature = signature;
  }
  for (const node of container.querySelectorAll('button.studio-map-shop')) {
    const pressed = node.value === slotId;
    node.ariaPressed = String(pressed);
    const ordinal = ordinalById.get(node.value) ?? node.textContent;
    node.setAttribute('aria-label', `${tr('Shop', '店铺')} #${ordinal}`);
  }
}

const tools = [
  ['view','Orbit','视角'], ['tile','Tile','改地块'], ['streetlight','Lamp','路灯'],
  ['bench','Bench','长椅'], ['vending_machine','Vending','售货机'], ['sports_car','Car','车辆'],
  ['zone','Alarm zone','警戒区'], ['npc_spawn','Citizen','市民'], ['delete','Delete','删道具'],
];
const builder = createCanvasBuilder({canvas, camera, scene, getWorld: () => world,
  getTool: () => state.tool, isBuild: () => !loading && state.view === 'build' && state.editOpen && !state.fold,
  apply: ops => launch(() => applyWorldPatch(ops)),
});

const visit = createVisit(renderer,params,hud,()=>world,position,notify,tr,
  () => controller?.getState().canUndo ? new URL(controller.toShareUrl()).hash : '');

function sync() {
  const play = state.view === 'play';
  const bp = blueprint;
  document.documentElement.lang = state.lang;
  hud.hidden = params.get('hud') === '0';
  const editing = !play && state.editOpen && !state.fold && state.tool !== 'view';
  orbit.enabled = !play && !editing;
  if (!editing || loading) builder.clear();
  hud.querySelector('.studio-navigation').hidden = !play || !bp;
  el('sound').ariaPressed = String(audioWanted);
  el('sound').textContent = audioWanted ? tr('Sound on','声音开') : tr('Sound off','声音关');
  el('undo').textContent = tr('↶ Undo', '↶ 撤销');
  el('redo').textContent = tr('↷ Redo', '↷ 重做');
  el('undo').title = el('undo').ariaLabel = tr('Undo', '撤销');
  el('redo').title = el('redo').ariaLabel = tr('Redo', '重做');
  const history = controller?.historyState();
  el('undo').disabled = !history?.canUndo || loading;
  el('redo').disabled = !history?.canRedo || loading;
  el('edit').textContent = tr('Edit','编辑') + (state.editOpen ? ' ▴' : ' ▾');
  el('edit').ariaExpanded = String(state.editOpen);
  hud.querySelector('#studio-tools').hidden = !state.editOpen;
  choices('tools', tools.map(([id,en,zh]) => [id,tr(en,zh)]), state.tool, tr('Edit tools','编辑工具'));
  if (play) canvas.style.cursor = '';

  const dock = hud.querySelector('.studio-dock');
  dock.hidden = state.fold || play || !bp;
  dock.ariaHidden = String(dock.hidden);
  el('reopen').hidden = !state.fold || play || !bp;
  for (const id of ['fold', 'reopen']) el(id).ariaExpanded = String(!dock.hidden);
  for (const node of hud.querySelectorAll('header :is(a,strong,[data-id="lang"])')) node.hidden = play;
  hud.querySelector('.studio-cross').hidden = true;
  hud.querySelector('.studio-topbar').hidden = play;
  hud.querySelector('header a').href = `?mode=play&lang=${state.lang}`;
  const toggle = el('view');
  const nav = hud.querySelector('.studio-navigation');
  if (play) {
    if (toggle.parentElement !== nav) nav.insertBefore(toggle,el('sound'));
    if (radarCanvas.parentElement !== toggle) toggle.replaceChildren(radarCanvas);
  } else {
    if (radarCanvas.parentElement === toggle) nav.prepend(radarCanvas);
    if (toggle.parentElement === nav) el('lang').before(toggle);
    toggle.textContent = tr('Play ▸','游玩 ▸');
  }
  toggle.title = toggle.ariaLabel = play ? tr('Return to build · Esc','返回建造 · Esc') : tr('Play','游玩');
  el('view').disabled = !world;
  el('lang-label').textContent = tr('中文', 'EN');
  el('fold').ariaLabel = tr('Fold panel', '折叠面板');
  hud.querySelector('output').textContent = loading ? '' : message;
  const load = hud.querySelector('.studio-load');
  load.classList.toggle('visible', Boolean(loading && progress?.total));
  if (progress) load.textContent = tr('Loading shops ', '正在加载店铺 ') + progress.loaded + '/' + progress.total;

  const help = hud.querySelector('.studio-help');
  const badge = hud.querySelector('.studio-context');
  help.textContent = visit?.following ? '' : world?.vehicle.driving
    ? tr(
        'WASD / arrows drive · Mouse to look · Esc release · Space brake · L lights · H horn · E exit',
        'WASD / 方向键驾驶 · 鼠标环顾 · Esc 释放 · 空格刹车 · L 大灯 · H 鸣笛 · E 下车',
      )
    : tr(
        'WASD move · Click to look · E drive · F interact · G fly',
        'WASD 行走 · 点击环顾 · E 驾驶 · F 互动 · G 航拍',
      );
  help.hidden = true;
  help.classList.toggle('faded', performance.now() > helpUntil);
  badge.textContent = context;
  badge.hidden = !play || !context || loading || Boolean(message);

  picker.setVisible(!play && !preview && Boolean(world));
  if (!bp || !world) return;

  const slots = world.roomSlots;
  if (!slots.some(s => s.id === slotId)) slotId = slots[0]?.id;
  picker.setSelected(slotId);

  const cityEntry = activeCityEntry(bp);
  const cityLabel = cityEntry?.label[state.lang]
    ?? TOWN_THEMES[bp.theme]?.label[state.lang]
    ?? tr('World', '世界');
  const scaleLabel = tr(...(SCALE_LABELS[bp.scale] ?? [bp.scale, bp.scale]));

  el('seed-number').textContent = `#${bp.meta.seed}`;
  el('reopen-label').textContent = `${cityLabel} · ${scaleLabel} · #${bp.meta.seed}`;
  el('seed-label').textContent = `${tr('Shuffle', '换种子')} · ${bp.meta.seed}`;
  el('room-label').textContent = tr('Upload .glb', '上传 .glb');
  el('export-label').textContent = tr('Export', '导出');

  const cityChoices = catalog.presets.length
    ? catalog.presets.map(p => [p.id, p.label[state.lang]])
    : TOWN_THEME_IDS.map(id => [id, TOWN_THEMES[id].label[state.lang]]);
  const selectedCity = catalog.presets.length ? cityEntry?.id : bp.theme;
  choices('preset', cityChoices, selectedCity, tr('City skin', '城市皮肤'));

  choices(
    'scale',
    WORLD_SCALES.map(value => [value, tr(...SCALE_LABELS[value])]),
    bp.scale,
    tr('Block scale', '街区规模'),
  );
  choices(
    'time',
    WORLD_TIMES.map(value => [value, tr(...TIME_LABELS[value])]),
    bp.timeOfDay,
    tr('Time of day', '时间'),
  );
  choices(
    'weather-kind',
    WORLD_WEATHERS_KIND.map(value => [value, tr(...WEATHER_KIND_LABELS[value])]),
    bp.weather,
    tr('Weather', '天气'),
  );

  const roomInfo = currentRoomInfo(bp, slots, slotId);
  el('rooms').ariaExpanded = String(state.roomsOpen);
  document.querySelector('#studio-rooms').hidden = !state.roomsOpen;
  el('rooms-label').textContent = `${tr('Rooms', '房间')} · #${roomInfo.ordinal} ${roomInfo.label}`;
  el('slot-title').textContent = `#${roomInfo.ordinal} · ${roomInfo.label}`;

  renderSlotMap(bp, slots);
  choices(
    'catalog-list',
    catalog.rooms.map(r => [r.id, r.label[state.lang]]),
    roomInfo.catalogId,
    tr('Room library', '房间库'),
  );
}

// Old bookmarks stay playable while the picker is driven exclusively by the catalog.
const legacyPreset = {
  id: 'mercer_flagship_classic',
  blueprint: {
    presetId: 'mercer_flagship_classic',
    baseLayout: 'mercer_flagship',
    scale: 'single_street',
    theme: 'ny_neon_dusk',
    weatherPreset: 'dusk_wet',
    timeOfDay: 'dusk',
    weather: 'rain',
  },
  heroCamera: { position: [-3, 4, 9], target: [0, 3, -19] },
};

function findPreset(id) {
  return catalog.presets.find(p => p.id === id) ?? (id === legacyPreset.id ? legacyPreset : undefined);
}

function computeOverviewPose(town = world) {
  const b = town.groundBounds ?? town.walkBounds;
  const span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const target = new Vector3(cx, 1.6, cz);
  const camPos = new Vector3(
    cx + span * 0.44,
    Math.max(24, span * 0.74),
    cz + span * 0.66,
  );
  return { camPos, target };
}

function frameOverview(smooth = false) {
  if (!world) return;
  const { camPos, target } = computeOverviewPose();
  animateCameraTo(camPos, target, smooth ? 0.42 : 0);
}

function framePresetOrOverview() {
  const preset = findPreset(blueprint?.presetId);
  if (preset && blueprint?.baseLayout === 'mercer_flagship') {
    cancelCameraTween();
    camera.position.fromArray(preset.heroCamera.position);
    orbit.target.fromArray(preset.heroCamera.target);
    orbit.update();
    return;
  }
  if (preset && blueprint?.archetype !== 'auto') {
    cancelCameraTween();
    camera.position.fromArray(preset.heroCamera.position);
    orbit.target.fromArray(preset.heroCamera.target);
    orbit.update();
    return;
  }
  frameOverview(false);
}

function focusSlotCamera(targetSlotId, smooth = true) {
  if (!world) return;
  const slot = world.roomSlots.find(s => s.id === targetSlotId);
  if (!slot) return;
  const nx = Math.sin(slot.yaw ?? 0);
  const nz = Math.cos(slot.yaw ?? 0);
  const tx = Math.cos(slot.yaw ?? 0);
  const tz = -Math.sin(slot.yaw ?? 0);
  const lookTarget = new Vector3(
    slot.x - nx * 1.1,
    Math.max(1.6, (slot.height ?? 3.4) * 0.55),
    slot.z - nz * 1.1,
  );
  const camGoal = new Vector3(
    slot.x + nx * 13.2 + tx * 4.8,
    (slot.height ?? 3.4) + 6.8,
    slot.z + nz * 13.2 + tz * 4.8,
  );
  animateCameraTo(camGoal, lookTarget, smooth ? 0.38 : 0);
}

function collectUrls() {
  for (const url of localUrls) {
    if (!controller?.holdsUrl(url) && !blueprint.roomSlots.some(s => s.url === url)) {
      URL.revokeObjectURL(url);
      localUrls.delete(url);
    }
  }
}

async function rebuild(raw, { requiredSlot, cameraMode = 'auto' } = {}) {
  const own = ++ticket;
  const savedPos = camera.position.clone();
  const savedTarget = orbit.target.clone();
  const hadWorld = Boolean(world);
  const { blueprint: bp, warnings } = validateAndRepairBlueprint(raw);
  preview?.root.removeFromParent();
  preview = null;
  progress = null;
  loading = true;
  sync();
  let next;
  try {
    next = await compileTown(bp, text => warnings.push(text), {
      soul: visit?.soul, requiredSlot, language: state.lang, getAudioInput: sound.getInput,
      onHorn: at => sound.playSfx('horn', at),
      onBaseReady(town, rooms) {
        if (closed || ticket !== own) return;
        preview = { root: town.root, rooms, dirty: true };
        if (world) world.root.visible = false;
        picker.setVisible(false);
        scene.add(town.root);
        const { camPos, target } = computeOverviewPose(town);
        animateCameraTo(camPos, target, 0);
        lighting.set(town, bp);
      },
      onRoomProgress(event) {
        if (closed || ticket !== own) return;
        progress = event;
        if (preview) preview.dirty = true;
        sync();
      },
    });
  } catch (error) {
    if (world && !closed && ticket === own) {
      lighting.set(world, blueprint);
      animateCameraTo(savedPos, savedTarget, 0);
    }
    throw error;
  } finally {
    if (ticket === own) {
      preview = null;
      if (world) world.root.visible = true;
      loading = false;
      sync();
    }
  }
  if (closed || ticket !== own) {
    next.dispose();
    return;
  }
  const previous = world;
  world = next;
  blueprint = bp;
  radar.setWorld({...next,roomSlots:next.rooms.values(),zones:bp.zones});
  zones?.dispose();
  zones = createWorldZones({zones: bp.zones, root: next.root, onAction: zoneAction});
  if (!controller) controller = createWorldController(bp);
  else controller.importBlueprint(bp, {source:'render'});
  scene.add(next.root);
  previous?.dispose();
  picker.setWorld(world);

  const car = world.vehicle;
  position.copy(car.position);
  position.x += Math.cos(car.yaw) * 2.5;
  position.z -= Math.sin(car.yaw) * 2.5;
  if (bp.spawns.player) position.copy(bp.spawns.player);
  position.y = world.walking.floorAt(position.x, position.z, 0.4, 1.2);
  if (!Number.isFinite(position.y) || world.walking.blocks(position)) position.copy(world.spawn);
  yaw = Math.atan2(position.x - car.position.x, position.z - car.position.z);
  if (visit) {
    const citizen = world.ambient.soulState()?.position;
    if (citizen) {
      for (const angle of [.38,1.95,-1.2,3.52,0,Math.PI/2,-Math.PI/2,Math.PI]) {
        const at = world.grid.project({x:citizen.x+2*Math.sin(angle),y:citizen.y,z:citizen.z+2*Math.cos(angle)});
        if (!at || Math.hypot(at.x-citizen.x,at.z-citizen.z)<1.3 ||
            !world.grid.segmentIsClear(citizen,at) || world.traffic.isBlocked(at.x,at.z,.38)) continue;
        position.copy(at);
        yaw = Math.atan2(at.x-citizen.x,at.z-citizen.z);
        break;
      }
    }
  }
  pitch = 0;
  state.ghost = false;
  context = '';
  keys.clear();

  lighting.set(world, { timeOfDay: bp.timeOfDay, weather: bp.weather });
  if (state.view === 'play') {
    cancelCameraTween();
    walk(0);
  } else if (cameraMode === 'overview') {
    frameOverview(hadWorld);
  } else if (cameraMode === 'preserve' && hadWorld) {
    cancelCameraTween();
    camera.position.copy(savedPos);
    orbit.target.copy(savedTarget);
    orbit.update();
  } else if (cameraMode === 'preset') {
    framePresetOrOverview();
  } else {
    framePresetOrOverview();
  }
  collectUrls();
  sync();
  if (warnings.length) notify(warnings.join(' · '));
  return getState();
}

function zoneAction(event) {
  if (event.action === 'trigger_alarm') {
    world.ambient.alarm(event.position);
    radar.pulse(event.position,'alarm');
    sound.playSfx('alarm',event.position);
    notify(tr('Alarm!','警报！'));
  } else if (event.action === 'show_toast') notify(event.message || event.label);
}

async function renderReceipt(receipt, cameraMode = 'preserve') {
  if (receipt.applied) {
    const next = receipt.blueprint;
    const layout = b => JSON.stringify([b.meta,b.scale,b.theme,b.archetype,b.grid,b.roomSlots,b.spawns,b.props,b.zones,b.baseLayout,b.presetId]);
    if (!loading && blueprint && layout(next) === layout(blueprint)) {
      blueprint = next;
      world.blueprint = next;
      lighting.set(world,next);
      sync();
    } else await rebuild(next, {cameraMode});
  }
  if (receipt.warnings.length) notify(receipt.warnings.join(' · '));
  return receipt;
}
function applyWorldPatch(ops, source = 'patch') {
  return renderReceipt(controller.applyPatch(ops, {source}));
}
function historyEdit(method) {
  return renderReceipt(controller[method]());
}

function generate(opts = {}, rebuildOptions) {
  return rebuild(
    { ...opts, meta: { ...opts.meta, seed: opts.seed ?? opts.meta?.seed ?? 42 } },
    rebuildOptions,
  );
}

function getState() {
  return {
    ...state,
    selectedSlotId: slotId,
    picker: picker.getState(),
    camera: {
      position: camera.position.toArray(),
      target: orbit.target.toArray(),
      distance: Number(camera.position.distanceTo(orbit.target).toFixed(2)),
    },
    driving: world?.vehicle.driving,
    blueprint: structuredClone(blueprint),
    player: position.toArray(),
    yaw,
    stats: world?.stats,
    themeStats: world?.themeStats,
    landmarks: world?.landmarks.map(({ id, position: pos }) => ({
      id,
      position: pos,
      visible: world.root.getObjectByName(id)?.visible,
    })),
    interactables: world?.interactables
      .filter(i => !i.fallback || i.fallback.visible)
      .map(({ id, type, position: pos, seat }) => ({ id, type, position: pos, seat })),
    loadedRooms: world?.rooms.values().map(r => ({
      id: r.slot.id,
      profile: r.profile, moduleId:r.moduleId, bounds:r.bounds,
      entry: r.entry,
      floors: r.floorMeshes.length,
      affordances: r.affordances.summary,
    })),
    roomSlots: world?.roomSlots.map(({ id, x, z, yaw: slotYaw, center }) => ({ id, x, z, yaw: slotYaw, center })),
    traffic: world?.traffic.stats(),
  };
}

const chase = createDriveCamera();
function vehicleState() {
  const car = world.vehicle;
  const beam = car.group.getObjectByProperty('isSpotLight', true);
  return {
    position: car.position.toArray(),
    yaw: car.yaw,
    driveCamYawOffset: chase.yawOffset,
    driveCamPitch: chase.pitch,
    steerCurrent: car.steerCurrent,
    cameraPosition: camera.position.toArray(),
    driving: car.driving,
    speed: car.speed,
    lights: car.lights,
    spotlight: beam?.intensity ?? 0,
    beaconVisible: car.group.getObjectByName('Player vehicle interactive indicator')?.visible,
    canBoard: car.canBoard(position),
  };
}

function setView(view) {
  if (!world || !['play', 'build'].includes(view)) return;
  cancelCameraTween();
  sound.setMuted(view !== 'play' || !audioWanted);
  state.view = view;
  context = '';
  helpUntil = performance.now() + 6500;
  keys.clear();
  if (view === 'build') {
    world.ambient.cancelChallenge();
    document.exitPointerLock?.();
    if (world.vehicle.driving) applyPose(world.vehicle.forceExit());
    if (world.ambient.seated) applyPose(world.ambient.trigger(position));
    state.ghost = false;
    frameOverview(false);
  }
  sync();
}

function applyPose(result) {
  if (result?.position) {
    position.copy(result.position);
    if (Number.isFinite(result.yaw)) yaw = result.yaw;
    pitch = 0;
  }
}

function interact() {
  if (state.view !== 'play' || world.vehicle.driving || state.ghost) return null;
  const result = world.ambient.trigger(position);
  applyPose(result);
  refreshContext();
  return result;
}

function setTimeOfDay(nextTime) {
  if (!WORLD_TIMES.includes(nextTime)) throw Error('Unknown time of day');
  blueprint.timeOfDay = nextTime;
  blueprint.weatherPreset = composeWeatherPreset(blueprint.timeOfDay, blueprint.weather);
  controller.importBlueprint(blueprint);
  lighting.set(world, { timeOfDay: blueprint.timeOfDay, weather: blueprint.weather });
  sync();
  return lighting.getState();
}

function setWeatherKind(nextWeather) {
  if (!WORLD_WEATHERS_KIND.includes(nextWeather)) throw Error('Unknown weather kind');
  blueprint.weather = nextWeather;
  blueprint.weatherPreset = composeWeatherPreset(blueprint.timeOfDay, blueprint.weather);
  controller.importBlueprint(blueprint);
  lighting.set(world, { timeOfDay: blueprint.timeOfDay, weather: blueprint.weather });
  sync();
  return lighting.getState();
}

function setWeather(preset) {
  if (!LEGACY_WEATHERS.has(preset)) throw Error('Unknown weather');
  const split = splitWeatherPreset(preset);
  blueprint.timeOfDay = split.timeOfDay;
  blueprint.weather = split.weather;
  blueprint.weatherPreset = preset;
  controller.importBlueprint(blueprint);
  lighting.set(world, { timeOfDay: split.timeOfDay, weather: split.weather });
  sync();
  return lighting.getState();
}

function setTheme(nextTheme) {
  if (!TOWN_THEME_IDS.includes(nextTheme)) throw Error('Unknown theme');
  return newPlan({theme:nextTheme},{cameraMode:'preserve'});
}

function selectRoomSlot(targetSlotId, { focus = true, openDrawer = true } = {}) {
  if (!world?.roomSlots.some(s => s.id === targetSlotId)) throw Error('Unknown room slot');
  slotId = targetSlotId;
  if (openDrawer) {
    state.editOpen = false;
    state.roomsOpen = true;
    state.fold = false;
  }
  if (focus && state.view === 'build') focusSlotCamera(targetSlotId, true);
  sync();
  return getState();
}

function applyScenePreset(id) {
  const preset = findPreset(id);
  if (!preset) throw Error('Unknown scene preset');
  return rebuild(preset.blueprint, { cameraMode: 'preset' });
}

function attachRoomToSlot(id, url, profile = 'baked_room') {
  if (!world.roomSlots.some(s => s.id === id)) throw Error('Unknown room slot');
  slotId = id;
  return rebuild(
    {
      ...blueprint,
      roomSlots: [...blueprint.roomSlots.filter(s => s.id !== id), { id, url, profile }],
    },
    { requiredSlot: id, cameraMode: 'preserve' },
  );
}

function attachCatalogRoom(id, catalogId) {
  const room = catalog.rooms.find(r => r.id === catalogId);
  if (!room) throw Error('Unknown catalog room');
  return attachRoomToSlot(id, room.url, room.profile);
}

function launch(task) {
  Promise.resolve()
    .then(task)
    .catch(e => notify(e.message));
}

function newPlan(changes, rebuildOptions) {
  const ops = [];
  for (const [key,op] of [['theme','set_theme'],['scale','set_scale'],['seed','set_seed']]) {
    if (changes[key] !== undefined) ops.push({op, value:changes[key]});
  }
  if (changes.scale || changes.theme) ops.unshift({op:'set_base_layout',value:'generated'});
  return renderReceipt(controller.applyPatch(ops),rebuildOptions?.cameraMode);
}

for (const method of ['undo','redo']) el(method).onclick = () => launch(() => historyEdit(method));
el('edit').onclick = () => {
  state.editOpen = !state.editOpen;
  state.roomsOpen = false;
  sync();
};
el('tools').onclick = event => {
  if (event.target.closest('button')?.value) state.tool = event.target.closest('button').value;
  builder.clear();
  sync();
};

el('preset').onclick = e => {
  const btn = e.target.closest('button');
  if (!btn?.value) return;
  const presetEntry = catalog.presets.find(p => p.id === btn.value);
  if (presetEntry) {
    launch(() => setTheme(presetEntry.blueprint.theme, presetEntry.id));
  } else if (TOWN_THEME_IDS.includes(btn.value)) {
    launch(() => setTheme(btn.value));
  }
};

el('scale').onclick = e => {
  const btn = e.target.closest('button');
  if (btn?.value) {
    launch(() => newPlan({ scale: btn.value, archetype: 'auto' }, { cameraMode: 'overview' }));
  }
};

el('time').onclick = e => {
  const btn = e.target.closest('button');
  if (btn?.value) launch(() => setTimeOfDay(btn.value));
};

el('weather-kind').onclick = e => {
  const btn = e.target.closest('button');
  if (btn?.value) launch(() => setWeatherKind(btn.value));
};

el('seed').onclick = () =>
  launch(() => newPlan(
    { seed: crypto.getRandomValues(new Uint32Array(1))[0] % 100000 },
    { cameraMode: 'preserve' },
  ));

el('slot-map').onclick = e => {
  const btn = e.target.closest('button.studio-map-shop');
  if (btn?.value) selectRoomSlot(btn.value, { focus: true, openDrawer: true });
};

el('catalog-list').onclick = e => {
  const btn = e.target.closest('button');
  if (btn?.value && slotId) launch(() => attachCatalogRoom(slotId, btn.value));
};

el('lang').onclick = () => {
  state.lang = tr('zh', 'en');
  refreshContext();
  sync();
};

el('sound').onclick = async () => {
  audioWanted = audioWanted ? false : await sound.unlock();
  sound.setMuted(!audioWanted || state.view !== 'play');
  sync();
};
el('rooms').onclick = () => {
  state.editOpen = false;
  state.roomsOpen = !state.roomsOpen;
  sync();
};

el('reopen').onclick = el('fold').onclick = () => {
  state.fold = !state.fold;
  sync();
};

el('view').onclick = () => {
  setView(state.view === 'play' ? 'build' : 'play');
  el('view').blur();
};

el('export').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(blueprint, null, 2)], { type: 'application/json' }));
  a.download = 'world.blueprint.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

async function upload(file, targetSlot = slotId) {
  if (!file || !file.name.toLowerCase().endsWith('.glb') || file.size > 4_000_000) {
    throw Error(tr('Choose a GLB up to 4 MB', '请选择 4 MB 以内的 GLB'));
  }
  const url = URL.createObjectURL(file);
  localUrls.add(url);
  try {
    await attachRoomToSlot(targetSlot, url);
  } catch (e) {
    URL.revokeObjectURL(url);
    localUrls.delete(url);
    throw e;
  }
}

el('room').onclick = () => el('file').click();
el('file').onchange = () => {
  const file = el('file').files[0];
  el('file').value = '';
  if (file) launch(() => upload(file, slotId));
};

canvas.ondragover = e => e.preventDefault();
canvas.ondrop = e => {
  e.preventDefault();
  const file = e.dataTransfer?.files?.[0];
  if (state.view !== 'build' || !file) return;
  const hitSlot = picker.pickAtClientPoint(e.clientX, e.clientY, camera, canvas);
  const targetSlot = hitSlot || slotId;
  if (hitSlot) {
    slotId = hitSlot;
    state.editOpen = false;
    state.roomsOpen = true;
    sync();
  }
  launch(() => upload(file, targetSlot));
};

let dragging = false;
let dragged = false;
let buildPointerDown = null;

canvas.addEventListener('pointerdown', e => {
  if (e.button !== 0) return;
  if (state.view === 'play') {
    dragging = true;
    dragged = false;
    buildPointerDown = null;
  } else if (state.view === 'build' && orbit.enabled) {
    buildPointerDown = { x: e.clientX, y: e.clientY };
  }
});

canvas.addEventListener('pointermove', e => {
  if (state.view !== 'build' || buildPointerDown || !world) return;
  const hovered = picker.pickAtClientPoint(e.clientX, e.clientY, camera, canvas);
  picker.setHovered(hovered);
  canvas.style.cursor = hovered ? 'pointer' : '';
});

addEventListener('pointerup', e => {
  dragging = false;
  if (buildPointerDown && state.view === 'build' && e.button === 0) {
    const down = buildPointerDown;
    buildPointerDown = null;
    if (e.target === canvas && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5) {
      const hitSlot = picker.pickAtClientPoint(e.clientX, e.clientY, camera, canvas);
      if (hitSlot) selectRoomSlot(hitSlot, { focus: true, openDrawer: true });
    }
  } else {
    buildPointerDown = null;
  }
});

canvas.onclick = () => {
  if (visit?.following) return;
  if (!dragged && state.view === 'play') canvas.requestPointerLock?.()?.catch(() => {});
};

addEventListener('mousemove', e => {
  const locked = document.pointerLockElement === canvas;
  if (state.view !== 'play' || (!locked && !dragging)) return;
  if (dragging && (e.movementX || e.movementY)) dragged = true;
  if (world.vehicle.driving) {
    chase.look(e.movementX, e.movementY);
  } else {
    yaw -= e.movementX * 0.002;
    pitch = MathUtils.clamp(pitch - e.movementY * 0.002, -1.3, 1.3);
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    keys.clear();
    world?.ambient.cancelChallenge();
  }
});
addEventListener('blur', () => {
  world?.ambient.cancelChallenge();
  dragging = false;
  buildPointerDown = null;
  keys.clear();
});

addEventListener('keyup', e => keys.delete(e.code));
addEventListener('keydown', e => {
  if (!world || e.target.matches('input,textarea,select')) return;
  if ((e.ctrlKey || e.metaKey) && state.view === 'build' && !loading) {
    if (e.code === 'KeyZ') {
      e.preventDefault();
      launch(() => historyEdit(e.shiftKey ? 'redo' : 'undo'));
      return;
    }
    if (e.code === 'KeyY') {
      e.preventDefault();
      launch(() => historyEdit('redo'));
      return;
    }
  }
  if (e.ctrlKey || e.metaKey) return;
  if (state.view === 'build' && ['KeyW', 'KeyG', 'KeyE'].includes(e.code)) setView('play');
  if (state.view !== 'play') return;
  if (e.code === 'Escape') { setView('build'); return; }
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  keys.add(e.code);
  if (e.repeat) return;
  const car = world.vehicle;
  if (visit && e.code === 'KeyQ') visit.wave();
  if (visit && /^(Key[WASDEFG]|Arrow)/.test(e.code)) visit.setFollow(false);
  if (e.code === 'KeyE' && !state.ghost && !world.ambient.seated) applyPose(car.toggle(position));
  if (e.code === 'KeyG' && !car.driving && !world.ambient.seated) state.ghost = !state.ghost;
  if (e.code === 'KeyL') car.toggleLights();
  if (e.code === 'KeyH') {
    if (!car.driving) { world.ambient.honk(position); sound.playSfx('horn',position); }
    else car.honk();
    radar.pulse(car.driving ? car.position : position,'horn');
  }
  if (state.ghost || car.driving) world.ambient.cancelChallenge();
  if (e.code === 'KeyF') interact();
  refreshContext();
  sync();
});

function refreshContext() {
  if (!world) return;
  let next = '';
  if (state.view === 'play' && !state.ghost && !world.vehicle.driving) {
    const seat = world.ambient.seated;
    const target = world.ambient.nearest(position);
    const labels = {
      bench: tr('[F] Sit', '[F] 坐下休息'),
      bank_alarm: tr('[F] Bank alarm', '[F] 银行警报'),
      bar_music: tr('[F] Toggle jukebox', '[F] 开关点唱机'),
      shop_bell: tr('[F] Ring bell', '[F] 店门铃'),
      cafe_espresso: tr('[F] Brew espresso', '[F] 启动意式咖啡机'),
      ramen_noren: tr('[F] Ring chime / boil', '[F] 摇门铃 / 煮拉面'),
      arcade_coin: tr('[F] Arcade demo', '[F] 街机演示'),
      laundromat_drum: tr('[F] Start washer', '[F] 启动滚筒洗衣机'),
      barber_clipper: tr('[F] Barber clippers', '[F] 启动灯柱与剪发器'),
      antique_clock: tr('[F] Chime & gramophone', '[F] 座钟报时 / 留声机'),
    };
    if (seat) next = tr('[F] Stand up', '[F] 起身');
    else if (world.vehicle.canBoard(position)) next = tr('[E] Drive the red coupe', '[E] 驾驶红跑车');
    else next = labels[target?.type] ?? '';
    const ambient = world.ambient;
    const feedback = ambient.getState().feedback;
    const story = ambient.prompt(state.lang, position);
    const destination = ambient.storyTarget && ambient.storyTarget === target?.slotId;
    if (story && (ambient.playing || destination || !next || ambient.announcing && target?.slotId === ambient.storySource)) {
      next = story;
    } else if (feedback && (!target || target.type === feedback.type)) {
      next = feedback.label[state.lang];
    }
  }
  context = next;
  sync();
}

const axis = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
function walk(dt) {
  if (!world.ambient.seated) {
    const forward = axis('KeyW', 'KeyS');
    const side = axis('KeyD', 'KeyA');
    const step = (dt * (state.ghost ? 12 : 4.2)) / Math.max(1, Math.hypot(forward, side));
    const advance = (x, z) => {
      const b = world.walkBounds;
      if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) return;
      if (state.ghost) {
        position.x = x;
        position.z = z;
        return;
      }
      const y = world.walking.floorAt(x, z, position.y + 0.35, 1);
      if (Number.isFinite(y) && !world.walking.blocks({ x, y, z }) && !world.traffic.isBlocked(x, z, 0.28)) {
        position.set(x, y, z);
      }
    };
    if (forward || side) {
      advance(position.x + (-Math.sin(yaw) * forward + Math.cos(yaw) * side) * step, position.z);
      advance(position.x, position.z + (-Math.cos(yaw) * forward - Math.sin(yaw) * side) * step);
    }
    if (state.ghost) position.y = Math.max(0, position.y + dt * 10 * axis('Space', 'ShiftLeft'));
    else if (!Number.isFinite(world.walking.floorAt(position.x, position.z, position.y + 0.35, 1))) {
      position.y = world.walking.floorAt(position.x, position.z, world.walkBounds.maxY, 100) || 0;
    }
  }
  camera.rotation.order = 'YXZ';
  camera.rotation.set(pitch, yaw, 0);
  camera.position.copy(position);
  camera.position.y += world.ambient.seated ? 1 : 1.65;
}

function resize() {
  if (preview) preview.dirty = true;
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
sync();

renderer.setAnimationLoop(time => {
  renderer.info.reset();
  const dt = Math.min(0.08, (time - previousTime) / 1000);
  previousTime = time;
  if (preview) {
    // The overview camera is stationary during loading. Only a new room or a resize changes it.
    if (preview.dirty) {
      preview.dirty = false;
      preview.rooms.drawPreview(() => renderer.render(scene, camera));
    }
    return;
  }
  if (!world) return;
  const play = state.view === 'play';
  const car = world.vehicle;
  if (!play) stepCameraTween(dt);
  car.tick(dt, {
    playerPosition: play ? position : null,
    throttle: driveAxis(keys, 'KeyW', 'ArrowUp', 'KeyS', 'ArrowDown'),
    steer: driveAxis(keys, 'KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight'),
    brake: keys.has('Space'),
    locked: !play,
  });
  if (play && car.driving) {
    position.copy(car.position);
    chase.update(camera, car, world.walking, dt);
  } else {
    chase.reset();
    if (play) walk(dt);
  }
  if (play) zones.step(dt,{player:position, vehicle:car.driving ? car.position : undefined});
  const revision = world.ambient.storyRevision;
  world.ambient.tick(dt, position, state.lang, play && !car.driving && !visit?.following ? camera.position : null);
  const people = world.ambient.residents().slice();
  if (play && !state.ghost && !car.driving) people.push(position);
  world.traffic.step(dt, car.dynamicEntity(), people);
  hudClock -= dt;
  if (hudClock <= 0 || revision !== world.ambient.storyRevision) {
    world.updateSignals(world.traffic.stats().signals);
    refreshContext();
    hudClock = world.ambient.playing ? .04 : .2;
  }
  lighting.step(dt, camera);
  if (play) {
    radar.render(dt,{position,yaw,target:world.ambient.storyTarget,traffic:[...world.traffic.stats().cars,{position:car.position}],npcs:world.ambient.citizenState(),lang:state.lang});
    sound.update(dt,{position,yaw,jukebox:world.ambient.jukebox,slots:world.rooms.values(),weather:blueprint.weather,vehicle:car.driving ? car : null});
  }
  visit?.update(camera,state.lang,play);
  world.rooms.updateDetail(camera);
  renderer.render(scene, camera);
});

window.__freeblockDebug = {
  getStudioState: getState,
  getMinimapStats: () => radar.getStats(), getSoundscapeState: () => sound.getState(),
  getCitizenState: () => world?.ambient.citizenState() ?? [],
  applyWorldPatch, exportBlueprint: () => controller.exportBlueprint(),
  undo: () => historyEdit('undo'), redo: () => historyEdit('redo'),
  toShareUrl: () => controller.toShareUrl(), getZoneLog: () => zones.getLog(),
  probeCanvas: (x,y) => builder.probe(x,y),
  setStudioSubMode: setView,
  generateTown: generate,
  applyScenePreset,
  setTheme,
  setTimeOfDay,
  setWeatherKind,
  setWeather,
  selectRoomSlot,
  attachRoomToSlot,
  attachCatalogRoom,
  getLightingState: () => lighting.getState(),
  getVehicleState: vehicleState,
  getSoulState: () => world?.ambient.soulState(state.lang),
  getStoryState: () => world?.ambient.storyState(),
  getAmbientState: () => world.ambient.getState(),
  triggerNearestInteraction: interact,
  setCameraPose({ position: pos, target }) {
    cancelCameraTween();
    if (Array.isArray(pos) && pos.length === 3) camera.position.fromArray(pos);
    if (Array.isArray(target) && target.length === 3) orbit.target.fromArray(target);
    orbit.update();
    return true;
  },
  boardVehicle({ headlights = true } = {}) {
    if (!world) return false;
    setView('play');
    if (!world.vehicle.driving) {
      applyPose(world.vehicle.toggle(world.vehicle.position));
    }
    if (headlights && !world.vehicle.lightsOn) world.vehicle.toggleLights();
    sync();
    return Boolean(world.vehicle.driving);
  },
  setPlayerPose({ x, z, yaw: facing = yaw, pitch: lookPitch = 0, force = false }) {
    const b = world.walkBounds;
    const rawY = world.walking.floorAt(x, z, 0.4, 1);
    const y = Number.isFinite(rawY) ? rawY : (force ? 0 : NaN);
    if (
      ![x, y, z, facing, lookPitch].every(Number.isFinite) ||
      (!force && (
        x < b.minX ||
        x > b.maxX ||
        z < b.minZ ||
        z > b.maxZ ||
        world.walking.blocks({ x, y, z })
      ))
    ) {
      return false;
    }
    position.set(x, y, z);
    yaw = facing;
    pitch = lookPitch;
    return true;
  },
  routeBetween: (start, end) => world.grid.route(start, end),
  getRenderStats: () => ({ ...world?.stats, calls: renderer.info.render.calls, ...renderer.info.memory }),
};

addEventListener('pagehide', e => {
  if (e.persisted) return;
  closed = true;
  renderer.setAnimationLoop(null);
  disconnectLive?.();
  radar.dispose();
  sound.dispose();
  builder.dispose();
  zones?.dispose();
  picker.dispose();
  world?.dispose();
  orbit.dispose();
  lighting.dispose();
  renderer.dispose();
  clearTimeout(messageTimer);
  localUrls.forEach(url => URL.revokeObjectURL(url));
});

const shared = decodeBlueprintFromHash(location.hash || params.get('bp') || '');
const preset = findPreset(params.get('preset'));
const requestedWeatherParam = params.get('weather');
const initialTimeParam = params.get('time');
const initialWeatherKind = WORLD_WEATHERS_KIND.includes(requestedWeatherParam) ? requestedWeatherParam : undefined;
const initialWeatherPreset = requestedWeatherParam && !initialWeatherKind ? requestedWeatherParam : undefined;

await generate(
  shared ??
    preset?.blueprint ?? {
      baseLayout: params.get('baseLayout') || 'generated',
      seed: Number(params.get('seed') || 42),
      theme: params.get('theme') || DEFAULT_TOWN_THEME,
      scale: params.get('scale') || 'crossroads',
      timeOfDay: WORLD_TIMES.includes(initialTimeParam) ? initialTimeParam : undefined,
      weather: initialWeatherKind,
      weatherPreset: initialWeatherPreset,
    },
  { cameraMode: preset ? 'preset' : 'overview' },
);
if (catalog.warnings.length) notify(catalog.warnings.join(' · '));

controller.subscribe(receipt => { if (receipt.source === 'live') launch(() => renderReceipt(receipt)); });
disconnectLive = await connectStudioLive(controller, notify).catch(error => { notify(error.message); });
