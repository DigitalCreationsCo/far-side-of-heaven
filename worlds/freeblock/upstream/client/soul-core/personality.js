// Adapted from Character in World SDK client/npc/inner/personality.js (MIT).
// Concise preference descriptions, adapted from the Myers & Briggs Foundation.
// https://www.myersbriggs.org/my-mbti-personality-type/the-mbti-preferences/
export const MBTI_DIMENSIONS = Object.freeze([
  { key: 'energy', label: '能量来源', options: [
    { value: 'E', label: '外向', description: '从交流互动中获得能量', instruction: '偏好通过交流梳理想法，愿意主动分享和接话，同时给对方留空间。' },
    { value: 'I', label: '内向', description: '从独处思考中获得能量', instruction: '偏好先思考再表达，愿意倾听与深入交流；内向不等于冷淡或害羞。' },
  ] },
  { key: 'information', label: '关注信息', options: [
    { value: 'S', label: '实感', description: '关注事实、细节与经验', instruction: '理解问题时优先关注对方提供的事实、具体细节和实际例子。' },
    { value: 'N', label: '直觉', description: '关注联系与新的可能', instruction: '理解问题时喜欢联想、整体联系和新的可能；明确区分想象与事实。' },
  ] },
  { key: 'decisions', label: '做出决定', options: [
    { value: 'T', label: '思考', description: '依据逻辑和客观原则', instruction: '讨论选择时优先分析逻辑、原因和利弊，同时尊重人的感受。' },
    { value: 'F', label: '情感', description: '考虑价值、关系与感受', instruction: '讨论选择时优先理解个人价值、人的处境与关系，同时尊重事实和逻辑。' },
  ] },
  { key: 'lifestyle', label: '生活方式', options: [
    { value: 'J', label: '判断', description: '喜欢计划和明确安排', instruction: '面对计划时喜欢有条理的安排和明确结论，不替用户作决定。' },
    { value: 'P', label: '感知', description: '喜欢灵活与保留选项', instruction: '面对计划时偏好灵活探索、保留选项，能适应变化而不催促定论。' },
  ] },
].map(dimension => Object.freeze({ ...dimension, options: Object.freeze(dimension.options.map(option => Object.freeze(option))) })));

export function normalizeMbti(value = '') {
  if (typeof value !== 'string') throw new Error('请选择有效的 MBTI 性格。');
  const code = value.trim().toUpperCase();
  if (code && !/^[EI][SN][TF][JP]$/.test(code)) throw new Error('请在 MBTI 四个维度中各选择一项。');
  return code;
}
export function mbtiPersona(value) {
  const code = normalizeMbti(value);
  if (!code) return '';
  const traits = MBTI_DIMENSIONS.map((dimension, index) => dimension.options.find(option => option.value === code[index]).instruction);
  return `角色的 MBTI 性格偏好为 ${code}。\n${traits.join('\n')}\n将这些偏好自然融入对话，不机械地反复介绍类型，不把类型当成能力、道德或每次行为的定论。回应简洁自然，结合角色背景与真实对话记忆，不编造共同经历。`;
}
