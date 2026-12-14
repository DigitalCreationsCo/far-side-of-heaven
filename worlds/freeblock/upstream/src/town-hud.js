const COPY = {
  en: {
    play: 'Play Town',
    bench: 'Workbench',
    sun: 'Sunny',
    rain: 'Rainy night',
    snow: 'Snowstorm',
    weather: 'Change weather',
    godView: 'God View',
    rush: '30s Rush',
    report: 'Tabloid',
    reset: 'Reset street',
    sfx: 'Sound effects',
    skillsLabel: 'Chaos skills',
    skills: {
      snatch_coffee: '1 Snatch',
      shove_chaos: '2 Shove',
      scare_crowd: '3 Scare',
    },
    score: (snatch, cars, crowd, total) => `Snatch ${snatch} · Cars ${cars} · Crowd ${crowd}/${total}`,
    goals: [
      'Chain 2+ coffee snatch relays',
      'Scare or block traffic into braking',
      'Pull 6+ locals into street chaos',
    ],
    news: 'Street news',
    kicker: 'FreeBlock Street Tabloid',
    statSnatch: 'Snatches',
    statCars: 'Cars Halted',
    statCrowd: 'Locals Pulled',
    replay: 'Play Again',
    keepPlaying: 'Keep Playing',
    walkHints: [['1-3', 'Pick skill & click citizen'], ['V', 'God View'], ['E', 'Board car']],
    driveHints: [['WASD', 'Drive'], ['Space', 'Brake'], ['H', 'Honk'], ['V', 'God View'], ['E', 'Exit']],
    godHints: [['WASD', 'Pan camera'], ['', 'Click citizen to cast'], ['V', 'Street View']],
  },
  zh: {
    play: 'Play 小镇',
    bench: '工作台',
    sun: '晴天',
    rain: '雨夜',
    snow: '暴雪',
    weather: '切换天气',
    godView: '上帝视角',
    rush: '30秒冲榜',
    report: '看战报',
    reset: '复原街区',
    sfx: '音效开关',
    skillsLabel: '混乱连招',
    skills: {
      snatch_coffee: '1 抢 / 截胡',
      shove_chaos: '2 推搡拱火',
      scare_crowd: '3 惊吓乱窜',
    },
    score: (snatch, cars, crowd, total) => `截胡 ${snatch} · 逼停 ${cars} · 卷入 ${crowd}/${total}`,
    goals: [
      '引发至少 2 次抢咖啡接力截胡',
      '惊吓或堵路逼停街车触发急刹',
      '把至少 6 名市民卷入街头大乱斗',
    ],
    news: '街区八卦快报',
    kicker: 'FreeBlock 街区头条战报',
    statSnatch: '抢杯截胡',
    statCars: '逼停街车',
    statCrowd: '卷入市民',
    replay: '再来一局',
    keepPlaying: '继续沙盒',
    walkHints: [['1-3', '选招直接点市民'], ['V', '上帝视角'], ['E', '上车']],
    driveHints: [['WASD', '驾驶'], ['Space', '刹车'], ['H', '鸣笛'], ['V', '俯视'], ['E', '下车']],
    godHints: [['WASD', '移动镜头'], ['', '点市民发招'], ['V', '回地面']],
  },
};

const WEATHER_ICONS = { sun: 'sun', rain: 'rain', snow: 'snow' };

function write(node, text) {
  if (node && node.textContent !== text) node.textContent = text;
}

function attribute(node, name, value) {
  if (node && node.getAttribute(name) !== value) node.setAttribute(name, value);
}

function hintNodes(items) {
  return items.map(([key, description]) => {
    const item = document.createElement('span');
    if (key) {
      const kbd = document.createElement('kbd');
      kbd.textContent = key;
      item.append(kbd, ' ');
    }
    item.append(description);
    return item;
  });
}

function installToolbarRovingFallback(bar, items) {
  if (!bar || !items.length || ('focusGroup' in HTMLElement.prototype)) return;
  items.forEach((btn, idx) => {
    btn.tabIndex = idx === 0 ? 0 : -1;
  });
  bar.addEventListener('focusin', ({ target }) => {
    if (items.includes(target)) {
      items.forEach(btn => {
        btn.tabIndex = btn === target ? 0 : -1;
      });
    }
  });
  bar.addEventListener('keydown', e => {
    const current = items.indexOf(document.activeElement);
    if (current < 0) return;
    const rtl = getComputedStyle(bar).direction === 'rtl';
    let next = -1;
    if (e.key === 'ArrowRight') next = (current + (rtl ? -1 : 1) + items.length) % items.length;
    else if (e.key === 'ArrowLeft') next = (current + (rtl ? 1 : -1) + items.length) % items.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = items.length - 1;
    if (next >= 0) {
      e.preventDefault();
      items[next].focus();
    }
  });
}

export function createTownHud({
  onMode,
  onSkill,
  onToggleView,
  onWeather,
  onFold,
  onRush,
  onOpenReport,
  onReplay,
  onContinue,
  onReset,
  onToggleSfx,
}) {
  const byId = id => document.getElementById(id);
  const play = document.querySelector('[data-mode-btn="play"]');
  const bench = byId('town-bench');
  const topActions = byId('town-top-actions');
  const weather = byId('town-weather');
  const weatherIcon = weather.querySelector('re-icon');
  const weatherLabel = byId('town-weather-label');
  const viewBtn = byId('town-view');
  const viewLabel = byId('town-view-label');
  const rushBtn = byId('town-rush');
  const rushLabel = byId('town-rush-label');
  const reportBtn = byId('town-report');
  const reportLabel = byId('town-report-label');
  const resetBtn = byId('town-reset');
  const sfxBtn = byId('town-sfx');
  const sfxIcon = sfxBtn.querySelector('re-icon');

  const hud = byId('town-hud');
  const challengeToggle = byId('town-challenges');
  const scoreLine = byId('town-score-line');
  const challengeProgress = byId('town-challenges-progress');
  const challengeList = byId('town-challenge-list');
  const challengeRows = [...challengeList.children];
  const news = byId('town-news');
  const newsRows = [...news.children];

  const skillbar = byId('town-skillbar');
  const skillButtons = [...skillbar.querySelectorAll('[data-town-skill]')];
  const hint = byId('town-hint');

  const tabloidBackdrop = byId('town-tabloid');
  const toastEl = byId('toast');
  const tabloidKicker = byId('town-tabloid-kicker');
  const tabloidGrade = byId('town-tabloid-grade');
  const tabloidHeadline = byId('town-tabloid-headline');
  const tabloidSummary = byId('town-tabloid-summary');
  const statSnatchLabel = byId('town-stat-snatch-label');
  const statSnatch = byId('town-stat-snatch');
  const statCarsLabel = byId('town-stat-cars-label');
  const statCars = byId('town-stat-cars');
  const statCrowdLabel = byId('town-stat-crowd-label');
  const statCrowd = byId('town-stat-crowd');
  const replayBtn = byId('town-replay-btn');
  const continueBtn = byId('town-continue-btn');

  let hintKey = '';

  installToolbarRovingFallback(skillbar, skillButtons);

  bench.addEventListener('click', () => onMode('walk'));
  weather.addEventListener('click', onWeather);
  viewBtn.addEventListener('click', onToggleView);
  rushBtn.addEventListener('click', onRush);
  reportBtn.addEventListener('click', onOpenReport);
  resetBtn.addEventListener('click', onReset);
  sfxBtn.addEventListener('click', onToggleSfx);
  challengeToggle.addEventListener('click', onFold);

  for (const button of skillButtons) {
    button.addEventListener('click', () => onSkill(button.dataset.townSkill));
  }

  replayBtn.addEventListener('click', onReplay);
  continueBtn.addEventListener('click', onContinue);
  tabloidBackdrop.addEventListener('click', e => {
    if (e.target === tabloidBackdrop) onContinue();
  });
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !tabloidBackdrop.hidden) {
      e.preventDefault();
      onContinue();
    }
  });

  return function sync({
    mode,
    lang,
    weather: condition,
    activeSkill = 'snatch_coffee',
    cameraView = 'street',
    folded = false,
    driving = false,
    sfxMuted = false,
    snatchCount = 0,
    carsStopped = 0,
    involvedCount = 0,
    citizenCount = 10,
    rushActive = false,
    rushRemaining = 0,
    tabloid = null,
    history = [],
    challenges = [],
    clock = 0,
  }) {
    const inTown = mode === 'play';
    const copy = COPY[lang] || COPY.en;
    const completedCount = challenges.filter(Boolean).length;
    const totalCitizens = citizenCount || 10;

    bench.hidden = !inTown;
    topActions.hidden = !inTown;
    hud.hidden = !inTown;

    write(play, copy.play);
    write(bench, copy.bench);

    // Top-right action pills.
    attribute(weather, 'aria-label', copy.weather);
    attribute(weatherIcon, 'icon', WEATHER_ICONS[condition] || 'sun');
    write(weatherLabel, copy[condition] || copy.sun);

    attribute(viewBtn, 'aria-pressed', String(inTown && cameraView === 'god'));
    write(viewLabel, copy.godView);

    attribute(rushBtn, 'aria-pressed', String(Boolean(inTown && rushActive)));
    const secs = Math.max(0, Math.ceil(rushRemaining));
    write(rushLabel, rushActive ? `${copy.rush} · ${secs}s` : copy.rush);

    write(reportLabel, copy.report);
    attribute(resetBtn, 'aria-label', copy.reset);
    attribute(resetBtn, 'title', copy.reset);

    attribute(sfxBtn, 'aria-pressed', String(!sfxMuted));
    attribute(sfxBtn, 'aria-label', copy.sfx);
    attribute(sfxBtn, 'title', copy.sfx);
    attribute(sfxIcon, 'icon', sfxMuted ? 'volume-off' : 'volume');

    // Top-left collapsible live score & challenges.
    attribute(challengeToggle, 'aria-expanded', String(!folded));
    challengeList.hidden = Boolean(folded);
    write(scoreLine, copy.score(snatchCount, carsStopped, involvedCount, totalCitizens));
    write(challengeProgress, `${completedCount}/3`);

    challengeRows.forEach((row, index) => {
      const done = Boolean(challenges[index]);
      attribute(row, 'data-complete', String(done));
      attribute(row, 'aria-label', `${done ? '✓ ' : ''}${copy.goals[index]}`);
      write(row.lastElementChild, copy.goals[index]);
    });

    // Bottom 3-skill laser-pointer toolbar.
    attribute(skillbar, 'aria-label', copy.skillsLabel);
    for (const button of skillButtons) {
      const id = button.dataset.townSkill;
      attribute(button, 'aria-pressed', String(id === activeSkill));
      write(button.querySelector('[data-skill-label]'), copy.skills[id] || id);
    }

    // Context-aware single-line shortcut bar.
    const viewKind = cameraView === 'god' ? 'god' : driving ? 'drive' : 'walk';
    const nextHint = `${lang}:${viewKind}`;
    if (hintKey !== nextHint) {
      hintKey = nextHint;
      const items = viewKind === 'god'
        ? copy.godHints
        : viewKind === 'drive'
          ? copy.driveHints
          : copy.walkHints;
      hint.replaceChildren(...hintNodes(items));
    }

    // Floating auto-fading street gossip news (top-right).
    const visibleNews = inTown ? history.filter(item => clock - item.time <= 7.5).slice(0, 2) : [];
    news.hidden = visibleNews.length === 0;
    attribute(news, 'aria-label', copy.news);
    newsRows.forEach((row, index) => {
      const item = visibleNews[index];
      row.hidden = !item;
      row.style.opacity = item ? String(Math.min(1, 7.5 - (clock - item.time))) : '';
      write(row, item ? (item[lang] || item.en) : '');
    });

    // FreeBlock Street Tabloid modal card.
    const showTabloid = Boolean(inTown && tabloid);
    tabloidBackdrop.hidden = !showTabloid;
    if (showTabloid) {
      if (toastEl) toastEl.hidden = true;
      write(tabloidKicker, copy.kicker);
      write(tabloidGrade, tabloid.grade || 'C');
      write(tabloidHeadline, tabloid.headline?.[lang] || tabloid.headline?.en || '');
      write(tabloidSummary, tabloid.summary?.[lang] || tabloid.summary?.en || '');
      write(statSnatchLabel, copy.statSnatch);
      write(statSnatch, String(tabloid.snatchCount ?? 0));
      write(statCarsLabel, copy.statCars);
      write(statCars, String(tabloid.carsStopped ?? 0));
      write(statCrowdLabel, copy.statCrowd);
      write(statCrowd, `${tabloid.involvedCount ?? 0}/${tabloid.totalCitizens ?? totalCitizens}`);
      write(replayBtn, copy.replay);
      write(continueBtn, copy.keepPlaying);
    }
  };
}
