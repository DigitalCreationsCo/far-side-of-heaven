// Exterior pressure at the glazing. All generators and filter histories are local to one render.
const tau = 2 * Math.PI;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export function smooth(x) {
  const u = clamp(x, 0, 1);
  return u * u * (3 - 2 * u);
}

export function random(seed) {
  let state = seed | 0 || 0x7341682;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

function gusts(prng, speed, dt) {
  let a = 0, b = prng() * 2 - 1, phase = 0;
  return () => {
    if (phase > 1) {
      phase -= 1;
      a = b;
      b = prng() * 2 - 1;
    }
    const v = a + smooth(phase) * (b - a);
    phase += speed * dt;
    return v;
  };
}

function biquad(samples, start, end, fs, hz, q, high) {
  const omega = tau * hz / fs;
  const c = Math.cos(omega);
  const d = Math.sin(omega) / (2 * q);
  const scale = 1 / (1 + d);
  const a = 2 * c * scale, b = (d - 1) * scale;
  const gain = (1 + (high ? c : -c)) * 0.5 * scale;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = start; i < end; i++) {
    const x = samples[i];
    const y = gain * (x + (high ? -2 : 2) * x1 + x2) + a * y1 + b * y2;
    samples[i] = y;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
  }
}

export function airBus(sampleRate, duration) {
  const fs = sampleRate;
  const n = Math.round(duration * fs);
  const sample = t => clamp(Math.round(t * fs), 0, n);
  const left = new Float32Array(n), right = new Float32Array(n);

  // [time, RMS pressure, centre Hz, stereo position]. Three independent eddy
  // scales move both the energy and the formant of each turbulent layer.
  function band(seed, q, texture, keys) {
    const noise = random(seed);
    const control = random(seed ^ 0x9ae93dcb);
    const hop = Math.round(fs / 700);
    const macro = gusts(control, 3.1 + control() * 3, hop / fs);
    const rush = gusts(control, 11 + control() * 14, hop / fs);
    const flutter = gusts(control, 57 + control() * 68, hop / fs);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, l = 0, r = 0;
    let at = sample(keys[0][0]);
    for (let j = 1; j < keys.length; j++) {
      const [t0, v0, h0, p0] = keys[j - 1];
      const [t1, v1, h1, p1] = keys[j];
      const end = sample(t1);
      if (end <= at) continue;
      const length = end - at;
      const steps = Math.ceil(length / hop);
      const start = at;
      for (let k = 1; k <= steps; k++) {
        const next = start + Math.round(k * length / steps);
        const u = smooth(k / steps);
        const slow = macro(), fast = rush(), fine = flutter();
        const energy = 1 + texture * (0.47 * slow + 0.33 * fast + 0.19 * fine);
        const hz = (h0 + (h1 - h0) * u) * (1 + texture * (0.22 * slow + 0.14 * fast));
        const pan = clamp(p0 + (p1 - p0) * u + 0.075 * slow * texture, -1, 1);
        const omega = tau * hz / fs;
        const alpha = Math.sin(omega) / (2 * q);
        const inv = 1 / (1 + alpha);
        const a = 2 * Math.cos(omega) * inv, b = (alpha - 1) * inv;
        // Unit-variance white noise through a constant-peak bandpass has
        // variance alpha/(1+alpha). Account for the changing bandwidth here.
        const scale = Math.sqrt(12 * alpha * inv);
        const v = (v0 + (v1 - v0) * u) * energy;
        const dl = (v * Math.sqrt(1 - pan) - l) / (next - at);
        const dr = (v * Math.sqrt(1 + pan) - r) / (next - at);
        for (; at < next; at++) {
          const x = noise() - 0.5;
          const y = scale * (x - x2) + a * y1 + b * y2;
          x2 = x1;
          x1 = x;
          y2 = y1;
          y1 = y;
          left[at] += l * y;
          right[at] += r * y;
          l += dl;
          r += dr;
        }
      }
    }
  }

  function burst(seed, t, attack, decay, gain, hz, q, pan, drift = 0, grain = 0.75) {
    const release = t + attack;
    band(seed, q, grain, [
      [t, 0, hz * 1.05, pan],
      [release, gain, hz, pan],
      [release + 0.24 * decay, 0.52 * gain, hz * 0.82, pan + 0.5 * drift],
      [release + 0.61 * decay, 0.19 * gain, hz * 0.69, pan + 0.85 * drift],
      [release + decay, 0, hz * 0.65, pan + drift]
    ]);
  }

  // A softened double pressure jump, the short positive bow and negative
  // trailing front of an N-wave. Cabin response supplies the resonant tail.
  function front(t, gain, width, pan) {
    const first = sample(t), last = sample(t + width + 0.007);
    const gl = gain * Math.sqrt(1 - pan), gr = gain * Math.sqrt(1 + pan);
    for (let i = first; i < last; i++) {
      const u = (i - first) / fs;
      const v = smooth(u / 0.003) * (1 - 2 * u / width) * (1 - smooth((u - width) / 0.006));
      left[i] += v * gl;
      right[i] += v * gr;
    }
  }

  // Rain on laminated glass: a short noise head and two broad, damped modes.
  // Position and drop size affect decay, timbre and the delay to the far ear.
  function droplets(seed, t, end, rate, gain, pan, sweep) {
    const rand = random(seed);
    for (let s = t; s < end; s -= Math.log(1 - rand()) / rate) {
      const u = (s - t) / (end - t);
      const amount = smooth(u * 7) * smooth((1 - u) * 4);
      const p = clamp(pan + sweep * u + (rand() - 0.5) * 1.6, -0.95, 0.95);
      const size = rand() ** 2;
      const power = gain * amount * (0.27 + 0.73 * size);
      const l = power * Math.sqrt(1 - p), r = power * Math.sqrt(1 + p);
      const first = sample(s), delay = Math.round(Math.abs(p) * fs * 0.00046);
      const iL = p > 0 ? delay : 0, iR = p < 0 ? delay : 0;
      const freq = (1600 - size * 920) * (0.7 + 0.52 * rand());
      const d = 0.002 + 0.0038 * size;
      const a = tau * freq / fs, b = a * (1.37 + 0.54 * rand());
      const count = Math.min(Math.round(d * fs * 5), n - first - delay);
      let v = 1, slow = 0;
      const decay = Math.exp(-1 / (fs * d));
      for (let i = 0; i < count; i++) {
        slow += 0.38 * (rand() - 0.5 - slow);
        const head = 6 * slow * v;
        const y = smooth(i / (0.00078 * fs)) * v * (head + Math.sin(a * i) + 0.58 * Math.sin(b * i));
        left[first + i + iL] += l * y;
        right[first + i + iR] += r * y;
        v *= decay;
      }
    }
  }

  function finish(start, end, trim) {
    const i0 = sample(start), i1 = sample(end);
    // Dense but short early reflections off the canopy, sill and headrest.
    // Iterate backwards so the path lengths are finite, with no feedback.
    const offsets = [0.0013, 0.0027, 0.0041, 0.0068, 0.0094, 0.0115].map(sample);
    const [a, b, c, d, e, f] = offsets;
    for (let i = i1 - 1; i >= i0 + f; i--) {
      left[i] += 0.103 * right[i-a] - 0.081 * left[i-d] + 0.062 * left[i-c] + 0.047 * right[i-e];
      right[i] += 0.103 * left[i-b] - 0.081 * right[i-c] + 0.062 * right[i-d] + 0.047 * left[i-f];
    }
    for (const channel of [left, right]) {
      biquad(channel, i0, i1, fs, 32, Math.SQRT1_2, true);
      biquad(channel, i0, i1, fs, 1870, 0.541196, false);
      biquad(channel, i0, i1, fs, 1870, 1.306563, false);
      for (let i = i0; i < i1; i++) {
        channel[i] *= trim * smooth((i1 - i) / (0.08 * fs));
      }
      channel.fill(0, 0, i0);
      channel.fill(0, i1);
    }
    return { left, right };
  }
  return { band, burst, front, droplets, finish };
}
