import { armour, metalwork, pressureHull } from './shell.js';

import { deckWork } from './deck.js';
import { rigging } from './rigging.js';
import { fittings } from './fittings.js';
import { galleries } from './galleries.js';
import { command } from './bridge.js';

export function build(k) {
  const g = metalwork(k);
  pressureHull(g);
  armour(g, k);
  command(k, g);
  galleries(k);
  fittings(k);
  rigging(k);
  deckWork(k,g);
  g.finish();
  return {};
}
