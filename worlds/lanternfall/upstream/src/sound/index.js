import { renderScore } from './score/index.js';
import { renderHull } from './fx/index.js';
import { renderAir } from './air/index.js';
import { renderFolds } from './fold.js';
import { glaze } from './glass.js';
import { mix } from './mix.js';

export function renderStems(cues, {sampleRate = 48000, duration = 48} = {}) {
  if (sampleRate !== 48000 || duration !== 48)
    throw RangeError('LANTERNFALL is authored at 48 kHz for a 48 s picture lock');
  const opts = {sampleRate, duration};
  return {
    score: renderScore(cues, opts),
    hull: renderHull(cues, opts),
    air: glaze(renderAir(cues, opts), cues, opts),
    fold: renderFolds(cues, opts)
  };
}

export function renderAudio(cues = [], opts) {
  return mix(renderStems(cues, opts), cues);
}
