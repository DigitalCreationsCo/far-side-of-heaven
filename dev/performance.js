import { FRAME_BUDGET_MS } from '../src/performance.js';
import { percentile } from '../src/metrics.js';

// Profile one world at a time. The game inside the frame uses its normal animation loop.
const options = new URLSearchParams(location.search);
const frame = document.querySelector('iframe');
const report = document.querySelector('#report');
const ids = await (await fetch('../worlds/registry.json')).json();
const seconds = Math.max(1, Math.min(30, Number(options.get('seconds')) || 3));
const tier = options.get('quality') || 'high';
const selected = options.get('worlds')?.split(',').filter(id => ids.includes(id)) ?? ids;
const results = [`1280×720 CSS • ${tier} • ${seconds}s per sample`,
  `world / phase       FPS    p95   p99   worst ms   >${FRAME_BUDGET_MS.toFixed(2)}ms    CPU ms    calls   triangles   targets MB`];
const print = status => { report.textContent = results.join('\n') + '\n' + status; };
const tick = () => new Promise(resolve => requestAnimationFrame(resolve));
const fixed = (value, width = 6) => value.toFixed(1).padStart(width);

// Inspect a separate frame so diagnostic instrumentation cannot inflate measured times.
async function inspectDraws(renderer, player) {
  const draws = new Map();
  const original = renderer.renderBufferDirect;
  const heading = player.state.heading;
  renderer.renderBufferDirect = function(camera, scene, geometry, material, mesh, group) {
    const start = this.info.render.triangles;
    original.call(this, camera, scene, geometry, material, mesh, group);
    const triangles = this.info.render.triangles - start;
    const label = [camera.isOrthographicCamera ? 'ortho' : 'perspective', material.type,
      mesh.name || mesh.type, geometry.type, geometry.attributes.position?.count].join(' ');
    const row = draws.get(label) ?? { label, triangles: 0, calls: 0 };
    row.triangles += triangles;
    row.calls++;
    draws.set(label, row);
  };
  try {
    player.state.heading += 0.001;
    await tick();
  } finally {
    renderer.renderBufferDirect = original;
    player.state.heading = heading;
  }
  for (const row of [...draws.values()].sort((a,b) => b.triangles - a.triangles).slice(0, 15)) {
    results.push(`  ${row.triangles} tris in ${row.calls} draws • ${row.label}`);
  }
}

async function measure(id) {
  const neighbor = options.get('neighbor');
  const pair = neighbor && ids.includes(neighbor) ? [id, neighbor] : [id];
  const params = new URLSearchParams({ worlds: pair.join(','), start: id, seed: options.get('seed') || '4400', quality: tier });
  const cross = options.has('cross');
  const edgeOnly = options.has('edge') || cross;
  const edgeU = cross ? 0.999 : 0.90;
  const north = options.get('side') === 'north';
  const direction = north ? 0 : -Math.PI / 2;
  const edge = north ? { u: 0, v: -edgeU } : { u: edgeU, v: 0 };
  const adjacent = north ? [0, -1] : [1, 0];
  if (edgeOnly) {
    for (const [key, value] of Object.entries(edge)) params.set(key, value);
    params.set('heading', direction);
  }
  print(`Loading ${id}`);
  await new Promise(resolve => {
    frame.onload = resolve;
    frame.src = '../?' + params;
  });
  const started = performance.now();
  async function ready() {
    for (;;) {
      await tick();
      const game = frame.contentWindow.farSideOfHeaven;
      if (performance.now() - started > 120000) throw Error('Timeout waiting for visible layers');
      if (!game) continue;
      const { metrics, renderer, host } = game;
      const state = metrics.snapshot({ renderer, host });
      if (state.worlds.some(w => w.status === 'failed')) throw Error('World load failed');
      if (state.layers.live && !state.layers.waiting && state.worlds.every(w => w.status !== 'loading')) return game;
    }
  }
  const { metrics, renderer, host, player, qualityController, atlas } = await ready();
  const key = type => frame.contentDocument.dispatchEvent(new frame.contentWindow.KeyboardEvent(type, { code: 'KeyW', bubbles: true, cancelable: true }));
  async function sample(phase, heading, moving) {
    print(`Measuring ${id} / ${phase}`);
    const settle = performance.now();
    while (performance.now() - settle < 900) await tick();
    metrics.reset();
    // HUD statistics use a short rolling window. Keep every interval in this sample,
    // including late frames on either side of a crossing.
    const intervals = [];
    let calls = 0, triangles = 0, cpu = 0, elapsed = 0;
    const record = metrics.recordFrame;
    metrics.recordFrame = data => {
      record(data);
      intervals.push(data.frameMs);
      elapsed += data.frameMs;
      cpu += data.cpuMs;
      calls += data.renderer.info.render.calls;
      triangles += data.renderer.info.render.triangles;
    };
    const begin = performance.now();
    try {
      if (cross) key('keydown');
      while (performance.now() - begin < seconds * 1000) {
        if (moving) player.state.heading = heading + 0.45 * Math.sin((performance.now() - begin) * 0.002);
        await tick();
      }
    } finally {
      if (cross) key('keyup');
      metrics.recordFrame = record;
    }
    const s = metrics.snapshot({ renderer, host });
    const count = intervals.length;
    if (!count || !s.layers.live || s.worlds.some(w => w.status === 'failed')) throw Error('No valid live sample');
    if (cross && (player.state.position.i !== adjacent[0] || player.state.position.j !== adjacent[1])) {
      throw Error('Did not cross the requested edge');
    }
    if (neighbor && (cross || phase === 'edge') && !s.layers.entries.some(layer => layer.id === neighbor && layer.mode !== 'waiting')) {
      throw Error('Requested neighbour absent from final layers: ' + neighbor);
    }
    const slow = intervals.filter(ms => ms > FRAME_BUDGET_MS).length;
    const p95Ms = percentile(intervals, 0.95), p99Ms = percentile(intervals, 0.99), maxMs = Math.max(...intervals);
    const cpuAvgMs = cpu / count, callsAvg = calls / count, trianglesAvg = triangles / count;
    const label = (id + '/' + phase).padEnd(20);
    results.push(label + fixed(1000 * count / elapsed) + fixed(p95Ms) + fixed(p99Ms) + fixed(maxMs, 8)
      + `${slow}/${count}`.padStart(11) + fixed(cpuAvgMs, 10) + fixed(callsAvg, 9)
      + String(Math.round(trianglesAvg)).padStart(12) + fixed(s.memory.renderTargetBytes / 1048576, 10)
      + '  ' + s.layers.entries.map(layer => layer.id).join('+') + ' ' + qualityController.quality().name);
    print('');
  }
  try {
    if (!edgeOnly) {
      if (options.has('draws')) await inspectDraws(renderer, player);
      await sample('still', 0, false);
      await sample('turn', 0, true);
      player.setPosition({ i: 0, j: 0, ...edge });
      player.state.heading = direction;
      await tick();
      await ready();
    }
    if (pair.length > 1 && atlas.worldAt(...adjacent).id !== neighbor) {
      results.push(id + ' • atlas selected ' + atlas.worldAt(...adjacent).id + ' on the requested edge');
    }
    await sample(cross ? 'cross' : 'edge', direction, !cross);
  } finally {
    renderer.setAnimationLoop(null);
    host.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
for (const id of selected) {
  try { await measure(id); } catch (error) { results.push(id + ' • ' + error.message); }
}
frame.remove();
print('Complete');
