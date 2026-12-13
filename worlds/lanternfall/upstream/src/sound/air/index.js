import { airBus, random } from './acoustics.js';

// Frame times come from Film. The boundary layer is continuous from entry to
// thin air; clouds, lightning, bow shocks and wave crests each excite it anew.
function flow(bus, { t, strength, pan }, marks) {
  const { band, burst } = bus;
  const { cloud, sea, climb, exit, thin } = marks;
  // Key times in seconds. The front of the pressure field stays coherent
  // between ears. Turbulence sheds along either side of the cockpit.
  const path = [
    [t,              0,   72, pan],
    [t + 0.21,     0.32,  91, pan],
    [t + 0.63,     0.75, 104,  0.09],
    [cloud - 0.82, 1.22, 145, -0.06],
    [cloud - 0.55, 1.34, 128, -0.09],
    [cloud - 0.15, 0.76, 116,  0.06],
    [cloud + 0.12, 1.17, 100,  0.01],
    [cloud + 0.55, 0.68,  83, -0.08],
    [sea - 1.25,   1.00, 108, -0.02],
    [sea - 0.67,   0.65,  88,  0.04],
    [sea - 0.22,   1.03, 120,  0.08],
    [sea + 0.07,   0.48,  76,  0.04],
    [sea + 0.74,   0.84,  87, -0.09],
    [sea + 1.34,   0.37,  94, -0.02],
    [sea + 1.88,   0.96,  98,  0.09],
    [sea + 2.53,   0.55, 105,  0.02],
    [climb - 1.36, 0.33,  84, -0.07],
    [climb - 0.41, 1.25, 125, -0.02],
    [climb + 0.07, 1.48, 142,  0.03],
    [exit - 0.21,  0.92, 116,  0.06],
    [exit + 0.19,  1.12,  94,  0.02],
    [thin - 0.65,  0.51,  79, -0.03],
    [thin - 0.14,  0.15,  76, -0.01],
    [thin + 0.13,  0,     68,  0]
  ];
  const layer = (amp, hz, side = 0) =>
    path.map(([at, v, f, p]) => [at, v * amp * strength, f * hz, p + side]);
  band(0x32470297, 1.12, 0.74, layer(0.045, 1));
  band(0x73d92a0f, 1.48, 0.86, layer(0.026, 2.4));
  band(0xa4f4abe3, 0.92, 0.95, layer(0.018, 4.7, -0.87));
  band(0x3c077f85, 1.05, 0.92, layer(0.018, 5.2,  0.87));
  // Flutter as the compression sheath forms and separates from the canopy.
  burst(0x74fb2, t, 0.046, 0.75, 0.021 * strength, 410, 1.2, pan);
  burst(0x9ebe8, t + 0.23, 0.6, 1.36, 0.035 * strength, 840, 1.7, 0.31, -0.74);
  const rand = random(0x1653dfe4);
  for (let s = t + 0.48; s < cloud; s += 0.038 + rand() * 0.091) {
    burst(Math.floor(rand() * 0x7fffffff), s, 0.015 + 0.024 * rand(), 0.08 + 0.21 * rand(),
      (0.016 + 0.031 * rand()) * strength, 58 + 158 * rand(), 1.87, 0.8 * rand() - 0.4);
  }
}

function storm(bus, cue, seed, ascending) {
  const { t, pan, strength: s } = cue;
  const { burst, droplets } = bus;
  if (cue.type === 'cloud') {
    burst(seed, t, 0.014, 0.57, 0.076*s, 92, 1.08, pan);
    burst(seed + 1, t, 0.065, 0.86, 0.041*s, 512, 1.13, pan - 0.4, 0.89);
    burst(seed + 2, t + 0.058, 0.096, 0.61, 0.04*s, 928, 0.92, pan + 0.7, -1.25);
    if (ascending) droplets(seed + 3, t, t + 0.45, 165, 0.041*s, -0.3, 0.6);
  } else if (cue.type === 'rain') {
    // Dense sheets pass across the glazing. A separate sparse population
    // leaves individual, heavier drops audible between sheets.
    burst(seed + 5, t, 0.003, 0.034, 0.036*s, 1080, 2.5, -0.35);
    droplets(seed, t, t + 2.01, 257, 0.045*s, -0.37, 0.68);
    droplets(seed + 1, t, t + 1.52, 78, 0.067*s, 0.32, -0.49);
    droplets(seed + 2, t + 0.9, t + 1.91, 424, 0.033*s, 0.46, -0.96);
    burst(seed + 3, t, 0.07, 1.56, 0.024*s, 1230, 1.2, -0.69, 0.81);
    burst(seed + 4, t, 0.44, 1.57, 0.022*s, 1130, 1.3, 0.68, -0.71);
  } else {
    const rand = random(seed);
    // Direct pressure front, branching crackle, delayed rolls. Air and the
    // canopy filter out the brittle high end, especially on the far returns.
    bus.front(t, 0.16*s, 0.026, pan * 0.4);
    burst(seed, t, 0.008, 0.32, 0.092*s, 244, 0.91, pan, -pan * 0.75);
    burst(seed + 1, t + 0.009, 0.041, 0.82, 0.118*s, 84, 1.1, pan * 0.5);
    for (let i = 0; i < 6; i++) {
      const dt = 0.011 + 0.19 * rand() ** 2;
      burst(seed + i + 2, t + dt, 0.005 + 0.012 * rand(), 0.055 + 0.125 * rand(),
        s * (0.027 + 0.018 * rand()), 325 + 625 * rand(), 0.91, pan + 0.58 * rand() - 0.29);
    }
    for (let i = 0; i < 7; i++) {
      const dt = 0.17 + 0.11 * i + 0.087 * rand();
      burst(seed + i + 9, t + dt, 0.031 + 0.085 * rand(), 0.45 + 0.52 * rand(),
        0.065 * s * Math.exp(-dt * 1.8), 55 + 98 * rand(), 1.3, pan * 0.36 + 1.08 * rand() - 0.54);
    }
  }
}

function coast(bus, cue, seed, end) {
  const { t, pan, strength: s } = cue;
  const { band, burst, droplets } = bus;
  if (cue.type === 'sea') {
    // A reflected wash rakes back and forth at wave height under both wings.
    // An independent fine layer follows the first crest and the pull-up.
    for (const d of [-1, 1]) {
      band(seed + d, 1.1, 0.98, [
        [t, 0, 560, pan],
        [t + 0.061, 0.049*s, 730, d * 0.62],
        [t + 0.28, 0.035*s, 430, d * 0.87],
        [t + 0.59, 0.009*s, 220, d * 0.65],
        [t + 0.91, 0.022*s, 480, d * 0.84],
        [t + 1.58, 0.016*s, 640, d * 0.71 - 0.16],
        [t + 2.17, 0.025*s, 317, d * 0.84 + 0.12],
        [t + 2.73, 0.037*s, 455, d * 0.67 + 0.26],
        [t + 2.95, 0.009*s, 290, d * 0.82],
        [end - 0.11, 0.014*s, 310, d * 0.72],
        [end + 0.11, 0.029*s, 489, d * 0.74],
        [end + 0.46, 0, 230, d * 0.61]
      ]);
    }
    burst(seed + 3, t, 0.046, 0.74, 0.053*s, 137, 1.5, pan);
    droplets(seed + 4, t, t + 0.64, 186, 0.036*s, 0, -0.45);
    burst(seed + 5, end - 0.2, 0.21, 0.46, 0.034*s, 1090, 0.89, -0.62, 1.49);
    const rand = random(seed ^ 0x72a8ed09);
    for (let at = t + 0.09; at < end - 0.21; at += 0.052 + 0.18 * rand()) {
      const d = rand() < 0.5 ? -1 : 1;
      burst(Math.floor(rand() * 0x7fffffff), at, 0.016 + 0.03 * rand(), 0.078 + 0.19 * rand(),
        (0.011 + 0.029 * rand()) * s, 587 + 739 * rand(), 1.4, d * 0.78, -1.58 * d);
    }
  } else if (cue.type === 'spray') {
    burst(seed, t, 0.068, 0.49, 0.024*s, 405, 1.2, pan, -0.55 * pan);
    burst(seed + 1, t, 0.094, 0.48, 0.066*s, 930, 0.94, pan, -1.6 * pan);
    droplets(seed + 2, t, t + 0.49, 337, 0.079*s, pan, -1.55*pan);
    burst(seed + 3, t + 0.09, 0.075, 0.31, 0.042*s, 1310, 1.24, pan * 0.77, -pan);
  } else {
    // Close fireball: the front reaches the near side first. The blast then
    // opens out in stereo as reflections reach us from the stack and water.
    bus.front(t, 0.22*s, 0.019, pan * 0.6);
    burst(seed, t, 0.009, 0.37, 0.115*s, 214, 1.14, pan, -pan);
    burst(seed + 1, t, 0.015, 0.64, 0.134*s, 69, 1.23, pan * 0.4);
    burst(seed + 2, t + 0.048, 0.038, 0.77, 0.084*s, 455, 0.87, pan, -1.19);
    burst(seed + 3, t + 0.083, 0.138, 0.82, 0.074*s, 138, 1.16, -pan, 0.71);
    burst(seed + 4, t + 0.125, 0.068, 1.1, 0.056*s, 61, 1.19, 0.11);
    const rand = random(seed);
    for (let i = 0; i < 29; i++) {
      const dt = 0.036 + 0.74 * rand() ** 2;
      burst(seed + i + 5, t + dt, 0.002 + 0.013 * rand(), 0.029 + 0.107 * rand(),
        0.035 * s * Math.exp(-dt * 2.4), 500 + 700 * rand(), 1.48, pan * 0.72 + rand() - 0.69);
    }
  }
}

function compression(bus, {t, strength: s, pan}, seed, climbing) {
  const w = climbing ? 0.034 : 0.025;
  bus.front(t, 0.26*s, w, pan);
  bus.front(t + w + 0.047, 0.14*s, 0.023, pan + 0.09);
  bus.burst(seed, t, 0.009, 0.48, 0.117*s, 85, 1.53, pan);
  bus.burst(seed + 1, t, 0.017, 0.32, 0.066*s, 286, 1.11, pan - 0.17, 0.64);
  bus.burst(seed + 2, t + w, 0.046, 0.61, 0.054*s, 69, 1.17, pan * 0.53);
  bus.burst(seed + 3, t + w, 0.11, 0.42, 0.036*s, 683, 1.14, pan + 0.71, -1.45);
}

export function renderAir(cues, { sampleRate = 48000, duration = 48 } = {}) {
  const bus = airBus(sampleRate, duration);
  const time = (type, fallback, min = 0) =>
    cues.find(c => c.type === type && c.t >= min)?.t ?? fallback;
  const start = time('entry', 12.1);
  const end = Math.min(time('airglow', 23.98), time('contrailEnd', 22.88) + 0.15);
  const marks = {
    cloud: time('cloud', 14),
    sea: time('sea', 16.36),
    climb: time('boom', 20.68, 20),
    exit: time('cloud', 21.37, 20),
    thin: time('contrailEnd', 22.88)
  };
  const turn = time('burn', 20, 19);
  for (const cue of cues) {
    const {t, type, source} = cue;
    if ((source && source !== 'air') || t < start || t >= end) continue;
    const seed = Math.imul(Math.round(t * 60) + 1, 0x1b873593);
    const event = { strength: 1, pan: 0, ...cue };
    if (type === 'entry') flow(bus, event, marks);
    if (type === 'rain' || type === 'cloud' || type === 'thunder') storm(bus, event, seed, t >= turn);
    if (type === 'spray' || type === 'sea' || type === 'fireball') coast(bus, event, seed, turn);
    if (type === 'boom') compression(bus, event, seed, t >= turn);
  }
  return bus.finish(start, end, 1.105);
}
