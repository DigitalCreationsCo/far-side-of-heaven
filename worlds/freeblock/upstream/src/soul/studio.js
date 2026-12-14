import { createStage } from './workbench-stage.js';
import { renderPanels } from './workbench-panels.js';
import { icon } from './workbench-icons.js';
import { label, explain } from './workbench-language.js';
import catalog from './catalog.json';
import markup from './index.html';
import { importCard, publicCard, backup, preview, systemPrompt } from '../../client/soul-core/index.js';
import { examples } from './examples.js';

document.querySelector('link[rel="stylesheet"]').href = './soul/studio.css';
document.body.innerHTML = markup;
const $ = id => document.getElementById(id);
const tabs = ['persona', 'memory', 'prompt'];
const roots = {};
const lifetime = new AbortController();
const params = new URLSearchParams(location.search);
let lang = (params.get('lang') || localStorage.getItem('freeblock.soul.language')) === 'en' ? 'en' : 'zh';
let draft, stage, stageBusy = true, stageFailed = false;
const defaults = { systemPrompt };
let renderVersion = 0, sending, provider, saveError;
const endpoint = '/api/studio/try-chat';
const history = [];
const tr = key => label(key, lang);

async function api(url, options = {}) {
  const response = await fetch(url, { signal: lifetime.signal, ...options });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error), { status: response.status });
  return result;
}
function notice(error, fallback) {
  $('notice').hidden = !error;
  $('notice').textContent = error ? explain(error, lang, fallback) : '';
}

function status() {
  $('save-state').textContent = stageBusy ? tr('loading') : tr(saveError || 'saved');
  $('save-character').disabled = !draft || stageBusy || stageFailed;
  $('export').disabled = !draft;
  $('chat-source').textContent = provider || tr('offline');
  $('send').disabled = !provider || !!sending || !$('chat-input').value.trim() || !report();
  $('send').textContent = tr(sending ? 'working' : 'send');
  $('chat-input').readOnly = !!sending;
  $('editors').inert = !!sending;
  $('stage').setAttribute('aria-busy', String(stageBusy));
}

function showTab(next, focus = false) {
  for (const id of tabs) {
    const active = id === next;
    const button = $('tab-' + id);
    button.setAttribute('aria-selected', String(active));
    button.tabIndex = active ? 0 : -1;
    roots[id].hidden = !active;
  }
  $('editors').scrollTop = 0;
  if (focus) $('tab-' + next).focus();
}

function setMode(chat) {
  $('chat-view').hidden = !chat;
  $('stage').hidden = $('display-tools').hidden = chat;
  $('mode-chat').setAttribute('aria-pressed', String(chat));
  $('mode-preview').setAttribute('aria-pressed', String(!chat));
  $('chat-view').closest('.preview').classList.toggle('chatting', chat);
  if (chat) { report(); $('chat-input').focus(); }
}

function showName() {
  $('chat-name').textContent = draft?.card.data.name ?? '';
}

function panels() {
  if (!draft) return;
  renderPanels({ roots, draft, catalog, lang, systemPrompt: defaults.systemPrompt, onChange: async change => {
    notice(); showName();
    select.selectedOptions[0].textContent = draft.card.data.name || tr('untitled');
    save(); report(); status();
    if (change.body) await showBody();
  } });
}

function localize() {
  document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
  document.title = tr('title');
  for (const el of document.querySelectorAll('[data-text]')) el.textContent = tr(el.dataset.text);
  for (const el of document.querySelectorAll('[data-icon]')) {
    el.querySelector(':scope > .icon-box')?.remove();
    el.prepend(icon(el.dataset.icon));
  }
  for (const el of document.querySelectorAll('[data-label]')) el.setAttribute('aria-label', tr(el.dataset.label));
  $('chat-input').placeholder = tr('message');
  for (const [id, keys, initial] of [['camera',['front','angle','side','full'],'full'],['light',['studio','day','night'],'studio'],['tone',['aces','agx'],'aces']]) {
    const current = $(id).value || initial;
    $(id).replaceChildren(...keys.map(key => new Option(tr(key), key)));
    $(id).value = current;
  }
  for (const id of ['en','zh']) $(id).setAttribute('aria-pressed', String(id === lang));
  report();
  showName(); panels(); status();
}

async function showBody() {
  const version = ++renderVersion;
  stageBusy = true;
  stageFailed = false;
  status();
  try { await stage.setBody(draft.body); }
  catch (error) {
    if (version !== renderVersion) return;
    stageFailed = true;
    notice(error, 'assetError');
    throw error;
  } finally {
    if (version === renderVersion) { stageBusy = false; status(); }
  }
}

function resetChat() {
  sending?.abort();
  sending = null;
  history.length = 0;

  $('messages').replaceChildren();
  $('chat-input').value = '';
  $('chat-source').textContent = '';
}

async function openDraft(definition) {
  draft = definition;
  resetChat();
  history.push(...(draft.history || []));
  for (const turn of history) message(turn.role, turn.content);
  notice();
  showTab('persona');
  setMode(false);
  showName(); panels();
  await showBody();
  if (definition.legacy && definition === draft) notice({label:"legacy"});
}

function message(role, text) {
  const item = document.createElement('p');
  item.className = role;
  item.textContent = text;
  $('messages').append(item);
  $('messages').scrollTop = $('messages').scrollHeight;
  return item;
}

function dispose() {
  lifetime.abort();
  sending?.abort();
  stage?.dispose();
}

for (const [index, id] of tabs.entries()) {
  const button = document.createElement('button');
  button.id = 'tab-' + id;
  button.dataset.text = id;
  button.setAttribute('role', 'tab');
  button.setAttribute('aria-controls', 'panel-' + id);
  button.onclick = () => showTab(id);
  button.onkeydown = event => {
    const next = { ArrowRight: (index + 1) % tabs.length, ArrowLeft: (index + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 }[event.key];
    if (next !== undefined) { event.preventDefault(); showTab(tabs[next], true); }
  };
  const root = document.createElement('section');
  root.id = 'panel-' + id;
  root.setAttribute('role', 'tabpanel');
  root.setAttribute('aria-labelledby', button.id);
  $('tabs').append(button);
  $('editors').append(root);
  roots[id] = root;
}

for (const id of ['en','zh']) $(id).onclick = () => {
  lang = id;
  localStorage.setItem('freeblock.soul.language', lang);
  params.set('lang', lang);
  window.history.replaceState(null, '', '?' + params + location.hash);
  translateExamples(); localize();
};
$('mode-chat').onclick = () => setMode(true);
$('mode-preview').onclick = () => setMode(false);
$('camera').onchange = () => stage?.camera($('camera').value);
$('light').onchange = $('tone').onchange = () => stage?.lighting($('light').value, $('tone').value);
function report() {
  if (!draft || $('chat-view').hidden) return false;
  try {
    const result = preview(draft.card, history, $('chat-input').value, lang);
    $('lore').textContent = result.lore.join('\n') || tr('none');
    $('memory').textContent = result.memory || tr('none');
    $('payload').textContent = JSON.stringify(result.messages, null, 2);
    return true;
  } catch (error) {
    $('lore').textContent = !draft.card.data.name.trim() ? tr('nameRequired') : explain(error,lang,'badInput');
    $('memory').textContent = $('payload').textContent = '';
    return false;
  }
}
$('chat-input').oninput = () => { notice(); report(); status(); };
$('clear').onclick = () => { resetChat(); save(); report(); status(); };
$('compose').onsubmit = async event => {
  event.preventDefault();
  if ($('send').disabled || !report()) return;
  const input = $('chat-input');
  const text = input.value.trim();
  const controller = sending = new AbortController();
  notice(); status();
  try {
    const { text: answer } = await api(endpoint, {
      method:'POST', headers:{'Content-Type':'application/json'}, signal:controller.signal,
      body:JSON.stringify({card:draft.card, history, message:text, lang}),
    });
    if (controller.signal.aborted) return;
    message('user',text); message('assistant',answer);
    history.push({role:'user',content:text},{role:'assistant',content:answer});
    if (history.length > 40) history.splice(0,history.length - 40);
    input.value = '';
    save();
  } catch (error) {
    if (!controller.signal.aborted) notice(error,'streamError');
  } finally {
    if (sending === controller) { sending = null; report(); status(); input.focus(); }
  }
};

function download(personal) {
  if (!draft.card.data.name.trim()) { showTab('persona'); notice({label:'nameRequired'}); return; }
  try {
    const data = personal ? backup(draft.card,history) : publicCard(draft.card);
    const file = new Blob([JSON.stringify(data)],{type:'application/json'});
    if (file.size > 1048576) return notice({label:'tooLarge'});
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = draft.card.data.name + (personal ? '.private.json' : '.json');
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href),1000);
  } catch (error) { notice(error,'badInput'); }
}
$('export').onclick = () => download(false);
$('backup').onclick = () => download(true);
$('import').onclick = () => $('file').click();
$('file').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  if (file.size > 1048576) return notice({label:'tooLarge'});
  try { add(importCard(await file.text())); }
  catch (error) { notice(error,'badInput'); }
};

const split = $('split');
function resizePreview(position) {
  const width = Math.min(72, Math.max(35, position));
  document.documentElement.style.setProperty('--split', width + '%');
  split.setAttribute('aria-valuenow', width);
}
resizePreview(56);
split.onpointerdown = event => split.setPointerCapture(event.pointerId);
split.onpointermove = event => {
  if (split.hasPointerCapture(event.pointerId)) resizePreview(event.clientX / window.innerWidth * 100);
};
split.onkeydown = event => {
  const step = { ArrowLeft: -2, ArrowRight: 2 }[event.key];
  if (step) { event.preventDefault(); resizePreview(Number(split.getAttribute('aria-valuenow')) + step); }
};

window.addEventListener('ciw-studio-dispose', dispose, { once: true });
window.addEventListener('pagehide', event => { if (!event.persisted) dispose(); });

$('notice').onclick = () => notice();
const select = $('characters');
const prefix = 'freeblock.soul.v1.';
const residents = examples(lang).map(({card}, i) => ({card, key:'sample-'+i, sample:lang}));
const versions = new Map();
const read = key => localStorage.getItem(prefix+key);
for (const key of Object.keys(localStorage).filter(k => k.startsWith(prefix+'custom-')).sort()) {
  residents.push({key:key.slice(prefix.length)});
}
for (const entry of residents) {
  const stored = read(entry.key);
  versions.set(entry.key, stored);
  if (stored) Object.assign(entry, JSON.parse(stored));
}
function save() {
  const {key,card,legacy,sample} = draft;
  draft.history = history.slice();
  try {
    if ((versions.get(key) ?? null) !== read(key)) { saveError = 'conflict'; return false; }
    const value = JSON.stringify({card,legacy,sample,history});
    localStorage.setItem(prefix+key,value);
    versions.set(key,value);
    localStorage.setItem(prefix+'active',key);
    saveError = '';
    return true;
  } catch { saveError = 'storage'; return false; }
}
function options() {
  select.replaceChildren(...residents.map(({card,key}) => new Option(card.data.name || tr('untitled'),key)));
  if (draft) select.value = draft.key;
}
function translateExamples() {
  for (const [i,entry] of residents.slice(0,4).entries()) {
    if (entry.sample === lang || entry.history?.length) continue;
    if (JSON.stringify(entry.card) === JSON.stringify(examples(entry.sample)[i].card)) {
      entry.card = examples(lang)[i].card;
      entry.sample = lang;
    }
  }
  options();
  if (draft) save();
}
function choose(entry) {
  if (draft && !save()) { select.value = draft.key; notice({label:saveError}); return; }
  select.value = entry.key;
  const id = entry.card.data.extensions['ciw/foundryCitizen']?.id;
  entry.body = typeof id === 'string' && Object.hasOwn(catalog.roster,id) ? catalog.roster[id] : catalog.roster.creator;
  openDraft(entry).catch(error => notice(error, 'assetError'));
  save(); status();
}
function add(entry) {
  residents.push({...entry,key:'custom-'+Date.now()+'-'+crypto.randomUUID()});
  options(); choose(residents.at(-1));
}
select.onchange = () => choose(residents.find(entry => entry.key === select.value));
$('new').onclick = () => add(examples(lang,true)[0]);
$('save-character').onclick = () => {
  if (!draft.card.data.name.trim()) { showTab('persona'); notice({label:'nameRequired'}); return; }
  if (!save()) return notice({label:saveError});
  params.set('soul','town'); params.set('lang',lang); params.set('view','play');
  sessionStorage.setItem('freeblock.visit', JSON.stringify({name:draft.card.data.name,traits:draft.card.data.gtaPersonality,
    id:draft.card.data.extensions['ciw/foundryCitizen']?.id, key:draft.key}));
  location.assign('?'+params+location.hash);
};
translateExamples();
localize();
stage = createStage($('stage'), catalog);
const returnKey = sessionStorage.getItem('freeblock.return-soul');
sessionStorage.removeItem('freeblock.return-soul');
choose(residents.find(entry => entry.key === (returnKey || read('active'))) || residents[0]);
if (document.querySelector('meta[name="freeblock-live-api"]')) {
  api(endpoint).then(config => {
    if (config.available) provider = config.provider || tr('online');
    status();
  }).catch(() => status());
}
