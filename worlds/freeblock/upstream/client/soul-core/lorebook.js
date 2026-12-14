// Adapted from Character in World SDK server/npc/characters/lorebook.mjs (MIT).
// A deliberately small, deterministic CCv2/CCv3 lorebook interpreter.
// Entries are author-supplied knowledge, not executed code or observed events.
export function expandCharacterMacros(value, { characterName = '', userName = '用户' } = {}) {
  return String(value || '').replace(/\{\{char\}\}/gi, () => characterName).replace(/\{\{user\}\}/gi, () => userName);
}

// The global model-window guard uses a conservative upper bound in UTF-8 bytes.
export const estimateTokens = value => new TextEncoder().encode(String(value || '')).length;

// For the author's lorebook allowance use SillyTavern's tokenizer fallback
// (3.35 UTF-8 bytes per token). Budget the escaped text the model receives,
// reserving one token for each of its surrounding JSON string quotes.
function estimateLoreTokens(content) {
  const escapedBytes = estimateTokens(JSON.stringify(content)) - 2;
  return Math.ceil(escapedBytes / 3.35) + 2;
}
const finite = (value, fallback) => Number.isFinite(value) ? value : fallback;
const regexKey = value => /^\/.*\/[a-z]*$/i.test(value);

export function selectLorebook(book, history, message, options = {}) {
  const { characterName = '', userName = '用户', maxCharacters = 4000 } = options;
  const max = Math.max(0, Math.floor(maxCharacters));
  if (!book || !Array.isArray(book.entries)) return { before: [], after: [], entries: [], selected: [], skipped: [], characters: 0, estimatedTokens: 0 };
  const scanDepth = Math.max(0, Math.min(40, Math.floor(finite(book.scan_depth, 4))));
  const source = [...history, { role: 'user', content: message }];
  const scan = scanDepth ? source.slice(-scanDepth).map(item => String(item.content || '')).join('\n') : '';
  const tokenBudget = Math.max(0, Math.min(12000, Math.floor(finite(book.token_budget, 2048))));
  const candidates = [], skipped = [];
  for (const [index, entry] of book.entries.slice(0, 1000).entries()) {
    const id = entry?.id ?? index;
    if (!entry || entry.enabled === false || typeof entry.content !== 'string' || !entry.content.trim()) continue;
    const keys = Array.isArray(entry.keys) ? entry.keys.filter(key => typeof key === 'string' && key.length > 0 && key.length <= 500) : [];
    const secondary = Array.isArray(entry.secondary_keys) ? entry.secondary_keys.filter(key => typeof key === 'string' && key.length > 0 && key.length <= 500) : [];
    const searchable = entry.case_sensitive ? scan : scan.toLowerCase();
    const matches = key => !regexKey(key) && searchable.includes(entry.case_sensitive ? key : key.toLowerCase());
    if (!entry.constant && (!scanDepth || !keys.some(matches) || (entry.selective && secondary.length > 0 && !secondary.some(matches)))) continue;
    const content = expandCharacterMacros(entry.content, { characterName, userName });
    candidates.push({ id, index, content, constant: Boolean(entry.constant), priority: finite(entry.priority, 0), order: finite(entry.insertion_order, index), position: entry.position === 'before_char' ? 'before' : 'after' });
  }
  // First choose which complete entries fit; then restore their insertion order.
  candidates.sort((a, b) => Number(b.constant) - Number(a.constant) || b.priority - a.priority || a.order - b.order || a.index - b.index);
  const selected = [];
  let characters = 0, tokens = 0;
  for (const entry of candidates) {
    const size = entry.content.length + 2, estimated = estimateLoreTokens(entry.content);
    if (characters + size > max || tokens + estimated > tokenBudget) { skipped.push({ id: entry.id, reason: 'budget' }); continue; }
    selected.push(entry); characters += size; tokens += estimated;
  }
  selected.sort((a, b) => a.order - b.order || a.index - b.index);
  return {
    before: selected.filter(item => item.position === 'before').map(item => item.content),
    after: selected.filter(item => item.position === 'after').map(item => item.content),
    entries: selected, selected: selected.map(({ id }) => id), skipped, characters, estimatedTokens: tokens,
  };
}
