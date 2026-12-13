import { randomStream } from '../procedural.js';
import { pathX, smoothstep, trailWidth } from '../world/trail.js';

const tau = 2 * Math.PI;
const between = (rng, low, high) => low + (high - low) * rng();
const choose = (rng, items) => items[Math.floor(rng() * items.length)];
const childStream = rng => randomStream(Math.floor(rng() * 4294967296));
const bank = (s, across) => ({x: pathX(s) + across, z: -s});

const tableSize = 2048;
const sine = Float32Array.from({length: tableSize + 1}, (_, i) => Math.sin(tau * i / tableSize));
function wave(phase) {
  const index = phase * tableSize;
  const whole = Math.floor(index), i = whole & (tableSize - 1);
  return sine[i] + (index - whole) * (sine[i + 1] - sine[i]);
}

// Pressure changes and opening the beak bend each syllable unevenly. Values
// are pitch ratios at the onset, first attack, body, release and cut-off.
const contours = {
  flute: [.73, .96, 1.024, 1.008, .91],
  hook: [.78, .86, 1.17, 1.25, .84],
  pour: [1.19, 1.23, 1.12, .88, .69],
  dip: [1.09, 1.045, .83, .98, 1.16],
  lift: [.74, .84, .98, 1.20, 1.24],
  tick: [.85, 1.16, 1.07, .91, .70],
  peep: [.79, .99, 1.09, 1.025, .85],
  coo: [.87, .96, 1.008, .99, .89],
  throat: [.76, 1.05, 1.025, .95, .72],
};
const knots = [0, .12, .39, .77, 1];
// Second and third partial, second voice, air, tremolo depth/rate, pitch flutter.
const tracts = {
  whistle: [.16, .045, .026, .09, .07, 12, .009],
  chatter: [.36, .19, .17, .64, .48, 44, .029],
  king: [.23, .065, .059, .33, .13, 24, .016],
  dove: [.34, .10, .024, .16, .06, 8, .005],
  frog: [.72, .46, .16, .45, .83, 47, .035],
};

function shamaSong(rng, register) {
  const notes = [];
  const pitch = register * between(rng, .89, 1.11);
  let time = 0;
  function add(contour, duration, relativePitch, strength, gap, tract = 'whistle') {
    notes.push({time, duration, hz: pitch * relativePitch, contour, tract, strength});
    time += duration + gap;
  }
  const lead = choose(rng, ['flute', 'pour', 'hook', 'lift']);
  if (rng() < .65) {
    add(choose(rng, ['dip', 'lift', 'tick']), between(rng, .071, .142),
      between(rng, .62, .91), between(rng, .40, .71), between(rng, .05, .19));
  }
  add(lead, between(rng, .215, .40), between(rng, .95, 1.07), 1, between(rng, .08, .24));
  if (rng() < .80) {
    const turn = choose(rng, ['dip', 'hook', 'flute', 'pour']);
    add(turn, between(rng, .11, .235), between(rng, .71, 1.16), between(rng, .70, .93),
      between(rng, .035, .18));
  }
  if (rng() < .48) {
    const count = choose(rng, [2, 3, 4, 5]);
    const pace = between(rng, .040, .068);
    const startPitch = between(rng, .63, .91);
    for (let i = 0; i < count; i++) {
      add('tick', pace * between(rng, .79, 1.2), startPitch * (1 - .042 * i) * between(rng, .93, 1.05),
        between(rng, .35, .64) * (1 - i * .055), between(rng, .014, .041), 'chatter');
    }
  } else if (rng() < .50) {
    add(choose(rng, ['pour', 'flute']), between(rng, .13, .29), between(rng, .72, 1.09), .64, 0);
  }
  return notes;
}

function shorterCall(rng, kind, register) {
  const king = kind === 'king', dove = kind === 'dove';
  const count = king ? choose(rng, [1, 1, 2, 2, 3]) : choose(rng, [2, 2, 3, 4]);
  const pitch = register * between(rng, .94, 1.07);
  const notes = [];
  let time = 0;
  for (let i = 0; i < count; i++) {
    const duration = king ? between(rng, .073, .15) : dove ? between(rng, .40, .69) : between(rng, .12, .26);
    const contour = king ? choose(rng, ['peep', 'lift', 'peep']) : dove ? 'coo' : 'throat';
    const strength = dove ? Math.min(1, .58 + i * .19) : i ? between(rng, .65, .91) : 1;
    notes.push({time, duration, hz: pitch * between(rng, .965, 1.035), contour, tract: kind, strength});
    time += duration + (king ? between(rng, .095, .29) : dove ? between(rng, .28, .62) : between(rng, .19, .45));
  }
  return notes;
}

function voiceBuffer(ctx, rate, air, notes, rng) {
  const last = notes[notes.length - 1];
  const buffer = ctx.createBuffer(1, Math.ceil((last.time + last.duration + .004) * rate), rate);
  const samples = buffer.getChannelData(0);
  for (const note of notes) {
    const {time, duration, hz, tract, strength} = note;
    const [h2, h3, alternate, leakage, tremolo, pulseRate, flutter] = tracts[tract];
    const shape = contours[note.contour].map(n => n * between(rng, .982, 1.018));
    const limit = rate * .47 / (hz * Math.max(...shape) * 1.04);
    const second = h2 * smoothstep(1.8, 2.1, limit);
    const third = h3 * smoothstep(2.7, 3.1, limit);
    const fourth = tract === 'frog' ? .24 : 0;
    const offset = Math.round(time * rate), length = Math.floor(duration * rate);
    const attack = duration * between(rng, .08, tract === 'dove' ? .41 : .22);
    const release = duration * between(rng, .16, tract === 'dove' ? .43 : .32);
    const drift = between(rng, .81, 1.20), accent = rng();
    const syllableRate = pulseRate * between(rng, .78, 1.21);
    const sideRatio = tract === 'whistle' ? between(rng, 1.72, 1.93) : between(rng, 1.32, 1.57);
    const fast = 1 - Math.exp(-tau * Math.min(rate * .43, hz * 2.18) / rate);
    const slow = 1 - Math.exp(-tau * Math.min(rate * .33, hz * .78) / rate);
    let phase = rng(), sidePhase = rng(), airIndex = Math.floor(rng() * air.length);
    let upperAir = 0, lowerAir = 0, roughness = 0, segment = 0;
    let priorHz = hz * shape[0], priorPressure = 0;
    // Interpolate the slow syringeal controls. Carrier phase and turbulence
    // continue at audio rate, including through bends and rapid chatter.
    for (let start = 0; start < length; start += 32) {
      const span = Math.min(32, length - start);
      const u = (start + span) / length, t = duration * u;
      while (segment < 3 && u > knots[segment + 1]) segment++;
      const blend = smoothstep(knots[segment], knots[segment + 1], u);
      const contour = shape[segment] + (shape[segment + 1] - shape[segment]) * blend;
      const vibrato = wave(t * 11.7 * drift + .135 * wave(t * 5.1) + accent);
      const frequency = Math.min(rate * .43, hz * contour * (1 + flutter * vibrato * (.22 + .78 * u)));
      const pressure = strength * smoothstep(0, attack, t) * smoothstep(0, release, duration - t)
        * (.72 + .28 * Math.sin(Math.PI * u)) * (1 - .13 * u);
      const movement = 1 - tremolo * (.5 - .5 * wave(t * syllableRate + .18 * wave(t * 7.5) + accent)) ** 1.5;
      const nextPressure = pressure * movement;
      const hzStep = (frequency - priorHz) / span, pressureStep = (nextPressure - priorPressure) / span;
      for (let j = 0; j < span; j++) {
        const breath = air[airIndex++];
        if (airIndex === air.length) airIndex = 0;
        upperAir += fast * (breath - upperAir);
        lowerAir += slow * (breath - lowerAir);
        roughness += .023 * (breath - roughness);
        priorHz += hzStep;
        priorPressure += pressureStep;
        const step = priorHz / rate;
        phase += step * (1 + roughness * (.032 + tremolo * .13));
        sidePhase += step * (sideRatio + .032 * vibrato + roughness * .10);
        const fundamental = wave(phase), cosine = wave(phase + .25);
        const overtone = 2 * fundamental * cosine;
        const partials = second * overtone + third * fundamental * (3 - 4 * fundamental * fundamental)
          + fourth * 2 * overtone * (1 - 2 * fundamental * fundamental);
        const airflow = (upperAir - lowerAir) * leakage * (3.8 - 1.4 * priorPressure);
        samples[offset + start + j] += priorPressure * (.86 * fundamental + (.46 + .51 * priorPressure) * partials
          + alternate * wave(sidePhase) + airflow);
      }
      priorHz = frequency;
      priorPressure = nextPressure;
    }
  }
  return buffer;
}

function insectBuffer(ctx, rate, air, colony, rng) {
  const sustained = colony.kind === 'cicada';
  const cricket = colony.kind === 'cricket';
  const count = sustained ? choose(rng, [1, 1, 2]) : choose(rng, [2, 3, 4, 5]);
  const strokes = [];
  const typicalDuration = sustained ? between(rng, .84, 1.69) : cricket ? between(rng,.058,.103) : between(rng, .096, .20);
  const pause = sustained ? between(rng, .20, .85) : cricket ? between(rng,.21,.42) : between(rng, .14, .36);
  let time = 0;
  for (let i = 0; i < count; i++) {
    const duration = typicalDuration * between(rng, .77, 1.22);
    strokes.push({time, duration});
    time += duration + (i + 1 < count ? pause * between(rng, .70, 1.35) : 0);
  }
  const buffer = ctx.createBuffer(1, Math.ceil(time * rate) + 1, rate);
  const samples = buffer.getChannelData(0);
  for (const stroke of strokes) {
    const frequency = Math.min(rate * .34, colony.register * between(rng, .983, 1.017));
    const radius = sustained ? .86 : .967;
    const ring = 2 * radius * Math.cos(tau * frequency / rate);
    const sideBand = 2 * .91 * Math.cos(tau * Math.min(rate * .43, frequency * 1.26) / rate);
    const toothRate = between(rng, sustained ? 63 : 42, sustained ? 97 : 65);
    const offset = Math.round(stroke.time * rate), length = Math.floor(stroke.duration * rate);
    const edge = between(rng, sustained ? .18 : .08, sustained ? .34 : .19);
    let cursor = Math.floor(rng() * air.length), wing = rng(), carrier = rng(), force = .8;
    let a = 0, b = 0, c = 0, d = 0, jitter = 0;
    for (let i = 0; i < length; i++) {
      const n = air[cursor++];
      if (cursor === air.length) cursor = 0;
      const resonance = (1 - radius) * n + ring * a - radius * radius * b;
      const hiss = .09 * n + sideBand * c - .91 * .91 * d;
      b = a; a = resonance; d = c; c = hiss;
      jitter += .035 * (n - jitter);
      const u = i / length;
      carrier += frequency / rate * (1 + .006 * u + jitter * .12);
      wing += toothRate / rate * (.92 + .19 * u + .04 * wave(u * 1.7));
      if (wing >= 1) { wing--; force = between(rng, .62, 1.08); }
      const strokePulse = (.5 - .5 * wave(wing - .25)) ** 2;
      const envelope = smoothstep(0, edge, u) * smoothstep(0, edge * 1.4, 1 - u);
      const scrape = cricket ? wave(carrier)*.78+resonance*.93+hiss*.23
        : sustained ? resonance * 5.0 + hiss * 2.4 + wave(carrier) * .08
        : resonance * 3.4 + hiss * 1.7 + wave(carrier) * .37;
      samples[offset + i] = envelope * force * (.09 + .91 * strokePulse) * scrape;
    }
  }
  return buffer;
}

export function createBiophony(ctx, output, {random, pan, level, noise, birds}) {
  const rate = Math.min(32000, ctx.sampleRate);
  const air = noise('white').getChannelData(0);
  const live = new Set(), lanes = [];
  const scatter = ctx.createGain(), reflections = [scatter];
  // Irregular first arrivals from tree trunks and canopy. No feedback.
  for (const [time, side, loudness, cutoff] of [
    [.019, -.51, .095, 3550], [.038, .63, .063, 2780], [.074, -.17, .036, 2050],
  ]) {
    const delay = ctx.createDelay(.12), filter = ctx.createBiquadFilter();
    const gain = ctx.createGain(), placement = ctx.createStereoPanner();
    delay.delayTime.value = time; filter.frequency.value = cutoff; filter.Q.value = .59;
    gain.gain.value = loudness; placement.pan.value = side;
    scatter.connect(delay).connect(filter).connect(gain).connect(placement).connect(output);
    reflections.push(delay, filter, gain, placement);
  }

  const nightGains={shama:0,king:0,dove:0,cicada:.045,katydid:1.68,frog:2.1,cricket:1};
  function lane(kind, position, register, spread, volume, reach, rest,dayGain=1) {
    const territory = {kind, position, register, spread, volume, reach, rest,dayGain,nightGain:nightGains[kind],
      rng: childStream(random), next: Infinity, last: -Infinity};
    lanes.push(territory);
    return territory;
  }
  const doves = [
    lane('dove', bank(15, 10.8), 479, 9, .087, 34, [18, 33]),
    lane('dove', bank(53, -11.4), 414, 9, .095, 34, [20, 37]),
  ];
  for (const [i, s, side, register] of [[0,8,-1,2260],[1,37,1,2560],[2,87,1,4470]]) {
    const home = bank(s, side * (trailWidth(s) + .66));
    const visibleBird = () => birds?.()?.[i] ?? home;
    const singer = lane(i === 2 ? 'king' : 'shama', visibleBird, register, 6.7,
      i === 2 ? .193 : .237, i === 2 ? 36 : 42, i === 2 ? [11, 25] : [8, 19]);
    singer.answer = doves[i];
  }
  for (const [s, across, kind, hz] of [
    [-3, 5.2, 'cicada', 5420], [8, -3.7, 'katydid', 6390], [20, 5.8, 'cicada', 4770],
    [29, -4.4, 'katydid', 5710], [38, 4.9, 'cicada', 5950], [49, -4.1, 'katydid', 6190],
    [61, -6.3, 'cicada', 4610], [70, 4.9, 'katydid', 5240], [82, -6.7, 'cicada', 5620],
    [94, -5.3, 'katydid', 6130],
  ]) {
    const long = kind === 'cicada';
    lane(kind, bank(s, across), hz, 4, long ? .032 : .048, 20, long ? [2.8, 6.2] : [1.6, 4.6]);
  }
  for (const [s, across, pitch] of [[69.3,2.1,318],[94.4,2.8,288]]) {
    lane('frog', bank(s, across), pitch, 3.8, .048, 13, [13, 28]);
  }
  for (const [s,side,hz] of [[4,4.1,3480],[22,-3.5,3890],[42,3.9,3270],[62,-3.3,4050],[85,5.1,3610]]) {
    lane('cricket',bank(s,side),hz,4.1,.077,24,[1.4,3.7],0);
  }
  for (const [s,side,hz] of [[10,-6.1,619],[37,4.5,712],[57,-4.6,566]]) {
    lane('frog',bank(s,side),hz,4.3,.033,21,[8.3,17],0);
  }
  const point = source => typeof source.position === 'function' ? source.position() : source.position;
  function space(source, state) {
    const {x, z} = point(source);
    const dx = x - state.x, dz = z - state.z, distance = Math.hypot(dx, dz);
    const audible = 1 - smoothstep(source.reach * .57, source.reach, distance);
    const proximity = level(x, z, state, source.spread);
    const behind = (dx * Math.sin(state.heading) + dz * Math.cos(state.heading)) / Math.max(1, distance);
    const cutoff = (2450 + 11200 * Math.sqrt(proximity)) * (1 - .27 * smoothstep(0, 1, behind));
    const activity=source.dayGain+(source.nightGain-source.dayGain)*(state.night??0);
    return {volume: source.volume * proximity * audible * activity, pan: pan(x, z, state) * .87,
      cutoff: Math.min(ctx.sampleRate * .46, cutoff)};
  }
  function place(voice, state, time, initial) {
    const location = space(voice.lane, state);
    for (const [param, value, prior] of [
      [voice.gain.gain, location.volume, voice.location?.volume],
      [voice.stereo.pan, location.pan, voice.location?.pan],
      [voice.filter.frequency, location.cutoff, voice.location?.cutoff],
    ]) {
      if (initial) param.setValueAtTime(value, time);
      else if (value !== prior) param.setTargetAtTime(value, time, .055);
    }
    voice.location = location;
  }
  let stopped = false, through = null;
  function play(territory, buffer, state, time, reflects) {
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    const gain = ctx.createGain(), stereo = ctx.createStereoPanner();
    filter.Q.value = .61;
    source.buffer = buffer;
    source.connect(filter).connect(gain).connect(stereo).connect(output);
    if (reflects) gain.connect(scatter);
    const voice = {source, filter, gain, stereo, lane: territory, end: time + buffer.duration, start: time};
    live.add(voice);
    place(voice, state, time, true);
    source.onended = () => {
      live.delete(voice);
      for (const node of [source, filter, gain, stereo]) node.disconnect();
    };
    source.start(time);
  }
  function schedule(from, to, state) {
    const start = Math.max(from, through ?? from, ctx.currentTime);
    if (stopped || !(to > start)) return;
    for (const voice of live) {
      if (voice.end > start && voice.start <= start) place(voice, state, start, false);
    }
    for (const territory of lanes) {
      const rng = territory.rng;
      if (through === null) {
        const p = point(territory);
        const near = Math.hypot(state.x - p.x, state.z - p.z) < 20;
        const vocal = territory.kind === 'shama' || territory.kind === 'king';
        const first = vocal && near ? between(rng, .75, 2.5) : territory.kind === 'dove' ? between(rng, 5, 11)
          : territory.kind === 'frog' ? between(rng, 4.5, 12) : between(rng, .12, territory.rest[0]);
        territory.next = start + first;
      } else if (territory.next < start) {
        territory.next = start + between(rng, .08, territory.rest[0]);
      }
    }
    for (;;) {
      const next = lanes.reduce((a, b) => a.next < b.next ? a : b);
      if (next.next >= to) break;
      const time = next.next, rng = childStream(next.rng);
      const insect = next.kind === 'katydid' || next.kind === 'cicada' || next.kind === 'cricket';
      const audible = space(next, state).volume > .00085;
      let duration = insect ? 1.45 : .92;
      if (audible) {
        let buffer;
        if (insect) buffer = insectBuffer(ctx, rate, air, next, rng);
        else {
          const notes = next.kind === 'shama' ? shamaSong(rng, next.register) : shorterCall(rng, next.kind, next.register);
          buffer = voiceBuffer(ctx, rate, air, notes, rng);
        }
        duration = buffer.duration;
        play(next, buffer, state, time, !insect);
        if (next.answer && time - next.answer.last > 12 && next.rng() < .59) {
          next.answer.next = Math.min(next.answer.next, time + duration + between(next.rng, .85, 3.1));
        }
      }
      next.last = time;
      const nightPace=next.kind==='frog'?.55:next.kind==='katydid'?.29:0;
      next.next = time + duration + between(next.rng, ...next.rest)*(1-nightPace*(state.night??0));
    }
    through = to;
  }
  function dispose() {
    stopped = true;
    for (const voice of live) {
      voice.source.stop();
      voice.source.onended();
      voice.source.onended = null;
    }
    for (const node of reflections) node.disconnect();
  }
  return {schedule, dispose};
}
