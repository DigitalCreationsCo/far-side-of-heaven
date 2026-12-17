// Visited-worlds persistence. A world is "visited" once the player occupies one of its cells; fast
// travel is gated to worlds that have been visited at least once. Each entry remembers the cell the
// player last stood in, so a return trip has an unambiguous destination on the procedural atlas.

export const VISITED_STATE_VERSION = 1;

/**
 * Loads a persisted map of visited world ids to their last-known cell and exposes a small API over
 * it. Storage failures are non-fatal: the store starts empty and drops writes if storage is down.
 */
export function createVisitedStore(storage, key) {
  const visited = new Map(); // id -> { i, j }
  try {
    const saved = JSON.parse(storage?.getItem(key));
    if (saved?.version === VISITED_STATE_VERSION && Array.isArray(saved.worlds)) {
      for (const entry of saved.worlds) {
        if (typeof entry?.id === 'string' && Number.isInteger(entry.i) && Number.isInteger(entry.j)) {
          visited.set(entry.id, { i: entry.i, j: entry.j });
        }
      }
    }
  } catch { /* malformed or unavailable storage */ }

  const save = () => {
    try {
      storage?.setItem(key, JSON.stringify({
        version: VISITED_STATE_VERSION,
        worlds: [...visited].map(([id, cell]) => ({ id, i: cell.i, j: cell.j })),
      }));
    } catch { /* storage can be disabled or full */ }
  };

  return {
    has: id => typeof id === 'string' && visited.has(id),
    cellOf: id => (typeof id === 'string' ? visited.get(id) ?? null : null),
    add(id, i, j) {
      if (typeof id !== 'string' || !id || !Number.isInteger(i) || !Number.isInteger(j)) return false;
      const previous = visited.get(id);
      if (previous && previous.i === i && previous.j === j) return false;
      visited.set(id, { i, j });
      save();
      return true;
    },
    save,
    all: () => [...visited].map(([id, cell]) => ({ id, ...cell })),
  };
}