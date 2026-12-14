import { roomContains } from '../world/world-zones.js';

const lines = {
  mod_corner_cafe: ['An espresso for here, please.', '来杯浓缩，在店里喝。'],
  mod_ramen_shop: ['The broth smells like sesame.', '这锅汤有芝麻香。'],
  mod_retro_arcade: ['One more coin for a high score.', '再投一币，试试破纪录。'],
  mod_laundromat: ['My sheets have one spin left.', '床单还差一次脱水。'],
  mod_barber_shop: ['Just a trim around the ears.', '两鬓稍微修一下。'],
  mod_antique_shop: ['Listen to that old clock.', '听，那座老钟还在走。'],
  mod_convenience_store: ['A cold tea for the walk.', '带瓶冰茶路上喝。'],
  mod_bank_lobby: ['That is my number at the counter.', '柜台叫到我的号了。'],
  mod_afterglow_bar: ['I know this jazz record.', '这张爵士唱片我听过。'],
};
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const dialogue = ([en, zh]) => ({ en, zh });

export function citizenNavigation(grid, walking) {
  const floor = (p) => {
    const y = walking.floorAt(p.x, p.z, (p.y ?? 0) + 0.45, 1.1);
    return Number.isFinite(y) && !walking.blocks({ ...p, y }, 0.27, 1.68) ? { x: p.x, y, z: p.z } : null;
  };
  return {
    floor,
    route(from, to) {
      const goal = floor(to);
      return goal && grid.route(from, goal, { maxVisited: 18000 }).points;
    },
  };
}

export function createCitizenTour({ actor, rooms, grid, walking, town, spawn, occupiedSeat }) {
  const position = actor.position;
  const places = town.roomSlots.map((slot) => rooms.get(slot.id)).filter(Boolean);
  const first =
    places.find((r) => r.slot.id === spawn?.targetSlotId) ??
    places.find((r) => r.moduleId === 'mod_corner_cafe') ??
    places.find((r) => r.moduleId === 'mod_ramen_shop') ??
    places[0];
  let index = Math.max(0, places.indexOf(first));
  let stage = 'approach',
    path = [],
    dwell = 0,
    reaction = 0,
    reactions = 0,
    seat,
    bubble;
  let waiting = 0,
    lookAt,
    returnPath = [];
  let guidance;
  const visited = new Set();
  const crossings = town.roadGraph.nodes.filter((n) => n.neighbors.length >= 3);
  const { floor, route } = citizenNavigation(grid, walking);
  function approach(room) {
    const goal = room.entry.outside;
    // Prefer a marked crossing between distant storefronts.
    const span = distance(position, goal);
    if (span > 17) {
      const nodes = [...crossings].sort(
        (a, b) => distance(position, a) + distance(a, goal) - distance(position, b) - distance(b, goal),
      );
      for (const n of nodes.slice(0, 2)) {
        const horizontal = Math.abs(goal.x - position.x) > Math.abs(goal.z - position.z);
        const near = horizontal ? Math.sign(position.x - n.x) : Math.sign(position.z - n.z);
        if (!near || near === (horizontal ? Math.sign(goal.x - n.x) : Math.sign(goal.z - n.z))) continue;
        for (const side of [-1, 1]) {
          const corner = (k) =>
            horizontal ? { x: n.x + k * 5.55, z: n.z + side * 5.55 } : { x: n.x + side * 5.55, z: n.z + k * 5.55 };
          const a = floor(corner(near)),
            b = floor(corner(-near));
          if (!a || !b || distance(position, a) + distance(b, goal) > span * 1.3) continue;
          const cross = route(a, b),
            before = cross && route(position, a),
            after = before && route(b, goal);
          if (after) return [...before, ...cross, ...after];
        }
      }
    }
    return route(position, goal);
  }
  function nextRoom() {
    guidance = null;
    index = (index + 1) % Math.max(1, places.length);
    path = [];
    returnPath = [];
    seat = null;
    bubble = null;
    stage = 'approach';
    waiting = 0;
  }
  function stand() {
    if (stage === 'seated' && seat) position.copy(seat.standUpPosition);
    seat = null;
  }
  function arrive(room) {
    if (stage === 'approach') {
      path = approach(room);
      if (!path) {
        nextRoom();
        dwell = 0.4;
        return;
      }
      stage = 'walk_to_shop';
    } else if (stage === 'walk_to_shop') {
      path = route(position, room.entry.inside);
      if (!path) {
        nextRoom();
        return;
      }
      stage = 'enter_shop';
    } else if (stage === 'enter_shop') {
      if (!roomContains(room, position)) {
        nextRoom();
        return;
      }
      guidance = null;
      visited.add(room.slot.id);
      bubble = dialogue(lines[room.moduleId] ?? ['I like this room.', '这间屋子布置得真好。']);
      const seats = [...(room.affordances?.seats ?? [])]
        .filter((s) => !occupiedSeat?.(s))
        .sort((a, b) => distance(position, a.standUpPosition) - distance(position, b.standUpPosition));
      for (const candidate of seats) {
        const points = route(position, candidate.standUpPosition);
        if (points) {
          seat = candidate;
          path = points;
          stage = 'seek_seat';
          return;
        }
      }
      const counters = (room.snapshot?.objects ?? []).filter((o) =>
        /counter|cashier|checkout|register|cabinet|display|arcade|washer/i.test(o.sourceNodeName),
      );
      const viewpoints = counters
        .flatMap((o) => o.approachPoints)
        .filter((p) => p && roomContains(room, p.position))
        .sort((a, b) => distance(position, a.position) - distance(position, b.position));
      for (const view of viewpoints) {
        const points = route(position, view.position);
        if (points) {
          // Reuse the verified approach in reverse to reach the doorway after browsing.
          returnPath = [position.clone(), ...points].reverse().slice(1);
          path = points;
          lookAt = view.lookAt;
          stage = 'approach_counter';
          return;
        }
      }
      stage = 'browse';
      dwell = 3;
    } else if (stage === 'approach_counter') {
      if (lookAt) actor.anchor.rotation.y = Math.atan2(lookAt.x - position.x, lookAt.z - position.z);
      stage = 'browse';
      dwell = 3;
    } else if (stage === 'seek_seat') {
      if (occupiedSeat?.(seat)) {
        seat = null;
        stage = 'browse';
      } else {
        position.set(seat.seatPosition.x, seat.standUpPosition.y, seat.seatPosition.z);
        actor.anchor.rotation.y = Math.atan2(seat.sitFacing.x, seat.sitFacing.z);
        stage = 'seated';
      }
      dwell = 3;
    } else if (stage === 'seated' || stage === 'browse') {
      stand();
      const exit = returnPath.length ? route(returnPath.at(-1), room.entry.outside) : undefined;
      path = exit ? [...returnPath, ...exit] : (route(position, room.entry.outside) ?? []);
      returnPath = [];
      stage = 'leave_shop';
      bubble = null;
    } else nextRoom();
  }
  function guide(id, line, pickup, remaining = 100) {
    const goal = places.findIndex((r) => r.slot.id === id);
    if (goal < 0) return;
    stand();
    const current = places.find((r) => roomContains(r, position));
    const exit = current && route(position, current.entry.outside);
    if (current && !exit) {
      nextRoom();
      return;
    }
    index = goal;
    path = exit ?? [];
    returnPath = [];
    stage = 'approach';
    waiting = 0;
    dwell = 0.75;
    const meeting = pickup && rooms.get(pickup)?.entry.outside;
    if (meeting && distance(position, meeting) > 1) {
      const approachPickup = route(path.at(-1) ?? position, meeting);
      if (approachPickup) path.push(...approachPickup);
      else pickup = null;
    } else pickup = null;
    guidance = { line, pickup, remaining };
    bubble = line;
    actor.mixer.play('wave_greet', 0.1, true);
  }
  return {
    guide,
    skipMeeting() {
      if (guidance?.pickup) guide(places[index].slot.id, guidance.line, null, guidance.remaining);
    },
    tick(dt, lang, stopAtRoad, firstPersonEye = null) {
      if (guidance && (guidance.remaining -= dt) <= 0) nextRoom();
      let speed = 0;
      const room = places[index];
      if (reaction > 0) {
        reaction = Math.max(0, reaction - dt);
        if (!reaction) {
          if (guidance) guide(places[index].slot.id, guidance.line, guidance.pickup, guidance.remaining);
          else bubble = null;
          actor.mixer.play(null, 0.14, true);
        }
      } else if (dwell > 0) dwell -= dt;
      else if (room) {
        if (!path?.length && guidance?.pickup) {
          guidance.pickup = null;
          dwell = .85;
          actor.mixer.play('wave_greet', .1, true);
        } else if (!path?.length) arrive(room);
        else {
          const goal = path[0],
            gap = distance(position, goal);
          const step = Math.min(gap, dt * 1.65),
            t = step / Math.max(gap, 0.0001);
          const next = floor({
            x: position.x + (goal.x - position.x) * t,
            y: position.y,
            z: position.z + (goal.z - position.z) * t,
          });
          if (next && !stopAtRoad(position, next, goal)) {
            if (gap > 0.01) actor.anchor.rotation.y = Math.atan2(goal.x - position.x, goal.z - position.z);
            position.copy(next);
            speed = step / dt;
            waiting = 0;
            if (gap <= step + 0.001) path.shift();
          } else if ((waiting += dt) > 5) {
            nextRoom();
          }
        }
      }
      // A wider exit radius keeps the mesh and its bubble from flickering at the boundary.
      const clearance = actor.anchor.visible ? 0.65 : 0.85;
      actor.anchor.visible =
        !firstPersonEye ||
        firstPersonEye.y < position.y - 0.15 ||
        firstPersonEye.y > position.y + 2.3 ||
        distance(firstPersonEye, position) > clearance;
      actor.bubble?.draw(bubble?.[lang] ?? '');
      actor.mixer.play(speed ? 'walk' : stage === 'seated' ? 'sit_idle' : 'idle_neutral', 0.16);
      actor.mixer.speed = speed || null;
      actor.mixer.groundY = position.y;
      actor.anchor.updateMatrixWorld(true);
      actor.mixer.update(dt, null, {
        ik: stage !== 'seated',
        springs: false,
        posture: { seated: stage === 'seated', moving: speed > 0 },
      });
    },
    react(type, at) {
      stand();
      if (stage === 'seated' || stage === 'seek_seat') {
        stage = 'browse';
        path = [];
        dwell = 0.4;
      }
      reaction = 2.5;
      reactions++;
      bubble = dialogue(
        type === 'alarm' ? ['Was that the alarm?', '警报响了？'] : ['Hey, I heard you!', '听见了，我让一下！'],
      );
      const direction = Math.atan2(at.x - position.x, at.z - position.z);
      actor.anchor.rotation.y = direction;
      const retreat = floor({
        x: position.x - Math.sin(direction) * 0.22,
        y: position.y,
        z: position.z - Math.cos(direction) * 0.22,
      });
      if (retreat && Math.abs(retreat.y - position.y) < 0.12) position.copy(retreat);
      actor.mixer.play('wave_greet', 0.1, true);
      return 1;
    },
    getState() {
      const room = places[index];
      return {
        id: actor.id,
        position: { x: position.x, y: position.y, z: position.z },
        yaw: actor.anchor.rotation.y,
        state: reaction > 0 ? 'react_to_horn_or_alarm' : stage,
        guiding: Boolean(guidance),
        pickupSlotId: guidance?.pickup,
        targetSlotId: room?.slot.id,
        moduleId: room?.moduleId,
        inShop: Boolean(room && roomContains(room, position)),
        sitting: stage === 'seated',
        bubble: bubble && { ...bubble },
        visited: [...visited],
        visits: visited.size,
        reactions,
        model: 'office_glb',
      };
    },
  };
}
