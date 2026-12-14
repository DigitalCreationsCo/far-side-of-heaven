// Adapted from Character in World SDK server/npc/characters/cards.mjs (MIT).
import { parseCharacterTemplate } from './character-template.js';

// A format adapter, not a script/plugin runtime. The raw card remains the source
// for export so unsupported application extensions survive editing.
export const CARD_JSON_LIMIT = 1024 * 1024;
const strings = {
  name: 80, description: 12000, personality: 12000, scenario: 12000,
  first_mes: 12000, mes_example: 48000, creator_notes: 24000,
  system_prompt: 24000, post_history_instructions: 24000,
  creator: 1000, character_version: 1000,
};
export const byteLength = value => new TextEncoder().encode(value).length;
export const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export function invalid(message) { const error = new Error(message); error.status = 400; throw error; }
export function cloneJson(value) {
  let json;
  try { json = JSON.stringify(value); } catch { invalid('角色卡必须是可序列化的 JSON。'); }
  if (!json || byteLength(json) > CARD_JSON_LIMIT) invalid('角色卡 JSON 需要在 1 MiB 以内。');
  return JSON.parse(json);
}
function text(value, max, field) {
  if (typeof value !== 'string' || value.length > max) invalid(`角色卡字段 ${field} 必须是不超过 ${max} 字符的文本。`);
}
function textArray(value, field, maxItems = 200) {
  if (!Array.isArray(value) || value.length > maxItems) invalid(`角色卡字段 ${field} 必须是不超过 ${maxItems} 项的列表。`);
  for (const item of value) text(item, field === 'alternate_greetings' ? 12000 : 1000, field);
}
function validateBook(book) {
  if (!isRecord(book) || !Array.isArray(book.entries) || book.entries.length > 500) invalid('角色知识库需要 entries 列表，最多 500 项。');
  for (const entry of book.entries) {
    if (!isRecord(entry)) invalid('角色知识条目必须是对象。');
    text(entry.content, 24000, 'character_book.entries.content');
    if (entry.keys !== undefined) textArray(entry.keys, 'character_book.entries.keys', 100);
    if (entry.secondary_keys !== undefined) textArray(entry.secondary_keys, 'character_book.entries.secondary_keys', 100);
    for (const key of ['enabled', 'constant', 'selective', 'case_sensitive']) {
      if (entry[key] !== undefined && typeof entry[key] !== 'boolean') invalid(`知识库 ${key} 必须是布尔值。`);
    }
    for (const key of ['insertion_order', 'priority', 'id']) {
      if (entry[key] !== undefined && !Number.isFinite(entry[key])) invalid(`知识库 ${key} 必须是有限数字。`);
    }
    if (entry.extensions !== undefined && !isRecord(entry.extensions)) invalid('知识条目 extensions 必须是对象。');
  }
  for (const key of ['scan_depth', 'token_budget']) {
    if (book[key] !== undefined && (!Number.isInteger(book[key]) || book[key] < 0 || book[key] > 1000000)) invalid(`知识库 ${key} 必须是非负整数。`);
  }
  if (book.recursive_scanning !== undefined && typeof book.recursive_scanning !== 'boolean') invalid('知识库 recursive_scanning 必须是布尔值。');
  if (book.extensions !== undefined && !isRecord(book.extensions)) invalid('知识库 extensions 必须是对象。');
}
export function parseCharacterCard(value) {
  let input = value;
  if (typeof input === 'string') {
    if (byteLength(input) > CARD_JSON_LIMIT) invalid('角色卡 JSON 需要在 1 MiB 以内。');
    try { input = JSON.parse(input.replace(/^\uFEFF/, '')); } catch { invalid('无法读取角色卡，请选择有效的 JSON 。'); }
  }
  if (!isRecord(input)) invalid('角色卡必须是一个 JSON 对象。');
  if (input.format === 'marble-character-template') {
    let profile;
    try { ({ profile } = parseCharacterTemplate(input)); } catch (error) { invalid(error.message); }
    input = {
      spec: 'chara_card_v3', spec_version: '3.0',
      data: {
        name: profile.name, description: profile.background, personality: profile.persona,
        scenario: '', first_mes: '', mes_example: '', creator_notes: '', system_prompt: '',
        post_history_instructions: '', alternate_greetings: [], tags: [], creator: '', character_version: '1',
        extensions: { 'character-in-world': { importedFrom: 'marble-character-template', originalMbti: profile.mbti || '' } },
      },
    };
  }
  // TavernAI / Character Card V1: fields live at the top level with no spec
  // wrapper. Upgrade to the CCv2 envelope, preserving every original field.
  if (!input.spec && input.format !== 'marble-character-template' && !isRecord(input.data)
      && typeof input.name === 'string' && input.name.trim()
      && ['description', 'personality', 'scenario', 'first_mes', 'mes_example'].some(key => typeof input[key] === 'string')) {
    const extensions = isRecord(input.extensions) ? input.extensions : {};
    const ciw = isRecord(extensions['character-in-world']) ? extensions['character-in-world'] : {};
    input = { spec: 'chara_card_v2', spec_version: '2.0', data: { ...input, extensions: { ...extensions, 'character-in-world': { ...ciw, importedFrom: 'chara_card_v1' } } } };
  }
  const expectedVersion = new Map([['chara_card_v2', '2.0'], ['chara_card_v3', '3.0']]).get(input.spec);
  const version = typeof input.spec_version === 'number' ? `${input.spec_version}.0` : input.spec_version;
  if (!expectedVersion || version !== expectedVersion || !isRecord(input.data)) invalid('请导入 CCv2 / CCv3 角色卡（含 v1 裸卡），或 marble-character-template v1 / v2 模板。');
  const card = cloneJson(input), data = card.data;
  card.spec_version = expectedVersion;
  // Sloppy real-world exports use null for absent optional fields; normalize.
  for (const key of Object.keys(strings)) if (data[key] === null) data[key] = '';
  for (const key of ['alternate_greetings', 'tags']) if (data[key] === null) data[key] = [];
  if (data.extensions === null) data.extensions = {};
  if (data.character_book === null) delete data.character_book;
  if (data.assets === null) delete data.assets;
  for (const [key, max] of Object.entries(strings)) {
    if (data[key] === undefined) data[key] = '';
    text(data[key], max, key);
  }
  if (!data.name.trim()) invalid('角色卡需要填写名字。');
  for (const key of ['alternate_greetings', 'tags']) {
    if (data[key] === undefined) data[key] = [];
    textArray(data[key], key);
  }
  if (data.extensions === undefined) data.extensions = {};
  if (!isRecord(data.extensions)) invalid('角色卡 extensions 必须是对象。');
  if (data.character_book !== undefined) validateBook(data.character_book);
  if (data.assets !== undefined) {
    if (!Array.isArray(data.assets) || data.assets.length > 200) invalid('角色卡 assets 必须是不超过 200 项的列表。');
    for (const asset of data.assets) {
      if (!isRecord(asset) || typeof asset.uri !== 'string' || asset.uri.length > 12000) invalid('角色资源需要有效的 uri 文本。');
    }
  }
  return card;
}
