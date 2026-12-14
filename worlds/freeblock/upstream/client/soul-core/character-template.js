// Adapted from Character in World SDK client/npc/inner/character-template.js (MIT).
import { normalizeMbti, mbtiPersona } from './personality.js';
// Portable identity only. Runtime state, appearance and private memories stay local.
export const TEMPLATE_FORMAT = 'marble-character-template';
export const TEMPLATE_VERSION = 2;
export const PROFILE_LIMITS = Object.freeze({ name: 80, persona: 12000, background: 12000 });
export function characterProfile(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('角色设定必须是一个对象。');
  const profile = {};
  for (const [key, max] of Object.entries(PROFILE_LIMITS)) {
    const value = input[key] ?? '';
    if (typeof value !== 'string' || value.length > max) throw new Error(`角色字段 ${key} 需要是最多 ${max} 字的文本。`);
    profile[key] = value.trim();
  }
  profile.mbti = normalizeMbti(input.mbti === undefined ? '' : input.mbti);
  if (profile.mbti) profile.persona = mbtiPersona(profile.mbti);
  if (!profile.name || !profile.persona) throw new Error('模板需要填写角色名字并选择 MBTI 性格。');
  return profile;
}
export function createCharacterTemplate(profile) {
  return { format: TEMPLATE_FORMAT, version: TEMPLATE_VERSION, profile: characterProfile(profile) };
}
export function parseCharacterTemplate(value) {
  let input = value;
  if (typeof input === 'string') {
    if (input.length > 128 * 1024) throw new Error('模板文件过大，请使用 128 KB 以内的 JSON。');
    try { input = JSON.parse(input); } catch { throw new Error('无法读取模板，请选择有效的 JSON 文件。'); }
  }
  if (!input || input.format !== TEMPLATE_FORMAT || ![1, TEMPLATE_VERSION].includes(input.version)) throw new Error('不是受支持的角色模板，请导入 marble-character-template v1 或 v2 文件。');
  // Old templates retain their custom persona; never infer an MBTI or reuse greetings.
  return createCharacterTemplate(input.version === 1 ? { ...input.profile, mbti: '' } : input.profile);
}
