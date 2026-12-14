// Adapter-owned derivative of upstream/film/src/world.js (MIT, copyright millZach).
// It preserves the original scene assembly and per-frame contracts, but construction is async so
// The host can time-slice the procedural ship builds instead of freezing the world being departed.
import * as THREE from 'three';
import { makeSky, LOOK } from './upstream/film/src/sky/sky.js';
import { shared } from './upstream/film/src/ships/hullmat.js';
import { buildFlagship } from './upstream/film/src/ships/flagship.js';
import { buildCapital } from './upstream/film/src/ships/capital.js';
import { buildFleet } from './upstream/film/src/ships/fleet.js';
import { makeFire } from './upstream/film/src/fx/fire.js';
import { makeDebris } from './upstream/film/src/fx/debris.js';
import { makeEffects, volleys } from './upstream/film/src/fx/effects.js';
import { T_HIT } from './upstream/film/src/timeline.js';
import { salvos, pointDefence, returnFire } from './upstream/film/src/gunnery.js';

// Upstream bakePlanet() intentionally returns only a texture. Keep the cube target reachable here so
// the adapter can release its framebuffer when the world unloads. The patch is synchronous and local:
// makeSky() neither awaits nor reenters user code while the prototype is wrapped.
function makeSkyWithOwnedTargets(renderer, options) {
  const originalUpdate = THREE.CubeCamera.prototype.update;
  let planetTarget = null;
  let bakeScene = null;
  THREE.CubeCamera.prototype.update = function captureBakeTarget(rendererArg, sceneArg) {
    planetTarget = this.renderTarget;
    bakeScene = sceneArg;
    return originalUpdate.call(this, rendererArg, sceneArg);
  };
  let sky;
  try {
    sky = makeSky(renderer, options);
  } finally {
    THREE.CubeCamera.prototype.update = originalUpdate;
  }
  bakeScene?.traverse(object => object.geometry?.dispose());
  return { sky, planetTarget };
}

function bakeSkyEnvironment(renderer, sky) {
  const cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
  const camera = new THREE.CubeCamera(1, 500, cube);
  const captureScene = new THREE.Scene();
  captureScene.add(new THREE.Mesh(sky.mesh.geometry, sky.mesh.material));
  sky.uniforms.uEye.value.set(0, 0, 0);
  sky.uniforms.uPixel.value = Math.PI / 2 / 256;
  sky.uniforms.uDisc.value = 0;
  camera.update(renderer, captureScene);
  sky.uniforms.uDisc.value = 1;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromCubemap(cube.texture);
  pmrem.dispose();
  cube.dispose();
  return target;
}

export async function makeFrozenWorld(renderer, {
  shadowSize = 2048,
  planetSize = 1024,
  shared: pass,
  breathe = async () => {},
} = {}) {
  const scene = new THREE.Scene(), volumes = new THREE.Scene(), fx = new THREE.Scene();
  const { sky, planetTarget } = makeSkyWithOwnedTargets(renderer, { planetSize });
  const environmentTarget = bakeSkyEnvironment(renderer, sky);
  scene.environment = environmentTarget.texture;
  scene.environmentIntensity = LOOK.envPower;
  scene.add(sky.mesh);

  const sun = new THREE.DirectionalLight(LOOK.sunColor, LOOK.sunPower);
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  sun.shadow.bias = -0.00012;
  const bounce = new THREE.DirectionalLight(LOOK.bounce, LOOK.bouncePower);
  bounce.position.copy(LOOK.planet.center).normalize().multiplyScalar(400);
  const fill = new THREE.DirectionalLight(new THREE.Color(0.15, 0.29, 0.6), 0.85);
  fill.position.set(0.7, 0.1, -0.5).multiplyScalar(400);
  const amb = new THREE.AmbientLight(LOOK.skyAmbient, 0.8);
  scene.add(sun, sun.target, bounce, fill, amb);
  await breathe();

  const flagship = buildFlagship(T_HIT);
  await breathe();
  const capital = buildCapital();
  await breathe();
  const debris = makeDebris();
  const fleet = buildFleet();
  scene.add(flagship.group, capital.group, debris.group, fleet.group);
  await breathe();

  const fire = makeFire(volumes, pass);
  scene.add(...fire.lamps);
  const effects = makeEffects(fx, pass, capital);
  scene.add(effects.muzzleLamp);
  effects.tracers(volleys(
    [new THREE.Vector3(30, 10, 0), new THREE.Vector3(-40, 8, 0), new THREE.Vector3(55, 6, 0), new THREE.Vector3(-120, 45, -140), new THREE.Vector3(192, -34, -218), new THREE.Vector3(-325, 22, -58)],
    [new THREE.Vector3(322, 40, -515), new THREE.Vector3(-420, 62, -600), new THREE.Vector3(62, -48, -800), new THREE.Vector3(-520, -8, 150), new THREE.Vector3(420, 92, 62)],
    3, T_HIT,
  ));
  scene.add(...effects.broadside(salvos(flagship.guns)));
  effects.tracers(pointDefence(), { impact: false });
  effects.tracers(returnFire());
  await breathe();

  const focus = { center: new THREE.Vector3(), radius: 120 };
  const side = new THREE.Vector3(), up = new THREE.Vector3();

  function update(tau) {
    shared.uTau.value = tau;
    flagship.update(tau);
    capital.update(tau);
    fleet.update(tau);
    fire.update(tau);
    effects.update(tau);
  }

  function prepare(camera, { sunJitter = [0, 0], pixel, res = 1 }) {
    sky.uniforms.uRes.value = res;
    shared.uEye.value.copy(camera.position);
    sky.uniforms.uEye.value.copy(camera.position);
    sky.uniforms.uPixel.value = pixel;
    fire.sort(camera);
    const R = focus.radius, D = R * 3 + 200;
    side.crossVectors(LOOK.sunDir, up.set(0, 1, 0)).normalize();
    up.crossVectors(side, LOOK.sunDir).normalize();
    const spread = 0.0075;
    const texel = (2 * R) / sun.shadow.mapSize.x;
    const cx = Math.round(focus.center.dot(side) / texel) * texel - focus.center.dot(side);
    const cy = Math.round(focus.center.dot(up) / texel) * texel - focus.center.dot(up);
    sun.target.position.copy(focus.center).addScaledVector(side, cx).addScaledVector(up, cy);
    sun.position.copy(LOOK.sunDir).addScaledVector(side, sunJitter[0] * spread).addScaledVector(up, sunJitter[1] * spread).normalize().multiplyScalar(D).add(sun.target.position);
    sun.target.updateMatrixWorld();
    const c = sun.shadow.camera;
    c.left = c.bottom = -R;
    c.right = c.top = R;
    c.near = D - R * 2.5;
    c.far = D + R * 2.5;
    c.updateProjectionMatrix();
    sun.shadow.normalBias = texel * 1.6;
  }

  return {
    scene, volumes, fx, update, prepare, focus, capital, debris, fire, sky,
    planetTarget, environmentTarget,
    staticRoots: [flagship.group, capital.group, debris.group, fleet.group],
    count: flagship.count + capital.count + debris.count + fleet.count,
  };
}
