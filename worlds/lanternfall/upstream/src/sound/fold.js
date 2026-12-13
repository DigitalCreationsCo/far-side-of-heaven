// The elastic sound of the field passing through the cockpit. Keep the low
// voice common to both ears. Two quieter, much wider swells rise in parallel.
const tau = 2 * Math.PI;
const ease = p => p < 0 ? 0 : p > 1 ? 1 : p * p * (3 - 2 * p);
function wind(seed, sampleRate) {
  let body = 0, floor = 0, air = 0;
  return progress => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    const n = seed / 2147483648;
    const f = (130 + 620 * progress * progress) * tau / sampleRate;
    // Two moving poles shade the grain, the third rejects sub-bass.
    air += f * (n - air);
    body += f * (air - body);
    floor += 0.19 * f * (body - floor);
    return (body - floor) / Math.sqrt(f);
  };
}

export function renderFolds(cues, {sampleRate: sr, duration}) {
  const n = Math.round(sr * duration);
  const left = new Float32Array(n), right = new Float32Array(n);
  const folds = cues.filter(c => c.type === 'fold');
  for (const [index, c] of folds.entries()) {
    const i0 = Math.round(c.t * sr);
    const lo = wind(i0 ^ 0x257b9e, sr), hi = wind(i0 ^ 0x75e09, sr);
    const common = wind(i0 ^ 0x837ee1, sr);
    const freq = [73.41619, 110.000, 73.41619][index % 3];
    const pan = c.pan ?? 0;
    let p = 0, r = 0;
    for (let j = 0; j < Math.round(.90 * sr); ++j) {
      const t = j / sr;
      const i = (i0 + j) % n;
      const climb = ease(t / .54);
      // The visual ring reaches its widest point exactly .45 s after onset.
      const swell = ease(t / .45) * ease((.9 - t) / .45) * (c.strength ?? 1);
      const bloom = ease(t / .38) * ease((.73 - t) / .32);
      const rate = tau * freq / sr;
      p += rate * (.68 + .32 * climb);
      r += rate * (1.12 + .38 * climb);
      const depth = .118 * Math.sin(p) + .052 * Math.sin(2 * p + .4)
                  + .040 * Math.sin(r + .2) + .018 * Math.sin(3 * p - .3);
      const body = depth + .080 * common(climb);
      const width = .036 * Math.sin(2 * r + 1.24) * bloom;
      const grain = .133 * bloom;
      left[i]  += swell * Math.sqrt(1 - pan) * (body + width + grain * lo(climb));
      right[i] += swell * Math.sqrt(1 + pan) * (body - width + grain * hi(climb));
    }
  }
  return {left, right};
}
