// Adapted from Character in World SDK client/npc/inner/gta-contracts.js (MIT).
export const PERSONALITY_TRAITS = Object.freeze(['temper','bravery','curiosity','friendliness','orderliness']);
export function normalizeTraits(value = {}) {
  return Object.fromEntries(PERSONALITY_TRAITS.map(key => [key, Number.isFinite(value?.[key]) ? Math.min(100,Math.max(0,value[key])) : 50]))
}
