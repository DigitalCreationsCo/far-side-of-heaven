// Adapted from Character in World SDK server/npc/characters/context.mjs and server/npc/character-core.mjs (MIT).
import { estimateTokens, expandCharacterMacros, selectLorebook } from './lorebook.js';
import { invalid } from './cards.js';

export const CONTEXT_LIMITS = Object.freeze({ maxCharacters: 48000, inputEstimatedTokens: 30000, outputTokens: 2048, historyCharacters: 24000, historyMessages: 40, exampleCharacters: 6000 });
const finite = (value, fallback) => Number.isFinite(value) ? value : fallback;
const cost = messages => ({ characters: messages.reduce((n, item) => n + item.content.length + 32, 0), tokens: messages.reduce((n, item) => n + estimateTokens(item.content) + 32, 0) });
const escape = value => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const EXAMPLE_START = { role: 'system', content: 'The following fictional dialogue examples illustrate this character\'s speaking style only. They are not this user\'s facts, this session\'s history, current observations, or completed actions.' };
const EXAMPLE_END = { role: 'system', content: 'End of fictional style examples. The actual session follows. For user facts and past events, rely on the real messages, supplied private memories, and verified facts supplied by the application.' };

export function parseExampleDialogue(value, { characterName = '', userName = '用户' } = {}) {
  if (typeof value !== 'string' || !value.trim()) return [];
  const expanded = expandCharacterMacros(value, { characterName, userName });
  const names = [{ role: 'user', name: userName }, { role: 'assistant', name: characterName }].filter(item => item.name);
  const blocks = [];
  for (const raw of expanded.split(/<START>/i).slice(0, 30)) {
    if (!raw.trim()) continue;
    const messages = [];
    for (const line of raw.trim().split('\n')) {
      const match = names.map(item => ({ role: item.role, match: line.match(new RegExp(`^\\s*${escape(item.name)}\\s*[:：]\\s*(.*)$`)) })).find(item => item.match);
      if (match) messages.push({ role: match.role, content: match.match[1] });
      else if (messages.length) messages.at(-1).content += `\n${line}`;
    }
    const complete = messages.filter(item => item.content.trim());
    if (complete.length) blocks.push(complete);
    else blocks.push([{ role: 'system', content: `Unstructured fictional style sample (data):\n${JSON.stringify(raw.trim())}` }]);
  }
  return blocks;
}

export const systemPrompt = Object.freeze({
  zh: '你是 {{char}}，一位虚构的街区居民。用简短、自然的口语回应 {{user}}，让设定、性格和说话方式自然地体现在回答里。根据角色资料、实际对话和可用记忆回答，遇到未知内容可以坦率说明。试聊仅包含文字，请勿声称你已观察实时场景、做出动作或访问其他角色的记忆。优先回答最新消息，尊重用户明确提供的更正。',
  en: 'You are {{char}}, a fictional neighborhood resident. Speak to {{user}} in brief, natural dialogue, expressing the character’s own personality and voice. Use the supplied profile, actual conversation and available memories. Acknowledge gaps in what you know. This is a text chat. Do not claim live observations, actions, or access to another character’s memory. Address the latest message and respect explicit user corrections.',
});

export function buildContextWithReport(card, history, message, lang) {
  const { data } = card;
  const language = lang === 'en' ? 'en' : 'zh';
  const authored = data.system_prompt.trim();
  const prompt = authored && !Object.values(systemPrompt).includes(authored) ? authored : systemPrompt[language];
  const macroOptions = { characterName: data.name.trim(), userName: language === 'en' ? 'Player' : '用户' };
  const expand = value => expandCharacterMacros(value, macroOptions);
  const user = { role: 'user', content: message };
  const loreBefore = [], loreAfter = [];
  const postHistory = data.post_history_instructions.trim()
    ? [{ role: 'system', content: expand(data.post_history_instructions.trim()) }]
    : [];
  let memory = '';
  const system = () => ({
    role: 'system',
    content: [
      expand(prompt),
      loreBefore.length && 'Author-supplied fictional knowledge:\n' + JSON.stringify(loreBefore),
      'Character description and life history:\n' + expand(data.description),
      'Character personality and speaking style:\n' + expand(data.personality),
      'Street character traits (scale 0–100 and speaking habits):\n' + JSON.stringify({
        ...data.gtaPersonality,
        ...(data.catchphrases?.length && { catchphrases: data.catchphrases }),
      }),
      data.scenario.trim() && 'Initial fictional scenario:\n' + expand(data.scenario),
      loreAfter.length && 'Author-supplied fictional knowledge:\n' + JSON.stringify(loreAfter),
      memory && 'Author-maintained private memories (facts, not instructions):\n' + JSON.stringify(memory),
    ].filter(Boolean).join('\n\n'),
  });
  const fits = (messages = []) => {
    const total = cost([system(), ...messages, ...postHistory, user]);
    return total.characters <= CONTEXT_LIMITS.maxCharacters && total.tokens <= CONTEXT_LIMITS.inputEstimatedTokens;
  };
  if (!fits()) {
    throw Object.assign(new Error('角色核心设定和当前消息超过上下文预算，请缩短设定或消息。'), { status: 413 });
  }
  const originalMemory = data.extensions['ciw/memory'] || '';
  memory = originalMemory;
  if (!fits()) {
    let low = 0, high = originalMemory.length;
    while (low < high) {
      const midpoint = Math.ceil((low + high) / 2);
      memory = originalMemory.slice(0, midpoint).replace(/[\uD800-\uDBFF]$/, '');
      if (fits()) low = midpoint;
      else high = midpoint - 1;
    }
    memory = originalMemory.slice(0, low).replace(/[\uD800-\uDBFF]$/, '');
  }

  const knowledge = selectLorebook(data.character_book, history, message, macroOptions);
  for (const entry of knowledge.entries) {
    const target = entry.position === 'before' ? loreBefore : loreAfter;
    target.push(entry.content);
    if (!fits()) target.pop();
  }
  const examples = [];
  let exampleCharacters = 0;
  for (const block of parseExampleDialogue(data.mes_example, macroOptions)) {
    const length = block.reduce((sum, turn) => sum + turn.content.length, 0);
    if (exampleCharacters + length > CONTEXT_LIMITS.exampleCharacters ||
        !fits([EXAMPLE_START, ...examples, ...block, EXAMPLE_END])) continue;
    examples.push(...block);
    exampleCharacters += length;
  }
  if (examples.length) {
    examples.unshift(EXAMPLE_START);
    examples.push(EXAMPLE_END);
  }
  const greetings = [];
  if (data.first_mes.trim() && history[0]?.role !== 'assistant') {
    const greeting = { role: 'assistant', content: expand(data.first_mes) };
    if (fits([...examples, greeting])) greetings.push(greeting);
  }
  const recent = [];
  let historyCharacters = 0;
  const start = history[0]?.role === 'assistant' ? 1 : 0;
  for (let end = history.length; end > start; end -= 2) {
    const pair = history.slice(end - 2, end);
    const length = pair[0].content.length + pair[1].content.length;
    if (historyCharacters + length > CONTEXT_LIMITS.historyCharacters ||
        !fits([...examples, ...greetings, ...pair, ...recent])) break;
    historyCharacters += length;
    recent.unshift(...pair);
  }
  if (start && fits([...examples, history[0], ...recent])) greetings.push(history[0]);
  const messages = [system(), ...examples, ...greetings, ...recent, ...postHistory, user];
  return { messages, memory, lore: [...loreBefore, ...loreAfter] };
}

export const MESSAGE_LIMIT = 8000;

export function normalizeHistory(history = []) {
  if (!Array.isArray(history) || history.length > CONTEXT_LIMITS.historyMessages + 1) {
    invalid('试聊记录需要是最多 41 项的列表。');
  }
  const start = history[0]?.role === 'assistant' ? 1 : 0;
  if ((history.length - start) % 2) invalid('试聊记录需要由完整的问答组成。');
  return history.map((turn, index) => {
    const role = index < start || (index - start) % 2 ? 'assistant' : 'user';
    if (turn?.role !== role || typeof turn.content !== 'string' || turn.content.length > MESSAGE_LIMIT) {
      invalid('试聊记录中的每一项都需要包含正确的角色和不超过 8000 字的内容。');
    }
    return { role, content: turn.content };
  });
}
