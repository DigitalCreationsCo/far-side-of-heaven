// FreeBlock Day 8 (v0.3.8) — Street Coffee Heist Chaos, 45-Deg God View & Tabloid Recap, Drivable Coupe & Traffic AI, Street Interactions, Rapier3D Walking & Ghost Mode, Auto-Nav, 4-Axis Lighting, Street Slots & Inspector.
// Reuses standalone zero-UI-coupling modules: god-director, town-cast, coffee-props, town-sfx, mercer-vehicle, player-vehicle, street-traffic, actions, walking, open-doors, collider-bvh, ghost-mode, world-scanner, walk-grid, AtmosphereController & StreetSlotLoader.
import { createTownHud } from './town-hud.js';
import { createTownCast } from '../client/director/town-cast.js';
import { createGodDirector, SKILLS } from '../client/director/god-director.js';
import { createTownSfx } from '../client/audio/town-sfx.js';
import {
  AgXToneMapping,
  AdditiveBlending,
  Box3,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CurvePath,
  CylinderGeometry,
  DoubleSide,
  EdgesGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  LineBasicMaterial,
  LineCurve3,
  LineSegments,
  Matrix3,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Quaternion,
  Raycaster,
  REVISION,
  RingGeometry,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  Triangle,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import {
  MeshPhysicalNodeMaterial,
  MeshStandardNodeMaterial,
  WebGPURenderer,
} from 'three/webgpu';
import { normalView, positionView, texture, uv, vec2 } from 'three/tsl';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { cityStreetSigns } from '../client/world/street-signs.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { disposeModelAssets } from '../client/world/dispose-assets.js';
import { StreetSlotLoader, computeObjectBounds } from '../client/world/slot-loader.js';
import { EASTER_EGG_CATALOG } from '../client/world/procedural-easter-eggs.js';
import { AtmosphereController, ATMOSPHERE_PRESETS } from '../client/world/atmosphere-controller.js';
import { scanWorld } from '../client/world/world-scanner.js';
import { createWalkGrid } from '../client/world/walk-grid.js';
import { LocomotionMixer, loadStreetMocap } from '../client/npc/locomotion-mixer.js';
import { createNpcNavigator } from '../client/npc/npc-navigator.js';
import { openModuleDoors } from '../client/world/mercer/open-doors.js';
import { createWalking, navigationSurface } from '../client/world/mercer/walking.js';
import { createGhostModeController } from '../client/world/ghost-mode.js';
import { colliderProxy } from '../client/world/collider-bvh.js';
import mercerManifest from '../client/world/mercer/ciw.world.json' with { type: 'json' };
import { createActions, registerWorldFixture } from '../client/world/mercer/actions.js';
import { createFixtureMarkers, createNewsstand } from '../client/world/fixture-markers.js';
import { observeRoomInteractions } from '../client/director/room-interactions.js';
import { mercerVehicle } from '../client/world/mercer-vehicle.js';
import { createDriveCamera } from '../client/world/drive-camera.js';
import { createPlayerVehicle } from '../client/world/player-vehicle.js';
import { createStreetTraffic } from '../client/world/street-traffic.js';
import slotsManifest from '../client/world/mercer/assets/street-slots.json' with { type: 'json' };

const MODULE_CATALOG = {
  mod_base_street: {
    id: 'mod_base_street',
    file: 'mod_base_street.glb',
    url: './worlds/assets/mercer/mod_base_street.glb',
    bytes: 8209300,
    camera: { pos: [-0.2, 5.4, 15.5], target: [0, 2.4, -12.0], fov: 46 },
  },
  mod_convenience_store: {
    id: 'mod_convenience_store',
    file: 'mod_convenience_store.glb',
    url: './worlds/assets/mercer/mod_convenience_store.glb',
    bytes: 3469300,
    camera: { pos: [4.6, 2.5, 5.6], target: [0, 1.5, -2.6], fov: 46 },
  },
  mod_bank_lobby: {
    id: 'mod_bank_lobby',
    file: 'mod_bank_lobby.glb',
    url: './worlds/assets/mercer/mod_bank_lobby.glb',
    bytes: 2209456,
    camera: { pos: [5.4, 3.1, 7.2], target: [0, 2.1, -3.6], fov: 46 },
  },
  mod_afterglow_bar: {
    id: 'mod_afterglow_bar',
    file: 'mod_afterglow_bar.glb',
    url: './worlds/assets/mercer/mod_afterglow_bar.glb',
    bytes: 3547152,
    camera: { pos: [-4.8, 2.5, 6.2], target: [0, 1.6, -2.8], fov: 46 },
  },
  all_district: {
    id: 'all_district',
    file: '4 × MIT GLBs (Assembled District)',
    url: null,
    bytes: 17435208,
    camera: { pos: [-0.15, 2.05, 10.6], target: [0, 2.4, -22.0], fov: 46 },
  },
};

const SLOT_LABELS = {
  slot_convenience_store: { en: 'Slot 1', zh: '槽位 1', shortEn: 'SLOT 1' },
  slot_bank_lobby: { en: 'Slot 2', zh: '槽位 2', shortEn: 'SLOT 2' },
  slot_afterglow_bar: { en: 'Slot 3', zh: '槽位 3', shortEn: 'SLOT 3' },
};

const LIGHTING_HERO_CAMERA = {
  pos: [-0.15, 1.92, 8.75],
  target: [0.0, 2.55, -24.0],
  fov: 49,
};

const AUTONAV_WALK_BOUNDS = { minX: -18, maxX: 18, minZ: -34, maxZ: 10 };
const AUTONAV_CELL_SIZE = 0.45;
const AUTONAV_NPC_MODEL_URL = './worlds/assets/mercer/npc/office.glb';
const AUTONAV_NPC_MOCAP_URL = './worlds/assets/mercer/npc/street-mocap.glb';

// Natural eye-level encounter on sunny FreeBlock Street outside 24/7 Store with First Reserve Bank down the block.
const AUTONAV_ENCOUNTER = {
  npcPos: { x: -6.9, y: 0, z: -2.6 },
  npcYaw: 0.34,
  camera: { pos: [-5.75, 1.52, 0.35], target: [-6.9, 1.24, -2.6], fov: 44 },
  cameraPortrait: { pos: [-5.45, 1.54, 0.95], target: [-6.9, 1.18, -2.6], fov: 50 },
};

const AUTONAV_CAMERAS = {
  aerial: { pos: [0.8, 17.8, 22.5], target: [0.0, 2.0, -14.2], fov: 46 },
  shops: { pos: [5.6, 7.2, -5.2], target: [-10.8, 1.3, -7.4], fov: 48 },
  street: { pos: [-5.75, 1.52, 0.35], target: [-6.9, 1.24, -2.6], fov: 44 },
};

const AUTONAV_ROUTES = {
  cross_street: {
    from: { x: -6.4, y: 0, z: -2.4 },
    to: { x: 11.2, y: 0, z: -2.8 },
  },
  store_to_bank: {
    from: { x: -11.2, y: 0, z: -2.5 },
    to: { x: -11.6, y: 0, z: -12.0 },
  },
  overpass_run: {
    from: { x: -6.4, y: 0, z: 5.5 },
    to: { x: 6.4, y: 0, z: -29.0 },
  },
};

const AUTONAV_DESTINATIONS = {
  store: {
    id: 'store',
    labelKey: 'guide_store',
    point: { x: -11.2, y: 0, z: -2.5 },
    fallbackStart: { x: -6.2, y: 0, z: -8.6 },
  },
  bank: {
    id: 'bank',
    labelKey: 'guide_bank',
    point: { x: -11.6, y: 0, z: -12.0 },
    fallbackStart: { x: -11.2, y: 0, z: -2.5 },
  },
  bar: {
    id: 'bar',
    labelKey: 'guide_bar',
    point: { x: 11.2, y: 0, z: -2.8 },
    fallbackStart: { x: -6.4, y: 0, z: -2.4 },
  },
  overpass: {
    id: 'overpass',
    labelKey: 'guide_overpass',
    point: { x: 6.4, y: 0, z: -29.0 },
    fallbackStart: { x: -6.4, y: 0, z: 3.0 },
  },
};

const XRAY_DIM_BG = new Color('#070d19');
const XRAY_DIM_FOG = new Color('#070d19');

const SLOT_CAMERAS = {
  overview: { pos: [1.4, 7.2, 18.8], target: [0.6, 2.5, -8.2], fov: 46 },
  slot_convenience_store: { pos: [3.2, 2.6, 2.6], target: [-10.2, 1.85, -2.5], fov: 44 },
  slot_bank_lobby: { pos: [4.8, 3.2, -5.2], target: [-10.6, 2.5, -12.0], fov: 45 },
  slot_afterglow_bar: { pos: [-3.4, 2.6, 2.8], target: [10.4, 1.85, -2.75], fov: 44 },
};

const SLOT_PRESETS = [
  { id: 'empty', type: 'empty', labelEn: 'Empty (Hologram)', labelZh: '空槽位（全息框）' },
  { id: 'mod_convenience_store', type: 'glb', url: MODULE_CATALOG.mod_convenience_store.url, labelEn: '24/7 Store', labelZh: '24/7 Store' },
  { id: 'mod_bank_lobby', type: 'glb', url: MODULE_CATALOG.mod_bank_lobby.url, labelEn: 'Bank Lobby', labelZh: 'Bank Lobby' },
  { id: 'mod_afterglow_bar', type: 'glb', url: MODULE_CATALOG.mod_afterglow_bar.url, labelEn: 'Afterglow Bar', labelZh: 'Afterglow Bar' },
  { id: 'egg_cyber_cube', type: 'egg', labelEn: EASTER_EGG_CATALOG.egg_cyber_cube.labelEn, labelZh: EASTER_EGG_CATALOG.egg_cyber_cube.labelZh },
  { id: 'egg_vending_hub', type: 'egg', labelEn: EASTER_EGG_CATALOG.egg_vending_hub.labelEn, labelZh: EASTER_EGG_CATALOG.egg_vending_hub.labelZh },
];

const I18N = {
  en: {
    fixtures: 'Street interactions (14)', fixture_go: 'Visit & interact', interact_tour: 'Interact Tour',
    mode_walk: 'Walk & Play',
    mode_autonav: 'Auto-Nav',
    mode_lighting: 'Lighting',
    mode_slots: 'Slots',
    mode_inspector: 'Inspector',
    walk_title: 'Walk & Play',
    walk_enter_ghost: 'Ghost Mode (G)',
    walk_exit_ghost: 'Exit Ghost (G)',
    walk_controls_hint: 'WASD move · Drag look · G ghost · E/Q rise/drop',
    walk_metric_mode: 'Sub-Mode',
    walk_metric_floor: 'Floor Y',
    walk_metric_collision: 'Collision',
    walk_metric_speed: 'Speed',
    walk_sub_walk: 'Walk',
    walk_sub_drive: 'Drive',
    walk_sub_ghost: 'Ghost',
    drive_enter: 'Drive Coupe (E)',
    drive_exit: 'Exit Coupe (E)',
    drive_lights: 'Headlights (L)',
    drive_lights_on: 'Lights On (L)',
    drive_horn: 'Horn (H)',
    drive_prompt_board: '[E] Drive Crimson Coupe',
    drive_prompt_controls: 'WASD Drive · Space Brake · L Lights · H Horn · E Exit',
    toast_drive_enter: 'Driving Crimson Coupe — WASD · Space brake · L lights · H horn · E exit',
    toast_drive_exit: 'Exited coupe — back on foot',
    toast_drive_speed: 'Brake before getting out',
    toast_drive_door: 'No room by the doors',
    toast_drive_lights_on: 'Headlights ON',
    toast_drive_lights_off: 'Headlights OFF',
    toast_drive_horn: 'Honk! Dual-tone horn sounded',
    walk_col_clear: 'Clear',
    walk_col_blocked: 'Wall Blocked',
    walk_col_noclip: 'No-Clip',
    walk_ghost_tiers_label: 'Ghost Speed Tiers ([ / ])',
    ghost_tier_slow: 'Slow 3.5',
    ghost_tier_cruise: 'Cruise 8.5',
    ghost_tier_fast: 'Fast 18.0',
    walk_tours_label: 'One-Click Tours',
    tour_curb_walk: 'Curb Walk',
    tour_ghost_fly: 'Ghost Flight',
    walk_overlay_label: 'Physics Overlay',
    walk_nav_surface: 'Nav Surface',
    npc_pick_dest: 'Where to? Pick a spot and follow me.',
    toast_ghost_on: 'Ghost Mode ON — clip through walls & fly (E/Q rise/drop)',
    toast_ghost_off: 'Walk Mode — Rapier3D physics & curb step active',
    toast_ghost_safe_land: 'Returned safely to nearest walkable ground',
    toast_walk_reset: 'Reset to street curb spawn',
    toast_walk_tour_curb: 'Tour: stepping over 16 cm curb & entering First Reserve Bank',
    toast_walk_tour_ghost: 'Tour: Ghost Mode wall-clip ascent & overpass overview',
    autonav_title: 'Auto-Nav',
    rescan_scene: 'Rescan Scene',
    click_to_route_hint: 'Click any walkable floor to walk there, or ask the local guide',
    nav_floors: 'Floors',
    nav_zones: 'Zones',
    nav_cells: 'Walk Cells',
    nav_waypoints: 'A* Waypoints',
    nav_scan_ms: 'Scan ms',
    nav_guide_label: 'Guide Me',
    guide_store: '24/7 Store',
    guide_bank: 'Bank Lobby',
    guide_bar: 'Afterglow Bar',
    guide_overpass: 'Overpass',
    follow_guide: 'Follow Guide Cam',
    nav_routes_label: 'Demo A* Routes',
    route_cross: 'Cross Street',
    route_bank: 'Store → Bank',
    route_overpass: 'Overpass Run',
    nav_layers_label: 'Navigation Overlays',
    layer_grid: 'Walk Grid',
    layer_zones: 'Zones & Obstacles',
    layer_path: 'A* Path',
    layer_xray: 'X-Ray Dim',
    nav_cameras_label: 'Camera Angles',
    cam_aerial: 'Aerial',
    cam_shops: 'Shops',
    cam_street: 'Street',
    npc_speaker: 'Alex · Local Guide',
    npc_offer_bank: 'Heading to First Reserve Bank? I\'ll take you there.',
    npc_offer_store: 'Looking for the 24/7 Store? Follow me.',
    npc_offer_bar: 'Want to check out Afterglow Bar? I\'ll walk you over.',
    npc_offer_overpass: 'Heading up to the Overpass? I\'ll lead the way.',
    npc_arrived_bank: 'Here we are — First Reserve Bank.',
    npc_arrived_store: 'Here we are — the 24/7 Store.',
    npc_arrived_bar: 'Here we are — Afterglow Bar.',
    npc_arrived_overpass: 'Here we are — Street Overpass.',
    npc_yes: 'Yes, take me there',
    npc_no: 'Not now',
    npc_explore_anywhere: 'Click Anywhere (Aerial)',
    npc_stay_here: 'Stay here',
    toast_click_anywhere: 'Click any floor, sidewalk, or shop interior — Alex will walk there',
    toast_rescanned: 'Rescanned scene & rebuilt A* walk grid',
    toast_route_ok: 'Pathfinding live',
    toast_route_blocked: 'Target is blocked — pick a walkable floor cell',
    toast_guide_leading: 'Alex is leading you to',
    toast_guide_arrived: 'Arrived at destination',
    lighting_title: 'Lighting',
    drag_light_on: 'Drag Canvas to Adjust',
    drag_light_off: 'Orbit Camera Mode',
    lmode_day: 'Day',
    lmode_night: 'Night',
    lmode_lights: 'Lights',
    lmode_weather: 'Weather',
    presets_label: 'Atmosphere Presets',
    preset_overcast: 'Overcast',
    preset_sunny: 'Sunny Day',
    preset_moon: 'Full Moon',
    preset_neon: 'Neon Blaze',
    preset_snow: 'Winter Snow',
    param_day: 'Daylight',
    param_night: 'Night Sky',
    param_lights: 'Lights',
    param_weather: 'Weather',
    play_demo: 'Auto Sweep',
    share_look: 'Share URL',
    export_recipe: 'Export JSON',
    import_recipe: 'Import JSON',
    toast_recipe_exported: 'Exported lighting-recipe.json',
    toast_recipe_imported: 'Loaded lighting recipe',
    toast_recipe_invalid: 'Invalid lighting recipe JSON',
    toast_link_copied: 'Copied shareable playground URL',
    workbench_title: 'Street Slots',
    open_workbench: 'Slots',
    adjust_slot: 'Adjust',
    size: 'Size',
    triangles: 'Triangles',
    meshes: 'Meshes',
    materials: 'Materials',
    mod_street: 'Base Street',
    mod_store: '24/7 Store',
    mod_bank: 'Bank Lobby',
    mod_bar: 'Afterglow Bar',
    mod_all: 'Full District',
    shade_lit: 'Textured',
    shade_clay: 'Clay',
    shade_wire: 'Wireframe',
    roam: 'Roam',
    turntable: 'Turntable',
    reset_cam: 'Reset',
    loading: 'Loading 3D module…',
    overview_cam: 'Overview',
    cube_assemble: '3D Cube Assemble',
    empty_all: 'Empty',
    snap_all: 'Snap',
    shuffle: 'Shuffle',
    export_json: 'Export',
    auto_fit: 'Auto-Fit',
    rotate_90: 'Rotate 90°',
    tweak_rot: 'Angle',
    tweak_x: 'Offset X',
    tweak_z: 'Offset Z',
    tweak_scale: 'Scale',
    drop_title: 'Drop .glb to snap into selected slot',
    upload_glb: 'Upload .glb',
    empty_badge: 'Empty',
    egg_cube_short: 'Cyber Cube',
    egg_vend_short: 'Vending',
    toast_exported: 'Exported street-slots.json',
    toast_fitted: 'Auto-fitted to slot bounds',
    toast_invalid_file: 'Please drop a .glb or .gltf file',
  },
  zh: {
    fixtures: '街区互动（14）', fixture_go: '前往并互动', interact_tour: '街区互动巡演',
    mode_walk: '漫步与互动',
    mode_autonav: '自动寻路',
    mode_lighting: '光影',
    mode_slots: '槽位',
    mode_inspector: '检视',
    walk_title: '漫步与互动',
    walk_enter_ghost: '开启幽灵穿墙 (G)',
    walk_exit_ghost: '退出幽灵落地 (G)',
    walk_controls_hint: 'WASD 移动 · 拖拽视角 · G 幽灵 · E/Q 升降',
    walk_metric_mode: '当前模式',
    walk_metric_floor: '地面高度',
    walk_metric_collision: '碰撞状态',
    walk_metric_speed: '当前速度',
    walk_sub_walk: '物理行走',
    walk_sub_drive: '驾驶跑车',
    walk_sub_ghost: '幽灵穿墙',
    drive_enter: '上车驾驶 (E)',
    drive_exit: '下车步行 (E)',
    drive_lights: '车灯 (L)',
    drive_lights_on: '大灯已开 (L)',
    drive_horn: '鸣笛 (H)',
    drive_prompt_board: '[E] 驾驶红跑车',
    drive_prompt_controls: 'WASD 驾驶 · Space 刹车 · L 大灯 · H 鸣笛 · E 下车',
    toast_drive_enter: '已上车 — WASD 驾驶 · Space 刹车 · L 车灯 · H 鸣笛 · E 下车',
    toast_drive_exit: '已下车，切回物理步行',
    toast_drive_speed: '请先踩刹车再下车',
    toast_drive_door: '车门旁没有安全空位',
    toast_drive_lights_on: '已开启跑车大灯',
    toast_drive_lights_off: '已关闭跑车大灯',
    toast_drive_horn: '滴滴！双音喇叭已鸣响',
    walk_col_clear: '畅通',
    walk_col_blocked: '墙体拦截',
    walk_col_noclip: '穿墙自由飞',
    walk_ghost_tiers_label: '幽灵速度档位 ([ / ])',
    ghost_tier_slow: '慢速 3.5',
    ghost_tier_cruise: '巡航 8.5',
    ghost_tier_fast: '高速 18.0',
    walk_tours_label: '一键自动巡演',
    tour_curb_walk: '跨牙子进店',
    tour_ghost_fly: '幽灵升空',
    walk_overlay_label: '物理可视化叠层',
    walk_nav_surface: '可行走面',
    npc_pick_dest: '想去哪儿？选个地方我带你走。',
    toast_ghost_on: '已开启幽灵模式 — 可穿墙自由飞（E/Q 升降）',
    toast_ghost_off: '已切回物理行走 — Rapier3D 碰撞与跨牙子生效',
    toast_ghost_safe_land: '已自动安全落回最近可行走地面',
    toast_walk_reset: '已回到街边马路牙子出生点',
    toast_walk_tour_curb: '巡演：跨越 16 cm 马路牙子并走入Bank Lobby',
    toast_walk_tour_ghost: '巡演：幽灵模式穿墙升空掠过高架桥',
    autonav_title: '自动寻路',
    rescan_scene: '一键重新扫描',
    click_to_route_hint: '点击任意地面让向导走过去，或让街区向导直接带路',
    nav_floors: '地面网格',
    nav_zones: '识别区域',
    nav_cells: '可行走格',
    nav_waypoints: 'A* 路点',
    nav_scan_ms: '扫描耗时',
    nav_guide_label: '带我去（向导带路）',
    guide_store: '24/7 Store',
    guide_bank: 'Bank Lobby',
    guide_bar: 'Afterglow Bar',
    guide_overpass: '高架桥',
    follow_guide: '跟随向导镜头',
    nav_routes_label: '演示寻路路线',
    route_cross: '跨街寻路',
    route_bank: '便利店→银行',
    route_overpass: '北行高架桥',
    nav_layers_label: '寻路可视化叠层',
    layer_grid: '寻路网格',
    layer_zones: '区域与障碍',
    layer_path: 'A* 路径',
    layer_xray: '透视压暗',
    nav_cameras_label: '观察机位',
    cam_aerial: '全景俯拍',
    cam_shops: '店铺门洞',
    cam_street: '街头对话',
    npc_speaker: '江远 · 街区向导',
    npc_offer_bank: '要去Bank Lobby吗？我带你过去。',
    npc_offer_store: '要找 24/7 Store吗？跟我来。',
    npc_offer_bar: '想去Afterglow Bar看看吗？我带你过去。',
    npc_offer_overpass: '要去高架桥那边吗？我带路。',
    npc_arrived_bank: '到了，这就是Bank Lobby。',
    npc_arrived_store: '到了，24/7 Store就在这儿。',
    npc_arrived_bar: '到了，Afterglow Bar就在眼前。',
    npc_arrived_overpass: '到了，前面就是高架桥。',
    npc_yes: '好的，带我去',
    npc_no: '先不用',
    npc_explore_anywhere: '点选任意地点（全景）',
    npc_stay_here: '留在这里',
    toast_click_anywhere: '现在点击任意地面、人行道或店铺室内，江远都会自动寻路走过去',
    toast_rescanned: '已重新扫描场景并重建 A* 行走网格',
    toast_route_ok: '已实时重新规划 A* 绕障路线',
    toast_route_blocked: '该位置存在障碍或不可行走，请点击可行走地面',
    toast_guide_leading: '江远正带你前往',
    toast_guide_arrived: '已到达目的地',
    lighting_title: '实时光影',
    drag_light_on: '拖动画面调节',
    drag_light_off: '相机旋转模式',
    lmode_day: '白天',
    lmode_night: '夜晚',
    lmode_lights: '灯光',
    lmode_weather: '雨雪',
    presets_label: '氛围预设',
    preset_overcast: '阴天昼景',
    preset_sunny: '晴朗正午',
    preset_moon: '皎洁明月',
    preset_neon: '霓虹闪烁',
    preset_snow: '漫天大雪',
    param_day: '白天明暗',
    param_night: '夜晚明暗',
    param_lights: '夜景灯光',
    param_weather: '雨雪天气',
    play_demo: '自动演示',
    share_look: '分享链接',
    export_recipe: '导出配方',
    import_recipe: '导入配方',
    toast_recipe_exported: '已导出 lighting-recipe.json',
    toast_recipe_imported: '已载入自定义光影配方',
    toast_recipe_invalid: '配方 JSON 格式无效',
    toast_link_copied: '已复制当前场景分享链接',
    workbench_title: '街区槽位',
    open_workbench: '槽位',
    adjust_slot: '微调',
    size: '体积',
    triangles: '三角面',
    meshes: '网格数',
    materials: '材质数',
    mod_street: '主街底盘',
    mod_store: '24/7 Store',
    mod_bank: 'Bank Lobby',
    mod_bar: 'Afterglow Bar',
    mod_all: '整街漫游',
    shade_lit: '实体贴图',
    shade_clay: '灰白模',
    shade_wire: '线框拓扑',
    roam: '漫游',
    turntable: '环绕',
    reset_cam: '重置',
    loading: '正在加载 3D 模块…',
    overview_cam: '全景',
    cube_assemble: '3D 魔方旋转拼装',
    empty_all: '清空',
    snap_all: '还原',
    shuffle: '混搭',
    export_json: '导出',
    auto_fit: '自动贴合',
    rotate_90: '旋转 90°',
    tweak_rot: '角度',
    tweak_x: '左右 X',
    tweak_z: '前后 Z',
    tweak_scale: '缩放',
    drop_title: '松开鼠标即可自动对齐装入当前槽位',
    upload_glb: '导入 .glb',
    empty_badge: '空',
    egg_cube_short: '赛博魔方',
    egg_vend_short: '贩卖机',
    toast_exported: '已导出 street-slots.json',
    toast_fitted: '已按槽位尺寸自动居中贴地对齐',
    toast_invalid_file: '请拖入 .glb 或 .gltf 模型文件',
  },
};

const params = new URLSearchParams(location.search);
if (params.get('hud') === '0' || params.get('capture') === '1') {
  document.body.dataset.clean = '1';
}

const MODULE_INTERIOR_LIGHTS = {
  mod_convenience_store: [
    [[-1.65, 2.75, -2.2], 0xfff1dc, 10.5, 19],
    [[1.65, 2.75, -4.6], 0xebf5ff, 10.5, 21],
    [[-1.3, 2.45, -5.5], 0xffd084, 6.8, 11],
  ],
  mod_bank_lobby: [
    [[0, 3.8, -4.4], 0xffd494, 15.0, 25],
    [[-2.6, 2.9, -6.7], 0xffd286, 8.8, 19],
    [[2.6, 2.9, -6.7], 0xffd286, 8.8, 19],
  ],
  mod_afterglow_bar: [
    [[-2.0, 2.35, -4.5], 0xffa642, 9.5, 13],
    [[1.85, 2.2, -6.4], 0xff9436, 8.0, 11],
    [[-1.7, 2.7, -6.8], 0xff2e93, 8.5, 10],
    [[0.0, 2.6, -2.4], 0xffbc7d, 5.5, 10],
  ],
};

// Doorway opening is imported from ../client/world/mercer/open-doors.js (single source of truth).

function upgradeWebGpuNormalMaterial(source, useDerivativeNormals) {
  if (!useDerivativeNormals || !source.normalMap) return source;
  const material = source.isMeshPhysicalMaterial
    ? new MeshPhysicalNodeMaterial()
    : new MeshStandardNodeMaterial();
  const proto = source.isMeshPhysicalMaterial ? MeshPhysicalMaterial : MeshStandardMaterial;
  proto.prototype.copy.call(material, source);
  const normal = normalView;
  const coords = uv(source.normalMap.channel);
  const dx = positionView.dFdx();
  const dy = positionView.dFdy();
  const ux = coords.dFdx();
  const uy = coords.dFdy();
  const edgeX = dy.cross(normal);
  const edgeY = normal.cross(dx);
  const tangent = edgeX.mul(ux.x).add(edgeY.mul(uy.x));
  const bitangent = edgeX.mul(ux.y).add(edgeY.mul(uy.y));
  const length = tangent.dot(tangent).max(bitangent.dot(bitangent)).max(1e-12).inverseSqrt();
  const sample = texture(source.normalMap).rgb.mul(2).sub(1);
  const strength = vec2(source.normalScale.x, source.normalScale.y);
  const detail = tangent.mul(sample.x.mul(strength.x)).add(bitangent.mul(sample.y.mul(strength.y)));
  material.normalNode = normal.mul(sample.z.max(0.1)).add(detail.mul(length)).normalize();
  return material;
}

async function initRenderer(initialCanvas, forceWebGL) {
  const boot = (canvas, fallback) => new WebGPURenderer({
    canvas, forceWebGL: fallback, alpha: false, antialias: true, powerPreference: 'high-performance',
  });
  let canvas = initialCanvas;
  if (!forceWebGL && navigator.gpu) {
    const candidate = boot(canvas, false);
    const ready = candidate.init();
    let timer;
    try {
      await Promise.race([ready, new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('WebGPU init timeout')), 3000);
      })]);
      if (candidate.backend.isWebGPUBackend) return { canvas, renderer: candidate, backend: 'WebGPU' };
    } catch {
      // Fall back to WebGL2 cleanly on a fresh canvas clone.
    } finally {
      clearTimeout(timer);
    }
    ready.then(() => candidate.dispose(), () => {});
    const cloned = canvas.cloneNode(false);
    canvas.replaceWith(cloned);
    canvas = cloned;
  }
  const renderer = boot(canvas, true);
  await renderer.init();
  return { canvas, renderer, backend: 'WebGL2' };
}

function measureModelStats(root) {
  let triangles = 0;
  let meshes = 0;
  const materials = new Set();
  root.traverse(node => {
    if (!node.isMesh || !node.visible || node.userData.__ignoreStats) return;
    meshes++;
    const geom = node.geometry;
    if (geom?.index) triangles += geom.index.count / 3;
    else if (geom?.attributes?.position) triangles += geom.attributes.position.count / 3;
    for (const mat of [].concat(node.material || [])) materials.add(mat);
  });
  return { triangles: Math.round(triangles), meshes, materials: materials.size };
}

// Build a crisp glowing cyan holographic wireframe + corner brackets + dimension sign for an empty slot.
function buildSlotHologram(spec) {
  const { width, depth, height } = spec.dimensions;
  const group = new Group();
  group.name = `hologram_${spec.id}`;
  group.userData.__ignoreStats = true;

  const markIgnore = obj => {
    obj.userData.__ignoreStats = true;
    return obj;
  };

  // Semi-transparent holographic volume shell.
  const shellGeo = new BoxGeometry(width - 0.06, height - 0.06, depth - 0.06);
  const shellMat = new MeshBasicMaterial({
    color: 0x22f3e6,
    transparent: true,
    opacity: 0.11,
    side: DoubleSide,
    depthWrite: false,
  });
  const shell = markIgnore(new Mesh(shellGeo, shellMat));
  shell.position.set(0, height / 2, -depth / 2);
  group.add(shell);

  // Crisp glowing wireframe edges + thicker 3D edge beams so 1080p renders look sharp on Metal/WebGPU.
  const lineMat = new LineBasicMaterial({ color: 0x5ffcf2, transparent: true, opacity: 0.85 });
  const edges = markIgnore(new LineSegments(new EdgesGeometry(shellGeo), lineMat));
  edges.position.copy(shell.position);
  group.add(edges);

  const beamMat = new MeshBasicMaterial({
    color: 0x4bf8ec,
    transparent: true,
    opacity: 0.88,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const hw = width / 2 - 0.04;
  const hh = height - 0.04;
  const hd = depth - 0.04;
  const beamT = 0.045;

  // Front face & perimeter glowing rails.
  const railW = new BoxGeometry(width - 0.06, beamT, beamT);
  for (const [y, z] of [[0.03, -0.04], [hh, -0.04], [0.03, -hd], [hh, -hd]]) {
    const m = markIgnore(new Mesh(railW, beamMat));
    m.position.set(0, y, z);
    group.add(m);
  }
  const railH = new BoxGeometry(beamT, height - 0.06, beamT);
  for (const [x, z] of [[-hw, -0.04], [hw, -0.04], [-hw, -hd], [hw, -hd]]) {
    const m = markIgnore(new Mesh(railH, beamMat));
    m.position.set(x, height / 2, z);
    group.add(m);
  }
  const railD = new BoxGeometry(beamT, beamT, depth - 0.06);
  for (const [x, y] of [[-hw, 0.03], [hw, 0.03], [-hw, hh], [hw, hh]]) {
    const m = markIgnore(new Mesh(railD, beamMat));
    m.position.set(x, y, -depth / 2);
    group.add(m);
  }

  // 8 bright highlight corner L-brackets.
  const bracketMat = new MeshBasicMaterial({
    color: 0xb8fffb,
    transparent: true,
    opacity: 0.96,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const bLen = Math.min(0.75, width * 0.11, height * 0.22);
  const bThick = 0.095;
  const bxGeo = new BoxGeometry(bLen, bThick, bThick);
  const byGeo = new BoxGeometry(bThick, bLen, bThick);
  const bzGeo = new BoxGeometry(bThick, bThick, bLen);

  for (const sx of [-1, 1]) {
    for (const sy of [0, 1]) {
      for (const sz of [0, 1]) {
        const cx = sx * hw;
        const cy = sy === 0 ? 0.05 : hh;
        const cz = sz === 0 ? -0.05 : -hd;
        const dirY = sy === 0 ? 1 : -1;
        const dirZ = sz === 0 ? -1 : 1;

        const mx = markIgnore(new Mesh(bxGeo, bracketMat));
        mx.position.set(cx - sx * (bLen / 2), cy, cz);
        group.add(mx);

        const my = markIgnore(new Mesh(byGeo, bracketMat));
        my.position.set(cx, cy + dirY * (bLen / 2), cz);
        group.add(my);

        const mz = markIgnore(new Mesh(bzGeo, bracketMat));
        mz.position.set(cx, cy, cz + dirZ * (bLen / 2));
        group.add(mz);
      }
    }
  }

  // Glowing floor grid pad inside the slot.
  const padGeo = new PlaneGeometry(width - 0.24, depth - 0.24);
  const padMat = new MeshBasicMaterial({
    color: 0x26f5e6,
    transparent: true,
    opacity: 0.16,
    side: DoubleSide,
    depthWrite: false,
  });
  const pad = markIgnore(new Mesh(padGeo, padMat));
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(0, 0.035, -depth / 2);
  group.add(pad);

  // Floating holographic dimension label facing street (+Z).
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(7, 16, 26, 0.78)';
    ctx.fillRect(10, 10, 748, 236);
    ctx.strokeStyle = '#49f8eb';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 748, 236);

    const shortLabel = SLOT_LABELS[spec.id]?.shortEn || spec.id.toUpperCase();
    ctx.font = '800 50px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#dffffc';
    ctx.fillText(shortLabel, 384, 86);

    ctx.font = '700 44px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = '#49f8eb';
    ctx.fillText(`${width.toFixed(1)} × ${depth.toFixed(1)} × ${height.toFixed(1)}m`, 384, 168);
  }
  const badgeTex = new CanvasTexture(canvas);
  badgeTex.colorSpace = SRGBColorSpace;
  const badgeW = Math.min(width * 0.62, 4.6);
  const badgeH = badgeW / 3;
  const badgeMat = new MeshBasicMaterial({
    map: badgeTex,
    transparent: true,
    opacity: 0.94,
    side: DoubleSide,
    depthWrite: false,
  });
  const badge = markIgnore(new Mesh(new PlaneGeometry(badgeW, badgeH), badgeMat));
  badge.position.set(0, Math.min(height * 0.56, 2.35), -0.14);
  group.add(badge);

  // Soft cyan hologram spill light when slot is open.
  const holoLight = new PointLight(0x2ef2e8, 5.5, 11, 1.8);
  holoLight.position.set(0, height * 0.5, -depth * 0.35);
  group.add(holoLight);

  group.userData.updatePulse = (elapsed, selected) => {
    const wave = 0.5 + 0.5 * Math.sin(elapsed * 3.1);
    const boost = selected ? 1.32 : 1.0;
    shellMat.opacity = (0.08 + wave * 0.085) * boost;
    beamMat.opacity = Math.min(1, (0.68 + wave * 0.28) * boost);
    padMat.opacity = (0.12 + wave * 0.1) * boost;
    badge.position.y = Math.min(height * 0.56, 2.35) + Math.sin(elapsed * 2.2) * 0.07;
    holoLight.intensity = (4.2 + wave * 3.0) * boost;
  };

  return group;
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// Damped spring overshoot curve for crisp "snap-click" Lego landing feel.
function springLandingY(t) {
  if (t >= 1) return 0;
  if (t < 0.58) {
    const u = t / 0.58;
    return (1 - u * u * u);
  }
  const b = (t - 0.58) / 0.42;
  return Math.abs(Math.sin(b * Math.PI * 1.5)) * 0.13 * (1 - b);
}

async function main() {
  const initialCanvas = document.getElementById('viewport');
  const loadingPanel = document.getElementById('loading-panel');
  const progressEl = document.getElementById('asset-progress');
  const pctEl = document.getElementById('loading-pct');
  const backendPill = document.getElementById('backend-pill');
  const langLabelEl = document.getElementById('lang-label');
  const dockCollapseBtn = document.getElementById('dock-collapse-btn');
  const dockReopenBtn = document.getElementById('dock-reopen-btn');
  const btnToggleAdjust = document.getElementById('btn-toggle-adjust');
  const tweakBody = document.getElementById('tweak-body');
  const btnToggleStats = document.getElementById('btn-toggle-stats');
  const statsDrawer = document.getElementById('stats-drawer');
  let dockCollapsed = false;
  const statFile = document.getElementById('stat-file');
  const statSize = document.getElementById('stat-size');
  const statTris = document.getElementById('stat-tris');
  const statMeshes = document.getElementById('stat-meshes');
  const statMats = document.getElementById('stat-mats');
  const statusEl = document.getElementById('a11y-status');
  const toastEl = document.getElementById('toast');
  const walkWorkbench = document.getElementById('walk-workbench');
  const walkModeBadge = document.getElementById('walk-mode-badge');
  const walkStatMode = document.getElementById('walk-stat-mode');
  const walkStatFloor = document.getElementById('walk-stat-floor');
  const walkStatCollision = document.getElementById('walk-stat-collision');
  const walkStatSpeed = document.getElementById('walk-stat-speed');
  const btnToggleDrive = document.getElementById('btn-toggle-drive');
  const walkDriveActionsEl = document.getElementById('walk-drive-actions');
  const btnCarLights = document.getElementById('btn-car-lights');
  const btnCarHorn = document.getElementById('btn-car-horn');
  const carPrompt = document.getElementById('car-prompt');
  const btnToggleGhost = document.getElementById('btn-toggle-ghost');
  const walkGhostTiersEl = document.getElementById('walk-ghost-tiers');
  const toggleWalkNavSurfaceBtn = document.getElementById('toggle-walk-nav-surface');
  const autoNavWorkbench = document.getElementById('autonav-workbench');
  const autoNavStatusBadge = document.getElementById('autonav-status-badge');
  const navStatFloors = document.getElementById('nav-stat-floors');
  const navStatZones = document.getElementById('nav-stat-zones');
  const navStatCells = document.getElementById('nav-stat-cells');
  const navStatWaypoints = document.getElementById('nav-stat-waypoints');
  const navStatMs = document.getElementById('nav-stat-ms');
  const slotsWorkbench = document.getElementById('slots-workbench');
  const lightingWorkbench = document.getElementById('lighting-workbench');
  const inspectorToolbar = document.getElementById('inspector-toolbar');
  const lightDragReticle = document.getElementById('light-drag-reticle');
  const lightingClockEl = document.getElementById('lighting-clock');
  const btnDragLightToggle = document.getElementById('btn-drag-light-toggle');
  const btnPlayDaycycle = document.getElementById('btn-play-daycycle');
  const sliderDaylight = document.getElementById('slider-daylight');
  const sliderNightlight = document.getElementById('slider-nightlight');
  const sliderNightLights = document.getElementById('slider-night-lights');
  const sliderWeather = document.getElementById('slider-weather');
  const valDaylight = document.getElementById('val-daylight');
  const valNightlight = document.getElementById('val-nightlight');
  const valNightLights = document.getElementById('val-night-lights');
  const valWeather = document.getElementById('val-weather');
  const slotCardsEl = document.getElementById('slot-cards');
  const dropOverlay = document.getElementById('drop-overlay');
  const dropTargetLabel = document.getElementById('drop-target-label');
  const fileInput = document.getElementById('glb-file-input');
  const tweakSlotTitle = document.getElementById('tweak-slot-title');
  const sliderRot = document.getElementById('slider-rot');
  const sliderX = document.getElementById('slider-x');
  const sliderZ = document.getElementById('slider-z');
  const sliderScale = document.getElementById('slider-scale');
  const valRot = document.getElementById('val-rot');
  const valX = document.getElementById('val-x');
  const valZ = document.getElementById('val-z');
  const valScale = document.getElementById('val-scale');

  let currentLang = params.get('lang') === 'zh' ? 'zh' : 'en';
  const requestedMode = params.get('mode');
  const requestedDrive = params.get('drive') === '1';
  const requestedHeadlights = params.get('headlights') === '1';
  const hasLightingParam =
    params.has('preset') || params.has('axis') || params.has('weather') || params.has('lights');
  let appMode = requestedMode === 'inspector' || (!requestedMode && params.has('module'))
    ? 'inspector'
    : requestedMode === 'slots'
      ? 'slots'
      : requestedMode === 'lighting' || (!requestedMode && !requestedDrive && hasLightingParam)
        ? 'lighting'
        : requestedMode === 'autonav' ? 'autonav'
        : requestedMode === 'walk' || params.has('ghost') || params.has('demo') ? 'walk' : 'play';
  const requestedRoute = params.get('route');
  const requestedGhost = params.get('ghost') === '1';
  const requestedWalkDemo = params.get('demo');
  let dragLightEnabled = true;
  let draggingLight = false;
  let playDayCycle = false;

  function t(key) {
    return I18N[currentLang]?.[key] || I18N.en[key] || key;
  }

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2200);
  }

  function getSlotDisplayName(slotId) {
    return SLOT_LABELS[slotId]?.[currentLang] || slotId;
  }

  function getPresetLabel(presetId) {
    const found = SLOT_PRESETS.find(p => p.id === presetId);
    if (!found) return presetId;
    return currentLang === 'zh' ? found.labelZh : found.labelEn;
  }

  const forceWebGL = params.get('backend') === 'webgl2';
  const { canvas, renderer, backend } = await initRenderer(initialCanvas, forceWebGL);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = AgXToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  document.body.dataset.backend = backend;
  if (backendPill) {
    backendPill.textContent = backend;
    backendPill.dataset.gpu = backend;
  }

  const scene = new Scene();
  const atmosphere = new AtmosphereController({
    scene,
    renderer,
    shelters: slotsManifest.dryShelters,
  });
  const sun = atmosphere.sun;
  const skyDome = atmosphere.skyDome;
  const hemi = atmosphere.hemi;
  // Boot state: honor shareable URL params (?preset=, ?axis=, ?weather=, ?lights=, ?day=, ?night=),
  // otherwise launch Day 3 Lighting mode into live glistening rain (ready to drag dry <-> snow)
  // and keep Slots/Inspector crisp in sunny daylight.
  const urlPreset = params.get('preset');
  const urlAxis = params.get('axis');
  if (urlPreset && ATMOSPHERE_PRESETS[urlPreset]) {
    atmosphere.applyPreset(urlPreset);
  } else if (appMode === 'lighting') {
    atmosphere.setParams({
      focusMode: 'weather',
      daylightLevel: 0.96,
      nightlightLevel: 0.85,
      nightLightsLevel: 0.62,
      weatherLevel: 0.46,
    });
  } else {
    atmosphere.applyPreset('sunny_day');
  }
  const urlPatch = {};
  if (urlAxis && ['daylight', 'nightlight', 'night_lights', 'weather'].includes(urlAxis)) urlPatch.focusMode = urlAxis;
  if (params.has('day')) urlPatch.daylightLevel = Number(params.get('day'));
  if (params.has('night')) urlPatch.nightlightLevel = Number(params.get('night'));
  if (params.has('lights')) urlPatch.nightLightsLevel = Number(params.get('lights'));
  if (params.has('weather')) urlPatch.weatherLevel = Number(params.get('weather'));
  if (Object.keys(urlPatch).length > 0) atmosphere.setParams(urlPatch);

  const camera = new PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 380);
  camera.rotation.order = 'YXZ';
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxDistance = 120;

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(cityStreetSigns);
  const useDerivativeNormals = REVISION === '180' && backend === 'WebGPU';
  const clayMat = new MeshStandardMaterial({ color: 0xd9dee6, roughness: 0.85, metalness: 0.05 });
  const wireMat = new MeshBasicMaterial({ color: 0x49d4c3, wireframe: true });

  const TSL_UPGRADED_MATS = new Set([
    'mat_road_asphalt', 'mat_sidewalk_concrete', 'mat_curb_granite',
    'mat_road_marking_white', 'mat_road_marking_yellow', 'mat_tree_foliage',
    'mat_awning_burgundy', 'mat_awning_blue', 'mat_awning_olive', 'mat_awning_green',
    'mat_awning_red', 'mat_awning_stripe', 'mat_hydrant_red', 'mat_usps_blue_hero',
    'mat_cornice_dark', 'mat_cornice_green', 'mat_newspaper_red',
  ]);

  // Shared helper to prepare any loaded/created GLB object for WebGPU lighting & walk-in doors.
  function prepareStreetObject(root, { moduleId, isBaseStreet = false, storeOriginalMats = null }) {
    const applyDerivatives = useDerivativeNormals && isBaseStreet;
    const materialCache = new WeakMap();
    root.traverse(node => {
      if (!node.isMesh) return;
      const mats = [].concat(node.material).map(m => {
        const skipDeriv = TSL_UPGRADED_MATS.has(m?.name);
        if (!materialCache.has(m)) {
          materialCache.set(m, upgradeWebGpuNormalMaterial(m, applyDerivatives && !skipDeriv));
        }
        return materialCache.get(m);
      });
      const resolved = Array.isArray(node.material) ? mats : mats[0];
      node.material = resolved;
      node.castShadow = true;
      node.receiveShadow = true;
    });
    if (moduleId) {
      openModuleDoors(moduleId, root);
      if (!root.userData.__interiorLightsAdded && MODULE_INTERIOR_LIGHTS[moduleId]) {
        for (const [pos, hex, intensity, distance] of MODULE_INTERIOR_LIGHTS[moduleId]) {
          const pt = new PointLight(hex, intensity, distance, 1.7);
          pt.position.fromArray(pos);
          root.add(pt);
        }
        root.userData.__interiorLightsAdded = true;
      }
    }
    if (isBaseStreet) {
      atmosphere.attachStreet(root);
    } else {
      atmosphere.attachModule(root);
    }
    if (storeOriginalMats) {
      root.traverse(node => {
        if (node.isMesh) storeOriginalMats.set(node, node.material);
      });
    }
  }

  // =========================================================================
  // Day 1 Asset Inspector State & Scene Group
  // =========================================================================
  const moduleCache = new Map();
  const originalMats = new Map();
  const inspectorGroup = new Group();
  inspectorGroup.name = 'day1_inspector_group';
  inspectorGroup.visible = false;
  inspectorGroup.userData.ciwNavigationExcluded = true;
  scene.add(inspectorGroup);

  let activeModuleId = 'mod_base_street';
  let activeShade = 'lit';
  let turntable = false;
  let selectModuleToken = 0;

  // =========================================================================
  // Day 2 Lego Street Slots State, Loader, Holograms & Animations
  // =========================================================================
  let slotsInitialized = false;
  let autoNavDirty = true;
  let walkColliderDirty = true;
  let selectedSlotId = 'slot_convenience_store';
  let pendingUploadSlotId = 'slot_convenience_store';

  const slotHolograms = new Map();
  const activeLandingAnims = new Map(); // slotId -> { elapsed, duration, animGroup, pulseFired, anchor, spec }
  const activeExitAnims = []; // { slotId, holder, elapsed, duration, dispose }
  const activePulseRings = []; // { mesh, mat, elapsed, duration, maxScale }

  const slotLoader = new StreetSlotLoader({
    manifest: slotsManifest,
    gltfLoader: loader,
    emptyDisplay: 'hologram',
    onPrepareObject(obj, ctx) {
      prepareStreetObject(obj, {
        moduleId: ctx.moduleId,
        isBaseStreet: ctx.kind === 'base_street',
      });
    },
    onChange() {
      autoNavDirty = true;
      walkColliderDirty = true;
      syncSlotsUI();
      updateSlotsStats();
      sun.shadow.needsUpdate = true;
    },
  });
  const WORLD_CENTER_Z = -11.5;
  const worldPivotGroup = new Group();
  worldPivotGroup.name = 'freeblock_world_pivot';
  worldPivotGroup.position.set(0, 0, WORLD_CENTER_Z);
  slotLoader.rootGroup.position.set(0, 0, -WORLD_CENTER_Z);
  slotLoader.rootGroup.visible = false;
  worldPivotGroup.add(slotLoader.rootGroup);

  // Sleek beveled dark floating plinth sized dynamically once base street loads.
  const dioramaPlinth = new Group();
  dioramaPlinth.name = 'diorama_floating_plinth';
  dioramaPlinth.visible = false;
  dioramaPlinth.userData.__ignoreStats = true;
  dioramaPlinth.userData.ciwNavigationExcluded = true;
  let dioramaPlinthBuilt = false;
  worldPivotGroup.add(dioramaPlinth);
  scene.add(worldPivotGroup);

  function ensureDioramaPlinth() {
    if (dioramaPlinthBuilt || !slotLoader.baseStreetRoot) return;
    // Measure visible core street block (excluding skyline & far ground plane).
    const hiddenTmp = [];
    slotLoader.baseStreetRoot.traverse(n => {
      if ((n.name === 'far_city_ground_plane' || n.name === 'manhattan_skyline') && n.visible) {
        n.visible = false;
        hiddenTmp.push(n);
      }
    });
    const box = computeObjectBounds(slotLoader.baseStreetRoot);
    for (const n of hiddenTmp) n.visible = true;

    const size = box.getSize(new Vector3());
    const center = box.getCenter(new Vector3());
    const pw = Math.min(82, size.x + 2.4);
    const pd = Math.min(88, size.z + 2.4);
    const ph = 2.8;

    const plinthBase = new Mesh(
      new BoxGeometry(pw, ph, pd),
      new MeshStandardMaterial({ color: 0x0e1524, roughness: 0.35, metalness: 0.72 }),
    );
    plinthBase.position.set(center.x, -ph / 2 - 0.18, center.z - WORLD_CENTER_Z);
    plinthBase.receiveShadow = true;
    plinthBase.userData.__ignoreStats = true;
    dioramaPlinth.add(plinthBase);

    const plinthEdge = new LineSegments(
      new EdgesGeometry(new BoxGeometry(pw + 0.4, ph + 0.25, pd + 0.4)),
      new LineBasicMaterial({ color: 0x38f8e8, transparent: true, opacity: 0.9 }),
    );
    plinthEdge.position.copy(plinthBase.position);
    plinthEdge.userData.__ignoreStats = true;
    dioramaPlinth.add(plinthEdge);
    dioramaPlinthBuilt = true;
  }

  const DIORAMA_BG = new Color('#0e1526');
  const DAYLIGHT_BG = new Color('#b8d4ee');
  const DIORAMA_FOG = new Color('#0e1526');
  const DAYLIGHT_FOG = new Color('#c6dcf0');
  let dioramaMode = false;

  function setDioramaMode(enabled) {
    dioramaMode = Boolean(enabled);
    if (dioramaMode) ensureDioramaPlinth();
    dioramaPlinth.visible = dioramaMode;
    atmosphere.setDioramaSuppressed(dioramaMode);
    if (dioramaMode) {
      scene.background.copy(DIORAMA_BG);
      scene.fog.color.copy(DIORAMA_FOG);
      scene.fog.density = 0.00018;
    }
    if (slotLoader.baseStreetRoot) {
      slotLoader.baseStreetRoot.traverse(n => {
        if (n.name === 'far_city_ground_plane' || n.name === 'manhattan_skyline') {
          n.visible = !dioramaMode;
        }
      });
    }
    sun.shadow.needsUpdate = true;
  }

  // =========================================================================
  // Day 5 Curb-Tolerant Rapier3D Walking, Mesh BVH & Ghost Mode Controller
  // =========================================================================
  const WALK_EYE_HEIGHT = 1.62;
  const WALK_RADIUS = 0.28;
  const WALK_HEIGHT = 1.68;
  const WALK_SPEED = 3.8;
  const WALK_SPRINT_SPEED = 6.2;
  const WALK_DEFAULT_SPAWN = { x: -2.6, z: 2.0, yaw: 0.30, pitch: 0.01 };

  const walkOverlayGroup = new Group();
  walkOverlayGroup.name = 'day5_walk_physics_overlays';
  walkOverlayGroup.visible = false;
  walkOverlayGroup.userData.__ignoreStats = true;
  walkOverlayGroup.userData.ciwNavigationExcluded = true;
  scene.add(walkOverlayGroup);

  // Day 5 High-Craft Real-Time WebGPU FX (Curb Step-Up Pulse, Wall Impact Hex Shield, Ghost Phase Wave & Speed Streaks)
  const ghostFxAuraEl = document.getElementById('ghost-fx-aura');
  const day5FxGroup = new Group();
  day5FxGroup.name = 'day5_physics_vfx';
  day5FxGroup.visible = true;
  day5FxGroup.userData.__ignoreStats = true;
  day5FxGroup.userData.ciwNavigationExcluded = true;
  scene.add(day5FxGroup);

  function createWallHexShieldTexture() {
    const size = 512;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const cx = size * 0.5;
    const cy = size * 0.5;

    // Warm radial core glow
    const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, size * 0.48);
    grad.addColorStop(0, 'rgba(255, 224, 150, 0.72)');
    grad.addColorStop(0.28, 'rgba(255, 118, 56, 0.52)');
    grad.addColorStop(0.62, 'rgba(244, 63, 94, 0.20)');
    grad.addColorStop(1, 'rgba(244, 63, 94, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Hexagonal energy grid clipped to radial circle
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.45, 0, Math.PI * 2);
    ctx.clip();
    const r = 24;
    const dx = r * 1.5;
    const dy = r * Math.sqrt(3);
    ctx.strokeStyle = 'rgba(255, 196, 120, 0.85)';
    ctx.lineWidth = 2.0;
    for (let row = -2; row < size / dy + 3; row++) {
      for (let col = -2; col < size / dx + 3; col++) {
        const hx = col * dx;
        const hy = row * dy + (col % 2 ? dy * 0.5 : 0);
        const d = Math.hypot(hx - cx, hy - cy) / (size * 0.46);
        if (d > 1.05) continue;
        ctx.globalAlpha = Math.max(0, 1 - d * d) * 0.9;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const ang = (Math.PI / 3) * k;
          const px = hx + Math.cos(ang) * (r - 2);
          const py = hy + Math.sin(ang) * (r - 2);
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
    ctx.restore();

    // Crisp concentric impact rings
    ctx.strokeStyle = 'rgba(255, 240, 200, 0.92)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.19, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 145, 77, 0.65)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.34, 0, Math.PI * 2);
    ctx.stroke();

    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    return tex;
  }

  const wallShieldMat = new MeshBasicMaterial({
    map: createWallHexShieldTexture(),
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    side: DoubleSide,
  });
  const wallShieldMesh = new Mesh(new PlaneGeometry(1.55, 1.55), wallShieldMat);
  wallShieldMesh.visible = false;
  wallShieldMesh.renderOrder = 30;
  day5FxGroup.add(wallShieldMesh);

  // Volumetric Ghost Mode 3D Flight Speed Streaks
  const GHOST_STREAK_COUNT = 96;
  const ghostStreakPositions = new Float32Array(GHOST_STREAK_COUNT * 6);
  const ghostStreakColors = new Float32Array(GHOST_STREAK_COUNT * 6);
  const ghostStreakSeeds = Array.from({ length: GHOST_STREAK_COUNT }, (_, i) => {
    const angle = (i / GHOST_STREAK_COUNT) * Math.PI * 2 + (i % 7) * 0.37;
    const radius = 1.8 + ((i * 37) % 100) / 100 * 9.5;
    const depth = ((i * 53) % 100) / 100 * 28 - 2;
    const speedMul = 0.75 + ((i * 19) % 100) / 100 * 0.85;
    return { angle, radius, depth, speedMul };
  });
  const ghostStreakGeom = new BufferGeometry();
  ghostStreakGeom.setAttribute('position', new Float32BufferAttribute(ghostStreakPositions, 3));
  ghostStreakGeom.setAttribute('color', new Float32BufferAttribute(ghostStreakColors, 3));
  const ghostStreakMat = new LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const ghostStreakLines = new LineSegments(ghostStreakGeom, ghostStreakMat);
  ghostStreakLines.visible = false;
  ghostStreakLines.frustumCulled = false;
  ghostStreakLines.renderOrder = 28;
  day5FxGroup.add(ghostStreakLines);

  const activeDay5Bursts = [];
  let wallShieldIntensity = 0;
  let wallShieldPulseClock = 0;
  let curbFxCooldown = 0;
  let ghostStreakOpacity = 0;
  const fxCamFwd = new Vector3();
  const fxCamRight = new Vector3();
  const fxCamUp = new Vector3();

  function spawnCurbStepFx(x, y, z) {
    if (curbFxCooldown > 0) return;
    curbFxCooldown = 0.35;
    // Offset slightly forward along view direction so the curb step-up ripple is clearly visible in first-person POV.
    const fwdX = -Math.sin(walkPose.yaw) * 1.15;
    const fwdZ = -Math.cos(walkPose.yaw) * 1.15;
    const fx = x + fwdX;
    const fz = z + fwdZ;
    const outerMat = new MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.96,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    });
    const outer = new Mesh(new RingGeometry(0.24, 0.46, 48), outerMat);
    outer.rotation.x = -Math.PI / 2;
    outer.position.set(fx, y + 0.055, fz);
    outer.renderOrder = 25;
    day5FxGroup.add(outer);
    activeDay5Bursts.push({ mesh: outer, mat: outerMat, elapsed: 0, duration: 0.90, maxScale: 4.2, liftY: 0.08, baseY: y + 0.055 });

    const innerMat = new MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.98,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    });
    const inner = new Mesh(new RingGeometry(0.10, 0.24, 40), innerMat);
    inner.rotation.x = -Math.PI / 2;
    inner.position.set(fx, y + 0.065, fz);
    inner.renderOrder = 26;
    day5FxGroup.add(inner);
    activeDay5Bursts.push({ mesh: inner, mat: innerMat, elapsed: 0, duration: 0.72, maxScale: 2.8, liftY: 0.26, baseY: y + 0.065 });

    // Glowing vertical curb-lip energy strip along the 16cm sidewalk edge so viewers immediately see the step height!
    const curbBarMat = new MeshBasicMaterial({
      color: 0x34d399,
      transparent: true,
      opacity: 0.85,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    });
    const curbBar = new Mesh(new PlaneGeometry(5.4, 0.16), curbBarMat);
    curbBar.rotation.y = Math.PI / 2;
    curbBar.position.set(-5.66, -0.075, fz - 1.2);
    curbBar.renderOrder = 25;
    day5FxGroup.add(curbBar);
    activeDay5Bursts.push({ mesh: curbBar, mat: curbBarMat, elapsed: 0, duration: 1.4, maxScale: 1.08, liftY: 0.02, baseY: -0.075 });
  }

  function spawnGhostPhaseWave(pos, isEntering = true) {
    const px = pos?.x ?? camera.position.x;
    const py = pos?.y ?? camera.position.y;
    const pz = pos?.z ?? camera.position.z;

    if (isEntering) {
      // Dramatic cyan-violet 3D shockwave shell + twin phase rings placed just ahead of camera for crisp POV impact
      camera.getWorldDirection(fxCamFwd).normalize();
      const ox = px + fxCamFwd.x * 1.6;
      const oy = py + fxCamFwd.y * 1.6;
      const oz = pz + fxCamFwd.z * 1.6;

      const shellMat = new MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.68,
        blending: AdditiveBlending,
        depthWrite: false,
        wireframe: true,
      });
      const shell = new Mesh(new SphereGeometry(0.85, 24, 16), shellMat);
      shell.position.set(ox, oy, oz);
      shell.renderOrder = 27;
      day5FxGroup.add(shell);
      activeDay5Bursts.push({ mesh: shell, mat: shellMat, elapsed: 0, duration: 1.05, maxScale: 13.5, liftY: 0, baseY: oy });

      const ringMat = new MeshBasicMaterial({
        color: 0x8b5cf6,
        transparent: true,
        opacity: 0.95,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      });
      const ring = new Mesh(new RingGeometry(0.55, 0.95, 56), ringMat);
      ring.lookAt(px, py, pz);
      ring.position.set(ox, oy, oz);
      ring.renderOrder = 28;
      day5FxGroup.add(ring);
      activeDay5Bursts.push({ mesh: ring, mat: ringMat, elapsed: 0, duration: 0.95, maxScale: 10.5, liftY: 0, baseY: oy });
    } else {
      // Crisp emerald grounding ripple when landing safely from Ghost Mode
      const landMat = new MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.92,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      });
      const land = new Mesh(new RingGeometry(0.20, 0.38, 40), landMat);
      land.rotation.x = -Math.PI / 2;
      land.position.set(px, py + 0.04, pz);
      land.renderOrder = 26;
      day5FxGroup.add(land);
      activeDay5Bursts.push({ mesh: land, mat: landMat, elapsed: 0, duration: 0.75, maxScale: 4.2, liftY: 0.05, baseY: py + 0.04 });
    }
  }

  function tickDay5Fx(dt) {
    const activeWalk = appMode === 'walk';
    day5FxGroup.visible = activeWalk;
    if (curbFxCooldown > 0) curbFxCooldown = Math.max(0, curbFxCooldown - dt);

    // Sync subtle CSS Ghost Mode edge aura
    const ghostOn = activeWalk && ghostController.enabled;
    if (ghostFxAuraEl) {
      ghostFxAuraEl.dataset.active = ghostOn ? 'true' : 'false';
      ghostFxAuraEl.dataset.boost = ghostOn && (walkTelemetry.speed >= 14 || ghostController.speedTier?.id === 'fast') ? 'true' : 'false';
    }

    // 1. Update expanding 3D bursts (curb ripples, phase shockwaves, landing rings)
    for (let i = activeDay5Bursts.length - 1; i >= 0; i--) {
      const b = activeDay5Bursts[i];
      b.elapsed += dt;
      const p = Math.min(1, b.elapsed / b.duration);
      const ease = 1 - Math.pow(1 - p, 3);
      b.mesh.scale.setScalar(0.35 + ease * (b.maxScale - 0.35));
      if (b.liftY) b.mesh.position.y = b.baseY + ease * b.liftY;
      b.mat.opacity = Math.max(0, (1 - p) * (b.mesh.geometry?.type === 'SphereGeometry' ? 0.42 : 0.90));
      if (p >= 1) {
        b.mesh.parent?.remove(b.mesh);
        b.mesh.geometry.dispose();
        b.mat.dispose();
        activeDay5Bursts.splice(i, 1);
      }
    }

    if (!activeWalk) {
      wallShieldIntensity = 0;
      wallShieldMesh.visible = false;
      ghostStreakOpacity = 0;
      ghostStreakLines.visible = false;
      return;
    }

    // 2. Wall collision holographic hex shield
    const wantShield = !ghostOn && walkTelemetry.blocked;
    wallShieldIntensity += ((wantShield ? 1 : 0) - wallShieldIntensity) * Math.min(1, dt * (wantShield ? 16 : 6.5));
    if (wallShieldIntensity > 0.02) {
      wallShieldPulseClock += dt;
      const sinY = Math.sin(walkPose.yaw);
      const cosY = Math.cos(walkPose.yaw);
      const distAhead = 0.64;
      wallShieldMesh.visible = true;
      wallShieldMesh.position.set(
        camera.position.x - sinY * distAhead,
        camera.position.y - 0.04,
        camera.position.z - cosY * distAhead,
      );
      wallShieldMesh.lookAt(camera.position.x, camera.position.y - 0.04, camera.position.z);
      const pulse = 0.94 + Math.sin(wallShieldPulseClock * 11.0) * 0.08;
      wallShieldMesh.scale.setScalar(pulse * (0.88 + wallShieldIntensity * 0.18));
      wallShieldMat.opacity = Math.min(0.88, wallShieldIntensity * 0.85);
    } else {
      wallShieldMesh.visible = false;
      wallShieldMat.opacity = 0;
    }

    // 3. Ghost Mode volumetric speed streaks + subtle dynamic speed FOV
    const speedFactor = ghostOn ? Math.min(1.6, Math.max(0.28, (walkTelemetry.speed || ghostController.speedTier.speed) / 10.5)) : 0;
    const targetStreakOp = ghostOn ? Math.min(0.76, 0.24 + speedFactor * 0.34) : 0;
    ghostStreakOpacity += (targetStreakOp - ghostStreakOpacity) * Math.min(1, dt * 6.0);
    if (ghostStreakOpacity > 0.015) {
      ghostStreakLines.visible = true;
      ghostStreakMat.opacity = ghostStreakOpacity;
      camera.getWorldDirection(fxCamFwd).normalize();
      fxCamRight.crossVectors(fxCamFwd, new Vector3(0, 1, 0)).normalize();
      if (fxCamRight.lengthSq() < 1e-4) fxCamRight.set(1, 0, 0);
      fxCamUp.crossVectors(fxCamRight, fxCamFwd).normalize();

      const posAttr = ghostStreakGeom.getAttribute('position');
      const colAttr = ghostStreakGeom.getAttribute('color');
      const flowSpeed = (6.5 + speedFactor * 18.0) * dt;
      const streakLen = 0.55 + speedFactor * 1.45;
      for (let i = 0; i < GHOST_STREAK_COUNT; i++) {
        const s = ghostStreakSeeds[i];
        s.depth -= flowSpeed * s.speedMul;
        if (s.depth < -2.5) s.depth += 28.0;
        const cosA = Math.cos(s.angle);
        const sinA = Math.sin(s.angle);
        const ox = fxCamRight.x * cosA * s.radius + fxCamUp.x * sinA * s.radius;
        const oy = fxCamRight.y * cosA * s.radius + fxCamUp.y * sinA * s.radius;
        const oz = fxCamRight.z * cosA * s.radius + fxCamUp.z * sinA * s.radius;

        const hx = camera.position.x + ox + fxCamFwd.x * s.depth;
        const hy = camera.position.y + oy + fxCamFwd.y * s.depth;
        const hz = camera.position.z + oz + fxCamFwd.z * s.depth;
        const tx = hx + fxCamFwd.x * streakLen;
        const ty = hy + fxCamFwd.y * streakLen;
        const tz = hz + fxCamFwd.z * streakLen;

        const idx = i * 6;
        posAttr.array[idx] = hx;
        posAttr.array[idx + 1] = hy;
        posAttr.array[idx + 2] = hz;
        posAttr.array[idx + 3] = tx;
        posAttr.array[idx + 4] = ty;
        posAttr.array[idx + 5] = tz;

        // Head: bright cyan-white; tail: cool indigo fade
        const isFast = speedFactor > 1.05;
        colAttr.array[idx] = isFast ? 0.82 : 0.62;
        colAttr.array[idx + 1] = 0.94;
        colAttr.array[idx + 2] = 1.0;
        colAttr.array[idx + 3] = 0.24;
        colAttr.array[idx + 4] = 0.45;
        colAttr.array[idx + 5] = 0.98;
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    } else {
      ghostStreakLines.visible = false;
    }

    // Dynamic cinematic FOV in Ghost Mode (smoothly restores to 48 deg in Walk Mode)
    if (!manualCamera) {
      const targetFov = ghostOn ? (48 + Math.min(12, speedFactor * 7.5)) : 48;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 4.5);
        camera.updateProjectionMatrix();
      }
    }
  }

  let walkCollider = null;
  let walkNavSurfaceMesh = null;
  let walkNavSurfaceVisible = false;
  let walkInitialized = false;
  const chase = createDriveCamera();
  let walkPointerDragging = false;
  let walkLastPointer = { x: 0, y: 0 };
  let walkDemoState = null; // { kind: 'curb_walk' | 'ghost_fly', phase: number, elapsed: number }
  let walkExitingMode = false;

  const walkPose = {
    x: WALK_DEFAULT_SPAWN.x,
    y: -0.16,
    z: WALK_DEFAULT_SPAWN.z,
    eyeY: -0.16 + WALK_EYE_HEIGHT,
    yaw: WALK_DEFAULT_SPAWN.yaw,
    pitch: WALK_DEFAULT_SPAWN.pitch,
  };
  const lastSafeWalkPose = { x: WALK_DEFAULT_SPAWN.x, y: -0.16, z: WALK_DEFAULT_SPAWN.z };
  const walkTelemetry = {
    blocked: false,
    sliding: false,
    speed: 0,
    floorY: -0.16,
    status: 'clear', // 'clear' | 'blocked' | 'noclip'
  };

  const manifest = structuredClone(mercerManifest);
  registerWorldFixture(manifest, {
    node: 'prop_street_newsstand', action: 'check_newsstand',
    label: '街角报摊（自定义）', labelEn: 'Corner Newsstand (Custom)',
    approachPoints: [{ x: 6.4, y: 0, z: 3.25, yaw: -Math.PI / 2 }],
    tone: [620, 0.14, 0.18, 'sine'],
  });
  const fixtures = manifest.interactions.map(item => ({
    ...item, point: manifest.landmarks.find(l => l.node === item.target).approachPoints[0],
  }));
  const fixtureSelect = document.querySelector('#fixture-select');
  const fixtureGo = document.querySelector('#fixture-go');
  const fixturePrompt = document.querySelector('#fixture-prompt');
  const fixtureReceipt = document.querySelector('#fixture-receipt');
  const fixtureMarkers = createFixtureMarkers(manifest);
  const newsstand = createNewsstand();
  slotLoader.rootGroup.add(newsstand);
  scene.add(fixtureMarkers.group);
  const tourStops = ['trigger_bank_alarm', 'toggle_jukebox', 'check_newsstand'];
  const receiptHistory = [];
  const receiptAbort = new AbortController();
  let selectedFixture = tourStops[0];
  let receiptUntil = 0;
  let fixtureActions;
  let selectLanguage;
  const VEHICLE_DEFAULT_POSE = { x: -3.6, y: -0.16, z: -1.0, yaw: Math.PI };
  const vehicleGroup = new Group();
  vehicleGroup.name = 'day7_vehicles_and_traffic';
  vehicleGroup.visible = false;
  vehicleGroup.userData.__ignoreStats = true;
  vehicleGroup.userData.ciwNavigationExcluded = true;
  scene.add(vehicleGroup);
  let playerVehicle = null;
  let streetTraffic = null;
  const vehicleEvents = [];

  function pushVehicleEvent(event) {
    if (!event) return;
    vehicleEvents.push({ ...event, time: Number(simTime.toFixed(2)) });
    if (vehicleEvents.length > 40) vehicleEvents.shift();
  }

  function getVehicleResidents() {
    if (autoNavReady && autoNavBot?.root?.visible) {
      return [{ id: 'alex', position: autoNavBot.root.position, radius: 0.34 }];
    }
    return [];
  }

  function ensureVehiclesAndTraffic() {
    if (playerVehicle && streetTraffic) return;
    const street = slotLoader.baseStreetRoot;
    if (!street || !walkCollider) return;
    streetTraffic = createStreetTraffic(street, { onEvent: pushVehicleEvent });
    vehicleGroup.add(streetTraffic.root);
    playerVehicle = createPlayerVehicle({
      scene: vehicleGroup,
      model: mercerVehicle(street),
      start: VEHICLE_DEFAULT_POSE,
      floorAt: (x, z) => walkCollider.floorAt(x, z),
      blocked: (p, r) => walkCollider.blocks(p, r, 1.3) || streetTraffic.isBlocked(p.x, p.z, r),
      isDrivable: (p, r) => Math.abs(p.x) + r <= 5.75 && p.z >= -34 && p.z <= 9,
      getResidents: getVehicleResidents,
      emit: pushVehicleEvent,
    });
  }

  function followWalkCar(dt = 0) {
    if (!playerVehicle) return;
    if (camera.fov !== 48) {
      camera.fov = 48;
      camera.updateProjectionMatrix();
    }
    chase.update(camera, playerVehicle, walkCollider, dt);
  }

  function toggleWalkCar({ forceBoard = false, showFeedback = true } = {}) {
    if (appMode !== 'walk' || !playerVehicle) return { handled: false };
    stopWalkDemo();
    if (ghostController.enabled) {
      ghostController.setEnabled(false, { syncFromCamera: false });
    }
    if (!playerVehicle.driving && forceBoard && !playerVehicle.canBoard(walkPose)) {
      walkPose.x = playerVehicle.position.x;
      walkPose.y = playerVehicle.position.y;
      walkPose.z = playerVehicle.position.z;
    }
    if (!playerVehicle.driving) chase.reset();
    const result = playerVehicle.toggle(walkPose);
    if (!result.handled) return result;
    if (playerVehicle.driving) {
      manualCamera = false;
      walkPointerDragging = false;
      followWalkCar();
      if (showFeedback) showToast(t('toast_drive_enter'));
    } else if (result.position) {
      setWalkPose({ ...result.position, yaw: playerVehicle.yaw + Math.PI, pitch: 0 });
      if (showFeedback) showToast(t('toast_drive_exit'));
    } else if (result.blockedReason && showFeedback) {
      showToast(t(result.blockedReason === 'speed' ? 'toast_drive_speed' : 'toast_drive_door'));
    }
    syncWalkUI();
    return result;
  }

  function toggleCarHeadlights({ showFeedback = true } = {}) {
    if (appMode !== 'walk' || !playerVehicle?.driving) return false;
    const on = playerVehicle.toggleLights();
    syncWalkUI();
    if (showFeedback) showToast(t(on ? 'toast_drive_lights_on' : 'toast_drive_lights_off'));
    return on;
  }

  function honkCarHorn({ showFeedback = true } = {}) {
    if (appMode !== 'walk' || !playerVehicle?.driving) return false;
    const ok = playerVehicle.honk();
    if (ok && showFeedback) showToast(t('toast_drive_horn'));
    return ok;
  }

  function getVehicleState() {
    const traffic = streetTraffic?.stats();
    return {
      ready: Boolean(playerVehicle && streetTraffic),
      driving: Boolean(playerVehicle?.driving),
      canBoard: Boolean(playerVehicle?.canBoard(walkPose)),
      speed: Number((playerVehicle?.speed || 0).toFixed(3)),
      lights: Boolean(playerVehicle?.lights),
      yaw: playerVehicle ? Number(playerVehicle.yaw.toFixed(3)) : 0,
      position: playerVehicle
        ? {
            x: Number(playerVehicle.position.x.toFixed(3)),
            y: Number(playerVehicle.position.y.toFixed(3)),
            z: Number(playerVehicle.position.z.toFixed(3)),
          }
        : null,
      trafficCount: traffic?.cars?.length || 0,
      trafficBlocked: traffic?.blocked || 0,
      traffic: traffic?.cars || [],
      events: vehicleEvents.slice(),
    };
  }

  const fixtureActive = () => appMode === 'walk' && !!fixtureActions && !ghostController.enabled && !playerVehicle?.driving;
  const rooms = {
    interact(position, action) {
      if (!fixtureActive()) return false;
      fixtureActions.triggerAction(action);
      return true;
    },
  };
  observeRoomInteractions({
    rooms, signal: receiptAbort.signal,
    submit(event) {
      receiptHistory.push({ ...event, state: { ...fixtureActions.state } });
      receiptUntil = performance.now() + 2500;
    },
  });

  function nearestFixture() {
    if (!fixtureActive()) return null;
    const pos = [walkPose.x, walkPose.y, walkPose.z];
    const match = fixtureActions.nearest(pos, 2.2);
    if (match?.action === 'bank_service' && selectedFixture === 'rob_bank') {
      return fixtures.find(f => f.action === 'rob_bank');
    }
    return match;
  }

  function teleportToFixture(action) {
    const fixture = fixtures.find(f => f.action === action);
    if (!fixture || !fixtureActive()) return false;
    selectedFixture = action;
    const point = fixture.point;
    let yaw = point.yaw;
    // Aim toward the actual cabinet or alarm beacon from its approach point.
    if (action === 'toggle_jukebox') yaw = Math.atan2(point.x - 11.08, point.z - 0.57);
    if (fixture.target === 'bank_alarm_pedestal') yaw = Math.atan2(point.x + 13.18, point.z + 9.04);
    setWalkPose({ ...point, yaw, pitch: -0.52 });
    return true;
  }

  function triggerFixture(action) {
    const item = fixtures.find(f => f.action === action);
    if (!item || !fixtureActive() ||
        Math.hypot(walkPose.x - item.point.x, walkPose.y - item.point.y, walkPose.z - item.point.z) > 2.2) return false;
    const ok = rooms.interact({ x: walkPose.x, y: walkPose.y, z: walkPose.z }, action);
    syncWalkUI();
    return ok;
  }

  function syncFixtureUI() {
    const active = fixtureActive();
    const near = nearestFixture();
    const label = item => currentLang === 'zh' ? item.label : item.labelEn;
    if (selectLanguage !== currentLang) {
      fixtureSelect.replaceChildren(...fixtures.map(item => new Option(label(item), item.action)));
      selectLanguage = currentLang;
    }
    fixtureSelect.value = selectedFixture;
    fixtureGo.disabled = fixtureSelect.disabled = !active;
    fixturePrompt.hidden = !near;
    if (near) {
      const playing = near.action === 'toggle_jukebox' && fixtureActions.state.jukebox;
      fixturePrompt.textContent = '[F] ' + (playing ? (currentLang === 'zh' ? '关闭点唱机' : 'Stop Jukebox') : label(near));
    }
    if (!active) receiptUntil = 0;
    fixtureReceipt.hidden = !active || performance.now() >= receiptUntil;
    if (!fixtureReceipt.hidden) {
      fixtureReceipt.textContent = '✓ ' + label(fixtures.find(item => item.action === receiptHistory.at(-1).type));
    }
    fixtureMarkers.update(active && document.body.dataset.clean !== '1', near?.target, simTime);
  }

  fixtureSelect.addEventListener('change', () => { selectedFixture = fixtureSelect.value; syncWalkUI(); });
  fixtureGo.addEventListener('click', () => {
    stopWalkDemo();
    if (teleportToFixture(selectedFixture)) triggerFixture(selectedFixture);
  });
  fixturePrompt.addEventListener('click', () => triggerFixture(nearestFixture()?.action));

  function collectWalkingModules() {
    const modules = [];
    if (slotLoader.baseStreetRoot) {
      modules.push({ id: 'mod_base_street', root: slotLoader.baseStreetRoot });
      modules.push({ id: 'prop_street_newsstand', root: newsstand });
    }
    for (const st of slotLoader.getSlots()) {
      if (st.mounted && st.object) {
        modules.push({ id: st.moduleId || st.spec.moduleId, root: st.object });
      }
    }
    return modules;
  }

  function clearWalkNavSurface() {
    if (walkNavSurfaceMesh) {
      walkOverlayGroup.remove(walkNavSurfaceMesh);
      walkNavSurfaceMesh.geometry?.dispose();
      walkNavSurfaceMesh.material?.dispose();
      walkNavSurfaceMesh = null;
    }
  }

  function ensureWalkNavSurfaceMesh() {
    if (walkNavSurfaceMesh || !walkCollider) return walkNavSurfaceMesh;
    const raw = navigationSurface(walkCollider, AUTONAV_WALK_BOUNDS, 0.25);
    const geom = raw.geometry;
    const pos = geom.getAttribute('position');
    if (pos && pos.count > 0) {
      const colors = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        // Subtle tint contrast: asphalt road (-0.16 m) in cool sky blue, sidewalk/interiors (0.00 m) in crisp mint-teal.
        const isRoad = y < -0.07;
        colors[i * 3] = isRoad ? 0.16 : 0.12;
        colors[i * 3 + 1] = isRoad ? 0.62 : 0.84;
        colors[i * 3 + 2] = isRoad ? 0.94 : 0.68;
      }
      geom.setAttribute('color', new Float32BufferAttribute(colors, 3));
    }
    raw.material.dispose();
    const mat = new MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const mesh = new Mesh(geom, mat);
    mesh.name = 'day5_walk_nav_surface';
    mesh.position.y = 0.025;
    mesh.renderOrder = 3;
    mesh.userData.__ignoreStats = true;
    mesh.userData.ciwNavigationExcluded = true;
    walkNavSurfaceMesh = mesh;
    walkOverlayGroup.add(mesh);
    return mesh;
  }

  async function ensureWalkCollider() {
    if (walkCollider && !walkColliderDirty) return walkCollider;
    if (walkCollider) {
      walkCollider.dispose();
      walkCollider = null;
    }
    clearWalkNavSurface();
    const modules = collectWalkingModules();
    const previousState = fixtureActions?.state;
    fixtureActions?.dispose();
    fixtureActions = createActions({ manifest, modules });
    if (previousState) Object.assign(fixtureActions.state, previousState);
    walkCollider = await createWalking({ root: slotLoader.rootGroup, modules });
    walkColliderDirty = false;
    if (walkNavSurfaceVisible) {
      ensureWalkNavSurfaceMesh();
    }
    return walkCollider;
  }

  function isWalkSpotValid(x, z) {
    if (!walkCollider) return null;
    if (
      x < AUTONAV_WALK_BOUNDS.minX || x > AUTONAV_WALK_BOUNDS.maxX ||
      z < AUTONAV_WALK_BOUNDS.minZ || z > AUTONAV_WALK_BOUNDS.maxZ
    ) {
      return null;
    }
    if (appMode === 'play' && town.car && town.root.visible) {
      if (town.traffic.isBlocked(x,z,WALK_RADIUS)) return null;
      const car = town.car;
      const dx=x-car.position.x, dz=z-car.position.z;
      const forward=dx*Math.sin(car.yaw)+dz*Math.cos(car.yaw);
      const side=dx*Math.cos(car.yaw)-dz*Math.sin(car.yaw);
      if (Math.abs(side)<.9+WALK_RADIUS && Math.abs(forward)<1.8+WALK_RADIUS) return null;
    }
    const y = walkCollider.floorAt(x, z);
    if (!Number.isFinite(y)) return null;
    if (walkCollider.blocks({ x, y, z }, WALK_RADIUS, WALK_HEIGHT)) return null;
    if (appMode === 'walk' && streetTraffic?.isBlocked(x, z, WALK_RADIUS)) return null;
    return { x, y, z };
  }

  function findSafeGroundNear(x, z) {
    const direct = isWalkSpotValid(x, z);
    if (direct) return { ...direct, snapped: false };
    for (let r = 0.4; r <= 14.0; r += 0.45) {
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        const cand = isWalkSpotValid(x + Math.cos(ang) * r, z + Math.sin(ang) * r);
        if (cand) return { ...cand, snapped: true };
      }
    }
    const fallback = isWalkSpotValid(lastSafeWalkPose.x, lastSafeWalkPose.z)
      || isWalkSpotValid(WALK_DEFAULT_SPAWN.x, WALK_DEFAULT_SPAWN.z);
    if (fallback) return { ...fallback, snapped: true };
    return { x: WALK_DEFAULT_SPAWN.x, y: -0.16, z: WALK_DEFAULT_SPAWN.z, snapped: true };
  }

  function applyWalkCamera() {
    camera.fov = 48;
    camera.updateProjectionMatrix();
    camera.position.set(walkPose.x, walkPose.eyeY, walkPose.z);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(walkPose.pitch, walkPose.yaw, 0, 'YXZ');
  }

  function setWalkPose({ x, y, z, yaw, pitch } = {}) {
    if (Number.isFinite(x)) walkPose.x = x;
    if (Number.isFinite(z)) walkPose.z = z;
    if (Number.isFinite(yaw)) walkPose.yaw = yaw;
    if (Number.isFinite(pitch)) walkPose.pitch = Math.max(-1.25, Math.min(1.25, pitch));

    if (ghostController.enabled) {
      const targetY = Number.isFinite(y) ? y : camera.position.y;
      walkPose.y = targetY;
      walkPose.eyeY = targetY;
      ghostController.setPose({ x: walkPose.x, y: targetY, z: walkPose.z }, walkPose.yaw, walkPose.pitch);
      const underFloor = walkCollider ? walkCollider.floorAt(walkPose.x, walkPose.z) : NaN;
      walkTelemetry.floorY = Number.isFinite(underFloor) ? underFloor : targetY;
      walkTelemetry.blocked = false;
      walkTelemetry.sliding = false;
      walkTelemetry.status = 'noclip';
    } else {
      const floor = walkCollider ? walkCollider.floorAt(walkPose.x, walkPose.z) : NaN;
      const nextY = Number.isFinite(floor) ? floor : (Number.isFinite(y) ? y : walkPose.y);
      walkPose.y = nextY;
      walkPose.eyeY = nextY + WALK_EYE_HEIGHT;
      if (Number.isFinite(floor) && walkCollider && !walkCollider.blocks({ x: walkPose.x, y: nextY, z: walkPose.z }, WALK_RADIUS, WALK_HEIGHT)) {
        lastSafeWalkPose.x = walkPose.x;
        lastSafeWalkPose.y = nextY;
        lastSafeWalkPose.z = walkPose.z;
      }
      walkTelemetry.floorY = nextY;
      walkTelemetry.blocked = false;
      walkTelemetry.sliding = false;
      walkTelemetry.status = 'clear';
      applyWalkCamera();
    }
    syncWalkUI();
    return getWalkTelemetry();
  }

  function resetWalkSpawn({ showFeedback = false } = {}) {
    stopWalkDemo();
    if (playerVehicle) {
      playerVehicle.forceExit();
      playerVehicle.setPose(VEHICLE_DEFAULT_POSE, VEHICLE_DEFAULT_POSE.yaw);
    }
    streetTraffic?.reset();
    if (ghostController.enabled) {
      ghostController.setEnabled(false, { syncFromCamera: false });
    }
    const safe = findSafeGroundNear(WALK_DEFAULT_SPAWN.x, WALK_DEFAULT_SPAWN.z);
    walkPose.x = safe.x;
    walkPose.y = safe.y;
    walkPose.z = safe.z;
    walkPose.eyeY = safe.y + WALK_EYE_HEIGHT;
    walkPose.yaw = WALK_DEFAULT_SPAWN.yaw;
    walkPose.pitch = WALK_DEFAULT_SPAWN.pitch;
    lastSafeWalkPose.x = safe.x;
    lastSafeWalkPose.y = safe.y;
    lastSafeWalkPose.z = safe.z;
    walkTelemetry.blocked = false;
    walkTelemetry.sliding = false;
    walkTelemetry.speed = 0;
    walkTelemetry.floorY = safe.y;
    walkTelemetry.status = 'clear';
    applyWalkCamera();
    syncWalkUI();
    if (showFeedback) showToast(t('toast_walk_reset'));
  }

  function stopWalkDemo() {
    if (!walkDemoState) return;
    walkDemoState = null;
    syncWalkUI();
  }

  const ghostController = createGhostModeController({
    camera,
    canvas,
    toggleCode: 'KeyG',
    initialTier: 1,
    minY: -2,
    maxY: 65,
    isActiveGuard: () => appMode === 'walk',
    onUserInput() {
      stopWalkDemo();
    },
    onToggle(enabled) {
      if (enabled) {
        fixtureActions?.setActive(false);
        if (playerVehicle?.driving) {
          playerVehicle.forceExit();
          camera.position.set(playerVehicle.position.x, playerVehicle.position.y + WALK_EYE_HEIGHT, playerVehicle.position.z);
          walkPose.yaw = playerVehicle.yaw + Math.PI;
          walkPose.pitch = 0;
        }
      }
      if (enabled) {
        ghostController.setPose(camera.position, walkPose.yaw, walkPose.pitch);
        walkTelemetry.blocked = false;
        walkTelemetry.sliding = false;
        walkTelemetry.status = 'noclip';
        walkTelemetry.speed = ghostController.speedTier.speed;
        if (appMode === 'walk') spawnGhostPhaseWave(camera.position, true);
        if (appMode === 'walk' && !walkDemoState) showToast(t('toast_ghost_on'));
      } else if (!walkExitingMode && appMode === 'walk') {
        const gs = ghostController.getState();
        const safe = findSafeGroundNear(gs.position.x, gs.position.z);
        walkPose.x = safe.x;
        walkPose.y = safe.y;
        walkPose.z = safe.z;
        walkPose.eyeY = safe.y + WALK_EYE_HEIGHT;
        walkPose.yaw = gs.yaw;
        walkPose.pitch = Math.max(-1.25, Math.min(1.25, gs.pitch));
        lastSafeWalkPose.x = safe.x;
        lastSafeWalkPose.y = safe.y;
        lastSafeWalkPose.z = safe.z;
        walkTelemetry.blocked = false;
        walkTelemetry.sliding = false;
        walkTelemetry.floorY = safe.y;
        walkTelemetry.status = 'clear';
        walkTelemetry.speed = 0;
        applyWalkCamera();
        spawnGhostPhaseWave({ x: safe.x, y: safe.y, z: safe.z }, false);
        if (!walkDemoState) {
          showToast(safe.snapped ? t('toast_ghost_safe_land') : t('toast_ghost_off'));
        }
      }
      syncWalkUI();
    },
    onSpeedChange() {
      if (ghostController.enabled) {
        walkTelemetry.speed = ghostController.speedTier.speed;
      }
      syncWalkUI();
    },
  });

  function stepWalkPhysics({ moveF = 0, moveR = 0, sprint = false, dt = 1 / 60 } = {}) {
    if (!walkCollider || ghostController.enabled) return getWalkTelemetry();
    const clampedDt = Math.min(0.1, Math.max(0, Number.isFinite(dt) ? dt : 0));
    let f = Number(moveF) || 0;
    let r = Number(moveR) || 0;
    const mag = Math.hypot(f, r);
    if (mag > 1) {
      f /= mag;
      r /= mag;
    }

    let blocked = false;
    let sliding = false;
    const startX = walkPose.x;
    const startY = walkPose.y;
    const startZ = walkPose.z;

    if (mag > 1e-4 && clampedDt > 0) {
      const targetSpeed = sprint ? WALK_SPRINT_SPEED : WALK_SPEED;
      const dist = targetSpeed * clampedDt;
      const sinY = Math.sin(walkPose.yaw);
      const cosY = Math.cos(walkPose.yaw);
      const totalDx = (-sinY * f + cosY * r) * dist;
      const totalDz = (-cosY * f - sinY * r) * dist;
      const steps = Math.max(1, Math.ceil(Math.hypot(totalDx, totalDz) / 0.14));
      const sx = totalDx / steps;
      const sz = totalDz / steps;

      for (let i = 0; i < steps; i++) {
        const tryFull = isWalkSpotValid(walkPose.x + sx, walkPose.z + sz);
        if (tryFull) {
          walkPose.x = tryFull.x;
          walkPose.y = tryFull.y;
          walkPose.z = tryFull.z;
          continue;
        }
        blocked = true;
        // Axis-split horizontal wall sliding so oblique wall hits glide smoothly without corner-sticking.
        const tryX = Math.abs(sx) > 1e-5 ? isWalkSpotValid(walkPose.x + sx, walkPose.z) : null;
        const tryZ = Math.abs(sz) > 1e-5 ? isWalkSpotValid(walkPose.x, walkPose.z + sz) : null;
        if (tryX && (!tryZ || Math.abs(sx) >= Math.abs(sz))) {
          walkPose.x = tryX.x;
          walkPose.y = tryX.y;
          walkPose.z = tryX.z;
          sliding = true;
        } else if (tryZ) {
          walkPose.x = tryZ.x;
          walkPose.y = tryZ.y;
          walkPose.z = tryZ.z;
          sliding = true;
        } else {
          break;
        }
      }
      lastSafeWalkPose.x = walkPose.x;
      lastSafeWalkPose.y = walkPose.y;
      lastSafeWalkPose.z = walkPose.z;
    } else {
      const curFloor = walkCollider.floorAt(walkPose.x, walkPose.z);
      if (Number.isFinite(curFloor)) walkPose.y = curFloor;
    }

    const moved = Math.hypot(walkPose.x - startX, walkPose.z - startZ);
    const actualSpeed = clampedDt > 1e-5 ? moved / clampedDt : 0;
    if (Math.abs(walkPose.y - startY) >= 0.05) {
      spawnCurbStepFx(walkPose.x, walkPose.y, walkPose.z);
    }
    const targetEyeY = walkPose.y + WALK_EYE_HEIGHT;
    const damp = 1 - Math.exp(-14 * Math.max(clampedDt, 1 / 60));
    walkPose.eyeY += (targetEyeY - walkPose.eyeY) * damp;

    walkTelemetry.blocked = blocked;
    walkTelemetry.sliding = sliding;
    walkTelemetry.speed = actualSpeed;
    walkTelemetry.floorY = walkPose.y;
    walkTelemetry.status = blocked ? 'blocked' : 'clear';

    applyWalkCamera();
    syncWalkUI();
    return getWalkTelemetry();
  }

  function stepGhostFlight({ moveF = 0, moveR = 0, moveY = 0, boost = false, dt = 1 / 60 } = {}) {
    if (!ghostController.enabled) ghostController.setEnabled(true);
    const moved = ghostController.step(dt, { moveF, moveR, moveY, boost });
    const gs = ghostController.getState();
    walkPose.x = gs.position.x;
    walkPose.y = gs.position.y;
    walkPose.z = gs.position.z;
    walkPose.eyeY = gs.position.y;
    walkPose.yaw = gs.yaw;
    walkPose.pitch = gs.pitch;
    const underFloor = walkCollider ? walkCollider.floorAt(gs.position.x, gs.position.z) : NaN;
    walkTelemetry.floorY = Number.isFinite(underFloor) ? underFloor : gs.position.y;
    walkTelemetry.blocked = false;
    walkTelemetry.sliding = false;
    walkTelemetry.status = 'noclip';
    walkTelemetry.speed = moved ? gs.speedTier.speed * (boost ? 1.8 : 1.0) : 0;
    syncWalkUI();
    return getWalkTelemetry();
  }

  function toggleWalkNavSurface(next) {
    walkNavSurfaceVisible = typeof next === 'boolean' ? next : !walkNavSurfaceVisible;
    if (walkNavSurfaceVisible && walkCollider) {
      ensureWalkNavSurfaceMesh();
    }
    syncWalkUI();
    return walkNavSurfaceVisible;
  }

  function steerYawTowards(targetX, targetZ, dt, turnRate = 5.5) {
    const desired = Math.atan2(-(targetX - walkPose.x), -(targetZ - walkPose.z));
    let diff = desired - walkPose.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    walkPose.yaw += diff * Math.min(1, turnRate * dt);
    return Math.abs(diff);
  }

  function startWalkDemo(kind, { showFeedback = false } = {}) {
    if (playerVehicle?.driving) {
      playerVehicle.forceExit();
    }
    if (kind === 'interact_tour' && appMode === 'walk') {
      manualCamera = false;
      ghostController.setEnabled(false);
      fixtureActions.state.jukebox = false;
      walkDemoState = { kind, phase: 0, phaseTime: 0, elapsed: 0 };
      return kind;
    }
    if (kind !== 'curb_walk' && kind !== 'ghost_fly') return null;
    manualCamera = false;
    cameraTween = null;
    if (kind === 'curb_walk') {
      if (ghostController.enabled) ghostController.setEnabled(false, { syncFromCamera: false });
      const start = findSafeGroundNear(-3.8, -1.2);
      walkPose.x = start.x;
      walkPose.y = start.y;
      walkPose.z = start.z;
      walkPose.eyeY = start.y + WALK_EYE_HEIGHT;
      walkPose.yaw = 0.62;
      walkPose.pitch = -0.02;
      walkTelemetry.blocked = false;
      walkTelemetry.sliding = false;
      walkTelemetry.floorY = start.y;
      walkTelemetry.status = 'clear';
      applyWalkCamera();
      walkDemoState = { kind: 'curb_walk', phase: 0, elapsed: 0, phaseTime: 0 };
      if (showFeedback) showToast(t('toast_walk_tour_curb'));
    } else {
      ghostController.setSpeedTier(1);
      ghostController.setEnabled(true, { syncFromCamera: false });
      ghostController.setPose({ x: -12.0, y: 1.62, z: -12.0 }, -2.15, 0.22);
      const gs = ghostController.getState();
      walkPose.x = gs.position.x;
      walkPose.y = gs.position.y;
      walkPose.z = gs.position.z;
      walkPose.eyeY = gs.position.y;
      walkPose.yaw = gs.yaw;
      walkPose.pitch = gs.pitch;
      walkTelemetry.status = 'noclip';
      walkTelemetry.blocked = false;
      walkDemoState = { kind: 'ghost_fly', phase: 0, elapsed: 0, phaseTime: 0 };
      if (showFeedback) showToast(t('toast_walk_tour_ghost'));
    }
    syncWalkUI();
    return walkDemoState.kind;
  }

  function tickWalkDemo(dt) {
    if (!walkDemoState) return;
    walkDemoState.elapsed += dt;
    walkDemoState.phaseTime += dt;

    if (walkDemoState.kind === 'interact_tour') {
      const { phase, phaseTime } = walkDemoState;
      const action = tourStops[phase];
      const point = fixtures.find(f => f.action === action).point;
      // Start each visit at the doorway, then approach the fixture on foot.
      const entry = [[-9.9, -12], [9.9, -2.75], [6.4, 5.25]][phase];
      if (phaseTime < 1.5) {
        const k = phaseTime / 1.5;
        setWalkPose({ x: entry[0] + k * (point.x - entry[0]), z: entry[1] + k * (point.z - entry[1]),
          yaw: Math.atan2(entry[0] - point.x, entry[1] - point.z), pitch: -0.08 });
      } else if (!walkDemoState.visited) {
        teleportToFixture(action);
        triggerFixture(action);
        walkDemoState.visited = true;
      } else if (phaseTime >= 4.2) {
        if (phase === tourStops.length - 1) stopWalkDemo();
        else Object.assign(walkDemoState, { phase: phase + 1, phaseTime: 0, visited: false });
      }
      return;
    }
    if (walkDemoState.kind === 'curb_walk') {
      const waypoints = [
        { x: -7.2, z: -1.2, arrive: 0.45 },   // Cross 16 cm curb cleanly from road (-0.16 m) onto open sidewalk (0.00 m)
        { x: -7.2, z: -6.5, arrive: 0.45 },   // Walk north along clear sidewalk past lamppost & mailbox
        { x: -9.8, z: -7.6, wallTouch: 1.0 }, // Oblique wall nudge -> visible Wall Blocked + wall-sliding along facade
        { x: -7.6, z: -12.0, arrive: 0.45 },  // Align with First Reserve Bank open bronze double doors
        { x: -12.2, z: -12.0, arrive: 0.45 }, // Walk smoothly into Bank Lobby interior
      ];
      const seg = waypoints[walkDemoState.phase];
      if (!seg) {
        walkDemoState = null;
        walkTelemetry.speed = 0;
        syncWalkUI();
        return;
      }
      steerYawTowards(seg.x, seg.z, dt, 6.0);
      walkPose.pitch += (-0.02 - walkPose.pitch) * Math.min(1, 4 * dt);
      stepWalkPhysics({ moveF: 1, moveR: 0, sprint: false, dt });
      const dist = Math.hypot(seg.x - walkPose.x, seg.z - walkPose.z);
      if (seg.wallTouch) {
        if (walkDemoState.phaseTime >= seg.wallTouch || dist < 0.4) {
          walkDemoState.phase += 1;
          walkDemoState.phaseTime = 0;
        }
      } else if (dist <= seg.arrive || walkDemoState.phaseTime > 4.5) {
        walkDemoState.phase += 1;
        walkDemoState.phaseTime = 0;
      }
      return;
    }

    if (walkDemoState.kind === 'ghost_fly') {
      if (!ghostController.enabled) ghostController.setEnabled(true, { syncFromCamera: false });
      const tTotal = walkDemoState.elapsed;
      if (tTotal < 2.6) {
        // Phase 0: Clip straight through bank wall & roof out over FreeBlock Ave while ascending.
        const gs = ghostController.getState();
        ghostController.setPose(gs.position, gs.yaw + dt * 0.16, Math.min(0.24, gs.pitch + dt * 0.04));
        stepGhostFlight({ moveF: 1, moveR: 0, moveY: 0.65, boost: false, dt });
      } else if (tTotal < 5.6) {
        // Phase 1: Switch to Fast tier, skim past elevated steel overpass & pull up to aerial street overview.
        if (ghostController.getState().tierIndex !== 2) ghostController.setSpeedTier(2);
        const gs = ghostController.getState();
        const targetPos = { x: 6.5, y: 16.5, z: 12.5 };
        const lerpK = Math.min(1, dt * 1.45);
        const nextPos = {
          x: gs.position.x + (targetPos.x - gs.position.x) * lerpK,
          y: gs.position.y + (targetPos.y - gs.position.y) * lerpK,
          z: gs.position.z + (targetPos.z - gs.position.z) * lerpK,
        };
        const lookYaw = Math.atan2(-(0 - nextPos.x), -(-12 - nextPos.z));
        let diffYaw = lookYaw - gs.yaw;
        while (diffYaw > Math.PI) diffYaw -= Math.PI * 2;
        while (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
        const nextYaw = gs.yaw + diffYaw * Math.min(1, dt * 3.2);
        const nextPitch = gs.pitch + (-0.48 - gs.pitch) * Math.min(1, dt * 3.0);
        ghostController.setPose(nextPos, nextYaw, nextPitch);
        walkPose.x = nextPos.x;
        walkPose.y = nextPos.y;
        walkPose.z = nextPos.z;
        walkPose.eyeY = nextPos.y;
        walkPose.yaw = nextYaw;
        walkPose.pitch = nextPitch;
        walkTelemetry.status = 'noclip';
        walkTelemetry.speed = ghostController.speedTier.speed;
        const under = walkCollider ? walkCollider.floorAt(nextPos.x, nextPos.z) : NaN;
        walkTelemetry.floorY = Number.isFinite(under) ? under : nextPos.y;
        syncWalkUI();
      } else {
        walkDemoState = null;
        walkTelemetry.speed = 0;
        syncWalkUI();
      }
    }
  }

  function getWalkTelemetry() {
    const gs = ghostController.getState();
    return {
      mode: appMode,
      ghost: gs.enabled,
      tierIndex: gs.tierIndex,
      speedTier: gs.speedTier.id,
      tierSpeed: gs.speedTier.speed,
      position: {
        x: Number(camera.position.x.toFixed(3)),
        y: Number(camera.position.y.toFixed(3)),
        z: Number(camera.position.z.toFixed(3)),
      },
      walkPose: {
        x: Number(walkPose.x.toFixed(3)),
        y: Number(walkPose.y.toFixed(3)),
        z: Number(walkPose.z.toFixed(3)),
        yaw: Number(walkPose.yaw.toFixed(3)),
        pitch: Number(walkPose.pitch.toFixed(3)),
      },
      floorY: Number(walkTelemetry.floorY.toFixed(3)),
      blocked: Boolean(walkTelemetry.blocked),
      sliding: Boolean(walkTelemetry.sliding),
      status: gs.enabled ? 'noclip' : walkTelemetry.status,
      speed: Number(walkTelemetry.speed.toFixed(2)),
      demo: walkDemoState?.kind || null,
      navSurfaceVisible: Boolean(walkNavSurfaceVisible),
    };
  }

  function syncWalkUI() {
    syncFixtureUI();
    const isWalk = appMode === 'walk';
    const isGhost = ghostController.enabled;
    const isDriving = Boolean(isWalk && playerVehicle?.driving);
    const canBoardCar = Boolean(isWalk && !isGhost && !isDriving && playerVehicle?.canBoard(walkPose));
    const lightsOn = Boolean(playerVehicle?.lights);
    const gs = ghostController.getState();

    walkOverlayGroup.visible = isWalk && walkNavSurfaceVisible;
    if (walkModeBadge) {
      walkModeBadge.textContent = isDriving ? t('walk_sub_drive') : isGhost ? t('walk_sub_ghost') : t('walk_sub_walk');
    }
    if (btnToggleDrive) {
      btnToggleDrive.setAttribute('aria-pressed', String(isDriving));
      btnToggleDrive.textContent = isDriving ? t('drive_exit') : t('drive_enter');
    }
    if (walkDriveActionsEl) {
      walkDriveActionsEl.hidden = !isDriving;
    }
    if (btnCarLights) {
      btnCarLights.setAttribute('aria-pressed', String(lightsOn));
      btnCarLights.textContent = lightsOn ? t('drive_lights_on') : t('drive_lights');
    }
    if (carPrompt) {
      const showPrompt = isWalk && !isGhost && (isDriving || (canBoardCar && !nearestFixture()));
      carPrompt.hidden = !showPrompt;
      carPrompt.dataset.driving = isDriving ? '1' : '0';
      if (showPrompt) {
        carPrompt.textContent = isDriving ? t('drive_prompt_controls') : t('drive_prompt_board');
      }
    }
    if (btnToggleGhost) {
      btnToggleGhost.setAttribute('aria-pressed', String(isGhost));
      const lbl = btnToggleGhost.querySelector('[data-i18n]');
      if (lbl) lbl.textContent = isGhost ? t('walk_exit_ghost') : t('walk_enter_ghost');
    }
    if (walkStatMode) {
      walkStatMode.textContent = isDriving ? t('walk_sub_drive') : isGhost ? t('walk_sub_ghost') : t('walk_sub_walk');
    }
    if (walkStatFloor) {
      const cleanFloor = Math.abs(walkTelemetry.floorY) < 0.005 ? 0 : walkTelemetry.floorY;
      walkStatFloor.textContent = Number.isFinite(walkTelemetry.floorY)
        ? `${cleanFloor.toFixed(2)} m`
        : '—';
    }
    if (walkStatCollision) {
      const colState = isGhost ? 'noclip' : walkTelemetry.status;
      walkStatCollision.dataset.state = colState;
      walkStatCollision.textContent =
        colState === 'noclip'
          ? t('walk_col_noclip')
          : colState === 'blocked'
            ? t('walk_col_blocked')
            : t('walk_col_clear');
    }
    if (walkStatSpeed) {
      const displaySpeed = isGhost ? gs.speedTier.speed : (walkTelemetry.speed > 0.05 ? walkTelemetry.speed : WALK_SPEED);
      walkStatSpeed.textContent = `${displaySpeed.toFixed(1)} m/s`;
    }
    if (walkGhostTiersEl) {
      walkGhostTiersEl.hidden = !isGhost;
    }
    document.querySelectorAll('[data-ghost-tier]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.ghostTier) === gs.tierIndex));
    });
    document.querySelectorAll('[data-walk-demo]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(walkDemoState?.kind === btn.dataset.walkDemo));
    });
    if (toggleWalkNavSurfaceBtn) {
      toggleWalkNavSurfaceBtn.setAttribute('aria-pressed', String(walkNavSurfaceVisible));
    }
  }

  // =========================================================================
  // Day 4 Auto-Nav Scanner, A* Walk Grid & X-Ray 3D Overlays
  // =========================================================================
  const autoNavGroup = new Group();
  autoNavGroup.name = 'day4_autonav_overlays';
  autoNavGroup.visible = false;
  autoNavGroup.userData.__ignoreStats = true;
  autoNavGroup.userData.ciwNavigationExcluded = true;
  scene.add(autoNavGroup);

  const navGridGroup = new Group();
  navGridGroup.name = 'autonav_walk_grid';
  const navZonesGroup = new Group();
  navZonesGroup.name = 'autonav_zones_obstacles';
  const navPathGroup = new Group();
  navPathGroup.name = 'autonav_astar_path';
  const navBotGroup = new Group();
  navBotGroup.name = 'autonav_guide_bot_layer';
  navBotGroup.visible = false;
  navBotGroup.userData.__ignoreStats = true;
  navBotGroup.userData.ciwNavigationExcluded = true;
  scene.add(navBotGroup);
  const navRippleGroup = new Group();
  navRippleGroup.name = 'autonav_click_ripples';
  const navSweepGroup = new Group();
  navSweepGroup.name = 'autonav_scan_sweep';
  autoNavGroup.add(navGridGroup, navZonesGroup, navPathGroup, navRippleGroup, navSweepGroup);

  const autoNavLayers = {
    grid: false,
    zones: false,
    path: true,
    xray: false,
  };
  let autoNavReady = false;
  let autoNavSnapshot = null;
  let autoNavGrid = null;
  let autoNavGroundMeshes = [];
  let autoNavWallMeshes = [];
  let autoNavWalkCells = []; // [{ x, y, z, normDist, colorHex }]
  let autoNavGridMesh = null;
  let autoNavScanMs = 0;
  let autoNavActiveRoute = requestedRoute && AUTONAV_ROUTES[requestedRoute] ? requestedRoute : 'cross_street';
  let autoNavActiveGuide = null; // 'store' | 'bank' | 'bar' | 'overpass' | null
  let autoNavActiveCam = requestedRoute ? 'aerial' : 'street';
  let autoNavFollowGuide = false;
  let autoNavBotVisible = true;
  let autoNavCurrentPath = null; // { routeKey, status, waypoints, segments, totalLength, from, to, loop }
  let autoNavBot = null; // Natural human guide NPC with LocomotionMixer mocap
  let autoNavNpcLoadingPromise = null;
  let autoNavGoalRing = null;
  const activeNavRipples = [];
  let autoNavScanReveal = 1.0;
  let autoNavScanAnimActive = false;
  let autoNavScanAnimDuration = 1.8;
  let autoNavSweepMesh = null;
  let followCamYaw = 0;
  let followCamInitialized = false;
  let followCamBackDist = 2.65;
  let followCamHeight = 1.66;
  let followCamSideOffset = 0.24;

  // Natural NPC dialogue prompt state ('hidden' | 'offer' | 'arrived')
  const npcPromptEl = document.getElementById('npc-guide-prompt');
  const npcPromptSpeakerEl = document.getElementById('npc-prompt-speaker');
  const npcPromptTextEl = document.getElementById('npc-prompt-text');
  const npcPromptDestinationsEl = document.getElementById('npc-prompt-destinations');
  const npcPromptActionsEl = document.getElementById('npc-prompt-actions');
  const npcPromptYesBtn = document.getElementById('npc-prompt-yes');
  const npcPromptNoBtn = document.getElementById('npc-prompt-no');
  const demoCursorEl = document.getElementById('demo-cursor');
  const npcPromptState = {
    mode: 'hidden', // 'hidden' | 'offer' | 'arrived'
    destKey: 'bank',
    autoHideTimer: 0,
  };

  const _navDummy = new Object3D();
  const _navColor = new Color();
  const _navRaycaster = new Raycaster();
  const _navNdc = new Vector2();
  const _navDown = new Vector3(0, -1, 0);
  const _navOrigin = new Vector3();
  const _navNormalMat = new Matrix3();
  const _navWorldNormal = new Vector3();
  const _followPivot = new Vector3();
  const _followDesiredPos = new Vector3();
  const _followDesiredTarget = new Vector3();
  const _followRayDir = new Vector3();

  function disposeGroupChildren(group) {
    while (group.children.length) {
      const child = group.children.pop();
      disposeModelAssets(child);
    }
  }

  function buildAutoNavQueries(root, groundMeshes, obstacleBoxes, floorY, walkBounds) {
    const minValidY = floorY - 0.65;
    const maxValidY = floorY + 1.25;
    const wallMinY = floorY + 0.28;
    const wallMaxY = floorY + 1.75;
    const pad = 1.2;
    const bMinX = walkBounds.minX - pad;
    const bMaxX = walkBounds.maxX + pad;
    const bMinZ = walkBounds.minZ - pad;
    const bMaxZ = walkBounds.maxZ + pad;

    const bucketKey = (ix, iz) => `${ix},${iz}`;
    const groundBuckets = new Map();
    const wallBuckets = new Map();
    const groundSet = new Set(groundMeshes);

    const a = new Vector3();
    const b = new Vector3();
    const c = new Vector3();
    const ab = new Vector3();
    const ac = new Vector3();
    const cross = new Vector3();
    const meshBox = new Box3();

    function indexMeshTriangles(mesh, isGround) {
      const geom = mesh.geometry;
      const pos = geom?.getAttribute('position');
      if (!pos || !pos.array?.length) return;
      if (!geom.boundingBox) geom.computeBoundingBox();
      meshBox.copy(geom.boundingBox).applyMatrix4(mesh.matrixWorld);
      if (
        meshBox.max.x < bMinX || meshBox.min.x > bMaxX ||
        meshBox.max.z < bMinZ || meshBox.min.z > bMaxZ
      ) return;
      if (isGround && (meshBox.max.y < minValidY || meshBox.min.y > maxValidY)) return;
      if (!isGround && (meshBox.max.y < wallMinY || meshBox.min.y > wallMaxY)) return;

      const idx = geom.index;
      const triCount = Math.floor((idx ? idx.count : pos.count) / 3);
      const mat = mesh.matrixWorld;
      for (let t = 0; t < triCount; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3;
        const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(mat);
        b.fromBufferAttribute(pos, i1).applyMatrix4(mat);
        c.fromBufferAttribute(pos, i2).applyMatrix4(mat);

        const tMinX = Math.min(a.x, b.x, c.x);
        const tMaxX = Math.max(a.x, b.x, c.x);
        const tMinZ = Math.min(a.z, b.z, c.z);
        const tMaxZ = Math.max(a.z, b.z, c.z);
        if (tMaxX < bMinX || tMinX > bMaxX || tMaxZ < bMinZ || tMinZ > bMaxZ) continue;

        const tMinY = Math.min(a.y, b.y, c.y);
        const tMaxY = Math.max(a.y, b.y, c.y);
        ab.subVectors(b, a);
        ac.subVectors(c, a);
        cross.crossVectors(ab, ac);
        const len = cross.length();
        if (len < 1e-6) continue;
        const ny = cross.y / len;

        if (isGround) {
          if (ny < 0.7 || tMaxY < minValidY || tMinY > maxValidY) continue;
          const rec = {
            ax: a.x, ay: a.y, az: a.z,
            bx: b.x, by: b.y, bz: b.z,
            cx: c.x, cy: c.y, cz: c.z,
            minX: tMinX, maxX: tMaxX, minZ: tMinZ, maxZ: tMaxZ,
          };
          const x0 = Math.floor(Math.max(bMinX, tMinX));
          const x1 = Math.floor(Math.min(bMaxX, tMaxX));
          const z0 = Math.floor(Math.max(bMinZ, tMinZ));
          const z1 = Math.floor(Math.min(bMaxZ, tMaxZ));
          for (let ix = x0; ix <= x1; ix++) {
            for (let iz = z0; iz <= z1; iz++) {
              const k = bucketKey(ix, iz);
              let list = groundBuckets.get(k);
              if (!list) { list = []; groundBuckets.set(k, list); }
              list.push(rec);
            }
          }
        } else {
          // Vertical structural walls, storefront mullions & columns blocking human passage.
          if (Math.abs(ny) >= 0.72 || tMaxY < wallMinY || tMinY > wallMaxY) continue;
          const tri = new Triangle(a.clone(), b.clone(), c.clone());
          const rec = { tri, stamp: 0 };
          const x0 = Math.floor(Math.max(bMinX, tMinX));
          const x1 = Math.floor(Math.min(bMaxX, tMaxX));
          const z0 = Math.floor(Math.max(bMinZ, tMinZ));
          const z1 = Math.floor(Math.min(bMaxZ, tMaxZ));
          for (let ix = x0; ix <= x1; ix++) {
            for (let iz = z0; iz <= z1; iz++) {
              const k = bucketKey(ix, iz);
              let list = wallBuckets.get(k);
              if (!list) { list = []; wallBuckets.set(k, list); }
              list.push(rec);
            }
          }
        }
      }
    }

    for (const mesh of groundMeshes) {
      indexMeshTriangles(mesh, true);
    }

    root.traverseVisible(node => {
      if (!node.isMesh || node.isInstancedMesh || node.isSkinnedMesh) return;
      if (node.name === 'far_city_ground_plane' || node.name === 'manhattan_skyline' || node.name === 'veh_templates') return;
      for (let p = node; p; p = p.parent) {
        if (p.userData?.ciwNavigationExcluded) return;
      }
      indexMeshTriangles(node, false);
    });

    // Keep only obstacle boxes overlapping walkBounds and body height.
    const localObstacles = obstacleBoxes.filter(box =>
      box.max.x >= bMinX && box.min.x <= bMaxX &&
      box.max.z >= bMinZ && box.min.z <= bMaxZ &&
      box.max.y >= wallMinY && box.min.y <= wallMaxY
    );

    const bodyBox = new Box3();
    let queryStamp = 0;

    return {
      raycastGround(x, z) {
        const list = groundBuckets.get(bucketKey(Math.floor(x), Math.floor(z)));
        if (!list) return null;
        let bestY = null;
        for (let i = 0; i < list.length; i++) {
          const t = list[i];
          if (x < t.minX || x > t.maxX || z < t.minZ || z > t.maxZ) continue;
          const v0x = t.cx - t.ax;
          const v0z = t.cz - t.az;
          const v1x = t.bx - t.ax;
          const v1z = t.bz - t.az;
          const v2x = x - t.ax;
          const v2z = z - t.az;
          const denom = v0x * v1z - v1x * v0z;
          if (Math.abs(denom) < 1e-8) continue;
          const inv = 1 / denom;
          const u = (v2x * v1z - v1x * v2z) * inv;
          const v = (v0x * v2z - v2x * v0z) * inv;
          if (u >= -1e-4 && v >= -1e-4 && u + v <= 1 + 1e-4) {
            const y = t.ay + u * (t.cy - t.ay) + v * (t.by - t.ay);
            if (y >= minValidY && y <= maxValidY && (bestY === null || y > bestY)) {
              bestY = y;
            }
          }
        }
        return bestY;
      },
      hasBodyClearance(point, radius = 0.35, height = 1.7) {
        const minX = point.x - radius;
        const maxX = point.x + radius;
        const minY = point.y + 0.28;
        const maxY = point.y + height;
        const minZ = point.z - radius;
        const maxZ = point.z + radius;
        for (let i = 0; i < localObstacles.length; i++) {
          const box = localObstacles[i];
          if (
            maxX > box.min.x && minX < box.max.x &&
            maxY > box.min.y && minY < box.max.y &&
            maxZ > box.min.z && minZ < box.max.z
          ) {
            return false;
          }
        }
        bodyBox.min.set(minX, minY, minZ);
        bodyBox.max.set(maxX, maxY, maxZ);
        const stamp = ++queryStamp;
        const x0 = Math.floor(minX);
        const x1 = Math.floor(maxX);
        const z0 = Math.floor(minZ);
        const z1 = Math.floor(maxZ);
        for (let ix = x0; ix <= x1; ix++) {
          for (let iz = z0; iz <= z1; iz++) {
            const list = wallBuckets.get(bucketKey(ix, iz));
            if (!list) continue;
            for (let j = 0; j < list.length; j++) {
              const rec = list[j];
              if (rec.stamp === stamp) continue;
              rec.stamp = stamp;
              if (bodyBox.intersectsTriangle(rec.tri)) return false;
            }
          }
        }
        return true;
      },
    };
  }

  function appendBoxEdges(outVerts, minX, minY, minZ, maxX, maxY, maxZ) {
    const c = [
      [minX, minY, minZ], [maxX, minY, minZ], [maxX, minY, maxZ], [minX, minY, maxZ],
      [minX, maxY, minZ], [maxX, maxY, minZ], [maxX, maxY, maxZ], [minX, maxY, maxZ],
    ];
    const pairs = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    for (const [a, b] of pairs) {
      outVerts.push(c[a][0], c[a][1], c[a][2], c[b][0], c[b][1], c[b][2]);
    }
  }

  function buildSweepVisual() {
    disposeGroupChildren(navSweepGroup);
    const spanX = AUTONAV_WALK_BOUNDS.maxX - AUTONAV_WALK_BOUNDS.minX;
    const beamGroup = new Group();

    // 1. White-hot leading laser bar skimming the street floor.
    const coreBar = new Mesh(
      new BoxGeometry(spanX, 0.14, 0.24),
      new MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.98,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    coreBar.position.set(0, 0.10, 0);
    coreBar.renderOrder = 8;
    beamGroup.add(coreBar);

    // 2. Dual-band glowing floor wake trailing behind the scan front (+Z is south/behind).
    const innerWake = new Mesh(
      new PlaneGeometry(spanX, 1.3),
      new MeshBasicMaterial({
        color: 0x67fff6,
        transparent: true,
        opacity: 0.72,
        side: DoubleSide,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    innerWake.rotation.x = -Math.PI / 2;
    innerWake.position.set(0, 0.08, 0.65);
    innerWake.renderOrder = 7;
    beamGroup.add(innerWake);

    const outerWake = new Mesh(
      new PlaneGeometry(spanX, 4.2),
      new MeshBasicMaterial({
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.36,
        side: DoubleSide,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    outerWake.rotation.x = -Math.PI / 2;
    outerWake.position.set(0, 0.07, 2.2);
    outerWake.renderOrder = 6;
    beamGroup.add(outerWake);

    // 3. Tall dual-layer holographic light curtain sweeping over storefronts & street props.
    const lowCurtain = new Mesh(
      new PlaneGeometry(spanX, 3.8),
      new MeshBasicMaterial({
        color: 0x38f8ff,
        transparent: true,
        opacity: 0.34,
        side: DoubleSide,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    lowCurtain.position.set(0, 1.9, 0);
    lowCurtain.renderOrder = 7;
    beamGroup.add(lowCurtain);

    const highCurtain = new Mesh(
      new PlaneGeometry(spanX, 9.6),
      new MeshBasicMaterial({
        color: 0x0284c7,
        transparent: true,
        opacity: 0.16,
        side: DoubleSide,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    highCurtain.position.set(0, 4.8, 0);
    highCurtain.renderOrder = 6;
    beamGroup.add(highCurtain);

    // 4. Horizontal lidar rails + vertical holographic tick pillars along the beam front.
    const railMat = new MeshBasicMaterial({
      color: 0xa5f3fc,
      transparent: true,
      opacity: 0.78,
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    for (const ry of [1.75, 3.8, 7.2]) {
      const rail = new Mesh(new BoxGeometry(spanX, 0.055, 0.055), railMat);
      rail.position.set(0, ry, 0);
      rail.renderOrder = 8;
      beamGroup.add(rail);
    }

    const pillarGeo = new BoxGeometry(0.055, 5.6, 0.055);
    const pillarMat = new MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.56,
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    for (let px = -spanX * 0.48; px <= spanX * 0.48; px += 2.6) {
      const pillar = new Mesh(pillarGeo, pillarMat);
      pillar.position.set(px, 2.8, 0);
      pillar.renderOrder = 7;
      beamGroup.add(pillar);
    }

    beamGroup.visible = false;
    navSweepGroup.add(beamGroup);
    autoNavSweepMesh = beamGroup;
  }

  const _scanFlashColor = new Color(0xffffff);

  function setAutoNavScanReveal(progress) {
    const p = Math.max(0, Math.min(1, Number(progress)));
    autoNavScanReveal = p;
    if (autoNavGridMesh && autoNavWalkCells.length) {
      const band = 0.11;
      for (let i = 0; i < autoNavWalkCells.length; i++) {
        const cell = autoNavWalkCells[i];
        let s = 1;
        let lift = 0;
        let flash = 0;
        if (p < 0.999) {
          const edge = (p - cell.normDist + band) / band;
          if (edge <= 0) {
            s = 0.0001;
          } else if (edge < 1) {
            // Kinetic wave-front ripple: tile pops up and flashes bright cyan-white as the beam passes.
            const smooth = edge * edge * (3 - 2 * edge);
            const crest = Math.sin(edge * Math.PI);
            s = smooth * (1 + 0.42 * crest);
            lift = 0.30 * crest;
            flash = crest;
          }
        }
        _navDummy.position.set(cell.x, cell.y + 0.055 + lift, cell.z);
        _navDummy.rotation.set(-Math.PI / 2, 0, 0);
        _navDummy.scale.set(s, s, 1);
        _navDummy.updateMatrix();
        autoNavGridMesh.setMatrixAt(i, _navDummy.matrix);
        _navColor.setHex(cell.colorHex);
        if (flash > 0.01) {
          _navColor.lerp(_scanFlashColor, flash * 0.85);
        }
        autoNavGridMesh.setColorAt(i, _navColor);
      }
      autoNavGridMesh.instanceMatrix.needsUpdate = true;
      if (autoNavGridMesh.instanceColor) autoNavGridMesh.instanceColor.needsUpdate = true;
    }
    if (autoNavSweepMesh) {
      const showSweep = appMode === 'autonav' && autoNavLayers.grid && p > 0.005 && p < 0.995;
      autoNavSweepMesh.visible = showSweep;
      if (showSweep) {
        const z = AUTONAV_WALK_BOUNDS.maxZ - p * (AUTONAV_WALK_BOUNDS.maxZ - AUTONAV_WALK_BOUNDS.minZ);
        autoNavSweepMesh.position.set(0, 0, z);
      }
    }
  }

  function syncXrayDimState() {
    if (dioramaMode) return;
    const active = appMode === 'autonav' && autoNavLayers.xray;
    atmosphere.setDioramaSuppressed(active);
    if (active) {
      scene.background.copy(XRAY_DIM_BG);
      scene.fog.color.copy(XRAY_DIM_FOG);
      scene.fog.density = 0.00055;
      sun.intensity = 0.42;
      atmosphere.setInteriorBlend({ envScale: 0.18, hemiScale: 0.22, exposureOffset: -0.46 });
    } else {
      atmosphere.setParams({ preset: atmosphere.state.preset });
      updateInteriorExposure();
    }
  }

  function buildAutoNavOverlays(snapshot, grid, { animateScan = false } = {}) {
    disposeGroupChildren(navGridGroup);
    disposeGroupChildren(navZonesGroup);
    buildSweepVisual();

    // 1. Walk Grid InstancedMesh (crisp glowing tiles, zero Z-fighting, WebGPU-safe size).
    const cells = [];
    const half = AUTONAV_CELL_SIZE * 0.5;
    const zSpan = Math.max(0.01, AUTONAV_WALK_BOUNDS.maxZ - AUTONAV_WALK_BOUNDS.minZ);
    const floorY = snapshot.floor?.floorY ?? 0;
    for (let x = AUTONAV_WALK_BOUNDS.minX + half; x <= AUTONAV_WALK_BOUNDS.maxX - half; x += AUTONAV_CELL_SIZE) {
      for (let z = AUTONAV_WALK_BOUNDS.minZ + half; z <= AUTONAV_WALK_BOUNDS.maxZ - half; z += AUTONAV_CELL_SIZE) {
        const projected = grid.project({ x, y: floorY, z });
        if (!projected) continue;
        if (Math.hypot(projected.x - x, projected.z - z) > AUTONAV_CELL_SIZE * 0.55) continue;
        const isInterior = projected.x < -8.65 || projected.x > 8.65;
        const isRoad = projected.y < floorY - 0.06;
        const colorHex = isInterior ? 0x34f5c5 : isRoad ? 0x0ea5e9 : 0x22f3e6;
        const normDist = Math.max(0, Math.min(1, (AUTONAV_WALK_BOUNDS.maxZ - projected.z) / zSpan));
        cells.push({ x: projected.x, y: projected.y, z: projected.z, normDist, colorHex });
      }
    }
    autoNavWalkCells = cells;

    if (cells.length > 0) {
      const tileSize = AUTONAV_CELL_SIZE * 0.66;
      const tileGeo = new PlaneGeometry(tileSize, tileSize);
      const tileMat = new MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.76,
        depthWrite: false,
        toneMapped: false,
      });
      const inst = new InstancedMesh(tileGeo, tileMat, cells.length);
      inst.name = 'autonav_walk_cells_instanced';
      inst.renderOrder = 2;
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        _navDummy.position.set(c.x, c.y + 0.055, c.z);
        _navDummy.rotation.set(-Math.PI / 2, 0, 0);
        _navDummy.scale.set(1, 1, 1);
        _navDummy.updateMatrix();
        inst.setMatrixAt(i, _navDummy.matrix);
        _navColor.setHex(c.colorHex);
        inst.setColorAt(i, _navColor);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      navGridGroup.add(inst);
      autoNavGridMesh = inst;
    } else {
      autoNavGridMesh = null;
    }

    // 2. Color-coded Zones + Merged Obstacle Wireframes.
    const zonePalette = [0xf59e0b, 0x38bdf8, 0xf472b6, 0xa78bfa, 0x34d399];
    snapshot.zones.forEach((zone, idx) => {
      const aabb = zone.aabb || {
        min: { x: -8.8, y: floorY - 0.16, z: AUTONAV_WALK_BOUNDS.minZ },
        max: { x: 8.8, y: floorY + 0.35, z: AUTONAV_WALK_BOUNDS.maxZ },
      };
      const hex = zonePalette[idx % zonePalette.length];
      const w = Math.max(0.2, aabb.max.x - aabb.min.x);
      const h = Math.max(0.2, Math.min(6.2, aabb.max.y - aabb.min.y));
      const d = Math.max(0.2, aabb.max.z - aabb.min.z);
      const cx = (aabb.min.x + aabb.max.x) * 0.5;
      const cy = aabb.min.y + h * 0.5;
      const cz = (aabb.min.z + aabb.max.z) * 0.5;

      const boxVerts = [];
      appendBoxEdges(boxVerts, aabb.min.x, aabb.min.y + 0.04, aabb.min.z, aabb.max.x, aabb.min.y + h, aabb.max.z);
      const lineGeo = new BufferGeometry();
      lineGeo.setAttribute('position', new Float32BufferAttribute(boxVerts, 3));
      const lineMat = new LineBasicMaterial({ color: hex, transparent: true, opacity: 0.94, toneMapped: false });
      const wireframe = new LineSegments(lineGeo, lineMat);
      wireframe.renderOrder = 3;
      navZonesGroup.add(wireframe);

      // Subtle translucent tinted floor footprint for immediate zone readability.
      const padGeo = new PlaneGeometry(w - 0.12, d - 0.12);
      const padMat = new MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: zone.aabb ? 0.12 : 0.04,
        side: DoubleSide,
        depthWrite: false,
        toneMapped: false,
      });
      const pad = new Mesh(padGeo, padMat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(cx, Math.max(floorY, aabb.min.y) + 0.032, cz);
      pad.renderOrder = 1;
      navZonesGroup.add(pad);

      // Corner vertical highlight rails for explicit room zones so 1080p renders pop cleanly.
      if (zone.aabb) {
        const railMat = new MeshBasicMaterial({
          color: hex,
          transparent: true,
          opacity: 0.82,
          blending: AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        });
        const railGeo = new BoxGeometry(0.055, h, 0.055);
        for (const rx of [aabb.min.x, aabb.max.x]) {
          for (const rz of [aabb.min.z, aabb.max.z]) {
            const rail = new Mesh(railGeo, railMat);
            rail.position.set(rx, cy, rz);
            navZonesGroup.add(rail);
          }
        }
      }
    });

    // Single-draw-call merged coral wireframes for all detected obstacle objects inside walkBounds.
    const obstacleVerts = [];
    for (const obj of snapshot.objects) {
      if (obj.affordances?.isObstacle === false || !obj.aabb) continue;
      const { min, max, center } = obj.aabb;
      if (
        center.x < AUTONAV_WALK_BOUNDS.minX - 1 || center.x > AUTONAV_WALK_BOUNDS.maxX + 1 ||
        center.z < AUTONAV_WALK_BOUNDS.minZ - 1 || center.z > AUTONAV_WALK_BOUNDS.maxZ + 1
      ) continue;
      if (max.y < floorY - 0.3 || min.y > floorY + 2.8) continue;
      appendBoxEdges(obstacleVerts, min.x, Math.max(floorY - 0.14, min.y), min.z, max.x, Math.min(floorY + 2.6, max.y), max.z);
    }
    if (obstacleVerts.length > 0) {
      const obsGeo = new BufferGeometry();
      obsGeo.setAttribute('position', new Float32BufferAttribute(obstacleVerts, 3));
      const obsMat = new LineBasicMaterial({
        color: 0xfb7185,
        transparent: true,
        opacity: 0.78,
        toneMapped: false,
      });
      const obsLines = new LineSegments(obsGeo, obsMat);
      obsLines.name = 'autonav_obstacles_wireframe';
      obsLines.renderOrder = 3;
      navZonesGroup.add(obsLines);
    }

    if (animateScan) {
      autoNavScanAnimActive = true;
      setAutoNavScanReveal(0.01);
    } else {
      autoNavScanAnimActive = false;
      setAutoNavScanReveal(1.0);
    }
  }

  function shortestAngleDelta(from, to) {
    let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return diff;
  }

  function ensureAutoNavGuideBot() {
    if (autoNavBot) return autoNavBot;

    const root = new Group();
    root.name = 'autonav_guide_npc';
    root.userData.__ignoreStats = true;
    root.userData.ciwNavigationExcluded = true;
    navBotGroup.add(root);

    autoNavBot = {
      root,
      modelRoot: null,
      locomotion: null,
      loaded: false,
      dist: 0,
      speed: 0,
      targetSpeed: 1.85,
      yaw: AUTONAV_ENCOUNTER.npcYaw,
      targetYaw: AUTONAV_ENCOUNTER.npcYaw,
      moving: false,
      arrived: false,
      behavior: 'idle', // 'idle' | 'prompt' | 'nodding' | 'walking' | 'arrived'
      nodTimer: 0,
      pendingRoute: null,
      postureMood: 'calm',
      pendingGesture: null,
    };
    return autoNavBot;
  }

  async function ensureAutoNavHumanNpc() {
    const bot = ensureAutoNavGuideBot();
    if (bot.loaded) return bot;
    if (autoNavNpcLoadingPromise) return autoNavNpcLoadingPromise;

    autoNavNpcLoadingPromise = (async () => {
      const [gltf, mocapLib] = await Promise.all([
        loader.loadAsync(AUTONAV_NPC_MODEL_URL),
        loadStreetMocap(AUTONAV_NPC_MOCAP_URL),
      ]);

      const modelRoot = gltf.scene;
      modelRoot.name = 'autonav_npc_office';
      const skeletonSet = new Set();
      modelRoot.traverse(node => {
        node.userData.__ignoreStats = true;
        node.userData.ciwNavigationExcluded = true;
        // Hide hand-held briefcase prop so gestures and walking arms stay completely natural.
        if (/briefcase|公文包/i.test(node.name || '')) {
          node.visible = false;
        }
        if (node.isMesh) {
          node.castShadow = true;
          node.receiveShadow = true;
          if (node.isSkinnedMesh) {
            node.frustumCulled = false;
            if (node.skeleton) skeletonSet.add(node.skeleton);
          }
        }
      });

      bot.root.add(modelRoot);
      bot.root.updateMatrixWorld(true);

      const locomotion = new LocomotionMixer(gltf, mocapLib, { groundY: bot.root.position.y });
      // Pre-warm natural mocap clips so first transition has zero frame hitch.
      for (const clipName of ['idle_neutral', 'walk', 'walk_brisk']) {
        try { locomotion.play(clipName, 0, false); } catch { /* ignore */ }
      }
      locomotion.play('idle_neutral', 0, false);
      locomotion.update(1 / 60, null, { ik: true, posture: { mood: 'happy', moving: false } });

      bot.modelRoot = modelRoot;
      bot.skeletons = [...skeletonSet];
      bot.faceMeshes = [];
      modelRoot.traverse(node => {
        if (node.isMesh && node.morphTargetDictionary && node.morphTargetInfluences) {
          bot.faceMeshes.push(node);
        }
      });
      bot.faceState = { clock: 0, blinkTimer: 1.8, expression: 'calm', speaking: false, weights: {} };
      bot.gesturePose = null;
      bot.gestureElapsed = 0;
      bot.gestureDuration = 0;
      bot.seated = false;
      bot.locomotion = locomotion;
      bot.loaded = true;
      for (const skel of bot.skeletons) skel.update();
      applyAutoNavNpcAnimState(bot);
      return bot;
    })().catch(err => {
      console.error('[FreeBlock Day 4] Failed to load human guide NPC:', err);
      autoNavNpcLoadingPromise = null;
      return bot;
    });

    return autoNavNpcLoadingPromise;
  }

  function applyAutoNavNpcAnimState(bot) {
    if (!bot?.locomotion) return;
    if (bot.behavior === 'prompt') {
      bot.locomotion.speed = 0;
      bot.locomotion.play('idle_neutral', 0.22, false);
      bot.locomotion.play('wave_greet', 0.28, true);
      bot.postureMood = 'happy';
    } else if (bot.behavior === 'nodding') {
      bot.locomotion.speed = 0;
      bot.locomotion.play('idle_neutral', 0.15, false);
      bot.locomotion.play('nod_agree', 0.14, true);
      bot.postureMood = 'happy';
    } else if (bot.behavior === 'walking') {
      bot.locomotion.play(null, 0.22, true);
      const clip = bot.targetSpeed >= 1.25 ? 'walk_brisk' : 'walk';
      bot.locomotion.play(clip, 0.22, false);
      bot.locomotion.speed = Math.max(0.5, bot.speed);
      bot.postureMood = 'calm';
    } else if (bot.behavior === 'arrived') {
      bot.locomotion.speed = 0;
      bot.locomotion.play('idle_neutral', 0.28, false);
      bot.locomotion.play('nod_agree', 0.22, true);
      bot.postureMood = 'happy';
    } else {
      bot.locomotion.speed = 0;
      bot.locomotion.play(null, 0.25, true);
      bot.locomotion.play('idle_neutral', 0.25, false);
      bot.postureMood = 'calm';
    }
  }

  function syncNpcPromptUI() {
    if (!npcPromptEl) return;
    const shouldShow = (appMode === 'walk' || appMode === 'autonav') && npcPromptState.mode !== 'hidden';
    npcPromptEl.hidden = !shouldShow;
    if (!shouldShow || npcPromptState.mode === 'reaction') return;

    const destKey = AUTONAV_DESTINATIONS[npcPromptState.destKey] ? npcPromptState.destKey : 'bank';
    if (npcPromptSpeakerEl) npcPromptSpeakerEl.textContent = t('npc_speaker');

    if (npcPromptState.mode === 'pick') {
      if (npcPromptTextEl) npcPromptTextEl.textContent = t('npc_pick_dest');
      if (npcPromptDestinationsEl) npcPromptDestinationsEl.hidden = false;
      if (npcPromptActionsEl) npcPromptActionsEl.hidden = true;
    } else if (npcPromptState.mode === 'offer') {
      if (npcPromptTextEl) npcPromptTextEl.textContent = t(`npc_offer_${destKey}`);
      if (npcPromptYesBtn) npcPromptYesBtn.textContent = t('npc_yes');
      if (npcPromptNoBtn) npcPromptNoBtn.textContent = t('npc_no');
      if (npcPromptDestinationsEl) npcPromptDestinationsEl.hidden = true;
      if (npcPromptActionsEl) npcPromptActionsEl.hidden = false;
    } else if (npcPromptState.mode === 'arrived') {
      if (npcPromptTextEl) npcPromptTextEl.textContent = t(`npc_arrived_${destKey}`);
      if (npcPromptDestinationsEl) npcPromptDestinationsEl.hidden = appMode !== 'walk';
      if (npcPromptActionsEl) npcPromptActionsEl.hidden = appMode === 'walk';
      if (npcPromptYesBtn) npcPromptYesBtn.textContent = t('npc_explore_anywhere');
      if (npcPromptNoBtn) npcPromptNoBtn.textContent = t('npc_stay_here');
    }
  }

  function showNpcDestPicker() {
    const bot = ensureAutoNavGuideBot();
    if (bot?.loaded) {
      const dx = camera.position.x - bot.root.position.x;
      const dz = camera.position.z - bot.root.position.z;
      bot.targetYaw = Math.atan2(dx, dz);
      bot.yaw = bot.targetYaw;
      bot.root.rotation.y = bot.yaw;
      if (!bot.moving) {
        bot.behavior = 'prompt';
        applyAutoNavNpcAnimState(bot);
      }
    }
    npcPromptState.mode = 'pick';
    npcPromptState.autoHideTimer = 0;
    syncNpcPromptUI();
  }

  function handleWalkCanvasClick(e) {
    if (appMode !== 'walk' || playerVehicle?.driving || !autoNavBot?.loaded || !navBotGroup.visible) return false;
    const rect = canvas.getBoundingClientRect();
    const ndc = new Vector2(
      ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1,
    );
    const raycaster = new Raycaster();
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObject(navBotGroup, true);
    let hitNpc = hits.length > 0;
    if (!hitNpc) {
      // Generous vertical body cylinder hit test around Alex so clicking him feels effortless.
      const npcPos = autoNavBot.root.position;
      const origin = raycaster.ray.origin;
      const dir = raycaster.ray.direction;
      for (const sampleY of [0.5, 1.0, 1.5]) {
        const pt = new Vector3(npcPos.x, npcPos.y + sampleY, npcPos.z);
        const toPt = pt.clone().sub(origin);
        const proj = toPt.dot(dir);
        if (proj > 0.2 && proj < 32) {
          const closest = origin.clone().addScaledVector(dir, proj);
          if (closest.distanceTo(pt) < 0.62) {
            hitNpc = true;
            break;
          }
        }
      }
    }
    if (hitNpc) {
      stopWalkDemo();
      showNpcDestPicker();
      return true;
    }
    if (npcPromptState.mode !== 'hidden') {
      hideNpcPrompt();
    }
    // Click anywhere on the road, sidewalk, or shop interior -> Alex walks straight there via live A*!
    handleAutoNavCanvasClick(e);
    return true;
  }

  function hideNpcPrompt() {
    npcPromptState.mode = 'hidden';
    npcPromptState.autoHideTimer = 0;
    npcPromptYesBtn?.classList.remove('is-clicking');
    syncNpcPromptUI();
  }

  function showNpcGuideOffer(destKey = 'bank', { instantCamera = false, repositionNpc = true } = {}) {
    const key = AUTONAV_DESTINATIONS[destKey] ? destKey : 'bank';
    const bot = ensureAutoNavGuideBot();
    autoNavFollowGuide = false;
    autoNavActiveGuide = null;
    autoNavActiveCam = 'street';
    autoNavCurrentPath = null;
    disposeGroupChildren(navPathGroup);
    autoNavGoalRing = null;

    if (repositionNpc) {
      const anchor = resolveWalkableAnchor(AUTONAV_ENCOUNTER.npcPos) || AUTONAV_ENCOUNTER.npcPos;
      bot.root.position.set(anchor.x, anchor.y, anchor.z);
      bot.yaw = AUTONAV_ENCOUNTER.npcYaw;
      bot.targetYaw = AUTONAV_ENCOUNTER.npcYaw;
      bot.root.rotation.y = bot.yaw;
      bot.dist = 0;
      bot.speed = 0;
      bot.moving = false;
      bot.arrived = false;
    }

    bot.behavior = 'prompt';
    bot.nodTimer = 0;
    bot.pendingRoute = null;
    applyAutoNavNpcAnimState(bot);

    npcPromptState.mode = 'offer';
    npcPromptState.destKey = key;
    npcPromptState.autoHideTimer = 0;

    const isPortrait = window.innerHeight > window.innerWidth;
    const camCfg = isPortrait ? AUTONAV_ENCOUNTER.cameraPortrait : AUTONAV_ENCOUNTER.camera;
    easeCameraTo(camCfg, { instant: instantCamera, duration: 0.72 });
    syncAutoNavUI();
    syncNpcPromptUI();
  }

  function acceptNpcGuideOffer({ speed = 2.35, nodDuration = 0.34 } = {}) {
    const destKey = AUTONAV_DESTINATIONS[npcPromptState.destKey] ? npcPromptState.destKey : 'bank';
    hideNpcPrompt();
    const bot = ensureAutoNavGuideBot();
    const path = guideAutoNavTo(destKey, {
      showFeedback: true,
      speed,
      instantCamera: false,
      startWithNod: nodDuration > 0,
      nodDuration,
    });
    return path;
  }

  function dismissNpcGuideOffer() {
    hideNpcPrompt();
    const bot = ensureAutoNavGuideBot();
    if (bot.behavior === 'prompt') {
      bot.behavior = 'idle';
      applyAutoNavNpcAnimState(bot);
    }
  }

  function showNpcArrivalPrompt(destKey = 'bank') {
    if (toastEl) toastEl.hidden = true;
    npcPromptState.mode = 'arrived';
    npcPromptState.destKey = AUTONAV_DESTINATIONS[destKey] ? destKey : 'bank';
    npcPromptState.autoHideTimer = 0;
    syncNpcPromptUI();
  }

  function setDemoCursor(x, y, { visible = true, clicking = false } = {}) {
    if (!demoCursorEl) return;
    demoCursorEl.hidden = !visible;
    if (visible) {
      demoCursorEl.style.left = `${x}px`;
      demoCursorEl.style.top = `${y}px`;
    }
    demoCursorEl.classList.toggle('is-clicking', Boolean(clicking));
    npcPromptYesBtn?.classList.toggle('is-clicking', Boolean(clicking));
  }

  function clearAutoNavRipples() {
    for (let i = activeNavRipples.length - 1; i >= 0; i--) {
      const r = activeNavRipples[i];
      r.group.parent?.remove(r.group);
      disposeModelAssets(r.group);
    }
    activeNavRipples.length = 0;
  }

  function spawnAutoNavClickRipple(x, y, z) {
    const group = new Group();
    group.name = 'autonav_click_ripple';
    group.position.set(x, y + 0.05, z);

    const outerMat = new MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.90,
      side: DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    const outerRing = new Mesh(new RingGeometry(0.18, 0.30, 36), outerMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.renderOrder = 7;

    const innerMat = new MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      side: DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    const innerRing = new Mesh(new RingGeometry(0.12, 0.20, 32), innerMat);
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.01;
    innerRing.renderOrder = 7;

    const coreMat = new MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
      side: DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    const coreDisc = new Mesh(new CircleGeometry(0.22, 24), coreMat);
    coreDisc.rotation.x = -Math.PI / 2;
    coreDisc.position.y = 0.015;
    coreDisc.renderOrder = 8;

    group.add(outerRing, innerRing, coreDisc);
    navRippleGroup.add(group);
    activeNavRipples.push({
      group,
      outerRing,
      outerMat,
      innerRing,
      innerMat,
      coreDisc,
      coreMat,
      elapsed: 0,
      duration: 0.90,
    });
  }

  function updateAutoNavRipples(dt) {
    for (let i = activeNavRipples.length - 1; i >= 0; i--) {
      const r = activeNavRipples[i];
      r.elapsed += dt;
      const p1 = Math.min(1, r.elapsed / 0.82);
      const e1 = easeOutCubic(p1);
      r.outerRing.scale.setScalar(0.35 + e1 * 2.8);
      r.outerMat.opacity = Math.max(0, (1 - p1) * 0.90);

      const p2 = Math.max(0, Math.min(1, (r.elapsed - 0.12) / 0.72));
      const e2 = easeOutCubic(p2);
      r.innerRing.visible = r.elapsed >= 0.12;
      r.innerRing.scale.setScalar(0.3 + e2 * 2.1);
      r.innerMat.opacity = Math.max(0, (1 - p2) * 0.85);

      const pCore = Math.min(1, r.elapsed / 0.30);
      r.coreDisc.scale.setScalar(0.55 + pCore * 0.95);
      r.coreMat.opacity = Math.max(0, (1 - pCore) * 0.72);

      if (r.elapsed >= r.duration) {
        r.group.parent?.remove(r.group);
        disposeModelAssets(r.group);
        activeNavRipples.splice(i, 1);
      }
    }
  }

  function sampleAutoNavPathAt(pathData, dist) {
    if (!pathData?.segments?.length) return null;
    const { segments, totalLength } = pathData;
    const clamped = Math.max(0, Math.min(totalLength, dist));
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (clamped <= seg.startDist + seg.length || i === segments.length - 1) {
        const localT = seg.length > 1e-4 ? Math.max(0, Math.min(1, (clamped - seg.startDist) / seg.length)) : 0;
        const x = seg.groundA.x + (seg.groundB.x - seg.groundA.x) * localT;
        const y = seg.groundA.y + (seg.groundB.y - seg.groundA.y) * localT;
        const z = seg.groundA.z + (seg.groundB.z - seg.groundA.z) * localT;
        const dx = seg.groundB.x - seg.groundA.x;
        const dz = seg.groundB.z - seg.groundA.z;
        const planar = Math.hypot(dx, dz);
        const yaw = planar > 1e-4 ? Math.atan2(dx, dz) : (autoNavBot?.yaw ?? 0);
        return { x, y, z, yaw, dirX: planar > 1e-4 ? dx / planar : Math.sin(yaw), dirZ: planar > 1e-4 ? dz / planar : Math.cos(yaw) };
      }
    }
    return null;
  }

  const NPC_FACE_PRESETS = {
    calm: { mouthSmileLeft: 0.10, mouthSmileRight: 0.10 },
    happy: { mouthSmileLeft: 0.58, mouthSmileRight: 0.58, cheekSquintLeft: 0.35, cheekSquintRight: 0.35, browOuterUpLeft: 0.14, browOuterUpRight: 0.14 },
    startled: { eyeWideLeft: 0.82, eyeWideRight: 0.82, browInnerUp: 0.78, browOuterUpLeft: 0.65, browOuterUpRight: 0.65, jawOpen: 0.34, mouthFunnel: 0.18 },
    curious: { browInnerUp: 0.28, browOuterUpLeft: 0.22, browDownRight: 0.18, eyeSquintLeft: 0.12, eyeSquintRight: 0.12, mouthPressLeft: 0.15, mouthPressRight: 0.15 },
    relieved: { mouthSmileLeft: 0.44, mouthSmileRight: 0.44, cheekSquintLeft: 0.25, cheekSquintRight: 0.25, browInnerUp: 0.16, eyeSquintLeft: 0.18, eyeSquintRight: 0.18 },
  };

  function tickNpcFaceExpressions(bot, dt) {
    if (!bot?.faceMeshes?.length || !bot.faceState) return;
    const fs = bot.faceState;
    fs.clock += dt;
    const target = { ...(NPC_FACE_PRESETS[fs.expression] || NPC_FACE_PRESETS.calm) };

    // Natural periodic blink (~every 3.1s, 140ms blink curve)
    const blinkCycle = fs.clock % 3.1;
    let blink = 0;
    if (blinkCycle > 2.94) {
      blink = Math.sin(((blinkCycle - 2.94) / 0.16) * Math.PI);
    }
    if (fs.expression === 'startled') blink *= 0.25;
    target.eyeBlinkLeft = Math.max(target.eyeBlinkLeft || 0, blink);
    target.eyeBlinkRight = Math.max(target.eyeBlinkRight || 0, blink);

    // Subtle natural talking lip motion when speaking
    if (fs.speaking) {
      const syll = 0.5 + 0.5 * Math.sin(fs.clock * 15.5) * Math.cos(fs.clock * 6.3);
      target.jawOpen = Math.max(target.jawOpen || 0, 0.06 + syll * 0.20);
      target.mouthFunnel = Math.max(target.mouthFunnel || 0, syll * 0.12);
    }

    const keys = new Set([...Object.keys(fs.weights), ...Object.keys(target)]);
    const alpha = 1 - Math.exp(-12 * dt);
    for (const k of keys) {
      const next = (fs.weights[k] || 0) + ((target[k] || 0) - (fs.weights[k] || 0)) * alpha;
      fs.weights[k] = Math.abs(next) < 1e-4 ? 0 : next;
      for (const mesh of bot.faceMeshes) {
        const idx = mesh.morphTargetDictionary[k];
        if (idx !== undefined) mesh.morphTargetInfluences[idx] = fs.weights[k];
      }
    }
  }

  function tickNpcLocomotion(bot, dt) {
    if (!bot?.locomotion) return;
    bot.root.updateMatrixWorld(true);
    bot.locomotion.groundY = bot.root.position.y;
    bot.locomotion.speed = bot.moving ? Math.max(0.45, bot.speed) : 0;
    if (bot.gesturePose) {
      bot.gestureElapsed = (bot.gestureElapsed || 0) + dt;
    }
    bot.locomotion.update(dt, null, {
      ik: !bot.seated,
      posture: {
        mood: bot.postureMood || 'calm',
        moving: bot.moving,
        seated: Boolean(bot.seated),
        gesturePose: bot.gesturePose || null,
        gestureElapsed: bot.gestureElapsed || 0,
        gestureDuration: bot.gestureDuration || 0,
      },
    });
    tickNpcFaceExpressions(bot, dt);
    // Explicitly flush skeleton boneMatrices so WebGPURenderer SkinningNode never lags under manualClock/reflection passes.
    if (bot.skeletons) {
      for (const skel of bot.skeletons) skel.update();
    }
  }

  function positionAutoNavBotAt(dist, { snapYaw = false } = {}) {
    const bot = ensureAutoNavGuideBot();
    if (!autoNavCurrentPath?.segments?.length) return;
    const { totalLength } = autoNavCurrentPath;
    if (totalLength <= 1e-4) return;

    const shouldLoop = Boolean(autoNavCurrentPath.loop) && !autoNavFollowGuide;
    const resolvedDist = shouldLoop
      ? (((dist % totalLength) + totalLength) % totalLength)
      : Math.max(0, Math.min(totalLength, dist));

    bot.dist = resolvedDist;
    const sample = sampleAutoNavPathAt(autoNavCurrentPath, resolvedDist);
    if (!sample) return;

    bot.root.position.set(sample.x, sample.y, sample.z);
    bot.targetYaw = sample.yaw;
    if (snapYaw) {
      bot.yaw = sample.yaw;
      bot.root.rotation.y = bot.yaw;
    }
    tickNpcLocomotion(bot, 1 / 60);
  }

  function updateAutoNavGuideBot(dt) {
    const bot = ensureAutoNavGuideBot();

    if (npcPromptState.mode === 'arrived' && npcPromptState.autoHideTimer > 0) {
      npcPromptState.autoHideTimer -= dt;
      if (npcPromptState.autoHideTimer <= 0) {
        hideNpcPrompt();
      }
    }

    if (bot.behavior === 'custom') {
      const deltaYaw = shortestAngleDelta(bot.yaw, bot.targetYaw);
      bot.yaw += deltaYaw * (1 - Math.exp(-9.0 * dt));
      bot.root.rotation.y = bot.yaw;
      tickNpcLocomotion(bot, dt);
      return;
    }

    // Brief friendly nod before turning and walking out when player clicks Yes.
    if (bot.behavior === 'nodding') {
      bot.nodTimer -= dt;
      bot.speed = 0;
      bot.moving = false;
      const deltaYaw = shortestAngleDelta(bot.yaw, bot.targetYaw);
      bot.yaw += deltaYaw * (1 - Math.exp(-5.0 * dt));
      bot.root.rotation.y = bot.yaw;
      if (bot.nodTimer <= 0) {
        bot.behavior = 'walking';
        applyAutoNavNpcAnimState(bot);
      }
      tickNpcLocomotion(bot, dt);
      return;
    }

    if (!autoNavCurrentPath?.segments?.length || autoNavCurrentPath.totalLength <= 1e-4 || bot.behavior === 'prompt') {
      bot.speed = 0;
      bot.moving = false;
      const deltaYaw = shortestAngleDelta(bot.yaw, bot.targetYaw);
      bot.yaw += deltaYaw * (1 - Math.exp(-7.0 * dt));
      bot.root.rotation.y = bot.yaw;
      tickNpcLocomotion(bot, dt);
      return;
    }

    const { totalLength } = autoNavCurrentPath;
    const shouldLoop = Boolean(autoNavCurrentPath.loop) && !autoNavFollowGuide;
    const remaining = totalLength - bot.dist;

    if (!shouldLoop && remaining <= 0.04) {
      bot.dist = totalLength;
      bot.speed = Math.max(0, bot.speed - dt * 10);
      bot.moving = false;
      const endSample = sampleAutoNavPathAt(autoNavCurrentPath, totalLength);
      if (endSample) {
        bot.root.position.set(endSample.x, endSample.y, endSample.z);
      }
      if (!bot.arrived) {
        bot.arrived = true;
        // Turn back naturally to face the player camera and greet on arrival!
        const toCamX = camera.position.x - bot.root.position.x;
        const toCamZ = camera.position.z - bot.root.position.z;
        if (Math.hypot(toCamX, toCamZ) > 0.25) {
          bot.targetYaw = Math.atan2(toCamX, toCamZ);
        }
        if (autoNavActiveGuide) {
          bot.behavior = 'arrived';
          // Face cleanly back toward the doorway / player camera on arrival!
          const approachPt = sampleAutoNavPathAt(autoNavCurrentPath, Math.max(0, totalLength - 2.4));
          if (approachPt) {
            const adx = approachPt.x - bot.root.position.x;
            const adz = approachPt.z - bot.root.position.z;
            if (Math.hypot(adx, adz) > 0.25) {
              bot.targetYaw = Math.atan2(adx, adz);
              bot.arrivalCamPos = new Vector3(approachPt.x, approachPt.y + 1.56, approachPt.z);
            }
          }
          applyAutoNavNpcAnimState(bot);
          showNpcArrivalPrompt(autoNavActiveGuide);
        } else {
          bot.behavior = 'idle';
          applyAutoNavNpcAnimState(bot);
        }
      }
      const deltaYaw = shortestAngleDelta(bot.yaw, bot.targetYaw);
      bot.yaw += deltaYaw * (1 - Math.exp(-6.5 * dt));
      bot.root.rotation.y = bot.yaw;
      tickNpcLocomotion(bot, dt);
      return;
    }

    if (bot.behavior !== 'walking') {
      bot.behavior = 'walking';
      applyAutoNavNpcAnimState(bot);
    }

    // Smooth human acceleration & gentle arrival deceleration.
    const decelScale = !shouldLoop && remaining < 1.15 ? Math.max(0.32, remaining / 1.15) : 1.0;
    const desiredSpeed = bot.targetSpeed * decelScale;
    const accelAlpha = 1 - Math.exp(-7.5 * dt);
    bot.speed += (desiredSpeed - bot.speed) * accelAlpha;
    bot.moving = bot.speed > 0.1;
    bot.arrived = false;

    const step = bot.speed * dt;
    const nextDist = shouldLoop
      ? (((bot.dist + step) % totalLength) + totalLength) % totalLength
      : Math.min(totalLength, bot.dist + step);
    const wrappedAround = shouldLoop && nextDist < bot.dist;
    bot.dist = nextDist;

    const sample = sampleAutoNavPathAt(autoNavCurrentPath, bot.dist);
    if (!sample) return;
    bot.root.position.set(sample.x, sample.y, sample.z);

    // Smooth natural turning toward upcoming path tangent.
    const lookSample = sampleAutoNavPathAt(
      autoNavCurrentPath,
      shouldLoop ? ((bot.dist + 0.55) % totalLength) : Math.min(totalLength, bot.dist + 0.55),
    ) || sample;
    const ldx = lookSample.x - sample.x;
    const ldz = lookSample.z - sample.z;
    bot.targetYaw = Math.hypot(ldx, ldz) > 0.08 ? Math.atan2(ldx, ldz) : sample.yaw;

    if (wrappedAround) {
      bot.yaw = bot.targetYaw;
    } else {
      const deltaYaw = shortestAngleDelta(bot.yaw, bot.targetYaw);
      bot.yaw += deltaYaw * (1 - Math.exp(-9.0 * dt));
    }
    bot.root.rotation.y = bot.yaw;

    tickNpcLocomotion(bot, dt);
  }

  function getAutoNavBotWorldPos() {
    if (autoNavBot) {
      return {
        x: autoNavBot.root.position.x,
        y: autoNavBot.root.position.y,
        z: autoNavBot.root.position.z,
      };
    }
    return autoNavCurrentPath?.from || AUTONAV_ENCOUNTER.npcPos;
  }

  function getAutoNavBotPose() {
    const bot = ensureAutoNavGuideBot();
    const totalLength = autoNavCurrentPath?.totalLength ?? 0;
    return {
      x: Number(bot.root.position.x.toFixed(3)),
      y: Number(bot.root.position.y.toFixed(3)),
      z: Number(bot.root.position.z.toFixed(3)),
      yaw: Number(bot.yaw.toFixed(4)),
      speed: Number(bot.speed.toFixed(2)),
      dist: Number(bot.dist.toFixed(2)),
      progress: totalLength > 1e-4 ? Number((bot.dist / totalLength).toFixed(4)) : 0,
      moving: bot.moving,
      arrived: bot.arrived,
      behavior: bot.behavior,
      npcLoaded: bot.loaded,
      followGuide: autoNavFollowGuide,
      activeGuide: autoNavActiveGuide,
    };
  }

  function collectAutoNavWallMeshes(root, groundMeshes) {
    const groundSet = new Set(groundMeshes || []);
    const walls = [];
    const box = new Box3();
    const size = new Vector3();
    root.traverse(node => {
      if (!node.isMesh || !node.visible) return;
      if (groundSet.has(node)) return;
      if (node.userData?.ciwNavigationExcluded || node.userData?.__ignoreStats) return;
      // Only treat large structural walls/storefronts as camera blockers (skip skinny poles/mailboxes/trash bins).
      box.setFromObject(node);
      box.getSize(size);
      if (size.y < 2.2 || Math.max(size.x, size.z) < 1.6) return;
      walls.push(node);
    });
    return walls;
  }

  function setAutoNavFollowGuide(enabled, { instant = false } = {}) {
    const next = Boolean(enabled);
    autoNavFollowGuide = next;
    if (next) {
      if (freeRoam) setFreeRoam(false);
      cameraTween = null;
      manualCamera = false;
      controls.enabled = true;
      if (autoNavCurrentPath) autoNavCurrentPath.loop = false;
      if (instant) {
        followCamInitialized = false;
        updateFollowGuideCamera(1 / 30, { instant: true });
      }
    }
    syncAutoNavUI();
    return autoNavFollowGuide;
  }

  function releaseAutoNavFollowGuide() {
    if (!autoNavFollowGuide) return;
    autoNavFollowGuide = false;
    syncAutoNavUI();
  }

  function updateFollowGuideCamera(dt, { instant = false } = {}) {
    if (!autoNavFollowGuide || !autoNavBot || appMode !== 'autonav' || freeRoam) return;
    const botPos = autoNavBot.root.position;

    // While NPC is nodding in place right after clicking Yes, hold smoothly on the NPC before sweeping behind.
    if (autoNavBot.behavior === 'nodding') {
      _followDesiredTarget.set(botPos.x, botPos.y + 1.40, botPos.z);
      controls.target.lerp(_followDesiredTarget, 1 - Math.exp(-5.0 * dt));
      camera.lookAt(controls.target);
      return;
    }

    // Once NPC has arrived and turned back to greet the player, smoothly frame the NPC head-to-knees inside the room!
    if (autoNavBot.arrived) {
      const settleAlpha = 1 - Math.exp(-4.0 * dt);
      if (autoNavBot.arrivalCamPos) {
        camera.position.lerp(autoNavBot.arrivalCamPos, settleAlpha);
      }
      _followDesiredTarget.set(botPos.x, botPos.y + 1.32, botPos.z);
      controls.target.lerp(_followDesiredTarget, settleAlpha);
      camera.lookAt(controls.target);
      return;
    }

    // Natural human eye-level walking follow camera (feels like walking cleanly behind a friend!).
    // Only tuck slightly closer inside building interiors (facade plane is at |x| = 8.8), keeping full stride on sidewalks.
    const indoorDepth = Math.max(0, Math.abs(botPos.x) - 8.55);
    const indoorWeight = Math.min(1, indoorDepth / 1.1);
    const targetBack = 3.25 * (1 - indoorWeight) + 2.30 * indoorWeight;
    const targetHeight = 1.74 * (1 - indoorWeight) + 1.60 * indoorWeight;
    const targetSide = 0.24 * (1 - indoorWeight) + 0.08 * indoorWeight;

    const blendAlpha = (instant || !followCamInitialized) ? 1 : (1 - Math.exp(-5.5 * dt));
    followCamBackDist += (targetBack - followCamBackDist) * blendAlpha;
    followCamHeight += (targetHeight - followCamHeight) * blendAlpha;
    followCamSideOffset += (targetSide - followCamSideOffset) * blendAlpha;

    // Trail along the walkable A* path behind the NPC so the camera walks cleanly through open shop doors.
    let camAnchorX = botPos.x;
    let camAnchorY = botPos.y;
    let camAnchorZ = botPos.z;
    let headingYaw = autoNavBot.yaw;
    let usedPathTrail = false;

    if (autoNavCurrentPath?.segments?.length && autoNavCurrentPath.totalLength > 0.1) {
      const lookAheadDist = Math.min(autoNavCurrentPath.totalLength, autoNavBot.dist + 0.75);
      const ahead = sampleAutoNavPathAt(autoNavCurrentPath, lookAheadDist);
      if (ahead) {
        const adx = ahead.x - botPos.x;
        const adz = ahead.z - botPos.z;
        if (Math.hypot(adx, adz) > 0.25) headingYaw = Math.atan2(adx, adz);
      }

      if (autoNavBot.dist > 0.35) {
        const trailBack = Math.min(autoNavBot.dist, followCamBackDist * 0.94);
        const trailPt = sampleAutoNavPathAt(autoNavCurrentPath, autoNavBot.dist - trailBack);
        if (trailPt) {
          const toBotX = botPos.x - trailPt.x;
          const toBotZ = botPos.z - trailPt.z;
          const distFromTrail = Math.hypot(toBotX, toBotZ);
          if (distFromTrail > 0.25) {
            const remain = Math.max(0, followCamBackDist - distFromTrail);
            const tDirX = toBotX / distFromTrail;
            const tDirZ = toBotZ / distFromTrail;
            camAnchorX = trailPt.x - tDirX * remain;
            camAnchorY = trailPt.y;
            camAnchorZ = trailPt.z - tDirZ * remain;
            headingYaw = Math.atan2(tDirX, tDirZ);
            usedPathTrail = true;
          }
        }
      }
    }

    if (instant || !followCamInitialized) {
      followCamYaw = headingYaw;
    } else {
      const diff = shortestAngleDelta(followCamYaw, headingYaw);
      followCamYaw += diff * (1 - Math.exp(-5.0 * dt));
    }

    const sinY = Math.sin(followCamYaw);
    const cosY = Math.cos(followCamYaw);
    const rightX = -cosY;
    const rightZ = sinY;
    const camOutdoors = Math.abs(camAnchorX) < 8.55 && Math.abs(botPos.x) < 8.55;
    const facadeBand = camOutdoors ? Math.max(0, Math.min(1, (Math.abs(botPos.x) - 6.2) / 1.8)) : 0;
    const streetCenterNudgeX = -Math.sign(botPos.x || 1) * 0.42 * facadeBand;

    _followPivot.set(botPos.x, botPos.y + 1.42, botPos.z);
    if (usedPathTrail) {
      _followDesiredPos.set(
        camAnchorX + rightX * (followCamSideOffset * (camOutdoors ? 1 : 0.15)) + streetCenterNudgeX,
        Math.max(botPos.y, camAnchorY) + followCamHeight,
        camAnchorZ + rightZ * (followCamSideOffset * (camOutdoors ? 1 : 0.15)),
      );
    } else {
      _followDesiredPos.set(
        botPos.x - sinY * followCamBackDist + rightX * followCamSideOffset + streetCenterNudgeX,
        botPos.y + followCamHeight,
        botPos.z - cosY * followCamBackDist + rightZ * followCamSideOffset,
      );
    }

    // Lightweight 1-ray structural wall avoidance so camera never clips behind walls or jams into the NPC.
    if (autoNavWallMeshes.length) {
      _followRayDir.subVectors(_followDesiredPos, _followPivot);
      const desiredDist = _followRayDir.length();
      if (desiredDist > 0.2) {
        _followRayDir.divideScalar(desiredDist);
        _navRaycaster.set(_followPivot, _followRayDir);
        _navRaycaster.near = 0.2;
        _navRaycaster.far = desiredDist + 0.25;
        const hits = _navRaycaster.intersectObjects(autoNavWallMeshes, false);
        if (hits.length && hits[0].distance < desiredDist - 0.1) {
          const safeDist = Math.max(1.75, hits[0].distance - 0.35);
          _followDesiredPos.copy(_followPivot).addScaledVector(_followRayDir, safeDist);
        }
      }
    }

    if (indoorWeight > 0.2 || Math.abs(_followDesiredPos.x) > 8.5) {
      _followDesiredPos.y = Math.min(_followDesiredPos.y, botPos.y + 2.35);
    }

    _followDesiredTarget.set(
      botPos.x + Math.sin(autoNavBot.yaw) * 0.55,
      botPos.y + 1.24,
      botPos.z + Math.cos(autoNavBot.yaw) * 0.55,
    );

    const posAlpha = (instant || !followCamInitialized) ? 1 : (1 - Math.exp(-5.2 * dt));
    camera.position.lerp(_followDesiredPos, posAlpha);
    controls.target.lerp(_followDesiredTarget, posAlpha);

    const targetFov = window.innerHeight > window.innerWidth ? 52 : 47;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * posAlpha;
      camera.updateProjectionMatrix();
    }
    camera.lookAt(controls.target);
    followCamInitialized = true;
  }

  function buildAutoNavPathVisual(waypoints) {
    disposeGroupChildren(navPathGroup);
    autoNavGoalRing = null;
    if (!waypoints || waypoints.length < 2) return { segments: [], totalLength: 0 };

    const isXray = Boolean(autoNavLayers.xray);
    const liftY = isXray ? 0.14 : 0.028;
    const lifted = waypoints.map(p => new Vector3(p.x, p.y + liftY, p.z));
    const groundPts = waypoints.map(p => new Vector3(p.x, p.y, p.z));
    const curvePath = new CurvePath();
    const segments = [];
    let totalLength = 0;
    for (let i = 0; i < lifted.length - 1; i++) {
      const a = lifted[i];
      const b = lifted[i + 1];
      const groundA = groundPts[i];
      const groundB = groundPts[i + 1];
      const len = groundA.distanceTo(groundB);
      if (len < 1e-4) continue;
      curvePath.add(new LineCurve3(a, b));
      segments.push({ a, b, groundA, groundB, startDist: totalLength, length: len });
      totalLength += len;
    }

    if (segments.length > 0) {
      const tubularSegments = Math.max(24, Math.min(180, Math.round(totalLength * 5)));
      if (isXray) {
        // High-contrast golden ribbon in technical X-Ray mode.
        const coreGeo = new TubeGeometry(curvePath, tubularSegments, 0.09, 8, false);
        const coreMat = new MeshBasicMaterial({ color: 0xfef08a, toneMapped: false });
        const coreMesh = new Mesh(coreGeo, coreMat);
        coreMesh.renderOrder = 5;
        navPathGroup.add(coreMesh);

        const haloGeo = new TubeGeometry(curvePath, tubularSegments, 0.21, 8, false);
        const haloMat = new MeshBasicMaterial({
          color: 0xfacc15,
          transparent: true,
          opacity: 0.34,
          blending: AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        });
        const haloMesh = new Mesh(haloGeo, haloMat);
        haloMesh.renderOrder = 4;
        navPathGroup.add(haloMesh);
      } else if (autoNavLayers.grid) {
        // High-contrast warm amber ribbon when Walk Grid is visible in bright daylight so the A* path pops over cyan tiles.
        const coreGeo = new TubeGeometry(curvePath, tubularSegments, 0.075, 8, false);
        const coreMat = new MeshBasicMaterial({
          color: 0xf59e0b,
          toneMapped: false,
        });
        const coreMesh = new Mesh(coreGeo, coreMat);
        coreMesh.renderOrder = 5;
        navPathGroup.add(coreMesh);

        const sheenGeo = new TubeGeometry(curvePath, tubularSegments, 0.14, 8, false);
        const sheenMat = new MeshBasicMaterial({
          color: 0xfef08a,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
          toneMapped: false,
        });
        const sheenMesh = new Mesh(sheenGeo, sheenMat);
        sheenMesh.renderOrder = 4;
        navPathGroup.add(sheenMesh);
      } else {
        // Clean, subtle Apple-Maps-style sky-blue directional guide ribbon in natural sunny daylight.
        const coreGeo = new TubeGeometry(curvePath, tubularSegments, 0.038, 8, false);
        const coreMat = new MeshBasicMaterial({
          color: 0x0ea5e9,
          transparent: true,
          opacity: 0.82,
          depthWrite: false,
          toneMapped: false,
        });
        const coreMesh = new Mesh(coreGeo, coreMat);
        coreMesh.renderOrder = 1;
        navPathGroup.add(coreMesh);

        const sheenGeo = new TubeGeometry(curvePath, tubularSegments, 0.075, 8, false);
        const sheenMat = new MeshBasicMaterial({
          color: 0xbae6fd,
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
          toneMapped: false,
        });
        const sheenMesh = new Mesh(sheenGeo, sheenMat);
        sheenMesh.renderOrder = 1;
        navPathGroup.add(sheenMesh);
      }
    }

    const startPt = waypoints[0];
    const endPt = waypoints[waypoints.length - 1];

    const addBeacon = (pt, hex, isGoal) => {
      const holder = new Group();
      holder.position.set(pt.x, pt.y + 0.04, pt.z);

      const ringGeo = new RingGeometry(0.28, 0.46, 32);
      const ringMat = new MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: isXray ? 0.92 : 0.80,
        side: DoubleSide,
        depthWrite: false,
        toneMapped: false,
      });
      const ring = new Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.renderOrder = 5;
      holder.add(ring);

      // Keep daylight view clean & grounded (flat destination ring only; full beacon pins in X-Ray mode).
      if (isXray) {
        const stemHeight = isGoal ? 0.85 : 0.42;
        const stemGeo = new CylinderGeometry(0.032, 0.032, stemHeight, 8);
        const stemMat = new MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.85, toneMapped: false });
        const stem = new Mesh(stemGeo, stemMat);
        stem.position.y = stemHeight * 0.5;
        holder.add(stem);

        const capGeo = new SphereGeometry(isGoal ? 0.17 : 0.10, 14, 12);
        const capMat = new MeshBasicMaterial({ color: hex, toneMapped: false });
        const cap = new Mesh(capGeo, capMat);
        cap.position.y = stemHeight + (isGoal ? 0.06 : 0.04);
        holder.add(cap);
      }

      navPathGroup.add(holder);
      if (isGoal) autoNavGoalRing = ring;
    };

    if (isXray) {
      addBeacon(startPt, 0x22c55e, false);
      addBeacon(endPt, 0xf43f5e, true);
    } else {
      addBeacon(endPt, 0x0ea5e9, true);
    }

    if (isXray && waypoints.length > 2) {
      const nodeGeo = new SphereGeometry(0.12, 10, 8);
      const nodeMat = new MeshBasicMaterial({ color: 0xfacc15, toneMapped: false });
      for (let i = 1; i < waypoints.length - 1; i++) {
        const dot = new Mesh(nodeGeo, nodeMat);
        dot.position.set(waypoints[i].x, waypoints[i].y + 0.16, waypoints[i].z);
        dot.renderOrder = 6;
        navPathGroup.add(dot);
      }
    }

    ensureAutoNavGuideBot();
    return { segments, totalLength };
  }

  function resolveWalkableAnchor(point) {
    if (!autoNavGrid || !point) return null;
    return autoNavGrid.project(point) || autoNavGrid.spawnNear(point) || null;
  }

  function routeAutoNavPoints(
    rawFrom,
    rawTo,
    {
      routeKey = 'custom',
      showFeedback = false,
      loop = false,
      snapBotToStart = true,
      speed = 1.85,
      activeGuide = null,
      startWithNod = false,
      nodDuration = 0.42,
    } = {},
  ) {
    if (!autoNavGrid) return null;
    const start = resolveWalkableAnchor(rawFrom);
    const goal = resolveWalkableAnchor(rawTo);
    if (!start || !goal) {
      if (showFeedback) showToast(t('toast_route_blocked'));
      return { routeKey, status: 'blocked', waypoints: [], totalLength: 0 };
    }
    const res = autoNavGrid.route(start, goal);
    const waypoints = Array.isArray(res.points) && res.points.length ? [start, ...res.points] : [];
    const status = waypoints.length >= 2 ? 'ok' : 'blocked';
    const { segments, totalLength } = buildAutoNavPathVisual(waypoints);
    autoNavActiveRoute = routeKey;
    autoNavActiveGuide = activeGuide;
    autoNavCurrentPath = { routeKey, status, waypoints, segments, totalLength, from: start, to: goal, loop: Boolean(loop) };

    const bot = ensureAutoNavGuideBot();
    bot.dist = 0;
    bot.arrived = false;
    bot.targetSpeed = speed;
    if (status === 'ok' && segments.length) {
      const firstSample = sampleAutoNavPathAt(autoNavCurrentPath, 0);
      if (startWithNod) {
        bot.speed = 0;
        bot.moving = false;
        bot.behavior = 'nodding';
        bot.nodTimer = nodDuration;
        if (firstSample) bot.targetYaw = firstSample.yaw;
        applyAutoNavNpcAnimState(bot);
      } else if (snapBotToStart) {
        bot.speed = speed * 0.7;
        bot.behavior = 'walking';
        positionAutoNavBotAt(0, { snapYaw: true });
        applyAutoNavNpcAnimState(bot);
      } else {
        bot.speed = Math.max(bot.speed, speed * 0.55);
        bot.behavior = 'walking';
        if (firstSample) bot.targetYaw = firstSample.yaw;
        applyAutoNavNpcAnimState(bot);
      }
    }

    if (showFeedback) {
      showToast(status === 'ok' ? `${t('toast_route_ok')} (${totalLength.toFixed(1)}m)` : t('toast_route_blocked'));
    }
    syncAutoNavUI();
    return autoNavCurrentPath;
  }

  function showAutoNavRoute(routeKey) {
    const spec = AUTONAV_ROUTES[routeKey] || AUTONAV_ROUTES.cross_street;
    const resolvedKey = AUTONAV_ROUTES[routeKey] ? routeKey : 'cross_street';
    hideNpcPrompt();
    releaseAutoNavFollowGuide();
    return routeAutoNavPoints(spec.from, spec.to, {
      routeKey: resolvedKey,
      showFeedback: false,
      loop: true,
      snapBotToStart: true,
      speed: 1.9,
      activeGuide: null,
    });
  }

  function guideAutoNavTo(
    destKey,
    { fromOverride = null, instantCamera = false, showFeedback = true, speed = 2.35, startWithNod = false, nodDuration = 0.34, followCamera = true } = {},
  ) {
    const dest = AUTONAV_DESTINATIONS[destKey];
    if (!dest || !autoNavGrid) return null;
    hideNpcPrompt();
    const currentPos = fromOverride || getAutoNavBotWorldPos();
    const distToDest = Math.hypot(currentPos.x - dest.point.x, currentPos.z - dest.point.z);
    const useFallback = !fromOverride && distToDest < 1.35;
    const startPt = useFallback ? dest.fallbackStart : currentPos;

    const path = routeAutoNavPoints(startPt, dest.point, {
      routeKey: `guide_${destKey}`,
      showFeedback: false,
      loop: false,
      snapBotToStart: Boolean(fromOverride) || useFallback,
      speed,
      activeGuide: destKey,
      startWithNod,
      nodDuration,
    });
    if (path?.status === 'ok') {
      if (followCamera && appMode !== 'walk') {
        setAutoNavFollowGuide(true, { instant: instantCamera });
      }
      if (showFeedback) {
        showToast(`${t('toast_guide_leading')} ${t(dest.labelKey)}`);
      }
    } else if (showFeedback) {
      showToast(t('toast_route_blocked'));
    }
    return path;
  }

  function applyAutoNavCamera(presetKey, { instant = false } = {}) {
    const key = AUTONAV_CAMERAS[presetKey] ? presetKey : 'aerial';
    autoNavActiveCam = key;
    autoNavFollowGuide = false;
    easeCameraTo(AUTONAV_CAMERAS[key], { instant, duration: 0.72 });
    syncAutoNavUI();
  }

  function syncAutoNavUI() {
    const isWalk = appMode === 'walk' || appMode === 'autonav';
    autoNavGroup.visible = isWalk;
    navGridGroup.visible = isWalk && autoNavLayers.grid;
    navZonesGroup.visible = isWalk && autoNavLayers.zones;
    navPathGroup.visible = isWalk && autoNavLayers.path;
    navBotGroup.visible = isWalk && autoNavBotVisible;
    navRippleGroup.visible = isWalk;
    if (!isWalk) {
      autoNavFollowGuide = false;
      clearAutoNavRipples();
      hideNpcPrompt();
    }
    if (autoNavSweepMesh && (!autoNavLayers.grid || !isWalk)) {
      autoNavSweepMesh.visible = false;
    }

    if (navStatFloors) navStatFloors.textContent = autoNavSnapshot ? String(autoNavSnapshot.ground.length) : '—';
    if (navStatZones) navStatZones.textContent = autoNavSnapshot ? String(autoNavSnapshot.zones.length) : '—';
    if (navStatCells) navStatCells.textContent = autoNavReady ? autoNavWalkCells.length.toLocaleString('en-US') : '—';
    if (navStatWaypoints) navStatWaypoints.textContent = autoNavCurrentPath ? String(autoNavCurrentPath.waypoints.length) : '—';
    if (navStatMs) navStatMs.textContent = autoNavReady ? `${Math.round(autoNavScanMs)} ms` : '—';
    if (autoNavStatusBadge) {
      const dist = autoNavCurrentPath?.totalLength ?? 0;
      autoNavStatusBadge.textContent = dist > 0 ? `${dist.toFixed(1)} m` : (currentLang === 'zh' ? '就绪' : 'Ready');
    }

    document.querySelectorAll('[data-nav-guide]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.navGuide === autoNavActiveGuide));
    });
    document.getElementById('btn-follow-guide')?.setAttribute('aria-pressed', String(autoNavFollowGuide));
    document.querySelectorAll('[data-nav-route]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.navRoute === autoNavActiveRoute));
    });
    document.querySelectorAll('[data-nav-layer]').forEach(btn => {
      const layer = btn.dataset.navLayer;
      if (layer && Object.hasOwn(autoNavLayers, layer)) {
        btn.setAttribute('aria-pressed', String(Boolean(autoNavLayers[layer])));
      }
    });
    document.querySelectorAll('[data-nav-cam]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(!autoNavFollowGuide && btn.dataset.navCam === autoNavActiveCam));
    });
    document.getElementById('autonav-roam-btn')?.setAttribute('aria-pressed', String(freeRoam));
    syncNpcPromptUI();
  }

  async function scanAndBuildAutoNav({ animateScan = false, showFeedback = false, silent = false } = {}) {
    if (!slotsInitialized) await initSlotsWorld({ startEmpty: false });
    worldPivotGroup.rotation.y = 0;
    worldPivotGroup.updateMatrixWorld(true);
    slotLoader.rootGroup.updateMatrixWorld(true);

    const started = performance.now();
    const zones = new Map();
    const excludedZones = new Set([autoNavGroup, inspectorGroup, dioramaPlinth, orbitRigGroup]);
    for (const holo of slotHolograms.values()) excludedZones.add(holo);

    for (const st of slotLoader.getSlots()) {
      if (st.mounted && st.object) {
        zones.set(`zone_${st.slotId.replace(/^slot_/, '')}`, {
          root: st.object,
          name: st.label || st.slotId,
        });
      }
    }

    const snapshot = scanWorld(slotLoader.rootGroup, {
      zones,
      excludedZones,
      discoveryStart: { x: -6.5, y: 1.6, z: -6.0 },
    });

    const floorY = snapshot.floor?.floorY ?? 0;
    const obstacleBoxes = snapshot.objects
      .filter(obj => obj.affordances?.isObstacle !== false && obj.aabb)
      .map(obj => new Box3(
        new Vector3(obj.aabb.min.x, obj.aabb.min.y, obj.aabb.min.z),
        new Vector3(obj.aabb.max.x, obj.aabb.max.y, obj.aabb.max.z),
      ));

    const queries = buildAutoNavQueries(slotLoader.rootGroup, snapshot.ground, obstacleBoxes, floorY, AUTONAV_WALK_BOUNDS);
    const grid = createWalkGrid(snapshot.ground, queries, {
      gridCellSize: AUTONAV_CELL_SIZE,
      npcRadius: 0.35,
      npcHeight: 1.82,
      walkBounds: AUTONAV_WALK_BOUNDS,
    });

    autoNavSnapshot = snapshot;
    autoNavGrid = grid;
    autoNavGroundMeshes = snapshot.ground;
    autoNavWallMeshes = collectAutoNavWallMeshes(slotLoader.rootGroup, snapshot.ground);
    autoNavReady = true;
    autoNavDirty = false;

    buildAutoNavOverlays(snapshot, grid, { animateScan });
    autoNavScanMs = performance.now() - started;

    // Load natural rigged human NPC + motion-capture clips in parallel with initial setup.
    await ensureAutoNavHumanNpc();

    if (silent) {
      const bot = ensureAutoNavGuideBot();
      if (bot?.loaded) {
        const floor = walkCollider ? walkCollider.floorAt(AUTONAV_ENCOUNTER.npcPos.x, AUTONAV_ENCOUNTER.npcPos.z) : 0;
        const npcY = Number.isFinite(floor) ? floor : 0;
        bot.root.position.set(AUTONAV_ENCOUNTER.npcPos.x, npcY, AUTONAV_ENCOUNTER.npcPos.z);
        bot.yaw = AUTONAV_ENCOUNTER.npcYaw;
        bot.targetYaw = AUTONAV_ENCOUNTER.npcYaw;
        bot.root.rotation.y = AUTONAV_ENCOUNTER.npcYaw;
        bot.moving = false;
        bot.behavior = 'idle';
        applyAutoNavNpcAnimState(bot);
        tickNpcLocomotion(bot, 1 / 60);
      }
      disposeGroupChildren(navPathGroup);
      autoNavCurrentPath = null;
    } else if (!requestedRoute && !showFeedback && !autoNavActiveGuide && autoNavActiveCam === 'street') {
      // Natural daylight street encounter: Alex offers to lead the player to First Reserve Bank!
      showNpcGuideOffer('bank', { instantCamera: true, repositionNpc: true });
    } else {
      let res = null;
      if (AUTONAV_ROUTES[autoNavActiveRoute]) {
        res = showAutoNavRoute(autoNavActiveRoute);
      } else if (autoNavActiveGuide && AUTONAV_DESTINATIONS[autoNavActiveGuide]) {
        res = guideAutoNavTo(autoNavActiveGuide, { showFeedback: false });
      } else if (autoNavCurrentPath?.from && autoNavCurrentPath?.to) {
        res = routeAutoNavPoints(autoNavCurrentPath.from, autoNavCurrentPath.to, { routeKey: 'custom', loop: false, snapBotToStart: true });
      }
      if (!res || res.status !== 'ok') {
        res = showAutoNavRoute('cross_street');
        if (!res || res.status !== 'ok') {
          routeAutoNavPoints({ x: -6.4, y: 0, z: -2.0 }, { x: 6.4, y: 0, z: -8.0 }, { routeKey: 'cross_street', loop: true });
        }
      }
    }

    if (showFeedback) {
      showToast(`${t('toast_rescanned')} (${autoNavWalkCells.length.toLocaleString('en-US')})`);
    }
    syncAutoNavUI();
    return getAutoNavStats();
  }

  function getAutoNavStats() {
    return {
      ready: autoNavReady,
      groundMeshes: autoNavSnapshot?.ground?.length ?? 0,
      zonesCount: autoNavSnapshot?.zones?.length ?? 0,
      objectsCount: autoNavSnapshot?.objects?.length ?? 0,
      walkCells: autoNavWalkCells.length,
      scanMs: Math.round(autoNavScanMs),
      activeRoute: autoNavActiveRoute,
      activeGuide: autoNavActiveGuide,
      followGuide: autoNavFollowGuide,
      npcPrompt: { ...npcPromptState },
      botPose: autoNavBot ? getAutoNavBotPose() : null,
      waypointsCount: autoNavCurrentPath?.waypoints?.length ?? 0,
      pathStatus: autoNavCurrentPath?.status ?? 'none',
      pathLength: Number((autoNavCurrentPath?.totalLength ?? 0).toFixed(2)),
      layers: { ...autoNavLayers },
      gridStats: autoNavGrid?.statistics ?? null,
    };
  }

  function clickAutoNavWorldPoint(x, y, z, { showFeedback = true, ripple = true, releaseFollow = true } = {}) {
    if (!autoNavReady || !autoNavGrid) return null;
    hideNpcPrompt();
    if (releaseFollow) releaseAutoNavFollowGuide();
    // Use strict local projection (<= 1.2m) so clicking solid walls/roofs honestly reports blocked,
    // while any walkable floor (sidewalks, road across curbs, all 3 shop interiors, overpass) resolves cleanly.
    const resolvedGoal = autoNavGrid.project({ x, y, z }) || null;
    if (!resolvedGoal) {
      if (showFeedback) showToast(t('toast_route_blocked'));
      return { routeKey: 'custom', status: 'blocked', waypoints: [], totalLength: 0 };
    }
    if (ripple) {
      spawnAutoNavClickRipple(resolvedGoal.x, resolvedGoal.y, resolvedGoal.z);
    }
    const from = getAutoNavBotWorldPos();
    return routeAutoNavPoints(from, resolvedGoal, {
      routeKey: 'custom',
      showFeedback,
      loop: false,
      snapBotToStart: false,
      speed: 2.45,
      activeGuide: null,
    });
  }

  function handleAutoNavCanvasClick(e) {
    if ((appMode !== 'walk' && appMode !== 'autonav') || freeRoam || !autoNavReady || !autoNavGroundMeshes.length) return;
    const rect = canvas.getBoundingClientRect();
    _navNdc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    _navNdc.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    _navRaycaster.setFromCamera(_navNdc, camera);
    _navRaycaster.far = 260;
    const floorY = autoNavSnapshot?.floor?.floorY ?? 0;
    const hits = _navRaycaster.intersectObjects(autoNavGroundMeshes, false);
    let hit = hits.find(h => h.point.y >= floorY - 0.6 && h.point.y <= floorY + 1.2) || hits[0] || null;
    if (!hit && slotLoader?.rootGroup) {
      // Fallback: if the user clicked a curb edge or low shop threshold, project onto nearest walkable floor within 1.2m.
      const fallbackHits = _navRaycaster.intersectObject(slotLoader.rootGroup, true);
      const nearFloor = fallbackHits.find(h =>
        !h.object?.userData?.ciwNavigationExcluded
        && h.point.y >= floorY - 0.6
        && h.point.y <= floorY + 1.85,
      );
      if (nearFloor && autoNavGrid?.project(nearFloor.point)) {
        hit = nearFloor;
      }
    }
    if (!hit) {
      showToast(t('toast_route_blocked'));
      return;
    }
    clickAutoNavWorldPoint(hit.point.x, hit.point.y, hit.point.z, { showFeedback: true, ripple: true, releaseFollow: true });
  }

  // =========================================================================
  // 3D Rubik's Cube Orbital World Assembly Rig
  // =========================================================================
  const orbitRigGroup = new Group();
  orbitRigGroup.name = 'freeblock_cube_orbit_rig';
  orbitRigGroup.position.set(0, 0, WORLD_CENTER_Z);
  orbitRigGroup.visible = false;
  orbitRigGroup.userData.ciwNavigationExcluded = true;
  scene.add(orbitRigGroup);

  // 5 floating Rubik's-cube world modules arranged cleanly in a 3D constellation around the central street island.
  // Supports both 'wide' (16:9) and 'portrait' (9:16 Xiaohongshu 3:4 safe-zone) layouts.
  let orbitLayoutMode = 'wide';
  const ORBIT_POD_DEFS = [
    {
      id: 'egg_cyber_cube', type: 'egg', swayPhase: 0.0, cageColor: 0x38f8e8,
      wide: [-48.0, 21.0, 4.0], portrait: [-23.0, 33.5, 8.0],
    },
    {
      id: 'egg_vending_hub', type: 'egg', swayPhase: 1.3, cageColor: 0xff4da6,
      wide: [48.0, 21.0, 4.0], portrait: [23.0, 33.5, 8.0],
    },
    {
      id: 'mod_convenience_store', type: 'glb', url: MODULE_CATALOG.mod_convenience_store.url, swayPhase: 2.5, cageColor: 0x49d4c3,
      wide: [-34.0, 36.0, -10.0], portrait: [-23.5, 48.0, -4.0],
    },
    {
      id: 'mod_afterglow_bar', type: 'glb', url: MODULE_CATALOG.mod_afterglow_bar.url, swayPhase: 3.7, cageColor: 0xc084fc,
      wide: [34.0, 36.0, -10.0], portrait: [23.5, 48.0, -4.0],
    },
    {
      id: 'mod_bank_lobby', type: 'glb', url: MODULE_CATALOG.mod_bank_lobby.url, swayPhase: 4.9, cageColor: 0xffcf54,
      wide: [0.0, 42.0, -18.0], portrait: [0.0, 61.5, -10.0],
    },
  ];

  const orbitPods = new Map(); // presetId -> pod record
  let orbitRigReady = false;
  let orbitAngleOffset = 0;
  let cubeShowcaseActive = false;
  let cubeShowcaseTime = 0;
  let cubeShowcaseStep = 0;
  let cubeShowcaseCombo = [];

  const _tmpPosA = new Vector3();
  const _tmpPosB = new Vector3();
  const _tmpPosC = new Vector3();
  const _tmpQuatA = new Quaternion();
  const _tmpQuatB = new Quaternion();
  const _tmpSpinQuat = new Quaternion();
  const _upAxis = new Vector3(0, 1, 0);

  function buildPodCubeCage(w, h, d, hexColor) {
    const cage = new Group();
    cage.userData.__ignoreStats = true;
    const pad = 0.55;
    const bw = w + pad;
    const bh = h + pad;
    const bd = d + pad;

    const frameGeo = new BoxGeometry(bw, bh, bd);
    const edgeLines = new LineSegments(
      new EdgesGeometry(frameGeo),
      new LineBasicMaterial({ color: hexColor, transparent: true, opacity: 0.95 }),
    );
    edgeLines.userData.__ignoreStats = true;
    cage.add(edgeLines);

    const beamMat = new MeshBasicMaterial({
      color: hexColor,
      transparent: true,
      opacity: 0.85,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    const t = 0.12;
    const gx = new BoxGeometry(bw, t, t);
    const gy = new BoxGeometry(t, bh, t);
    const gz = new BoxGeometry(t, t, bd);
    for (const a of [-0.5, 0.5]) {
      for (const b of [-0.5, 0.5]) {
        const mx = new Mesh(gx, beamMat); mx.position.set(0, a * bh, b * bd); mx.userData.__ignoreStats = true; cage.add(mx);
        const my = new Mesh(gy, beamMat); my.position.set(a * bw, 0, b * bd); my.userData.__ignoreStats = true; cage.add(my);
        const mz = new Mesh(gz, beamMat); mz.position.set(a * bw, b * bh, 0); mz.userData.__ignoreStats = true; cage.add(mz);
      }
    }

    const shellMat = new MeshBasicMaterial({
      color: hexColor,
      transparent: true,
      opacity: 0.05,
      side: DoubleSide,
      depthWrite: false,
    });
    const shell = new Mesh(frameGeo, shellMat);
    shell.userData.__ignoreStats = true;
    cage.add(shell);
    return cage;
  }

  async function ensureOrbitPods() {
    if (orbitRigReady) return;
    const defaultSpec = slotsManifest.slots[0];
    for (const def of ORBIT_POD_DEFS) {
      let model;
      let scenes = null;
      if (def.type === 'egg') {
        model = EASTER_EGG_CATALOG[def.id].create(defaultSpec);
      } else {
        const buf = await slotLoader._fetchArrayBuffer(def.url);
        const gltf = await loader.parseAsync(buf, '');
        model = new Group();
        model.add(gltf.scene);
        scenes = gltf.scenes;
        prepareStreetObject(model, { moduleId: def.id, isBaseStreet: false });
      }

      // Normalize pod model around its exact bounding box center so it floats like a chunky 3D Rubik's cube block.
      const box = computeObjectBounds(model);
      const size = box.getSize(new Vector3());
      const center = box.getCenter(new Vector3());
      const maxSpan = Math.max(size.x, size.y, size.z, 0.01);
      const targetSpan = 16.5;
      const normScale = Math.min(2.05, targetSpan / maxSpan);

      const contentHolder = new Group();
      model.scale.setScalar(normScale);
      model.position.set(-center.x * normScale, -center.y * normScale, -center.z * normScale);
      contentHolder.add(model);

      // Add a bright storefront showcase key light in front of each floating world (+Z) so interiors pop!
      const podLight = new PointLight(0xfff6e8, 28.0, 38, 1.3);
      podLight.position.set(0, size.y * normScale * 0.2, size.z * normScale * 0.9 + 4.0);
      contentHolder.add(podLight);

      const cage = buildPodCubeCage(size.x * normScale, size.y * normScale, size.z * normScale, def.cageColor);
      const podGroup = new Group();
      podGroup.name = `orbit_pod_${def.id}`;
      podGroup.add(contentHolder);
      podGroup.add(cage);
      podGroup.visible = false;
      orbitRigGroup.add(podGroup);

      orbitPods.set(def.id, {
        id: def.id,
        def,
        group: podGroup,
        model,
        scenes,
        cage,
        mode: 'hidden', // 'hidden' | 'orbit' | 'flying_in' | 'ejecting' | 'docked' | 'dismissing'
        flight: null,
        orbitScale: 1.0,
      });
    }
    orbitRigReady = true;
  }

  function computeOrbitPos(def, outVec) {
    const base = orbitLayoutMode === 'portrait' ? def.portrait : def.wide;
    const driftX = Math.sin(orbitAngleOffset * 1.15 + def.swayPhase) * 2.2;
    const bobY = Math.sin(simTime * 1.85 + def.swayPhase) * 1.45;
    const driftZ = Math.cos(orbitAngleOffset * 0.9 + def.swayPhase) * 2.0;
    outVec.set(base[0] + driftX, base[1] + bobY, base[2] + driftZ);
    return outVec;
  }

  function orientPodTowardFront(pod) {
    // Tilt open glowing storefront (+Z) slightly UPWARD toward the elevated camera so interiors shine clearly!
    const base = orbitLayoutMode === 'portrait' ? pod.def.portrait : pod.def.wide;
    const inwardYaw = -Math.sign(base[0]) * (Math.abs(base[0]) > 5 ? 0.28 : 0);
    const swayY = inwardYaw + Math.sin(simTime * 1.5 + pod.def.swayPhase) * 0.24;
    const pitchUp = -0.34 + Math.cos(simTime * 1.15 + pod.def.swayPhase) * 0.06;
    const roll = Math.sin(simTime * 0.95 + pod.def.swayPhase) * 0.05;
    pod.group.rotation.set(pitchUp, swayY, roll);
  }

  async function prepareCubeOrbit({ useDiorama = true, layout = 'wide' } = {}) {
    if (!slotsInitialized) await initSlotsWorld({ startEmpty: true });
    await ensureOrbitPods();
    orbitLayoutMode = layout === 'portrait' ? 'portrait' : 'wide';
    if (useDiorama) setDioramaMode(true);
    orbitRigGroup.visible = true;
    for (const pod of orbitPods.values()) {
      pod.mode = 'orbit';
      pod.flight = null;
      pod.group.visible = true;
      pod.cage.visible = true;
      pod.group.scale.setScalar(pod.orbitScale);
      computeOrbitPos(pod.def, pod.group.position);
      orientPodTowardFront(pod);
    }
  }

  // Launch a floating orbital world pod along a curved spinning 3D arc straight into a (possibly rotating) street slot.
  async function flyPodToSlot(presetId, slotId, { duration = 0.68 } = {}) {
    if (!slotsInitialized) await initSlotsWorld({ startEmpty: true });
    await ensureOrbitPods();
    orbitRigGroup.visible = true;

    // Pre-mount the actual module hidden inside the slot so landing is 100% frame-accurate with zero async pop.
    const st = await mountSlotPreset(slotId, presetId, { animate: false });
    if (st.object) st.object.visible = false;
    const holo = slotHolograms.get(slotId);
    if (holo) holo.visible = true;

    const pod = orbitPods.get(presetId);
    if (!pod) {
      if (st.object) st.object.visible = true;
      syncHologramVisibility();
      startLandingAnimation(slotId, true);
      return st;
    }

    if (pod.mode === 'hidden' || pod.mode === 'docked' || pod.mode === 'dismissing') {
      computeOrbitPos(pod.def, pod.group.position);
      pod.group.scale.setScalar(pod.orbitScale);
      pod.group.rotation.set(pod.def.tiltX, simTime * pod.def.spin, pod.def.tiltZ);
    }

    pod.group.visible = true;
    pod.cage.visible = true;
    pod.mode = 'flying_in';
    pod.flight = {
      slotId,
      elapsed: 0,
      duration: Math.max(0.2, duration),
      startPos: pod.group.position.clone(),
      startQuat: pod.group.quaternion.clone(),
      startScale: pod.group.scale.x,
    };
    return st;
  }

  // Unmount a slot and eject its matching floating pod smoothly back out into orbital space.
  async function ejectSlotToOrbit(slotId, { duration = 0.52 } = {}) {
    if (!slotsInitialized) return;
    await ensureOrbitPods();
    const cur = slotLoader.getSlotState(slotId);
    const prevModuleId = cur.mounted ? cur.moduleId : null;

    // Capture the slot's live world position relative to orbitRigGroup BEFORE unmounting.
    worldPivotGroup.updateMatrixWorld(true);
    cur.pivotGroup.getWorldPosition(_tmpPosA);
    cur.pivotGroup.getWorldQuaternion(_tmpQuatA);
    const localStart = orbitRigGroup.worldToLocal(_tmpPosA.clone());
    localStart.y += cur.spec.dimensions.height * 0.5;

    await mountSlotPreset(slotId, 'empty', { animate: false });
    syncHologramVisibility();

    if (prevModuleId && orbitPods.has(prevModuleId)) {
      const pod = orbitPods.get(prevModuleId);
      orbitRigGroup.visible = true;
      pod.group.visible = true;
      pod.cage.visible = true;
      pod.group.position.copy(localStart);
      pod.group.quaternion.copy(_tmpQuatA);
      pod.group.scale.setScalar(0.85);
      pod.mode = 'ejecting';
      pod.flight = {
        elapsed: 0,
        duration: Math.max(0.2, duration),
        startPos: localStart,
        startQuat: _tmpQuatA.clone(),
      };
    }
  }

  function dismissCubeOrbit({ instant = false, duration = 0.55 } = {}) {
    if (!orbitRigReady) return;
    if (instant) {
      orbitRigGroup.visible = false;
      for (const pod of orbitPods.values()) {
        pod.mode = 'hidden';
        pod.flight = null;
        pod.group.visible = false;
      }
      return;
    }
    for (const pod of orbitPods.values()) {
      if (pod.mode === 'orbit' || pod.mode === 'ejecting') {
        pod.mode = 'dismissing';
        pod.flight = {
          elapsed: 0,
          duration,
          startPos: pod.group.position.clone(),
        };
      }
    }
  }

  function triggerSnapSettle(slotId) {
    const st = slotLoader.getSlotState(slotId);
    if (st.object) st.object.visible = true;
    syncHologramVisibility();
    spawnLandingPulse(st.anchor, st.spec);
    // Crisp micro-bounce settle right at the slot floor.
    st.animGroup.position.set(0, 0.55, 0);
    st.animGroup.rotation.set(0, 0, 0);
    st.animGroup.scale.setScalar(1.06);
    activeLandingAnims.set(slotId, {
      elapsed: 0.42,
      duration: 0.68,
      animGroup: st.animGroup,
      pulseFired: true,
      anchor: st.anchor,
      spec: st.spec,
      isMicroSettle: true,
    });
    sun.shadow.needsUpdate = true;
  }

  function updateCubeOrbit(dt) {
    if (!orbitRigReady || !orbitRigGroup.visible) return;
    orbitAngleOffset += dt * 0.32;
    worldPivotGroup.updateMatrixWorld(true);

    let anyVisible = false;
    for (const pod of orbitPods.values()) {
      if (pod.model?.userData?.animate && pod.group.visible) {
        pod.model.userData.animate(simTime, dt);
      }

      if (pod.mode === 'orbit') {
        anyVisible = true;
        computeOrbitPos(pod.def, pod.group.position);
        orientPodTowardFront(pod);
        pod.group.scale.setScalar(pod.orbitScale);
      } else if (pod.mode === 'flying_in' && pod.flight) {
        anyVisible = true;
        pod.flight.elapsed += dt;
        const p = Math.min(1, pod.flight.elapsed / pod.flight.duration);
        const k = easeInOutCubic(p);

        const st = slotLoader.getSlotState(pod.flight.slotId);
        st.pivotGroup.getWorldPosition(_tmpPosB);
        st.pivotGroup.getWorldQuaternion(_tmpQuatB);
        const endLocal = orbitRigGroup.worldToLocal(_tmpPosB);
        endLocal.y += st.spec.dimensions.height * 0.5;

        // High arched Bezier midpoint for dramatic Rubik's-cube swoop into the slot.
        _tmpPosC.lerpVectors(pod.flight.startPos, endLocal, 0.5);
        _tmpPosC.y += 7.5;

        const inv = 1 - k;
        pod.group.position.set(
          inv * inv * pod.flight.startPos.x + 2 * inv * k * _tmpPosC.x + k * k * endLocal.x,
          inv * inv * pod.flight.startPos.y + 2 * inv * k * _tmpPosC.y + k * k * endLocal.y,
          inv * inv * pod.flight.startPos.z + 2 * inv * k * _tmpPosC.z + k * k * endLocal.z,
        );

        // Smoothly align orientation with spinning slot + dramatic 360° twist on approach.
        pod.group.quaternion.slerpQuaternions(pod.flight.startQuat, _tmpQuatB, k);
        _tmpSpinQuat.setFromAxisAngle(_upAxis, (1 - easeOutCubic(p)) * Math.PI * 2);
        pod.group.quaternion.multiply(_tmpSpinQuat);

        const targetScale = 0.62;
        pod.group.scale.setScalar(pod.flight.startScale + (targetScale - pod.flight.startScale) * k);
        pod.cage.visible = p < 0.86;

        if (p >= 1) {
          pod.mode = 'docked';
          pod.flight = null;
          pod.group.visible = false;
          triggerSnapSettle(st.slotId);
        }
      } else if (pod.mode === 'ejecting' && pod.flight) {
        anyVisible = true;
        pod.flight.elapsed += dt;
        const p = Math.min(1, pod.flight.elapsed / pod.flight.duration);
        const k = easeOutCubic(p);

        computeOrbitPos(pod.def, _tmpPosB);
        _tmpPosC.lerpVectors(pod.flight.startPos, _tmpPosB, 0.5);
        _tmpPosC.y += 6.0;

        const inv = 1 - k;
        pod.group.position.set(
          inv * inv * pod.flight.startPos.x + 2 * inv * k * _tmpPosC.x + k * k * _tmpPosB.x,
          inv * inv * pod.flight.startPos.y + 2 * inv * k * _tmpPosC.y + k * k * _tmpPosB.y,
          inv * inv * pod.flight.startPos.z + 2 * inv * k * _tmpPosC.z + k * k * _tmpPosB.z,
        );
        pod.group.rotation.set(
          -0.34 * k,
          (1 - k) * Math.PI * 1.5,
          0,
        );
        pod.group.scale.setScalar(0.5 + 0.5 * k);

        if (p >= 1) {
          pod.mode = 'orbit';
          pod.flight = null;
        }
      } else if (pod.mode === 'dismissing' && pod.flight) {
        anyVisible = true;
        pod.flight.elapsed += dt;
        const p = Math.min(1, pod.flight.elapsed / pod.flight.duration);
        const k = p * p;
        pod.group.position.copy(pod.flight.startPos);
        pod.group.position.x *= 1 + k * 0.7;
        pod.group.position.z *= 1 + k * 0.7;
        pod.group.position.y += k * 14.0;
        pod.group.rotation.y += dt * 4.5;
        pod.group.scale.setScalar(Math.max(0.01, 1 - k));
        if (p >= 1) {
          pod.mode = 'hidden';
          pod.flight = null;
          pod.group.visible = false;
        }
      }
    }

    if (!anyVisible) orbitRigGroup.visible = false;
  }

  async function playCubeShowcase() {
    if (!slotsInitialized) await initSlotsWorld({ startEmpty: true });
    if (freeRoam) setFreeRoam(false);
    cubeShowcaseActive = false;
    await emptyAllSlots({ animate: false });
    await prepareCubeOrbit();
    worldPivotGroup.rotation.y = 0;

    // Pick a fresh random 3-module combo (always featuring at least 1 glowing easter egg for maximum contrast).
    const pool = ['egg_cyber_cube', 'egg_vending_hub', 'mod_convenience_store', 'mod_bank_lobby', 'mod_afterglow_bar'];
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    cubeShowcaseCombo = [
      { slot: 'slot_convenience_store', preset: shuffled[0] },
      { slot: 'slot_afterglow_bar', preset: shuffled[1] },
      { slot: 'slot_bank_lobby', preset: shuffled[2] },
    ];

    easeCameraTo({ pos: [0, 56.0, 102.0], target: [0, 14.0, WORLD_CENTER_Z], fov: 44 }, { duration: 0.75 });
    cubeShowcaseTime = 0;
    cubeShowcaseStep = 0;
    cubeShowcaseActive = true;
  }

  function spawnLandingPulse(anchor, spec) {
    const radius = Math.max(spec.dimensions.width, spec.dimensions.depth) * 0.42;
    const ringGeo = new RingGeometry(radius * 0.72, radius, 48);
    const ringMat = new MeshBasicMaterial({
      color: 0x38f8e8,
      transparent: true,
      opacity: 0.92,
      side: DoubleSide,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    const ring = new Mesh(ringGeo, ringMat);
    ring.userData.__ignoreStats = true;
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.08, -spec.dimensions.depth / 2);
    ring.scale.setScalar(0.3);
    anchor.add(ring);
    activePulseRings.push({ mesh: ring, mat: ringMat, elapsed: 0, duration: 0.56, maxScale: 1.65 });
  }

  function flushExitAnimsForSlot(slotId) {
    for (let i = activeExitAnims.length - 1; i >= 0; i--) {
      if (activeExitAnims[i].slotId === slotId) {
        const ex = activeExitAnims[i];
        ex.holder.parent?.remove(ex.holder);
        ex.dispose();
        activeExitAnims.splice(i, 1);
      }
    }
  }

  function startExitAnimation({ slotId, object, dispose, pivotGroup }, animate) {
    flushExitAnimsForSlot(slotId);
    const wrappedDispose = () => {
      atmosphere.detachModule(object);
      dispose();
    };
    if (!animate) {
      wrappedDispose();
      return;
    }
    const spec = slotLoader.getSlotState(slotId).spec;
    const holder = new Group();
    holder.name = `exit_anim_${slotId}`;
    const innerOffset = new Group();
    innerOffset.position.set(0, 0, spec.dimensions.depth / 2);
    innerOffset.add(object);
    holder.add(innerOffset);
    pivotGroup.add(holder);
    activeExitAnims.push({ slotId, holder, elapsed: 0, duration: 0.38, dispose: wrappedDispose });
  }

  function startLandingAnimation(slotId, animate) {
    const st = slotLoader.getSlotState(slotId);
    const animGroup = st.animGroup;
    if (!animate) {
      activeLandingAnims.delete(slotId);
      animGroup.position.set(0, 0, 0);
      animGroup.rotation.set(0, 0, 0);
      animGroup.scale.setScalar(1);
      return;
    }
    animGroup.position.set(0, 4.8, 0);
    animGroup.rotation.set(0, Math.PI * 1.5, 0);
    animGroup.scale.setScalar(0.84);
    activeLandingAnims.set(slotId, {
      elapsed: 0,
      duration: 0.68,
      animGroup,
      pulseFired: false,
      anchor: st.anchor,
      spec: st.spec,
    });
  }

  function syncHologramVisibility() {
    if (!slotsInitialized) return;
    for (const st of slotLoader.getSlots()) {
      const holo = slotHolograms.get(st.slotId);
      if (holo) holo.visible = !st.mounted;
    }
  }

  async function initSlotsWorld({ startEmpty = false } = {}) {
    if (slotsInitialized) return;
    loadingPanel.hidden = false;
    progressEl.value = 18;
    pctEl.textContent = '18%';

    await slotLoader.loadBaseStreet();
    progressEl.value = 52;
    pctEl.textContent = '52%';

    for (const st of slotLoader.getSlots()) {
      const holo = buildSlotHologram(st.spec);
      holo.userData.ciwNavigationExcluded = true;
      holo.visible = true;
      st.anchor.add(holo);
      slotHolograms.set(st.slotId, holo);
    }

    slotsInitialized = true;
    if (!startEmpty) {
      const slots = slotLoader.getSlots();
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        await slotLoader.mountModule(s.slotId, s.spec.moduleUrl, {
          moduleId: s.spec.moduleId,
          label: getPresetLabel(s.spec.moduleId),
          autoFit: false,
        });
        const pct = Math.round(52 + ((i + 1) / slots.length) * 48);
        progressEl.value = pct;
        pctEl.textContent = `${pct}%`;
      }
    } else {
      progressEl.value = 100;
      pctEl.textContent = '100%';
    }

    syncHologramVisibility();
    syncSlotsUI();
    updateSlotsStats();
    sun.shadow.needsUpdate = true;
    loadingPanel.hidden = true;
  }

  async function mountSlotPreset(slotId, presetId, { animate = true } = {}) {
    if (!slotsInitialized) await initSlotsWorld({ startEmpty: true });
    const onDetach = info => startExitAnimation(info, animate);

    if (presetId === 'empty') {
      activeLandingAnims.delete(slotId);
      const st = slotLoader.unmountSlot(slotId, { onDetach, restoreProxy: false });
      st.animGroup.position.set(0, 0, 0);
      st.animGroup.rotation.set(0, 0, 0);
      st.animGroup.scale.setScalar(1);
      syncHologramVisibility();
      return st;
    }

    const preset = SLOT_PRESETS.find(p => p.id === presetId);
    if (!preset) throw new RangeError(`Unknown slot preset: ${presetId}`);

    let state;
    if (preset.type === 'glb') {
      const spec = slotLoader.getSlotState(slotId).spec;
      const isNative = preset.id === spec.moduleId;
      state = await slotLoader.mountModule(slotId, preset.url, {
        moduleId: preset.id,
        label: getPresetLabel(preset.id),
        autoFit: !isNative,
        alignZ: isNative ? 'center' : 'front',
        onDetach,
      });
    } else if (preset.type === 'egg') {
      const egg = EASTER_EGG_CATALOG[preset.id];
      state = await slotLoader.mountModule(slotId, egg.create, {
        moduleId: egg.id,
        label: currentLang === 'zh' ? egg.labelZh : egg.labelEn,
        autoFit: false,
        onDetach,
      });
    }

    syncHologramVisibility();
    startLandingAnimation(slotId, animate);
    return state;
  }

  async function mountCustomFile(slotId, file, { animate = true } = {}) {
    if (!slotsInitialized) await initSlotsWorld({ startEmpty: true });
    if (!file || !/\.(glb|gltf)$/i.test(file.name || '')) {
      showToast(t('toast_invalid_file'));
      return null;
    }
    const onDetach = info => startExitAnimation(info, animate);
    const state = await slotLoader.mountModule(slotId, file, {
      autoFit: true,
      alignZ: 'center',
      onDetach,
    });
    syncHologramVisibility();
    startLandingAnimation(slotId, animate);
    showToast(`${file.name} → ${getSlotDisplayName(slotId)}`);
    return state;
  }

  async function emptyAllSlots({ animate = true } = {}) {
    if (!slotsInitialized) await initSlotsWorld({ startEmpty: true });
    for (const st of slotLoader.getSlots()) {
      await mountSlotPreset(st.slotId, 'empty', { animate });
    }
  }

  async function snapAllNative({ animate = true } = {}) {
    if (!slotsInitialized) await initSlotsWorld({ startEmpty: true });
    for (const st of slotLoader.getSlots()) {
      await mountSlotPreset(st.slotId, st.spec.moduleId, { animate });
    }
  }

  async function shuffleSlots({ animate = true } = {}) {
    if (!slotsInitialized) await initSlotsWorld({ startEmpty: true });
    const pool = ['mod_convenience_store', 'mod_bank_lobby', 'mod_afterglow_bar', 'egg_cyber_cube', 'egg_vending_hub'];
    const used = new Set();
    for (const st of slotLoader.getSlots()) {
      const choices = pool.filter(id => id !== st.moduleId && !used.has(id));
      const pick = choices[Math.floor(Math.random() * choices.length)] || pool[0];
      used.add(pick);
      await mountSlotPreset(st.slotId, pick, { animate });
    }
  }

  function downloadExportManifest() {
    const manifestObj = slotLoader.exportManifest();
    const jsonText = JSON.stringify(manifestObj, null, 2);
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'street-slots.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(t('toast_exported'));
    return manifestObj;
  }

  // =========================================================================
  // Smooth Camera Easing & Free Roam State
  // =========================================================================
  let freeRoam = false;
  let manualCamera = false;
  let roamYaw = 0;
  let roamPitch = 0;
  let draggingRoam = false;
  let lastPointer = { x: 0, y: 0 };
  const keys = new Set();

  let cameraTween = null; // { fromPos, toPos, fromTarget, toTarget, fromFov, toFov, elapsed, duration }

  function easeCameraTo({ pos, target, fov = 46 }, { instant = false, duration = 0.65 } = {}) {
    manualCamera = false;
    if (freeRoam) setFreeRoam(false);
    controls.enabled = true;
    if (instant) {
      cameraTween = null;
      camera.fov = fov;
      camera.updateProjectionMatrix();
      camera.position.fromArray(pos);
      controls.target.fromArray(target);
      camera.lookAt(controls.target);
      controls.update();
      return;
    }
    cameraTween = {
      fromPos: camera.position.clone(),
      toPos: new Vector3().fromArray(pos),
      fromTarget: controls.target.clone(),
      toTarget: new Vector3().fromArray(target),
      fromFov: camera.fov,
      toFov: fov,
      elapsed: 0,
      duration,
    };
  }

  function focusSlot(slotId, instant = false) {
    selectedSlotId = slotId;
    syncSlotsUI();
    const camCfg = SLOT_CAMERAS[slotId] || SLOT_CAMERAS.overview;
    easeCameraTo(camCfg, { instant });
  }

  function focusOverview(instant = false) {
    easeCameraTo(SLOT_CAMERAS.overview, { instant });
  }

  // =========================================================================
  // Workbench UI Rendering & Event Sync
  // =========================================================================
  function syncTweakPanel() {
    if (!slotsInitialized) return;
    const st = slotLoader.getSlotState(selectedSlotId);
    tweakSlotTitle.textContent = getSlotDisplayName(selectedSlotId);
    const { rotYDeg, offsetX, offsetZ, scaleMultiplier } = st.transform;
    sliderRot.value = String(Math.round(rotYDeg));
    sliderX.value = offsetX.toFixed(2);
    sliderZ.value = offsetZ.toFixed(2);
    sliderScale.value = scaleMultiplier.toFixed(2);
    valRot.textContent = `${Math.round(rotYDeg)}°`;
    valX.textContent = `${offsetX.toFixed(2)}m`;
    valZ.textContent = `${offsetZ.toFixed(2)}m`;
    valScale.textContent = `${scaleMultiplier.toFixed(2)}×`;
    dropTargetLabel.textContent = getSlotDisplayName(selectedSlotId);
  }

  const slotRowRefs = new Map();

  function ensureSlotRowDOM(st) {
    if (slotRowRefs.has(st.slotId)) return slotRowRefs.get(st.slotId);

    const row = document.createElement('div');
    row.className = 'slot-row';
    row.dataset.slotCard = st.slotId;

    const head = document.createElement('div');
    head.className = 'slot-row-head';
    head.addEventListener('click', () => focusSlot(st.slotId));

    const titleWrap = document.createElement('div');
    titleWrap.className = 'slot-row-title-wrap';
    const title = document.createElement('span');
    title.className = 'slot-row-name';
    const currentName = document.createElement('span');
    currentName.className = 'slot-row-current';
    titleWrap.append(title, currentName);

    const dimsEl = document.createElement('span');
    dimsEl.className = 'slot-row-dims';
    head.append(titleWrap, dimsEl);

    const ctrlRow = document.createElement('div');
    ctrlRow.className = 'slot-controls-row';

    const select = document.createElement('select');
    select.className = 'slot-select';
    const presetOpts = SLOT_PRESETS.map(preset => {
      const opt = document.createElement('option');
      opt.value = preset.id;
      select.appendChild(opt);
      return { preset, opt };
    });
    const customOpt = document.createElement('option');
    customOpt.hidden = true;
    select.addEventListener('change', () => {
      selectedSlotId = st.slotId;
      const chosen = select.value;
      void mountSlotPreset(st.slotId, chosen, { animate: true }).finally(() => syncAllUI());
    });

    const uploadBtn = document.createElement('button');
    uploadBtn.type = 'button';
    uploadBtn.className = 'slot-upload-btn';
    uploadBtn.innerHTML =
      '<span class="icon-box" aria-hidden="true"><re-icon icon="upload" weight="outline" size="18" stroke-width="1.5" decorative></re-icon></span>';
    uploadBtn.addEventListener('click', () => {
      selectedSlotId = st.slotId;
      pendingUploadSlotId = st.slotId;
      fileInput.value = '';
      fileInput.click();
    });
    ctrlRow.append(select, uploadBtn);

    const quickRow = document.createElement('div');
    quickRow.className = 'slot-intent-actions';
    const quickIds = [st.spec.moduleId, 'egg_cyber_cube', 'egg_vending_hub', 'empty'];
    const chipRefs = quickIds.map(id => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'slot-chip-btn';
      b.dataset.quickId = id;
      b.addEventListener('click', () => {
        selectedSlotId = st.slotId;
        void mountSlotPreset(st.slotId, id, { animate: true }).finally(() => syncAllUI());
      });
      quickRow.appendChild(b);
      return { id, btn: b };
    });

    // Per-row drag & drop support.
    row.addEventListener('dragover', e => {
      e.preventDefault();
      e.stopPropagation();
      row.classList.add('is-dragover');
    });
    row.addEventListener('dragleave', () => row.classList.remove('is-dragover'));
    row.addEventListener('drop', e => {
      e.preventDefault();
      e.stopPropagation();
      row.classList.remove('is-dragover');
      dropOverlay.hidden = true;
      const file = e.dataTransfer?.files?.[0];
      if (file) {
        selectedSlotId = st.slotId;
        void mountCustomFile(st.slotId, file, { animate: true }).finally(() => syncAllUI());
      }
    });

    row.append(head, ctrlRow, quickRow);
    slotCardsEl.appendChild(row);
    const ref = { row, title, currentName, dimsEl, select, presetOpts, customOpt, uploadBtn, chipRefs };
    slotRowRefs.set(st.slotId, ref);
    return ref;
  }

  function syncSlotsUI() {
    if (!slotsInitialized) return;
    const slots = slotLoader.getSlots();

    for (const st of slots) {
      const ref = ensureSlotRowDOM(st);
      ref.row.classList.toggle('is-selected', st.slotId === selectedSlotId);

      const dims = st.spec.dimensions;
      ref.title.textContent = getSlotDisplayName(st.slotId);
      ref.currentName.textContent = st.mounted
        ? (getPresetLabel(st.moduleId) || st.label || st.moduleId)
        : t('empty_badge');
      ref.dimsEl.textContent = `${dims.width.toFixed(0)}×${dims.depth.toFixed(0)}m`;

      const targetVal = st.mounted ? st.moduleId : 'empty';
      ref.select.setAttribute('aria-label', getSlotDisplayName(st.slotId));
      for (const { preset, opt } of ref.presetOpts) {
        opt.textContent = currentLang === 'zh' ? preset.labelZh : preset.labelEn;
        opt.selected = preset.id === targetVal;
      }

      const isCustom = st.mounted && !SLOT_PRESETS.some(p => p.id === st.moduleId);
      if (isCustom) {
        ref.customOpt.value = st.moduleId;
        ref.customOpt.textContent = `GLB: ${st.label || st.moduleId}`;
        ref.customOpt.hidden = false;
        ref.customOpt.selected = true;
        if (ref.customOpt.parentElement !== ref.select) ref.select.appendChild(ref.customOpt);
      } else if (ref.customOpt.parentElement === ref.select) {
        ref.customOpt.remove();
      }
      // Explicitly lock native <select> value + option.selected so popup checkmarks never desync.
      ref.select.value = targetVal;

      ref.uploadBtn.title = t('upload_glb');
      ref.uploadBtn.setAttribute('aria-label', `${t('upload_glb')} · ${getSlotDisplayName(st.slotId)}`);

      const quickLabels = {
        [st.spec.moduleId]: currentLang === 'zh' ? '原装' : 'Native',
        egg_cyber_cube: t('egg_cube_short'),
        egg_vending_hub: t('egg_vend_short'),
        empty: t('empty_badge'),
      };
      for (const { id, btn } of ref.chipRefs) {
        btn.textContent = quickLabels[id] || id;
        const active = (id === 'empty' && !st.mounted) || (st.mounted && st.moduleId === id);
        btn.setAttribute('aria-pressed', String(active));
      }
    }
    syncTweakPanel();
  }

  function updateSlotsStats() {
    if (appMode !== 'slots' || !slotsInitialized) return;
    const stats = measureModelStats(slotLoader.rootGroup);
    const mountedCount = slotLoader.getSlots().filter(s => s.mounted).length;
    statFile.textContent = `street-slots.json (${mountedCount}/3)`;
    statSize.textContent = '16.63 MB';
    statTris.textContent = stats.triangles.toLocaleString('en-US');
    statMeshes.textContent = String(stats.meshes);
    statMats.textContent = String(stats.materials);
  }

  // =========================================================================
  // Day 1 Inspector Functions (Preserved intact)
  // =========================================================================
  async function loadSingleModule(modId) {
    if (moduleCache.has(modId)) return moduleCache.get(modId);
    const meta = MODULE_CATALOG[modId];
    const response = await fetch(meta.url);
    if (!response.ok) throw new Error(`Failed to fetch ${meta.url}: ${response.status}`);
    const buffer = await response.arrayBuffer();
    const gltf = await loader.parseAsync(buffer, '');
    const root = new Group();
    root.name = `inspect_${modId}`;
    root.add(gltf.scene);
    prepareStreetObject(root, {
      moduleId: modId,
      isBaseStreet: modId === 'mod_base_street',
      storeOriginalMats: originalMats,
    });
    const entry = { id: modId, root, scenes: gltf.scenes };
    moduleCache.set(modId, entry);
    return entry;
  }

  function applyShading(shade) {
    activeShade = shade;
    inspectorGroup.traverse(node => {
      if (!node.isMesh) return;
      if (shade === 'clay') node.material = clayMat;
      else if (shade === 'wireframe') node.material = wireMat;
      else if (originalMats.has(node)) node.material = originalMats.get(node);
    });
    document.querySelectorAll('[data-shade]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.shade === shade));
    });
  }

  function hideLightReticle() {
    draggingLight = false;
    if (lightDragReticle) {
      lightDragReticle.hidden = true;
      lightDragReticle.classList.remove('is-dragging');
    }
  }

  function setFreeRoam(enabled) {
    manualCamera = false;
    cameraTween = null;
    freeRoam = Boolean(enabled);
    if (freeRoam) hideLightReticle();
    controls.enabled = !freeRoam && !(appMode === 'lighting' && dragLightEnabled);
    if (freeRoam) {
      turntable = false;
      document.getElementById('turntable-btn').setAttribute('aria-pressed', 'false');
      camera.position.set(-0.2, 1.72, 9.6);
      roamYaw = 0;
      roamPitch = 0;
      camera.rotation.set(roamPitch, roamYaw, 0, 'YXZ');
    }
    document.getElementById('roam-btn').setAttribute('aria-pressed', String(freeRoam));
    document.getElementById('slots-roam-btn').setAttribute('aria-pressed', String(freeRoam));
    document.getElementById('lighting-roam-btn')?.setAttribute('aria-pressed', String(freeRoam));
    document.getElementById('autonav-roam-btn')?.setAttribute('aria-pressed', String(freeRoam));
    syncAllUI();
  }

  function applyCameraFor(modId) {
    manualCamera = false;
    cameraTween = null;
    controls.enabled = !freeRoam;
    const cfg = MODULE_CATALOG[modId].camera;
    camera.fov = cfg.fov;
    camera.updateProjectionMatrix();
    camera.position.fromArray(cfg.pos);
    controls.target.fromArray(cfg.target);
    camera.lookAt(controls.target);
    controls.update();
  }

  async function selectModule(modId) {
    if (!Object.hasOwn(MODULE_CATALOG, modId)) throw new RangeError(`Unknown module: ${modId}`);
    const token = ++selectModuleToken;
    activeModuleId = modId;
    loadingPanel.hidden = false;
    progressEl.value = 15;
    pctEl.textContent = '15%';

    const idsToLoad =
      modId === 'all_district'
        ? ['mod_base_street', 'mod_convenience_store', 'mod_bank_lobby', 'mod_afterglow_bar']
        : [modId];

    const loadedEntries = [];
    for (let i = 0; i < idsToLoad.length; i++) {
      const entry = await loadSingleModule(idsToLoad[i]);
      if (token !== selectModuleToken || appMode !== 'inspector') return null;
      loadedEntries.push(entry);
      const pct = Math.round(((i + 1) / idsToLoad.length) * 100);
      progressEl.value = pct;
      pctEl.textContent = `${pct}%`;
    }

    if (token !== selectModuleToken || appMode !== 'inspector') return null;
    inspectorGroup.clear();
    for (const entry of loadedEntries) {
      if (modId === 'all_district') {
        const slot = slotsManifest.slots.find(s => s.moduleId === entry.id);
        if (slot) {
          entry.root.position.fromArray(slot.position);
          entry.root.rotation.fromArray([...slot.rotationEulerRad, 'XYZ']);
        } else {
          entry.root.position.set(0, 0, 0);
          entry.root.rotation.set(0, 0, 0);
          const proxies = new Set([...slotsManifest.slots.map(s => s.proxyNodeName), 'proxy_afterglow_patio_1', 'proxy_afterglow_patio_2']);
          entry.root.traverse(n => {
            if (proxies.has(n.name)) n.visible = false;
            if (n.name === 'veh_templates') n.visible = false;
          });
        }
      } else {
        entry.root.position.set(0, 0, 0);
        entry.root.rotation.set(0, 0, 0);
        entry.root.traverse(n => {
          if (n.name.startsWith('proxy_')) n.visible = true;
          if (n.name === 'veh_templates') n.visible = false;
        });
      }
      inspectorGroup.add(entry.root);
    }

    inspectorGroup.updateWorldMatrix(true, true);
    sun.shadow.needsUpdate = true;
    applyShading(activeShade);
    if (modId !== 'all_district' && freeRoam) setFreeRoam(false);
    if (!freeRoam) applyCameraFor(modId);

    const stats = measureModelStats(inspectorGroup);
    const meta = MODULE_CATALOG[modId];
    statFile.textContent = meta.file;
    statSize.textContent = `${(meta.bytes / 1048576).toFixed(2)} MB`;
    statTris.textContent = stats.triangles.toLocaleString('en-US');
    statMeshes.textContent = String(stats.meshes);
    statMats.textContent = String(stats.materials);
    loadingPanel.hidden = true;

    document.querySelectorAll('[data-module]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.module === modId));
    });
    statusEl.textContent = `Loaded ${meta.file}`;
    return { ...stats, backend, moduleId: modId, freeRoam };
  }

  // =========================================================================
  // Mode & Language Switching
  // =========================================================================
  const town = {
    root: new Group(),
    cast: null,
    car: null,
    traffic: null,
    director: null,
    sfx: createTownSfx(),
    folded: false,
    selected: null,
    activeSkill: 'snatch_coffee',
    cameraView: 'street',
    godRig: { x: 0, height: 14.5, z: 4.5 },
    godBlend: null,
    shake: null,
    workbenchPose: null,
  };
  town.root.name = 'Play town';
  town.root.visible = false;
  scene.add(town.root);
  const playing = () => appMode === 'play' && town.root.visible;
  const prefersReducedMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

  function triggerCameraShake(intensity = 0.16, duration = 0.24) {
    if (!playing() || prefersReducedMotion()) return;
    town.shake = {
      intensity: Math.min(0.35, Math.max(0.02, Number(intensity) || 0.16)),
      duration: Math.max(0.08, Number(duration) || 0.24),
      elapsed: 0,
    };
  }

  const godTargetPos = new Vector3();
  const godLookTarget = new Vector3();
  const godTargetQuat = new Quaternion();

  function applyGodCamera(dt = 0, moveF = 0, moveR = 0) {
    if (dt > 0 && (moveF || moveR)) {
      town.godRig.x = Math.max(-9.5, Math.min(9.5, town.godRig.x + moveR * 11.5 * dt));
      town.godRig.z = Math.max(-8.0, Math.min(12.5, town.godRig.z - moveF * 11.5 * dt));
    }
    if (camera.fov !== 48) {
      camera.fov = 48;
      camera.updateProjectionMatrix();
    }
    godTargetPos.set(town.godRig.x, town.godRig.height, town.godRig.z);
    godLookTarget.set(town.godRig.x, 0.5, town.godRig.z - town.godRig.height);

    if (town.godBlend) {
      town.godBlend.elapsed += dt;
      const t = Math.min(1, town.godBlend.elapsed / town.godBlend.duration);
      const k = easeInOutCubic(t);
      camera.position.copy(godTargetPos);
      camera.lookAt(godLookTarget);
      godTargetQuat.copy(camera.quaternion);
      camera.position.lerpVectors(town.godBlend.fromPos, godTargetPos, k);
      camera.quaternion.slerpQuaternions(town.godBlend.fromQuat, godTargetQuat, k);
      if (t >= 1) town.godBlend = null;
    } else {
      camera.position.copy(godTargetPos);
      camera.lookAt(godLookTarget);
    }
    camera.updateMatrixWorld(true);
  }

  function applyTownCameraPose(dt = 0, { moveF = 0, moveR = 0 } = {}) {
    if (manualCamera) return;
    if (town.cameraView === 'god') {
      applyGodCamera(dt, moveF, moveR);
    } else if (town.car?.driving) {
      followCar(dt);
    } else {
      applyWalkCamera();
    }
    if (town.shake) {
      if (prefersReducedMotion()) {
        town.shake = null;
      } else {
        town.shake.elapsed += dt;
        const remain = Math.max(0, 1 - town.shake.elapsed / town.shake.duration);
        const amp = town.shake.intensity * remain * remain;
        camera.position.x += Math.sin(simTime * 53.7) * amp * 0.2;
        camera.position.y += Math.cos(simTime * 67.3) * amp * 0.15;
        camera.position.z += Math.sin(simTime * 43.1) * amp * 0.14;
        camera.updateMatrixWorld(true);
        if (town.shake.elapsed >= town.shake.duration) town.shake = null;
      }
    }
  }

  function setTownCameraView(nextView = 'street', { animate = false } = {}) {
    const view = nextView === 'god' ? 'god' : 'street';
    manualCamera = false;
    if (view === 'god') {
      const holder = town.cast?.citizens.find(c => c.hasCoffee);
      const focusZ = holder ? Math.max(-14, Math.min(-6, holder.position.z)) : -10;
      town.godRig.x = 0;
      town.godRig.height = 14.5;
      town.godRig.z = focusZ + 14.5;
      if (animate && town.cameraView !== 'god' && !prefersReducedMotion()) {
        const settleStartPos = new Vector3(0, 11.4, town.godRig.z + 1.4);
        camera.position.copy(settleStartPos);
        camera.lookAt(0, 0.5, focusZ);
        town.godBlend = {
          fromPos: settleStartPos,
          fromQuat: camera.quaternion.clone(),
          elapsed: 0,
          duration: 0.2,
        };
      } else {
        town.godBlend = null;
      }
      town.cameraView = 'god';
      applyTownCameraPose(0);
    } else {
      town.cameraView = 'street';
      town.godBlend = null;
      applyTownCameraPose(0);
    }
    syncTown();
    return town.cameraView;
  }

  function setTownSkill(skill) {
    if (Object.hasOwn(SKILLS, skill)) {
      town.activeSkill = skill;
      syncTown();
    }
    return town.activeSkill;
  }

  function fireSkillAtCitizen(id, skill = town.activeSkill) {
    if (!playing() || !town.director) return false;
    const chosen = Object.hasOwn(SKILLS, skill) ? skill : town.activeSkill;
    town.activeSkill = chosen;
    if (id && town.cast?.citizens.some(c => c.id === id)) {
      town.selected = id;
    }
    const ok = town.director.issueSkill(id, chosen);
    syncTown();
    return ok;
  }

  function startChaosRush(duration = 30) {
    if (playing() && town.director) {
      town.director.startRush(duration);
      syncTown();
    }
    return getPlayState();
  }

  function resetTownChaos() {
    if (town.car) {
      town.car.forceExit();
      town.car.setPose({ x: -3.6, y: -.16, z: -1 }, Math.PI);
    }
    town.cast?.reset();
    town.traffic?.reset();
    town.director?.reset();
    town.sfx.clearHistory();
    town.shake = null;
    town.selected = null;
    if (playing()) {
      const p = town.car.position;
      const safe = findSafeGroundNear(p.x - 1.65, p.z + 2.3);
      setWalkPose({ ...safe, yaw: -.12, pitch: -.045 });
      town.car.tick(0, { playerPosition: walkPose });
      applyTownCameraPose(0);
      syncTown();
    }
    return getPlayState();
  }

  const hud = createTownHud({
    onMode: mode => void setMode(mode),
    onSkill: skill => setTownSkill(skill),
    onToggleView: () => setTownCameraView(town.cameraView === 'god' ? 'street' : 'god', { animate: true }),
    onFold: () => { town.folded = !town.folded; syncTown(); },
    onRush: () => {
      if (!playing() || !town.director) return;
      town.director.startRush(30);
      syncTown();
    },
    onOpenReport: () => {
      if (!playing() || !town.director) return;
      town.director.openTabloid();
      syncTown();
    },
    onReplay: () => {
      resetTownChaos();
      startChaosRush(30);
    },
    onContinue: () => {
      town.director?.dismissTabloid();
      syncTown();
    },
    onReset: () => {
      resetTownChaos();
    },
    onToggleSfx: () => {
      town.sfx.toggleMuted();
      syncTown();
    },
    onWeather: () => {
      const next = ({ sun: 'rain', rain: 'snow', snow: 'sun' })[townWeather()];
      if (next === 'rain') {
        atmosphere.setParams({ focusMode: 'weather', daylightLevel: .16, nightlightLevel: .44, nightLightsLevel: .88, weatherLevel: .58 });
      } else {
        atmosphere.applyPreset(next === 'snow' ? 'winter_snow' : 'sunny_day');
      }
      syncAllUI();
    },
  });

  function townWeather() {
    const state = atmosphere.state;
    if (state.focusMode !== 'weather') return 'sun';
    return state.weatherLevel > .7 ? 'snow' : state.weatherLevel > .25 ? 'rain' : 'sun';
  }

  function syncTown() {
    const story = town.director?.state();
    hud({
      mode: appMode,
      lang: currentLang,
      weather: townWeather(),
      activeSkill: town.activeSkill,
      cameraView: town.cameraView,
      folded: town.folded,
      driving: town.car?.driving || false,
      sfxMuted: town.sfx.isMuted(),
      snatchCount: story?.snatchCount || 0,
      carsStopped: story?.carsStopped || 0,
      involvedCount: story?.involvedCount || 0,
      citizenCount: town.cast?.citizens.length || 10,
      rushActive: Boolean(story?.rushActive),
      rushRemaining: story?.rushRemaining || 0,
      tabloid: story?.tabloid || null,
      history: story?.history || [],
      challenges: story?.challenges || [false, false, false],
      clock: story?.clock || 0,
    });
    if (playing()) town.cast?.layoutBubbles(camera, currentLang);
  }

  function selectCitizen(id) {
    if (!playing() || !town.cast.citizens.some(c => c.id === id)) return false;
    town.selected = id;
    syncTown();
    return true;
  }

  function issueGodCommand(id, cmd) {
    return fireSkillAtCitizen(id, cmd);
  }

  function setCitizenTemper(id, value) {
    if (!playing()) return false;
    const ok = town.director.setTemper(id, Number(value));
    syncTown();
    return ok;
  }

  function setTownRelation(id, other, value) {
    if (!playing()) return false;
    const ok = town.director.setRelation(id, other, value);
    syncTown();
    return ok;
  }

  function followCar(dt = 0) {
    if (!town.car) return;
    if (camera.fov !== 48) {
      camera.fov = 48;
      camera.updateProjectionMatrix();
    }
    chase.update(camera, town.car, walkCollider, dt);
  }

  function boardOrExitCar() {
    if (!playing()) return false;
    if (town.cameraView === 'god') {
      town.cameraView = 'street';
      town.godBlend = null;
    }
    if (!town.car.driving) chase.reset();
    const result = town.car.toggle(walkPose);
    if (town.car.driving) followCar();
    else if (result.position) setWalkPose({ ...result.position, yaw: town.car.yaw + Math.PI, pitch: 0 });
    if (result.blockedReason) showToast(result.blockedReason === 'speed'
      ? (currentLang === 'zh' ? '先踩刹车' : 'Brake before getting out')
      : (currentLang === 'zh' ? '车门旁没有空位' : 'No room by the doors'));
    syncTown();
    return result;
  }

  async function enterTown() {
    if (!town.cast) {
      const street = slotLoader.baseStreetRoot;
      town.cast = await createTownCast({
        scene: town.root,
        loader,
        modelUrl: AUTONAV_NPC_MODEL_URL,
        mocapUrl: AUTONAV_NPC_MOCAP_URL,
        floorAt: (x, z) => walkCollider.floorAt(x, z),
        blocked: (p, r) => walkCollider.blocks(p, r, 1.7),
        dynamicBlocked: (p, r) => {
          if (town.traffic?.isBlocked(p.x, p.z, r)) return true;
          if (!town.car) return false;
          const dx = p.x - town.car.position.x;
          const dz = p.z - town.car.position.z;
          const fwdDist = dx * Math.sin(town.car.yaw) + dz * Math.cos(town.car.yaw);
          const sideDist = dx * Math.cos(town.car.yaw) - dz * Math.sin(town.car.yaw);
          return Math.abs(sideDist) < .92 + r && Math.abs(fwdDist) < 1.85 + r;
        },
      });
      town.director = createGodDirector(town.cast.citizens, {
        onSplash: pos => town.cast?.coffeeProps.spawnSplash(pos),
        onSpill: (pos, floorY) => town.cast?.coffeeProps.spawnSpill(pos, floorY),
        onSfx: name => town.sfx.play(name),
        onShake: (intensity, duration) => triggerCameraShake(intensity, duration),
        knockback: (citizen, dx, dz, dist) => town.cast?.knockback(citizen, dx, dz, dist),
      });
      town.traffic = createStreetTraffic(street, {
        onEvent: event => town.director?.vehicleEvent(event),
      });
      town.root.add(town.traffic.root);
      town.car = createPlayerVehicle({
        scene: town.root,
        model: mercerVehicle(street),
        start: { x: -3.6, z: -1, y: -.16, yaw: Math.PI },
        floorAt: (x, z) => walkCollider.floorAt(x, z),
        blocked: (p, r) => walkCollider.blocks(p, r, 1.3) || town.traffic.isBlocked(p.x, p.z, r),
        isDrivable: (p, r) => Math.abs(p.x) + r <= 5.75 && p.z >= -34 && p.z <= 9,
        getResidents: () => town.cast.citizens,
        emit: event => town.director.vehicleEvent(event),
      });
    } else {
      town.car.forceExit();
      town.car.setPose({ x: -3.6, y: -.16, z: -1 }, Math.PI);
      town.cast.reset();
      town.traffic.reset();
      town.director.reset();
    }
    town.cameraView = 'street';
    town.godBlend = null;
    town.shake = null;
    town.root.visible = true;
    const p = town.car.position;
    const safe = findSafeGroundNear(p.x - 1.65, p.z + 2.3);
    setWalkPose({ ...safe, yaw: -.12, pitch: -.045 });
    town.car.tick(0, { playerPosition: walkPose });
    syncTown();
  }

  function townStep(dt, input) {
    town.car.tick(dt, { ...input, playerPosition: walkPose });
    const pedestrians = town.cast.citizens.map(c => c.position);
    if (!town.car.driving) pedestrians.push(walkPose);
    town.traffic.step(dt, town.car.dynamicEntity(), pedestrians);
    town.director.tick(dt, town.traffic.stats().blocked);
    town.cast.tick(dt);
  }

  const scratchProject = new Vector3();
  function getCitizenScreenPoint(id) {
    const citizen = town.cast?.citizens.find(c => c.id === id);
    if (!citizen || !playing()) return null;
    camera.updateMatrixWorld(true);
    scratchProject.set(citizen.position.x, citizen.position.y + 1.05, citizen.position.z).project(camera);
    const rect = canvas.getBoundingClientRect();
    const visible = scratchProject.z >= -1 && scratchProject.z <= 1 &&
      Math.abs(scratchProject.x) <= 0.98 && Math.abs(scratchProject.y) <= 0.98;
    return {
      id: citizen.id,
      x: rect.left + (scratchProject.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-scratchProject.y * 0.5 + 0.5) * rect.height,
      visible,
    };
  }

  function getPlayState() {
    const car = town.car, active = playing();
    const traffic = town.traffic?.stats();
    const story = town.director?.state();
    return {
      active,
      activeSkill: town.activeSkill,
      cameraView: town.cameraView,
      driving: !!car?.driving,
      speed: car?.speed || 0,
      lights: !!car?.lights,
      position: car?.position.clone(),
      yaw: car?.yaw,
      player: { ...walkPose },
      blocked: active ? traffic.blocked : 0,
      traffic: active ? traffic.cars : [],
      citizenCount: town.cast?.citizens.length || 0,
      coffeeHolderId: story?.coffeeHolderId || null,
      snatchCount: story?.snatchCount || 0,
      spillCount: story?.spillCount || 0,
      carsStopped: story?.carsStopped || 0,
      involvedCount: story?.involvedCount || 0,
      rushActive: Boolean(story?.rushActive),
      rushRemaining: story?.rushRemaining || 0,
      tabloid: story?.tabloid || null,
      sfxMuted: town.sfx.isMuted(),
      sfxHistory: town.sfx.getHistory(),
      coffeeProps: town.cast?.coffeeProps.getState() || null,
      citizens: (town.cast?.citizens || []).map(c => ({ ...c, position: c.position.clone() })),
      history: story?.history.slice() || [],
      challenges: story?.challenges.slice() || [],
      hornReactions: story?.hornReactions || 0,
      selected: town.selected,
      weather: townWeather(),
      beaconVisible: active && car.group.getObjectByName('Player vehicle interactive indicator').visible,
    };
  }

  function driveStep({ dt = 1 / 60, ...input } = {}) {
    if (playing() && Number.isFinite(dt)) {
      const duration = Math.min(60, Math.max(0, dt));
      const steps = Math.max(1, Math.ceil(duration * 30));
      const stepDt = duration / steps;
      for (let i = 0; i < steps; i++) {
        townStep(stepDt, input);
      }
      applyTownCameraPose(duration);
      syncTown();
    }
    return getPlayState();
  }
  function syncAllUI() {
    syncTown();
    syncDockVisibility();
    syncWalkUI();
    syncAutoNavUI();
    syncLightingUI();
    if (slotsInitialized) {
      syncSlotsUI();
      updateSlotsStats();
    }
    if (appMode !== 'lighting' || freeRoam || !dragLightEnabled) {
      hideLightReticle();
    }
    if (appMode !== 'slots' && dropOverlay) {
      dropOverlay.hidden = true;
    }
  }

  function applyLanguage(lang) {
    currentLang = lang === 'zh' ? 'zh' : 'en';
    document.documentElement.lang = currentLang;
    const studioLink = document.querySelector('.studio-link');
    studioLink.textContent = currentLang === 'zh' ? '造城工作台' : 'World Studio';
    studioLink.href = '?mode=studio&lang=' + currentLang;
    const dict = I18N[currentLang];
    const subtitleEl = document.getElementById('subtitle-text');
    if (subtitleEl) {
      subtitleEl.textContent = appMode === 'slots' ? dict.subtitle_slots : dict.subtitle_inspector;
    }
    if (langLabelEl) {
      langLabelEl.textContent = currentLang === 'en' ? '中文' : 'EN';
    }
    document.getElementById('loading-label').textContent = dict.loading;
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.dataset.i18n;
      if (dict[key]) el.textContent = dict[key];
    });
    // Always re-sync every dynamic badge, collapsed reopen pill, <select>, drawer & overlay from single source of truth.
    syncAllUI();
  }

  function syncLightingUI() {
    const st = atmosphere.getState();
    if (lightingClockEl) lightingClockEl.textContent = currentLang === 'zh' ? st.statusZh : st.statusEn;
    if (sliderDaylight) sliderDaylight.value = st.daylightLevel.toFixed(2);
    if (valDaylight) valDaylight.textContent = `${Math.round(st.daylightLevel * 100)}%`;
    if (sliderNightlight) sliderNightlight.value = st.nightlightLevel.toFixed(2);
    if (valNightlight) valNightlight.textContent = `${Math.round(st.nightlightLevel * 100)}%`;
    if (sliderNightLights) sliderNightLights.value = st.nightLightsLevel.toFixed(2);
    if (valNightLights) valNightLights.textContent = `${Math.round(st.nightLightsLevel * 100)}%`;
    if (sliderWeather) sliderWeather.value = st.weatherLevel.toFixed(2);
    if (valWeather) valWeather.textContent = `${Math.round(st.weatherLevel * 100)}%`;

    document.querySelectorAll('[data-light-mode]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.lightMode === st.focusMode));
    });
    document.querySelectorAll('[data-atmo-preset]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.atmoPreset === st.preset));
    });
    if (btnDragLightToggle) {
      const active = appMode === 'lighting' && dragLightEnabled && !freeRoam;
      btnDragLightToggle.setAttribute('aria-pressed', String(active));
      const labelSpan = btnDragLightToggle.querySelector('[data-i18n]');
      if (labelSpan) labelSpan.textContent = active ? t('drag_light_on') : t('drag_light_off');
    }
    if (btnPlayDaycycle) {
      btnPlayDaycycle.setAttribute('aria-pressed', String(playDayCycle));
    }
    document.body.dataset.dragLight = (appMode === 'lighting' && dragLightEnabled && !freeRoam) ? '1' : '0';
  }

  function downloadLightingRecipe() {
    const recipe = atmosphere.exportRecipe();
    const blob = new Blob([JSON.stringify(recipe, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lighting-recipe.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(t('toast_recipe_exported'));
    return recipe;
  }

  function buildShareableLookUrl() {
    const st = atmosphere.getState();
    const next = new URL(location.href);
    next.searchParams.set('mode', 'lighting');
    next.searchParams.set('axis', st.focusMode);
    next.searchParams.set('weather', st.weatherLevel.toFixed(2));
    next.searchParams.set('lights', st.nightLightsLevel.toFixed(2));
    next.searchParams.set('day', st.daylightLevel.toFixed(2));
    next.searchParams.set('night', st.nightlightLevel.toFixed(2));
    next.searchParams.delete('preset');
    return next.toString();
  }

  async function copyShareableLookUrl() {
    const url = buildShareableLookUrl();
    try {
      window.history.replaceState(null, '', url);
    } catch {
      // Ignore history errors in sandboxed iframes.
    }
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url);
    } catch {
      // Clipboard API may be blocked in headless or non-focused windows.
    }
    showToast(t('toast_link_copied'));
    return url;
  }

  async function importLightingRecipeFile(file) {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object') throw new Error('bad recipe');
      playDayCycle = false;
      atmosphere.importRecipe(parsed);
      syncLightingUI();
      showToast(t('toast_recipe_imported'));
    } catch {
      showToast(t('toast_recipe_invalid'));
    }
  }

  function syncDockVisibility() {
    if (appMode === 'inspector' || appMode === 'play') {
      if (walkWorkbench) walkWorkbench.hidden = true;
      if (autoNavWorkbench) autoNavWorkbench.hidden = true;
      slotsWorkbench.hidden = true;
      if (lightingWorkbench) lightingWorkbench.hidden = true;
      if (dockReopenBtn) dockReopenBtn.hidden = true;
      return;
    }
    if (appMode === 'walk') {
      if (autoNavWorkbench) autoNavWorkbench.hidden = true;
      slotsWorkbench.hidden = true;
      if (lightingWorkbench) lightingWorkbench.hidden = true;
      if (walkWorkbench) walkWorkbench.hidden = dockCollapsed;
      if (dockReopenBtn) {
        dockReopenBtn.hidden = !dockCollapsed;
        const lbl = dockReopenBtn.querySelector('[data-i18n]');
        if (lbl) lbl.textContent = t('mode_walk');
      }
      return;
    }
    if (appMode === 'autonav') {
      if (walkWorkbench) walkWorkbench.hidden = true;
      slotsWorkbench.hidden = true;
      if (lightingWorkbench) lightingWorkbench.hidden = true;
      if (autoNavWorkbench) autoNavWorkbench.hidden = dockCollapsed;
      if (dockReopenBtn) {
        dockReopenBtn.hidden = !dockCollapsed;
        const lbl = dockReopenBtn.querySelector('[data-i18n]');
        if (lbl) lbl.textContent = t('mode_autonav');
      }
      return;
    }
    if (appMode === 'lighting') {
      if (walkWorkbench) walkWorkbench.hidden = true;
      if (autoNavWorkbench) autoNavWorkbench.hidden = true;
      slotsWorkbench.hidden = true;
      if (lightingWorkbench) lightingWorkbench.hidden = dockCollapsed;
      if (dockReopenBtn) {
        dockReopenBtn.hidden = !dockCollapsed;
        const lbl = dockReopenBtn.querySelector('[data-i18n]');
        if (lbl) lbl.textContent = t('mode_lighting');
      }
      return;
    }
    if (walkWorkbench) walkWorkbench.hidden = true;
    if (autoNavWorkbench) autoNavWorkbench.hidden = true;
    if (lightingWorkbench) lightingWorkbench.hidden = true;
    slotsWorkbench.hidden = dockCollapsed;
    if (dockReopenBtn) {
      dockReopenBtn.hidden = !dockCollapsed;
      const lbl = dockReopenBtn.querySelector('[data-i18n]');
      if (lbl) lbl.textContent = t('open_workbench');
    }
  }

  let modeQueue = Promise.resolve();
  function setMode(mode, options) {
    const change = modeQueue.then(() => activateMode(mode, options));
    modeQueue = change.catch(() => {});
    return change;
  }
  async function activateMode(nextMode, { startEmpty = false } = {}) {
    const prevMode = appMode;
    if (playing() && nextMode !== 'play') {
      town.cameraView = 'street';
      town.godBlend = null;
      town.shake = null;
      town.car.forceExit();
      town.director.stop();
      town.sfx.stop();
      town.cast.coffeeProps.reset();
      town.root.visible = false;
      town.selected = null;
      town.cast.layoutBubbles(camera, currentLang);
      if (town.workbenchPose) Object.assign(walkPose, town.workbenchPose);
    }
    if (nextMode === 'play' && prevMode !== 'play') town.workbenchPose = {...walkPose};
    keys.clear();
    walkClickOrigin = null;
    walkPointerDragging = false;
    appMode = ['inspector','slots','lighting','autonav','walk','play'].includes(nextMode) ? nextMode : 'play';
    document.body.dataset.mode = appMode;
    syncFixtureUI();
    syncTown();
    hideLightReticle();
    if (dropOverlay) dropOverlay.hidden = true;
    if (toastEl) toastEl.hidden = true;
    document.activeElement?.blur?.();

    // Cleanly exit Walk, Driving & Ghost state when leaving Walk mode so keys, car, ghost flight & overlays never leak.
    if (prevMode === 'walk' && appMode !== 'walk') {
      fixtureActions?.setActive(false);
      walkExitingMode = true;
      stopWalkDemo();
      hideNpcPrompt();
      playerVehicle?.forceExit();
      vehicleGroup.visible = false;
      ghostController.setEnabled(false, { syncFromCamera: false });
      ghostController.clearInput();
      walkPointerDragging = false;
      walkOverlayGroup.visible = false;
      walkExitingMode = false;
    }

    document.querySelectorAll('[data-mode-btn]').forEach(btn => {
      btn.setAttribute('aria-selected', String(btn.dataset.modeBtn === appMode));
    });

    if (freeRoam) setFreeRoam(false);
    turntable = false;
    document.getElementById('turntable-btn').setAttribute('aria-pressed', 'false');

    if (appMode === 'play') {
      playDayCycle = false;
      cubeShowcaseActive = false;
      worldPivotGroup.rotation.y = 0;
      setDioramaMode(false);
      dismissCubeOrbit({instant:true});
      inspectorGroup.visible = false;
      inspectorToolbar.hidden = true;
      autoNavGroup.visible = false;
      slotLoader.rootGroup.visible = true;
      syncDockVisibility();
      syncXrayDimState();
      await initSlotsWorld({startEmpty});
      await ensureWalkCollider();
      manualCamera = false;
      cameraTween = null;
      controls.enabled = false;
      await enterTown();
    } else if (appMode === 'walk') {
      playDayCycle = false;
      cubeShowcaseActive = false;
      worldPivotGroup.rotation.y = 0;
      setDioramaMode(false);
      dismissCubeOrbit({ instant: true });
      syncXrayDimState();
      inspectorGroup.visible = false;
      inspectorToolbar.hidden = true;
      syncDockVisibility();
      slotLoader.rootGroup.visible = true;
      await initSlotsWorld({ startEmpty });
      await ensureWalkCollider();
      ensureVehiclesAndTraffic();
      vehicleGroup.visible = true;
      // Silently build A* walk grid & place Alex on the sunlit sidewalk so clicking him guides you immediately.
      if (!autoNavReady || autoNavDirty) {
        await scanAndBuildAutoNav({ animateScan: false, showFeedback: false, silent: true });
      }
      autoNavGroup.visible = true;
      cameraTween = null;
      manualCamera = false;
      controls.enabled = false;
      if (!walkInitialized) {
        walkInitialized = true;
        resetWalkSpawn({ showFeedback: false });
      } else if (!ghostController.enabled) {
        const safe = findSafeGroundNear(walkPose.x, walkPose.z);
        walkPose.x = safe.x;
        walkPose.y = safe.y;
        walkPose.z = safe.z;
        walkPose.eyeY = safe.y + WALK_EYE_HEIGHT;
        walkTelemetry.floorY = safe.y;
        applyWalkCamera();
      }
      walkOverlayGroup.visible = walkNavSurfaceVisible;
    } else if (appMode === 'autonav') {
      playDayCycle = false;
      cubeShowcaseActive = false;
      worldPivotGroup.rotation.y = 0;
      setDioramaMode(false);
      dismissCubeOrbit({ instant: true });
      inspectorGroup.visible = false;
      inspectorToolbar.hidden = true;
      syncDockVisibility();
      slotLoader.rootGroup.visible = true;
      await initSlotsWorld({ startEmpty });
      if (!autoNavReady || autoNavDirty) {
        await scanAndBuildAutoNav({ animateScan: !autoNavReady && document.body.dataset.clean !== '1' });
      }
      autoNavGroup.visible = true;
      syncXrayDimState();
      if (npcPromptState.mode === 'offer' && autoNavActiveCam === 'street') {
        const isPortrait = window.innerHeight > window.innerWidth;
        easeCameraTo(isPortrait ? AUTONAV_ENCOUNTER.cameraPortrait : AUTONAV_ENCOUNTER.camera, { instant: true });
      } else {
        applyAutoNavCamera(autoNavActiveCam, { instant: true });
      }
      controls.enabled = true;
    } else if (appMode === 'lighting') {
      autoNavGroup.visible = false;
      cubeShowcaseActive = false;
      worldPivotGroup.rotation.y = 0;
      setDioramaMode(false);
      dismissCubeOrbit({ instant: true });
      syncXrayDimState();
      inspectorGroup.visible = false;
      inspectorToolbar.hidden = true;
      syncDockVisibility();
      slotLoader.rootGroup.visible = true;
      await initSlotsWorld({ startEmpty });
      easeCameraTo(LIGHTING_HERO_CAMERA, { instant: true });
      controls.enabled = !dragLightEnabled;
    } else if (appMode === 'slots') {
      autoNavGroup.visible = false;
      playDayCycle = false;
      syncXrayDimState();
      inspectorGroup.visible = false;
      inspectorToolbar.hidden = true;
      syncDockVisibility();
      slotLoader.rootGroup.visible = true;
      worldPivotGroup.rotation.y = 0;
      await initSlotsWorld({ startEmpty });
      controls.enabled = true;
      focusOverview(true);
    } else {
      autoNavGroup.visible = false;
      playDayCycle = false;
      cubeShowcaseActive = false;
      worldPivotGroup.rotation.y = 0;
      setDioramaMode(false);
      dismissCubeOrbit({ instant: true });
      syncXrayDimState();
      slotLoader.rootGroup.visible = false;
      syncDockVisibility();
      inspectorToolbar.hidden = false;
      inspectorGroup.visible = true;
      controls.enabled = true;
      await selectModule(params.get('module') || activeModuleId);
    }

    applyLanguage(currentLang);
    sun.shadow.needsUpdate = true;
    return appMode;
  }

  // =========================================================================
  // DOM Event Wiring
  // =========================================================================
  document.querySelectorAll('[data-mode-btn]').forEach(btn => {
    btn.addEventListener('click', () => { void setMode(btn.dataset.modeBtn); });
  });

  document.getElementById('lang-btn').addEventListener('click', () => {
    applyLanguage(currentLang === 'en' ? 'zh' : 'en');
  });

  if (dockCollapseBtn) {
    dockCollapseBtn.addEventListener('click', () => {
      dockCollapsed = true;
      syncDockVisibility();
    });
  }
  document.getElementById('walk-collapse-btn')?.addEventListener('click', () => {
    dockCollapsed = true;
    syncDockVisibility();
  });
  document.getElementById('walk-reset-btn')?.addEventListener('click', () => {
    resetWalkSpawn({ showFeedback: true });
  });
  btnToggleDrive?.addEventListener('click', () => {
    if (appMode !== 'walk') return;
    toggleWalkCar({ forceBoard: true, showFeedback: true });
  });
  btnCarLights?.addEventListener('click', () => {
    toggleCarHeadlights({ showFeedback: true });
  });
  btnCarHorn?.addEventListener('click', () => {
    honkCarHorn({ showFeedback: true });
  });
  carPrompt?.addEventListener('click', () => {
    if (appMode !== 'walk' || playerVehicle?.driving) return;
    toggleWalkCar({ forceBoard: false, showFeedback: true });
  });
  btnToggleGhost?.addEventListener('click', () => {
    if (appMode !== 'walk') return;
    stopWalkDemo();
    ghostController.toggle();
  });
  document.querySelectorAll('[data-ghost-tier]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (appMode !== 'walk') return;
      stopWalkDemo();
      ghostController.setSpeedTier(Number(btn.dataset.ghostTier));
    });
  });
  document.querySelectorAll('[data-walk-demo]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (appMode !== 'walk') return;
      const kind = btn.dataset.walkDemo;
      if (walkDemoState?.kind === kind) {
        stopWalkDemo();
      } else {
        startWalkDemo(kind, { showFeedback: true });
      }
    });
  });
  toggleWalkNavSurfaceBtn?.addEventListener('click', () => {
    toggleWalkNavSurface();
  });

  document.getElementById('autonav-collapse-btn')?.addEventListener('click', () => {
    dockCollapsed = true;
    syncDockVisibility();
  });
  document.getElementById('autonav-reset-cam-btn')?.addEventListener('click', () => {
    applyAutoNavCamera('aerial', { instant: false });
  });
  document.getElementById('autonav-roam-btn')?.addEventListener('click', () => {
    if (!freeRoam) releaseAutoNavFollowGuide();
    setFreeRoam(!freeRoam);
  });
  document.getElementById('btn-rescan-scene')?.addEventListener('click', () => {
    void scanAndBuildAutoNav({ animateScan: true, showFeedback: true });
  });
  npcPromptYesBtn?.addEventListener('click', () => {
    if (npcPromptState.mode === 'arrived') {
      hideNpcPrompt();
      applyAutoNavCamera('aerial', { instant: false });
      showToast(t('toast_click_anywhere'));
    } else {
      acceptNpcGuideOffer();
    }
  });
  npcPromptNoBtn?.addEventListener('click', () => {
    dismissNpcGuideOffer();
  });
  document.querySelectorAll('[data-npc-dest]').forEach(btn => {
    btn.addEventListener('click', () => {
      guideAutoNavTo(btn.dataset.npcDest, {
        showFeedback: true,
        startWithNod: true,
        followCamera: false,
      });
    });
  });

  document.querySelectorAll('[data-nav-guide]').forEach(btn => {
    btn.addEventListener('click', () => {
      guideAutoNavTo(btn.dataset.navGuide, { showFeedback: true });
    });
  });
  document.getElementById('btn-follow-guide')?.addEventListener('click', () => {
    setAutoNavFollowGuide(!autoNavFollowGuide, { instant: false });
  });
  document.querySelectorAll('[data-nav-route]').forEach(btn => {
    btn.addEventListener('click', () => {
      showAutoNavRoute(btn.dataset.navRoute);
    });
  });
  document.querySelectorAll('[data-nav-layer]').forEach(btn => {
    btn.addEventListener('click', () => {
      const layer = btn.dataset.navLayer;
      if (!layer || !Object.hasOwn(autoNavLayers, layer)) return;
      autoNavLayers[layer] = !autoNavLayers[layer];
      if (layer === 'xray') syncXrayDimState();
      if ((layer === 'xray' || layer === 'grid') && autoNavCurrentPath?.waypoints?.length >= 2) {
        buildAutoNavPathVisual(autoNavCurrentPath.waypoints);
      }
      syncAutoNavUI();
    });
  });
  document.querySelectorAll('[data-nav-cam]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.dataset.navCam === 'street' && !autoNavCurrentPath) {
        showNpcGuideOffer('bank', { instantCamera: false, repositionNpc: false });
      } else {
        applyAutoNavCamera(btn.dataset.navCam, { instant: false });
      }
    });
  });
  document.getElementById('lighting-collapse-btn')?.addEventListener('click', () => {
    dockCollapsed = true;
    syncDockVisibility();
  });
  document.getElementById('lighting-reset-cam-btn')?.addEventListener('click', () => {
    easeCameraTo(LIGHTING_HERO_CAMERA, { duration: 0.65 });
  });
  document.getElementById('lighting-roam-btn')?.addEventListener('click', () => {
    setFreeRoam(!freeRoam);
    syncLightingUI();
  });
  if (btnDragLightToggle) {
    btnDragLightToggle.addEventListener('click', () => {
      if (freeRoam) setFreeRoam(false);
      dragLightEnabled = !dragLightEnabled;
      controls.enabled = !dragLightEnabled;
      if (!dragLightEnabled && lightDragReticle) lightDragReticle.hidden = true;
      syncLightingUI();
    });
  }
  document.querySelectorAll('[data-light-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      playDayCycle = false;
      atmosphere.setFocusMode(btn.dataset.lightMode);
      dragLightEnabled = true;
      if (appMode === 'lighting' && !freeRoam) controls.enabled = false;
      syncLightingUI();
    });
  });
  document.querySelectorAll('[data-atmo-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      playDayCycle = false;
      atmosphere.applyPreset(btn.dataset.atmoPreset);
      syncLightingUI();
    });
  });
  sliderDaylight?.addEventListener('input', () => {
    playDayCycle = false;
    atmosphere.setDaylight(Number(sliderDaylight.value));
    syncLightingUI();
  });
  sliderNightlight?.addEventListener('input', () => {
    playDayCycle = false;
    atmosphere.setNightlight(Number(sliderNightlight.value));
    syncLightingUI();
  });
  sliderNightLights?.addEventListener('input', () => {
    playDayCycle = false;
    atmosphere.setNightLights(Number(sliderNightLights.value));
    syncLightingUI();
  });
  sliderWeather?.addEventListener('input', () => {
    playDayCycle = false;
    atmosphere.setWeather(Number(sliderWeather.value));
    syncLightingUI();
  });
  btnPlayDaycycle?.addEventListener('click', () => {
    playDayCycle = !playDayCycle;
    syncLightingUI();
  });
  document.getElementById('btn-export-recipe')?.addEventListener('click', () => {
    downloadLightingRecipe();
  });
  document.getElementById('btn-share-look')?.addEventListener('click', () => {
    void copyShareableLookUrl();
  });
  const recipeFileInput = document.getElementById('recipe-file-input');
  document.getElementById('btn-import-recipe')?.addEventListener('click', () => {
    if (recipeFileInput) {
      recipeFileInput.value = '';
      recipeFileInput.click();
    }
  });
  recipeFileInput?.addEventListener('change', () => {
    const file = recipeFileInput.files?.[0];
    if (file) void importLightingRecipeFile(file);
  });
  if (dockReopenBtn) {
    dockReopenBtn.addEventListener('click', () => {
      dockCollapsed = false;
      syncDockVisibility();
    });
  }
  if (btnToggleAdjust && tweakBody) {
    btnToggleAdjust.addEventListener('click', () => {
      const next = btnToggleAdjust.getAttribute('aria-expanded') !== 'true';
      btnToggleAdjust.setAttribute('aria-expanded', String(next));
      tweakBody.hidden = !next;
      if (next) tweakBody.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }
  if (btnToggleStats && statsDrawer) {
    btnToggleStats.addEventListener('click', () => {
      const next = btnToggleStats.getAttribute('aria-expanded') !== 'true';
      btnToggleStats.setAttribute('aria-expanded', String(next));
      statsDrawer.hidden = !next;
      if (next) statsDrawer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }

  // Day 2 Workbench buttons.
  document.getElementById('btn-cube-assemble').addEventListener('click', () => { void playCubeShowcase(); });
  document.getElementById('slots-overview-btn').addEventListener('click', () => {
    cubeShowcaseActive = false;
    worldPivotGroup.rotation.y = 0;
    setDioramaMode(false);
    dismissCubeOrbit({ instant: false });
    focusOverview(false);
  });
  document.getElementById('btn-empty-all').addEventListener('click', () => { void emptyAllSlots({ animate: true }); });
  document.getElementById('btn-snap-all').addEventListener('click', () => { void snapAllNative({ animate: true }); });
  document.getElementById('btn-shuffle').addEventListener('click', () => { void shuffleSlots({ animate: true }); });
  document.getElementById('btn-export-json').addEventListener('click', () => downloadExportManifest());
  document.getElementById('slots-roam-btn').addEventListener('click', () => setFreeRoam(!freeRoam));

  document.getElementById('btn-autofit').addEventListener('click', () => {
    if (!slotsInitialized) return;
    slotLoader.refitSlot(selectedSlotId, { alignZ: 'center' });
    syncTweakPanel();
    showToast(t('toast_fitted'));
  });
  document.getElementById('btn-rot90').addEventListener('click', () => {
    if (!slotsInitialized) return;
    const cur = slotLoader.getSlotState(selectedSlotId).transform.rotYDeg;
    slotLoader.setSlotTransform(selectedSlotId, { rotYDeg: cur + 90 });
    syncTweakPanel();
  });

  sliderRot.addEventListener('input', () => {
    slotLoader.setSlotTransform(selectedSlotId, { rotYDeg: Number(sliderRot.value) });
    syncTweakPanel();
  });
  sliderX.addEventListener('input', () => {
    slotLoader.setSlotTransform(selectedSlotId, { offsetX: Number(sliderX.value) });
    syncTweakPanel();
  });
  sliderZ.addEventListener('input', () => {
    slotLoader.setSlotTransform(selectedSlotId, { offsetZ: Number(sliderZ.value) });
    syncTweakPanel();
  });
  sliderScale.addEventListener('input', () => {
    slotLoader.setSlotTransform(selectedSlotId, { scaleMultiplier: Number(sliderScale.value) });
    syncTweakPanel();
  });

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (file) void mountCustomFile(pendingUploadSlotId, file, { animate: true });
  });

  // Global canvas drag-and-drop for .glb files in Slots mode.
  let dragDepth = 0;
  window.addEventListener('dragenter', e => {
    if (appMode !== 'slots') return;
    e.preventDefault();
    dragDepth++;
    dropTargetLabel.textContent = getSlotDisplayName(selectedSlotId);
    dropOverlay.hidden = false;
  });
  window.addEventListener('dragover', e => {
    if (appMode !== 'slots') return;
    e.preventDefault();
  });
  window.addEventListener('dragleave', e => {
    if (appMode !== 'slots') return;
    e.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dropOverlay.hidden = true;
  });
  window.addEventListener('drop', e => {
    if (appMode !== 'slots') return;
    e.preventDefault();
    dragDepth = 0;
    dropOverlay.hidden = true;
    const file = e.dataTransfer?.files?.[0];
    if (file) void mountCustomFile(selectedSlotId, file, { animate: true });
  });

  // Day 1 Inspector buttons.
  document.querySelectorAll('[data-module]').forEach(btn => {
    btn.addEventListener('click', () => { void selectModule(btn.dataset.module); });
  });
  document.querySelectorAll('[data-shade]').forEach(btn => {
    btn.addEventListener('click', () => applyShading(btn.dataset.shade));
  });
  document.getElementById('roam-btn').addEventListener('click', async () => {
    if (!freeRoam && activeModuleId !== 'all_district') {
      await selectModule('all_district');
    }
    setFreeRoam(!freeRoam);
  });
  document.getElementById('turntable-btn').addEventListener('click', () => {
    if (freeRoam) setFreeRoam(false);
    turntable = !turntable;
    document.getElementById('turntable-btn').setAttribute('aria-pressed', String(turntable));
  });
  document.getElementById('reset-cam-btn').addEventListener('click', () => {
    if (freeRoam) setFreeRoam(true);
    else applyCameraFor(activeModuleId);
  });

  // Pointer & keyboard controls (supports Direct Drag-to-Light in Lighting mode + Free Roam + Orbit).
  function applyCanvasLightDrag(e) {
    const rect = canvas.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    atmosphere.dragLight(nx, ny);
    syncLightingUI();
    if (lightDragReticle && document.body.dataset.clean !== '1') {
      lightDragReticle.hidden = false;
      lightDragReticle.style.left = `${e.clientX}px`;
      lightDragReticle.style.top = `${e.clientY}px`;
      lightDragReticle.classList.add('is-dragging');
    }
  }

  let navClickOrigin = null;
  let navPointerDown = false;
  let walkClickOrigin = null;

  canvas.addEventListener('pointerdown', e => {
    cameraTween = null;
    if (appMode === 'walk' || playing()) {
      if (e.button === 0) {
        walkClickOrigin = { x: e.clientX, y: e.clientY };
      } else {
        walkClickOrigin = null;
      }
      const canDragView = playing() || !ghostController.enabled;
      if (canDragView && e.button === 0) {
        if (appMode === 'walk') stopWalkDemo();
        walkPointerDragging = true;
        walkLastPointer = { x: e.clientX, y: e.clientY };
        canvas.setPointerCapture?.(e.pointerId);
      }
      return;
    }
    if (appMode === 'autonav' && !freeRoam) {
      navPointerDown = true;
      if (e.button === 0) {
        navClickOrigin = { x: e.clientX, y: e.clientY };
      } else {
        navClickOrigin = null;
        // Right/middle drag immediately releases follow-cam so user owns the camera.
        releaseAutoNavFollowGuide();
      }
    } else {
      navPointerDown = false;
      navClickOrigin = null;
    }
    if (appMode === 'lighting' && dragLightEnabled && !freeRoam && e.button === 0 && !e.altKey) {
      playDayCycle = false;
      draggingLight = true;
      canvas.setPointerCapture?.(e.pointerId);
      applyCanvasLightDrag(e);
      return;
    }
    if (!freeRoam) return;
    draggingRoam = true;
    lastPointer = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (appMode === 'walk' || playing()) {
      if (walkPointerDragging) {
        const dx = e.clientX - walkLastPointer.x;
        const dy = e.clientY - walkLastPointer.y;
        walkLastPointer = { x: e.clientX, y: e.clientY };
        const movedFromDown = walkClickOrigin
          ? Math.hypot(e.clientX - walkClickOrigin.x, e.clientY - walkClickOrigin.y)
          : 10;
        if (playing() && town.cameraView === 'god') {
          if (movedFromDown >= 6) {
            const scale = town.godRig.height * 0.0016;
            town.godRig.x = Math.max(-9.5, Math.min(9.5, town.godRig.x - dx * scale));
            town.godRig.z = Math.max(-8.0, Math.min(12.5, town.godRig.z - dy * scale));
            applyTownCameraPose(0);
          }
        } else if (appMode === 'walk' ? playerVehicle?.driving : town.car.driving) {
          chase.look(dx, dy);
        } else if ((appMode === 'walk' && !ghostController.enabled) || (playing() && !town.car.driving)) {
          if (movedFromDown >= 4) {
            walkPose.yaw -= dx * 0.004;
            walkPose.pitch = Math.max(-1.25, Math.min(1.25, walkPose.pitch - dy * 0.0036));
            applyWalkCamera();
          }
        }
      }
      return;
    }
    if (draggingLight) {
      applyCanvasLightDrag(e);
      return;
    }
    if (navPointerDown && appMode === 'autonav' && !freeRoam && autoNavFollowGuide) {
      const moved = navClickOrigin
        ? Math.hypot(e.clientX - navClickOrigin.x, e.clientY - navClickOrigin.y)
        : 10;
      if (moved >= 5) {
        releaseAutoNavFollowGuide();
      }
    }
    if (!freeRoam || !draggingRoam) return;
    const dx = e.clientX - lastPointer.x;
    const dy = e.clientY - lastPointer.y;
    lastPointer = { x: e.clientX, y: e.clientY };
    roamYaw -= dx * 0.004;
    roamPitch = Math.max(-1.2, Math.min(1.2, roamPitch - dy * 0.0035));
    camera.rotation.set(roamPitch, roamYaw, 0, 'YXZ');
  });
  canvas.addEventListener('wheel', e => {
    if (playing() && town.cameraView === 'god') {
      town.godRig.height = Math.max(8.5, Math.min(22.0, town.godRig.height + e.deltaY * 0.01));
      applyTownCameraPose(0);
      return;
    }
    if (appMode === 'autonav' && autoNavFollowGuide) {
      releaseAutoNavFollowGuide();
    }
  }, { passive: true });
  const stopDrag = e => {
    draggingRoam = false;
    walkPointerDragging = false;
    navPointerDown = false;
    if (draggingLight) {
      hideLightReticle();
    }
    if (walkClickOrigin && e && e.type === 'pointerup' && (appMode === 'walk' || playing())) {
      const moved = Math.hypot(e.clientX - walkClickOrigin.x, e.clientY - walkClickOrigin.y);
      if (moved < 8) {
        if (playing()) {
          const rect = canvas.getBoundingClientRect();
          const ray = new Raycaster();
          ray.setFromCamera({
            x: ((e.clientX - rect.left) / rect.width) * 2 - 1,
            y: 1 - ((e.clientY - rect.top) / rect.height) * 2,
          }, camera);
          const c = town.cast.pick(ray);
          if (c) fireSkillAtCitizen(c.id, town.activeSkill);
        } else handleWalkCanvasClick(e);
      }
    }
    walkClickOrigin = null;
    if (navClickOrigin && e && e.type === 'pointerup' && appMode === 'autonav' && !freeRoam) {
      const moved = Math.hypot(e.clientX - navClickOrigin.x, e.clientY - navClickOrigin.y);
      if (moved < 6) {
        handleAutoNavCanvasClick(e);
      }
    }
    navClickOrigin = null;
  };
  canvas.addEventListener('pointerup', stopDrag);
  canvas.addEventListener('pointercancel', stopDrag);

  window.addEventListener('keydown', e => {
    if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = e.target?.tagName || '';
    if (e.target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return;
    if (e.code === 'KeyF' && !e.repeat && fixtureActive()) triggerFixture(nearestFixture()?.action);
    if (appMode === 'walk' && !ghostController.enabled && !e.repeat) {
      if (e.code === 'KeyE') toggleWalkCar({ forceBoard: false, showFeedback: true });
      if (e.code === 'KeyL' && playerVehicle?.driving) toggleCarHeadlights({ showFeedback: true });
      if (e.code === 'KeyH' && playerVehicle?.driving) honkCarHorn({ showFeedback: true });
    }
    if (appMode === 'walk' && playerVehicle?.driving && e.code === 'Space') {
      e.preventDefault();
    }
    keys.add(e.code);
    if (playing() && !e.repeat) {
      if (e.code === 'Digit1' || e.code === 'Numpad1') setTownSkill('snatch_coffee');
      if (e.code === 'Digit2' || e.code === 'Numpad2') setTownSkill('shove_chaos');
      if (e.code === 'Digit3' || e.code === 'Numpad3') setTownSkill('scare_crowd');
      if (e.code === 'KeyV') setTownCameraView(town.cameraView === 'god' ? 'street' : 'god', { animate: true });
      if (['KeyE', 'KeyF'].includes(e.code)) boardOrExitCar();
      if (e.code === 'KeyH') town.car.honk();
      if (e.code === 'KeyL') town.car.toggleLights();
      if (e.code === 'Space' && town.car.driving) e.preventDefault();
    }
    if (
      appMode === 'walk' &&
      !ghostController.enabled &&
      ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)
    ) {
      stopWalkDemo();
    }
  });
  document.addEventListener('focusin', e => {
    if (e.target.matches?.('input,textarea,select,[contenteditable=true]')) {
      keys.clear();
      ghostController.clearInput();
    }
  });
  window.addEventListener('keyup', e => keys.delete(e.code));
  window.addEventListener('blur', () => {
    keys.clear();
    walkPointerDragging = false;
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // =========================================================================
  // Exposure Blending & Animation Tick
  // =========================================================================
  const fwd = new Vector3();
  const right = new Vector3();
  let lastTime = performance.now();
  let simTime = 0;
  let manualClock = false;

  function smoothBoxWeight(pos, minX, maxX, minZ, maxZ, maxY, feather = 1.4) {
    if (pos.y > maxY + feather) return 0;
    const dx = Math.max(minX - pos.x, 0, pos.x - maxX);
    const dz = Math.max(minZ - pos.z, 0, pos.z - maxZ);
    const dy = Math.max(0, pos.y - maxY);
    const dist = Math.hypot(dx, dz, dy);
    const tVal = Math.max(0, Math.min(1, 1 - dist / feather));
    return tVal * tVal * (3 - 2 * tVal);
  }

  function updateInteriorExposure() {
    if (appMode === 'autonav' && autoNavLayers.xray && !dioramaMode) {
      atmosphere.setInteriorBlend({ envScale: 0.18, hemiScale: 0.22, exposureOffset: -0.46 });
      return;
    }
    const inFullStreet =
      appMode === 'walk' || appMode === 'autonav' || appMode === 'lighting' || appMode === 'slots' || activeModuleId === 'all_district';
    if (!inFullStreet) {
      atmosphere.setInteriorBlend({ envScale: 1.0, hemiScale: 1.0, exposureOffset: 0.0 });
      return;
    }
    const p = camera.position;
    const wStore = smoothBoxWeight(p, -15.8, -9.2, -6.5, 1.5, 3.4, 1.6);
    const wBank = smoothBoxWeight(p, -18.3, -9.3, -17.5, -6.5, 5.2, 1.6);
    const wBar = smoothBoxWeight(p, 9.3, 17.8, -7.0, 1.5, 3.5, 1.6);
    const wSum = Math.min(1, wStore + wBank + wBar);
    const ext = 1 - wSum;
    const envScale = ext + 0.52 * wStore + 0.56 * wBank + 0.28 * wBar;
    const hemiScale = ext + 0.56 * wStore + 0.60 * wBank + 0.28 * wBar;
    const exposureOffset = -0.02 * wStore + 0.0 * wBank + 0.08 * wBar;
    atmosphere.setInteriorBlend({ envScale, hemiScale, exposureOffset });
  }

  function renderSceneFrame() {
    updateInteriorExposure();
    atmosphere.renderReflection(camera);
    renderer.render(scene, camera);
  }

  function tickSimulation(dt) {
    simTime += dt;

    if (playDayCycle && appMode === 'lighting') {
      const wave = 0.5 - 0.5 * Math.cos(simTime * 0.85);
      atmosphere.dragLight(wave, 0.5, atmosphere.state.focusMode);
      syncLightingUI();
    }
    atmosphere.update(dt, camera);
    if (fixtureActive()) fixtureActions.update(simTime);
    if (walkDemoState || manualCamera) syncFixtureUI();

    // 0. Update A* scan sweep animation, natural human NPC pathfinding, click ripples & goal beacon pulse.
    if ((appMode === 'walk' || appMode === 'autonav') && autoNavReady) {
      if (autoNavScanAnimActive) {
        const nextReveal = Math.min(1, autoNavScanReveal + dt / Math.max(0.2, autoNavScanAnimDuration));
        setAutoNavScanReveal(nextReveal);
        if (nextReveal >= 1) autoNavScanAnimActive = false;
      }
      updateAutoNavGuideBot(dt);
      updateAutoNavRipples(dt);
      if (autoNavGoalRing && autoNavLayers.path) {
        const gp = 1 + Math.sin(simTime * 4.4) * 0.16;
        autoNavGoalRing.scale.setScalar(gp);
      }
    }

    // 1. Update Day 2 holograms, procedural easter eggs, orbital Rubik's pods, landing & exit animations, and pulse rings.
    if (appMode === 'slots' && slotsInitialized) {
      if (cubeShowcaseActive) {
        cubeShowcaseTime += dt;
        const spinDur = 4.6;
        const sp = Math.min(1, cubeShowcaseTime / spinDur);
        worldPivotGroup.rotation.y = easeInOutCubic(sp) * Math.PI * 2;
        if (cubeShowcaseStep === 0 && cubeShowcaseTime >= 0.7) {
          cubeShowcaseStep = 1;
          void flyPodToSlot(cubeShowcaseCombo[0].preset, cubeShowcaseCombo[0].slot, { duration: 0.72 });
        } else if (cubeShowcaseStep === 1 && cubeShowcaseTime >= 1.55) {
          cubeShowcaseStep = 2;
          void flyPodToSlot(cubeShowcaseCombo[1].preset, cubeShowcaseCombo[1].slot, { duration: 0.72 });
        } else if (cubeShowcaseStep === 2 && cubeShowcaseTime >= 2.4) {
          cubeShowcaseStep = 3;
          void flyPodToSlot(cubeShowcaseCombo[2].preset, cubeShowcaseCombo[2].slot, { duration: 0.72 });
        } else if (cubeShowcaseStep === 3 && cubeShowcaseTime >= 3.65) {
          cubeShowcaseStep = 4;
          setDioramaMode(false);
          dismissCubeOrbit({ instant: false, duration: 0.6 });
          easeCameraTo(SLOT_CAMERAS.overview, { duration: 1.0 });
        } else if (cubeShowcaseTime >= spinDur) {
          worldPivotGroup.rotation.y = 0;
          cubeShowcaseActive = false;
        }
      }

      updateCubeOrbit(dt);

      for (const st of slotLoader.getSlots()) {
        const holo = slotHolograms.get(st.slotId);
        if (holo && holo.visible) {
          holo.userData.updatePulse?.(simTime, st.slotId === selectedSlotId);
        }
        if (st.mounted && st.object?.userData?.animate) {
          st.object.userData.animate(simTime, dt);
        }
      }

      for (const [slotId, anim] of activeLandingAnims.entries()) {
        anim.elapsed += dt;
        const p = Math.min(1, anim.elapsed / anim.duration);
        const yFactor = springLandingY(p);
        if (anim.isMicroSettle) {
          anim.animGroup.position.set(0, yFactor * 3.0, 0);
          anim.animGroup.rotation.set(0, 0, 0);
          anim.animGroup.scale.setScalar(1 + Math.max(0, 1 - p) * 0.08);
        } else {
          const spinFactor = 1 - easeOutCubic(Math.min(1, p / 0.64));
          const scaleFactor = 0.84 + 0.16 * easeOutCubic(Math.min(1, p / 0.56));
          anim.animGroup.position.set(0, yFactor * 4.8, 0);
          anim.animGroup.rotation.set(0, spinFactor * Math.PI * 1.5, 0);
          anim.animGroup.scale.setScalar(scaleFactor);
        }

        if (!anim.pulseFired && p >= 0.54) {
          anim.pulseFired = true;
          spawnLandingPulse(anim.anchor, anim.spec);
        }
        if (p >= 1) {
          anim.animGroup.position.set(0, 0, 0);
          anim.animGroup.rotation.set(0, 0, 0);
          anim.animGroup.scale.setScalar(1);
          activeLandingAnims.delete(slotId);
          sun.shadow.needsUpdate = true;
        }
      }

      for (let i = activeExitAnims.length - 1; i >= 0; i--) {
        const ex = activeExitAnims[i];
        ex.elapsed += dt;
        const p = Math.min(1, ex.elapsed / ex.duration);
        const e = p * p;
        ex.holder.position.y = e * 4.4;
        ex.holder.rotation.y = -e * Math.PI;
        ex.holder.scale.setScalar(Math.max(0.05, 1 - e * 0.52));
        if (p >= 1) {
          ex.holder.parent?.remove(ex.holder);
          ex.dispose();
          activeExitAnims.splice(i, 1);
          updateSlotsStats();
          sun.shadow.needsUpdate = true;
        }
      }

      for (let i = activePulseRings.length - 1; i >= 0; i--) {
        const pr = activePulseRings[i];
        pr.elapsed += dt;
        const p = Math.min(1, pr.elapsed / pr.duration);
        const ease = easeOutCubic(p);
        pr.mesh.scale.setScalar(0.3 + ease * (pr.maxScale - 0.3));
        pr.mat.opacity = Math.max(0, (1 - p) * 0.92);
        if (p >= 1) {
          pr.mesh.parent?.remove(pr.mesh);
          pr.mesh.geometry.dispose();
          pr.mat.dispose();
          activePulseRings.splice(i, 1);
        }
      }
    }

    // 2. Camera controls / smooth slot focus tween / Day 8 Play Town / Day 5–7 Walk, Drive & Ghost / free roam.
    if (appMode === 'walk' && playerVehicle && streetTraffic) {
      const driveActive = playerVehicle.driving && !manualCamera && !walkDemoState;
      const throttle = driveActive
        ? ((keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0))
        : 0;
      const steer = driveActive
        ? -((keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0))
        : 0;
      const brake = driveActive && keys.has('Space');
      playerVehicle.tick(dt, {
        throttle,
        steer,
        brake,
        locked: !playerVehicle.driving || Boolean(walkDemoState),
        playerPosition: walkPose,
      });
      const pedestrians = [];
      if (!playerVehicle.driving && !ghostController.enabled) pedestrians.push(walkPose);
      if (autoNavReady && autoNavBot?.root?.visible) pedestrians.push(autoNavBot.root.position);
      streetTraffic.step(dt, playerVehicle.dynamicEntity(), pedestrians);
    }

    if (playing()) {
      const axis = (pos, neg, altPos, altNeg) =>
        Number(keys.has(pos) || (altPos && keys.has(altPos))) -
        Number(keys.has(neg) || (altNeg && keys.has(altNeg)));
      const moveF = axis('KeyW', 'KeyS', 'ArrowUp', 'ArrowDown');
      const moveR = axis('KeyD', 'KeyA', 'ArrowRight', 'ArrowLeft');
      if (town.cameraView === 'god') {
        townStep(dt, { throttle: 0, steer: 0, brake: true });
        applyTownCameraPose(dt, { moveF, moveR });
      } else {
        if (!town.car.driving && !manualCamera) {
          stepWalkPhysics({ moveF, moveR, dt });
        }
        townStep(dt, { throttle: moveF, steer: -moveR, brake: keys.has('Space') });
        applyTownCameraPose(dt);
      }
      syncTown();
    } else if (appMode === 'walk' && !manualCamera) {
      if (walkDemoState) {
        tickWalkDemo(dt);
      } else if (playerVehicle?.driving) {
        followWalkCar(dt);
        walkTelemetry.speed = Math.abs(playerVehicle.speed);
        walkTelemetry.floorY = playerVehicle.position.y;
        walkTelemetry.blocked = false;
        walkTelemetry.status = 'clear';
        syncWalkUI();
      } else if (ghostController.enabled) {
        const moved = ghostController.step(dt);
        const gs = ghostController.getState();
        walkPose.x = gs.position.x;
        walkPose.y = gs.position.y;
        walkPose.z = gs.position.z;
        walkPose.eyeY = gs.position.y;
        walkPose.yaw = gs.yaw;
        walkPose.pitch = gs.pitch;
        const under = walkCollider ? walkCollider.floorAt(gs.position.x, gs.position.z) : NaN;
        walkTelemetry.floorY = Number.isFinite(under) ? under : gs.position.y;
        walkTelemetry.status = 'noclip';
        walkTelemetry.blocked = false;
        walkTelemetry.speed = moved ? gs.speedTier.speed : 0;
        syncWalkUI();
      } else if (walkCollider) {
        const moveF = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
        const moveR = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
        const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
        stepWalkPhysics({ moveF, moveR, sprint, dt });
      }
    } else if (freeRoam) {
      const moveF = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const moveR = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      if (moveF || moveR) {
        const speed = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 8.5 : 4.5) * dt;
        fwd.set(-Math.sin(roamYaw), 0, -Math.cos(roamYaw)).normalize();
        right.set(Math.cos(roamYaw), 0, -Math.sin(roamYaw)).normalize();
        camera.position.addScaledVector(fwd, moveF * speed);
        camera.position.addScaledVector(right, moveR * speed);
      }
    } else if (cameraTween) {
      cameraTween.elapsed += dt;
      const p = Math.min(1, cameraTween.elapsed / cameraTween.duration);
      const k = easeInOutCubic(p);
      camera.position.lerpVectors(cameraTween.fromPos, cameraTween.toPos, k);
      controls.target.lerpVectors(cameraTween.fromTarget, cameraTween.toTarget, k);
      const nextFov = cameraTween.fromFov + (cameraTween.toFov - cameraTween.fromFov) * k;
      if (Math.abs(camera.fov - nextFov) > 1e-4) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
      camera.lookAt(controls.target);
      if (p >= 1) {
        cameraTween = null;
        controls.update();
      }
    } else if (appMode === 'autonav' && autoNavFollowGuide && !manualCamera && autoNavReady) {
      updateFollowGuideCamera(dt, { instant: false });
    } else if (!manualCamera) {
      if (appMode === 'inspector' && turntable) inspectorGroup.rotation.y += dt * 0.45;
      controls.update();
    }

    tickDay5Fx(dt);
    updateInteriorExposure();
  }

  // Initial boot.
  await setMode(appMode, { startEmpty: params.get('empty') === '1' });
  if (appMode === 'walk') {
    if (params.has('fixture')) teleportToFixture(params.get('fixture'));
    if (requestedWalkDemo === 'interact_tour' || requestedWalkDemo === 'curb_walk' || requestedWalkDemo === 'ghost_fly') {
      startWalkDemo(requestedWalkDemo, { showFeedback: false });
    } else if (requestedDrive) {
      toggleWalkCar({ forceBoard: true, showFeedback: false });
      if (requestedHeadlights) toggleCarHeadlights({ showFeedback: false });
    } else if (requestedGhost) {
      ghostController.setEnabled(true);
    }
  }

  // Backwards-compatible Day 1 debug handle.
  window.__freeblock = {
    version: '0.3.8',
    stage: 'day08',
    ready: true,
    backend,
    selectModule: async modId => {
      if (appMode !== 'inspector') await setMode('inspector');
      return selectModule(modId);
    },
    setShading: applyShading,
    setShadingMode: applyShading,
    setFreeRoam,
    getCameraPosition: () => camera.position.toArray(),
    setCameraPose(pos, target, fov) {
      manualCamera = true;
      cameraTween = null;
      freeRoam = false;
      autoNavFollowGuide = false;
      controls.enabled = false;
      if (Number.isFinite(fov) && camera.fov !== fov) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      camera.position.fromArray(pos);
      controls.target.fromArray(target);
      camera.lookAt(controls.target);
      camera.updateMatrixWorld(true);
      updateInteriorExposure();
    },
    renderOnce() {
      renderSceneFrame();
    },
    roamStep(dt, moveF = 1, moveR = 0) {
      if (!freeRoam) setFreeRoam(true);
      const speed = 5.0 * Math.min(0.1, Math.max(0, dt));
      fwd.set(-Math.sin(roamYaw), 0, -Math.cos(roamYaw)).normalize();
      right.set(Math.cos(roamYaw), 0, -Math.sin(roamYaw)).normalize();
      camera.position.addScaledVector(fwd, moveF * speed);
      camera.position.addScaledVector(right, moveR * speed);
      return camera.position.toArray();
    },
    dispose() {
      renderer.setAnimationLoop(null);
      receiptAbort.abort();
      fixtureActions?.dispose();
      fixtureActions = null;
      playerVehicle?.dispose();
      playerVehicle = null;
      streetTraffic?.dispose();
      streetTraffic = null;
      vehicleGroup.removeFromParent();
      fixtureMarkers.dispose();
      newsstand.removeFromParent();
      disposeModelAssets(newsstand);
      town.sfx.dispose(); town.cast?.dispose(); town.car?.dispose(); town.traffic?.dispose(); town.root.removeFromParent();
      controls.dispose();
      for (const ex of activeExitAnims) {
        ex.holder.parent?.remove(ex.holder);
        ex.dispose();
      }
      activeExitAnims.length = 0;
      for (const pr of activePulseRings) {
        pr.mesh.parent?.remove(pr.mesh);
        pr.mesh.geometry.dispose();
        pr.mat.dispose();
      }
      activePulseRings.length = 0;
      for (const holo of slotHolograms.values()) disposeModelAssets(holo);
      slotHolograms.clear();
      for (const pod of orbitPods.values()) {
        disposeModelAssets(pod.scenes ? [pod.group, ...pod.scenes] : pod.group);
      }
      orbitPods.clear();
      clearAutoNavRipples();
      autoNavBot?.locomotion?.dispose();
      disposeGroupChildren(navGridGroup);
      disposeGroupChildren(navZonesGroup);
      disposeGroupChildren(navPathGroup);
      disposeGroupChildren(navBotGroup);
      disposeGroupChildren(navRippleGroup);
      disposeGroupChildren(navSweepGroup);
      disposeModelAssets(dioramaPlinth);
      slotLoader.dispose();
      for (const entry of moduleCache.values()) disposeModelAssets(entry.scenes);
      atmosphere.dispose();
      clayMat.dispose();
      wireMat.dispose();
      renderer.dispose();
    },
  };

  // Day 3 structured real-time 4-axis atmosphere handle.
  window.__freeblockAtmosphere = {
    presets: Object.keys(ATMOSPHERE_PRESETS),
    applyPreset: id => {
      const st = atmosphere.applyPreset(id);
      syncLightingUI();
      return st;
    },
    setFocusMode: mode => {
      const st = atmosphere.setFocusMode(mode);
      syncLightingUI();
      return st;
    },
    setDaylight: v => {
      const st = atmosphere.setDaylight(v);
      syncLightingUI();
      return st;
    },
    setNightlight: v => {
      const st = atmosphere.setNightlight(v);
      syncLightingUI();
      return st;
    },
    setNightLights: v => {
      const st = atmosphere.setNightLights(v);
      syncLightingUI();
      return st;
    },
    setWeather: v => {
      const st = atmosphere.setWeather(v);
      syncLightingUI();
      return st;
    },
    dragLight: (nx, ny, mode) => {
      const st = atmosphere.dragLight(nx, ny, mode);
      syncLightingUI();
      return st;
    },
    setParams: patch => {
      const st = atmosphere.setParams(patch);
      syncLightingUI();
      return st;
    },
    getState: () => atmosphere.getState(),
    exportRecipe: () => atmosphere.exportRecipe(),
    importRecipe: recipe => {
      const st = atmosphere.importRecipe(recipe);
      syncLightingUI();
      return st;
    },
    getShareUrl: () => buildShareableLookUrl(),
  };

  // Day 2–7 structured debug & automation handle.
  window.__freeblockDebug = {
    version: '0.3.8',
    backend,
    loader: slotLoader,
    atmosphere: window.__freeblockAtmosphere,
    vehicle: {
      getState: getVehicleState,
      board: () => toggleWalkCar({ forceBoard: true, showFeedback: false }),
      exit: () => (playerVehicle?.driving ? toggleWalkCar({ forceBoard: false, showFeedback: false }) : { handled: false }),
      toggle: () => toggleWalkCar({ forceBoard: false, showFeedback: false }),
      toggleLights: () => toggleCarHeadlights({ showFeedback: false }),
      honk: () => honkCarHorn({ showFeedback: false }),
      stepDrive({ dt = 1 / 30, throttle = 0, steer = 0, brake = false } = {}) {
        if (appMode !== 'walk' || !playerVehicle || !streetTraffic) return getVehicleState();
        const duration = Math.min(30, Math.max(0, Number(dt) || 0));
        const steps = Math.max(1, Math.ceil(duration * 30));
        const stepDt = duration / steps;
        for (let i = 0; i < steps; i++) {
          playerVehicle.tick(stepDt, { throttle, steer, brake, locked: !playerVehicle.driving, playerPosition: walkPose });
          const pedestrians = [];
          if (!playerVehicle.driving && !ghostController.enabled) pedestrians.push(walkPose);
          if (autoNavReady && autoNavBot?.root?.visible) pedestrians.push(autoNavBot.root.position);
          streetTraffic.step(stepDt, playerVehicle.dynamicEntity(), pedestrians);
        }
        if (playerVehicle.driving && !manualCamera) followWalkCar(duration);
        syncWalkUI();
        return getVehicleState();
      },
      reset() {
        if (playerVehicle) {
          playerVehicle.forceExit();
          playerVehicle.setPose(VEHICLE_DEFAULT_POSE, VEHICLE_DEFAULT_POSE.yaw);
        }
        streetTraffic?.reset();
        syncWalkUI();
        return getVehicleState();
      },
    },
    listFixtures: () => structuredClone(fixtures),
    teleportToFixture, triggerFixture, getNearestFixture: nearestFixture,
    getInteractionReceipts: () => structuredClone(receiptHistory),
    startInteractDemo: () => startWalkDemo('interact_tour'),
    stopInteractDemo: stopWalkDemo,
    getFixtureMarkersVisible: () => fixtureMarkers.group.visible,
    colliderProxy,
    getPlayState,
    boardOrExitCar,
    driveStep,
    selectCitizen,
    issueGodCommand,
    setCitizenTemper,
    setTownSkill,
    fireSkillAtCitizen,
    setTownCameraView: view => setTownCameraView(view, { animate: false }),
    startChaosRush,
    resetTownChaos,
    getCitizenScreenPoint,
    honkCar: () => playing() && town.car.honk(),
    toggleCarLights: () => playing() && town.car.toggleLights(),
    setRivals: (a, b) => setTownRelation(a, b, 'rivals'),
    setBesties: (a, b) => setTownRelation(a, b, 'besties'),
    setGhostMode(enabled) {
      if (appMode !== 'walk') return getWalkTelemetry();
      stopWalkDemo();
      ghostController.setEnabled(Boolean(enabled));
      return getWalkTelemetry();
    },
    setGhostSpeedTier(index) {
      ghostController.setSpeedTier(Number(index) || 0);
      return getWalkTelemetry();
    },
    setWalkPose,
    stepWalk: stepWalkPhysics,
    stepGhost: stepGhostFlight,
    startWalkDemo: kind => startWalkDemo(kind, { showFeedback: false }),
    stopWalkDemo,
    toggleNavSurface: toggleWalkNavSurface,
    getWalkTelemetry,
    resetWalkSpawn: () => resetWalkSpawn({ showFeedback: false }),
    triggerCurbFx: (x = walkPose.x, y = walkPose.y, z = walkPose.z) => {
      curbFxCooldown = 0;
      spawnCurbStepFx(x, y, z);
    },
    triggerGhostWave: (isEntering = true) => spawnGhostPhaseWave(camera.position, Boolean(isEntering)),
    autoNav: {
      rescan: (opts = {}) => scanAndBuildAutoNav({ animateScan: Boolean(opts.animate), showFeedback: false }),
      getStats: getAutoNavStats,
      setLayers(patch = {}) {
        const styleChanged = typeof patch.xray === 'boolean' || typeof patch.grid === 'boolean';
        if (typeof patch.grid === 'boolean') autoNavLayers.grid = patch.grid;
        if (typeof patch.zones === 'boolean') autoNavLayers.zones = patch.zones;
        if (typeof patch.path === 'boolean') autoNavLayers.path = patch.path;
        if (typeof patch.xray === 'boolean') {
          autoNavLayers.xray = patch.xray;
          syncXrayDimState();
        }
        if (styleChanged && autoNavCurrentPath?.waypoints?.length >= 2) {
          buildAutoNavPathVisual(autoNavCurrentPath.waypoints);
        }
        syncAutoNavUI();
        return { ...autoNavLayers };
      },
      showRoute: routeKey => showAutoNavRoute(routeKey),
      routeBetween: (from, to, opts = {}) => routeAutoNavPoints(from, to, { routeKey: 'custom', showFeedback: false, ...opts }),
      clickWorldPoint: (x, y, z, opts = {}) => clickAutoNavWorldPoint(x, y, z, { showFeedback: false, ...opts }),
      moveBotTo: (x, y, z, opts = {}) => clickAutoNavWorldPoint(x, y, z, { showFeedback: false, ripple: opts.ripple !== false, releaseFollow: opts.releaseFollow !== false }),
      triggerClickRipple(x, y, z) {
        const pt = Number.isFinite(y) ? { x, y, z } : (resolveWalkableAnchor({ x, y: 0, z }) || { x, y: 0, z });
        spawnAutoNavClickRipple(pt.x, pt.y, pt.z);
        return pt;
      },
      guideTo: (destKey, opts = {}) => guideAutoNavTo(destKey, { showFeedback: false, ...opts }),
      startNpcOffer: (destKey = 'bank', opts = {}) => showNpcGuideOffer(destKey, { instantCamera: true, ...opts }),
      acceptNpcOffer: (opts = {}) => acceptNpcGuideOffer(opts),
      dismissNpcOffer: () => dismissNpcGuideOffer(),
      getNpcPromptState: () => ({
        visible: Boolean(npcPromptEl && !npcPromptEl.hidden),
        mode: npcPromptState.mode,
        destKey: npcPromptState.destKey,
        text: npcPromptTextEl?.textContent?.trim() || '',
      }),
      getYesButtonRect() {
        const r = npcPromptYesBtn?.getBoundingClientRect();
        return r ? { x: r.left, y: r.top, width: r.width, height: r.height, cx: r.left + r.width * 0.5, cy: r.top + r.height * 0.5 } : null;
      },
      setDemoCursor,
      createNpcNavigator,
      getGrid: () => autoNavGrid,
      setFollowGuide: (enabled, opts = {}) => setAutoNavFollowGuide(enabled, opts),
      getFollowGuide: () => autoNavFollowGuide,
      placeBot(x, y, z, yaw = 0) {
        const bot = ensureAutoNavGuideBot();
        const pt = resolveWalkableAnchor({ x, y: Number.isFinite(y) ? y : 0, z }) || { x, y: y || 0, z };
        bot.root.position.set(pt.x, pt.y, pt.z);
        bot.yaw = yaw;
        bot.targetYaw = yaw;
        bot.root.rotation.y = yaw;
        bot.dist = 0;
        bot.speed = 0;
        bot.moving = false;
        bot.arrived = true;
        bot.behavior = 'idle';
        applyAutoNavNpcAnimState(bot);
        tickNpcLocomotion(bot, 1 / 60);
        return getAutoNavBotPose();
      },
      placeBotExact(x, y, z, yaw = 0, { snapYaw = true } = {}) {
        const bot = ensureAutoNavGuideBot();
        bot.root.position.set(x, y, z);
        bot.targetYaw = yaw;
        if (snapYaw) {
          bot.yaw = yaw;
          bot.root.rotation.y = yaw;
        }
        return getAutoNavBotPose();
      },
      setNpcPerformance({
        base = null,
        upper = undefined,
        fade = 0.16,
        moving = false,
        speed = 0,
        mood = 'calm',
        expression = 'calm',
        speaking = false,
        gesturePose = null,
        gestureDuration = 2.0,
        resetGesture = false,
        seated = false,
      } = {}) {
        const bot = ensureAutoNavGuideBot();
        bot.behavior = 'custom';
        bot.moving = Boolean(moving);
        bot.speed = Number(speed) || 0;
        bot.postureMood = mood;
        bot.seated = Boolean(seated);
        if (bot.faceState) {
          bot.faceState.expression = expression;
          bot.faceState.speaking = Boolean(speaking);
        }
        if (gesturePose !== undefined) {
          if (gesturePose !== bot.gesturePose || resetGesture) {
            bot.gesturePose = gesturePose;
            bot.gestureElapsed = 0;
          }
          bot.gestureDuration = gestureDuration;
        }
        if (bot.locomotion) {
          if (base) bot.locomotion.play(base, fade, false);
          if (upper !== undefined) bot.locomotion.play(upper, fade, true);
        }
        return getAutoNavBotPose();
      },
      interactAsNpc(action) {
        if (!fixtureActive()) return false;
        const bot = ensureAutoNavGuideBot();
        const pos = { x: bot.root.position.x, y: bot.root.position.y, z: bot.root.position.z };
        const ok = rooms.interact(pos, action);
        syncWalkUI();
        return ok;
      },
      setNpcReactionCard({ visible = false, speaker = null, text = '' } = {}) {
        if (!npcPromptEl) return;
        npcPromptState.mode = visible ? 'reaction' : 'hidden';
        npcPromptEl.hidden = !visible;
        if (visible) {
          if (npcPromptSpeakerEl) npcPromptSpeakerEl.textContent = speaker || t('npc_speaker');
          if (npcPromptTextEl) npcPromptTextEl.textContent = text;
          if (npcPromptDestinationsEl) npcPromptDestinationsEl.hidden = true;
          if (npcPromptActionsEl) npcPromptActionsEl.hidden = true;
        }
      },
      ensureHumanNpc: () => ensureAutoNavHumanNpc(),
      getBotPose: getAutoNavBotPose,
      setScanReveal(progress) {
        autoNavScanAnimActive = false;
        setAutoNavScanReveal(progress);
      },
      setOrbProgress(norm) {
        if (!autoNavCurrentPath?.totalLength) return;
        const tVal = Math.max(0, Math.min(1, Number(norm)));
        positionAutoNavBotAt(tVal * autoNavCurrentPath.totalLength, { snapYaw: true });
      },
      applyCamera: (presetKey, instant = true) => applyAutoNavCamera(presetKey, { instant }),
      getCurrentPath: () => autoNavCurrentPath,
      getActiveRippleCount: () => activeNavRipples.length,
      setBotVisible(visible) {
        autoNavBotVisible = Boolean(visible);
        syncAutoNavUI();
        return autoNavBotVisible;
      },
      isBotVisible: () => Boolean(navBotGroup.visible && autoNavBot?.root?.visible),
    },
    getMode: () => appMode,
    setMode,
    getSlots: () => slotLoader.getSlots().map(s => ({
      slotId: s.slotId,
      mounted: s.mounted,
      moduleId: s.moduleId,
      label: s.label,
      autoFitted: s.autoFitted,
      transform: s.transform,
      hologramVisible: Boolean(slotHolograms.get(s.slotId)?.visible),
    })),
    getSlotState: slotId => slotLoader.getSlotState(slotId),
    mountPreset: mountSlotPreset,
    mountFile: mountCustomFile,
    emptyAll: (animate = true) => emptyAllSlots({ animate }),
    snapAll: (animate = true) => snapAllNative({ animate }),
    shuffle: (animate = true) => shuffleSlots({ animate }),
    selectSlot: (slotId, focus = true) => {
      selectedSlotId = slotId;
      syncSlotsUI();
      if (focus) focusSlot(slotId, false);
    },
    focusSlot,
    focusOverview,
    autoFitSlot: (slotId, options) => {
      const st = slotLoader.refitSlot(slotId, options);
      syncTweakPanel();
      return st;
    },
    setSlotTransform: (slotId, patch) => {
      const tr = slotLoader.setSlotTransform(slotId, patch);
      syncTweakPanel();
      return tr;
    },
    exportManifest: () => slotLoader.exportManifest(),
    setFreeRoam,
    setCameraPose: window.__freeblock.setCameraPose,
    getCameraPosition: window.__freeblock.getCameraPosition,
    setLanguage: applyLanguage,
    setManualClock(enabled) {
      manualClock = Boolean(enabled);
    },
    stepFrame(dt = 1 / 30) {
      tickSimulation(dt);
      renderSceneFrame();
    },
    getActiveAnimationCount: () =>
      activeLandingAnims.size + activeExitAnims.length + activePulseRings.length,
    setWorldSpinYaw(rad) {
      worldPivotGroup.rotation.y = Number(rad) || 0;
      worldPivotGroup.updateMatrixWorld(true);
    },
    getWorldSpinYaw: () => worldPivotGroup.rotation.y,
    setDioramaMode,
    prepareCubeOrbit,
    flyPodToSlot,
    ejectSlotToOrbit,
    dismissCubeOrbit,
    playCubeShowcase,
  };

  renderer.setAnimationLoop(() => {
    if (manualClock) return;
    const now = performance.now();
    const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    tickSimulation(dt);
    renderSceneFrame();
  });
}

main().catch(err => console.error('[FreeBlock Day 7] Init failed:', err));
