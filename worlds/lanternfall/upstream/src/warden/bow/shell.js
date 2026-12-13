import * as THREE from 'three';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const sides = [-1, 1];
export const clamp = a => Math.max(0, Math.min(1, a));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = a => (t => t * t * (3 - 2 * t))(clamp(a));

// Coordinates at the ceramic seat. Deck and keel are independent curves.
//        Z    beam/2   deck   keel    mezzanine sill   undercut
const stations = [
  [-676,     9,    16,     4,      2,       1.4],
  [-664,    17,    20,    10,      4,       3.0],
  [-628,    32,    30,    22,      9,       4.8],
  [-578,    46,    42,    33,   11.5,       6.6],
  [-515,    54,    50,    40,     12,       7.5],
  [-471,    61,    52,    42,   12.5,       8.2],
  [-423,    74,    58,    46,     14,       8.8],
  [-377,    83,    63,    53,     14,       9.5],
  [-342,    82,    62,    55,   13.5,       9.0],
  [-310,    76,    58,    55,     12,       7.2],
  [-290,    75,    57,    56,     11,       4.1],
  [-275,    76,    57,    57,      9,       0.0],
];
const end = stations.length - 1;
function slope(i, j) {
  const a = stations[Math.max(i - 1, 0)], b = stations[i], c = stations[Math.min(i + 1, end)];
  if (i === 0 || i === end) return (c[j] - a[j]) / (c[0] - a[0]);
  const u = (b[j] - a[j]) / (b[0] - a[0]), v = (c[j] - b[j]) / (c[0] - b[0]);
  return u * v <= 0 ? 0 : 2 * u * v / (u + v);
}
const slopes = stations.map((row, i) => row.map((_, j) => slope(i, j)));
export function section(z) {
  let i = 0;
  while (i < end - 1 && z > stations[i + 1][0]) ++i;
  const a = stations[i], b = stations[i + 1], step = b[0] - a[0], t = clamp((z - a[0]) / step);
  const u = 1 - t;
  function at(j) {
    return u * u * ((1 + 2 * t) * a[j] + t * step * slopes[i][j])
         + t * t * ((1 + 2 * u) * b[j] - u * step * slopes[i + 1][j]);
  }
  return {w:at(1), deck:at(2), keel:at(3), sill:at(4), recess:at(5)};
}

// Beltline to crown. The spine sits lower than two flanking longerons.
const contour = [
  [0,.930], [.108,.930], [.172,1], [.390,1], [.614,.941],
  [.749,.824], [.912,.555], [.988,.276], [1,0],
];
const collar = [[0,1], [.108,1], [.172,1], [.39,1], [.66,1], [.83,.798125], [1,.59625], [1,.276], [1,0]];
function node(j, z, side, up, h, s) {
  const t = smooth((z + 311) / 35);
  const x = mix(contour[j][0], collar[j][0], t);
  const y = mix(contour[j][1], collar[j][1], t);
  const high = up > 0 ? s.deck : s.keel;
  return V(side * x * (s.w + h), up * (s.sill + y * (high - s.sill + h)), z);
}
export function skin(side, up, row, z, h = 0) {
  const j = Math.min(7, Math.max(0, Math.floor(row))), s = section(z);
  return node(j, z, side, up, h, s).lerp(node(j + 1, z, side, up, h, s), row - j);
}

// Local +Y is the outward normal, +Z runs aft. Every detail follows the loft.
export function frame(side, up, row, z, h = 0) {
  const p = skin(side, up, row, z, h);
  const x = skin(side, up, row + .002, z, h).sub(p).normalize().multiplyScalar(side * up);
  const d = skin(side, up, row, z + .01, h).sub(p).normalize();
  const y = d.clone().cross(x).normalize();
  return basis(p, x, y, x.clone().cross(y));
}
export function basis(p, x, y, z) {
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  const at = (a,b,c) => p.clone().addScaledVector(x,a).addScaledVector(y,b).addScaledVector(z,c).toArray();
  return {p, x, y, z, q, at};
}

// All the bespoke curves, rebates and folded edges are static. Batch them by
// finish before handing them to the common shipyard for the final merge.
export function metalwork(k) {
  const bins = new Map();
  function triangle(material, a, b, c) {
    if (a.equals(b) || b.equals(c) || c.equals(a)) return;
    let f = bins.get(material);
    if (!f) bins.set(material, f = []);
    f.push(a.x,a.y,a.z, b.x,b.y,b.z, c.x,c.y,c.z);
  }
  function quad(m, a, b, c, d, reverse = false) {
    if (reverse) { triangle(m,a,d,c); triangle(m,a,c,b); }
    else { triangle(m,a,b,c); triangle(m,a,c,d); }
  }
  function finish() {
    for (const [mat, data] of bins) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(data, 3));
      g.computeVertexNormals();
      const uv = new Float32Array(2 * data.length / 3);
      for (let i = 0, j = 0; i < data.length; i += 3, j += 2) {
        uv[j] = (data[i] + .34 * data[i+1]) * .1;
        uv[j+1] = (data[i+2] + .71 * data[i+1]) * .1;
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv,2));
      k.mesh(g,mat);
    }
    bins.clear();
  }
  return {quad, triangle, finish};
}

// A continuous weather deck runs underneath the independent tile carriers.
// Its dark visible parts form the shadow gaps and the observation galleries.
export function pressureHull(g) {
  const count = 63;
  for (const s of sides) {
    function path(z) {
      const {w, sill, recess} = section(z), list = [];
      for (let j = 0; j <= 8; ++j) list.push(skin(s,1,j,z));
      list.push(V(s*(w-recess),sill,z), V(s*(w-recess),-sill,z));
      for (let j = 8; j >= 0; --j) list.push(skin(s,-1,j,z));
      return list;
    }
    let prev = path(-676);
    for (let i=1; i<=count; ++i) {
      const p = path(mix(-676,-275,i/count));
      for (let j=1; j<p.length; ++j) {
        const mat = j===10 ? 'glass' : (j===9 || j===11) ? 'iron' : 'slate';
        g.quad(mat, prev[j-1], p[j-1], p[j], prev[j], s<0);
      }
      prev = p;
    }
    const cap = path(-676);
    for (let j=1; j<cap.length; ++j)
      g.triangle('ti', V(0,4,-676), ...(s===1?[cap[j-1],cap[j]]:[cap[j],cap[j-1]]));
  }
}

const belts = [-675.92,-656,-634,-607,-572,-535,-498,-462,-425,-390,-350,-317,-293,-275.3];
function seam(i, j) {
  const amplitude = Math.min(1, i/3, (belts.length-1-i)/3);
  const sweep = i===4 || i===5 ? -1 : 1;
  return belts[i] + amplitude * sweep * (j*.96 + Math.max(0,j-4)*1.7);
}
function colour(k, i, j, up) {
  if (j===0) return (i>0 && i<6) || i===9 ? 'cobalt' : 'mist';
  if (j===1) return i<6 ? 'navy' : 'slate';
  if (j===5 && i>=2 && i<=10 || j===6 && i>=4 && i<=7 || j===4 && i>=8 && i<=10)
    return 'cobalt';
  if (j===7 && (i===2 || i===3 || i===9 || i===10)) return 'navy';
  if (i===1 && j>=4 || i===10 && j<=2) return 'cobalt';
  return up<0 ? (k.rand()<.2?'slate':'mist') : (k.rand()<.19?'frost':'ivory');
}
export function rise(j) { return [.88,.84,2.05,2.04,1.86,1.64,1.89,2.27][j]; }

export function armour(g,k) {
  for (const s of sides) for (const up of sides) {
    const flip = s*up<0;
    for (let i=0; i<belts.length-1; ++i) for (let j=0; j<8; ++j) {
      const mat = colour(k,i,j,up);
      const r = rise(j) + k.rand()*.095;
      const a = j+.010, b = j+.990;
      const count = (i<2 || i>=11) ? 2 : 4;
      function vertex(u,t,h) {
        const z = mix(seam(i,u)+.13, seam(i+1,u)-.13,t);
        return skin(s,up,u,z,h * (1-smooth((z+291)/16)));
      }
      for (let l=0; l<count; ++l) {
        const t0 = l/count, t1 = (l+1)/count;
        const p = vertex(a,t0,r), q = vertex(a,t1,r), m = vertex(b,t1,r), n = vertex(b,t0,r);
        const p0 = vertex(a,t0,-.45), q0 = vertex(a,t1,-.45), m0 = vertex(b,t1,-.45), n0 = vertex(b,t0,-.45);
        g.quad(mat,p,q,m,n,flip);
        g.quad('ti',p0,q0,q,p,flip);
        g.quad('ti',n,m,m0,n0,flip);
        if (!l) g.quad('steel',p,n,n0,p0,flip);
        if (l===count-1) g.quad('steel',q0,m0,m,q,flip);
      }
    }
  }
}
