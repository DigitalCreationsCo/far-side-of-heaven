// Offline FreeBlock Street Coffee Heist & Chain-Reaction Chaos Director.
const line = (en, zh) => ({ en, zh });

export const SKILLS = Object.freeze({
  snatch_coffee: Object.freeze({
    id: 'snatch_coffee',
    key: '1',
    en: 'Snatch / Intercept',
    zh: '抢 / 截胡',
  }),
  shove_chaos: Object.freeze({
    id: 'shove_chaos',
    key: '2',
    en: 'Shove & Instigate',
    zh: '推搡拱火',
  }),
  scare_crowd: Object.freeze({
    id: 'scare_crowd',
    key: '3',
    en: 'Scare Stampede',
    zh: '惊吓乱窜',
  }),
});

export const commands = SKILLS;

const LEGACY_SKILL_ALIASES = {
  snatch_coffee: 'snatch_coffee',
  steal_coffee: 'snatch_coffee',
  shove_chaos: 'shove_chaos',
  start_fight: 'shove_chaos',
  scare_crowd: 'scare_crowd',
  yell_fire: 'scare_crowd',
};

// Verified obstacle-free escape loop along both FreeBlock Street sidewalks.
const ESCAPE_WAYPOINTS = [
  { x: -5.4, z: -4.4 },
  { x: -5.4, z: -8.4 },
  { x: -5.4, z: -12.4 },
  { x: -5.4, z: -16.4 },
  { x: 5.4, z: -16.4 },
  { x: 5.4, z: -12.4 },
  { x: 5.4, z: -8.4 },
  { x: 5.4, z: -4.4 },
];

const DIALOGUE_BANK = {
  charge: [
    line('Is that a hot oat latte?! Mine!', '热燕麦拿铁？！归我了！'),
    line('Hand over the espresso!', '这杯浓缩我截胡了！'),
    line('Free caffeine spotted!', '发现野生热咖啡，冲！'),
  ],
  thiefTaunt: [
    line('Thanks for the latte—catch me!', '谢啦！热乎的归我咯！'),
    line('Best sip on FreeBlock, zero receipt!', '抢来的咖啡就是香，追不上吧！'),
    line('Relay leg secured! Coming through!', '接力棒到手！借过借过！'),
  ],
  victimRage: [
    line('HEY! That was my triple shot!', '站住！那是我的三倍美式！'),
    line('I waited twenty minutes for that cup!', '我排了二十分钟才买到的！'),
    line('Get back here, coffee bandit!', '别跑！把我的续命水还回来！'),
  ],
  spectator: [
    line('Another coffee heist! Film this!', '又有人当街截胡咖啡！快拍！'),
    line('Look at that footwork with a full cup!', '端着热咖啡还能跑这么快？！'),
    line('FreeBlock morning cardio is getting out of hand.', '本街晨练项目已经彻底失控了。'),
  ],
  shoveAttack: [
    line('Outta my way!', '挡什么路，边儿呆着去！'),
    line('Move it, sidewalk hog!', '看什么看，你也下场吧！'),
    line('Watch your elbows!', '挤什么挤，接招！'),
  ],
  shoveReact: [
    line('Did you just shove me?!', '你居然敢推我？！没完了！'),
    line('Oh, now you asked for it!', '好啊你拱火是吧，别走！'),
    line('My jacket! That does it!', '差点把我推马路上！拼了！'),
  ],
  scare: [
    line('WHOA! Scatter!!', '妈呀！快跑啊！！'),
    line('What was that?! Run!', '出大事了！抱头撤！！'),
    line('Incoming! Every commuter for themselves!', '吓死我了！各自逃命！'),
  ],
  brakeShout: [
    line('Watch the bumper, maniac!', '急刹差点贴脸上！看路啊！'),
    line('Use your brakes earlier!', '轮胎都磨冒烟了，吓死人！'),
  ],
};

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

function segmentClearance(from, to, point) {
  const vx = to.x - from.x;
  const vz = to.z - from.z;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-5) return distance(from, point);
  const t = clamp(((point.x - from.x) * vx + (point.z - from.z) * vz) / lenSq, 0, 1);
  return Math.hypot(from.x + vx * t - point.x, from.z + vz * t - point.z);
}

export function createGodDirector(citizens, hooks = {}) {
  const history = [];
  const challenges = [false, false, false];
  const chasers = new Set();
  const spectators = new Set();
  const involvedSet = new Set();
  const panicTimers = new Map();

  let clock = 0;
  let coffeeHolderId = null;
  let refillTimer = 0;
  let chaseActive = false;
  let lastSnatchAt = -Infinity;
  let pendingSnatch = null;
  let pendingShove = null;
  let brawlUntil = 0;
  let lineCursor = 0;
  let rowdyMode = false;
  let rowdyCooldown = 4;

  let snatchCount = 0;
  let spillCount = 0;
  let carsStopped = 0;
  let peakBlocked = 0;
  let blocked = 0;
  let jammed = false;
  let hornReactions = 0;
  let lastHorn = -Infinity;
  let lastBrakeNewsAt = -Infinity;
  let lastHornNewsAt = -Infinity;

  let rushActive = false;
  let rushRemaining = 0;
  let tabloid = null;

  const byId = id => citizens.find(c => c.id === id) || null;
  const nearest = (origin, filterFn = null) => citizens
    .filter(c => c !== origin && (!filterFn || filterFn(c)))
    .sort((a, b) => distance(origin.position, a.position) - distance(origin.position, b.position));

  function nextLine(category) {
    const list = DIALOGUE_BANK[category];
    const picked = list[lineCursor % list.length];
    lineCursor += 1;
    return picked;
  }

  function citizenName(citizen, lang) {
    if (!citizen) return lang === 'zh' ? '路人' : 'Local';
    return citizen.name?.[lang] || citizen.name?.en || citizen.id;
  }

  function news(kind, text) {
    history.unshift({ kind, ...text, time: clock });
    if (history.length > 32) history.pop();
  }

  function relation(a, b, value) {
    if (!a || !b || a === b) return;
    a.relations ||= {};
    b.relations ||= {};
    a.relations[b.id] = b.relations[a.id] = value;
  }

  function applyKnockback(citizen, dirX, dirZ, amount = 0.65) {
    if (!citizen) return;
    const len = Math.hypot(dirX, dirZ) || 1;
    const nx = dirX / len;
    const nz = dirZ / len;
    if (hooks.knockback) {
      hooks.knockback(citizen, nx, nz, amount);
    } else {
      citizen.knockback = { dirX: nx, dirZ: nz, remaining: amount, speed: 3.6 };
    }
  }

  function assignCoffee(holder) {
    coffeeHolderId = holder ? holder.id : null;
    for (const c of citizens) {
      c.hasCoffee = Boolean(coffeeHolderId && c.id === coffeeHolderId);
    }
    if (holder) {
      refillTimer = 0;
    }
  }

  function updateChallenges() {
    if (snatchCount >= 2) challenges[0] = true;
    if (carsStopped >= 1) challenges[1] = true;
    if (involvedSet.size >= 6) challenges[2] = true;
  }

  function markInvolved(...actors) {
    for (const actor of actors) {
      if (actor?.id) involvedSet.add(actor.id);
    }
    updateChallenges();
  }

  function pickInitialHolder() {
    return byId('riley') || citizens[0] || null;
  }

  function spawnFreshCoffee(excludeCitizen = null, quiet = false) {
    if (!citizens.length) return null;
    const candidates = citizens.filter(c => c !== excludeCitizen);
    const pool = candidates.length ? candidates : citizens;
    const calmSidewalk = pool.filter(c => !c.busy && Math.abs(c.position.x) >= 4.4);
    const picked = calmSidewalk[0] ||
      (excludeCitizen ? nearest(excludeCitizen)[0] : null) ||
      byId('riley') ||
      pool[0];
    if (!picked) return null;
    assignCoffee(picked);
    if (!picked.busy) {
      picked.mood = 'happy';
    }
    if (!quiet) {
      news('coffee_refill', line(
        `${citizenName(picked, 'en')} steps out with a fresh hot cup on FreeBlock.`,
        `${citizenName(picked, 'zh')}刚端出一杯新买的滚烫咖啡，全街眼神又亮了。`,
      ));
    }
    return picked;
  }

  let escapeDir = 1;

  function pickEscapeWaypoint(holder) {
    const n = ESCAPE_WAYPOINTS.length;
    const threatList = [...chasers].map(byId).filter(Boolean);
    let nearestIdx = 0;
    let nearestDist = Infinity;
    for (let i = 0; i < n; i++) {
      const d = distance(holder.position, ESCAPE_WAYPOINTS[i]);
      if (d < nearestDist) {
        nearestDist = d;
        nearestIdx = i;
      }
    }

    // Score clockwise (+1) vs counter-clockwise (-1) perimeter advance so runners never cut into chasers.
    let bestWp = null;
    let bestDir = escapeDir;
    let bestScore = -Infinity;
    for (const dir of [escapeDir, -escapeDir]) {
      const step1 = ESCAPE_WAYPOINTS[(nearestIdx + dir + n) % n];
      const cand = distance(holder.position, step1) < 1.8
        ? ESCAPE_WAYPOINTS[(nearestIdx + dir * 2 + n) % n]
        : step1;
      const minPathClearance = threatList.length
        ? Math.min(...threatList.map(t => segmentClearance(holder.position, cand, t.position)))
        : 8;
      const minEndDist = threatList.length
        ? Math.min(...threatList.map(t => distance(t.position, cand)))
        : 8;
      const continuityBonus = dir === escapeDir ? 1.1 : 0;
      const score = minPathClearance * 2.4 + minEndDist + continuityBonus;
      if (score > bestScore) {
        bestScore = score;
        bestWp = cand;
        bestDir = dir;
      }
    }
    escapeDir = bestDir;
    return { x: bestWp.x, z: bestWp.z };
  }

  function completeSnatch(raider, victim) {
    if (!raider || !victim || raider === victim) return false;
    pendingSnatch = null;
    panicTimers.delete(raider.id);
    panicTimers.delete(victim.id);

    snatchCount += 1;
    lastSnatchAt = clock;
    assignCoffee(raider);

    // Former holder staggers back, boils over, and joins the pursuing pack.
    victim.temper = 100;
    victim.mood = 'angry';
    victim.busy = true;
    victim.pace = 'chase';
    victim.moveSpeed = 2.45;
    victim.action = 'confront_argue';
    victim.gesture = { pose: 'shove_stagger', elapsed: 0, duration: 0.68, lockMove: true };
    victim.bubble = nextLine('victimRage');
    victim.facing = raider.position;
    relation(raider, victim, 'rivals');
    applyKnockback(
      victim,
      (victim.position.x - raider.position.x) || -0.5,
      (victim.position.z - raider.position.z) || 0.5,
      0.55,
    );

    chasers.delete(raider.id);
    spectators.delete(raider.id);
    chasers.add(victim.id);

    // Visual splash, small slosh stain, sound, and camera kick.
    const spot = {
      x: (raider.position.x + victim.position.x) * 0.5,
      y: Number.isFinite(victim.position.y) ? victim.position.y : 0,
      z: (raider.position.z + victim.position.z) * 0.5,
    };
    hooks.onSplash?.(spot);
    hooks.onSpill?.(spot, spot.y);
    hooks.onSfx?.('snatch');
    hooks.onShake?.(0.16, 0.24);

    // New holder sprints off at 2.85 m/s.
    chaseActive = true;
    brawlUntil = 0;
    raider.busy = true;
    raider.pace = 'holder';
    raider.moveSpeed = 2.85;
    raider.action = 'flee_run';
    raider.mood = 'happy';
    raider.gesture = null;
    raider.bubble = nextLine('thiefTaunt');
    raider.goal = pickEscapeWaypoint(raider);
    raider.facing = null;

    // Pull 1-2 nearby nosy bystanders in to gawk and follow the commotion.
    const onlookers = nearest(victim, c => c !== raider && !chasers.has(c.id) && !panicTimers.has(c.id))
      .filter(c => distance(c.position, spot) <= 10.5)
      .sort((a, b) => (b.gossip || 0) - (a.gossip || 0))
      .slice(0, 2);
    for (const [idx, onlooker] of onlookers.entries()) {
      spectators.add(onlooker.id);
      onlooker.busy = true;
      onlooker.pace = 'brisk';
      onlooker.moveSpeed = 1.78;
      onlooker.mood = 'alert';
      onlooker.action = idx === 0 ? 'point_at' : 'wave_greet';
      onlooker.bubble = nextLine('spectator');
      onlooker.facing = raider.position;
      markInvolved(onlooker);
    }

    markInvolved(raider, victim);
    news('snatch_coffee', line(
      `${citizenName(raider, 'en')} snatches the coffee from ${citizenName(victim, 'en')}! (${chasers.size} chasing)`,
      `${citizenName(raider, 'zh')}一把截胡了${citizenName(victim, 'zh')}的热咖啡！（身后 ${chasers.size} 人狂追）`,
    ));
    return true;
  }

  function triggerCoffeeWipeout(holder, catcher) {
    spillCount += 1;
    chaseActive = false;
    pendingSnatch = null;
    assignCoffee(null);
    refillTimer = 4.5;
    brawlUntil = clock + 3.2;

    const spot = {
      x: (holder.position.x + catcher.position.x) * 0.5,
      y: Number.isFinite(holder.position.y) ? holder.position.y : 0,
      z: (holder.position.z + catcher.position.z) * 0.5,
    };
    hooks.onSplash?.(spot);
    hooks.onSpill?.(spot, spot.y);
    hooks.onSfx?.('spill');
    hooks.onShake?.(0.26, 0.34);

    relation(holder, catcher, 'rivals');
    holder.temper = 100;
    catcher.temper = 100;
    holder.mood = 'angry';
    catcher.mood = 'angry';
    holder.busy = true;
    catcher.busy = true;
    holder.goal = null;
    catcher.goal = null;
    holder.pace = null;
    catcher.pace = null;
    holder.moveSpeed = null;
    catcher.moveSpeed = null;
    holder.facing = catcher.position;
    catcher.facing = holder.position;
    holder.action = 'confront_argue';
    catcher.action = 'confront_argue';
    holder.gesture = { pose: 'shove_stagger', elapsed: 0, duration: 0.76, lockMove: true };
    catcher.gesture = { pose: 'glare_turn', elapsed: 0, duration: 0.78, lockMove: true };
    holder.bubble = line('Five-dollar latte—ALL OVER THE PAVEMENT!', '五块钱的热拿铁全泼地上了！你赔！');
    catcher.bubble = line('You should not have stolen it!', '谁让你先抢我咖啡的！');

    applyKnockback(
      holder,
      (holder.position.x - catcher.position.x) || 0.6,
      (holder.position.z - catcher.position.z) || 0.6,
      0.62,
    );
    applyKnockback(
      catcher,
      (catcher.position.x - holder.position.x) || -0.6,
      (catcher.position.z - holder.position.z) || -0.6,
      0.42,
    );

    // Other chasers and spectators keep their grudges and crowd around the spill.
    for (const cid of chasers) {
      const c = byId(cid);
      if (!c || c === holder || c === catcher) continue;
      c.goal = null;
      c.pace = null;
      c.moveSpeed = null;
      c.mood = 'angry';
      c.action = 'confront_argue';
      c.facing = holder.position;
      c.bubble = line('Nobody even got a sip!', '追了半条街，结果一口没喝着！');
    }
    chasers.clear();

    markInvolved(holder, catcher);
    news('coffee_spill', line(
      'WIPEOUT! Chasers catch up and the coffee splatters across FreeBlock.',
      '翻车啦！追兵贴身扑上，整杯热咖啡当街泼了一地！',
    ));
  }

  function executeShove(instigator, victim) {
    if (!instigator || !victim || instigator === victim) return false;
    pendingShove = null;
    panicTimers.delete(instigator.id);
    panicTimers.delete(victim.id);

    let dirX = victim.position.x - instigator.position.x;
    let dirZ = victim.position.z - instigator.position.z;
    // Bias shove toward the roadway curb when victim stands along the sidewalk edge.
    if (Math.abs(victim.position.x) >= 4.0 && Math.abs(victim.position.x) <= 7.0) {
      dirX = -Math.sign(victim.position.x) * 0.92;
      dirZ = (dirZ || 0.35) * 0.35;
    } else if (Math.hypot(dirX, dirZ) < 0.05) {
      dirX = -Math.sign(victim.position.x || 1);
      dirZ = 0.4;
    }

    applyKnockback(victim, dirX, dirZ, 0.95);
    relation(instigator, victim, 'rivals');
    instigator.temper = Math.min(100, (instigator.temper || 50) + 25);
    victim.temper = Math.min(100, (victim.temper || 50) + 35);
    instigator.mood = 'angry';
    victim.mood = 'angry';
    instigator.busy = true;
    victim.busy = true;
    instigator.facing = victim.position;
    victim.facing = instigator.position;
    instigator.gesture = { pose: 'glare_turn', elapsed: 0, duration: 0.78, lockMove: false };
    victim.gesture = { pose: 'shove_stagger', elapsed: 0, duration: 0.82, lockMove: true };
    instigator.bubble = nextLine('shoveAttack');
    victim.bubble = nextLine('shoveReact');

    // Drag bystanders and instigators straight into the active coffee chase or spark a brawl.
    if (chaseActive && coffeeHolderId) {
      if (instigator.id !== coffeeHolderId) {
        chasers.add(instigator.id);
        spectators.delete(instigator.id);
      }
      if (victim.id !== coffeeHolderId) {
        chasers.add(victim.id);
        spectators.delete(victim.id);
      }
    } else {
      instigator.action = 'confront_argue';
      victim.action = 'confront_argue';
      instigator.goal = null;
      victim.goal = null;
      brawlUntil = Math.max(brawlUntil, clock + 3.0);
    }

    const witness = nearest(victim, c => c !== instigator && !chasers.has(c.id))[0];
    if (witness && distance(witness.position, victim.position) <= 6.0) {
      spectators.add(witness.id);
      witness.busy = true;
      witness.mood = 'alert';
      witness.action = 'point_at';
      witness.facing = victim.position;
      witness.bubble = line('Whoa, sidewalk foul!', '嚯！这一下推得够狠！');
      markInvolved(witness);
    }

    hooks.onSfx?.('shove');
    hooks.onShake?.(0.18, 0.22);
    markInvolved(instigator, victim);
    news('shove_chaos', line(
      `${citizenName(instigator, 'en')} shoves ${citizenName(victim, 'en')} toward the curb!`,
      `${citizenName(instigator, 'zh')}猛推了${citizenName(victim, 'zh')}一把，现场火药味拉满！`,
    ));
    return true;
  }

  function executeScare(epicenter) {
    const center = {
      x: epicenter.position.x,
      y: Number.isFinite(epicenter.position.y) ? epicenter.position.y : 0,
      z: epicenter.position.z,
    };
    const affected = citizens
      .filter(c => distance(c.position, center) <= 6.5)
      .sort((a, b) => distance(a.position, center) - distance(b.position, center));
    if (!affected.includes(epicenter)) affected.unshift(epicenter);
    // Guarantee at least 2 citizens bolt when another resident is within block earshot.
    if (affected.length < 2 && citizens.length >= 2) {
      const extra = nearest(epicenter)[0];
      if (extra && distance(extra.position, center) <= 9.5) affected.push(extra);
    }

    hooks.onSfx?.('scare');
    hooks.onShake?.(0.22, 0.28);

    affected.forEach((citizen, index) => {
      if (pendingSnatch?.raiderId === citizen.id) pendingSnatch = null;
      if (pendingShove?.instigatorId === citizen.id) pendingShove = null;

      citizen.busy = true;
      citizen.mood = 'scared';
      citizen.action = 'hands_up_cower';
      citizen.pace = 'panic';
      citizen.moveSpeed = 2.7;
      citizen.gesture = { pose: 'hands_up_cower', elapsed: 0, duration: 0.55, lockMove: true };
      citizen.bubble = nextLine('scare');

      // First two panicked citizens bolt directly onto the two active traffic lanes (-1.7 and +1.7).
      let targetX;
      let targetZ;
      if (index === 0) {
        targetX = -1.7;
        targetZ = clamp(citizen.position.z - 1.4, -17.2, -3.4);
      } else if (index === 1) {
        targetX = 1.7;
        targetZ = clamp(citizen.position.z + 1.6, -17.2, -3.4);
      } else {
        targetX = citizen.position.x < 0 ? 5.4 : -5.4;
        const zShift = (index % 2 === 0 ? 1 : -1) * (2.6 + index * 0.6);
        targetZ = clamp(citizen.position.z + zShift, -17.2, -3.4);
      }
      citizen.goal = { x: targetX, z: targetZ };
      citizen.facing = null;
      panicTimers.set(citizen.id, {
        cowerUntil: clock + 0.55,
        endAt: clock + 4.8,
      });
      markInvolved(citizen);
    });

    news('scare_crowd', line(
      `Panic wave! ${affected.length} commuters bolt across FreeBlock Street!`,
      `街头惊吓波爆发！${affected.length} 名路人抱头鼠窜冲上马路！`,
    ));
    return true;
  }

  function issueSkill(targetId, rawSkill = 'snatch_coffee') {
    const skill = LEGACY_SKILL_ALIASES[rawSkill] || rawSkill;
    if (!Object.hasOwn(SKILLS, skill)) return false;
    const target = byId(targetId) || citizens[0];
    if (!target) return false;

    if (skill === 'snatch_coffee') {
      if (citizens.length < 2) return false;
      if (!coffeeHolderId || !byId(coffeeHolderId)) {
        spawnFreshCoffee(target, true);
      }
      const holder = byId(coffeeHolderId);
      if (!holder) return false;
      const raider = target === holder
        ? (nearest(holder, c => !chasers.has(c.id))[0] || nearest(holder)[0])
        : target;
      if (!raider || raider === holder) return false;

      panicTimers.delete(raider.id);
      markInvolved(raider, holder);

      if (distance(raider.position, holder.position) < 1.35) {
        return completeSnatch(raider, holder);
      }

      pendingSnatch = { raiderId: raider.id, startedAt: clock };
      raider.busy = true;
      raider.pace = 'snatch';
      raider.moveSpeed = 3.85;
      raider.action = 'flee_run';
      raider.mood = 'alert';
      raider.gesture = null;
      raider.goal = { x: holder.position.x, z: holder.position.z };
      raider.facing = holder.position;
      raider.bubble = nextLine('charge');
      return true;
    }

    if (skill === 'shove_chaos') {
      const victim = nearest(target, c => c.id === coffeeHolderId || chasers.has(c.id))[0]
        && distance(target.position, nearest(target, c => c.id === coffeeHolderId || chasers.has(c.id))[0].position) < 3.6
        ? nearest(target, c => c.id === coffeeHolderId || chasers.has(c.id))[0]
        : nearest(target)[0];
      if (!victim) return false;
      panicTimers.delete(target.id);
      markInvolved(target, victim);

      if (distance(target.position, victim.position) <= 4.2) {
        return executeShove(target, victim);
      }
      pendingShove = { instigatorId: target.id, victimId: victim.id, startedAt: clock };
      target.busy = true;
      target.pace = 'snatch';
      target.moveSpeed = 3.45;
      target.action = 'flee_run';
      target.mood = 'angry';
      target.gesture = null;
      target.goal = { x: victim.position.x, z: victim.position.z };
      target.facing = victim.position;
      target.bubble = nextLine('shoveAttack');
      return true;
    }

    if (skill === 'scare_crowd') {
      return executeScare(target);
    }

    return false;
  }

  function issue(id, cmd) {
    return issueSkill(id, cmd);
  }

  function vehicleEvent(event) {
    if (!event?.type || !event.position) return false;

    if (event.type === 'car_brake') {
      carsStopped += 1;
      updateChallenges();
      hooks.onSfx?.('tire_screech');
      hooks.onShake?.(0.14, 0.2);

      const close = citizens
        .filter(c => distance(c.position, event.position) <= 6.5)
        .sort((a, b) => distance(a.position, event.position) - distance(b.position, event.position))[0];
      if (close) {
        close.bubble = nextLine('brakeShout');
        close.mood = close.temper >= 60 ? 'angry' : 'scared';
        markInvolved(close);
      }
      if (clock - lastBrakeNewsAt > 3.2) {
        lastBrakeNewsAt = clock;
        news('car_brake', line(
          'Screech! City cab slams the brakes as pedestrians flood the lane.',
          '刺啦——街车紧急踩死刹车车头猛点，差点撞进抢咖啡人群！',
        ));
      }
      return true;
    }

    if (event.type === 'traffic_horn') {
      hornReactions += 1;
      if (carsStopped < 1) carsStopped = Math.max(1, blocked || 1);
      updateChallenges();
      hooks.onSfx?.('traffic_horn');

      const close = citizens
        .filter(c => distance(c.position, event.position) <= 8.5)
        .sort((a, b) => distance(a.position, event.position) - distance(b.position, event.position))
        .slice(0, 2);
      for (const c of close) {
        if (c.id !== coffeeHolderId) {
          c.facing = event.position;
          c.mood = 'angry';
          c.bubble = line('Honk all you want, buddy!', '按什么喇叭！没看正抢咖啡呢吗！');
        }
        markInvolved(c);
      }
      if (clock - lastHornNewsAt > 3.6) {
        lastHornNewsAt = clock;
        news('traffic_horn', line(
          'Blocked taxi lays on the dual-tone horn. Nobody yields.',
          '被堵停的出租车暴躁双音鸣笛，路人不仅不让还回头瞪了一眼。',
        ));
      }
      return true;
    }

    if (event.type === 'horn_honk' || event.type === 'near_miss_car') {
      const listeners = citizens
        .filter(c => distance(c.position, event.position) < 12 && (!event.targetId || event.targetId === c.id))
        .sort((a, b) => distance(a.position, event.position) - distance(b.position, event.position))
        .slice(0, 3);
      if (!listeners.length) return false;

      for (const c of listeners) {
        const angry = (c.temper || 0) >= 60;
        c.mood = angry ? 'angry' : 'scared';
        c.bubble = angry
          ? line('Hey! Watch the paint job!', '会不会开车啊！往哪按喇叭呢！')
          : line('Whoa—staying on the sidewalk!', '妈呀！我还是缩回人行道吧！');
        if (c.id !== coffeeHolderId && !chasers.has(c.id)) {
          c.busy = true;
          c.action = angry ? 'confront_argue' : 'hands_up_cower';
          c.gesture = {
            pose: angry ? 'glare_turn' : 'hands_up_cower',
            elapsed: 0,
            duration: 0.72,
            lockMove: true,
          };
          c.facing = event.position;
          brawlUntil = Math.max(brawlUntil, clock + 2.6);
        }
        markInvolved(c);
      }

      if (event.type === 'horn_honk') {
        hornReactions += listeners.length;
        lastHorn = clock;
        if (blocked >= 1) {
          carsStopped = Math.max(carsStopped, blocked);
          updateChallenges();
        }
      }
      news(event.type, line(
        'Sidewalk delivers an unfiltered review of the coupe driver.',
        '人行道群众已对跑车司机的车技给出零星差评。',
      ));
      return true;
    }

    return false;
  }

  function buildTabloid() {
    const total = citizens.length || 10;
    const involved = involvedSet.size;
    const score = snatchCount * 3 + spillCount * 2 + carsStopped * 3 + involved;
    const completedChallenges = challenges.filter(Boolean).length;
    const grade = (score >= 18 || (completedChallenges === 3 && snatchCount >= 3))
      ? 'S'
      : (score >= 12 || completedChallenges >= 2)
        ? 'A'
        : score >= 6
          ? 'B'
          : 'C';

    let headline;
    let summary;
    if (grade === 'S') {
      headline = line(
        'EXTRA! ONE OAT LATTE SPARKS BLOCK-WIDE FREEBLOCK STAMPEDE',
        '号外！一杯热拿铁引发 FreeBlock 街十人连环大乱斗',
      );
      summary = line(
        `Changed hands ${snatchCount} times, halted ${carsStopped} cars, and dragged ${involved}/${total} locals into pure street theater.`,
        `咖啡连转 ${snatchCount} 手、逼停街车 ${carsStopped} 次，全街 ${involved}/${total} 人卷入吃瓜追逐，今日头条非你莫属。`,
      );
    } else if (carsStopped >= 2 && carsStopped >= snatchCount) {
      headline = line(
        'FREEBLOCK AVENUE GRIDLOCKED BY ROGUE CAFFEINE & JAYWALKERS',
        '交通瘫痪！受惊路人冲上车道，出租车集体急刹点头',
      );
      summary = line(
        `${carsStopped} emergency stops and ${involved}/${total} rattled commuters turned morning rush hour upside down.`,
        `累计触发 ${carsStopped} 次急刹堵车，${involved}/${total} 名市民街头乱窜，司机喇叭按到冒烟。`,
      );
    } else if (snatchCount >= 2) {
      headline = line(
        'THE GREAT ESPRESSO RELAY: RECEIPT STILL MISSING',
        '热美式接力赛破纪录：杯子换了主人，收据至今下落不明',
      );
      summary = line(
        `${snatchCount} mid-sprint interceptions and ${spillCount} tragic pavement spills recorded before noon.`,
        `短短半分钟上演 ${snatchCount} 次半路截胡、泼洒 ${spillCount} 地咖啡渍，全街没人喝上完整一口。`,
      );
    } else if (grade === 'B') {
      headline = line(
        'SIDEWALK SCUFFLE BREWS OVER MORNING COFFEE RUN',
        '早高峰小插曲：FreeBlock 街角爆发咖啡推搡口角',
      );
      summary = line(
        `${involved}/${total} residents got pulled into the drama—try chaining 1-2-3 combos for a full block meltdown!`,
        `已有 ${involved}/${total} 名市民被卷入风波——试试 1 抢杯 + 2 推搡 + 3 惊吓连招直接引爆整条街！`,
      );
    } else {
      headline = line(
        'SUSPICIOUSLY CALM MORNING ON FREEBLOCK STREET',
        '反常头条：FreeBlock 街今天竟然风平浪静没人抢咖啡',
      );
      summary = line(
        'Click any running citizen with Skill 1-3 to snatch their latte and stampede traffic.',
        '选好底部 1-3 招直接点街上市民，立刻抢走热咖啡、把路人吓上车道逼停街车！',
      );
    }

    return {
      grade,
      score,
      headline,
      summary,
      snatchCount,
      spillCount,
      carsStopped,
      involvedCount: involved,
      totalCitizens: total,
      challengesCompleted: completedChallenges,
    };
  }

  function startRush(duration = 30) {
    rushActive = true;
    rushRemaining = Math.max(1, Number(duration) || 30);
    tabloid = null;
    if (!coffeeHolderId || !byId(coffeeHolderId)) {
      spawnFreshCoffee(null, true);
    }
    news('rush_start', line(
      '30-second Chaos Rush started! Snatch coffee, shove rivals, halt traffic!',
      '30 秒混乱冲榜开始！快抢咖啡、推人拱火、惊吓路人逼停街车！',
    ));
    return true;
  }

  function openTabloid() {
    tabloid = buildTabloid();
    return tabloid;
  }

  function dismissTabloid() {
    tabloid = null;
  }

  function releaseAllActors() {
    for (const c of citizens) {
      c.busy = false;
      c.goal = null;
      c.facing = null;
      c.action = null;
      c.bubble = null;
      c.pace = null;
      c.moveSpeed = null;
      c.gesture = null;
      c.knockback = null;
      c.mood = 'calm';
    }
    chasers.clear();
    spectators.clear();
    panicTimers.clear();
    pendingSnatch = null;
    pendingShove = null;
    chaseActive = false;
    brawlUntil = 0;
  }

  function reset() {
    releaseAllActors();
    history.length = 0;
    challenges[0] = false;
    challenges[1] = false;
    challenges[2] = false;
    involvedSet.clear();
    clock = 0;
    snatchCount = 0;
    spillCount = 0;
    carsStopped = 0;
    peakBlocked = 0;
    blocked = 0;
    jammed = false;
    hornReactions = 0;
    lastHorn = -Infinity;
    lastSnatchAt = -Infinity;
    lastBrakeNewsAt = -Infinity;
    lastHornNewsAt = -Infinity;
    rushActive = false;
    rushRemaining = 0;
    tabloid = null;
    rowdyMode = false;
    rowdyCooldown = 4;

    for (const c of citizens) {
      if (Number.isFinite(c.initialTemper)) c.temper = c.initialTemper;
      c.relations = {};
    }
    const starter = pickInitialHolder();
    assignCoffee(starter);
    if (starter) starter.mood = 'happy';
  }

  function stop() {
    releaseAllActors();
    rushActive = false;
    rushRemaining = 0;
    tabloid = null;
    blocked = 0;
    jammed = false;
    lastHorn = -Infinity;
  }

  function setRowdyMode(enabled) {
    rowdyMode = Boolean(enabled);
    for (const c of citizens) {
      if (rowdyMode) {
        c.temper = Math.max(85, c.temper || 85);
        if (!c.busy) c.mood = 'angry';
      } else if (Number.isFinite(c.initialTemper) && !chasers.has(c.id)) {
        c.temper = c.initialTemper;
      }
    }
    if (rowdyMode) rowdyCooldown = 0.6;
    return rowdyMode;
  }

  function tick(dt, queue = 0) {
    if (!Number.isFinite(dt) || dt < 0) return;
    clock += dt;
    blocked = queue;
    if (queue > peakBlocked) peakBlocked = queue;

    if (queue >= 2 && !jammed) {
      news('traffic_jam', line(
        'FreeBlock traffic stalls out as street chaos takes over.',
        '整条 FreeBlock 街堵成一锅粥，八卦传得比车轮还快。',
      ));
    }
    jammed = queue >= 2;
    if (queue >= 1 && (involvedSet.size > 0 || clock - lastHorn < 8)) {
      carsStopped = Math.max(carsStopped, queue);
      updateChallenges();
    }

    if (rushActive) {
      rushRemaining = Math.max(0, rushRemaining - dt);
      if (rushRemaining <= 0) {
        rushActive = false;
        rushRemaining = 0;
        tabloid = buildTabloid();
        news('rush_end', line(
          'Time up! The FreeBlock Street Tabloid extra edition is out!',
          '30 秒到！《FreeBlock 街区头条战报》号外新鲜出炉！',
        ));
      }
    }

    // Refill coffee automatically ~4.5s after a spill so the street never goes cold.
    if (!coffeeHolderId || !byId(coffeeHolderId)) {
      refillTimer -= dt;
      if (refillTimer <= 0) {
        spawnFreshCoffee(null, false);
      }
    }

    // Update panicked citizens (cower beat -> sprint -> return to sidewalk).
    for (const [cid, pState] of panicTimers) {
      const c = byId(cid);
      if (!c || clock >= pState.endAt) {
        panicTimers.delete(cid);
        if (c && c.id !== coffeeHolderId && !chasers.has(c.id) && pendingSnatch?.raiderId !== c.id) {
          if (Math.abs(c.position.x) < 4.5) {
            const safeX = c.home?.x ?? (c.position.x < 0 ? -5.4 : 5.4);
            c.busy = true;
            c.pace = 'brisk';
            c.moveSpeed = 1.85;
            c.action = 'walk_brisk';
            c.mood = 'alert';
            c.bubble = null;
            c.goal = { x: safeX, z: clamp(c.position.z, -17.2, -3.6) };
          } else {
            c.busy = false;
            c.goal = null;
            c.pace = null;
            c.moveSpeed = null;
            c.action = null;
            c.bubble = null;
            c.mood = 'calm';
          }
        }
        continue;
      }
      if (clock >= pState.cowerUntil && c.action === 'hands_up_cower') {
        c.action = 'flee_run';
        c.pace = 'panic';
        c.moveSpeed = 2.7;
      }
    }

    // Release temporary sidewalk argument beats once brawlUntil expires.
    if (!chaseActive && brawlUntil > 0 && clock >= brawlUntil) {
      brawlUntil = 0;
      for (const c of citizens) {
        if (panicTimers.has(c.id) || pendingSnatch?.raiderId === c.id || pendingShove?.instigatorId === c.id) continue;
        c.busy = false;
        c.goal = null;
        c.facing = null;
        c.action = null;
        c.pace = null;
        c.moveSpeed = null;
        c.bubble = null;
        if (c.temper < 80) c.mood = c.id === coffeeHolderId ? 'happy' : 'calm';
      }
    }

    // Resolve approaching shove instigator.
    if (pendingShove) {
      const inst = byId(pendingShove.instigatorId);
      const vic = byId(pendingShove.victimId);
      if (!inst || !vic || inst === vic || clock - pendingShove.startedAt > 5.5) {
        pendingShove = null;
      } else {
        inst.goal = { x: vic.position.x, z: vic.position.z };
        inst.facing = vic.position;
        if (distance(inst.position, vic.position) <= 1.55) {
          executeShove(inst, vic);
        }
      }
    }

    // Resolve approaching coffee snatcher (< 1.35m triggers immediate intercept).
    if (pendingSnatch) {
      const raider = byId(pendingSnatch.raiderId);
      const holder = coffeeHolderId ? byId(coffeeHolderId) : null;
      if (!raider || !holder || raider === holder) {
        pendingSnatch = null;
      } else {
        raider.busy = true;
        raider.pace = 'snatch';
        raider.moveSpeed = 3.85;
        raider.action = 'flee_run';
        raider.goal = { x: holder.position.x, z: holder.position.z };
        raider.facing = holder.position;
        if (distance(raider.position, holder.position) < 1.35) {
          completeSnatch(raider, holder);
        }
      }
    }

    // Drive active coffee chase loop & check chaser catch-up wipeout (< 0.95m after 1.5s).
    if (chaseActive && coffeeHolderId) {
      const holder = byId(coffeeHolderId);
      if (!holder) {
        chaseActive = false;
      } else {
        if (!panicTimers.has(holder.id)) {
          holder.busy = true;
          holder.pace = 'holder';
          holder.moveSpeed = 2.85;
          holder.action = 'flee_run';
          const blockedByChaser = holder.goal && [...chasers].some(cid => {
            const ch = byId(cid);
            return ch && distance(holder.position, ch.position) < 3.6 &&
              segmentClearance(holder.position, holder.goal, ch.position) < 1.35;
          });
          if (!holder.goal || distance(holder.position, holder.goal) < 1.3 || blockedByChaser) {
            holder.goal = pickEscapeWaypoint(holder);
          }
        }

        let wipedOut = false;
        for (const cid of [...chasers]) {
          const chaser = byId(cid);
          if (!chaser || chaser === holder) {
            chasers.delete(cid);
            continue;
          }
          if (pendingSnatch?.raiderId === chaser.id || panicTimers.has(chaser.id)) continue;
          chaser.busy = true;
          chaser.pace = 'chase';
          chaser.moveSpeed = 2.45;
          chaser.action = 'jog';
          chaser.mood = 'angry';
          chaser.goal = { x: holder.position.x, z: holder.position.z };
          chaser.facing = holder.position;

          if (clock - lastSnatchAt > 1.5 && distance(chaser.position, holder.position) < 0.95) {
            triggerCoffeeWipeout(holder, chaser);
            wipedOut = true;
            break;
          }
        }

        if (!wipedOut) {
          let specIdx = 0;
          for (const sid of [...spectators]) {
            if (chasers.has(sid) || sid === coffeeHolderId || panicTimers.has(sid)) {
              spectators.delete(sid);
              continue;
            }
            const spec = byId(sid);
            if (!spec) {
              spectators.delete(sid);
              continue;
            }
            spec.facing = holder.position;
            const sideX = spec.home?.x ?? (spec.position.x < 0 ? -5.6 : 5.6);
            const followZ = clamp(holder.position.z + (specIdx % 2 ? 2.2 : -2.2), -17.2, -3.6);
            if (distance(spec.position, { x: sideX, z: followZ }) > 2.4) {
              spec.busy = true;
              spec.pace = 'brisk';
              spec.moveSpeed = 1.78;
              spec.goal = { x: sideX, z: followZ };
            } else {
              spec.goal = null;
            }
            specIdx += 1;
          }
        }
      }
    }

    // Optional rowdy mode / hothead spontaneous instigation.
    rowdyCooldown -= dt;
    if (rowdyCooldown <= 0 && !pendingSnatch && !chaseActive) {
      const hothead = citizens.find(c => (c.temper || 0) >= 88 && c.id !== coffeeHolderId);
      if (hothead && (rowdyMode || ( nearest(hothead)[0] && distance(hothead.position, nearest(hothead)[0].position) < 2.8 ))) {
        issueSkill(hothead.id, rowdyMode ? 'snatch_coffee' : 'shove_chaos');
      }
      rowdyCooldown = rowdyMode ? 4.5 : 11;
    }
  }

  // Assign opening hot coffee immediately so frame 1 already has a visible coffee regular.
  const initialHolder = pickInitialHolder();
  assignCoffee(initialHolder);
  if (initialHolder) initialHolder.mood = 'happy';

  return {
    issueSkill,
    issue,
    tick,
    vehicleEvent,
    startRush,
    openTabloid,
    dismissTabloid,
    buildTabloid,
    reset,
    stop,
    setRowdyMode,
    isRowdyMode: () => rowdyMode,
    setTemper(id, val) {
      const c = byId(id);
      if (!c || !Number.isFinite(val)) return false;
      c.temper = clamp(val, 0, 100);
      if (c.temper >= 80) c.mood = 'angry';
      return true;
    },
    setRelation(id, otherId, value) {
      const a = byId(id);
      const b = byId(otherId);
      if (!a || !b || a === b || !['besties', 'rivals'].includes(value)) return false;
      relation(a, b, value);
      if (value === 'rivals') return issueSkill(id, 'shove_chaos');
      a.mood = 'happy';
      b.mood = 'happy';
      return true;
    },
    state: () => ({
      clock,
      coffeeHolderId,
      chaseActive,
      chaserCount: chasers.size,
      snatchCount,
      spillCount,
      carsStopped,
      peakBlocked,
      involvedCount: involvedSet.size,
      citizenCount: citizens.length,
      hornReactions,
      challenges: challenges.slice(),
      rushActive,
      rushRemaining,
      tabloid,
      rowdyMode,
      history,
    }),
  };
}
