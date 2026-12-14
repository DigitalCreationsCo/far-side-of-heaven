// Adapter-owned variant of upstream/src/landscape.js. The upstream module imports
// `scatter-worker.js?worker&inline`, a Vite-only specifier; evaluated natively it also installs a
// window message handler because `self` is the window. Colonies therefore attaches its own explicit
// module worker while preserving the same cache ranges and synchronous fallback semantics.
import { scatter } from './upstream/src/scatter.js';
import { roadData } from './upstream/src/road.js';
import { soilTile, casters } from './upstream/src/soil.js';
import { CHUNK } from './upstream/src/route.js';

export class Landscape {
  road = new Map();
  grove = new Map();
  soil = new Map();
  ahead = 13;
  forest = 9;
  rear = 7;

  configure(view) {
    const road = Math.min(19, view.road + 3);
    const forest = Math.min(19, 2 + Math.ceil((view.forest + 14) / CHUNK));
    const rear = view.rear + 1;
    if (road !== this.ahead || forest !== this.forest || rear !== this.rear) {
      this.ahead = road;
      this.forest = forest;
      this.rear = rear;
      this.at = undefined;
      this.next = [];
    }
  }

  contains(kind, index) {
    const step = index - this.at;
    if (kind === 'soil') return Math.abs(step) <= 1;
    return step >= -this.rear && step <= (kind === 'grove' ? this.forest : this.ahead);
  }

  warm(at) {
    if (at === this.at) return;
    this.at = at;
    this.next = [];
    const add = (kind, index) => this.next.push({ kind, index: at + index });
    for (const kind of ['road', 'grove', 'soil']) {
      for (const index of this[kind].keys()) {
        if (!this.contains(kind, index)) this[kind].delete(index);
      }
    }
    for (let index = 0; index <= this.ahead; index++) {
      add('road', index);
      if (index <= this.forest) add('grove', index);
      if (index < this.rear) {
        add('road', -index - 1);
        add('grove', -index - 1);
      }
      if (index === 2) {
        add('soil', 0);
        add('soil', 1);
        add('soil', -1);
      }
    }
    this.advance();
  }

  advance() {
    if (!this.worker || this.busy) return;
    while (this.next.length) {
      const job = this.next.shift();
      if (this[job.kind].has(job.index)) continue;
      this.busy = true;
      this.worker.postMessage(job);
      break;
    }
  }

  get(kind, index) {
    const map = this[kind];
    if (!map.has(index)) {
      if (kind === 'soil') map.set(index, soilTile(index, key => casters(this.get('grove', key))));
      else map.set(index, kind === 'road' ? roadData(index * CHUNK) : scatter(index));
    }
    return map.get(index);
  }
}
