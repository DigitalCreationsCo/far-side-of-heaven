import { DEFAULT_TOWN_THEME, TOWN_THEMES, TOWN_THEME_IDS } from './town-themes.js';
import roomCatalog from '../../public/worlds/room-catalog.json' with { type: 'json' };

export const WORLD_BLUEPRINT_SCHEMA = 'world.blueprint.v1';
export const GRID_TILE_SIZE = 16;
export const WORLD_SCALES = Object.freeze(['single_street', 'crossroads', 'district_2x2', 'town_3x3']);
export const SCALE_SHOP_COUNTS = Object.freeze({
  single_street: 3,
  crossroads: 4,
  district_2x2: 6,
  town_3x3: 9,
});
export const WORLD_TIMES = Object.freeze(['day', 'dusk', 'night']);
export const WORLD_WEATHERS_KIND = Object.freeze(['clear', 'overcast', 'rain', 'snow']);
export const WORLD_ARCHETYPES = Object.freeze(['auto', 'boulevard', 'scramble_cross', 'loop_park', 'coastal_strip', 'archway_market']);
export const TILE_TYPES = Object.freeze(['road_straight', 'road_cross', 'road_t', 'road_corner', 'plaza', 'lot_shop', 'lot_building']);
export const GRID_DIRECTIONS = Object.freeze([[0, -1], [1, 0], [0, 1], [-1, 0]]);
export const ROOM_SLOT_IDS = Object.freeze(['slot_convenience_store', 'slot_bank_lobby', 'slot_afterglow_bar']);

const WORLD_WEATHERS = [
  'dusk_wet', 'golden_afternoon', 'day_clear', 'night_rain', 'overcast_day',
  'sunny_day', 'full_moon', 'neon_blaze', 'snow_storm', 'snow_blizzard', 'winter_snow', 'blizzard',
  'day_rain', 'dusk_overcast', 'dusk_snow', 'night_overcast', 'night_snow',
];
const WEATHER_PRESET_SPLIT = Object.freeze({
  day_clear: { timeOfDay: 'day', weather: 'clear' },
  sunny_day: { timeOfDay: 'day', weather: 'clear' },
  overcast_day: { timeOfDay: 'day', weather: 'overcast' },
  day_rain: { timeOfDay: 'day', weather: 'rain' },
  snow_blizzard: { timeOfDay: 'day', weather: 'snow' },
  snow_storm: { timeOfDay: 'day', weather: 'snow' },
  winter_snow: { timeOfDay: 'day', weather: 'snow' },
  blizzard: { timeOfDay: 'day', weather: 'snow' },
  golden_afternoon: { timeOfDay: 'dusk', weather: 'clear' },
  dusk_overcast: { timeOfDay: 'dusk', weather: 'overcast' },
  dusk_wet: { timeOfDay: 'dusk', weather: 'rain' },
  dusk_snow: { timeOfDay: 'dusk', weather: 'snow' },
  neon_blaze: { timeOfDay: 'night', weather: 'clear' },
  full_moon: { timeOfDay: 'night', weather: 'clear' },
  night_overcast: { timeOfDay: 'night', weather: 'overcast' },
  night_rain: { timeOfDay: 'night', weather: 'rain' },
  night_snow: { timeOfDay: 'night', weather: 'snow' },
});
const COMPOSED_WEATHER_PRESETS = Object.freeze({
  'day:clear': 'day_clear',
  'day:overcast': 'overcast_day',
  'day:rain': 'day_rain',
  'day:snow': 'snow_blizzard',
  'dusk:clear': 'golden_afternoon',
  'dusk:overcast': 'dusk_overcast',
  'dusk:rain': 'dusk_wet',
  'dusk:snow': 'dusk_snow',
  'night:clear': 'neon_blaze',
  'night:overcast': 'night_overcast',
  'night:rain': 'night_rain',
  'night:snow': 'night_snow',
});

const GRID_SIZES = [3, 5, 5, 7];
const LEGACY_GRID_SIZES = [3, 3, 5, 7];
const COAST_SIDES = ['south', 'east'];
const CATALOG_BY_ID = new Map(roomCatalog.map(room => [room.id, room]));
const DEFAULT_SHOP_ROOMS = new Map(
  roomCatalog
    .filter(room => room.defaultSlot && room.profile === 'mercer_shop' && room.url)
    .map(room => [room.defaultSlot, room.url]),
);
export const THEME_DEFAULT_SHOP_IDS = Object.freeze({
  ny_neon_dusk: Object.freeze(['mercer_convenience_store', 'shop_barber_shop', 'mercer_afterglow_bar']),
  tokyo_shibuya_rain: Object.freeze(['shop_ramen_shop', 'shop_retro_arcade', 'shop_laundromat']),
  sunlit_coastal: Object.freeze(['shop_corner_cafe', 'shop_barber_shop', 'mercer_afterglow_bar']),
  neon_chinatown: Object.freeze(['shop_ramen_shop', 'shop_antique_shop', 'mercer_bank_lobby']),
});

export function defaultShopUrlForSlot(slotId, theme) {
  const index = ROOM_SLOT_IDS.indexOf(slotId);
  if (index === -1) {
    const extra = /^slot_shop_([4-9])$/.exec(slotId);
    if (!extra) return null;
    const first = new Set(THEME_DEFAULT_SHOP_IDS[theme] ?? []);
    const remaining = roomCatalog.filter(room => room.profile === 'mercer_shop' && !first.has(room.id));
    return remaining[Number(extra[1]) - 4]?.url ?? null;
  }
  const themedIds = THEME_DEFAULT_SHOP_IDS[theme];
  const catalogId = themedIds?.[index];
  const url = catalogId ? CATALOG_BY_ID.get(catalogId)?.url : null;
  return url ?? DEFAULT_SHOP_ROOMS.get(slotId) ?? null;
}
const DEFAULT_SEED = 42;
const OPEN_ROOM = 'procedural';
const BASE_LAYOUTS = ['generated', 'mercer_flagship'];
const PROP_TYPES = ['streetlight', 'lamp', 'bench', 'vending_machine', 'police_car', 'sports_car', 'yellow_taxi', 'hydrant', 'tree', 'npc_spawn'];
const MAX_COLLECTION = 64;
const MAX_HASH_LENGTH = 64000;
const CATALOG_ID = /^[a-z0-9][a-z0-9_-]{0,89}$/iu;

const clamp = (number, min, max) => Math.max(min, Math.min(max, number));
const record = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const list = value => Array.isArray(value) ? value : [];
const text = (value, limit = 90) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const number = (value, fallback) => typeof value === 'number' && Number.isFinite(value) ? value : fallback;
const key = (x, z) => `${x},${z}`;
export const isRoadTile = type => typeof type === 'string' && type.startsWith('road_');
export const isCatalogId = value => typeof value === 'string' && CATALOG_ID.test(value);

export function splitWeatherPreset(weatherPreset) {
  const entry = WEATHER_PRESET_SPLIT[weatherPreset];
  return entry ? { ...entry } : { timeOfDay: 'day', weather: 'clear' };
}

export function composeWeatherPreset(timeOfDay, weather) {
  const safeTime = WORLD_TIMES.includes(timeOfDay) ? timeOfDay : 'day';
  const safeWeather = WORLD_WEATHERS_KIND.includes(weather) ? weather : 'clear';
  return COMPOSED_WEATHER_PRESETS[`${safeTime}:${safeWeather}`] ?? 'day_clear';
}

export function slotIdsForScale(scale) {
  const count = SCALE_SHOP_COUNTS[scale] ?? 3;
  return Array.from({ length: count }, (_, index) =>
    index < ROOM_SLOT_IDS.length ? ROOM_SLOT_IDS[index] : `slot_shop_${index + 1}`,
  );
}

export function townRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let hash = Math.imul(state ^ state >>> 15, 1 | state);
    hash ^= hash + Math.imul(hash ^ hash >>> 7, 61 | hash);
    return ((hash ^ hash >>> 14) >>> 0) / 4294967296;
  };
}

function shuffleWith(items, random) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

function normalizeRoads(tiles) {
  const byCell = new Map(tiles.map(tile => [key(tile.x, tile.z), tile]));
  for (const tile of tiles.filter(tile => isRoadTile(tile.type))) {
    const arms = GRID_DIRECTIONS.map(([dx, dz]) => isRoadTile(byCell.get(key(tile.x + dx, tile.z + dz))?.type));
    const count = arms.filter(Boolean).length;
    const directions = arms.flatMap((active, index) => active ? [index] : []);
    if (count === 4) Object.assign(tile, { type: 'road_cross', rotation: 0 });
    else if (count === 3) Object.assign(tile, { type: 'road_t', rotation: arms.indexOf(false) });
    else if (count === 2 && (directions[1] - directions[0]) % 2) {
      Object.assign(tile, { type: 'road_corner', rotation: directions[0] === 0 && directions[1] === 3 ? 3 : directions[0] });
    } else {
      Object.assign(tile, { type: 'road_straight', rotation: (directions[0] ?? tile.rotation) % 2 });
    }
  }
}

function roadComponent(start, roads) {
  const found = new Set([key(start.x, start.z)]);
  const queue = [start];
  for (const tile of queue) {
    for (const [dx, dz] of GRID_DIRECTIONS) {
      const neighborKey = key(tile.x + dx, tile.z + dz);
      if (roads.has(neighborKey) && !found.has(neighborKey)) {
        queue.push(roads.get(neighborKey));
        found.add(neighborKey);
      }
    }
  }
  return found;
}

function connectRoads(tiles, defaults, protectedCells, warnings) {
  const roads = new Map(tiles.filter(tile => isRoadTile(tile.type)).map(tile => [key(tile.x, tile.z), tile]));
  if (roads.size < 2) {
    defaults.forEach((tile, index) => {
      if (isRoadTile(tile.type)) {
        tiles[index].type = tile.type;
        roads.set(key(tile.x, tile.z), tiles[index]);
      }
    });
    warnings.push('At least two connected road tiles are required. Default roads restored.');
  }
  const byCell = new Map(tiles.map(tile => [key(tile.x, tile.z), tile]));
  const origin = roads.values().next().value;
  let connected = roadComponent(origin, roads);
  for (const [targetKey] of roads) {
    if (connected.has(targetKey)) continue;
    // Recover the shortest connection that preserves as many edited cells as possible.
    const starts = [...connected].map(cell => ({ cell, cost: 0 }));
    const frontier = [...starts];
    const best = new Map(starts.map(node => [node.cell, node]));
    while (frontier.length) {
      frontier.sort((a, b) => a.cost - b.cost);
      const current = frontier.shift();
      if (best.get(current.cell) !== current) continue;
      if (current.cell === targetKey) break;
      const tile = byCell.get(current.cell);
      for (const [dx, dz] of GRID_DIRECTIONS) {
        const neighbor = key(tile.x + dx, tile.z + dz);
        if (!byCell.has(neighbor)) continue;
        const cost = current.cost + (protectedCells.has(neighbor) ? tiles.length + 1 : 1);
        if (cost >= (best.get(neighbor)?.cost ?? Infinity)) continue;
        const next = { cell: neighbor, cost, previous: current };
        best.set(neighbor, next);
        frontier.push(next);
      }
    }
    for (let path = best.get(targetKey); path; path = path.previous) {
      const tile = byCell.get(path.cell);
      if (isRoadTile(tile.type)) continue;
      tile.type = 'road_straight';
      roads.set(path.cell, tile);
    }
    connected = roadComponent(origin, roads);
    warnings.push('Disconnected road tiles were rejoined.');
  }
}

// Version 1 share links without a layout revision are deltas against this exact baseline.
function legacyGrid(seed, scale) {
  const size = LEGACY_GRID_SIZES[WORLD_SCALES.indexOf(scale)];
  const random = townRandom(seed);
  const tiles = Array.from({ length: size * size }, (_, index) => {
    const x = index % size;
    const z = Math.floor(index / size);
    const road = x % 2 === 1 || (scale !== 'single_street' && z % 2 === 1);
    return { x, z, type: road ? 'road_straight' : random() < 0.23 ? 'plaza' : 'lot_building', rotation: 0 };
  });
  const shopCells = tiles.filter(tile => !isRoadTile(tile.type));
  for (let index = shopCells.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [shopCells[index], shopCells[swap]] = [shopCells[swap], shopCells[index]];
  }
  ROOM_SLOT_IDS.forEach((slotId, index) => {
    const tile = shopCells[index];
    Object.assign(tile, { type: 'lot_shop', slotId });
  });
  normalizeRoads(tiles);
  return { width: size, height: size, tiles };
}

// Version 2 share links (delta.v === 2) preserve their original 3-shop baseline.
function legacyV2Grid(seed = DEFAULT_SEED, scale = WORLD_SCALES[0], theme = TOWN_THEME_IDS[0], archetype = 'auto', coastSide) {
  const size = LEGACY_GRID_SIZES[WORLD_SCALES.indexOf(scale)];
  const last = size - 1;
  const center = last / 2;
  const skin = TOWN_THEMES[theme];
  const random = townRandom(seed ^ Math.imul(TOWN_THEME_IDS.indexOf(theme) + 1, 0x9e3779b9));
  const choose = values => values[Math.floor(random() * values.length)];
  const flip = choose([-1, 1]);
  const quarter = choose([0, 1, 2, 3]);
  const layout = archetype !== 'auto' ? archetype
    : scale === 'crossroads' && skin.landmark !== 'coastal_pier' ? 'scramble_cross'
      : scale === 'single_street' && skin.landmark === 'overpass' ? 'boulevard'
        : choose(skin.preferredArchetypes);
  const coast = coastSide ?? choose(COAST_SIDES);
  const turns = layout === 'coastal_strip' ? coast === 'east' ? 1 : 0
    : layout === 'archway_market' ? 0 : quarter;
  const tiles = Array.from({ length: size * size }, (_, index) => ({
    x: index % size, z: Math.floor(index / size), type: 'lot_building', rotation: 0,
  }));
  function tileAt(x, z) {
    for (let turn = 0; turn < turns; turn += 1) [x, z] = [z, last - x];
    return tiles[z * size + x];
  }
  function road(x, z, width) {
    const tile = tileAt(x, z);
    tile.type = 'road_straight';
    if (width) tile.roadWidth = width;
  }
  function plaza(x, z) {
    const tile = tileAt(x, z);
    if (tile.type === 'lot_building') tile.type = 'plaza';
  }
  function segment(x, z, endX, endZ, main = false) {
    const length = Math.abs(endX - x) + Math.abs(endZ - z);
    for (let step = 0; step <= length; step += 1) {
      road(x + Math.sign(endX - x) * step, z + Math.sign(endZ - z) * step, main ? 8.6 : undefined);
    }
  }
  if (layout === 'coastal_strip') {
    segment(0, last - 1, last, last - 1, true);
    const inlet = center + (size > 3 ? flip : 0);
    segment(inlet, 0, inlet, last - 1);
    for (let x = 0; x < size; x += 1) if (size > 3 || x === center) plaza(x, last);
  } else if (layout === 'loop_park' && size > 3) {
    const parkDepth = choose([1, 2]);
    const x = choose([center - 2, center - 1]);
    const z = choose([center - 2, center - 1]);
    for (const row of [z, z + parkDepth + 1]) segment(x, row, x + 3, row);
    for (const col of [x, x + 3]) segment(col, z, col, z + parkDepth + 1);
    for (let row = z + 1; row <= z + parkDepth; row += 1) {
      plaza(x + 1, row);
      plaza(x + 2, row);
    }
    segment(0, z, x, z, true);
    segment(x + 3, z + parkDepth + 1, last, z + parkDepth + 1, true);
  } else {
    segment(center, 0, center, last, true);
    if (layout === 'scramble_cross') {
      segment(0, center, last, center, true);
      const offset = center + choose([-1, 1]);
      if (size === 3 && archetype === 'auto' && random() < 0.45) road(center + flip, offset);
      else plaza(center + flip, offset);
      if (size > 3) {
        const turn = center + flip;
        segment(turn, center, turn, center + flip);
        segment(turn, center + flip, flip > 0 ? last : 0, center + flip);
      }
    } else if (size > 3) {
      const block = center + flip;
      const offset = layout === 'archway_market' ? center : block;
      const edge = flip > 0 ? last : 0;
      segment(center, offset, layout === 'archway_market' ? edge : block, offset);
      if (layout !== 'archway_market') {
        segment(block, offset, block, center - flip);
        segment(block, center - flip, edge, center - flip);
      }
      segment(flip > 0 ? 0 : last, center - flip, center, center - flip);
      plaza(center + flip, center);
    } else {
      if (layout === 'archway_market' || random() < 0.7) segment(center, center, center + flip, center);
      plaza(center - flip, choose([0, last]));
    }
  }
  const shopCells = tiles.flatMap(tile => {
    if (tile.type !== 'lot_building') return [];
    const directions = GRID_DIRECTIONS.flatMap(([dx, dz], index) => {
      const x = tile.x + dx, z = tile.z + dz;
      return x >= 0 && x < size && z >= 0 && z < size && isRoadTile(tiles[z * size + x].type) ? [index] : [];
    });
    return directions.length ? [{ tile, directions, order: random() }] : [];
  }).sort((a, b) => a.order - b.order);
  ROOM_SLOT_IDS.forEach((slotId, index) => {
    const { tile, directions } = shopCells[index];
    Object.assign(tile, { type: 'lot_shop', slotId, rotation: choose(directions) });
  });
  normalizeRoads(tiles);
  return { width: size, height: size, tiles, ...(layout === 'coastal_strip' ? { coastSide: coast } : {}) };
}

export function defaultGrid(seed = DEFAULT_SEED, scale = WORLD_SCALES[0], theme = DEFAULT_TOWN_THEME, archetype = 'auto', coastSide) {
  const size = GRID_SIZES[WORLD_SCALES.indexOf(scale)];
  const last = size - 1;
  const center = last / 2;
  const skin = TOWN_THEMES[theme];
  const isCoastal = skin.landmark === 'coastal_pier' || archetype === 'coastal_strip';
  const random = townRandom(seed ^ Math.imul(TOWN_THEME_IDS.indexOf(theme) + 1, 0x9e3779b9));
  const choose = values => values[Math.floor(random() * values.length)];
  const flip = choose([-1, 1]);
  const quarter = choose([0, 1, 2, 3]);
  const coast = coastSide ?? choose(COAST_SIDES);
  const turns = archetype === 'auto'
    ? (isCoastal ? (coast === 'east' ? 1 : 0) : 0)
    : (archetype === 'coastal_strip' ? (coast === 'east' ? 1 : 0) : archetype === 'archway_market' ? 0 : quarter);

  const tiles = Array.from({ length: size * size }, (_, index) => ({
    x: index % size, z: Math.floor(index / size), type: 'lot_building', rotation: 0,
  }));
  function tileAt(x, z) {
    for (let turn = 0; turn < turns; turn += 1) [x, z] = [z, last - x];
    return tiles[z * size + x];
  }
  function road(x, z, width) {
    const tile = tileAt(x, z);
    tile.type = 'road_straight';
    if (width) tile.roadWidth = width;
  }
  function plaza(x, z) {
    const tile = tileAt(x, z);
    if (tile.type === 'lot_building') tile.type = 'plaza';
  }
  function segment(x, z, endX, endZ, main = false) {
    // Streets join cardinally within the same grid, with a widened arterial where specified.
    const length = Math.abs(endX - x) + Math.abs(endZ - z);
    for (let step = 0; step <= length; step += 1) {
      road(x + Math.sign(endX - x) * step, z + Math.sign(endZ - z) * step, main ? 8.6 : undefined);
    }
  }

  if (archetype === 'auto') {
    if (isCoastal) {
      if (scale === 'single_street') {
        // 3x3 coastal single street: 1 straight coastal boulevard + 1 shore plaza + 3 shops.
        segment(0, 1, 2, 1, true);
        plaza(1, 2);
      } else if (scale === 'crossroads') {
        // 5x5 coastal crossroads: orthogonal + avenues meeting at (2,2) facing beachfront boardwalk.
        segment(0, 2, 4, 2, true);
        segment(2, 0, 2, 3, true);
        for (let x = 0; x < size; x += 1) plaza(x, 4);
      } else if (scale === 'district_2x2') {
        // 5x5 coastal loop: closed ring around central park (2,2) + full shore plaza boardwalk.
        for (let x = 0; x < size; x += 1) plaza(x, 4);
        segment(0, 3, 4, 3, true);
        segment(1, 1, 3, 1);
        segment(1, 1, 1, 3);
        segment(3, 1, 3, 3);
        plaza(2, 2);
        road(choose([1, 2, 3]), 0, 8.6);
      } else {
        // 7x7 coastal multi-block grid: 3 vertical avenues x multi-cross coastal grid + shore plazas.
        for (let x = 0; x < size; x += 1) plaza(x, 6);
        segment(0, 5, 6, 5, true);
        segment(1, 1, 5, 1);
        segment(0, 3, 6, 3, true);
        segment(1, 1, 1, 5);
        segment(3, 0, 3, 5, true);
        segment(5, 1, 5, 5);
        const spurs = shuffleWith([[1, 0], [5, 0], [0, 1], [6, 1]], random);
        const spurCount = 1 + (Math.abs(Math.trunc(seed)) % 4);
        for (let index = 0; index < spurCount; index += 1) road(spurs[index][0], spurs[index][1]);
        const [px, pz] = choose([[2, 2], [4, 2], [2, 4], [4, 4]]);
        plaza(px, pz);
      }
    } else if (scale === 'single_street') {
      // Single straight main street (x = 1, z = 0..2), zero side branches, 1 pocket plaza, 3 shops, 2 buildings.
      segment(1, 0, 1, 2, true);
      const [px, pz] = choose([[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]]);
      plaza(px, pz);
    } else if (scale === 'crossroads') {
      // Two straight wide main avenues forming a crisp + intersection at (2,2), corner plaza, 4 shops.
      segment(2, 0, 2, 4, true);
      segment(0, 2, 4, 2, true);
      const [px, pz] = choose([[1, 1], [3, 1], [1, 3], [3, 3]]);
      plaza(px, pz);
    } else if (scale === 'district_2x2') {
      // Closed ring road (x in {1,3}, z in {1,3}) around central park (2,2) + 2-3 boundary connectors, 6 shops.
      segment(1, 1, 3, 1, true);
      segment(1, 3, 3, 3, true);
      segment(1, 1, 1, 3, true);
      segment(3, 1, 3, 3, true);
      plaza(2, 2);
      const sides = shuffleWith([0, 1, 2, 3], random).slice(0, choose([2, 3]));
      for (const side of sides) {
        const lane = choose([1, 2, 3]);
        if (side === 0) road(lane, 0, 8.6);
        else if (side === 1) road(4, lane, 8.6);
        else if (side === 2) road(lane, 4, 8.6);
        else road(0, lane, 8.6);
      }
    } else {
      // 7x7 multi-vertical x multi-horizontal block network (x in {1,3,5}, z in {1,3,5}) + parks + 9 shops.
      segment(1, 1, 5, 1);
      segment(1, 5, 5, 5);
      segment(1, 1, 1, 5);
      segment(5, 1, 5, 5);
      segment(3, 0, 3, 6, true);
      segment(0, 3, 6, 3, true);
      const spurs = shuffleWith([[1, 0], [5, 0], [6, 1], [6, 5], [5, 6], [1, 6], [0, 5], [0, 1]], random);
      const spurCount = 2 + ((Math.abs(Math.trunc(seed)) + TOWN_THEME_IDS.indexOf(theme)) % 6);
      for (let index = 0; index < spurCount; index += 1) road(spurs[index][0], spurs[index][1]);
      const courts = shuffleWith([[2, 2], [4, 2], [2, 4], [4, 4]], random);
      const parkCount = choose([1, 2]);
      for (let index = 0; index < parkCount; index += 1) plaza(courts[index][0], courts[index][1]);
    }
  } else if (archetype === 'coastal_strip') {
    segment(0, last - 1, last, last - 1, true);
    const inlet = center + (size > 3 ? flip : 0);
    segment(inlet, 0, inlet, last - 1);
    for (let x = 0; x < size; x += 1) if (size > 3 || x === center) plaza(x, last);
  } else if (archetype === 'loop_park' && size > 3) {
    const parkDepth = choose([1, 2]);
    const x = choose([center - 2, center - 1]);
    const z = choose([center - 2, center - 1]);
    for (const row of [z, z + parkDepth + 1]) segment(x, row, x + 3, row);
    for (const col of [x, x + 3]) segment(col, z, col, z + parkDepth + 1);
    for (let row = z + 1; row <= z + parkDepth; row += 1) {
      plaza(x + 1, row);
      plaza(x + 2, row);
    }
    segment(0, z, x, z, true);
    segment(x + 3, z + parkDepth + 1, last, z + parkDepth + 1, true);
  } else {
    segment(center, 0, center, last, true);
    if (archetype === 'scramble_cross') {
      segment(0, center, last, center, true);
      const offset = center + choose([-1, 1]);
      plaza(center + flip, offset);
      if (size > 3) {
        const turn = center + flip;
        segment(turn, center, turn, center + flip);
        segment(turn, center + flip, flip > 0 ? last : 0, center + flip);
      }
    } else if (size > 3) {
      const block = center + flip;
      const offset = archetype === 'archway_market' ? center : block;
      const edge = flip > 0 ? last : 0;
      segment(center, offset, archetype === 'archway_market' ? edge : block, offset);
      if (archetype !== 'archway_market') {
        segment(block, offset, block, center - flip);
        segment(block, center - flip, edge, center - flip);
      }
      segment(flip > 0 ? 0 : last, center - flip, center, center - flip);
      plaza(center + flip, center);
    } else {
      if (archetype === 'archway_market' || random() < 0.7) segment(center, center, center + flip, center);
      plaza(center - flip, choose([0, last]));
    }
  }

  const slotIds = slotIdsForScale(scale);
  const shopCells = tiles.flatMap(tile => {
    if (tile.type !== 'lot_building') return [];
    const directions = GRID_DIRECTIONS.flatMap(([dx, dz], index) => {
      const x = tile.x + dx, z = tile.z + dz;
      return x >= 0 && x < size && z >= 0 && z < size && isRoadTile(tiles[z * size + x].type) ? [index] : [];
    });
    if (!directions.length) return [];
    const nearCross = archetype === 'auto' && scale === 'crossroads'
      ? (Math.hypot(tile.x - center, tile.z - center) <= 2.3 ? 0 : 1)
      : 0;
    return [{ tile, directions, priority: nearCross, order: random() }];
  }).sort((a, b) => a.priority - b.priority || a.order - b.order);

  const selectedShops = shopCells
    .slice(0, slotIds.length)
    .sort((a, b) => a.tile.z - b.tile.z || a.tile.x - b.tile.x);
  slotIds.forEach((slotId, index) => {
    const entry = selectedShops[index];
    if (!entry) return;
    Object.assign(entry.tile, { type: 'lot_shop', slotId, rotation: choose(entry.directions) });
  });
  normalizeRoads(tiles);
  return { width: size, height: size, tiles, ...(isCoastal ? { coastSide: coast } : {}) };
}

export function safeModelUrl(value) {
  const url = text(value, 2048);
  if (/^blob:https?:\/\/[^\s]+$/iu.test(url)) return url;
  if (/^https?:\/\/[^\s?#]+\.glb(?:[?#][^\s]*)?$/iu.test(url)) {
    try {
      const parsed = new URL(url);
      if (parsed.hostname && !parsed.username && !parsed.password) return url;
    } catch {
      return '';
    }
  }
  if (/^(?:\.?\/)?(?:[\w.-]+\/)*[\w.-]+\.glb$/iu.test(url) && !url.split('/').includes('..')) return url;
  return '';
}

function validPosition(value, limit, warnings, label) {
  const pos = record(value);
  if (!Number.isFinite(pos.x) || !Number.isFinite(pos.z)) {
    warnings.push(`${label} has invalid coordinates and was removed.`);
    return null;
  }
  if (Math.abs(pos.x) > limit || Math.abs(pos.z) > limit || Math.abs(number(pos.y, 0)) > 40) {
    warnings.push(`${label} was moved inside the town bounds.`);
  }
  return { x: clamp(pos.x, -limit, limit), y: clamp(number(pos.y, 0), -2, 40), z: clamp(pos.z, -limit, limit) };
}

function uniqueById(items) {
  return [...new Map(items.map(item => [item.id, item])).values()];
}

function normalizeGrid(raw, defaults, warnings) {
  const grid = record(raw);
  if ((grid.width != null && grid.width !== defaults.width) || (grid.height != null && grid.height !== defaults.height)) {
    warnings.push('Grid dimensions were repaired for the selected scale. The largest town is 3×3 blocks.');
  }
  const tiles = defaults.tiles.map(tile => ({ ...tile }));
  const protectedCells = new Set();
  for (const update of list(grid.tiles).slice(0, MAX_COLLECTION * 2).map(record)) {
    if (!Number.isInteger(update.x) || !Number.isInteger(update.z) || update.x < 0 || update.x >= defaults.width || update.z < 0 || update.z >= defaults.height || !TILE_TYPES.includes(update.type)) {
      warnings.push('An invalid or out-of-bounds tile was ignored.');
      continue;
    }
    const index = update.z * defaults.width + update.x;
    const slotId = text(update.slotId) || defaults.tiles[index].slotId || `slot_${update.x}_${update.z}`;
    tiles[index] = { x: update.x, z: update.z, type: update.type, rotation: ((Math.round(number(update.rotation, 0)) % 4) + 4) % 4 };
    if (update.type !== defaults.tiles[index].type && !isRoadTile(update.type)) protectedCells.add(key(update.x, update.z));
    if (update.type === 'lot_shop') tiles[index].slotId = slotId;
    if (isRoadTile(update.type) && Number.isFinite(update.roadWidth)) {
      tiles[index].roadWidth = clamp(update.roadWidth, 6, 9.2);
    }
  }
  connectRoads(tiles, defaults.tiles, protectedCells, warnings);
  const usedSlots = new Set();
  for (const tile of tiles) {
    if (tile.type !== 'lot_shop') {
      delete tile.slotId;
      if (!isRoadTile(tile.type)) delete tile.roadWidth;
      continue;
    }
    const preferred = tile.slotId;
    let id = preferred;
    let suffix = 0;
    while (usedSlots.has(id)) id = `slot_${tile.x}_${tile.z}_${++suffix}`;
    if (id !== preferred) warnings.push('A duplicate room slot ID was repaired.');
    usedSlots.add(id);
    tile.slotId = id;
  }
  normalizeRoads(tiles);
  const coastSide = COAST_SIDES.includes(grid.coastSide) ? grid.coastSide : defaults.coastSide;
  return { width: defaults.width, height: defaults.height, tiles, ...(coastSide ? { coastSide } : {}) };
}

function normalizeRoomSlots(raw, grid, baseLayout, warnings, legacy, theme) {
  const ids = baseLayout === 'mercer_flagship'
    ? ROOM_SLOT_IDS
    : grid.tiles.filter(tile => tile.type === 'lot_shop').map(tile => tile.slotId);
  const byId = new Map(ids.map(id => {
    const url = !legacy && baseLayout === 'generated' ? defaultShopUrlForSlot(id, theme) : null;
    return [id, { id, profile: url || baseLayout === 'mercer_flagship' ? 'mercer_shop' : OPEN_ROOM, ...(url ? { url } : {}) }];
  }));
  for (const candidate of list(raw).slice(0, MAX_COLLECTION).map(record)) {
    const id = text(candidate.id ?? candidate.slotId);
    if (!byId.has(id)) {
      warnings.push(`Unknown room slot ${id || '(empty)'} was ignored.`);
      continue;
    }
    const previous = byId.get(id);
    const profile = ['mercer_shop', 'baked_room', OPEN_ROOM].includes(candidate.profile) ? candidate.profile : previous.profile;
    if (candidate.profile === OPEN_ROOM) {
      byId.set(id, { id, profile });
      continue;
    }
    const requestedUrl = candidate.url ?? candidate.modelUrl;
    const url = safeModelUrl(requestedUrl ?? (profile === 'mercer_shop' ? previous.url : undefined));
    if ((candidate.url || candidate.modelUrl || profile === 'baked_room') && !url) {
      warnings.push(`Room slot ${id} uses the default building because its GLB URL is invalid.`);
      continue;
    }
    const slot = { id, profile };
    if (url) slot.url = url;
    byId.set(id, slot);
  }
  return [...byId.values()];
}

function normalizeProps(raw, limit, warnings) {
  return uniqueById(list(raw).slice(0, MAX_COLLECTION).map(candidate => {
    const item = record(candidate);
    if (!PROP_TYPES.includes(item.type)) {
      warnings.push('An unsupported prop was ignored.');
      return null;
    }
    const position = validPosition(item.position ?? item, limit, warnings, 'Prop');
    if (!position) return null;
    const id = text(item.id) || `prop_${item.type}_${position.x}_${position.z}`;
    const rotation = number(item.rotation ?? item.yaw, 0) % (Math.PI * 2);
    return { id, type: item.type, ...position, rotation };
  }).filter(Boolean));
}

function normalizeZones(raw, limit, warnings) {
  return uniqueById(list(raw).slice(0, MAX_COLLECTION).map(candidate => {
    const item = record(candidate);
    const bounds = record(item.bounds ?? item);
    const hasBounds = ['minX', 'maxX', 'minZ', 'maxZ'].every(name => Number.isFinite(bounds[name]));
    const position = validPosition(hasBounds
      ? { x: bounds.minX / 2 + bounds.maxX / 2, z: bounds.minZ / 2 + bounds.maxZ / 2 }
      : item.position ?? item, limit, warnings, 'Zone');
    if (!position) return null;
    const id = text(item.id) || `zone_${position.x}_${position.z}`;
    const radius = clamp(number(item.radius, 2), 0.25, 15);
    const actions = list(item.actions ?? (item.action ? [item.action] : [])).slice(0, 12).map(action => {
      const fields = typeof action === 'string' ? { type: action } : record(action);
      return Object.fromEntries(Object.entries(fields).filter(([name, value]) => /^[a-z][\w-]{0,30}$/iu.test(name) && (
        typeof value === 'string' && value.length <= 200 || Number.isFinite(value) || typeof value === 'boolean'
      )));
    });
    return {
      id, ...position, radius,
      minX: clamp(hasBounds ? Math.min(bounds.minX, bounds.maxX) : position.x - radius, -limit, limit),
      maxX: clamp(hasBounds ? Math.max(bounds.minX, bounds.maxX) : position.x + radius, -limit, limit),
      minZ: clamp(hasBounds ? Math.min(bounds.minZ, bounds.maxZ) : position.z - radius, -limit, limit),
      maxZ: clamp(hasBounds ? Math.max(bounds.minZ, bounds.maxZ) : position.z + radius, -limit, limit),
      actions, cooldown: clamp(number(item.cooldown, 3), 0, 120),
      label: text(item.label),
    };
  }).filter(Boolean));
}

function normalizeSpawns(raw, limit, roomSlots, warnings) {
  const item = record(raw);
  const autonomousNpcs = uniqueById(list(item.autonomousNpcs).slice(0, 3).map((candidate, index) => {
    const npc = record(candidate);
    const position = npc.position || npc.x != null || npc.z != null ? validPosition(npc.position ?? npc, limit, warnings, 'NPC') : null;
    const id = text(npc.id) || `citizen_${index + 1}`;
    const destination = text(npc.targetSlotId ?? npc.preferredSlotId);
    const targetSlotId = roomSlots.some(slot => slot.id === destination) ? destination : (roomSlots.find(slot => slot.id === ROOM_SLOT_IDS[0])?.id ?? roomSlots[0]?.id ?? '');
    return { id, name: text(npc.name) || `Citizen ${index + 1}`, targetSlotId, ...(position ? { ...position } : {}) };
  }));
  const requested = number(item.trafficCount, 6);
  const trafficCount = clamp(Math.round(requested), 0, 16);
  if (requested !== trafficCount) warnings.push('Traffic count was adjusted to the range 0–16.');
  const player = item.player ? validPosition(item.player, limit, warnings, 'Player spawn') : null;
  return { trafficCount, autonomousNpcs, ...(item.citizenEnabled === false ? {citizenEnabled:false} : {}), ...(player ? { player } : {}) };
}

function validate(raw = {}, gridVersion = 3, expandedShops = true) {
  const item = record(raw);
  const legacy = gridVersion === 1;
  const warnings = [];
  const metadata = record(item.meta);
  const rawSeed = metadata.seed ?? item.seed;
  const seed = clamp(Math.trunc(number(rawSeed, DEFAULT_SEED)), 0, 4294967295);
  if (rawSeed != null && seed !== rawSeed) warnings.push('Invalid seed was repaired.');
  const baseLayout = BASE_LAYOUTS.includes(item.baseLayout) ? item.baseLayout : 'generated';
  if (item.baseLayout != null && baseLayout !== item.baseLayout) warnings.push('Unknown base layout. A generated town was selected.');
  const scale = baseLayout === 'mercer_flagship' ? 'single_street' : WORLD_SCALES.includes(item.scale)
    ? item.scale : /[4-9]\d*\s*[x×]\s*\d+|\d{2,}\s*[x×]\s*\d+/iu.test(text(item.scale)) || number(record(item.grid).width, 0) > 7 || number(record(item.grid).height, 0) > 7 ? 'town_3x3' : 'single_street';
  if (item.scale != null && scale !== item.scale) warnings.push(`Town scale was repaired to ${scale}. The largest town is 3×3 blocks.`);
  const theme = TOWN_THEME_IDS.includes(item.theme) ? item.theme : DEFAULT_TOWN_THEME;
  if (item.theme != null && theme !== item.theme) warnings.push(`Unknown town theme. ${TOWN_THEMES[DEFAULT_TOWN_THEME].label.en} was selected.`);
  const archetype = WORLD_ARCHETYPES.includes(item.archetype) ? item.archetype : 'auto';
  if (item.archetype != null && archetype !== item.archetype) warnings.push('Unknown town archetype. The theme default was selected.');
  const requestedPreset = text(item.presetId, 91);
  const presetId = isCatalogId(requestedPreset) ? requestedPreset : '';
  if (item.presetId != null && !presetId) warnings.push('Invalid scene preset ID was ignored.');

  const validWeatherPreset = WORLD_WEATHERS.includes(item.weatherPreset) ? item.weatherPreset : null;
  if (item.weatherPreset != null && !validWeatherPreset) warnings.push('Unknown weather preset. The theme default was selected.');
  const hasTime = WORLD_TIMES.includes(item.timeOfDay);
  if (item.timeOfDay != null && !hasTime) warnings.push('Unknown time of day. The theme default was selected.');
  const hasWeather = WORLD_WEATHERS_KIND.includes(item.weather);
  if (item.weather != null && !hasWeather) warnings.push('Unknown weather condition. The theme default was selected.');

  const fallbackPreset = validWeatherPreset ?? TOWN_THEMES[theme].weatherPreset;
  const fallbackSplit = splitWeatherPreset(fallbackPreset);
  const timeOfDay = hasTime ? item.timeOfDay : fallbackSplit.timeOfDay;
  const weather = hasWeather ? item.weather : fallbackSplit.weather;
  const presetMatchesSplit = validWeatherPreset
    && fallbackSplit.timeOfDay === timeOfDay
    && fallbackSplit.weather === weather;
  const weatherPreset = (hasTime || hasWeather)
    ? (presetMatchesSplit ? validWeatherPreset : composeWeatherPreset(timeOfDay, weather))
    : fallbackPreset;

  const rawGrid = record(item.grid);
  const coastSide = rawGrid.coastSide;
  const safeCoast = COAST_SIDES.includes(coastSide) ? coastSide : undefined;
  const effectiveGridVersion = gridVersion === 3
    && scale === 'crossroads'
    && rawGrid.width === 3
    && rawGrid.height === 3
    && list(rawGrid.tiles).length === 9
    ? 2
    : gridVersion;
  const defaults = effectiveGridVersion === 1 ? legacyGrid(seed, scale)
    : effectiveGridVersion === 2 ? legacyV2Grid(seed, scale, theme, archetype, safeCoast)
      : defaultGrid(seed, scale, theme, archetype, safeCoast);
  if (legacy && theme === 'sunlit_coastal') defaults.coastSide = 'south';
  const grid = normalizeGrid(item.grid, defaults, warnings);
  const olderRooms = !expandedShops && !legacy ? grid.tiles.filter(t => /^slot_shop_[4-9]$/.test(t.slotId))
    .map(t => ({ id: t.slotId, profile: OPEN_ROOM })) : [];
  const roomSlots = normalizeRoomSlots([...olderRooms, ...list(item.roomSlots)], grid, baseLayout, warnings, legacy, theme);
  const limit = baseLayout === 'mercer_flagship' ? 44 : grid.width * GRID_TILE_SIZE / 2 - 0.2;
  const blueprint = {
    schema: WORLD_BLUEPRINT_SCHEMA,
    meta: { seed, ...(text(metadata.name) ? { name: text(metadata.name) } : {}) },
    baseLayout, scale, theme, archetype, ...(presetId ? { presetId } : {}),
    weatherPreset, timeOfDay, weather, grid, roomSlots,
    props: normalizeProps(item.props, limit, warnings),
    zones: normalizeZones(item.zones, limit, warnings),
    spawns: normalizeSpawns(item.spawns, limit, roomSlots, warnings),
  };
  return { blueprint, warnings: [...new Set(warnings)].map(message => {
    const zh = /scale|dimensions/i.test(message) ? '已修正地图规模，最大支持 3×3。'
      : /GLB/i.test(message) ? '模型地址无效，已保留默认店铺。'
      : /coordinates|bounds/i.test(message) ? '坐标超出范围或无效，已修正。' : '已修正无效的蓝图设置。';
    return message + ' ' + zh;
  }) };
}

export function validateAndRepairBlueprint(raw) {
  try {
    if (typeof raw === 'string') return validate(JSON.parse(raw));
    return validate(raw);
  } catch {
    return { blueprint: validate().blueprint, warnings: ['Invalid world blueprint. A default town was generated.'] };
  }
}

function encodeUtf8(value) {
  return btoa(Array.from(new TextEncoder().encode(value), byte => String.fromCharCode(byte)).join(''))
    .replace(/\+/gu, '-').replace(/\//gu, '_').replace(/=+$/u, '');
}

function decodeUtf8(value) {
  const bytes = atob(value.replace(/-/gu, '+').replace(/_/gu, '/'));
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bytes, character => character.charCodeAt(0)));
}

export function encodeBlueprintToHash(raw) {
  const { blueprint } = validateAndRepairBlueprint(raw);
  const { baseLayout, scale, theme, archetype, presetId, meta, weatherPreset, timeOfDay, weather, grid, roomSlots, props, zones, spawns } = blueprint;
  const version = scale === 'crossroads' && grid.width === 3 ? 2 : 3;
  const baseline = validate({ baseLayout, scale, theme, archetype, meta: { seed: meta.seed }, grid: { coastSide: grid.coastSide } }, version).blueprint;
  const differs = (left, right) => JSON.stringify(left) !== JSON.stringify(right);
  const tiles = grid.tiles.filter((tile, index) => differs(tile, baseline.grid.tiles[index]));
  const delta = { v: version, shops: 9 };
  if (archetype !== 'auto') delta.a = archetype;
  if (presetId) delta.i = presetId;
  if (grid.coastSide) delta.c = grid.coastSide;
  if (meta.name) delta.n = meta.name;
  if (weatherPreset !== baseline.weatherPreset) delta.w = weatherPreset;
  if (timeOfDay !== baseline.timeOfDay) delta.t = timeOfDay;
  if (weather !== baseline.weather) delta.k = weather;
  if (tiles.length) delta.g = tiles;
  if (differs(roomSlots, baseline.roomSlots)) delta.r = roomSlots;
  if (props.length) delta.p = props;
  if (zones.length) delta.z = zones;
  if (differs(spawns, baseline.spawns)) delta.s = spawns;
  const base = ['1', meta.seed.toString(36), BASE_LAYOUTS.indexOf(baseLayout), WORLD_SCALES.indexOf(scale), TOWN_THEME_IDS.indexOf(theme)].join('.');
  return `${base}.${encodeUtf8(JSON.stringify(delta))}`;
}

export function decodeBlueprintFromHash(hash) {
  if (typeof hash !== 'string') return null;
  let raw = hash.trim().replace(/^#?bp=/u, '');
  if (raw.startsWith('#')) raw = raw.slice(1);
  if (raw.length > MAX_HASH_LENGTH) return null;
  const match = /^1\.([0-9a-z]{1,7})\.([01])\.([0-3])\.([0-3])(?:\.([\w-]+))?$/u.exec(raw);
  if (!match) return null;
  try {
    const [, seedText, layoutIndex, scaleIndex, themeIndex, encodedDelta] = match;
    const seed = parseInt(seedText, 36);
    if (seed > 4294967295) return null;
    const delta = encodedDelta ? record(JSON.parse(decodeUtf8(encodedDelta))) : {};
    if (delta.v !== undefined && delta.v !== 2 && delta.v !== 3) return null;
    const gridVersion = delta.v === undefined ? 1 : delta.v;
    return validate({
      meta: { seed, name: delta.n },
      baseLayout: BASE_LAYOUTS[layoutIndex], scale: WORLD_SCALES[scaleIndex], theme: TOWN_THEME_IDS[themeIndex],
      archetype: delta.a, presetId: delta.i,
      weatherPreset: delta.w, timeOfDay: delta.t, weather: delta.k,
      grid: { tiles: delta.g, coastSide: delta.c },
      roomSlots: delta.r, props: delta.p, zones: delta.z, spawns: delta.s,
    }, gridVersion, delta.shops === 9).blueprint;
  } catch {
    return null;
  }
}

export const BUILTIN_BLUEPRINTS = Object.freeze(Object.fromEntries(TOWN_THEME_IDS.map((theme, index) => [
  theme, validate({ meta: { seed: [42, 73, 314, 108][index], name: TOWN_THEMES[theme].label.en }, scale: ['single_street', 'district_2x2', 'crossroads', 'town_3x3'][index], theme }).blueprint,
])));
