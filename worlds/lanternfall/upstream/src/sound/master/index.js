// Offline print bus, fixed 48 kHz stereo. Keep the clock unchanged through
// all filters and look-ahead processing. Warm filter states from the tail.
const sr = 48000;
const ms = sr / 1000;
const dB = a => 20 * Math.log10(Math.max(1e-15, a));
const amp = db => Math.pow(10, db / 20);

function highPass(hz) {
  const k = Math.tan(Math.PI * hz / sr);
  const b = 1 / (1 + Math.SQRT2 * k + k * k);
  const a1 = 2 * (k * k - 1) * b, a2 = (1 - Math.SQRT2 * k + k * k) * b;
  let z1 = 0, z2 = 0;
  return x => {
    const y = b * x + z1;
    z1 = z2 - 2 * b * x - a1 * y;
    z2 = b * x - a2 * y;
    return y;
  };
}

function tidy({left, right}) {
  const mid = highPass(25), side = highPass(83);
  for (let i = -sr; i < left.length; i++) {
    const j = i < 0 ? i + left.length : i;
    const m = mid((left[j] + right[j]) * .5);
    const s = side((left[j] - right[j]) * .5);
    if (i >= 0) {
      left[i] = m + s;
      right[i] = m - s;
    }
  }
}

// BS.1770 K-weighting for the programme meter. Use the same unprimed
// measurement as a file decoder. No channel summation before squaring.
function measureChannel(x, bins) {
  let a = 0, b = 0, c = 0, d = 0;
  const stride = sr / 10;
  for (let j = 0, i = 0; j < bins.length; j++) {
    let sum = 0;
    for (const end = i + stride; i < end; i++) {
      const f = x[i];
      const y = 1.53512485958697 * f + a;
      a = -2.69169618940638 * f + 1.69065929318241 * y + b;
      b = 1.19839281085285 * f - .73248077421585 * y;
      const z = y + c;
      c = -2 * y + 1.99004745483398 * z + d;
      d = y - .99007225036621 * z;
      sum += z * z;
    }
    bins[j] += sum / stride;
  }
}
export function integrated({left, right}) {
  const bins = new Float64Array(left.length / (sr / 10));
  measureChannel(left, bins);
  measureChannel(right, bins);
  const absolute = 10 ** ((-70 + .691) / 10);
  const gate = threshold => {
    let sum = 0, count = 0;
    for (let j = 3; j < bins.length; j++) {
      const energy = .25 * (bins[j-3] + bins[j-2] + bins[j-1] + bins[j]);
      if (energy >= threshold) {
        sum += energy;
        ++count;
      }
    }
    return sum / count;
  };
  return -.691 + 10 * Math.log10(gate(Math.max(absolute, gate(absolute) * .1)));
}

// Intersample peaks from three fractional-delay filters and the direct
// sample. Phase-normalised Blackman windows, 4x, including last-to-first.
const phases = [.25, .50, .75].map(frac => {
  const kernel = Float64Array.from({length: 16}, (_, k) => {
    const x = Math.PI * (k - 7 - frac);
    return Math.sin(x) / x * (.42 + .50 * Math.cos(x / 8) + .08 * Math.cos(x / 4));
  });
  const dc = kernel.reduce((s, x) => s + x, 0);
  return kernel.map(v => v / dc);
});

function peakChannel(x, bins) {
  const n = x.length;
  const pad = new Float32Array(n + 15);
  pad.set(x.subarray(n - 7));
  pad.set(x, 7);
  pad.set(x.subarray(0, 8), n + 7);
  const [quarter, half, three] = phases;
  for (let j = 0, i = 0; j < bins.length; j++) {
    let peak = bins[j];
    for (const end = i + ms; i < end; i++) {
      let a = 0, b = 0, c = 0;
      for (let k = 0; k < 16; k++) {
        const v = pad[i + k];
        a += quarter[k] * v;
        b += half[k] * v;
        c += three[k] * v;
      }
      peak = Math.max(peak, Math.abs(x[i]), Math.abs(a), Math.abs(b), Math.abs(c));
    }
    bins[j] = peak;
  }
}

function ride(bins, gainDB, ceilingDB) {
  const n = bins.length;
  const reduction = new Float32Array(n);
  const attack = 7, release = 108;
  const threshold = amp(ceilingDB - gainDB);
  for (let i = 0; i < n; ++i) {
    if (bins[i] <= threshold) continue;
    const gr = dB(bins[i] / threshold);
    // Both end points of the millisecond containing a peak are guarded.
    for (let j = -attack; j <= release + 1; j++) {
      const u = j < 0 ? -j / attack : Math.max(0, j - 1) / release;
      const k = (i + j + n) % n;
      reduction[k] = Math.max(reduction[k], gr * (.5 + .5 * Math.cos(Math.PI * u)));
    }
  }
  return reduction;
}

export function master(input, stats = {}) {
  tidy(input);
  const n = input.left.length;
  const peaks = new Float32Array(n / ms);
  peakChannel(input.left, peaks);
  peakChannel(input.right, peaks);
  const left = new Float32Array(n), right = new Float32Array(n);
  const target = -14, ceiling = -1.7; // allowance for AAC reconstruction
  const before = integrated(input);
  if (!Number.isFinite(before)) throw Error('Silent or invalid sound bus');
  let gainDB = target - before;
  for (let pass = 1; pass <= 5; ++pass) {
    const gr = ride(peaks, gainDB, ceiling);
    let reduced = 0, maxGR = 0;
    for (let j = 0, i = 0; j < gr.length; ++j) {
      const from = amp(gainDB - gr[j]);
      const delta = (amp(gainDB - gr[(j + 1) % gr.length]) - from) / ms;
      if (gr[j] > .01) reduced++;
      maxGR = Math.max(maxGR, gr[j]);
      for (let k = 0; k < ms; k++, i++) {
        const m = from + k * delta;
        left[i] = m * input.left[i];
        right[i] = m * input.right[i];
      }
    }
    const after = integrated({left, right});
    Object.assign(stats, {before, gainDB, maxGR, reducedMs: reduced, pass, after, ceiling});
    if (Math.abs(target - after) < .005) break;
    gainDB += target - after;
  }
  return {left, right};
}
