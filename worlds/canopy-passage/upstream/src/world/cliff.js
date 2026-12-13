import * as THREE from 'three';
import { hash2, noise2, smoothstep, terrainY } from './trail.js';

const channelX = 1.4;
const bedJoints = [-2.4, 0.8, 3.2, 4.15, 7.8, 9.05, 12.2, 13.05, 16.9, 19.2, 20.05, 23.6, 28.4];
const jointDepth = [0.5, 0.94, 0.42, 0.89, 1.16, 0.43, 0.95, 0.5, 1.22, 0.58, 0.87, 0.6, 0.7];
const sq = x => x * x;
const mix = THREE.MathUtils.lerp;

// Strike at mid-height, dip in the face, limits of the broken seam and offset.
const faults = [
  [-42, .28, -5, 22, 1.4], [-36.1, -.41, 7, 27, 1.5], [-31.2, .13, -6, 20, 1.2],
  [-25.1, -.38, 1, 25, 2.1], [-20.8, .34, -4, 25, 1.6], [-16, -.19, 10, 29, 2.3],
  [-14.5, -.39, -5, 15, 1.6], [-11, .23, -4, 25, 2.1], [-6.8, -.13, 6, 27, 1.35],
  [6.55, .29, -5, 25, 1.64], [10.2, -.38, 5, 28, 2.06], [13.65, -.13, -4, 21, 1.55],
  [18.6, .45, 1, 27, 2.3], [22.4, -.06, -5, 14, 1.4], [26.7, -.25, 0, 24, 1.9],
  [33.5, .32, -2, 21, 1.8], [38.3, -.48, 8, 28, 2.1], [43.7, .14, -5, 19, 1.44],
];

function faultProfile(x, y) {
  let face = 0, socket = 0;
  for (let i = 0; i < faults.length; i++) {
    const [strike, dip, lo, hi, depth] = faults[i];
    if (Math.abs(x - strike) > 10 || y < lo - 1 || y > hi + 1) continue;
    const axis = strike + dip * (y - 11) + .78 * (noise2(i * 7.1 + 3, y * .19) - .5);
    const d = (x - axis) * (i % 3 === 0 ? -1 : 1);
    const length = smoothstep(lo - 1, lo + 2.5, y) * (1 - smoothstep(hi - 2, hi + 1, y));
    const cut = (1 - smoothstep(.13, .62, Math.abs(d))) * length;
    const ramp = smoothstep(.13, .85, d) * (1 - smoothstep(.91, 3.55, d)) * length;
    face += depth * (.85 * ramp - .82 * cut);
    socket = Math.max(socket, cut);
  }
  return [face, socket];
}

function shoulderFace(x, y) {
  // Broken beds dip into a low talus fan to the west. A cross-fault on the
  // east arrests the beds at a much steeper wall. Each bed breaks at its own
  // joints, so the front of the gorge has no continuous run of vertical flutes.
  const west = x < channelX;
  const flank = Math.abs(x - channelX);
  const uplift = smoothstep(-.45, .39, x + 10.0 - y * .27) * 1.12
    - smoothstep(-.41, .37, x - 14.2 + y * .22) * 1.65;
  const bend = .73 * Math.sin(x * .12 + .8) + .72 * (noise2(x * .31, y * .18 + 76) - .5);
  const level = y + (west ? .205 : -.155) * (x - channelX) + bend + uplift;
  const beds = [-15, -6.2, -1.35, 1.23, 3.02, 6.42, 8.76, 12.7, 14.06, 17.92, 20.1, 25.6, 27.35, 35];
  let bed = 0;
  while (bed + 2 < beds.length && level > beds[bed + 1]) bed++;
  const thickness = beds[bed+1] - beds[bed];
  const span = Math.max(0, Math.min(1, (level - beds[bed]) / thickness));
  const width = 3.5 + 3.8 * hash2(bed, west ? 811 : 817);
  const station = (x + y * (.45 * hash2(bed, 119) - .23) + 4.7 * hash2(bed, 17)) / width;
  const jointAt = cell => cell + .46 * (hash2(cell + 39, bed + 84) - .5);
  let block = Math.floor(station);
  if (station < jointAt(block)) block--;
  else if (station > jointAt(block + 1)) block++;
  const along = (station - jointAt(block)) / (jointAt(block + 1) - jointAt(block));
  const projection = hash2(block * 3 + 8, bed + 617);
  const lean = hash2(block + 15, bed * 2 + 771) - .5;
  const toe = 1 - smoothstep(.16, .74, span);
  const cutEnd = Math.min(along, 1 - along) * width;
  const cutBottom = span * thickness + (along - .5) * lean * .62;
  const cut = Math.max(1 - smoothstep(.035, .46, cutEnd), 1 - smoothstep(.025, .39, cutBottom));
  const chips = .46 * (noise2(x * .63 - 3, y * .79) - .5) + .13 * (noise2(x * 1.85, y * 1.94) - .5);
  const shelf = 2.58 * (projection - .43) + (along - .5) * lean * 2.72
    + (span - .5) * (hash2(block - 41, bed + 32) - .38) * 1.53 + .33 * toe - cut * (.54 + .32 * projection);
  const bank = west ? (2.8 + Math.min(1.9, flank * .066)) * (1 - smoothstep(-1, 21, y))
    : -.47 + .88 * smoothstep(5, 17, y);
  return bank + shelf + chips + 1.55 * (noise2(x * .122 + 34, y * .11 + 26) - .5)
    + .23 * faultProfile(x, y)[0];
}

function bedding(x, y) {
  return y + 0.08 * x + 0.78 * Math.sin(x * 0.12 + 0.9)
    + 0.52 * (noise2(x * 0.29 + 5, y * 0.23 + 31) - 0.5);
}

function bedEdge(h) {
  let edge = 0;
  for (let i = 0; i < bedJoints.length; i++) {
    const d = h - bedJoints[i];
    if (d < -2 || d > 1.25) continue;
    // A bevelled projecting nose, with the weathered joint undercut beneath it.
    edge += jointDepth[i] * (0.48 * Math.exp(-sq((d - 0.35) / 0.41))
      - 0.86 * Math.exp(-sq((d + 0.21) / 0.34)));
  }
  return edge;
}

function joint(x, y) {
  const warpedX = x + 0.145 * y + 0.78 * noise2(x * 0.22, y * 0.24 + 48);
  const block = noise2(warpedX * 0.29 + 8, y * 0.078 + 7);
  return 1 - smoothstep(0.011, 0.105, Math.abs(block - 0.498));
}

export function cliffTop(x) {
  const shoulder = 1 - Math.exp(-sq((x - channelX) / 4.6));
  const crest = 2.8 * (noise2(x * 0.102 + 14, 7.1) - 0.4)
    + 1.4 * (noise2(x * 0.29 - 9.6, 5.5) - 0.5);
  const outsideLip = smoothstep(3.8, 7.7, Math.abs(x - channelX));
  const notch = Math.max(0, 1 - Math.abs(x + 9.7) * .51) * 1.87
    + Math.max(0, 1 - Math.abs(x - 13.8) * .44) * 1.33;
  const broken = 1.8 * Math.abs(2 * noise2(x * .19 + 81, 72.3) - 1) - notch;
  return 20.9 + shoulder * (2.2 + crest + Math.sin(x * 0.23) * 0.7) + broken * outsideLip
    + 0.18 * (noise2(x * 0.7, 7) - 0.5);
}

/** Z of the exposed face, including the lip, for the waterfall and climbing vines. */
function backingFace(x, y) {
  const chute = Math.exp(-Math.pow(Math.abs(x - channelX) / 3.65, 4));
  const wall = 1.75 * Math.sin(x * 0.10 - 0.87)
    + 4.5 * smoothstep(11, 42, Math.abs(x)) + 1.5 * (noise2(x * 0.094, 0.7) - 0.5);
  const top = cliffTop(x), crest = smoothstep(top - 2.7, top, y);
  const outsideLip = smoothstep(3.8, 7.3, Math.abs(x - channelX));
  let exposed = outsideLip ? shoulderFace(x, y) : 0;
  if (outsideLip < 1) {
    const beds = bedding(x, y);
    const fracture = joint(x, y);
    const split = Math.abs(2 * noise2(x * 0.27 + 16, y * 0.19 + 3) - 1);
    const relief = 2.5 * (noise2(x * 0.15 - 32, y * 0.19) - 0.5) + 0.85 * split
      + bedEdge(beds) - 0.89 * fracture + 0.435 * (noise2(x * 0.81, y * 0.71 + 12) - 0.5);
    exposed = mix(relief * (1 - 0.83 * chute), exposed, outsideLip);
  }
  return -111.35 + wall + exposed - chute * 0.74
    + crest * (0.36 + 1.0 * chute) + 0.25 * Math.sin(y * 0.24 + x * 0.12);
}

const ledges = [
  [-6.9,.77,3.1,.86,2.45,.28,.19,-.10,.60],[-9.5,2.56,4.5,1.13,2.67,-.32,.16,-.22,.78],
  [-5.6,4.28,2.72,.66,1.78,.50,-.16,.14,.20],[-11.3,5.62,3.78,1.43,2.47,-.22,-.34,.19,.61],
  [-8.0,7.35,3.58,.88,2.26,.24,.25,-.06,.89],[-13.7,10.32,4.63,1.72,2.51,-.36,.28,.16,.24],
  [-7.4,11.36,2.97,.94,1.49,.14,-.31,.15,.48],[-10.9,13.45,4.02,1.19,2.24,.34,-.22,-.19,.59],
  [-6.85,16.65,2.24,1.15,1.58,-.26,.36,.18,.40],[-13.8,19.5,4.60,1.9,2.31,-.34,.21,-.14,.34],
  [-9.1,21.45,2.75,.74,1.47,.18,-.30,.12,.49],[-18.7,3.15,4.36,1.77,2.73,-.46,.32,.12,.22],
  [-19.8,9.06,4.22,1.23,2.37,.29,-.24,-.13,.79],[-22.03,15.38,3.63,1.54,2.63,.48,.28,-.06,.42],
  [6.35,.88,2.38,.97,1.96,-.53,-.27,.23,.47],
  // The lower east bench is scoured continuous rock where its joint opens
  // above the plunge pool. Detached pieces would have no ledge to rest on.
  [8.97,3.06,3.7,1.17,2.14,.39,.29,.12,.65,0],
  [13.24,4.92,3.22,1.54,1.76,-.24,-.35,.09,.33],[7.97,7.08,2.97,1.19,2.34,-.31,-.28,-.18,.66],
  [11.46,9.85,3.51,1.96,2.59,.31,.32,-.12,.43],[6.97,12.45,2.60,.81,1.70,.46,.28,-.24,.32],
  [13.24,14.82,3.69,2.25,2.22,-.20,-.38,.28,.63],[8.59,17.46,2.92,1.17,2.32,.26,-.26,-.19,.87],
  [12.39,20.96,3.78,1.37,1.77,-.40,.29,.04,.29],[18.98,3.87,4.36,1.84,2.27,.42,-.39,.17,.54],
  [19.97,10.73,3.39,2.46,2.41,-.36,.22,-.26,.69],[21.15,17.66,3.93,1.65,2.67,.38,-.32,.14,.23],
];

// The front of each resistant bed connects to a broader body of softer rock.
const ledgeFronts = ledges.map(([x,y,rx,ry]) => .25 * (2*backingFace(x,y)
  + backingFace(x-rx*.42,y+ry*.39) + backingFace(x+rx*.42,y-ry*.47)));

export function cliffFace(x,y) {
  const backing = backingFace(x,y);
  if (Math.abs(x-channelX)<3.8) return backing;
  let front = backing;
  const pock = .52 * (noise2(x*.93+69,y*.74+18)-.5) + .20 * (noise2(x*2.04+3,y*1.76)-.5);
  for (let i=0;i<ledges.length;i++) {
    const [cx,cy,rx,ry,rz,yaw,tilt] = ledges[i];
    const dx = x-cx;
    if (Math.abs(dx)>rx*1.45) continue;
    const dy = y-cy-dx*tilt;
    if (dy>ry*1.28 || dy<-3.9*ry-1.7) continue;
    const foot = smoothstep(-3.8*ry-1.6,-1.02*ry,dy), roof = 1-smoothstep(.14*ry,1.29*ry,dy);
    const side = Math.abs((dx+.15*Math.sin(yaw)*dy)/rx);
    const mass = (1-smoothstep(.46,1.36,side))*foot*roof;
    const nose = ledgeFronts[i]+rz*(1.03-.41*side*side)+.40+Math.sin(yaw)*dx*.21+pock;
    front = Math.max(front,backing+(nose-backing)*mass);
  }
  return mix(backing,front,smoothstep(3.8,5.05,Math.abs(x-channelX)));
}

function rockMaps() {
  const size = 512;
  // Periodic noise with independent horizontal and vertical wavelengths.
  const lattice = new Float32Array(256 * 256);
  for (let i = 0; i < lattice.length; i++) lattice[i] = hash2(i & 255, 97 + (i >> 8));
  const wrap = (i, n) => (i % n + n) % n;
  function field(u, v, nx, ny, key) {
    const x = u * nx, y = v * ny;
    const ix = Math.floor(x), iy = Math.floor(y);
    const a = wrap(ix, nx), b = wrap(ix + 1, nx);
    const c = wrap(iy, ny), d = wrap(iy + 1, ny);
    let tx = x - ix, ty = y - iy;
    tx *= tx * (3 - 2 * tx);
    ty *= ty * (3 - 2 * ty);
    const sx = key * 11, sy = key * 7;
    const sample = (xx, yy) => lattice[(((yy + sy) & 255) << 8) | ((xx + sx) & 255)];
    return (sample(a, c) * (1 - tx) + sample(b, c) * tx) * (1 - ty)
      + (sample(a, d) * (1 - tx) + sample(b, d) * tx) * ty;
  }
  const count = size * size;
  const colors = new Uint8Array(count * 4);
  const normals = new Uint8Array(count * 4);
  const weather = new Uint8Array(count * 4);
  const heights = new Float32Array(count);
  function grains(u,v,period,key) {
    const x=u*period,y=v*period,ix=Math.floor(x),iy=Math.floor(y);
    let near=4,next=4,mark=.5;
    for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
      const px=ix+i,py=iy+j;
      const h=wrap(px,period)+256*wrap(py,period);
      const cx=px+.12+.76*lattice[(h+key*557)&65535];
      const cy=py+.12+.76*lattice[(h+key*1789+43)&65535];
      const dist=(cx-x)*(cx-x)+(cy-y)*(cy-y);
      if(dist<near){next=near;near=dist;mark=lattice[(h+key*2309+193)&65535];}
      else if(dist<next)next=dist;
    }
    return [Math.sqrt(near),Math.sqrt(next)-Math.sqrt(near),mark];
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const u = x / size, v = y / size;
      const broad = field(u, v, 7, 7, 7);
      const w = broad - 0.5;
      const warp = field(u, v, 11, 11, 18) - 0.5;
      const sh = field(u + w * .075, v + warp * .064, 21, 20, 3);
      const grain = field(u + warp*.014, v - w*.012, 91, 94, 13);
      const fe = field(u + warp*.04, v + w*.03, 17, 18, 9);
      const g=grains(u+.044*warp+.011*(sh-.5),v+.071*w+.008*(fe-.5),15,11);
      const p=grains(u+.011*(sh-.5),v+.013*(fe-.5),66,23);
      const dent=(1-smoothstep(.035,.14,g[1]))*smoothstep(.33,.71,g[2]+.12*sh);
      const openPore=(1-smoothstep(.075,.30,p[0]))*smoothstep(.30,.75,p[2]);
      const mineral=(1-smoothstep(.016,.066,g[1]))*smoothstep(.69,.92,fe+.24*(g[2]-.5));
      const micro = hash2(x + 283, y + 135);
      const islands = field(u + w * .08, v - warp * .11, 4, 5, 22);
      const lobes = field(u - warp * .05, v + w * .06, 10, 12, 27);
      const spots = field(u, v, 34, 39, 36);
      weather[i * 4] = Math.round(255 * (.73 * islands + .27 * lobes));
      weather[i * 4 + 1] = Math.round(255 * (.36 * islands + .45 * lobes + .19 * spots));
      weather[i * 4 + 2] = Math.round(255 * (.63 * spots + .22 * grain + .15 * micro));
      weather[i * 4 + 3] = Math.round(255*(.46*p[2]+.28*Math.min(1,p[0])+.26*micro));
      heights[i] = broad * .38 + sh * .23 + grain * .15 + fe * .15 + .10*g[2]
        - dent * (.085 + sh * .091) - openPore*.135 + mineral*.085 + micro * .039;
      const sheen = 152 + (broad - .5) * 42 + (sh - .5) * 37 + (grain - .5) * 35
        + (micro - .5) * 21 + (g[2]-.5)*19 - dent*25 - openPore*38;
      colors[i * 4] = sheen + mineral * 43 + fe * 8;
      colors[i * 4 + 1] = sheen + 4 + mineral * 38;
      colors[i * 4 + 2] = sheen + 1 - fe * 3 + mineral * 34;
      colors[i * 4 + 3] = 255;
    }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const dx = (heights[y * size + wrap(x - 1, size)] - heights[y * size + wrap(x + 1, size)]) * 3.4;
      const dy = (heights[wrap(y - 1, size) * size + x] - heights[wrap(y + 1, size) * size + x]) * 3.4;
      const inv = 1 / Math.hypot(dx, dy, 1);
      normals[i * 4] = 128 + 127 * dx * inv;
      normals[i * 4 + 1] = 128 + 127 * dy * inv;
      normals[i * 4 + 2] = 128 + 127 * inv;
      normals[i * 4 + 3] = 255;
    }
  }
  function texture(data, color) {
    const t = new THREE.DataTexture(data, size, size);
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  }
  return { map: texture(colors, true), normalMap: texture(normals, false), weather: texture(weather, false) };
}

function buffers() {
  return { positions: [], colors: [], uvs: [], cover: [], fabric: [], indices: [] };
}

function beddingFabric(x,y,z,mottle) {
  const faultStone=noise2(x*.093+52,y*.086+14);
  const angle=.51+.83*(faultStone-.5)-.29*(mottle-.5);
  return [Math.cos(angle),Math.sin(angle),.10+.62*noise2(x*.24+y*.083+21,y*.21-z*.055+11),
    .12+.72*noise2(x*.091-z*.037+49,y*.103+x*.047+13)];
}

// Channel rocks and the main cliff share one shader. A collapsed tip can have
// no triangle area of its own, so borrow the limiting normal on adjacent faces.
export function prepareCliffGeometry(geometry) {
  const p=geometry.getAttribute('position');
  if(!geometry.hasAttribute('rockFabric')){
    const fabric=new Float32Array(p.count*4);
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const mottle=noise2(x*.38+z*.21,y*.32+17);
      fabric.set(beddingFabric(x,y,z,mottle),4*i);
    }
    geometry.setAttribute('rockFabric',new THREE.BufferAttribute(fabric,4));
  }
  if(!geometry.hasAttribute('normal'))geometry.computeVertexNormals();
  const n=geometry.getAttribute('normal'),missing=new Map(),temp=new THREE.Vector3();
  for(let i=0;i<n.count;i++){
    if(!(temp.fromBufferAttribute(n,i).lengthSq()>1e-10))missing.set(i,new THREE.Vector3());
  }
  if(!missing.size)return geometry;
  const idx=geometry.index?.array;
  for(let i=0;i<(idx?.length??p.count);i+=3){
    const a=idx?idx[i]:i,b=idx?idx[i+1]:i+1,c=idx?idx[i+2]:i+2;
    if(!missing.has(a)&&!missing.has(b)&&!missing.has(c))continue;
    for(const [k,j,l] of [[a,b,c],[b,c,a],[c,a,b]]){
      const vote=missing.get(k);
      if(!vote)continue;
      if(!missing.has(j))vote.add(temp.fromBufferAttribute(n,j));
      if(!missing.has(l))vote.add(temp.fromBufferAttribute(n,l));
    }
  }
  for(const [i,v] of missing){
    if(v.lengthSq()<1e-10)v.set(0,1,0);else v.normalize();
    n.setXYZ(i,v.x,v.y,v.z);
  }
  n.needsUpdate=true;
  return geometry;
}

function blendRockEdges(geometry) {
  // Worn fracture arrises share some of the normals on their adjoining faces.
  const positions=geometry.attributes.position, normals=geometry.attributes.normal;
  const heads=new Map(), next=new Int32Array(positions.count), saved=normals.array.slice();
  for(let i=0;i<positions.count;i++){
    const x=Math.round(positions.getX(i)*1700),y=Math.round(positions.getY(i)*1700),z=Math.round(positions.getZ(i)*1700);
    const key=x+262144*(y+131072*z);
    next[i]=heads.get(key)??-1;
    heads.set(key,i);
  }
  for(const head of heads.values()){
    if(next[head]===-1)continue;
    for(let i=head;i!==-1;i=next[i]){
      const a=i*3,nx=saved[a],ny=saved[a+1],nz=saved[a+2];
      let sx=nx*.75,sy=ny*.75,sz=nz*.75;
      for(let j=head;j!==-1;j=next[j]){
        const b=j*3,w=Math.max(0,.33+.67*(nx*saved[b]+ny*saved[b+1]+nz*saved[b+2]));
        sx+=saved[b]*w;sy+=saved[b+1]*w;sz+=saved[b+2]*w;
      }
      const inv=1/(Math.hypot(sx,sy,sz)||1);
      normals.setXYZ(i,sx*inv,sy*inv,sz*inv);
    }
  }
}

function finish(data, material, worn=false) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(data.colors, 3));
  g.setAttribute('rockCover', new THREE.Float32BufferAttribute(data.cover, 2));
  g.setAttribute('rockFabric', new THREE.Float32BufferAttribute(data.fabric, 4));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(data.uvs, 2));
  g.setIndex(data.indices);
  g.computeVertexNormals();
  if(worn)blendRockEdges(g);
  const m = new THREE.Mesh(prepareCliffGeometry(g), material);
  m.receiveShadow = m.castShadow = true;
  return m;
}

function tint(data, x, y, z, slope, wetness = 0, piece = null) {
  const stratum = noise2(x * 0.12 + 11, bedding(x, y) * 0.36);
  const mottle = noise2(x * 0.38 + z * 0.21, y * 0.32 + 17);
  const socket = faultProfile(x, y)[1] * smoothstep(3.8, 7.3, Math.abs(x - channelX));
  const runnel = .63 * noise2(x * .67 + 19, y * .063) + .37 * noise2(x * 1.95 + .13 * y, y * .105 + 31);
  const stain = smoothstep(.51, .76, runnel) * (.58 + .42 * mottle);
  const splash = (1 - smoothstep(.2, 2.5, y)) * (.6 + .38 * mottle) * (1 - smoothstep(4, 18, Math.abs(x - channelX)));
  const wet = Math.min(1, Math.max(wetness, splash, .70 * stain + .22 * socket));
  const covering = smoothstep(.49, .83,
    .38 * mottle + .27 * runnel + .36 * Math.min(1, Math.max(0, slope)) + .12 * socket) * (1 - .63 * wetness);
  const value = (.32 + .25 * stratum + .105 * mottle)
    * (1 - .54 * socket) * (1 - .27 * stain) * (1 - .65 * wet) * (1 - .13 * smoothstep(.15, .9, -slope));
  const iron = smoothstep(.56, .77, stratum) * (1 - wet) * (1 - covering);
  data.colors.push(value * (1.08 + .17 * iron - .17 * covering), value * (.98 + .03 * covering),
    value * (.93 - .15 * covering - .14 * iron + .06 * wet));
  data.cover.push(wet, covering);
  if(piece){
    const broken=slope===.04 ? .92 : slope>.5 ? .46 : .31;
    data.fabric.push(piece[0],piece[1],broken*piece[2],piece[3]);
  }else{
    data.fabric.push(...beddingFabric(x,y,z,mottle));
  }
}

function wallGeometry() {
  const data = buffers();
  const cols = 232, rows = 90;
  for (let j = 0; j <= rows + 7; j++) {
    for (let i = 0; i <= cols; i++) {
      let x = -48 + i / cols * 96;
      if (i > 0 && i < cols) x += (hash2(i + 31, j) - 0.5) * 0.14;
      const top = cliffTop(x);
      const u = Math.min(j, rows) / rows;
      let y = -2.7 + (top + 2.7) * u;
      if (j > 0 && j < rows) y += (hash2(i, j + 37) - 0.5) * 0.11;
      let z = cliffFace(x, y);
      let slope;
      if (j > rows) {
        const distance = (j - rows) * 1.45;
        z -= distance;
        y += Math.min(0.65, distance * 0.24) + 0.5 * noise2(x * 0.26, distance * 0.26) * smoothstep(0, 3, distance);
        slope = 1;
      } else {
        slope = (cliffFace(x, y - 0.17) - z) * 2.5;
      }
      const wash = (1 - smoothstep(2.1, 5.1, Math.abs(x - channelX + 0.28 * Math.sin(y * 0.4))))
        * (0.74 + 0.25 * noise2(x * 1.14, y * 0.085));
      data.positions.push(x, y, z);
      data.uvs.push((x + 0.10 * y + 0.22 * Math.sin(x * 0.13)) / 5.2,
        (y + 0.05 * x + 0.45 * Math.sin(x * 0.105 + 0.7) + Math.max(j - rows, 0) * 1.45) / 4.6);
      tint(data, x, y, z, slope, wash);
      if (j > 0 && i > 0) {
        const d = j * (cols + 1) + i, c = d - 1, b = d - cols - 1, a = b - 1;
        if ((i + j) % 2) data.indices.push(a, b, d, a, d, c);
        else data.indices.push(a, b, c, b, d, c);
      }
    }
  }
  return data;
}

// Each outcrop is a chipped, irregular slab. The upper and lower bevels have
// independent outlines and the main fracture faces remain broad enough to read
// from across the pool. Fine displacement stays in world space between faces.
function fracturedSlab(data, id, cx, cy, cz, rx, ry, rz, yaw, tiltX, tiltZ, embed) {
  const rand = n => hash2(id + 319, n + 83);
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const corners = [[-1,-.67],[-.62,-.96],[.51,-1],[.96,-.61],[.98,.58],[.64,.92],[-.54,.96],[-.97,.52]];
  const raw = [], outline=[];
  for (let i=0; i<corners.length; i++) {
    const p=corners[i], q=corners[(i+1)%corners.length];
    raw.push([p[0]+(rand(6+i)-.5)*.32,p[1]+(rand(19+i)-.5)*.34]);
    if (i===5 || i===2+Math.floor(rand(31)*3)) {
      const a=.30+rand(38+i)*.39, notch=.70+.33*rand(49+i);
      raw.push([mix(p[0],q[0],a)*notch,mix(p[1],q[1],a)*notch]);
    }
  }
  for(let i=0;i<raw.length;i++){
    const a=raw[(i+raw.length-1)%raw.length],b=raw[i],c=raw[(i+1)%raw.length];
    const wear=.12+.19*rand(239+i);
    const small=Math.min(rx,rz)<.7 && ry<.78;
    if(!small)outline.push([mix(b[0],a[0],wear),mix(b[1],a[1],wear)]);
    outline.push([mix(b[0],.5*(a[0]+c[0]),.36*wear),mix(b[1],.5*(a[1]+c[1]),.36*wear)]);
    if(!small)outline.push([mix(b[0],c[0],wear),mix(b[1],c[1],wear)]);
  }
  const leanX=(rand(61)-.5)*.28, leanZ=(rand(64)-.5)*.27;
  const rings=[[],[],[],[]];
  for (let i=0; i<outline.length;i++) {
    const [x,z]=outline[i];
    const tWear=noise2(id*.73+x*1.65,z*1.72+37), bWear=noise2(id*.94+z*1.68,x*1.84+64);
    const topH=.74+.44*tWear+(rand(71)-.5)*x*.66;
    const bottomH=-.73-.42*bWear+(rand(76)-.5)*z*.55;
    const tCut=.12+.24*tWear, bCut=.14+.28*bWear;
    const topW=.84+.23*bWear, bottomW=.86+.21*tWear;
    rings[0].push([x*(bottomW-bCut),bottomH,z*(bottomW-bCut)]);
    rings[1].push([x*bottomW,bottomH+bCut*(1.04+tWear),z*bottomW]);
    rings[2].push([x*topW+leanX,topH-tCut*(.98+bWear),z*topW+leanZ]);
    rings[3].push([x*(topW-tCut)+leanX,topH,z*(topW-tCut)+leanZ]);
  }
  const amplitude=Math.min(.78,.083+Math.min(rx,rz,ry)*.61);
  const coarse=rand(263)*49;
  const rounding=embed?.50:.95;
  const spacing=Math.min(rx,rz)<.88?.49:.31;
  const orientation=yaw+.51+rand(294)*3.6;
  const piece=[Math.cos(orientation),Math.sin(orientation),.37+.61*rand(297),.16+.73*rand(299)];
  function point(x,h,z,slope) {
    const corner=Math.pow(Math.abs(x)**3.0+Math.abs(h)**3.0+Math.abs(z)**3.0,1/3);
    const round=1+rounding*Math.max(0,corner-.91);
    x/=round;h/=round;z/=round;
    const localX=rx*x, localZ=rz*z;
    let px=cx+localX*cos-localZ*sin, py=cy+ry*h+localX*tiltX+localZ*tiltZ;
    let pz=cz+localX*sin+localZ*cos;
    if (embed) {
      pz-=2.05*Math.max(0,-z);
      py-=ry*.46*Math.max(0,-z)*(1-.45*h);
    }
    const lobe=2*noise2(px*.69+pz*.37+coarse,py*.88-pz*.25+17)-1;
    const flake=2*noise2(px*1.72-pz*.42,py*1.83+pz*.48+coarse)-1;
    const ripple=2*noise2(px*.57-pz*.64+31,py*.87+pz*.23+coarse)-1;
    const grain=2*noise2(px*2.49+pz*.69+61,py*2.33-pz*.91)-1;
    const spall=(1-smoothstep(.018,.23,Math.abs(flake+.28*ripple)))*smoothstep(-.03,.83,lobe);
    const chip=amplitude*(.52*lobe+.27*flake+.14*grain-.39*spall);
    px+=chip*(x*cos-z*sin)+amplitude*.14*ripple;
    pz+=chip*(x*sin+z*cos)+amplitude*.21*ripple;
    py+=chip*h+amplitude*(.38*ripple+.17*flake+.11*grain);
    data.positions.push(px,py,pz);
    data.uvs.push(px*.2,py*.2);
    tint(data,px,py,pz,slope,0,piece);
  }
  function quad(a,b,c,d,up) {
    if(up)data.indices.push(a,b,c,b,d,c);
    else data.indices.push(a,c,b,b,c,d);
  }
  const n=outline.length;
  for(let i=0;i<n;i++){
    const next=(i+1)%n;
    const dx=(outline[i][0]-outline[next][0])*rx, dz=(outline[i][1]-outline[next][1])*rz;
    const steps=Math.max(1,Math.min(19,Math.ceil(Math.hypot(dx,dz)/spacing)));
    for(let l=0;l<3;l++){
      const a=rings[l][i],b=rings[l][next],c=rings[l+1][i],d=rings[l+1][next];
      const faceHeight=Math.max(Math.abs(c[1]-a[1]),Math.abs(d[1]-b[1]))*ry;
      const rows=Math.max(1,Math.min(14,Math.ceil(faceHeight/spacing)));
      const base=data.positions.length/3;
      for(let j=0;j<=rows;j++)for(let k=0;k<=steps;k++){
        const v=j/rows,u=k/steps;
        point(mix(mix(a[0],b[0],u),mix(c[0],d[0],u),v),
          mix(mix(a[1],b[1],u),mix(c[1],d[1],u),v),
          mix(mix(a[2],b[2],u),mix(c[2],d[2],u),v),l===0?-.73:l===2?.59:.04);
        if(j&&k){const h=base+j*(steps+1)+k;quad(h-steps-2,h-steps-1,h-1,h,false);}
      }
    }
    for(const top of [false,true]){
      const ring=rings[top?3:0],a=ring[i],b=ring[next],centerH=top?1.02:-.98;
      const radial=Math.max(2,Math.min(13,Math.ceil(Math.max(rx*.74,rz)/spacing)));
      const base=data.positions.length/3;
      for(let j=0;j<=radial;j++)for(let k=0;k<=steps;k++){
        const v=j/radial,u=k/steps;
        point(mix(a[0],b[0],u)*v,mix(centerH,mix(a[1],b[1],u),v),mix(a[2],b[2],u)*v,top?.95:-1);
        if(j&&k){const h=base+j*(steps+1)+k;quad(h-steps-2,h-steps-1,h-1,h,top);}
      }
    }
  }
}

function fallenBlocks() {
  const data=buffers();
  // Most beds continue across the wall itself. These few noses have enough
  // side relief to expose a softened joint or a sheltered, short overhang.
  const exposed=new Set([0,3,5,8,12,14,17,19,22,25]);
  for(let i=0;i<ledges.length;i++){
    const [x,y,rx,ry,rz,yaw,tiltX,tiltZ,projection,jointFragments]=ledges[i];
    if(exposed.has(i)){
      const z=ledgeFronts[i]+projection*.61-rz*.15;
      fracturedSlab(data,814+i,x,y,z,rx*.89,ry*1.17,rz,yaw,tiltX,tiltZ,true);
    }
    const fragments=jointFragments??(i%3===0?3:i%3===1?2:1);
    for(let j=0;j<fragments;j++){
      const k=i*3+j, r=n=>hash2(2280+k,n);
      const xp=x+rx*(r(8)>.5?1:-1)*mix(.33,.88,r(9)), yp=y-ry*mix(.62,1.72,r(10));
      if(Math.abs(xp-channelX)<3.45||yp<-.55)continue;
      const size=.39+1.03*r(11)**1.2;
      const zp=cliffFace(xp,yp)-.24*size;
      fracturedSlab(data,2350+k,xp,yp,zp,size*mix(.75,1.29,r(12)),size*mix(.46,.93,r(13)),
        size*mix(.54,.96,r(14)),r(15)*3.1,(r(16)-.5)*.84,(r(17)-.5)*.70,true);
    }
  }
  // A few isolated boulders are large enough to deflect the splash at each toe.
  const toes=[[-4.29,-107.83,2.55,.94,1.62],[-7.18,-105.95,2.18,1.11,1.87],[-10.83,-102.41,2.53,1.43,1.88],
    [6.17,-108.40,2.22,.96,1.49],[9.06,-105.97,2.34,1.27,1.75],[14.16,-104.77,2.16,.93,1.84]];
  for(let i=0;i<toes.length;i++){
    const [x,z,rx,ry,rz]=toes[i];
    fracturedSlab(data,643+i,x,terrainY(x,z)+ry*.28,z,rx*.81,ry*1.25,rz,i*.91,.25*Math.cos(i),.31*Math.sin(i+1),false);
    for(let j=0;j<4;j++){
      const k=i*4+j,r=n=>hash2(2671+k,n);
      const angle=r(2)*Math.PI*2, xp=x+Math.cos(angle)*rx*mix(.58,1.13,r(3));
      const zp=z+Math.sin(angle)*rz*mix(.65,1.32,r(4));
      const size=.42+.70*r(5);
      fracturedSlab(data,2690+k,xp,terrainY(xp,zp)+size*.26,zp,size,size*mix(.48,.89,r(6)),
        size*mix(.61,.97,r(7)),r(8)*5.8,(r(9)-.5)*.76,(r(10)-.5)*.68,false);
    }
  }
  for(let k=0;k<116;k++){
    const rand=n=>hash2(k+316,n+74), side=rand(1)<.61?-1:1;
    const x=channelX+side*(4.06+Math.pow(rand(2),1.52)*37);
    const tail=rand(3)**1.55, z=cliffFace(x,0)+.35+tail*(side<0?8.6:6.6);
    const r=(.23+rand(4)**2.50*1.69)*(1-.42*tail), ry=r*(.31+.48*rand(5));
    fracturedSlab(data,1710+k,x,terrainY(x,z)+ry*(.14+.48*rand(10)),z,r*(.70+.63*rand(6)),ry,
      r*(.53+.62*rand(7)),rand(8)*6.28,(rand(9)-.5)*.88,(rand(11)-.5)*.72,false);
  }
  return data;
}

// A front-depth atlas routes rainfall downhill on the finished outcrop, talus
// included. Convex and sheltered faces get separate weathering responses.
function drainageMap(meshes) {
  const width=512,height=192,minX=-48,minY=-3,spanX=96,spanY=34;
  const dx=spanX/width,dy=spanY/height,count=width*height;
  const front=new Float32Array(count).fill(-180),flow=new Float32Array(count);
  const clamp=(a,min,max)=>Math.min(max,Math.max(min,a));
  for(const mesh of meshes){
    const g=mesh.geometry,p=g.attributes.position.array,idx=g.index.array;
    for(let t=0;t<idx.length;t+=3){
      const a=idx[t]*3,b=idx[t+1]*3,c=idx[t+2]*3;
      const ax=(p[a]-minX)/dx-.5,ay=(p[a+1]-minY)/dy-.5;
      const bx=(p[b]-minX)/dx-.5,by=(p[b+1]-minY)/dy-.5;
      const cx=(p[c]-minX)/dx-.5,cy=(p[c+1]-minY)/dy-.5;
      const area=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
      if(Math.abs(area)<.0001)continue;
      const lx=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),hx=Math.min(width-1,Math.floor(Math.max(ax,bx,cx)));
      const ly=Math.max(0,Math.ceil(Math.min(ay,by,cy))),hy=Math.min(height-1,Math.floor(Math.max(ay,by,cy)));
      for(let j=ly;j<=hy;j++)for(let i=lx;i<=hx;i++){
        const u=((by-cy)*(i-cx)+(cx-bx)*(j-cy))/area;
        const v=((cy-ay)*(i-cx)+(ax-cx)*(j-cy))/area,w=1-u-v;
        if(u<-.001||v<-.001||w<-.001)continue;
        const k=j*width+i;
        front[k]=Math.max(front[k],p[a+2]*u+p[b+2]*v+p[c+2]*w);
      }
    }
  }
  for(let i=0;i<width;i++){
    let z=backingFace(minX+(i+.5)*dx,minY);
    for(let j=0;j<height;j++){
      const k=j*width+i;
      if(front[k]<-160)front[k]=z;else z=front[k];
    }
  }
  const at=(i,j)=>front[clamp(j,0,height-1)*width+clamp(i,0,width-1)];
  for(let s=0;s<315;s++){
    const rand=n=>hash2(s+2891,n+67);
    const x=minX+spanX*rand(1),top=cliffTop(x);
    const head=rand(2)<.57?top-.16:top*(.20+.76*rand(3));
    const reach=(3.2+26*rand(4))*(.78+.22*rand(5));
    const j0=clamp(Math.floor((head-minY)/dy),1,height-2);
    const j1=Math.max(1,j0-Math.floor(reach/dy));
    const flux=.095+.96*rand(6)**2.1, radius=.58+.98*Math.sqrt(flux);
    let u=clamp((x-minX)/dx-.5,4,width-5),velocity=0,drip=0;
    for(let j=j0;j>=j1;j--){
      const i=Math.round(u),z=at(i,j);
      const zx=(at(i+2,j)-at(i-2,j))/(4*dx),zy=(at(i,j+1)-at(i,j-1))/(2*dy);
      const downhill=clamp(zx*(zy-.23)/(1+zx*zx),-1.25,1.25);
      velocity=mix(velocity,downhill,.67);
      drip=Math.max(0,drip+z-at(i,j-1)-.24);
      const attachment=1/(1+2.5*drip),end=smoothstep(j1-1,j1+5,j);
      for(let k=-3;k<=3;k++){
        const q=(i+k-u)/radius;
        flow[j*width+i+k]+=Math.exp(-1.74*q*q)*flux*attachment*end;
      }
      u=clamp(u+velocity*dy/dx,4,width-5);
    }
  }
  const data=new Uint8Array(count*4);
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const k=j*width+i,z=front[k];
    const around=(at(i-4,j)+at(i+4,j)+at(i,j-4)+at(i,j+4)+at(i-3,j+3)+at(i+3,j-3))/6;
    const crown=Math.max(at(i,j+4)-.18,at(i,j+9)-.49,at(i,j+17)-1.02);
    data[k*4]=255*(1-Math.exp(-1.65*flow[k]));
    data[k*4+1]=255*smoothstep(-.14,.63,z-around);
    data[k*4+2]=255*smoothstep(.11,1.42,crown-z);
    data[k*4+3]=255*clamp((z+127)/39,0,1);
  }
  const t=new THREE.DataTexture(data,width,height,THREE.RGBAFormat);
  t.name='Runnels and sheltered rock';
  t.minFilter=t.magFilter=THREE.LinearFilter;t.needsUpdate=true;
  return t;
}

export function buildCliff(scene) {
  const maps = rockMaps();
  const material = new THREE.MeshPhysicalMaterial({
    map: maps.map, vertexColors: true, roughness: .92, metalness: 0, clearcoat:1, clearcoatRoughness:.12,
  });
  material.defaultAttributeValues={color:[.50,.49,.46],normal:[0,1,0],uv:[0,0],
    rockCover:[.26,.08],rockFabric:[.86,.51,.34,.46]};
  const rocks=[finish(wallGeometry(),material),finish(fallenBlocks(),material,true)];
  const drainage=drainageMap(rocks);
  material.onBeforeCompile = shader => {
    shader.uniforms.cliffRelief = { value: maps.normalMap };
    shader.uniforms.cliffWeather = { value: maps.weather };
    shader.uniforms.cliffDrainage = { value: drainage };
    const varyings = 'varying vec2 vCliffCover; varying vec3 vCliffStone; varying vec3 vCliffAxis; varying vec4 vRockFabric;\n';
    shader.vertexShader = 'attribute vec2 rockCover; attribute vec4 rockFabric;\n' + varyings + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vCliffStone=(modelMatrix*vec4(transformed,1.)).xyz;
      float cliffNSq=dot(transformedNormal,transformedNormal);
      vCliffAxis=cliffNSq>1.e-10?inverseTransformDirection(transformedNormal*inversesqrt(cliffNSq),viewMatrix):vec3(0.,1.,0.);
      vCliffCover=rockCover;
      vRockFabric=dot(rockFabric.xy,rockFabric.xy)>.0001?rockFabric:vec4(.86,.51,.34,.46);
    `);
    shader.fragmentShader = 'uniform sampler2D cliffRelief, cliffWeather, cliffDrainage;\n' + varyings + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      vec3 stoneP=vCliffStone;
      float axisSq=dot(vCliffAxis,vCliffAxis),strikeSq=dot(vRockFabric.xy,vRockFabric.xy);
      vec3 faceN=axisSq>1.e-8?vCliffAxis*inversesqrt(axisSq):vec3(0.,1.,0.);
      vec2 strike=strikeSq>1.e-8?vRockFabric.xy*inversesqrt(strikeSq):vec2(1.,0.);
      mat2 rotation = mat2(strike.x,strike.y,-strike.y,strike.x);
      vec3 relativeP = stoneP - vec3(1.4,8.,-112.);
      vec3 grainP = vec3(rotation*relativeP.xy,relativeP.z);
      vec3 grainN = vec3(rotation*faceN.xy,faceN.z);
      vec3 wTri = pow(abs(grainN),vec3(4.2));
      wTri /= max(.001,wTri.x + wTri.y + wTri.z);
      vec2 stoneX = grainP.zy*.239 + vec2(.31,.73);
      vec2 stoneY = grainP.xz*.246 + vec2(.57,.15);
      vec2 stoneZ = grainP.xy*.251 + vec2(.08,.42);
      vec3 stoneTex = texture2D(map,stoneX).rgb*wTri.x + texture2D(map,stoneY).rgb*wTri.y
                    + texture2D(map,stoneZ).rgb*wTri.z;
      diffuseColor.rgb *= stoneTex;
      float stoneValue = dot(stoneTex,vec3(.30,.55,.15));
      vec4 habitat = texture2D(cliffWeather,stoneX*.27)*wTri.x
                   + texture2D(cliffWeather,stoneY*.27)*wTri.y
                   + texture2D(cliffWeather,stoneZ*.27)*wTri.z;
      vec4 spores = texture2D(cliffWeather,stoneX*1.23+.38)*wTri.x
                  + texture2D(cliffWeather,stoneY*1.23+.38)*wTri.y
                  + texture2D(cliffWeather,stoneZ*1.23+.38)*wTri.z;
      vec2 drainUV=(stoneP.xy+vec2(48.,3.)+(spores.rg-.5)*vec2(.16,.12))/vec2(96.,34.);
      vec4 drainage=texture2D(cliffDrainage,drainUV);
      float sameSurface=1.-smoothstep(.25,1.85,abs(stoneP.z-(39.*drainage.a-127.)));
      float convex=drainage.g*sameSurface;
      float sheltered=drainage.b*sameSurface;
      float run=smoothstep(.075,.57,drainage.r*(.26+.74*sameSurface)+.14*(spores.g-.5));
      float distanceToChute=abs(stoneP.x-1.4+.21*sin(stoneP.y*.39)+(habitat.r-.5)*1.5);
      float heightMix=smoothstep(-.3,21.,stoneP.y);
      float scour=1.-smoothstep(mix(3.2,2.4,heightMix),mix(5.15,3.7,heightMix),distanceToChute);
      float spray=1.-smoothstep(3.,10.5,distanceToChute);
      float poolRim=(1.-smoothstep(-.03,.62+.8*habitat.r,stoneP.y))*(1.-smoothstep(6.,17.,distanceToChute));
      float wetBase=max(.34*vCliffCover.x+.22*spray*(1.-convex),poolRim*.94);
      float waterFilm=clamp(max(max(wetBase,scour*.94),run*(.81+.19*spores.g)),0.,1.);
      float fractured=smoothstep(.34,.70,.44*vRockFabric.z+.57*convex+.26*habitat.r
                      +.15*max(0.,faceN.x*.58+faceN.y*.84)-.33*sheltered);
      float rust=smoothstep(.32,.80,.64*vRockFabric.w+.48*habitat.r+.13*spores.b);
      float pores=1.-smoothstep(.16,.33,stoneValue);
      float quartz=smoothstep(.36,.55,stoneValue)*smoothstep(.45,.69,habitat.g+.32*(spores.a-.5));
      float shelf=smoothstep(.17,.67,faceN.y);
      float stable=1.-smoothstep(.65,.95,waterFilm);
      float growing=.41*habitat.g+.21*habitat.r+.17*spores.g+.19*vCliffCover.y
                   +.27*clamp(.22+.62*spray+.24*run+.20*vCliffCover.x,0.,1.)+.15*(spores.a-.5);
      float growth=shelf*smoothstep(.51,.68,growing)*mix(.49,1.,stable)
                  *smoothstep(1.9,3.7,distanceToChute)*smoothstep(-.24,.36,stoneP.y);
      float crust=smoothstep(.54,.68,.55*habitat.r+.31*habitat.g+.21*spores.g+.08*vCliffCover.y)
                 *smoothstep(.39,.68,.5*spores.r+.5*spores.a)*stable*(1.-.91*growth)
                 *smoothstep(-.50,.14,faceN.y)*(1.-.54*sheltered);
      float polished=clamp(.22+.54*run+.34*scour+.29*quartz+.31*(spores.b-.5),0.,1.);
      float exposedLip=convex*(1.-.74*run);
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float aggregate=clamp(.49+1.61*stoneValue,.56,1.45);
      vec3 dryBreak=mix(vec3(.158,.166,.152),vec3(.355,.256,.153),rust)*aggregate;
      dryBreak*=1.-.31*pores;
      vec3 patina=mix(diffuseColor.rgb*.91,vec3(.105,.122,.114)*aggregate,.13);
      patina*= (.83+.28*habitat.r)*(1.-.27*sheltered);
      vec3 mineralBody=mix(patina,dryBreak,fractured);
      mineralBody=mix(mineralBody,vec3(.30,.296,.251)*aggregate,quartz*(.13+.24*fractured)*(1.-.64*waterFilm));
      vec3 absorbed=mineralBody*(.10+.12*quartz)+vec3(.0029,.0043,.0046);
      diffuseColor.rgb=mix(mineralBody,absorbed,smoothstep(.13,.88,waterFilm));
      vec3 lichen=mix(vec3(.087,.105,.077),vec3(.211,.225,.17),spores.a);
      diffuseColor.rgb=mix(diffuseColor.rgb,lichen,crust*.77);
      vec3 moss=mix(vec3(.018,.043,.010),vec3(.107,.174,.034),smoothstep(.18,.78,.47*habitat.r+.53*spores.b));
      diffuseColor.rgb=mix(diffuseColor.rgb,moss*(.72+.55*spores.a),growth*.94);
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      float grainRoughness=clamp(.90+.08*pores-.21*quartz*fractured,.61,.98);
      roughnessFactor=mix(grainRoughness,.48-.29*polished+.065*exposedLip,smoothstep(.16,.83,waterFilm));
      roughnessFactor=mix(roughnessFactor,.88+.09*spores.a,max(growth*.89,crust*.74));
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      vec2 gradX=texture2D(cliffRelief,stoneX).rg*2.-1.;
      vec2 gradY=texture2D(cliffRelief,stoneY).rg*2.-1.;
      vec2 gradZ=texture2D(cliffRelief,stoneZ).rg*2.-1.;
      vec3 gradient=vec3(0.,gradX.y,gradX.x)*wTri.x+vec3(gradY.x,0.,gradY.y)*wTri.y+vec3(gradZ.x,gradZ.y,0.)*wTri.z;
      gradient.xy=transpose(rotation)*gradient.xy;
      gradient-=faceN*dot(gradient,faceN);
      float reliefStrength=mix(.88+.49*fractured+.25*pores,.28,waterFilm*polished);
      normal=normalize(normal+mat3(viewMatrix)*gradient*reliefStrength);
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
      #ifdef USE_CLEARCOAT
        clearcoatNormal=normalize(mix(nonPerturbedNormal,normal,.19+.24*(1.-polished)));
      #endif
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoat=smoothstep(.29,.83,waterFilm)*(1.-.92*growth)*(1.-.83*crust)*(1.-.46*exposedLip);
        material.clearcoatRoughness=clamp(.26-.16*polished+.055*pores+.082*exposedLip+geometryRoughness,.08,.45);
        material.clearcoatF0=vec3(.021);
      #endif
    `);
  };
  const group = new THREE.Group();
  group.name = 'Sandstone escarpment';
  group.add(...rocks);
  scene.add(group);
  return group;
}
