import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function createWorker(fetchImpl) {
  const context = vm.createContext({
    self: { postMessage: vi.fn() },
    fetch: fetchImpl,
    AbortController,
    Blob,
  });
  vm.runInContext(readFileSync('src/asset-worker.js', 'utf8'), context);
  return context.self;
}
const flush = async (turns = 4) => { for (let i = 0; i < turns; i++) await new Promise(resolve => setImmediate(resolve)); };

describe('asset worker', () => {
  it('deduplicates concurrent requests, caches bytes, and reports HTTP failures', async () => {
    const blob = new Blob(['abc']);
    const fetchImpl = vi.fn(async url => ({ ok: true, status: 200, blob: async () => blob }));
    const worker = createWorker(fetchImpl);

    worker.onmessage({ data: { id: 1, url: 'http://x/worlds/a/model.glb' } });
    worker.onmessage({ data: { id: 2, url: 'http://x/worlds/a/model.glb' } });
    await flush();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(worker.postMessage).toHaveBeenCalledWith({ id: 1, blob, status: 200, error: undefined });
    expect(worker.postMessage).toHaveBeenCalledWith({ id: 2, blob, status: 200, error: undefined });

    worker.onmessage({ data: { id: 3, url: 'http://x/worlds/a/model.glb' } });
    await flush();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(worker.postMessage).toHaveBeenCalledWith({ id: 3, blob });

    fetchImpl.mockImplementationOnce(async () => ({ ok: false, status: 404 }));
    worker.onmessage({ data: { id: 4, url: 'http://x/worlds/a/missing.glb' } });
    await flush();
    expect(worker.postMessage).toHaveBeenCalledWith({ id: 4, blob: undefined, status: 404, error: undefined });
  });

  it('keeps a shared fetch alive until every subscriber aborts', async () => {
    let signalSeen;
    const blob = new Blob(['abc']);
    const fetchImpl = vi.fn((url, { signal }) => {
      signalSeen = signal;
      return Promise.resolve({ ok: true, status: 200, blob: async () => blob });
    });
    const worker = createWorker(fetchImpl);
    worker.onmessage({ data: { id: 1, url: 'http://x/worlds/a/model.glb' } });
    worker.onmessage({ data: { id: 2, url: 'http://x/worlds/a/model.glb' } });
    worker.onmessage({ data: { id: 1 } });
    expect(signalSeen.aborted).toBe(false);
    worker.onmessage({ data: { id: 2 } });
    await flush();
    expect(signalSeen.aborted).toBe(true);
  });

  it('evicts least recently used blobs beyond the byte limit', async () => {
    const large = () => new Blob([new Uint8Array(33 * 1024 * 1024)]);
    const fetchImpl = vi.fn(async url => ({ ok: true, status: 200, blob: large }));
    const worker = createWorker(fetchImpl);
    worker.onmessage({ data: { id: 1, url: 'http://x/a' } });
    await flush();
    worker.onmessage({ data: { id: 2, url: 'http://x/b' } });
    await flush();
    // The first entry was evicted, so requesting it performs a second underlying fetch.
    worker.onmessage({ data: { id: 3, url: 'http://x/a' } });
    await flush();
    expect(fetchImpl.mock.calls.filter(([url]) => url === 'http://x/a')).toHaveLength(2);
  });
});
