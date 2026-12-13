import * as THREE from 'three';
import { hash2, noise2, smoothstep, terrainY } from './trail.js';
import { plungeWells } from './waterfall.js';

// Cell centres use the same plunge-relative metres as the wave shader. Positive
// Z points away from the falls. One cell resolves about eleven centimetres.
const columns = 160, rows = 132, count = columns * rows;
const left = -9, back = -2, dx = 18 / columns, dz = 15 / rows;
const stepSeconds = 1 / 10;
const field = () => new Float32Array(count);
const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
const square = value => value * value;

function interpolate(values, k, x, z) {
  const north = values[k] + x * (values[k + 1] - values[k]);
  const south = values[k + columns] + x * (values[k + columns + 1] - values[k + columns]);
  return north + z * (south - north);
}

// The rock map holds outward waterline normals (RG), unsigned distance in
// five-metre units (B), and the shadow cast by upstream obstacles (A).
function basinGeometry(talus, impactX, impactZ, halfWidth) {
  const { data, width, height } = talus.image;
  const bounds = talus.userData.waterBounds ?? new THREE.Vector4(-14, -115, 31, 25);
  const wet = new Uint8Array(count), open = new Uint8Array(count);
  const normalX = field(), normalZ = field(), wall = field(), shelter = field();
  const candidates = [];
  for (let j = 1; j < rows - 1; j++) {
    const z = back + (j + .5) * dz, worldZ = impactZ + z;
    for (let i = 1; i < columns - 1; i++) {
      const x = left + (i + .5) * dx, worldX = impactX + x * halfWidth / 3;
      const k = j * columns + i;
      if (terrainY(worldX, worldZ) >= -.48) continue;
      const u = (worldX - bounds.x) / bounds.z, v = (worldZ - bounds.y) / bounds.w;
      let distance = 5, lee = 0;
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
        const tx = clamp(u * width - .5, 0, width - 1.001);
        const tz = clamp(v * height - .5, 0, height - 1.001);
        const a = Math.floor(tx), b = Math.floor(tz), f = tx - a, g = tz - b;
        const p = 4 * (b * width + a), stride = 4 * width;
        const sample = channel => ((1-g) * ((1-f)*data[p+channel] + f*data[p+4+channel])
          + g * ((1-f)*data[p+stride+channel] + f*data[p+stride+4+channel])) / 255;
        distance = sample(2) * 5;
        if (distance < .155) continue;
        const nx = (2 * sample(0) - 1) * halfWidth / 3, nz = 2 * sample(1) - 1;
        const length = Math.max(.01, Math.hypot(nx, nz));
        normalX[k] = nx / length; normalZ[k] = nz / length;
        lee = sample(3);
      }
      open[k] = 1;
      wall[k] = 1 - smoothstep(.15, 1.02, distance);
      shelter[k] = lee * smoothstep(-.06, .83, normalZ[k]);
      if ((i & 3) === 0 && (j & 3) === 0 && z > -.8 && z < 9.1 && distance < 1.32) {
        const score = shelter[k] * Math.exp(-square((distance - .49) / .48));
        if (score > .25) candidates.push({x, z, k, score});
      }
    }
  }

  // Isolate the connected water. This also fills the closed rock interiors
  // even though the supplied distance transform only describes their outlines.
  const queue = new Int32Array(count);
  let first = 0, last = 0, nearest = -1, shortest = Infinity;
  for (let k = 0; k < count; k++) {
    if (!open[k]) continue;
    const d = square(left + (k % columns + .5) * dx)
      + square(back + (Math.floor(k / columns) + .5) * dz - 3.5);
    if (d < shortest) { shortest = d; nearest = k; }
  }
  if (nearest >= 0) { queue[last++] = nearest; wet[nearest] = 1; }
  const neighbours = [-1, 1, -columns, columns];
  while (first < last) {
    const k = queue[first++];
    for (const offset of neighbours) {
      const next = k + offset;
      if (open[next] && !wet[next]) { wet[next] = 1; queue[last++] = next; }
    }
  }
  const wakes = [];
  candidates.sort((a,b) => b.score - a.score);
  for (const site of candidates) {
    if (!wet[site.k] || wakes.some(w => square(w.x-site.x) + square(w.z-site.z) < 3.6)) continue;
    wakes.push(site);
    if (wakes.length === 10) break;
  }
  return { wet, wall, normalX, normalZ, shelter, wakes };
}

// The curl of two stream functions supplies small, independently changing
// cross-currents. The larger rolls below have identifiable moving centres.
function streamFunction(x, z, offset) {
  return .60 * noise2(.51 * x + offset, .51 * z - .31 * offset)
    + .15 * noise2(1.18 * x - .43 * offset, 1.18 * z + offset)
    + .036 * noise2(2.57 * x + offset, 2.57 * z + 57);
}

export function createFoamTransport(talusTexture, impactX = 1.4, impactZ = -109.4, halfWidth = 3, initialSeconds = 0) {
  const { wet, wall, normalX, normalZ, shelter, wakes } = basinGeometry(talusTexture, impactX, impactZ, halfWidth);
  const meanX = field(), meanZ = field(), curlAX = field(), curlAZ = field(), curlBX = field(), curlBZ = field();
  const vx = field(), vz = field(), core = field(), airSource = field(), source = field(), edge = field();
  const stirring = field(), velocityStrain = field();
  const active = [];
  for (let j = 1; j < rows - 1; j++) {
    const z = back + (j + .5) * dz, downstream = Math.max(0, z);
    for (let i = 1; i < columns - 1; i++) {
      const k = j * columns + i;
      if (!wet[k]) continue;
      active.push(k);
      const x = left + (i + .5) * dx;
      const axis = .075 * downstream + .40 * Math.sin(.39 * downstream - .25);
      const cross = x - axis, halfSpan = 2.95 + .22 * downstream;
      const plume = Math.exp(-.65 * square(cross / halfSpan));
      // The emerging surface jet fans out while slower water returns up each
      // flank. Width, lateral momentum and travel time all vary along the run.
      let u = plume * (.12 + .16 * Math.cos(.39*downstream-.25)
        + .77 * Math.tanh(cross / 1.83) / (1 + .14 * downstream));
      let v = (.91 + .38 / (1 + .19 * downstream)) * plume - .27 * (1 - plume);
      let clearCore = 1, air = 0;
      for (const w of plungeWells) {
        const rx = x - w.x, rz = z - w.z;
        const broad = Math.exp(-.61 * (square(rx / (w.rx*1.65+.27)) + square((rz-.20) / (w.rz*1.55+.28))));
        const fast = Math.exp(-.54 * (square(rx / (w.rx*1.45+.24)) + square((rz-.18) / (w.rz*1.36+.24))));
        clearCore *= 1 - Math.min(.988, (w.strength*.36+.65) * fast);
        air += (1.95 + 2.7 * w.strength) * broad;
        const radius = Math.sqrt(rx*rx + square(rz+.43) + .35);
        u += .62 * w.strength * rx / radius * broad;
        v += .58 * w.strength * (rz+.43) / radius * broad;
      }
      meanX[k] = u * (1 - .34 * shelter[k]);
      meanZ[k] = v * (1 - .92 * shelter[k]);
      core[k] = 1 - clearCore; airSource[k] = air;
      stirring[k] = .23 + .77 * plume;
      curlAX[k] = (streamFunction(x,z+dz,71)-streamFunction(x,z-dz,71))/(2*dz);
      curlAZ[k] = (streamFunction(x-dx,z,71)-streamFunction(x+dx,z,71))/(2*dx);
      curlBX[k] = (streamFunction(x,z+dz,149)-streamFunction(x,z-dz,149))/(2*dz);
      curlBZ[k] = (streamFunction(x-dx,z,149)-streamFunction(x+dx,z,149))/(2*dx);
      edge[k] = (1-smoothstep(7.85,8.93,Math.abs(x))) * (1-smoothstep(10.85,12.86,z))
        * smoothstep(-1.95,-1.53,z);
    }
  }

  // A compact ellipsoidal stream function adds a divergence-free roll. Its
  // speed peaks on a finite-radius annulus and falls smoothly to zero outside.
  function vortex(cx, cz, rx, rz, strength) {
    const loX = Math.max(1, Math.ceil((cx-rx-left)/dx-.5)), hiX = Math.min(columns-2, Math.floor((cx+rx-left)/dx-.5));
    const loZ = Math.max(1, Math.ceil((cz-rz-back)/dz-.5)), hiZ = Math.min(rows-2, Math.floor((cz+rz-back)/dz-.5));
    for (let j = loZ; j <= hiZ; j++) {
      const y = (back+(j+.5)*dz-cz)/rz, y2 = y*y;
      for (let i = loX; i <= hiX; i++) {
        const x = (left+(i+.5)*dx-cx)/rx, falloff = 1 - x*x - y2;
        if (falloff <= 0) continue;
        const k = j*columns+i, spin = strength * falloff*falloff;
        if (!wet[k]) continue;
        vx[k] -= spin * y * rx/rz; vz[k] += spin * x;
      }
    }
  }

  function velocity(time) {
    const a = 1.05*Math.cos(time*.48), b = 1.05*Math.sin(time*.48+.37);
    for (const k of active) {
      vx[k] = meanX[k] + (a*curlAX[k]+b*curlBX[k])*stirring[k];
      vz[k] = meanZ[k] + (a*curlAZ[k]+b*curlBZ[k])*stirring[k];
    }
    // Successive pieces of the shear layer shed with different circulation,
    // radii and drift. Neighbouring rolls overtake and strain one another.
    for (let l = 0; l < plungeWells.length; l++) {
      const w = plungeWells[l], interval = 2.26 + .57*(1-w.strength);
      const stream = (time + w.phase)/interval, latest = Math.floor(stream);
      for (let n = latest - 5; n <= latest; n++) {
        const r = salt => hash2(n*37+l, salt+212);
        const age = (stream-n-.46*r(1))*interval, life = 8.3 + 4.7*r(2);
        if (age < 0 || age > life) continue;
        const side = r(3) > .49 ? 1 : -1;
        const start = w.x + side * (.47 + .72*r(4));
        const travel = age * (.66 + .52*r(5));
        const cx = start + (.12+.25*Math.tanh(start*.60))*travel
          + (.26+.48*r(6))*(Math.sin(age*.53+w.phase)-Math.sin(w.phase));
        const cz = w.z + .18 + .73*r(7) + travel;
        const rx = .77 + .50*r(8) + (.075+.068*r(9))*age;
        const rz = rx * (.76+.52*r(10));
        const spin = -side * (3.9+2.5*r(11)) * smoothstep(0,.92,age) * (1-smoothstep(life*.67,life,age));
        vortex(cx,cz,rx,rz,spin);
      }
    }
    // Anchor a separated recirculation cell downstream of each actual rock
    // nose. Its shear layer breathes and sheds a smaller counter-rotating roll.
    for (const w of wakes) {
      const sign = w.x < .08*w.z ? 1 : -1;
      const phase = time * (.65+.23*w.score) + w.x*1.49 + .8*w.z;
      const cx = w.x + sign*(.13+.24*Math.sin(phase));
      const cz = w.z + .46 + .19*Math.cos(.87*phase);
      vortex(cx,cz,1.19+.31*w.score,1.34+.38*w.score,sign*(4.5+1.13*Math.cos(phase)));
      vortex(cx+.78*sign,cz+1.12+.32*Math.sin(phase),.96,1.02,-sign*(2.5+.74*Math.sin(phase)));
    }
    for (const k of active) {
      const normalSpeed = (vx[k]*normalX[k] + vz[k]*normalZ[k])*wall[k];
      vx[k] -= normalSpeed*normalX[k]; vz[k] -= normalSpeed*normalZ[k];
    }
  }

  function release(time) {
    source.fill(0);
    for (let l = 0; l < plungeWells.length; l++) {
      const w = plungeWells[l], interval = .43+.25*(1-w.strength);
      const latest = Math.floor((time+w.phase)/interval);
      for (let n = latest-5; n <= latest; n++) {
        const r = salt => hash2(n*43+l, salt+531);
        const age = time + w.phase - (n+.48*r(1))*interval, life = .96+1.08*r(2);
        if (age <= 0 || age >= life) continue;
        const direction = .44*w.heading + (r(3)-.50)*2.24;
        const travel = age * (1.0 + .80*r(4));
        const cx = w.x+(r(5)-.5)*(1.8*w.rx+.48) + Math.sin(direction)*travel;
        const cz = w.z+.03+.40*r(6) + Math.cos(direction)*travel;
        const rx = .56+.73*r(7)+.28*w.strength, rz = .41+.65*r(8)+.21*age;
        const dose = (3.4+5.1*r(9))*(.61+.40*w.strength)*Math.sin(Math.PI*age/life);
        const loX = Math.max(1,Math.ceil((cx-rx-left)/dx-.5)), hiX = Math.min(columns-2,Math.floor((cx+rx-left)/dx-.5));
        const loZ = Math.max(1,Math.ceil((cz-rz-back)/dz-.5)), hiZ = Math.min(rows-2,Math.floor((cz+rz-back)/dz-.5));
        for (let j = loZ; j <= hiZ; j++) {
          const y2 = square((back+(j+.5)*dz-cz)/rz);
          for (let i = loX; i <= hiX; i++) {
            const shape = 1-y2-square((left+(i+.5)*dx-cx)/rx);
            if (shape > 0) source[j*columns+i] += dose*shape*shape;
          }
        }
      }
    }
  }

  const foam = field(), gas = field(), young = field();
  const nextFoam = field(), nextGas = field(), nextYoung = field(), minimum = field(), maximum = field();
  const pixels = new Uint8Array(count*4), texture = new THREE.DataTexture(pixels, columns, rows, THREE.RGBAFormat);
  texture.name = 'Transported surface froth, entrained air, shear and bubble age';
  texture.minFilter = texture.magFilter = THREE.LinearFilter;

  function advance(time, dt) {
    velocity(time-dt*.5);
    release(time-dt*.5);
    for (const k of active) {
      const i = k % columns, j = Math.floor(k / columns);
      // A midpoint backtrace follows the curved streamlines through each roll.
      const mx = clamp(i-.5*dt*vx[k]/dx,0,columns-1.001), mz = clamp(j-.5*dt*vz[k]/dz,0,rows-1.001);
      const mi = Math.floor(mx), mj = Math.floor(mz), mid = mj*columns+mi;
      let x = clamp(i-dt*interpolate(vx,mid,mx-mi,mz-mj)/dx,0,columns-1.001);
      let z = clamp(j-dt*interpolate(vz,mid,mx-mi,mz-mj)/dz,0,rows-1.001);
      if (!wet[Math.round(mz)*columns+Math.round(mx)]) { x = i; z = j; }
      const ix = Math.floor(x), iz = Math.floor(z), p = iz*columns+ix, fx = x-ix, fz = z-iz;
      let wa = (1-fx)*(1-fz)*wet[p], wb = fx*(1-fz)*wet[p+1];
      let wc = (1-fx)*fz*wet[p+columns], wd = fx*fz*wet[p+columns+1];
      const sum = wa + wb + wc + wd;
      if (sum < .001) {
        nextFoam[k] = minimum[k] = maximum[k] = foam[k];
        nextGas[k] = gas[k]; nextYoung[k] = young[k];
      } else {
        wa /= sum; wb /= sum; wc /= sum; wd /= sum;
        const a = foam[p], b = foam[p+1], c = foam[p+columns], d = foam[p+columns+1];
        nextFoam[k] = wa*a + wb*b + wc*c + wd*d;
        minimum[k] = Math.min(a,b,c,d); maximum[k] = Math.max(a,b,c,d);
        nextGas[k] = wa*gas[p] + wb*gas[p+1] + wc*gas[p+columns] + wd*gas[p+columns+1];
        nextYoung[k] = wa*young[p] + wb*young[p+1] + wc*young[p+columns] + wd*young[p+columns+1];
      }
    }
    for (const k of active) {
      const i = k % columns, j = Math.floor(k / columns);
      const x = clamp(i+dt*vx[k]/dx,0,columns-1.001), z = clamp(j+dt*vz[k]/dz,0,rows-1.001);
      const ix = Math.floor(x), iz = Math.floor(z), p = iz*columns+ix;
      // Limited MacCormack correction prevents numerical diffusion from
      // dissolving filaments. The submerged cloud intentionally disperses.
      const reverse = interpolate(nextFoam,p,x-ix,z-iz);
      const moved = clamp(nextFoam[k]+.43*(foam[k]-reverse),minimum[k],maximum[k]);
      const spread = .25*(nextGas[k-1]+nextGas[k+1]+nextGas[k-columns]+nextGas[k+columns]);
      const cloud = (nextGas[k]+.32*(spread-nextGas[k]))*(1-.13*dt);
      const addedGas = dt*airSource[k];
      gas[k] = (cloud+addedGas)/(1+addedGas);
      const ux = (vx[k+1]-vx[k-1])/(2*dx), uz = (vx[k+columns]-vx[k-columns])/(2*dz);
      const wx = (vz[k+1]-vz[k-1])/(2*dx), wz = (vz[k+columns]-vz[k-columns])/(2*dz);
      const strain = Math.sqrt(square(ux-wz)+square(uz+wx));
      velocityStrain[k] = strain/(1.65+strain);
      const spin = Math.abs(wx-uz);
      const compression = clamp(-.33*(ux+wz),-.61,.58);
      // Foam accumulates at converging interfaces. Strong vortex cores
      // subduct some of the surface bubbles and open holes inside a raft.
      const loss = .058 + .25*smoothstep(1.3,5.0,spin) + .031*smoothstep(1.4,4.7,strain);
      const keep = Math.max(0,1+dt*(compression*(1-moved)-loss));
      const transported = clamp(moved*keep,0,1);
      const resurfacing = gas[k]*(.015 + .11*shelter[k]*velocityStrain[k]);
      const added = dt*(.23*core[k]*core[k] + source[k] + resurfacing);
      const deposited = (1-transported)*added/(1+added);
      foam[k] = transported + deposited;
      young[k] = Math.min(foam[k],nextYoung[k]*keep*(1-.25*dt)+deposited);
    }
  }

  function publish() {
    for (const k of active) {
      const value = foam[k] + (1-foam[k])*.97*core[k];
      const gx = foam[k+1]-foam[k-1], gz = foam[k+columns]-foam[k-columns];
      const fold = Math.min(1,1.5*Math.sqrt(gx*gx+gz*gz)+.57*velocityStrain[k]);
      const fade = edge[k], p = 4*k;
      pixels[p] = Math.round(255*value*fade);
      pixels[p+1] = Math.round(255*gas[k]*fade);
      pixels[p+2] = Math.round(255*fold*fade);
      pixels[p+3] = Math.round(255*clamp(1-young[k]/Math.max(.003,foam[k]),0,1)*Math.min(1,foam[k]*10)*fade);
    }
    texture.needsUpdate = true;
  }

  let simulated = initialSeconds;
  function settle(time) {
    foam.fill(0); gas.fill(0); young.fill(0);
    // Semi-Lagrangian backtraces also allow longer startup steps. The patch
    // contains over eighteen seconds of distinct discharge on the first draw.
    const dt = .24, steps = 78;
    for (let n = steps-1; n >= 0; n--) advance(time-n*dt,dt);
    simulated = time; publish();
  }
  settle(initialSeconds);
  return {
    texture,
    update(seconds) {
      if (!Number.isFinite(seconds)) return;
      if (seconds < simulated-.01 || seconds-simulated > 3.0) { settle(seconds); return; }
      const steps = Math.floor((seconds-simulated+1e-6)/stepSeconds);
      if (!steps) return;
      for (let i = 0; i < steps; i++) { simulated += stepSeconds; advance(simulated,stepSeconds); }
      publish();
    },
    dispose() { texture.dispose(); },
  };
}
