// Rain on the outside of the pressure glazing. The distant wash is in the
// weather stem. This near component survives even through the cabin seals.
// Generate isolated grains at low density and a continuous sheet in spray.
import { random, smooth } from './air/acoustics.js';

export function glaze(air, cues, {sampleRate: sr}) {
  const {left, right} = air;
  const start = cues.find(c => c.type === 'entry')?.t ?? 12.1;
  const end = cues.find(c => c.type === 'airglow')?.t ?? 24;
  for (const cue of cues) {
    if (cue.source && cue.source !== 'air') continue;
    const {t, type, pan = 0, strength = 1} = cue;
    if (t < start || t >= end) continue;
    const rain = type === 'rain', spray = type === 'spray';
    if (!rain && !spray && type !== 'sea') continue;
    const rand = random(0x78ab032f ^ Math.round(sr*t));
    const duration = Math.min(end - t, rain ? 1.98 : spray ? .57 : 3.55);
    const arrival = rain ? 147 : spray ? 760 : 360;
    const level = (rain ? .074 : spray ? .098 : .013) * strength;
    const limit = Math.round((t + duration) * sr);
    for (let dt = 0; dt < duration; dt -= Math.log(1 - rand()) / arrival) {
      const u = dt / duration;
      const burst = smooth(u * (rain ? 8 : 14)) * smooth((1 - u) * 5);
      const mass = rand() ** 2;
      const g = level * (.3 + mass) * burst * (.63 + .37 * Math.cos(14*u + 1.6*Math.sin(11*u)));
      const p = Math.max(-.95, Math.min(.95, (rand() - .5) * 1.69 + pan * (1 - 1.5*u)));
      const gL = g * Math.sqrt(1-p), gR = g * Math.sqrt(1+p);
      const index = Math.round((t + dt) * sr);
      const sl = index + Math.round(Math.max(0, p) * .00041 * sr);
      const srgt = index + Math.round(Math.max(0, -p) * .00041 * sr);
      const count = Math.min(limit - Math.max(sl, srgt), Math.round(sr * (.009 + mass * .018)));
      const decay = Math.exp(-6 / count);
      const w = (1100 + 680 * rand() - mass * 435) * 2 * Math.PI / sr;
      let fast = 0, slow = 0, contour = 1;
      for (let j = 0; j < count; j++) {
        const x = rand() - .5;
        fast += .71 * (x - fast);
        slow += .44 * (fast - slow);
        const glass = Math.sin(w * j + .35 * Math.sin(j * w * .49));
        const a = contour * smooth(j / (sr * .00065)) * smooth((count - j) / (sr * .001));
        const grain = a * (2.5 * (fast - slow) + .53 * mass * glass);
        left[sl + j] += gL * grain;
        right[srgt + j] += gR * grain;
        contour *= decay;
      }
    }
  }
  return air;
}
