/* CPU-only audit. node src/sound/fx/check.mjs [--sync] [--plot]
   --sync renders one mute per hull cue. --plot uses Python + SciPy + Matplotlib. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { cues } from '../../film/cues.js';
import { renderHull } from './index.js';

const inputs = cues.filter(c => c.source === 'hull');
const sr = 48000, frame = sr / 60;
const settings = { sampleRate: sr, duration: 48 };
const full = renderHull(cues, settings);
const isolated = renderHull(inputs, settings);
const hash = createHash('sha256');
const db = x => (20 * Math.log10(x)).toFixed(2);
for (const name of ['left', 'right']) {
  const x = full[name];
  assert.equal(x.length, 48 * sr);
  // Re-render with all exterior and story cues removed, compare every bit.
  const bytes = Buffer.from(x.buffer);
  assert(bytes.equals(Buffer.from(isolated[name].buffer)));
  hash.update(bytes);
  let sq = 0, pk = 0, pkAt = 0, diff = 0, diffSq = 0;
  for (let i = 0; i < x.length; i++) {
    assert(Number.isFinite(x[i]));
    sq += x[i] * x[i];
    if (Math.abs(x[i]) > pk) { pk = Math.abs(x[i]); pkAt = i; }
    if (!i) continue;
    const dx = x[i] - x[i-1];
    diff = Math.max(diff, Math.abs(dx));
    diffSq += dx * dx;
  }
  const rms = Math.sqrt(sq / x.length);
  const seam = x[0] - x.at(-1);
  const slope = Math.sqrt(diffSq / (x.length-1));
  console.log(name, { rms, dBFS: db(rms), peak: pk, peakTime: pkAt/sr,
    seam, rmsStep: slope, maxStep: diff, seamSlopeChange: seam - (x.at(-1) - x.at(-2)) });
  assert(rms > .045 && rms < .060 && pk < .8);
  assert(Math.abs(seam) < 3 * slope);
}
console.log('Deterministic, no air/story signal. Planar float SHA256', hash.digest('hex'));

if (process.argv.includes('--sync')) {
  // Comparing against the same mix with one cue muted isolates its exact
  // contribution, even when submerged in the engine or another strike tail.
  let hits = 0;
  for (const cue of inputs) {
    const muted = renderHull(inputs.filter(c => c !== cue), settings);
    const start = Math.round(cue.t * sr);
    let energy = 0, first = -1;
    for (let i = start; i < start + frame; ++i) {
      const a = full.left[i] - muted.left[i], b = full.right[i] - muted.right[i];
      energy += a*a + b*b;
      if (first < 0 && energy > 0) first = i - start;
    }
    console.log(cue.type, Math.round(cue.t * 60), first, 'samples', db(Math.sqrt(energy / (2 * frame))), 'dBFS');
    assert(first >= 0 && first < frame, 'Missing frame for ' + JSON.stringify(cue));
    // An engine command can also set the state inherited by the next loop.
    if (start && cue.type !== 'engine') {
      assert.equal(full.left[start-1], muted.left[start-1]);
      assert.equal(full.right[start-1], muted.right[start-1]);
    }
    hits++;
  }
  console.log(hits, 'hull cues present in their corresponding first frame.');
}

if (process.argv.includes('--plot')) {
  const data = Buffer.concat([Buffer.from(full.left.buffer), Buffer.from(full.right.buffer)]);
  const plot = spawnSync('python', ['plot.py', JSON.stringify(inputs)], {
    cwd: fileURLToPath(new URL('.', import.meta.url)), input: data, encoding: 'utf8'
  });
  if (plot.error) throw plot.error;
  console.log(plot.stdout);
  if (plot.stderr) console.error(plot.stderr);
  assert.equal(plot.status, 0);
}
