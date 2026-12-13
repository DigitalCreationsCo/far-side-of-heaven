/*
 * LANTERNFALL | Warden pilot's structure-borne stem.
 * Only hero hardware and contact with this hull excite these resonators.
 * No exterior sound source, air bed, score or fold synthesizer lives here.
 */
const tau = Math.PI * 2;
const clamp = x => Math.min(1, Math.max(0, x));
const stereo = x => Math.max(-1, Math.min(1, x));
function smooth(x) {
  x = clamp(x);
  return x * x * (3 - 2 * x);
}

function noise(seed) {
  let n = seed || 1;
  return () => {
    n ^= n << 13; n ^= n >>> 17; n ^= n << 5;
    return n / 2147483648;
  };
}

// Constant-variance bandpass. Uniform excitation in [-1,1] gives unit RMS
// independently of sample rate or Q. Each resonator owns its own state.
function band(sr, hz, q) {
  const w = tau * hz / sr;
  const a = Math.sin(w) / (2 * q);
  const gain = Math.sqrt(3 * a / (1 + a));
  const c = 2 * Math.cos(w) / (1 + a), r = (a - 1) / (1 + a);
  let u = 0, v = 0;
  return x => {
    const p = x * gain, y = p + u;
    u = c * y + v;
    v = r * y - p;
    return y;
  };
}

// The drive control track is much slower than the audio rate. All knots in
// the film (including the first engine command) sit on 60 Hz frame edges.
function transport(cues, duration) {
  const m = Math.round(duration * 240);
  const commands = cues.filter(c => c.type === 'engine');
  const burns = cues.filter(c => c.type === 'burn');
  const folds = cues.filter(c => c.type === 'fold');
  const power = new Float32Array(m + 1);
  const gain = new Float32Array(m + 1);
  const previous = commands.at(-1)?.strength ?? .48;
  for (let i = 0; i < m; ++i) {
    const t = i * duration / m;
    let load = previous, volume = 1;
    for (const c of commands) {
      if (c.t > t) break;
      load += (c.strength - load) * smooth((t - c.t) / .28);
    }
    for (const c of burns) {
      const u = (t - c.t + duration) % duration;
      load += c.strength * .74 * smooth(u / .155) * (1 - smooth((u - .31) / 1.65));
    }
    // Drop engine energy below the drive swell. The swell itself is a
    // separate stem. At the top of the ascent only a valve knock remains.
    for (const c of folds) {
      const u = (t - c.t + duration) % duration;
      volume *= 1 - .80 * smooth(u / .4) * (1 - smooth((u - .56) / .53));
    }
    volume *= 1 - .966 * smooth((t - 23.3) / 2.2) * (1 - smooth((t - 26.96) / .46));

    power[i] = load;
    gain[i] = volume;
  }
  power[m] = power[0];
  gain[m] = gain[0];
  return { power, gain, m };
}

function engines({left, right, sr, n}, cues) {
  const duration = n / sr;
  const {power, gain, m} = transport(cues, duration);
  const keel = band(sr, 55, 1.44), brace = band(sr, 126, 1.96);
  const floor = band(sr, 247, 3.1), pulse = band(sr, 4.9, .81);
  const port = [band(sr, 168, 2.8), band(sr, 424, 3.5), band(sr, 831, 2.7)];
  const starboard = [band(sr, 172, 3.1), band(sr, 411, 3.8), band(sr, 872, 2.5)];
  const d = tau * Math.round(36.7081 * duration) / n;
  const a = tau * Math.round(110 * duration) / n;
  const split = tau * Math.round(1.1 * duration) / n;
  const drift = tau * Math.round(.438 * duration) / n;
  const flutter = tau * Math.round(8.67 * duration) / n;
  const lp = 1 - Math.exp(-tau * 387 / sr);
  let pressure = 0;

  // Pre-roll the end of the loop using the exact same random sequence as
  // the final pass. The slowest mode settles > 16 time constants by sample 0.
  const warm = Math.min(n, Math.round(sr * 1.1));
  const seed = 0xb826d9;
  let white = noise(seed);
  for (let i = -warm; i < n; ++i) {
    if (i === n - warm) white = noise(seed);
    const j = i < 0 ? n + i : i;
    const k = j * m / n, h = Math.floor(k), b = k - h;
    const p = power[h] + b * (power[h + 1] - power[h]);
    const v = gain[h] + b * (gain[h + 1] - gain[h]);
    const core = white(), l = white(), r = white();
    const jitter = pulse(white());
    // Both engines couple to the same keel. Low frequencies stay central.
    const pump = .044 * keel(core) + .021 * brace(core) + .012 * floor(core);
    pressure += lp * (pump - pressure);
    const w = Math.sin(j * drift);
    const rot = j * a + jitter * .125;
    const drone = .012 * Math.sin(j * d + .61 * w + jitter * .19)
                + .007 * Math.sin(rot + w) + .004 * Math.sin(rot * 2 + j * split - 2 * w);
    const load = (.38 + p * .85) * v;
    const centre = load * ((1 + .086 * jitter) * pressure + drone);
    const flex = (.53 + p * .67) * (1 + .14 * Math.sin(j * flutter + w));
    const ls = load * (.013 * port[0](l) + flex * (.009 * port[1](l) + .005 * port[2](l)));
    const rs = load * (.013 * starboard[0](r) + flex * (.009 * starboard[1](r) + .005 * starboard[2](r)));
    if (i >= 0) {
      left[i]  = centre + .91 * ls + .19 * rs;
      right[i] = centre + .19 * ls + .91 * rs;
    }
  }
}

// Damped body modes: frequency (Hz), relative drive, time constant (s).
// Broad low modes belong to the common frame, higher ones to local parts.
const frame = [[58,.85,.105],[92,-.54,.076],[147,.39,.066],[213,.34,.050],
  [335,-.27,.032],[449,.22,.055],[628,.13,.035]];
const valve = [[99,.66,.065],[156,.64,.041],[246,-.52,.049],[302,.52,.023],
  [479,-.36,.033],[699,.29,.017],[1127,.21,.021]];
const hatch = [[135,.43,.078],[228,.63,.051],[285,.48,.061],[457,-.56,.029],
  [521,.3,.079],[812,.32,.055],[1017,-.25,.034],[1294,.12,.022]];
const canopy = [[262,.42,.031],[388,-.33,.038],[516,.6,.045],[776,.44,.069],
  [949,-.43,.049],[1283,.3,.042],[1523,.26,.035],[1767,.2,.019]];
const rib = [[138,.41,.073],[205,.49,.056],[310,.56,.046],[413,-.56,.037],
  [594,.42,.04],[893,-.25,.046],[1044,.24,.021]];

// The hatch has many small rollers. The sliding assembly under the nose
// has a longer, more resonant pair of guides. Separate high-mid signatures
// keep the two mechanisms identifiable over the orchestra on a phone.
const roller = [[493,.48,.019],[739,-.49,.026],[936,.51,.018],[1168,.54,.023],
  [1372,-.31,.031],[1482,.23,.014]];
const guide = [[405,.49,.043],[647,-.68,.071],[709,.58,.064],[904,.44,.049],
  [1113,-.38,.053],[1361,.22,.027]];

function excite(bus, cue) {
  const {left, right, sr, n} = bus;
  const {type, t, strength: s, pan: p} = cue;
  const start = Math.round(t * sr);
  // A new or retimed cue cannot reshuffle the timbre of unrelated contacts.
  let seed = Math.imul(1 + Math.round(t * 60), 0x85ebca6b);
  for (let j = 0; j < type.length; ++j) seed = Math.imul(seed ^ type.charCodeAt(j), 0x1000193);
  const rnd = noise(seed);
  // Lift the small contacts once the battle orchestra enters. The engine
  // bed, drive changes and exposed RCS valve in the breath stay untouched.
  const battle = smooth((t - 28.3) / .7) * (1 - smooth((t - 40) / .55));
  const lift = type === 'burn' ? 1 : 10 ** (2.45 * battle / 20);
  const level = s * lift * (1 - .76 * smooth((t - 25.3) / .4) * (1 - smooth((t - 26.8) / .2)));
  const pitch = 1 + .053 * rnd();
  const origin = dt => (start + Math.round(dt * sr)) % n;

  // Modal strike. The first mode always starts at the cue sample. An
  // irregular polarity pattern and separately damped partials describe
  // changes of contact position, without shifting the hull's pitch.
  function strike(dt, body, amp, pan, tune = 1, life = 1, attack = .0024) {
    for (const [freq, peak, decay] of body) {
      const hz = freq * tune * pitch * (1 + .012 * rnd());
      const w = tau * hz / sr;
      const samples = sr * decay * life * (1 + .18 * rnd());
      const count = Math.round(samples * 7), taper = 1 / samples;
      const radius = Math.exp(-taper);
      const a = 2 * radius * Math.cos(w), b = -radius * radius;
      const width = Math.min(.88, hz / 440);
      const balance = stereo(width * (pan * .88 + .10 * rnd()));
      const g = amp * peak * level * (1 + .23 * rnd());
      const gl = g * Math.sqrt(1 - balance), gr = g * Math.sqrt(1 + balance);
      const fade = 1 / (attack * sr);
      let v0 = 0, v1 = Math.sin(w), j = origin(dt);
      for (let i = 0; i < count; ++i) {
        const x = v1 * smooth(i * fade) * Math.min(1, (count - i) * taper);
        left[j] += x * gl;
        right[j] += x * gr;
        const next = a * v1 + b * v0;
        v0 = v1; v1 = next;
        if (++j === n) j = 0;
      }
    }
  }

  // The noisy component is transmitted through a bracket / panel, it never
  // represents an audible plume, fly-by, explosion or other exterior event.
  function rub(dt, hz, q, amp, pan, attack, decay) {
    const f = band(sr, hz * pitch, q);
    const drive = noise((rnd() * 2147483648) | 0);
    const balance = stereo(pan * Math.min(.79, hz / 420));
    const gl = level * amp * Math.sqrt(1 - balance), gr = level * amp * Math.sqrt(1 + balance);
    const count = Math.round((attack + 7 * decay) * sr);
    const rise = attack * sr, fall = Math.exp(-1 / (decay * sr));
    let j = origin(dt), env = 1;
    for (let i = 0; i < count; ++i) {
      if (i > rise) env *= fall;
      const x = f(drive()) * smooth(i / rise) * env * Math.min(1, (count - i) / (decay * sr));
      left[j] += gl * x;
      right[j] += gr * x;
      if (++j === n) j = 0;
    }
  }

  switch (type) {
    case 'rcs': {
      const stop = .09 + .089 * s + .018 * rnd();
      strike(0, valve, .136, p);
      rub(0, 400, 1.5, .049, p, .004, .044);
      rub(.003, 130, 1.6, .085, p, .013, .063);
      strike(.008, frame, .093, p, 1.07, .74);
      strike(stop, valve, .071, p, 1.13, .71);
      rub(stop, 734, 1.5, .023, p, .003, .021);
      if (battle) strike(stop + .006, roller, .044 * battle, p, .98, .77, .0017);
      break;
    }
    case 'ping': {
      const impact = .97 + .18 * rnd();
      // Fine plume grains have much shorter contacts than the hard flakes
      // encountered in the rings. Battle debris also excites deeper ribs.
      const grain = t >= 5 && t < 11;
      strike(0, canopy, .137, p, impact, grain ? .68 : 1.13, .0014);
      strike(.002, hatch, grain ? .077 : .105, p, 1.02, grain ? .60 : .94);
      rub(0, 906, 1.49, .093, p, .002, .019);
      rub(.004, 284, 1.82, .066, p, .005, .041);
      if (battle) strike(.011, rib, .068 * battle, p, .96, 1.12, .0035);
      // The first fleck carries the cue. A short fan of loose grains
      // follows the local pan into the adjacent transparent panel.
      for (let k = 1; k <= 4; ++k) {
        const u = .013 * k * Math.sqrt(k) + .008 * rnd();
        strike(u, canopy, .049 / Math.sqrt(k), p * (1 - k * .12),
               1 + .27 * rnd(), .53, .0017);
      }
      break;
    }
    case 'creak': {
      const side = p || .52 * rnd();
      const length = .28 + .31 * s + .11 * rnd();
      rub(0, 176, 3, .061, side, .014, length * .51);
      rub(.016, 387, 5.6, .032, side, .082, length * .27);
      strike(0, rib, .061, side, .94, 1.39, .004);
      // Stick-slip as the loaded joint settles. The slips slow and spread,
      // pulling a short, ragged groan down into individual bolt ticks.
      for (let u = .008; u < length; ) {
        const k = u / length, g = .045 * (1 - .47 * k) * (.94 + .54 * rnd());
        const pan = side + .20 * rnd();
        strike(u, rib, g, pan, .94 + .087 * rnd(), .52, .002);
        if (rnd() > 0) strike(u + .002, hatch, .48 * g, pan, 1 + .08 * rnd(), .32);
        u += (.009 + .069 * k * k) * (1 + .49 * rnd());
      }
      strike(length + .053, rib, .037, -side, 1.08, .72);
      break;
    }
    case 'burn':
      strike(0, frame, .087, p, .93, 1.45, .006);
      rub(0, 86, 1.68, .069, p, .014, .35);
      rub(.038, 323, 2.1, .033, -.29, .094, .21);
      rub(.051, 381, 2.3, .03, .29, .116, .24);
      break;
    case 'rail':
      strike(0, frame, .211, p, .93, 1.48, .004);
      strike(.003, valve, .116, p, 1.13, 1.1);
      rub(0, 92, 1.5, .119, p, .006, .116);
      rub(0, 451, 1.12, .072, p, .006, .036);
      strike(.081, hatch, .079, -.25, .92, .85);
      strike(.15, frame, .074, .21, 1.18, .69);
      // A dry scrape, a paired guide vibration, then the fork seats.
      rub(.009, 827, 2.15, .037, .17, .0025, .033);
      strike(.014, guide, .088, -.15, .99, .95, .0019);
      strike(.093, guide, .084, .23, 1.04, .69, .0016);
      strike(.127, roller, .058, -.18, .86, .86, .0018);
      break;
    case 'bay':
      strike(0, hatch, .122, -.31);
      strike(.024, hatch, .094, .37, .96);
      rub(.015, 273, 4, .055, p, .11, .149);
      rub(.044, 659, 3, .022, .33, .09, .117);
      strike(.37, valve, .084, .31, .82);
      strike(.403, frame, .061, -.28);
      // Opposed doors retract and coast into mechanical stops. The roller
      // impulses spread out as the doors slow, with independent side taps.
      strike(.003, roller, .113, -.48, 1.03, 1.07, .0015);
      strike(.025, roller, .093, .54, .92, .87, .0018);
      for (let k = 0; k < 9; ++k) {
        const dt = .062 + .018 * k + .00196 * k*k + .002 * rnd();
        strike(dt, roller, .051 * (1 + .34 * rnd()), k % 2 ? .49 : -.44,
               1 + .09 * rnd(), .72, .0018);
      }
      strike(.369, roller, .091, .45, .91, 1.36, .0018);
      strike(.409, roller, .089, -.48, .99, 1.12, .0019);
      break;
    case 'missile':
      strike(0, hatch, .132, p);
      strike(.006, frame, .136, p, 1.05, .91);
      rub(0, 215, 2, .095, p, .008, .064);
      rub(.012, 529, 1.61, .054, p, .011, .029);
      strike(.123, valve, .069, p, .87, .88);
      strike(.017, roller, .074, p * 1.48, .89, .98, .0019);
      strike(.137, roller, .043, p * 1.42, .91, .69, .0019);
      break;
  }
}

// One short spatial fingerprint for all sounds heard inside the canopy.
// Delay differences localize reflections while the centre remains solid
// in mono. Feed-forward taps only, so the loop does not accumulate echoes.
function finish({left, right, sr, n}) {
  const taps = [.0037, .0061, .0114, .0169].map(t => Math.round(sr * t));
  const [a,b,c,d] = taps;
  const size = d + 1;
  const l = new Float32Array(size), r = new Float32Array(size);
  const low = 1 - Math.exp(-tau * 26 / sr), high = 1 - Math.exp(-tau * 1960 / sr);
  let ll = 0, lr = 0, hl = 0, hr = 0, ol = 0, or = 0;
  let w = 0;
  for (let i = -Math.min(n, Math.ceil(.24 * sr)); i < n; ++i) {
    const j = i < 0 ? n + i : i;
    l[w] = left[j];
    r[w] = right[j];
    const x = l[w] + .104 * r[(w + size - b) % size] - .081 * l[(w + size - c) % size]
                   + .045 * r[(w + size - d) % size];
    const y = r[w] + .101 * l[(w + size - a) % size] - .078 * r[(w + size - d) % size]
                   + .047 * l[(w + size - c) % size];
    if (++w === size) w = 0;
    ll += low * (x - ll); lr += low * (y - lr);
    hl += high * (x - ll - hl); hr += high * (y - lr - hr);
    ol += high * (hl - ol); or += high * (hr - or);
    if (i >= 0) { left[i] = ol; right[i] = or; }
  }
}

export function renderHull(cues, {sampleRate = 48000, duration = 48} = {}) {
  const n = Math.round(sampleRate * duration);
  const left = new Float32Array(n), right = new Float32Array(n);
  const bus = {left, right, sr: sampleRate, n};
  const hardware = cues.filter(c => (!c.source || c.source === 'hull') &&
    c.t >= 0 && c.t < duration).map(c => ({
      type: c.type, t: c.t, strength: Math.max(0, c.strength ?? 1),
      pan: stereo(c.pan ?? 0)
    })).sort((a,b) => a.t - b.t);
  engines(bus, hardware);
  for (const c of hardware) excite(bus, c);
  finish(bus);
  return { left, right };
}
