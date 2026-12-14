let worker, nextId = 0;
const pending = new Map();

function getWorker() {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./asset-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => pending.get(data.id)?.(data);
    worker.onerror = () => {
      worker.terminate();
      worker = null;
      for (const finish of pending.values()) finish();
    };
  } catch { worker = null; }
  return worker;
}

// Preserve normal fetch as a fallback when workers are unavailable.
export async function fetchAsset(url, signal) {
  signal?.throwIfAborted();
  const client = getWorker();
  let blob, status, error;
  if (client) {
    const response = await new Promise(resolve => {
      const id = ++nextId;
      const abort = () => { client.postMessage({ id }); finish(); };
      function finish(value) {
        pending.delete(id);
        signal?.removeEventListener('abort', abort);
        resolve(value);
      }
      pending.set(id, finish);
      signal?.addEventListener('abort', abort, { once: true });
      client.postMessage({ id, url });
    });
    blob = response?.blob; status = response?.status; error = response?.error;
    signal?.throwIfAborted();
    if (blob) return new Response(blob);
    if (status >= 400) return new Response(null, { status, statusText: error ?? `asset worker HTTP ${status}` });
  }
  return fetch(url, { signal });
}
