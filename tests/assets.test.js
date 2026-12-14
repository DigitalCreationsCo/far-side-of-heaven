import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

async function importAssets() {
  vi.resetModules();
  return import('../src/assets.js');
}

describe('fetchAsset', () => {
  beforeEach(() => vi.unstubAllGlobals());
  afterEach(() => vi.unstubAllGlobals());

  it('returns a Response for a worker blob and preserves HTTP failures without refetching', async () => {
    const instances = [];
    class FakeWorker {
      constructor() { instances.push(this); }
      postMessage(message) { this.lastMessage = message; }
      terminate() {}
    }
    vi.stubGlobal('Worker', FakeWorker);
    const { fetchAsset } = await importAssets();

    const pending = fetchAsset('http://localhost/worlds/a/asset.glb');
    const worker = instances[0], id = worker.lastMessage.id;
    worker.onmessage({ data: { id, blob: new Blob(['abc']), status: 200 } });
    const response = await pending;
    expect(response.ok).toBe(true);
    expect(await response.text()).toBe('abc');

    const failed = fetchAsset('http://localhost/worlds/a/missing.glb');
    const idFailed = worker.lastMessage.id;
    worker.onmessage({ data: { id: idFailed, status: 404, error: 'not found' } });
    const responseFailed = await failed;
    expect(responseFailed.status).toBe(404);
    expect(responseFailed.statusText).toBe('not found');
  });

  it('falls back to native fetch when a Worker cannot be constructed', async () => {
    vi.stubGlobal('Worker', class { constructor() { throw new Error('workers unavailable'); } });
    const nativeResponse = new Response('native', { status: 200 });
    const fetchNative = vi.fn(async () => nativeResponse);
    vi.stubGlobal('fetch', fetchNative);
    const { fetchAsset } = await importAssets();
    expect(await (await fetchAsset('http://localhost/worlds/a/asset.glb')).text()).toBe('native');
    expect(fetchNative).toHaveBeenCalledWith('http://localhost/worlds/a/asset.glb', { signal: undefined });
  });

  it('falls back when the worker errors and honours abort signals', async () => {
    const instances = [];
    class FakeWorker {
      constructor() { instances.push(this); }
      postMessage() {}
      terminate() { this.terminated = true; }
    }
    vi.stubGlobal('Worker', FakeWorker);
    const nativeResponse = new Response('fallback', { status: 200 });
    vi.stubGlobal('fetch', vi.fn(async () => nativeResponse));
    const { fetchAsset } = await importAssets();

    const workerFailed = fetchAsset('http://localhost/worlds/a/asset.glb');
    instances[0].onerror(new Error('worker failed'));
    expect(instances[0].terminated).toBe(true);
    expect(await (await workerFailed).text()).toBe('fallback');

    // A fresh worker request is cancelled before any response arrives. The client-side abort
    // resolves its worker wait, then throwIfAborted prevents a duplicate native fetch.
    const { fetchAsset: fetchAssetFresh } = await importAssets();
    const controller = new AbortController();
    const aborted = fetchAssetFresh('http://localhost/worlds/a/asset.glb', controller.signal);
    controller.abort();
    await expect(aborted).rejects.toThrow();
  });
});
