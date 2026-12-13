import * as THREE from 'three';

const tau = Math.PI * 2;

// A single static surface batch for each finish. The shells are thickness-bearing
// radial lofts, so tile gaps reveal their shadowed returns and the lower skin.
export function plating(k) {
  const skins = new Map();
  const quad = (finish, a, b, c, d) => {
    let buffer = skins.get(finish);
    if (!buffer) skins.set(finish, buffer = []);
    buffer.push(...a, ...b, ...c, ...c, ...d, ...a);
  };
  function spindle(x, y) {
    const at = (a, r, z) => [x + Math.cos(a)*r, y + Math.sin(a)*r, z];
    function sleeve(profile, thickness, finish, start=0, end=tau, steps=48) {
      let last;
      const closed = Math.abs(end-start-tau) < 1e-5;
      for (let i=0; i<=steps; i++) {
        const angle = start + i*(end-start)/steps;
        const edge = profile.map(([z, r]) =>
          [at(angle,r,z), at(angle,r-thickness,z)]);
        for (let j=1; j<edge.length; j++) {
          const [a,b] = edge[j-1], [d,c] = edge[j];
          if (i>0) {
            const [A,B] = last[j-1], [D,C] = last[j];
            quad(finish, A,a,d,D);
            quad(finish, B,C,c,b);
            if (j===1) quad(finish, A,B,b,a);
            if (j===edge.length-1) quad(finish, D,d,c,C);
          }
          if (!closed && i===0) quad(finish, a,d,c,b);
          if (!closed && i===steps) quad(finish, b,c,d,a);
        }
        last = edge;
      }
    }
    return {at, sleeve};
  }
  function flush() {
    for (const [color, positions] of skins) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
      geo.computeVertexNormals();
      k.mesh(geo, color);
    }
    skins.clear();
  }
  return {quad, spindle, flush};
}
