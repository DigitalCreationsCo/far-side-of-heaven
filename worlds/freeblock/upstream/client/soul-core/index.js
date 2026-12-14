import { byteLength, CARD_JSON_LIMIT, cloneJson, invalid, isRecord, parseCharacterCard } from './cards.js';
import { buildContextWithReport, MESSAGE_LIMIT, normalizeHistory } from './context.js';
import { normalizeTraits, PERSONALITY_TRAITS } from './traits.js';

export { systemPrompt } from './context.js';

const backupFormat = 'freeblock-soul-backup';
const memoryKey = 'ciw/memory';
const foundryDraftKey = 'freeblock/private-foundry-draft';
const oldFreeBlockTraits = ['calm', 'playful', 'appetite'];
const portableFields = {
  name: 'name',
  persona: 'personality',
  background: 'description',
  greeting: 'first_mes',
  opening: 'first_mes',
  systemPrompt: 'system_prompt',
};

function parseInput(value) {
  if (typeof value !== 'string') return cloneJson(value);
  if (byteLength(value) > CARD_JSON_LIMIT) invalid('角色卡 JSON 需要在 1 MiB 以内。');
  try {
    return JSON.parse(value.replace(/^\uFEFF/, ''));
  } catch {
    return invalid('无法读取角色卡，请选择有效的 JSON。');
  }
}

function fromSimpleCard(input) {
  const data = { ...input };
  for (const [key, field] of Object.entries(portableFields)) {
    if (Object.hasOwn(input, key) && !Object.hasOwn(data, field)) data[field] = input[key];
    if (key !== field) delete data[key];
  }
  if (Object.hasOwn(data, 'memory')) {
    if (data.extensions != null && !isRecord(data.extensions)) invalid('角色卡 extensions 必须是对象。');
    data.extensions = { ...data.extensions, [memoryKey]: data.extensions?.[memoryKey] ?? data.memory };
    delete data.memory;
  }
  if (input.version === 1 && oldFreeBlockTraits.some(key => Object.hasOwn(input, key))) {
    const values = oldFreeBlockTraits.map(key => input[key]);
    if (values.some(value => !Number.isInteger(value) || value < 0 || value > 100)) {
      invalid('旧版 FreeBlock 角色卡需要包含三个 0 至 100 的整数。');
    }
    if (data.extensions != null && !isRecord(data.extensions)) invalid('角色卡 extensions 必须是对象。');
    data.extensions = {
      ...data.extensions,
      'freeblock/legacy-traits': Object.fromEntries(oldFreeBlockTraits.map((key, index) => [key, values[index]])),
    };
    for (const key of oldFreeBlockTraits) delete data[key];
    delete data.version;
  }
  delete data.history;
  return { spec: 'chara_card_v2', spec_version: '2.0', data };
}

export function importCard(value) {
  const input = parseInput(value);
  if (!isRecord(input)) invalid('角色卡必须是一个 JSON 对象。');
  const isBackup = input.format === backupFormat;
  if (isBackup && input.version !== 1) invalid('角色私人备份版本不受支持。');
  const wrapped = isBackup || Object.hasOwn(input, 'card');
  const simple = !wrapped && !Object.hasOwn(input, 'spec') && input.format !== 'marble-character-template';
  const card = parseCharacterCard(wrapped ? input.card : simple ? fromSimpleCard(input) : input);
  const { data } = card;
  const history = normalizeHistory(wrapped || simple ? input.history : undefined);
  const street = data.extensions['ciw/gta'];
  const traits = data.gtaPersonality ?? card.gtaPersonality ?? street?.gtaPersonality;
  const catchphrases = data.catchphrases ?? card.catchphrases ?? street?.catchphrases;
  if (traits != null && (!isRecord(traits) || PERSONALITY_TRAITS.some(key => key in traits && !Number.isFinite(traits[key])))) {
    invalid('角色性格需要包含数值。');
  }
  if (catchphrases != null) {
    if (!Array.isArray(catchphrases) || catchphrases.length > 20 ||
        catchphrases.some(value => typeof value !== 'string' || value.length > 500)) {
      invalid('角色口头禅需要是最多 20 项、每项至多 500 字的文本列表。');
    }
    data.catchphrases = catchphrases;
  }

  const hadAllTraits = PERSONALITY_TRAITS.every(key => Number.isFinite(traits?.[key]));
  data.gtaPersonality = { ...traits, ...normalizeTraits(traits) };
  const memory = data.extensions[memoryKey];
  if (memory != null && (typeof memory !== 'string' || memory.length > 12000)) {
    invalid('角色记忆需要是至多 12000 字的文本。');
  }
  data.extensions[memoryKey] = memory ?? '';
  if (wrapped && !isBackup && isRecord(input.body)) {
    // A Foundry body description can round-trip through the private backup as inert data.
    data.extensions[foundryDraftKey] = input.body;
  }
  const legacy = simple || Boolean(data.extensions['freeblock/legacy-traits']) || input.format === 'marble-character-template' || !hadAllTraits;
  return { card, history, legacy };
}

const privateKeys = new Set([
  'ciw/memory', foundryDraftKey, 'freeblock/private', 'history', 'chathistory',
  'chat_history', 'memory', 'privatememory', 'private_memory', 'privatehistory',
  'private_history', 'private', 'summary', 'sessions', 'transcript', 'messages',
  'recentexchanges', 'recent_exchanges', 'recent_events', 'recentevents', 'memories',
  'api_key', 'apikey', 'authorization', 'access_token', 'accesstoken',
]);
function stripPrivate(key, value) {
  return privateKeys.has(key.toLowerCase()) ? undefined : value;
}

export function publicCard(value) {
  const { card } = importCard(value);
  return JSON.parse(JSON.stringify(card, stripPrivate));
}

export function backup(value, history) {
  const result = importCard(value);
  return cloneJson({
    format: backupFormat,
    version: 1,
    card: result.card,
    history: history === undefined ? result.history : normalizeHistory(history),
  });
}

export function preview(card, history, message, lang = 'zh') {
  if (typeof message !== 'string' || message.length > MESSAGE_LIMIT) {
    invalid('试聊消息需要是不超过 8000 字的文本。');
  }
  return buildContextWithReport(importCard(card).card, normalizeHistory(history), message.trim(), lang);
}
