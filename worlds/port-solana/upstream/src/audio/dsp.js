// Small Web Audio primitives shared by the live mix and offline print.
export const tau = Math.PI * 2;
export const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
export const hz = n => 440 * Math.pow(2, (n - 69) / 12);
export function rng(seed) {
  let n = seed | 0 || 1;
  return () => {
    n ^= n << 13; n ^= n >>> 17; n ^= n << 5;
    return (n >>> 0) / 4294967296;
  };
}
export function gain(ctx, bus, level = 1) {
  const g = ctx.createGain();
  g.gain.value = level;
  if (bus) g.connect(bus);
  return g;
}
export function filter(ctx, bus, type, cutoff, q = 0.707) {
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = cutoff; f.Q.value = q;
  if (bus) f.connect(bus);
  return f;
}
export function ramp(param, value, time, lag = .04) {
  param.setTargetAtTime(value, time, lag);
}
export function buffer(ctx, length, sample, channels = 1, rate = 32000) {
  const b = ctx.createBuffer(channels, Math.ceil(length * rate), rate);
  for (let c = 0; c < channels; c++) {
    const data = b.getChannelData(c);
    for (let i = 0; i < data.length; i++) data[i] = sample(i / rate, i, c);
  }
  return b;
}
export function source(ctx, bus, buf, rate = 1, loop = false) {
  const s = ctx.createBufferSource();
  s.buffer = buf; s.playbackRate.value = rate; s.loop = loop;
  s.connect(bus);
  return s;
}
export function pan(ctx, bus, amount) {
  const p = ctx.createStereoPanner();
  p.pan.value = amount; p.connect(bus);
  return p;
}
export const defaults = {master:.82, sfx:.82, ambience:.72, music:.78, ui:.68, dialogue:1};
export function mixer(ctx, levels = defaults) {
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -4; limit.knee.value = 6; limit.ratio.value = 15;
  limit.attack.value = .002; limit.release.value = .16;
  // Soft ceiling catches the very shortest stacked transients.
  const ceiling = ctx.createWaveShaper();
  ceiling.curve = Float32Array.from({length:2049}, (_,i) => {
    const x = i / 1024 - 1;
    return Math.sign(x) * (Math.abs(x) <= .7 ? Math.abs(x) : .7 + .155 * Math.tanh((Math.abs(x)-.7)/.155));
  });
  ceiling.oversample='2x';
  limit.connect(ceiling).connect(ctx.destination);
  const buses = {master:gain(ctx, filter(ctx,limit,'highpass',24),levels.master)};
  for (const k of ['sfx','ambience','music','ui','dialogue']) buses[k] = gain(ctx,buses.master,levels[k]);
  // Read-only monitor point after dynamics and soft ceiling.
  Object.defineProperty(buses,'output',{value:ceiling});
  return buses;
}
