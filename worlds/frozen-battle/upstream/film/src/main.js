// The film player and the capture hooks.
//   ?capture=1&w=1920   no controls; window.film.still(spec) and window.film.renderFrame(i, opts)
import * as THREE from 'three';
import { createPipeline } from './gfx/pipeline.js';
import { makeWorld } from './world.js';
import { DURATION, SHOTS, CUT, battleTime, clockState, cameraAt } from './timeline.js';

const params = new URLSearchParams(location.search);
const capture = params.has('capture');
const W = Number(params.get('w')) || (capture ? 1920 : 1280);
const H = Math.round((W * 9) / 16);
const FPS = 30;

const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: capture, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.autoClear = false;
renderer.localClippingEnabled = true;     // the ship the flagship breaks in two
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

let pipeline, world;

function autoFocusVolume(pos, aim, fov) {
  const dir = aim.clone().sub(pos);
  const dist = dir.length();
  const reach = dist * Math.tan(THREE.MathUtils.degToRad(fov) / 2) * 2.2;
  world.focus.center.copy(aim);
  world.focus.radius = THREE.MathUtils.clamp(reach, 28, 170);
}

function filmView(t, shutter) {
  let tt = Math.max(0, Math.min(DURATION, t + shutter * (0.34 / FPS)));
  for (const cut of [7, CUT]) if (t >= cut ? tt < cut : tt >= cut) tt = t;
  world.update(battleTime(tt), tt);
  const c = cameraAt(tt);
  autoFocusVolume(c.pos, c.aim, c.fov);
  return { ...c, aperture: c.aperture ?? 0, exposure: c.exposure ?? 1, bloom: 0.6 };
}

const vec = (a) => new THREE.Vector3(...a);
function specView(spec, shutter) {
  if (!spec.cam) return filmView(spec.t ?? 0, shutter);
  const tau = (spec.tau ?? 3) + shutter * (spec.blur ?? 0);
  world.update(tau, tau);
  const inFrame = (a) => (spec.frame === 'capital' ? world.capital.world(...a) : vec(a));
  const pos = inFrame(spec.cam), aim = inFrame(spec.aim);
  const fov = spec.fov ?? 40;
  if (spec.shadow) { world.focus.center.copy(inFrame(spec.shadow.slice(0, 3))); world.focus.radius = spec.shadow[3]; }
  else autoFocusVolume(pos, aim, fov);
  return { pos, aim, fov, roll: spec.roll ?? 0, focus: spec.focus, aperture: spec.aperture ?? 0, exposure: spec.exposure ?? 1, bloom: spec.bloom ?? 0.6 };
}

function still(spec) {
  pipeline.render(world, (shutter) => specView(spec, shutter), { samples: spec.samples ?? 24, time: spec.t ?? spec.tau ?? 0 });
}

function renderFrame(i, { samples = 24 } = {}) {
  pipeline.render(world, (shutter) => filmView(i / FPS, shutter), { samples, time: i / FPS });
}

// ---------- page controls ----------
const $ = (id) => document.getElementById(id);
let t = Number(params.get('t')) || 0, playing = !capture && !params.has('t'), dirty = true, settled = 0, last = performance.now();

function controls() {
  SHOTS.forEach((shot, i) => {
    const b = document.createElement('button');
    b.style.flexGrow = shot.t1 - shot.t0;
    b.textContent = `${i + 1}  ${shot.name}`;
    b.onclick = () => { t = shot.t0; dirty = true; };
    $('shots').appendChild(b);
  });
  $('play').onclick = () => { if (t >= DURATION) t = 0; playing = !playing; dirty = true; };
  $('seek').oninput = (e) => { t = Number(e.target.value); playing = false; dirty = true; };
  addEventListener('keydown', (e) => {
    if (e.target.matches('input, textarea, [contenteditable]')) return;
    if (e.key === ' ') { e.preventDefault(); $('play').click(); }
  });
}

function frame(now) {
  // the first frame's timestamp can be older than the end of the build
  const dt = Math.max(0, Math.min(0.25, (now - last) / 1000));
  last = now;
  if (playing) {
    t = Math.min(DURATION, t + dt);
    if (t >= DURATION) playing = false;
    dirty = true;
  }
  if (dirty) {
    dirty = false;
    settled = 0;
    pipeline.render(world, (s) => filmView(t, s), { samples: 1, time: t });
  } else if (!playing && settled === 0 && now - last < 100) {
    // once the picture is paused, rebuild it at full quality
    settled = 1;
    pipeline.render(world, (s) => filmView(t, s), { samples: 16, time: t });
  }
  $('seek').value = t;
  $('play').textContent = playing ? 'Pause' : 'Play';
  $('state').textContent = `film ${t.toFixed(1)} s · battle clock ${battleTime(t).toFixed(1)} s · ${clockState(t)}`;
  requestAnimationFrame(frame);
}

window.film = { ready: false, fps: FPS, frames: DURATION * FPS, still, renderFrame };

try {
  setTimeout(() => {
    const t0 = performance.now();
    pipeline = createPipeline(renderer, W, H, { msaa: capture ? 0 : 4 });
    world = makeWorld(renderer, { shadowSize: capture ? 8192 : 4096, shared: pipeline.shared });
    window.film.info = { build: Math.round(performance.now() - t0), parts: world.count };
    $('loading').hidden = true;
    window.film.debug = { world, cameraAt, battleTime };
    window.film.ready = true;
    if (!capture) { controls(); last = performance.now(); requestAnimationFrame(frame); }
  }, 30);
} catch (e) {
  window.filmError = String(e.stack || e);
  throw e;
}
addEventListener('error', (e) => { window.filmError = String(e.message); });
