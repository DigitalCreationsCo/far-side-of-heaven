// Run with node src/sound/air/check.mjs. Development-only CPU measurement.
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import cues from '../../film/cues.js';
import { renderAir } from './index.js';

const opts = {sampleRate:48000, duration:48};
const frames = opts.sampleRate / 60;
const air = cues.filter(c => c.source === 'air');
const a = renderAir(cues,opts);
const b = renderAir(cues,opts);
const start = Math.round(air[0].t * opts.sampleRate);
const end = Math.round(cues.find(c => c.type === 'airglow').t * opts.sampleRate);
const hash = createHash('sha256');
for (const ch of ['left', 'right']) {
  assert.equal(a[ch].length, 2304000);
  assert.deepEqual(a[ch], b[ch]);
  assert(a[ch].every(Number.isFinite));
  assert(!a[ch].subarray(0,start).some(Boolean));
  assert(!a[ch].subarray(end).some(Boolean));
  hash.update(a[ch]);
}
console.log('Repeatable PCM, silent in vacuum. SHA-256', hash.digest('hex'));
for (const cue of air) {
  // Muting a cue must only change samples on/after its frame. Requiring an
  // audible first-frame difference also catches late acoustic events.
  const mute = renderAir(cues.map(c => c === cue ? {...c, strength:0} : c), opts);
  const target = Math.round(cue.t * opts.sampleRate);
  let first = -1, energy = 0;
  for (let i=0; i<target+frames; i++) {
    const dl = mute.left[i] - a.left[i];
    const dr = mute.right[i] - a.right[i];
    const d = dl*dl + dr*dr;
    if (first < 0 && d > 1e-12) first = i;
    energy += d;
  }
  const db = 10*Math.log10(energy/frames/2);
  console.log(cue.type, 'frame', target/frames, 'onset in samples', first-target, 'first frame dBFS', db.toFixed(1));
  assert(first >= target && first < target+frames && db > -70);
}
const pcm = new Float32Array(2 * 12 * opts.sampleRate);
for (let i=0; i<pcm.length/2; i++) {
  pcm[2*i] = a.left[12*opts.sampleRate+i];
  pcm[2*i+1] = a.right[12*opts.sampleRate+i];
}
const plot = spawnSync('python', ['plot.py', JSON.stringify(air)], {
  cwd:fileURLToPath(new URL('.', import.meta.url)), input:Buffer.from(pcm.buffer),
  env:{...process.env, MPLBACKEND:'Agg'}
});
if (plot.error) throw plot.error;
process.stdout.write(plot.stdout);
process.stderr.write(plot.stderr);
assert.equal(plot.status,0);
