import { noise2, smoothstep } from '../world/trail.js';

// The two shallow runs lie in the outlet cut into the right bank of the trail.
const outlet = [{ x: 10.61, z: -80 }, { x: 10.38, z: -90.5 }];

export function createWatershed(ctx, output, { random, pan, level, noise, impact }) {
  const bus = ctx.createGain();
  bus.connect(output);
  const loops = [];
  const transients = new Set();
  const seed = Math.floor(random() * 65536);
  const limitHz = hz => Math.min(hz, ctx.sampleRate * .46);
  const drift = (t, speed, salt) => 2 * noise2(t * speed + salt * .137, seed + salt) - 1;

  function filter(type, hz, q) {
    const node = ctx.createBiquadFilter();
    node.type = type;
    node.frequency.value = limitHz(hz);
    node.Q.value = q;
    return node;
  }

  function bufferSource(kind, rate = 1) {
    const source = ctx.createBufferSource();
    source.buffer = noise(kind);
    source.loop = true;
    source.playbackRate.value = rate;
    return source;
  }

  function startLoop(source) {
    loops.push(source);
    source.start(ctx.currentTime, random() * source.buffer.duration);
  }

  function band(kind, highpass, lowpass, rate) {
    const source = bufferSource(kind, rate);
    const lowCut = filter('highpass', highpass, -3);
    const highCut = filter('lowpass', lowpass, -3);
    const amp = ctx.createGain(), position = ctx.createStereoPanner();
    amp.gain.value = 0;
    source.connect(lowCut).connect(highCut).connect(amp).connect(position).connect(bus);
    startLoop(source);
    return { lowCut, highCut, amp, position };
  }

  const forest = [band('pink', 105, 2200, .88), band('pink', 170, 2800, 1.07)];
  const stream = [band('pink', 175, 1750, 1.14), band('white', 520, 3250, .89)];
  const plunge = band('brown', 34, 240, .94);
  const chutes = [band('pink', 118, 2400, .98), band('pink', 204, 3100, .913)];
  const spray = [band('white', 1170, 6100, 1.03), band('white', 1500, 7600, 1.083)];

  // A rocky return arrives separately in each ear. The open pool carries some
  // of the upper spray sound well outside the width of the two direct chutes.
  function rockReturn(chute, spume, delayTime, cutoff, strength) {
    const delay = ctx.createDelay(.12), ledge = ctx.createDelay(.18);
    const high = filter('highpass', 200, -3), low = filter('lowpass', cutoff, -3);
    const scattered = ctx.createGain(), amp = ctx.createGain(), position = ctx.createStereoPanner();
    delay.delayTime.value = delayTime;
    ledge.delayTime.value = delayTime * 1.53;
    scattered.gain.value = .44;
    amp.gain.value = strength;
    chute.amp.connect(delay);
    spume.amp.connect(delay);
    delay.connect(high).connect(low).connect(amp).connect(position).connect(bus);
    delay.connect(ledge).connect(filter('lowpass', 1060, -3)).connect(scattered).connect(high);
    return { position, low, amp, cutoff, strength };
  }
  const returns = [rockReturn(chutes[0], spray[1], .047, 2970, .39),
    rockReturn(chutes[1], spray[0], .073, 2330, .34)];

  // Filtered pressure fluctuations break up the upper falling sheets between
  // the slower changes in discharge. This modulation continues on the audio clock.
  function spatter(voice, rate, hz, depth) {
    const source = bufferSource('brown', rate);
    const motion = filter('lowpass', hz, -5), amount = ctx.createGain();
    const texture = ctx.createGain();
    amount.gain.value = depth;
    source.connect(motion).connect(amount).connect(texture.gain);
    voice.highCut.disconnect(voice.amp);
    voice.highCut.connect(texture).connect(voice.amp);
    startLoop(source);
  }
  spatter(spray[0], .83, 13.7, 2.65);
  spatter(spray[1], 1.17, 18.1, 2.18);
  spatter(stream[1], .72, 8.8, 2.85);

  // The west shore turns the returning wash. Opposite it the pool spills over
  // gravel into the outlet. Both remain fixed in the world through head turns.
  const shores = [
    { x: impact.x - 9.95, z: impact.z + 8.15, bed: band('pink', 245, 3070, .818) },
    { x: 10.81, z: -95.8, bed: band('white', 660, 4310, 1.139) },
  ];

  function shoreAt(shore, state) {
    const d = Math.hypot(shore.x - state.x, shore.z - state.z, state.y - impact.y);
    const level = Math.min(1.12, 12.7 / Math.hypot(d, 6.2)) * Math.exp(-Math.max(0, d - 15) / 28);
    const detail = 1 / (1 + (Math.max(0, d - 10) / 19) ** 1.7);
    return { level, detail };
  }

  function shape(voice, t, volume, hz, bearing) {
    voice.amp.gain.setTargetAtTime(volume, t, .19);
    voice.highCut.frequency.setTargetAtTime(limitHz(hz), t, .23);
    voice.position.pan.setTargetAtTime(bearing, t, .085);
  }

  function outletLevel(source, state) {
    const d = Math.hypot(source.x - state.x, source.z - state.z, state.y - impact.y);
    return Math.exp(-Math.max(0, d - 17) / 30) / (1 + (d / 13) ** 2);
  }

  function mixAt(t, state) {
    const cover = 1 - .58 * smoothstep(58, 87, state.s);
    const breeze = drift(t, .135, 7);
    for (let i = 0; i < forest.length; i++) {
      const side = i ? 1 : -1;
      const patches = drift(t, .37, 18 + i);
      const azimuth = pan(state.x + side * 8, state.z + 4 * Math.sin(state.s * .12 + i * 2.7), state);
      shape(forest[i], t, (.13 + .023 * breeze + .023 * patches) * cover,
        2010 + i * 680 + 410 * breeze + 530 * patches, azimuth * .74);

      const source = outlet[i], flow = outletLevel(source, state);
      const ripples = drift(t, 1.21 + i * .24, 41 + i);
      const channel = drift(t, .36, 44 + i);
      shape(stream[i], t, flow * (.32 + .067 * ripples + .036 * channel),
        680 + flow * (i ? 4650 : 2260) + 230 * ripples + 195 * channel,
        pan(source.x, source.z, state) * .94);
    }

    const d = Math.hypot(impact.x - state.x, impact.y - state.y, impact.z - state.z);
    const distanceGain = Math.min(1.17, 16.6 / Math.hypot(d, 9)) * Math.exp(-Math.max(0, d - 21) / 39);
    const clarity = 1 / (1 + (Math.max(0, d - 12) / 33) ** 1.67);
    // Discharge arrives in uneven slugs. The main fall takes the common mass
    // change, while each shelf fragments its parcel at a different rate.
    const current = drift(t + .43 * drift(t, .27, 73), .157, 65);
    const pressure = .975 + .32 * current + .10 * drift(t, .39, 67);
    const heave = drift(t, .54, 78);
    shape(plunge, t, distanceGain * pressure * (.52 + .067 * heave),
      134 + 107 * clarity + 33 * heave + 28 * current, pan(impact.x, impact.z, state) * .69);

    for (let i = 0; i < chutes.length; i++) {
      const side = i ? 1 : -1;
      const sheet = drift(t, .81 + i * .19, 82 + i);
      const mist = drift(t, .49 + i * .11, 91 + i);
      const churn = drift(t, 1.48 + i * .24, 94 + i);
      const direct = pan(impact.x + side * (i ? 2.2 : 1.6), impact.z - i * 1.1, state);
      const foam = pan(impact.x + side * (i ? 6.4 : 5.8), impact.z + 3.6, state);
      shape(chutes[i], t, distanceGain * (.83 + .17 * clarity) * (.12 + .88 * pressure) *
        ((i ? .50 : .56) + .077 * sheet),
        285 + clarity * ((i ? 2780 : 1960) + 380 * sheet + 310 * current), direct * .93);
      const voice = spray[i];
      voice.lowCut.frequency.setTargetAtTime(limitHz((i ? 1520 : 1060) + 235 * mist), t, .24);
      shape(voice, t, distanceGain * (.08 + .92 * clarity) *
        ((i ? .25 : .28) + .050 * mist + .045 * churn + .031 * current),
        920 + clarity * ((i ? 6600 : 5020) + 810 * mist + 390 * churn), foam * .96);
      const wall = pan(impact.x + side * (i ? 14 : 16), impact.z + 4.8, state);
      const bounce = returns[i], scatter = drift(t, .31 + i * .08, 113 + i);
      bounce.position.pan.setTargetAtTime(wall * .98, t, .12);
      bounce.low.frequency.setTargetAtTime(limitHz(570 + (bounce.cutoff - 570) * clarity + 180 * scatter), t, .28);
      bounce.amp.gain.setTargetAtTime(bounce.strength * (1.30 - .30 * clarity + .18 * scatter), t, .32);

      const shore = shores[i], local = shoreAt(shore, state);
      const slack = drift(t, .36 + i * .11, 127 + i), riffle = drift(t, .78 + i * .27, 145 + i);
      shape(shore.bed, t, local.level * (i ? .31 : .37) * (1 + .63 * slack + .22 * riffle),
        460 + local.detail * (i ? 4080 : 2660) * (.98 + .19 * slack + .13 * riffle),
        pan(shore.x, shore.z, state));
    }
  }

  function emit(source, nodes, destination, at, length) {
    let tail = source;
    for (const node of nodes) tail = tail.connect(node);
    tail.connect(destination);
    transients.add(source);
    source.onended = () => {
      transients.delete(source);
      source.disconnect();
      for (const node of nodes) node.disconnect();
    };
    if (source.buffer) source.start(at, random() * source.buffer.duration);
    else source.start(at);
    source.stop(at + length + .005);
  }

  function playTransient(source, nodes, bearing, at, length) {
    const position = ctx.createStereoPanner();
    position.pan.value = bearing;
    emit(source, [...nodes, position], bus, at, length);
  }

  function strike(at, peak, attack, length) {
    const node = ctx.createGain();
    node.gain.setValueAtTime(0, at);
    node.gain.linearRampToValueAtTime(peak, at + attack);
    node.gain.exponentialRampToValueAtTime(Math.max(.000001, peak * .001), at + length);
    return node;
  }

  function drop(at, bearing, strength, wet) {
    const length = .023 + .032 * random();
    const skin = filter('bandpass', (wet ? 2400 : 3300) + random() * 1800, .85);
    playTransient(bufferSource('white'), [skin, strike(at, strength * .35, .0018, length)], bearing, at, length);
    if (!wet) return;
    // A trapped bubble rings briefly and rises in pitch as the film rebounds.
    const bubble = ctx.createOscillator();
    const pitch = limitHz(820 + random() * 1160), life = .013 + .013 * random();
    bubble.frequency.setValueAtTime(pitch, at);
    bubble.frequency.exponentialRampToValueAtTime(limitHz(pitch * (1.13 + .18 * random())), at + life);
    playTransient(bubble, [strike(at, strength * .049, .0012, life)], bearing, at, life);
  }

  function canopyDrop(at, state) {
    const side = random() < .5 ? -1 : 1;
    const x = state.x + side * (1.2 + random() * 4.8), z = state.z + (random() - .5) * 9;
    const bearing = pan(x, z, state) * .88;
    const strength = level(x, z, state, 4) * (.55 + random() * .56);
    const wet = random() < .57;
    drop(at, bearing, strength, wet);
    if (random() < .26) drop(at + .13 + random() * .32, bearing * .98, strength * .57, wet);
  }

  function foliage(at, state) {
    const side = random() < .5 ? -1 : 1;
    const x = state.x + side * (2 + random() * 6), z = state.z + (random() - .5) * 10;
    const strength = (.30 + random() * .21) * level(x, z, state, 5) * (1 - .46 * smoothstep(61, 87, state.s));
    const length = .72 + 1.12 * random();
    const high = filter('highpass', 660 + 530 * random(), -3);
    const low = filter('lowpass', 2000, -3);
    low.frequency.setValueAtTime(limitHz(1800 + 600 * random()), at);
    low.frequency.exponentialRampToValueAtTime(limitHz(3600 + 1900 * random()), at + length * .41);
    low.frequency.exponentialRampToValueAtTime(limitHz(1650 + 1050 * random()), at + length);
    const envelope = ctx.createGain(), gain = envelope.gain;
    gain.setValueAtTime(0, at);
    const strokes = 3 + Math.floor(random() * 3);
    for (let k = 0; k < strokes; k++) {
      const offset = (k + .12 + .24 * random()) / strokes;
      const lift = strength * (.33 + .67 * random()) * (.54 + .46 * Math.sin(offset * Math.PI));
      gain.linearRampToValueAtTime(lift, at + length * offset);
      gain.exponentialRampToValueAtTime(Math.max(.000001, lift * (.09 + .27 * random())),
        at + length * (k + .77 + .10 * random()) / strokes);
    }
    gain.linearRampToValueAtTime(0, at + length);
    playTransient(bufferSource('white', .83 + random() * .23), [high, low, envelope],
      pan(x, z, state) * .91, at, length);
  }

  function babble(at, state) {
    const source = outlet[random() < .52 ? 0 : 1];
    const strength = outletLevel(source, state);
    if (strength < .035) return;
    const bearing = pan(source.x, source.z + (random() - .5) * 2.8, state) * .94;
    const count = 2 + Math.floor(random() * 3), pitch = 610 + 700 * random();
    let when = at;
    for (let i = 0; i < count; i++) {
      const hz = pitch * (.79 + .43 * random()), life = .047 + .075 * random();
      const cavity = filter('bandpass', hz, 1.6 + random());
      cavity.frequency.setValueAtTime(limitHz(hz), when);
      cavity.frequency.exponentialRampToValueAtTime(limitHz(hz * (1.18 + .39 * random())), when + life);
      playTransient(bufferSource('white'), [cavity, strike(when, strength * (.31 + .34 * random()), life * .17, life)],
        bearing, when, life);
      when += life * (.64 + .61 * random());
    }
  }

  function breakingWash(at, state, side) {
    const shore = shores[side], local = shoreAt(shore, state);
    if (local.level < .022) return;
    const gravel = side === 1;
    const life = gravel ? .22 + .68 * random() ** 1.4 : .61 + 1.06 * random();
    const force = local.level * (.62 + .37 * random());
    const peak = at + life * ((gravel ? .035 : .12) + .13 * random());
    const pitch = (gravel ? 4150 : 2290) + random() * (gravel ? 2150 : 1450);
    const bright = 530 + pitch * local.detail;
    const body = filter('highpass', (gravel ? 460 : 145) + 230 * random(), -3);
    const edge = filter('lowpass', 1000, -3);
    edge.frequency.setValueAtTime(limitHz(bright * .41), at);
    edge.frequency.exponentialRampToValueAtTime(limitHz(bright), peak);
    edge.frequency.exponentialRampToValueAtTime(limitHz(bright * (.33 + .18 * random())), at + life);
    const crest = ctx.createGain(), gain = crest.gain;
    gain.setValueAtTime(0, at);
    gain.linearRampToValueAtTime(force, peak);
    gain.linearRampToValueAtTime(force * (.30 + .20 * random()), at + life * .44);
    gain.linearRampToValueAtTime(force * (.43 + .27 * random()), at + life * (.58 + .13 * random()));
    gain.exponentialRampToValueAtTime(.00001, at + life);
    const destination = shore.bed.position;
    emit(bufferSource(gravel ? 'white' : 'pink', .87 + .21 * random()), [body, edge, crest], destination, at, life);

    if (!gravel) {
      // Foam drains from the cove's rounded stone after the heavier water folds.
      const release = at + life * (.23 + .19 * random()), tail = life * .65;
      const lace = filter('highpass', 950 + 430 * random(), -3);
      const fine = filter('lowpass', 930 + local.detail * (3540 + 1650 * random()), -3);
      emit(bufferSource('white', .94 + .15 * random()),
        [lace, fine, strike(release, force * .84 * local.detail, tail * .24, tail)], destination, release, tail);
    }

    // Individual short crests break around separate stones within the same
    // wash. The submerging air softens and lowers their final scatter.
    const count = 2 + Math.floor(random() * 4);
    for (let k = 0; k < count; k++) {
      const atGrain = at + life * ((k + random()) / count) * .83;
      const span = .026 + .105 * random(), hz = (gravel ? 1470 : 2180) + 3060 * random();
      const widening = filter('bandpass', 650 + local.detail * hz, .86 + random() * .65);
      widening.frequency.setValueAtTime(limitHz(650 + hz * local.detail), atGrain);
      widening.frequency.exponentialRampToValueAtTime(limitHz(460 + hz * (.40 + .29 * random()) * local.detail), atGrain + span);
      const weight = force * (.34 + .42 * random()) * (.22 + .78 * local.detail);
      emit(bufferSource('white'), [widening, strike(atGrain, weight, span * .07, span)], destination, atGrain, span);
    }
  }

  const events = [
    { play: canopyDrop, initial: .8 + 1.5 * random(), interval: () => 3.3 + random() * 6.4 },
    { play: foliage, initial: 2.7 + 1.5 * random(), interval: () => 4.6 + random() * 7.2 },
    { play: babble, initial: .41 + .55 * random(), interval: () => .61 + random() * 1.38 },
    { play: (at, state) => breakingWash(at, state, 0), initial: .41 + .66 * random(),
      interval: () => 1.03 + 2.21 * random() + (random() < .23 ? 1.72 : 0) },
    { play: (at, state) => breakingWash(at, state, 1), initial: .68 + .91 * random(),
      interval: () => .67 + 1.72 * random() + (random() < .21 ? 1.34 : 0) },
  ];
  let through = -Infinity, nextMix = -Infinity, disposed = false;
  function schedule(from, to, state) {
    const start = Math.max(from, through, ctx.currentTime);
    if (disposed || !(start < to)) return;
    nextMix = Math.max(start, nextMix);
    while (nextMix < to) {
      mixAt(nextMix, state);
      nextMix += .14;
    }
    for (const event of events) {
      if (event.next === undefined || event.next < start) event.next = start + event.initial;
    }
    for (;;) {
      let first = events[0];
      for (const event of events) if (event.next < first.next) first = event;
      if (first.next >= to) break;
      first.play(first.next, state);
      first.next += first.interval();
    }
    through = to;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    bus.disconnect();
    for (const source of loops) { source.stop(); source.disconnect(); }
    for (const source of transients) source.stop();
  }

  return { schedule, dispose };
}
