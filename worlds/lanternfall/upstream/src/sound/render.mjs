// Print the live performance and capture frame-level stem readings.
// node src/sound/render.mjs [--verify]
import { writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { cues } from '../film/cues.js';
import { renderAudio, renderStems } from './index.js';
import { mix } from './mix.js';
import { integrated } from './master/index.js';

const opts = { sampleRate: 48000, duration: 48 };
const folder = new URL('./master/report/', import.meta.url);
const save = (name, data) => writeFileSync(new URL(name, folder), data);
const hash = x => createHash('sha256').update(x).digest('hex');
const fmt = v => +v.toFixed(4);
const N = opts.duration * opts.sampleRate;
const step = opts.sampleRate / 60;

function interleave({left, right}) {
  const stereo = new Float32Array(N * 2);
  for (let i = 0; i < N; ++i) {
    stereo[2*i] = left[i];
    stereo[2*i+1] = right[i];
  }
  return Buffer.from(stereo.buffer);
}

function wave(pcm) {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(3, 20);
  header.writeUInt16LE(2, 22);
  header.writeUInt32LE(opts.sampleRate, 24);
  header.writeUInt32LE(opts.sampleRate * 8, 28);
  header.writeUInt16LE(8, 32);
  header.writeUInt16LE(32, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

function inspect({left, right}) {
  if (left.length !== N || right.length !== N) throw Error('Bad sample count');
  let p = 0, ll = 0, rr = 0, lr = 0, onset = N, last = -1;
  const rms = [];
  for (let k = 0; k < N; k += step) {
    let e = 0;
    for (let i = k; i < k + step; ++i) {
      const l = left[i], r = right[i];
      p = Math.max(p, Math.abs(l), Math.abs(r));
      ll += l*l;
      rr += r*r;
      lr += l*r;
      e += l*l + r*r;
      if (l || r) {
        if (i < onset) onset = i;
        last = i;
      }
    }
    rms.push(fmt(10 * Math.log10(Math.max(1e-12, e / (2 * step)))));
  }
  if (!Number.isFinite(p) || !p) throw Error('Invalid or empty track');
  const summary = {
    samples: N, firstSample: onset, lastSample: last,
    lufs: fmt(integrated({left, right})), rmsDBFS: fmt(10 * Math.log10((ll + rr) / (2 * N))),
    samplePeakDBFS: fmt(20 * Math.log10(p)), stereoCorrelation: fmt(lr / Math.sqrt(ll * rr)),
    monoLossDB: fmt(10 * Math.log10((ll + rr + 2 * lr) / (2 * (ll + rr)))),
    seamDelta: [left[0] - left[N-1], right[0] - right[N-1]]
  };
  return {summary, rms};
}

mkdirSync(folder, {recursive: true});
for (const cue of cues) {
  if (Math.abs(cue.t * 60 - Math.round(cue.t * 60)) > 1e-7 || cue.t < 0 || cue.t >= 48)
    throw Error('Off-frame cue ' + JSON.stringify(cue));
}
const cueHash = hash(JSON.stringify(cues));
console.time('Print');
const stems = renderStems(cues, opts);
const mastering = {};
const audio = mix(stems, cues, mastering);
console.timeEnd('Print');
const tracks = {}, levels = {};
for (const [name, signal] of Object.entries({...stems, master: audio})) {
  const {summary, rms} = inspect(signal);
  tracks[name] = summary;
  levels[name] = rms;
}
const first = cues.find(c => c.type === 'entry');
const last = cues.find(c => c.type === 'airglow');
if (tracks.air.firstSample < first.t * opts.sampleRate - 1 ||
    tracks.air.lastSample >= last.t * opts.sampleRate) throw Error('Atmospheric spill');
const pcm = interleave(audio);
const verify = process.argv.includes('--verify');
if (verify) {
  const repeat = interleave(renderAudio(cues, opts));
  if (!repeat.equals(pcm)) throw Error('Render differs from first pass');
  if (cueHash !== hash(JSON.stringify(cues))) throw Error('Input cue mutation');
}
const report = {cueHash, cueCount: cues.length, pcmSHA256: hash(pcm), repeatVerified: verify,
  options: opts, tracks, mastering, cues};
save('lanternfall.wav', wave(pcm));
save('session.json', JSON.stringify(report, null, 2) + '\n');
save('frames.json', JSON.stringify(levels) + '\n');
console.log({cueHash, pcmSHA256: report.pcmSHA256, mastering});
console.table(Object.fromEntries(Object.entries(tracks).map(([key, {seamDelta, ...data}]) => [key, data])));
