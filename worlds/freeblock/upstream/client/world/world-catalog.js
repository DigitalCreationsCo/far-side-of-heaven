import bundledRooms from '../../public/worlds/room-catalog.json' with { type: 'json' };
import bundledPresets from '../../public/worlds/scene-presets.json' with { type: 'json' };
import { WORLD_BLUEPRINT_SCHEMA, isCatalogId, safeModelUrl, validateAndRepairBlueprint } from './world-blueprint.js';

const ROOM_PROFILES = ['mercer_shop', 'baked_room', 'procedural'];
let catalogPromise;

function bilingual(value) {
  const en = typeof value?.en === 'string' ? value.en.trim() : '';
  const zh = typeof value?.zh === 'string' ? value.zh.trim() : '';
  return en && zh ? { en, zh } : null;
}

function roomEntry(row) {
  const id = row?.id;
  const profile = row?.profile;
  const label = bilingual(row?.label);
  const description = bilingual(row?.description) ?? (typeof row?.description === 'string' ? row.description.trim() : '');
  const defaultSlot = row?.defaultSlot ?? null;
  const { width, depth } = row?.footprintHint ?? {};
  if (!isCatalogId(id) || !label || !ROOM_PROFILES.includes(profile)
    || !description || defaultSlot !== null && !isCatalogId(defaultSlot)
    || ![width, depth].every(dimension => Number.isFinite(dimension) && dimension > 0)) return null;
  const url = profile === 'procedural' ? null : safeModelUrl(row.url);
  if (profile !== 'procedural' && !url) return null;
  return { id, label, profile, url, defaultSlot, footprintHint: { width, depth }, description };
}

function cameraVector(point) {
  return Array.isArray(point) && point.length === 3 && point.every(Number.isFinite);
}

function presetEntry(row, warnings) {
  const id = row?.id;
  const label = bilingual(row?.label);
  const { position, target } = row?.heroCamera ?? {};
  const raw = row?.blueprint;
  if (!isCatalogId(id) || !label || !raw || typeof raw !== 'object' || Array.isArray(raw)
    || raw.schema != null && raw.schema !== WORLD_BLUEPRINT_SCHEMA
    || !cameraVector(position) || !cameraVector(target) || position.every((axis, index) => axis === target[index])) return null;
  const result = validateAndRepairBlueprint({ ...raw, presetId: id });
  warnings.push(...result.warnings.map(warning => `${id}: ${warning}`));
  return { id, label, blueprint: result.blueprint, heroCamera: { position, target } };
}

async function readJson(file, fetcher) {
  if (fetcher || typeof document !== 'undefined') {
    const response = await (fetcher ?? fetch)(`./worlds/${file}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
  }
  const fs = 'node:fs/promises';
  const { readFile } = await import(fs);
  return JSON.parse(await readFile(new URL(`../../public/worlds/${file}`, import.meta.url), 'utf8'));
}

async function loadEntries({ file, builtin, parse, fetcher }) {
  const warnings = [];
  function parseRows(data) {
    if (!Array.isArray(data)) throw new Error('expected an array');
    const entries = new Map();
    for (const row of data) {
      const entry = parse(row, warnings);
      if (!entry || entries.has(entry.id)) {
        warnings.push(`${file}: ignored invalid or duplicate entry ${row?.id ?? '(unnamed)'}.`);
        continue;
      }
      entries.set(entry.id, entry);
    }
    return entries;
  }

  const defaults = parseRows(builtin);
  try {
    const entries = parseRows(await readJson(file, fetcher));
    for (const [id, entry] of entries) defaults.set(id, entry);
  } catch (error) {
    warnings.push(`${file}: using bundled entries (${error.message}).`);
  }
  return { entries: [...defaults.values()], warnings };
}

async function load(fetcher) {
  const [rooms, presets] = await Promise.all([
    loadEntries({ file: 'room-catalog.json', builtin: bundledRooms, parse: roomEntry, fetcher }),
    loadEntries({ file: 'scene-presets.json', builtin: bundledPresets, parse: presetEntry, fetcher }),
  ]);
  return { rooms: rooms.entries, presets: presets.entries, warnings: [...rooms.warnings, ...presets.warnings] };
}

export async function loadWorldCatalog({ fetcher } = {}) {
  // Each consumer gets a copy of the cached catalog for editing.
  return structuredClone(await (fetcher ? load(fetcher) : catalogPromise ??= load()));
}

export async function loadRoomCatalog(options) {
  return (await loadWorldCatalog(options)).rooms;
}

export async function loadScenePresets(options) {
  return (await loadWorldCatalog(options)).presets;
}
