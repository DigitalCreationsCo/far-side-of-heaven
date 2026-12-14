import { Box3, Vector3 } from 'three';
import { citizenNavigation } from '../client/director/autonomous-citizen.js';
import { roomContains } from '../client/world/world-zones.js';

const hdist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const xyz = ({ x, y, z }) => ({ x, y, z });
const line = (en, zh) => ({ en, zh });
const NO_TARGET = line('There is nothing free and reachable nearby.', '附近暂时没有空闲、可达的物件。');
const LOOKING = line('Looking for something to do nearby.', '正在看看附近有什么可以做。');
const deviceNames = {
  cafe_espresso: [/^hero_espresso_machine$/, line('espresso machine', '咖啡机')],
  ramen_noren: [/^counter_tableware_props$/, line('ramen counter chime', '拉面馆柜台铃')],
  arcade_coin: [/^arcade_upright_left_\d+$/, line('arcade cabinet', '街机')],
  laundromat_drum: [/^washer_bank_left$/, line('washing machine', '洗衣机')],
  barber_clipper: [/^left_barber_backbar_and_props$/, line('barber station', '理发台')],
  antique_clock: [/^grandfather_clock_assembled$/, line('grandfather clock', '老座钟')],
  bar_music: [/^interior_jukebox$/, line('jukebox', '点唱机')],
  shop_bell: [/^checkout_island$/, line('checkout bell', '收银铃')],
};
const inspectName = /counter|cashier|checkout|register|cabinet|display|arcade|washer|clock|jukebox/i;
const trait = value => Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 50;
const atHeight = (a, b, gap = .45) => Math.abs((a.y ?? 0) - (b.y ?? 0)) <= gap;

function visible(node, {root,model,overview}) {
  for (let parent = node; parent; parent = parent.parent) {
    // Studio renders a batched detail/overview in place of the intact source model.
    if (!parent.visible && !(parent === model && overview?.parent === root)) return false;
    if (parent === root) return Boolean(root.parent);
  }
  return false;
}

function approaches(bounds, y, floor) {
  // Authored GLB fixture groups need usable points even when the scanner selected an ancestor.
  const center = bounds.getCenter(new Vector3());
  return [
    [center.x, bounds.max.z + .55], [center.x, bounds.min.z - .55],
    [bounds.max.x + .55, center.z], [bounds.min.x - .55, center.z],
  ].flatMap(([x, z]) => {
    const position = floor({ x, y, z });
    return position ? [{ position, lookAt: center }] : [];
  });
}

function collectRoom(room, binding, floor) {
  const options = [];
  const snapshot = room.snapshot;
  for (const seat of room.affordances?.seats ?? []) {
    const object = snapshot?.objects.find(item => item.id === seat.objectId);
    options.push({
      id: room.slot.id + ':' + seat.objectId,
      kind: 'seat', seat, room, object,
      label: line('seat', '座位'), node: snapshot?.nodes.get(seat.objectId),
      views: [{ position: seat.standUpPosition }],
    });
  }
  const device = deviceNames[binding?.type];
  if (device) room.model.traverse(node => {
    const [pattern, label] = device;
    if (!pattern.test(node.name)) return;
    const bounds = new Box3().setFromObject(node);
    if (bounds.isEmpty()) return;
    const object = snapshot?.objects.find(item => item.sourceNodeUuid === node.uuid);
    const views = [...(object?.approachPoints ?? []), ...approaches(bounds, room.entry.inside.y, floor)]
      .filter(view => roomContains(room, view.position));
    if (views.length) options.push({ id: room.slot.id + ':' + node.name, kind: 'operate',
      label, room, binding, object, node, views });
  });
  for (const object of snapshot?.objects ?? []) {
    if (!inspectName.test(object.sourceNodeName) || !object.approachPoints?.length) continue;
    const node = snapshot.nodes.get(object.id);
    if (options.some(item => item.node === node)) continue;
    const views = object.approachPoints.filter(view => roomContains(room, view.position));
    if (views.length) options.push({ id: room.slot.id + ':' + object.id, kind: 'inspect',
      label: line('display', '陈设'), room, object, node, views });
  }
  return options;
}

export function soulVisitSpawn({ rooms, grid, walking, near, getBinding, blocked }) {
  const { floor, route } = citizenNavigation(grid, walking);
  const start = grid.project({ ...near, y: near.y ?? 0 });
  if (!start) return null;
  const ranked = rooms.values().sort((a, b) => hdist(a.entry.outside, start) - hdist(b.entry.outside, start)
    || a.slot.id.localeCompare(b.slot.id));
  for (const room of ranked) {
    const outside = floor(room.entry.outside);
    const inside = outside && route(outside, room.entry.inside);
    if (!inside || blocked?.(outside)) continue;
    const devices = collectRoom(room, getBinding(room), floor).filter(item => item.kind === 'operate');
    if (devices.some(item => item.views.some(view => route(inside.at(-1), view.position)))
      && route(start, outside)) return outside;
  }
  return null;
}

function scoreTarget(kind, traits, recentAlarm, inside, nearPlayer) {
  const { curiosity, bravery, friendliness, orderliness, temper } = traits;
  if (kind === 'seat') return 24 + orderliness * .28 + (100 - temper) * .16 + (100 - curiosity) * .27
    + (recentAlarm ? (100 - bravery) * .23 : 0);
  if (kind === 'operate') return 21 + curiosity * .55 + bravery * .16 + temper * .08
    - (recentAlarm ? (100 - bravery) * .54 : 0);
  return 21 + curiosity * .25 + (100 - orderliness) * .14 + friendliness * (nearPlayer ? .17 : .08)
    + (inside ? 4 : 0);
}

function choiceReason(kind, label, traits, nearPlayer) {
  if (kind === 'seat') return traits.orderliness > 65
    ? line('An open seat gives me a place to settle.', '有空座，我想找个地方安顿一下。')
    : line('I could use a rest. That seat is free.', '我想歇会儿，那边正好有空座。');
  if (kind === 'operate') return traits.curiosity >= 70
    ? line(`I'm curious what the ${label.en} does. I'll go try it.`, `我好奇${label.zh}怎么用，想走过去试试。`)
    : line(`The ${label.en} is within reach. I'll go try it.`, `我能走到${label.zh}旁边，过去试试。`);
  if (traits.friendliness >= 75 && nearPlayer) {
    return line('Someone is nearby. I’ll look around here.', '附近有人，我想在这儿转转。');
  }
  return line('Something nearby caught my eye.', '附近的陈设引起了我的注意。');
}

// Thresholds and reaction families are adapted from CIW SDK's street-reflex.
function streetReaction(type, t) {
  if (type === 'wave') {
    if (t.curiosity > 90) return { action: 'curious', upper: 'point_at', mood: 'alert',
      text: line('Oh, were you waving to me?', '咦，你在跟我打招呼吗？') };
    if (t.friendliness < 40 && (t.orderliness >= 70 || t.temper > 72)) return {
      action: 'keep_distance', base: 'walk_brisk', away: true, mood: 'alert',
      text: line('I have somewhere to be.', '我还有事，先走一步。') };
    if (t.friendliness >= 55) return { action: 'greet_warm', upper: 'wave_greet', mood: 'happy',
      text: t.bravery < 32 ? line('H-hi there!', '你、你好！') : line('Hey! Good to see you.', '嗨！见到你真好。') };
    return { action: 'acknowledge', upper: 'nod_agree', mood: 'calm',
      text: line('I saw you.', '嗯，看见你了。') };
  }
  if (t.bravery < (type === 'alarm' ? 79 : 32)) return {
    action: 'flee', base: 'flee_run', away: true, mood: 'scared',
    text: type === 'alarm' ? line('That alarm sounds close. I need to move.', '警报离我太近了，我得走开。')
      : line('That startled me. Let me step aside.', '吓我一跳，我先让开。') };
  if (t.temper > 75) return { action: 'confront', upper: 'point_at', mood: 'angry',
    text: line('What is all that noise?', '这么大声做什么？') };
  if (t.curiosity > 78 || t.friendliness >= 75) return { action: 'check', upper: 'talk_casual', mood: 'alert',
    text: line('Is everything all right over there?', '那边还好吗？') };
  return { action: 'look_back', upper: 'nod_agree', mood: 'alert',
    text: line('I heard that.', '我听见了。') };
}

export function createSoulLife({ actor, soul, rooms, grid, walking, benches, occupiedSeat, getBinding, operate }) {
  const { floor, route } = citizenNavigation(grid, walking);
  const position = actor.position;
  const t = Object.fromEntries(['curiosity', 'bravery', 'friendliness', 'orderliness', 'temper']
    .map(name => [name, trait(soul.traits?.[name])]));
  const cache = new WeakMap();
  const recent = new Map();
  const failed = new Map();
  const visited = new Set();
  const history = [];
  let state = 'looking', reason = LOOKING, target, seated, path = [], player;
  let age = 0, until = .65, waiting = 0, alarmAt = -Infinity, reactionAt = -Infinity;
  let signal, lastReaction, reactions = 0;
  let seatAmount = 0, riseFrom = 0;
  let bubble = null;
  const near = (a, b, distance) => b && atHeight(a, b) && hdist(a, b) <= distance;
  const durations = motion => actor.mixer.library?.entries.get(motion)?.clip.duration ?? 1;
  const present = candidate => {
    const { room, object, node } = candidate;
    if (!room) return !candidate.fallback || candidate.fallback.visible;
    if (rooms.get(room.slot.id) !== room || !visible(node, room)) return false;
    return !object || object.dynamicState.visible && !object.dynamicState.removed;
  };
  const seatAtFloor = seat => ({ ...seat.seatPosition, y: seat.standUpPosition.y });
  const available = item => present(item) && (!item.seat || !occupiedSeat(item.seat)
    && !near(seatAtFloor(item.seat), player, .60));
  function record(kind, item, effect) {
    if (item.room) visited.add(item.room.slot.id);
    history.push({ kind, id: item.id, slotId: item.room?.slot.id ?? null,
      type: item.binding?.type ?? kind, at: Number(age.toFixed(2)), ...(effect && { effect }) });
    if (history.length > 12) history.shift();
    recent.set(item.id, age + 28);
  }
  function choose() {
    const nearby = rooms.values().filter(room => hdist(position, room.entry.outside) <= 32);
    const here = nearby.find(room => roomContains(room, position));
    const nearPlayer = near(position, player, 6);
    const options = [...benches];
    for (const room of nearby) {
      if (!cache.has(room)) cache.set(room, collectRoom(room, getBinding(room), floor));
      options.push(...cache.get(room));
    }
    const ranked = options.filter(available).filter(item => (failed.get(item.id) ?? 0) <= age)
      .map(item => {
        const gap = Math.min(...item.views.map(view => hdist(position, view.position)));
        const score = scoreTarget(item.kind, t, age - alarmAt < 9, item.room === here, nearPlayer)
          - gap * 1.55 - ((recent.get(item.id) ?? 0) > age ? 53 : 0);
        return { item, score };
      }).sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id));
    // Query expensive routes only in score order, caching paths shared by a room's fixtures.
    const doors = new Map();
    for (const { item } of ranked) {
      const room = item.room;
      if (!doors.has(room)) {
        let points = [];
        if (here && here !== room) points = route(position, here.entry.outside);
        if (room && here !== room && points) {
          const street = route(points.at(-1) ?? position, room.entry.outside);
          const entrance = street && route(street.at(-1) ?? position, room.entry.inside);
          points = entrance ? [...points, ...street, ...entrance] : null;
        }
        doors.set(room, points);
      }
      const prefix = doors.get(room);
      if (!prefix) continue;
      const from = prefix.at(-1) ?? position;
      const sorted = [...item.views].sort((a, b) => hdist(from, a.position) - hdist(from, b.position));
      for (const view of sorted) {
        const points = route(from, view.position);
        if (!points) continue;
        target = { ...item, view };
        state = 'approach';
        path = [...prefix, ...points];
        waiting = 0;
        reason = choiceReason(item.kind, item.label, t, nearPlayer);
        return;
      }
      failed.set(item.id, age + 5);
    }
    reason = NO_TARGET;
    until = age + 1.5;
  }
  function clearTarget(delay, text = LOOKING) {
    target = null;
    path = [];
    waiting = 0;
    state = 'looking';
    reason = text;
    until = age + delay;
  }
  function walk(dt, speed, stopAtRoad) {
    if (!path.length) return 0;
    const next = path[0], gap = hdist(position, next);
    const step = Math.min(gap, dt * speed);
    const fraction = step / Math.max(gap, .0001);
    const stride = floor({ x: position.x + (next.x - position.x) * fraction, y: position.y,
      z: position.z + (next.z - position.z) * fraction });
    const playerBlocks = player && near(stride ?? position, player, .57)
      && hdist(stride ?? position, player) <= hdist(position, player);
    if (!stride || playerBlocks || stopAtRoad(position, stride, next)) {
      waiting += dt;
      return 0;
    }
    if (gap > .01) face(next);
    position.copy(stride);
    waiting = 0;
    if (gap <= step + .001) path.shift();
    return step / dt;
  }
  function face(next) {
    if (hdist(position, next) > .01) actor.anchor.rotation.y = Math.atan2(next.x - position.x, next.z - position.z);
  }
  function startRising() {
    if (state === 'stand_up') return;
    riseFrom = seatAmount;
    state = 'stand_up';
    until = age + durations('stand_up');
  }
  function seatPose(sitAmount) {
    const { seat } = seated;
    // Shift from the verified floor approach into the physical seat during the mocap transition.
    const { standUpPosition: from, seatPosition: to } = seat;
    seatAmount = sitAmount;
    position.set(from.x + (to.x - from.x) * sitAmount, from.y, from.z + (to.z - from.z) * sitAmount);
  }
  function beginReaction() {
    const { action, upper, text, at, away } = signal;
    face(at);
    if (away) {
      const yaw = actor.anchor.rotation.y;
      for (const angle of [Math.PI, Math.PI * .66, -Math.PI * .66]) {
        const next = { x: position.x + Math.sin(yaw + angle) * 2.35, y: position.y,
          z: position.z + Math.cos(yaw + angle) * 2.35 };
        const points = route(position, next);
        if (points && hdist(next, at) > hdist(position, at) + .2) {
          path = points;
          break;
        }
      }
    }
    if (upper) actor.mixer.play(upper, .12, true);
    lastReaction = { event: signal.type, action };
    reason = bubble = text;
    state = 'react';
    until = age + (upper ? Math.max(1.05, durations(upper)) : 1.6);
  }
  function react(type, at) {
    const maxDistance = { wave: 8, horn: 12, alarm: 19 }[type];
    if (!maxDistance || !at || !atHeight(at, position, 2) || hdist(position, at) > maxDistance || signal
      || age - reactionAt < 1.3) return 0;
    if (type === 'wave' && !grid.segmentIsClear?.(seated?.seat.standUpPosition ?? position, at) &&
        !rooms.values().some(room => roomContains(room, at) && roomContains(room, position))) return 0;
    if (type === 'alarm') alarmAt = age;
    const reaction = streetReaction(type, t);
    reactionAt = age;
    reactions++;
    // Let a friendly or shy greeting play over the chair without dropping seat ownership.
    if (seated && state === 'seated' && !reaction.away) {
      actor.mixer.play(reaction.upper, .12, true);
      bubble = reason = reaction.text;
      until = Math.max(until, age + durations(reaction.upper));
      lastReaction = { event: type, action: reaction.action };
      return 1;
    }
    signal = { ...reaction, type, at: xyz(at) };
    path = [];
    waiting = 0;
    if (seated) {
      if (!near(seated.seat.standUpPosition, player, .60)) startRising();
    }
    else {
      target = null;
      beginReaction();
    }
    return 1;
  }
  function tick(dt, lang, stopAtRoad, firstPersonEye, playerPosition) {
    age += dt;
    player = playerPosition;
    let speed = 0;
    let motion = 'idle_neutral';
    if (state === 'react') {
      speed = walk(dt, signal.action === 'flee' ? 3.4 : 1.85, stopAtRoad);
      if (speed) motion = signal.base;
      if (age >= until) {
        signal = null;
        bubble = null;
        actor.mixer.play(null, .13, true);
        clearTarget(.45);
      }
    } else if (state === 'stand_up') {
      const progress = Math.max(0, 1 - (until - age) / durations('stand_up'));
      motion = 'stand_up';
      seatPose(riseFrom * (1 - progress));
      if (age >= until) {
        seated = null;
        bubble = null;
        actor.mixer.play(null, .13, true);
        if (signal) beginReaction();
        else clearTarget(.55);
      }
    } else if (seated) {
      motion = state === 'sit_down' ? 'sit_down' : 'sit_idle';
      if (signal && !near(seated.seat.standUpPosition, player, .60)) startRising();
      else if (!present(seated) || occupiedSeat(seated.seat)) {
        startRising();
      } else if (state === 'sit_down') {
        const progress = Math.min(1, 1 - (until - age) / durations('sit_down'));
        seatPose(progress);
        if (age >= until) {
          state = 'seated';
          until = age + 3.2;
          record('seat', seated);
          reason = line('Taking a break.', '找到空座，歇一会儿。');
        }
      } else if (age >= until && !near(seated.seat.standUpPosition, player, .60)) startRising();
    } else if (state === 'approach') {
      if (!available(target)) clearTarget(0);
      else {
        speed = walk(dt, 1.65, stopAtRoad);
        if (speed) motion = 'walk';
        if (waiting > 3.6) {
          failed.set(target.id, age + 7);
          clearTarget(.2);
        } else if (!path.length) {
          const { seat, view, kind } = target;
          if (seat) {
            seated = target;
            actor.anchor.rotation.y = Math.atan2(seat.sitFacing.x, seat.sitFacing.z);
            state = 'sit_down';
            until = age + durations('sit_down');
          } else {
            if (view.lookAt) face(view.lookAt);
            actor.mixer.play(kind === 'operate' ? 'point_at' : 'nod_agree', .14, true);
            state = kind;
            until = age + (kind === 'operate' ? .85 : 1.8);
          }
        }
      }
    } else if (state === 'operate' || state === 'inspect') {
      if (!available(target)) {
        actor.mixer.play(null, .13, true);
        clearTarget(0);
      } else if (age >= until) {
        const reached = near(position, target.view.position, .23) && roomContains(target.room, position);
        const effect = state === 'operate' && reached ? operate(target, position) : null;
        if (effect || state === 'inspect' && reached) record(state, target, effect);
        else failed.set(target.id, age + 7);
        if (effect) reason = effect.type === 'bar_music'
          ? (effect.active ? line('The jukebox is playing.', '点唱机开始播放了。') : line('Music off.', '音乐停了。'))
          : line('Tried the ' + target.label.en + '.', '试过' + target.label.zh + '了。');
        state = 'finish';
        until = age + 1.1;
      }
    } else if (state === 'finish' && age >= until) {
      actor.mixer.play(null, .13, true);
      clearTarget(.55);
    } else if (state === 'looking' && age >= until) choose();

    const clearance = actor.anchor.visible ? .65 : .85;
    actor.anchor.visible = !firstPersonEye || firstPersonEye.y < position.y - .15
      || firstPersonEye.y > position.y + 2.3 || hdist(position, firstPersonEye) > clearance;
    actor.bubble?.draw(bubble?.[lang] ?? '');
    if (!seated && state !== 'react') bubble = null;
    actor.mixer.play(motion, .14);
    actor.mixer.speed = speed || null;
    actor.mixer.groundY = position.y;
    actor.anchor.updateMatrixWorld(true);
    actor.mixer.update(dt, null, { ik: !seated, springs: false,
      posture: { seated: Boolean(seated), moving: speed > 0, mood: signal?.mood } });
  }
  return {
    react, tick,
    occupiesSeat(at) { return Boolean(seated && near(seated.seat.seatPosition, at, .5)); },
    getState(lang = 'en') {
      const room = target?.room;
      return { id: actor.id, model: 'foundry', name: soul.name, gender: soul.gender, position: xyz(position),
        yaw: actor.anchor.rotation.y, state, reason: reason[lang] ?? reason.en,
        target: target && { id: target.id, kind: target.kind, label: target.label[lang] ?? target.label.en },
        targetSlotId: room?.slot.id, moduleId: room?.moduleId, sitting: Boolean(seated),
        inShop: rooms.values().some(item => roomContains(item, position)),
        visited: [...visited], visits: visited.size, reactions,
        lastReaction: lastReaction && { ...lastReaction }, lastAction: history.at(-1) && structuredClone(history.at(-1)),
        history: structuredClone(history),
      };
    },
  };
}
