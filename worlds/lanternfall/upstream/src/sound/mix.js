import { master } from './master/index.js';

const SR = 48000, seconds = 48;
const amp = db => 10 ** (db / 20);
const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);

// Automation is in dB, interpolated to every sample. Shape space around the
// feature sounds while preserving the internal rhythm of the orchestra.
function faders(cues) {
  const lane = db => new Float32Array(seconds * 1000).fill(db);
  const score = lane(0), hull = lane(.2), air = lane(.45), fold = lane(1.25);
  const contacts = lane(0);
  function ride(track, start, crest, end, release, db) {
    for (let i = Math.floor(start * 1000); i < release * 1000; i++) {
      const t = i / 1000;
      const value = ease((t - start) / (crest - start)) * ease((release - t) / (release - end));
      track[(i + track.length) % track.length] += db * value;
    }
  }
  for (const {t, type} of cues) {
    switch (type) {
      case 'fold':
        ride(score, t, t + .32, t + .53, t + .9, -2.9);
        break;
      case 'rail':
      case 'missile':
      case 'bay':
        ride(contacts, t - .031, t, t + (type === 'bay' ? .35 : .118), t + (type === 'bay' ? .46 : .22), 1);
        ride(score, t - .06, t + .01, t + .082, t + .26, -1.65);
        ride(hull, t - .045, t, t + .08, t + .23, 1.2);
        break;
      case 'ping':
        // Keep a listener close to the canopy even in the long shots.
        ride(contacts, t - .02, t, t + .042, t + .109, t >= 29 ? 1 : .45);
        ride(hull, t - .028, t, t + .039, t + .115, t < 1 ? 3.8 : 2.4);
        break;
      case 'rain':
        ride(score, t - .1, t + .11, t + 1.74, t + 2.06, -1.45);
        break;
      case 'spray':
        ride(air, t - .08, t, t + .21, t + .51, 1.7);
        break;
      case 'fireball':
      case 'boom':
        ride(score, t - .075, t + .01, t + .15, t + .46, -1.35);
        break;
      case 'entry': {
        const end = cues.find(c => c.type === 'contrailEnd')?.t ?? 22.9;
        ride(hull, t, t + 1.9, end - 1.6, end, -2.3);
        break;
      }
    }
  }
  return {levels: {score, hull, air, fold}, contacts};
}

// Keep small actuators distinct from brass and drums on a phone. A gently
// shaped band eases out of the music while the same register rises in the
// cockpit. Use the centre of the band to keep bass and cymbals in place.
function focus(signal, contacts, db) {
  const w = 2 * Math.PI * 925 / SR;
  const alpha = Math.sin(w) / (2 * .84);
  const a = 2 * Math.cos(w) / (1 + alpha), b = (alpha - 1) / (1 + alpha);
  const scale = (amp(db) - 1) * alpha / (1 + alpha);
  const hop = SR / 1000;
  let u = 0, v = 0;
  for (let j = 0, i = 0; j < contacts.length; j++) {
    const level = contacts[j], slope = (contacts[(j+1) % contacts.length] - level) / hop;
    for (let k = 0; k < hop; k++, i++) {
      const x = scale * signal[i], y = x + u;
      u = a * y + v;
      v = b * y - x;
      signal[i] += y * Math.min(1, level + slope*k);
    }
  }
}

// Input stems become post-fader stems for the mix audit.
export function mix(stems, cues, stats) {
  const left = new Float32Array(SR * seconds), right = new Float32Array(left.length);
  const {levels: curves, contacts} = faders(cues);
  for (const ear of ['left','right']) {
    focus(stems.hull[ear], contacts, 3.7);
    focus(stems.score[ear], contacts, -1.65);
  }
  for (const [name, lane] of Object.entries(curves)) {
    const {left: l, right: r} = stems[name];
    const hop = SR / 1000;
    for (let j = 0, i = 0; j < lane.length; j++) {
      const a = amp(lane[j]), b = amp(lane[(j + 1) % lane.length]);
      for (let k = 0; k < hop; ++k, ++i) {
        const gain = a + (b - a) * k / hop;
        left[i] += (l[i] *= gain);
        right[i] += (r[i] *= gain);
      }
    }
  }
  return master({left, right}, stats);
}
