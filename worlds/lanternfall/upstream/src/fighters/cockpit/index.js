import { finishes } from './finish.js';
import { tools } from './parts.js';
import { canopy } from './canopy.js';
import { pilot } from './pilot.js';
import { deck } from './deck.js';

// All geometry uses fighter-local metres. The complete cabin costs one
// draw per material and can be cloned without duplicating GPU buffers.
let capsule;
export function cockpit() {
  if (!capsule) {
    const api=tools(finishes());
    canopy(api);
    deck(api);
    pilot(api);
    capsule=api.assemble();
  }
  return capsule.clone();
}
