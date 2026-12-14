import { icon } from './workbench-icons.js';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function action(label, handler, { glyph, iconOnly = false, className = '' } = {}) {
  const button = node('button', `panel-action ${className}`.trim());
  button.type = 'button';
  if (glyph) button.append(icon(glyph));
  if (iconOnly) {
    button.setAttribute('aria-label', label);
    button.title = label;
  } else {
    button.append(label);
  }
  button.addEventListener('click', handler);
  return button;
}

function lineHeading(label, accessory) {
  const row = node('div', 'panel-heading');
  row.append(node('h2', '', label));
  if (accessory) row.append(accessory);
  return row;
}

function range(label, { value, min = -1, max = 1, step = 0.01, suffix = '', id }, onInput) {
  const field = node('label', 'panel-slider');
  const title = node('span', 'panel-slider-label', label);
  const output = node('output', 'panel-slider-value');
  const track = node('span', 'panel-track');
  const input = node('input');
  input.type = 'range';
  input.min = min;
  input.max = max;
  input.step = step;
  input.value = value;
  input.id = id;
  input.setAttribute('aria-label', label);
  output.htmlFor = id;
  track.style.setProperty('--attr-min', input.min);
  track.style.setProperty('--attr-max', input.max);

  function sync() {
    const label = Number(input.value).toFixed(Number.isInteger(step) ? 0 : 2) + suffix;
    output.value = label;
    input.setAttribute('aria-valuetext', label);
    track.style.setProperty('--control-value', input.value);
    input.style.setProperty('--control-value', input.value);
  }

  sync();
  input.addEventListener('input', () => {
    sync();
    onInput(Number(input.value));
  });
  track.append(input);
  field.append(title, output, track);
  return field;
}

function textField({ label, id, value, placeholder, rows, maxLength }, change) {
  const wrapper = node('label', 'panel-field');
  const input = node(rows ? 'textarea' : 'input', 'panel-input');
  if (!rows) input.type = 'text';
  if (rows) input.rows = rows;
  input.id = id;
  input.value = value || '';
  input.placeholder = placeholder;
  if (maxLength) input.maxLength = maxLength;
  input.addEventListener('input', () => change(input.value));
  wrapper.append(node('span', 'panel-field-label', label), input);
  return { wrapper, input };
}

function splitTerms(text, limit, maxLength = 1000) {
  return [...new Set(text.split(/[,，]/u).map(value => value.trim().slice(0, maxLength)).filter(Boolean))].slice(0, limit);
}

export function renderPanels({ roots, draft, catalog, lang, systemPrompt, onChange }) {
  const t = (en, zh) => lang === 'zh' ? zh : en;
  const { data } = draft.card;
  const edited = () => onChange({ body: false });
  function fillPersona() {
    const frame = node('div', 'panel-content');
    const fields = [
      ['name', 'profile-name', t('Name', '名字'), t('Character name', '角色名字'), 0, 80],
      ['description', 'profile-description', t('Background', '身份背景'), t('Who is this character?', '这个角色是谁？'), 4, 12000],
      ['personality', 'profile-personality', t('Personality & voice', '性格与说话方式'), t('How do they speak and act?', '角色平时怎样说话和做事？'), 4, 12000],
      ['first_mes', 'profile-greeting', t('Opening line', '开场白'), t('What do they say first?', '角色开口会说什么？'), 3, 12000],
      ['tags', 'profile-tags', t('Tags', '标签'), t('Separate tags with commas', '用逗号分隔标签'), 0],
    ];
    for (const [key, id, label, placeholder, rows, maxLength] of fields) {
      const value = key === 'tags' ? (data.tags || []).join(', ') : data[key];
      const { wrapper, input } = textField({ label, id, value, placeholder, rows, maxLength }, entered => {
        data[key] = key === 'tags' ? splitTerms(entered, 200) : entered;
        edited();
      });
      if (key === 'name') input.required = true;
      frame.append(wrapper);
    }
    if (data.gtaPersonality) {
      const traits = [['temper','Temper','脾气'], ['bravery','Bravery','勇敢'], ['curiosity','Curiosity','好奇'],
        ['friendliness','Friendliness','友善'], ['orderliness','Orderliness','守序']];
      for (const [key, en, zh] of traits) {
        frame.append(range(t(en, zh), { id: 'trait-' + key, value: data.gtaPersonality[key],
          min: 0, max: 100, step: 1 }, value => {
          data.gtaPersonality[key] = value;
          edited();
        }));
      }
    }
    roots.persona.replaceChildren(frame);
  }

  function fillMemory() {
    const frame = node('div', 'panel-content');
    const { wrapper } = textField({
      label: t('Private memory · excluded from sharing', '私人记忆 · 分享时不会带出'), id: 'character-memory', rows: 5, maxLength: 12000,
      value: data.extensions?.['ciw/memory'], placeholder: t('Facts this character should remember in every conversation', '每次对话都应记得的事实'),
    }, value => {
      (data.extensions ||= {})['ciw/memory'] = value;
      edited();
    });
    frame.append(wrapper);
    const knowledge = node('section', 'panel-section panel-section-lined');
    const list = node('div', 'panel-lore-list');
    const entries = () => data.character_book?.entries || [];
    const add = action(t('Add entry', '新增条目'), () => {
      data.character_book ||= {};
      const items = data.character_book.entries ||= [];
      const ids = new Set(items.map(item => item.id));
      let id = 1;
      while (ids.has(id)) id += 1;
      const entry = { id, keys: [], content: '', enabled: true, insertion_order: items.length };
      items.push(entry);
      appendEntry(entry).querySelector('input').focus();
      add.disabled = items.length >= 500;
      edited();
    });
    add.dataset.addLore = '';
    add.disabled = entries().length >= 500;
    knowledge.append(lineHeading(t('Knowledge', '关键词知识库'), add), list);

    function appendEntry(entry) {
      const wrapper = node('article', 'panel-lore');
      const number = list.childElementCount;
      const controls = node('div', 'panel-lore-actions');
      const enabled = node('label', 'panel-toggle', t('Enabled', '启用'));
      const check = node('input');
      check.type = 'checkbox';
      check.checked = entry.enabled !== false;
      check.addEventListener('change', () => { entry.enabled = check.checked; edited(); });
      enabled.prepend(check);
      const remove = action(t('Delete entry', '删除条目'), () => {
        const next = wrapper.nextElementSibling || wrapper.previousElementSibling;
        const item = entries().indexOf(entry);
        if (item >= 0) entries().splice(item, 1);
        wrapper.remove();
        add.disabled = false;
        (next?.querySelector('[data-lore-keys]') || add).focus();
        edited();
      }, { glyph: 'Trash', iconOnly: true, className: 'panel-delete' });
      controls.append(enabled, remove);
      const key = textField({
        label: t('Keywords', '关键词'), id: `lore-keys-${number}-${entry.id ?? ''}`,
        value: (entry.keys || []).join(', '), placeholder: t('Separate keywords with commas', '用逗号分隔关键词'),
      }, value => { entry.keys = splitTerms(value, 100); edited(); });
      key.input.dataset.loreKeys = '';
      const content = textField({
        label: t('Knowledge', '知识内容'), id: `lore-content-${number}-${entry.id ?? ''}`, rows: 3, maxLength: 24000,
        value: entry.content, placeholder: t('What should the character know when a keyword comes up?', '提到这些关键词时，角色应该知道什么？'),
      }, value => { entry.content = value; edited(); });
      content.input.dataset.loreContent = '';
      wrapper.append(key.wrapper, content.wrapper, controls);
      list.append(wrapper);
      return wrapper;
    }

    for (const entry of entries()) appendEntry(entry);
    frame.append(knowledge);
    roots.memory.replaceChildren(frame);
  }

  function fillPrompt() {
    const frame = node('div', 'panel-content');
    const template = systemPrompt[lang];
    const current = data.system_prompt || '';
    const display = !current.trim() || Object.values(systemPrompt).includes(current) ? template : current;
    const { wrapper, input } = textField({
      label: t('System prompt', '全局提示词'), id: 'system-prompt', rows: 12, maxLength: 24000, value: display,
      placeholder: t('A blank prompt uses the built-in instructions.', '留空时使用内置提示词。'),
    }, value => {
      data.system_prompt = value;
      edited();
    });
    const restore = action(t('Restore default template', '恢复默认模板'), () => {
      input.value = template;
      data.system_prompt = '';
      edited();
    }, { glyph: 'Reset' });
    restore.dataset.restorePrompt = '';
    const actions = node('div', 'panel-prompt-actions');
    actions.append(restore);
    frame.append(wrapper, actions);
    roots.prompt.replaceChildren(frame);
  }

  fillPersona();
  fillMemory();
  fillPrompt();
}
