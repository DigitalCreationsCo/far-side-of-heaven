// Everything in the film, posed by the battle clock.
import * as THREE from 'three';
import { makeSky, LOOK } from './sky/sky.js';
import { shared } from './ships/hullmat.js';
import { buildFlagship } from './ships/flagship.js';
import { buildCapital } from './ships/capital.js';
import { buildFleet } from './ships/fleet.js';
import { makeFire } from './fx/fire.js';
import { makeDebris } from './fx/debris.js';
import { makeEffects, volleys } from './fx/effects.js';
import { T_HIT } from './timeline.js';
import { salvos, pointDefence, returnFire } from './gunnery.js';

export function makeWorld(renderer, { shadowSize = 4096, shared: pass } = {}) {
  const scene = new THREE.Scene(), volumes = new THREE.Scene(), fx = new THREE.Scene();
  const sky = makeSky(renderer);
  scene.environment = sky.environment();
  scene.environmentIntensity = LOOK.envPower;
  scene.add(sky.mesh);

  const sun = new THREE.DirectionalLight(LOOK.sunColor, LOOK.sunPower);
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  sun.shadow.bias = -0.00012;
  const bounce = new THREE.DirectionalLight(LOOK.bounce, LOOK.bouncePower);
  bounce.position.copy(LOOK.planet.center).normalize().multiplyScalar(400);
  const fill = new THREE.DirectionalLight(new THREE.Color(0.15, 0.29, 0.6), 0.85);   // cool against the firelight
  fill.position.set(0.7, 0.1, -0.5).multiplyScalar(400);
  const amb = new THREE.AmbientLight(LOOK.skyAmbient, 0.8);
  scene.add(sun, sun.target, bounce, fill, amb);

  const flagship = buildFlagship(T_HIT);
  const capital = buildCapital();
  const debris = makeDebris();
  const fleet = buildFleet();
  scene.add(flagship.group, capital.group, debris.group, fleet.group);

  const fire = makeFire(volumes, pass);
  scene.add(...fire.lamps);
  const effects = makeEffects(fx, pass, capital);
  scene.add(effects.muzzleLamp);
  effects.tracers(volleys(
    [new THREE.Vector3(30, 10, 0), new THREE.Vector3(-40, 8, 0), new THREE.Vector3(55, 6, 0), new THREE.Vector3(-120, 45, -140), new THREE.Vector3(192, -34, -218), new THREE.Vector3(-325, 22, -58)],
    [new THREE.Vector3(322, 40, -515), new THREE.Vector3(-420, 62, -600), new THREE.Vector3(62, -48, -800), new THREE.Vector3(-520, -8, 150), new THREE.Vector3(420, 92, 62)],
    3, T_HIT,   // the first three friendly batteries are on the flagship and die with it
  ));
  // the flagship's own fight: main guns, point defence, and the enemy shooting back
  scene.add(...effects.broadside(salvos(flagship.guns)));
  effects.tracers(pointDefence(), { impact: false });
  effects.tracers(returnFire());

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

  // per sample: shadow frustum around the subject, the sun nudged within its disc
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
    // snap to the texel grid so shadows do not crawl as the focus moves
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

  return { scene, volumes, fx, update, prepare, focus, capital, fire, count: flagship.count + capital.count + debris.count + fleet.count };
}
