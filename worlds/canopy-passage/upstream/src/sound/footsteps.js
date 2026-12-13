import { noise2, pathX, smoothstep } from '../world/trail.js';

const gateX = pathX(81.3), gateCos = Math.cos(.085), gateSin = Math.sin(.085);
// Position, size, turn and exposure of the individual flags emerging from the approach soil.
const sunkenFlags = [
  [.69, 9.18, 1.55, 1.40, -.19, .52], [-.50, 8.80, .70, .96, .16, .37],
  [-.89, 7.78, 1.61, 1.32, -.073, .67], [.64, 7.74, 1.49, 1.54, .046, .83],
  [1.79, 7.30, .78, 1.06, .135, .45], [-1.39, 6.59, 1.04, .93, -.075, .62],
  [.16, 6.55, 1.96, .97, .018, .92], [1.55, 6.29, .88, 1.13, -.092, .76],
];

function flagCover(x, z) {
  if (z > -71 || z < -90) return 0;
  const dx = x - gateX, dz = z + 81.3;
  const u = gateCos * dx - gateSin * dz, v = gateSin * dx + gateCos * dz;
  if (v > 5.99) {
    let cover = 0;
    for (const [cx, cz, width, depth, turn, exposed] of sunkenFlags) {
      const a = u - cx, b = v - cz, c = Math.cos(turn), s = Math.sin(turn);
      const edge = Math.min(width / 2 - Math.abs(a * c - b * s), depth / 2 - Math.abs(a * s + b * c));
      cover = Math.max(cover, exposed * smoothstep(-.09, .08, edge));
    }
    return cover;
  }
  const halfWidth = 1.46 + .75 * smoothstep(-7.50, -3.34, v) - .29 * smoothstep(3.48, 5.5, v);
  const offset = .19 * smoothstep(3.48, 5.50, v);
  const edge = Math.min(halfWidth - Math.abs(u - offset), v + 8.01, 6.01 - v);
  const joint = noise2(u * 1.5 + 13, v * 1.2);
  const broken = (1 - smoothstep(-7.5, -4.8, v)) * (1 - smoothstep(-.85, .05, u));
  return smoothstep(-.10, .09, edge) * (1 - broken * .80 * (1 - smoothstep(.22, .62, joint)));
}

function bankCover(x, z) {
  const s = -z;
  const shore = (Math.hypot((x - 1.4) / 14, (s - 107.5) / 10.2) - 1) * 10.2;
  const outletX = 10 + (96 - s) * .137 + 1.65 * Math.sin((s - 92) * .155);
  const outlet = smoothstep(69, 77, s) * (1 - smoothstep(2.4, 9.2, Math.abs(x - outletX)));
  return Math.max(1 - smoothstep(1.8, 11, shore), outlet);
}

export function createFootsteps(ctx, output, { random, noise, isStoneAt }) {
  const brown = noise('brown'), pink = noise('pink'), white = noise('white');
  const feet = [-1, 1].map(side => {
    const pan = ctx.createStereoPanner();
    pan.pan.value = side * .11;
    pan.connect(output);
    return pan;
  });
  const voices = new Map();
  const between = (a, b) => a + (b - a) * random();
  let side = -1, disposed = false;

  function pulse(foot, buffer, at, gain, rise, duration, fromHz, toHz, q) {
    if (gain < .004) return;
    const source = ctx.createBufferSource(), band = ctx.createBiquadFilter(), envelope = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = between(.89, 1.12);
    band.type = 'bandpass';
    band.Q.value = q;
    band.frequency.setValueAtTime(fromHz, at);
    band.frequency.exponentialRampToValueAtTime(toHz, at + duration);
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(gain, at + rise);
    envelope.gain.exponentialRampToValueAtTime(gain * .10, at + rise + (duration - rise) * .61);
    envelope.gain.exponentialRampToValueAtTime(gain * .006, at + duration - .002);
    envelope.gain.linearRampToValueAtTime(0, at + duration);
    source.connect(band).connect(envelope).connect(foot);
    function release() {
      source.disconnect(); band.disconnect(); envelope.disconnect();
      voices.delete(source);
    }
    voices.set(source, release);
    source.onended = release;
    source.start(at, random() * buffer.duration);
    source.stop(at + duration);
  }

  function step(time, state) {
    if (disposed) return;
    const foot = feet[side < 0 ? 0 : 1];
    const x = state.x + side * .11 * Math.cos(state.heading), z = state.z - side * .11 * Math.sin(state.heading);
    foot.pan.setValueAtTime(side * between(.09, .14), time);
    side = -side;
    const stone = isStoneAt ? Number(isStoneAt(x,z))
      : typeof state.onStone === 'boolean' ? Number(state.onStone) : flagCover(x, z);
    const gravel = (1 - stone) * bankCover(x, z), earth = 1 - stone - gravel;
    const wet = noise2(x * .65 + 4, z * .73 + 8);
    const weight = between(.89, 1.12) * (.74 + .26 * smoothstep(.2, 1.85, state.speed));
    const sole = time + between(.042, .067) + stone * .012;

    // The heel loads the ground first. The broader, quieter second contact rolls onto the sole.
    pulse(foot, brown, time, weight * (.54 + .09 * stone), between(.007, .012) - .004 * stone,
      between(.080, .112) - .017 * stone, between(205, 300) + 114 * stone, 100 + 72 * stone, .70);
    pulse(foot, pink, sole, weight * (.26 + .055 * stone), between(.009, .017),
      between(.080, .128), between(360, 510) + 160 * stone, between(162, 235), .72);

    // Wet loam closes around the sole, then releases as a few litter folds settle out of time.
    if (earth > .02) {
      pulse(foot, pink, sole + between(.012, .034), weight * earth * (.10 + .19 * wet),
        between(.013, .025), between(.081, .126), between(320, 530), between(650, 980), 1.12);
      const folds = 1 + Math.floor(random() * 3);
      for (let i = 0; i < folds; i++) {
        pulse(foot, white, time + between(.009, .038) + i * between(.023, .043),
          weight * earth * between(.086, .19) * (1 - .42 * wet), between(.002, .006),
          between(.028, .059), between(2100, 4100), between(1300, 2250), .86);
      }
    }
    if (stone > .02) {
      pulse(foot, pink, time + .002, weight * stone * between(.23, .32), .0025,
        between(.027, .043), between(740, 1180), between(380, 540), .68);
      pulse(foot, white, sole + between(.009, .027), weight * stone * between(.050, .10), .003,
        between(.026, .047), between(1650, 2850), between(800, 1410), .90);
    }
    // The saturated bank has a damp shuffle with several short, irregular pebble contacts.
    if (gravel > .02) {
      pulse(foot, pink, sole + between(.004, .017), weight * gravel * .30, .013,
        between(.075, .12), between(810, 1100), between(370, 660), .76);
      const stones = 3 + Math.floor(random() * 3);
      for (let i = 0; i < stones; i++) {
        pulse(foot, white, time + between(.007, .033) + i * between(.012, .023),
          weight * gravel * between(.09, .23), between(.0015, .004), between(.015, .034),
          between(1300, 3200), between(760, 1700), 1.17);
      }
    }
  }

  function dispose() {
    disposed = true;
    for (const [source, release] of voices) {
      source.onended = null;
      source.stop();
      release();
    }
    for (const foot of feet) foot.disconnect();
  }
  return { step, dispose };
}
