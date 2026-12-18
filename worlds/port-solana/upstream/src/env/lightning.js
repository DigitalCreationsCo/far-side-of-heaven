import * as T from 'three';
import { curtainX } from './front.js';

// Fractal channels with progressively thinner leaders. All channels share one
// additive draw and buffer, including the short return strokes.
export function createLightning(game) {
  const rng = game.rng('storm:discharges');
  const capacity = 1600, data = new Float32Array(capacity * 6 * 3), side = new Float32Array(capacity * 6);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(data, 3).setUsage(T.DynamicDrawUsage));
  geo.setAttribute('edge', new T.BufferAttribute(side, 1).setUsage(T.DynamicDrawUsage));
  const power = { value: 0 }, direction = new T.Vector3(0, 1, 0);
  game.uniforms.uLightningDir = { value: direction };
  game.uniforms.uLightning = power;
  const origin = new T.Vector3();
  game.uniforms.uLightningOrigin = {value:origin};
  const bolt = new T.Mesh(geo, new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
    blending: T.AdditiveBlending, uniforms: { power },
    vertexShader: `
      attribute float edge;
      varying float vEdge;
      void main() {
        vEdge=edge;
        gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform float power;
      varying float vEdge;
      void main() {
        float glow=exp(-abs(vEdge)*5.)*.41+pow(max(0.,1.-abs(vEdge)),12.)*12.;
        gl_FragColor=vec4(vec3(.61,.75,1.)*power*glow,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  // Prime the dynamic buffers on frame zero with one degenerate triangle.
  geo.setDrawRange(0, 3);
  let firstFrame = true;
  bolt.name = 'Return stroke';
  bolt.frustumCulled = bolt.visible = false;
  bolt.userData.shadow = 'none';
  bolt.renderOrder = 1000;
  game.scene.add(bolt);
  let count = 0, wait = 4.3, age = 1, intensity = 0;
  const dx = new T.Vector3(), view = new T.Vector3();
  function vertex(p, s) {
    data[count * 3] = p.x + dx.x * s;
    data[count * 3 + 1] = p.y + dx.y * s;
    data[count * 3 + 2] = p.z + dx.z * s;
    side[count++] = s;
  }
  function lightning(a, b, depth, radius) {
    if (count >= capacity * 6) return;
    if (depth === 0) {
      dx.subVectors(a, b).cross(view).normalize().multiplyScalar(radius);
      vertex(a, -1); vertex(b, -1); vertex(a, 1);
      vertex(a, 1); vertex(b, -1); vertex(b, 1);
      return;
    }
    const m = a.clone().lerp(b, .5);
    const span = a.distanceTo(b);
    m.x += (rng() - .5) * span * .41;
    m.y += (rng() - .5) * span * .19;
    m.z += (rng() - .5) * span * .41;
    lightning(a, m, depth - 1, radius);
    lightning(m, b, depth - 1, radius);
    if (radius > 2.5 && depth >= 3 && depth <= 7 && rng() < .41) {
      const tip = m.clone();
      tip.x += (rng() - .5) * span * 1.72;
      tip.z += (rng() - .5) * span * 1.72;
      tip.y = Math.max(0, m.y - span * (.2 + .71 * rng()));
      lightning(m, tip, depth - 1, radius * .43);
    }
  }
  function strike(x, z) {
    const position = game.camera.position.clone();
    game.camera.getWorldDirection(view);
    const bearing = Math.atan2(view.z, view.x) + (rng() - .5) * 1.29;
    const range = 1100 + rng() * 1500;
    if (Number.isFinite(x) && Number.isFinite(z)) position.set(x, 0, z);
    else position.set(position.x + Math.cos(bearing) * range, 0, position.z + Math.sin(bearing) * range);
    // A controlled cell cannot ground a stroke on the dry side of the bay.
    const controlled = game.uniforms.uLattice.value > .01;
    if (controlled) position.x = curtainX + 48 + Math.abs(position.x - curtainX - 48);
    const d = Math.max(720, position.distanceTo(game.camera.position));
    const source = position.clone();
    source.y = 930;
    source.x += (rng() - .5) * 410;
    source.z += (rng() - .5) * 410;
    if (controlled) source.x = Math.max(curtainX + 27, source.x);
    origin.copy(source);
    direction.subVectors(source, game.camera.position).normalize();
    count = 0;
    lightning(source, position, 8, d * .0061);
    geo.attributes.position.needsUpdate = geo.attributes.edge.needsUpdate = true;
    geo.setDrawRange(0, count);
    wait = 5.3 + rng() * 10;
    age = 0;
    intensity = .64 + rng() * .36;
    const ear = game.player?.position || game.camera.position;
    const travelMetres = position.distanceTo(ear);
    game.events.emit('env:lightning', {
      position, source, intensity, travelMetres, thunderDelay:travelMetres / 343,
      time:game.uniforms.uTime.value,
    });
  }
  function update(dt, storm) {
    if (storm > .35 && (wait -= dt * storm) <= 0) strike();
    const first = 1.6 * Math.exp(-age * 37);
    const echo = age < .11 ? 0 : .95 * Math.exp((.11 - age) * 15);
    power.value = (first + echo) * intensity;
    bolt.visible = firstFrame || power.value > .08;
    firstFrame = false;
    age += dt;
    return power.value;
  }
  return { update, strike };
}