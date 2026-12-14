// Retain compressed bytes, never decoded images or GPU objects. Blobs can
// cross the worker boundary without cloning their entire backing storage.
// In-flight requests are deduplicated by URL: positional prefetch often races
// the real world load when the player sprints, and both sides want the same bytes.
const cache = new Map(), requests = new Map(), inflight = new Map();
const LIMIT = 64 * 1024 * 1024;
let bytes = 0;

function cacheBlob(url, blob) {
  if (!blob || blob.size > LIMIT) return;
  if (cache.has(url)) bytes -= cache.get(url).size;
  cache.delete(url);
  cache.set(url, blob);
  bytes += blob.size;
  while (bytes > LIMIT) {
    const oldest = cache.keys().next().value;
    bytes -= cache.get(oldest).size;
    cache.delete(oldest);
  }
}

function cachedBlob(url) {
  const blob = cache.get(url);
  if (!blob) return null;
  // Refresh insertion order; this is the worker's least-recently-used eviction policy.
  cache.delete(url);
  cache.set(url, blob);
  return blob;
}

async function fetchEntry(entry) {
  try {
    const response = await fetch(entry.url, { signal: entry.controller.signal });
    if (!response.ok) return { status: response.status };
    return { blob: await response.blob(), status: response.status };
  } catch (error) {
    return { status: 0, error: error?.message ?? 'asset fetch failed' };
  } finally {
    inflight.delete(entry.url);
  }
}

self.onmessage = ({ data: { id, url } }) => {
  if (!url) {
    const entry = requests.get(id);
    if (!entry) return;
    requests.delete(id);
    entry.subscribers.delete(id);
    if (!entry.subscribers.size) {
      entry.controller.abort();
      inflight.delete(entry.url);
    }
    return;
  }

  const cached = cachedBlob(url);
  if (cached) {
    self.postMessage({ id, blob: cached });
    return;
  }

  let entry = inflight.get(url);
  if (!entry) {
    entry = { url, controller: new AbortController(), subscribers: new Set() };
    inflight.set(url, entry);
    fetchEntry(entry).then(({ blob, status, error }) => {
      cacheBlob(url, blob);
      for (const subscriber of entry.subscribers) self.postMessage({ id: subscriber, blob, status, error });
    });
  }
  entry.subscribers.add(id);
  requests.set(id, entry);
};
