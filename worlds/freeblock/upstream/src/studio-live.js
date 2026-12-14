// Static pages never receive the discovery tag, including local previews of Pages builds.
export async function connectStudioLive(controller, warn) {
  const marker = document.querySelector('meta[name="freeblock-live-api"]');
  if (!marker) return () => {};
  const clientId = crypto.randomUUID();
  const endpoint = new URL('world-blueprint', new URL(marker.content, location.href));
  const first = await fetch(endpoint, { cache: 'no-store' });
  if (!first.ok) return () => {};
  const snapshot = await first.json();
  let revision = snapshot.revision,
    remoteEpoch = 0,
    stopped = false,
    queued = Promise.resolve();
  function accept(update) {
    if (stopped || update.revision < revision) return;
    revision = update.revision;
    if (update.clientId !== clientId) {
      remoteEpoch++;
      controller.importBlueprint(update.blueprint, { source: 'live' });
    }
  }
  async function publish(blueprint) {
    if (stopped) return;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId, expectedRevision: revision, blueprint }),
    });
    if (response.status === 409) {
      accept(await response.json());
      warn('Live world changed. Review the current blueprint.');
    } else if (response.ok) accept(await response.json());
    else throw new Error('Live blueprint could not be saved');
  }
  if (
    snapshot.source === 'default' ||
    location.hash.startsWith('#bp=') ||
    ['bp','baseLayout','seed','theme','scale','time','weather','preset'].some(key => new URLSearchParams(location.search).has(key))
  ) {
    await publish(controller.exportBlueprint());
  } else accept(snapshot);
  const unsubscribe = controller.subscribe((receipt) => {
    const epoch = remoteEpoch;
    if (receipt.source !== 'live')
      queued = queued
        .then(() => epoch === remoteEpoch && publish(receipt.blueprint))
        .catch((e) => warn(e.message));
  });
  const stream = new EventSource(marker.content);
  stream.addEventListener('blueprint', (event) => {
    try {
      accept(JSON.parse(event.data));
    } catch (error) {
      warn(error.message);
    }
  });
  return () => {
    stopped = true;
    unsubscribe();
    stream.close();
  };
}
