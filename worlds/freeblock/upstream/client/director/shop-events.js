const beats = [1.5, 3, 4.5];
const windowRadius = 0.3;
const actions = new Set(['rhythm', 'track']);
const sources = new Set(['laundromat_drum', 'antique_clock']);
const targets = new Set(['arcade_coin', 'bar_music']);

function validate(stories) {
  const ids = new Set(),
    triggers = new Set();
  for (const s of stories) {
    if (
      !/^[a-z][a-z0-9_-]*$/.test(s.id ?? '') ||
      ids.has(s.id) ||
      triggers.has(s.from) ||
      !sources.has(s.from) ||
      !targets.has(s.to) ||
      !actions.has(s.action) ||
      (s.action === 'track') !== (s.to === 'bar_music') ||
      !Number.isFinite(s.delay) ||
      s.delay < 0 ||
      s.delay > 20
    )
      throw Error('Invalid shop story ' + s.id);
    for (const label of [s.pending, s.found, s.lead, s.use, s.done])
      if (!['en', 'zh'].every((l) => typeof label?.[l] === 'string' && label[l].trim()))
        throw Error('Missing story text ' + s.id);
    if (
      s.action === 'track' &&
      (!Array.isArray(s.notes) ||
        !s.notes.length ||
        s.notes.length > 32 ||
        !s.notes.every((n) => Number.isFinite(n) && n >= 55 && n <= 1760))
    )
      throw Error('Invalid track');
    ids.add(s.id);
    triggers.add(s.from);
  }
}

// One instance per compiled town. The adapter filters receipts against loaded rooms and geometry.
export function createShopEvents(stories, resolveTarget, emit) {
  validate(stories);
  const completed = new Set(),
    log = [],
    hits = new Set();
  let stage = 'idle',
    story,
    source,
    target,
    elapsed = 0,
    time = 0,
    message,
    until = 0;
  function send(type) {
    const event = { type, id: story.id, target, time, score: hits.size };
    log.push(event);
    if (log.length > 64) log.shift();
    emit({ ...event, story });
  }
  function announce(label) {
    message = label;
    until = time + 3.5;
  }
  function complete(type) {
    completed.add(story.id);
    stage = 'idle';
    announce(story.done);
    send(type);
    source = target;
    story = target = undefined;
  }
  function acquire() {
    stage = 'carrying';
    elapsed = 0;
    announce(story.found);
    send('guide');
  }
  function accept(receipt) {
    if (!receipt?.slotId) return;
    if (stage === 'idle') {
      const next = stories.find((s) => s.from === receipt.type && !completed.has(s.id));
      if (!next) return;
      const destination = resolveTarget(next.to, receipt.slotId);
      if (!destination) return;
      source = receipt.slotId;
      story = next;
      target = destination;
      stage = 'waiting';
      elapsed = 0;
      hits.clear();
      send('started');
      if (!story.delay) acquire();
    } else if (stage === 'carrying' && receipt.slotId === target && receipt.type === story.to) {
      if (story.action === 'track') {
        if (receipt.active) complete('track');
        return;
      }
      stage = 'playing';
      elapsed = 0;
      hits.clear();
      send('playing');
    }
  }
  function interrupt() {
    if (stage !== 'playing') return;
    stage = 'carrying';
    elapsed = 0;
    send('interrupted');
  }
  function step(dt) {
    if (!Number.isFinite(dt) || dt < 0) throw Error('Invalid simulation time');
    time += dt;
    elapsed += dt;
    if (stage === 'waiting' && elapsed >= story.delay) acquire();
    if (stage !== 'playing') return;
    for (const beat of beats) if (elapsed - dt < beat && elapsed >= beat) send('flash');
    if (elapsed >= 5) {
      if (hits.size >= 2) complete('won');
      else {
        stage = 'carrying';
        send('miss');
        announce({ en: 'Try again · Your token is safe', zh: '没跟上节拍，游戏币还在，按 F 再试' });
      }
    }
  }
  function hit() {
    if (stage !== 'playing') return false;
    const i = beats.findIndex((b) => Math.abs(elapsed - b) <= windowRadius + 1e-8);
    if (i >= 0 && !hits.has(i)) {
      hits.add(i);
      send('hit');
    }
    return true;
  }
  function prompt(lang, atTarget) {
    if (stage === 'playing') {
      const lit = beats.some((b) => Math.abs(elapsed - b) <= windowRadius);
      return (lit ? '◆  F  ◆' : lang === 'zh' ? '等屏幕闪亮时按 F' : 'Tap F on the flash') + '   ' + hits.size + ' / 3';
    }
    if (stage === 'waiting') return story.pending[lang];
    if (stage === 'carrying' && atTarget && message === story.found) return story.use[lang];
    if (until > time) return message[lang];
    if (stage === 'carrying') return (atTarget ? story.use : story.found)[lang];
    return '';
  }
  return {
    accept,
    step,
    hit,
    interrupt,
    prompt,
    get source() {
      return source;
    },
    get announcing() {
      return stage === 'waiting' || until > time;
    },
    get playing() {
      return stage === 'playing';
    },
    get target() {
      return stage === 'carrying' || stage === 'playing' ? target : null;
    },
    snapshot: () => ({
      stage,
      elapsed,
      target,
      score: hits.size,
      completed: [...completed],
      log: log.map((e) => ({ ...e })),
    }),
  };
}
