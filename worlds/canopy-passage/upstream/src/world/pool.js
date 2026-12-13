import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { hash2, noise2, smoothstep, terrainY } from './trail.js';
import { plungeWells, plungePulseGLSL, samplePlungeWell } from './waterfall.js';
import { createFoamTransport } from './foam-flow.js';
import { createFoamCells } from './foam-cells.js';

const level = -0.48;
const xMin = -16, sMin = 65, xMax = 20, sMax = 121;
const fraction = x => x - Math.floor(x);
const tau = Math.PI * 2;

// Local XY becomes world X/-Z when the Reflector is rotated onto the ground.
// Carry signed depth into each shore triangle so even a partially flooded cell
// follows its actual mud bank, including the narrow toe of the outflow.
function wettedTerrain() {
  const step = 0.23;
  const nx = Math.ceil((xMax - xMin) / step), ns = Math.ceil((sMax - sMin) / step);
  const width = nx + 1, count = width * (ns + 1);
  const depth = new Float32Array(count);
  const lookup = new Int32Array(count).fill(-1);
  const positions = [], depths = [], indices = [];
  for (let j = 0; j <= ns; j++) {
    for (let i = 0; i <= nx; i++) {
      depth[j * width + i] = level - terrainY(xMin + i * step, -sMin - j * step);
    }
  }
  function vertex(k) {
    if (lookup[k] !== -1) return lookup[k];
    const index = depths.length;
    positions.push(xMin + (k % width) * step, sMin + Math.floor(k / width) * step, 0);
    depths.push(depth[k]);
    lookup[k] = index;
    return index;
  }
  for (let j = 0; j < ns; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * width + i, b = a + 1, c = a + width, d = c + 1;
      if (Math.max(depth[a], depth[b], depth[c], depth[d]) <= 0) continue;
      const aa = vertex(a), bb = vertex(b), cc = vertex(c), dd = vertex(d);
      indices.push(aa, bb, cc, bb, dd, cc);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('waterDepth', new THREE.Float32BufferAttribute(depths, 1));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += .40;
  return geometry;
}

function periodicField(u, v, cells, seed) {
  const x = fraction(u) * cells, y = fraction(v) * cells;
  const ix = Math.floor(x), iy = Math.floor(y);
  const x1 = (ix + 1) % cells, y1 = (iy + 1) % cells;
  let a = x - ix, b = y - iy;
  a = a * a * (3 - 2 * a);
  b = b * b * (3 - 2 * b);
  const v0 = hash2(ix + seed, iy), v1 = hash2(x1 + seed, iy);
  const v2 = hash2(ix + seed, y1), v3 = hash2(x1 + seed, y1);
  return (v0 + a * (v1 - v0)) * (1 - b) + (v2 + a * (v3 - v2)) * b;
}

function repeatedTexture(pixels, size, name) {
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.name = name;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function opticalTextures() {
  const size = 192;
  const waves = new Uint8Array(size * size * 4), bed = new Uint8Array(waves.length);
  const slopes = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size, i = y * size + x;
      const large = periodicField(u, v, 4, 430);
      const fine = periodicField(u, v, 25, 374);
      slopes[i] = 0.35 * large + 0.36 * periodicField(u, v, 9, 484)
        + 0.19 * fine + 0.10 * periodicField(u, v, 45, 449);
      // Two independent bands of foam density, including the edges of tiny bubbles.
      waves[i * 4 + 2] = Math.round(255 * (large * .42 + periodicField(u, v, 8, 697) * .36 + fine * .22));
      const bubble = periodicField(u, v, 46, 188);
      // Smooth grains of different ages sit in finer ochre sediment. The jittered,
      // periodically repeated packing permits individual pebble margins and shadows.
      const cells = 19, cx = Math.floor(u * cells), cy = Math.floor(v * cells);
      let grain = 0, stone = 0, lithology = 0, relief = 0, nearest = 10, second = 10;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const kx = (cx + dx + cells) % cells, ky = (cy + dy + cells) % cells;
          const a = hash2(kx + 216, ky), b = hash2(kx + 395, ky), tint = hash2(kx, ky + 965);
          const lx = u * cells - (cx + dx + .14 + .72 * a);
          const ly = v * cells - (cy + dy + .14 + .72 * b);
          const distance = lx * lx + ly * ly;
          if (distance < nearest) { second = nearest; nearest = distance; }
          else if (distance < second) second = distance;
          const angle = tau * tint, ca = Math.cos(angle), sa = Math.sin(angle);
          const rx = .14 + a * .34, ry = rx * (.46 + b * .42);
          const q = Math.hypot((lx * ca + ly * sa) / rx, (ly * ca - lx * sa) / ry);
          const rim = 1 - smoothstep(.77, 1.10, q);
          if (rim > stone) {
            stone = rim;
            lithology = tint;
            relief = .42 * (1 - Math.min(1, q)) - .31 * (lx + ly) / rx;
          }
        }
      }
      grain = .52 * fine + .25 * large + .23 * hash2(x + 279, y);
      const film = 1 - smoothstep(.035,.20,Math.sqrt(second) - Math.sqrt(nearest));
      waves[i * 4 + 3] = Math.round(172 * film + 68 * Math.exp(-Math.pow((bubble - .53) * 7.3, 2)) + 15 * fine);
      const silt = .58 + .46 * grain;
      const pebble = .46 + .80 * lithology + relief;
      bed[i * 4]     = Math.round(95 * silt * (1 - stone) + (69 + 22 * lithology) * pebble * stone);
      bed[i * 4 + 1] = Math.round(81 * silt * (1 - stone) + (70 + 12 * lithology) * pebble * stone);
      bed[i * 4 + 2] = Math.round(61 * silt * (1 - stone) + (59 + 13 * lithology) * pebble * stone);
      bed[i * 4 + 3] = 255;
    }
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const k = (y * size + x) * 4;
      const sx = slopes[y * size + (x + 1) % size] - slopes[y * size + (x + size - 1) % size];
      const sy = slopes[((y + 1) % size) * size + x] - slopes[((y + size - 1) % size) * size + x];
      waves[k] = Math.round(127.5 + THREE.MathUtils.clamp(sx * 760, -127, 127));
      waves[k + 1] = Math.round(127.5 + THREE.MathUtils.clamp(sy * 760, -127, 127));
    }
  }
  const bedTexture = repeatedTexture(bed, size, 'Submerged sediment, grit and mixed pebble lithologies');
  bedTexture.colorSpace = THREE.SRGBColorSpace;
  return { bed: bedTexture, waves: repeatedTexture(waves, size, 'Capillary slopes and air bubbles') };
}

function shoreCobbles(scene) {
  const stones = [], large = [];
  for (let i = 0; i < 1900 && stones.length < 180; i++) {
    const x = xMin + hash2(i, 622) * (xMax - xMin);
    const z = -sMin - hash2(i, 199) * (sMax - sMin);
    const bed = terrainY(x, z), depth = level - bed;
    if (depth < -.085 || depth > .40) continue;
    const h = hash2(i, 496), gravel = .041 + h ** 3 * .295;
    const mottling = noise2(x * 1.5 + 24, z * 1.5);
    if (mottling < .48 && h > .63) continue;
    const rx = gravel * (.87 + .45 * hash2(i, 414));
    const ry = gravel * (.36 + .40 * hash2(i, 86));
    const rz = gravel * (.64 + .32 * hash2(i, 719));
    stones.push({ x, y:bed + ry * .24, z, rx, ry, rz, i });
    if (ry * 1.18 > depth && depth > .012 && rx > .12) large.push({x, z, radius:rx});
  }
  const g = new THREE.IcosahedronGeometry(1, 2);
  const p = g.getAttribute('position'), c = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const cut = .92 + .15 * noise2(x * 2.3 + y + 13, z * 2.5 - y);
    p.setXYZ(i, x * cut + .09 * y, y * cut, z * cut - .07 * x);
    const shade = .65 + .24 * noise2(x * 6.3 + z, y * 5.1) + .15 * (1 + y) * .5;
    c.push(shade * .98, shade, shade * .95);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  // The original smooth sphere normals survive the minor weathering, avoiding cut facets.
  const material = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.46, metalness:.018});
  const mesh = new THREE.InstancedMesh(g, material, stones.length);
  const dummy = new THREE.Object3D(), tint = new THREE.Color();
  stones.forEach(({x,y,z,rx,ry,rz,i}, k) => {
    dummy.position.set(x,y,z);
    dummy.rotation.set(.27 * (hash2(i,18) - .5), tau * hash2(i,106), .35 * (hash2(i,76) - .5));
    dummy.scale.set(rx,ry,rz); dummy.updateMatrix();
    mesh.setMatrixAt(k,dummy.matrix);
    const shade = .064 + .105 * hash2(i,293);
    tint.setRGB(shade * (1.05 + .17 * hash2(i,34)), shade, shade * (.79 + .17 * hash2(i,57)));
    mesh.setColorAt(k,tint);
  });
  mesh.computeBoundingSphere(); mesh.receiveShadow = true;
  mesh.name = 'Water-rounded cobbles along the seasonal high-water mark';
  scene.add(mesh);
  return {mesh, obstacles:large.sort((a,b)=>b.radius-a.radius).slice(0,6)};
}

// Intersect the actual cliff and talus with the water level. During shading
// the nearest bank normal diverts drifting foam around the exposed boulders.
const rockWaterBounds = new THREE.Vector4(-14,-115,31,25);
function rockWashTexture(scene) {
  const nx=216,nz=174,cellX=rockWaterBounds.z/nx,cellZ=rockWaterBounds.w/nz;
  const nearest=new Int32Array(nx*nz).fill(-1), squared=new Float32Array(nx*nz).fill(1e5);
  const identity=new THREE.Matrix4(), surface=level+.045;
  const cliff=scene.getObjectByName('Sandstone escarpment');
  cliff?.updateWorldMatrix(true,true);
  function markLine(a,b) {
    const ax=(a[0]-rockWaterBounds.x)/cellX, az=(a[1]-rockWaterBounds.y)/cellZ;
    const bx=(b[0]-rockWaterBounds.x)/cellX, bz=(b[1]-rockWaterBounds.y)/cellZ;
    if(Math.max(ax,bx)<0||Math.min(ax,bx)>=nx||Math.max(az,bz)<0||Math.min(az,bz)>=nz)return;
    const steps=Math.max(1,Math.ceil(1.65*Math.hypot(bx-ax,bz-az)));
    for(let i=0;i<=steps;i++){
      const x=Math.floor(ax+(bx-ax)*i/steps),z=Math.floor(az+(bz-az)*i/steps);
      if(x>=0&&x<nx&&z>=0&&z<nz){const k=z*nx+x;nearest[k]=k;squared[k]=0;}
    }
  }
  cliff?.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const geom=mesh.geometry,source=geom.getAttribute('position');
    const pos=mesh.matrixWorld.equals(identity)?source:source.clone().applyMatrix4(mesh.matrixWorld);
    const index=geom.index, count=index?.count??pos.count;
    for(let i=0;i<count;i+=3){
      const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2;
      const ya=pos.getY(a),yb=pos.getY(b),yc=pos.getY(c);
      if(Math.min(ya,yb,yc)>surface||Math.max(ya,yb,yc)<=surface)continue;
      const points=[];
      function edge(m,n,ym,yn){
        if((ym>surface)===(yn>surface))return;
        const f=(surface-ym)/(yn-ym);
        points.push([pos.getX(m)+(pos.getX(n)-pos.getX(m))*f,pos.getZ(m)+(pos.getZ(n)-pos.getZ(m))*f]);
      }
      edge(a,b,ya,yb);edge(b,c,yb,yc);edge(c,a,yc,ya);
      if(points.length===2)markLine(points[0],points[1]);
    }
  });
  function propagate(ix,iz,near) {
    const k=iz*nx+ix, site=nearest[near];
    if(site<0)return;
    const dx=(ix-site%nx)*cellX,dz=(iz-Math.floor(site/nx))*cellZ;
    const d=dx*dx+dz*dz;
    if(d<squared[k]){squared[k]=d;nearest[k]=site;}
  }
  for(const sign of [1,-1]){
    for(let row=0;row<nz;row++)for(let col=0;col<nx;col++){
      const z=sign===1?row:nz-1-row,x=sign===1?col:nx-1-col;
      if(x-sign>=0&&x-sign<nx)propagate(x,z,z*nx+x-sign);
      if(z-sign<0||z-sign>=nz)continue;
      for(let side=-1;side<=1;side++)if(x+side>=0&&x+side<nx)propagate(x,z,(z-sign)*nx+x+side);
    }
  }
  const data=new Uint8Array(nx*nz*4);
  for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){
    const k=z*nx+x,n=nearest[k],d=Math.sqrt(squared[k]);
    const dx=n>=0&&d>.001?(x-n%nx)*cellX/d:0;
    const dz=n>=0&&d>.001?(z-Math.floor(n/nx))*cellZ/d:0;
    let lee=0;
    for(let i=1;i<=6;i++){
      const upZ=Math.max(0,z-Math.round(i*.46/cellZ));
      const upX=Math.max(0,x-Math.round(i*.055/cellX));
      lee=Math.max(lee,Math.exp(-2.35*squared[upZ*nx+upX])*(1-i*.095));
    }
    data[k*4]=Math.round(127.5*(1+dx));data[k*4+1]=Math.round(127.5*(1+dz));
    data[k*4+2]=Math.min(255,Math.round(255*d/5));data[k*4+3]=Math.round(255*lee);
  }
  const texture=new THREE.DataTexture(data,nx,nz);
  texture.name='Talus waterline distances and recirculation';
  texture.userData.waterBounds=rockWaterBounds;
  texture.magFilter=texture.minFilter=THREE.LinearFilter;texture.needsUpdate=true;
  return texture;
}

// A school circles a sediment shelf separate from the falling water. Radius,
// depth and direction are in metres so refraction and the shadows on the bed
// separate when the walker changes position.
const shoalOffsets = [[.45,.03,.063],[.12,-.19,.052],[-.05,.21,.057],[-.38,-.08,.061],[-.45,.18,.048]];
function moveMinnows(t, poses, sizes) {
  const phase=.37*t, x=-4.83+.69*Math.sin(phase)+.10*Math.sin(phase*2.0+.4);
  const z=-99.11+.18*Math.sin(phase)+.26*Math.sin(phase*2.0+.61);
  const vx=.69*Math.cos(phase)+.20*Math.cos(phase*2.0+.4);
  const vz=.18*Math.cos(phase)+.52*Math.cos(phase*2.0+.61);
  const course=Math.atan2(vz,vx), dx=Math.cos(course), dz=Math.sin(course);
  shoalOffsets.forEach(([along,across,radius],i)=>{
    const sway=.064*Math.sin(phase*2.47+i*1.90);
    const fx=x+dx*along-dz*(across+sway);
    let fz=z+dz*along+dx*(across+sway);
    let depth=level-terrainY(fx,fz);
    if(depth<.20) {
      fz-=.32*(1-smoothstep(.02,.20,depth));
      depth=level-terrainY(fx,fz);
    }
    const dir=course+.13*Math.sin(phase*2.48+i*1.79);
    poses[i].set(fx,fz,Math.cos(dir),Math.sin(dir));
    const below=Math.min(depth-.03,.29,Math.max(.055,depth*(.48+.075*Math.sin(phase+i))));
    sizes[i].set(radius,below);
  });
}

function wellTable(fields) {
  return plungeWells.map(w => 'vec4(' + fields.map(key => w[key].toFixed(3)).join(',') + ')').join(',\n');
}

const wellFields = plungePulseGLSL + `
  const int wellCount = ${plungeWells.length};
  const vec4 wellFoot[wellCount] = vec4[wellCount](${wellTable(['x','z','rx','rz'])});
  const vec4 wellBeat[wellCount] = vec4[wellCount](${wellTable(['phase','rate','strength','heading'])});
  const float waveNumber[wellCount] = float[wellCount](${plungeWells.map(w => w.k.toFixed(3)).join(',')});
  vec2 wellCentre(int i,float t) {
    float f = wellBeat[i].x, r = wellBeat[i].y;
    return wellFoot[i].xy + vec2(.075*sin(t*r*.47+f), .061*cos(t*r*.36+f*1.6));
  }
  vec2 wellAxes(int i) { return vec2(sin(wellBeat[i].w),cos(wellBeat[i].w)); }
`;

// Wave packets travel away from the same pressure events that throw the spray.
// Retarded time delays a pulse at the discharge until it reaches this point.
const outgoingWaves = wellFields + `
  vec3 impactWaves(vec2 p,float t) {
    if (dot(p,p)>310.) return vec3(0.);
    vec3 h = vec3(0.);
    for (int i=0;i<wellCount;i++) {
      vec4 beat=wellBeat[i], foot=wellFoot[i];
      vec2 major=wellAxes(i), minor=vec2(-major.y,major.x);
      vec2 q=p-wellCentre(i,t-.48*length(p-foot.xy));
      float stretch=1.10+.13*beat.z;
      vec2 elliptical=vec2(dot(q,major)/stretch,dot(q,minor));
      float r=max(.045,length(elliptical)), k=waveNumber[i];
      vec2 radial=(major*(elliptical.x/stretch)+minor*elliptical.y)/r;
      float omega=sqrt(9.81*k), speed=omega/k;
      float released=plungePulse(t-r/(.72*speed),beat.x,beat.y);
      float sector=smoothstep(-.77,.62,dot(normalize(q+vec2(.0001)),major)
        +.23*sin(q.x*.69+q.y*.28+beat.x));
      float envelope=smoothstep(.27*foot.z,1.24*foot.z,r)*(1.-smoothstep(12.,17.,r))
        *exp(-.11*r)*(.20+.80*sector)*(.23+.77*released);
      float uneven=.13*sin(q.x*.85+q.y*.48+beat.x)+.09*sin(q.x*.33-q.y*.76+beat.x*1.4);
      float phase=k*r-omega*t+beat.x+uneven;
      float amplitude=(.035+.133*beat.z)*beat.z*envelope;
      h.xy+=radial*(-amplitude*k)*(sin(phase)+.23*sin(2.*phase));
      h.z+=amplitude*(cos(phase)+.115*cos(2.*phase));
      vec2 well=q/foot.zw;
      float depression=-.105*beat.z*(.65+.35*released)*exp(-1.35*dot(well,well));
      h.z+=depression;
      h.xy-=2.70*depression*well/foot.zw;
    }
    return h;
  }
`;

const shader = {
  name:'Plunge pool optics',
  uniforms:{
    color:{value:null}, tDiffuse:{value:null}, textureMatrix:{value:null},
    bedMap:{value:null}, waveMap:{value:null}, skyMap:{value:null}, rockWash:{value:null},
    foamTransport:{value:null},foamCells:{value:null},
    rockBounds:{value:rockWaterBounds},
    seconds:{value:0}, waveReach:{value:1}, mirrorReady:{value:0}, sunDirection:{value:new THREE.Vector3()},
    impact:{value:new THREE.Vector3(1.4,-109.4,3)}, obstacles:{value:[]},
    minnowPose:{value:[]}, minnowSize:{value:[]},
  },
  vertexShader:outgoingWaves+`
    attribute float waterDepth;
    uniform mat4 textureMatrix;
    uniform float seconds, waveReach;
    uniform vec3 impact;
    varying vec4 projected;
    varying vec3 pWorld;
    varying vec3 gravity;
    varying float depthAtPoint;
    void main() {
      vec4 local = vec4(position,1.);
      vec2 basin = (vec2(position.x,-position.y)-impact.xy)*vec2(3./impact.z,1.);
      gravity = vec3(0.);
      if (waveReach>0.) gravity = impactWaves(basin,seconds)*smoothstep(.055,.46,waterDepth)*waveReach;
      gravity.x *= 3./impact.z;
      local.z += gravity.z;
      projected = textureMatrix * local;
      pWorld = (modelMatrix * local).xyz;
      depthAtPoint = waterDepth+gravity.z;
      gl_Position = projectionMatrix * modelViewMatrix * local;
    }`,
  fragmentShader:wellFields+`
    uniform float seconds, mirrorReady;
    uniform vec3 sunDirection, impact, obstacles[6], openLight;
    uniform sampler2D nightSky;
    uniform float nightAmount;
    uniform vec4 minnowPose[5],rockBounds;
    uniform vec2 minnowSize[5];
    uniform mat4 textureMatrix;
    uniform sampler2D tDiffuse, bedMap, waveMap, skyMap, rockWash, foamTransport, foamCells;
    varying vec4 projected;
    varying vec3 pWorld;
    varying vec3 gravity;
    varying float depthAtPoint;
    void main() {
      if (depthAtPoint <= .001) discard;
      vec2 p = pWorld.xz;
      float t = seconds;
      float s = -p.y;
      float streamX = 10. + (96.-s)*.137 + 1.65*sin((s-92.)*.155);
      float channel = (1.-smoothstep(1.1,3.3,abs(p.x-streamX))) * (1.-smoothstep(100.,107.,s));
      vec2 fromFall = p - impact.xy;
      vec2 basin=fromFall*vec2(3./impact.z,1.);
      float downstream=max(0.,basin.y);
      float axis=.11*downstream+.29*sin(.59*downstream-.26)+.10*sin(.83*downstream);
      float pathDistance=basin.x-axis;
      float guided=smoothstep(-2.,-.6,basin.y)*(1.-smoothstep(9.,13.,downstream))*
        (1.-smoothstep(4.1+.21*downstream,7.6+.15*downstream,abs(pathDistance)));
      vec2 rockUV=(p-rockBounds.xy)/rockBounds.zw;
      vec4 talus=texture2D(rockWash,clamp(rockUV,0.,1.));
      vec2 rockNormal=talus.rg*2.-1.;
      float outside=max(max(-rockUV.x,rockUV.x-1.),max(-rockUV.y,rockUV.y-1.));
      float rockDist=outside>0.?5.:5.*talus.b;
      float nearRock=(1.-smoothstep(.11,1.78,rockDist))*guided;
      vec2 middleFlow=normalize(vec2(.11+.171*cos(.59*downstream-.26)+.083*cos(.83*downstream),1.));
      vec2 current=mix(normalize(vec2(.55,.45)+.42*normalize(fromFall+vec2(.10,.60))),
        middleFlow,guided);
      vec2 tangent=vec2(-rockNormal.y,rockNormal.x);
      current=current-min(0.,dot(current,rockNormal))*rockNormal*nearRock*.96
        +tangent*sign(dot(current,tangent))*nearRock*.24;
      current=normalize(mix(current,vec2(.137-.256*cos((s-92.)*.155),1.),channel));
      float speed = .14 + .27*channel;
      vec2 drift = current * speed*t;
      vec2 q = p-drift;
      vec4 low = texture2D(waveMap, p*.112+vec2(.024,-.017)*t);
      vec4 a = texture2D(waveMap, q*.49+low.rg*.15);
      vec4 b = texture2D(waveMap, vec2(dot(q,vec2(.83,.56)),dot(q,vec2(-.56,.83)))*1.27+vec2(-.075,.021)*t);
      vec2 localSlope = (a.rg-.5)*.2 + mat2(.83,-.56,.56,.83)*(b.rg-.5)*.073;
      vec2 aerated = vec2(fromFall.x*3./impact.z,fromFall.y-.92);
      float wellAir=0.,strayBubbles=0.;
      if (dot(basin,basin)<58.) {
        for (int i=0;i<wellCount;i++) {
          vec2 relative=basin-wellCentre(i,t);
          vec2 d=(relative+.13*(low.rg-.5))/wellFoot[i].zw;
          float d2=dot(d,d);
          float pulse=plungePulse(t,wellBeat[i].x,wellBeat[i].y);
          wellAir=max(wellAir,wellBeat[i].z*(.71+.29*pulse)*exp(-.54*d2));
          strayBubbles=max(strayBubbles,wellBeat[i].z*exp(-.19*d2)*(.45+.55*pulse));
        }
      }
      // The transport grid is attached to the actual impact in metres.
      // Its two independent concentrations can leave translucent green water
      // beneath a broken raft or opalescent suspended air beneath a clear film.
      vec2 simUV=(basin+vec2(9.,2.))/vec2(18.,15.);
      vec2 simMargin=min(simUV,1.-simUV);
      float domain=smoothstep(0.,.030,min(simMargin.x,simMargin.y));
      vec4 moved=texture2D(foamTransport,clamp(simUV,0.,1.))*domain;
      float fold=moved.b,age=moved.a;
      float compact=(1.-smoothstep(2.04,3.86,abs(pathDistance+.28*(low.b-.5))))*
        smoothstep(-1.48,-.17,basin.y)*(1.-smoothstep(.68,2.18,downstream));
      float core=max(.94*compact,wellAir);
      float surfaceLoad=max(moved.r,.91*core);
      float subsurfaceAir=max(moved.g,.95*core);
      float lee=outside>0.?0.:talus.a*guided;
      float facing=dot(rockNormal,middleFlow);
      float shelter=lee*smoothstep(-.04,.69,facing);
      float clearWater=(1.-smoothstep(.065,.42,surfaceLoad))*
        (1.-smoothstep(.13,.72,subsurfaceAir))*domain;
      float entrainment=max(core,.62*subsurfaceAir+.36*surfaceLoad);
      // Integrating travel time gives the resolved bubbles the same forward
      // drift as the current. At rocks the local current turns around the face.
      float transportCoord=.139*basin.y+.0067*downstream*downstream-.115*t;
      vec2 foamUV=vec2(.176*pathDistance,transportCoord)+
        (low.rg-.5)*.18+rockNormal*(.20*nearRock+.08*lee);
      vec4 foamBody=texture2D(waveMap,foamUV);
      vec4 foamFold=texture2D(waveMap,vec2(1.83*foamUV.x,1.38*foamUV.y)
        +.33*(foamBody.rg-.5)+vec2(-.021*t,.017*t));
      float island=smoothstep(.32,.68,.56*foamBody.b+.44*foamFold.b);
      float milk=(1.-exp(-2.16*subsurfaceAir*(.76+.23*island+.10*fold)))*(.78+.20*core);
      // Gravity waves from the impact propagate across the entire open basin.
      // Behind the bank boulders the side pools remain sheltered.
      float jetX = .42*sin(.65*downstream)-.33*sin(.31*downstream);
      float fanX = abs((aerated.x-jetX)/(.95+.035*downstream));
      float runout = (1.-smoothstep(1.5,4.9,fanX))*smoothstep(-1.9,.6,fromFall.y)
          *(1.-.32*smoothstep(7.,14.,downstream));
      localSlope *= 1.+2.7*entrainment+.81*runout;
      vec2 dirA=vec2(.82,.5724), dirB=vec2(-.57,.8216), dirC=vec2(.29,.957);
      float broadA=.165*cos(dot(fromFall,dirA)*4.35-2.98*t+3.35*low.r+1.8*a.b);
      float broadB=.132*cos(dot(fromFall,dirB)*7.16-3.74*t-2.95*low.g+1.16*b.b);
      float swell=.093*cos(dot(fromFall,dirC)*2.54-1.87*t+2.35*low.b);
      vec4 shortWaves=texture2D(waveMap,vec2(dot(p,dirC),dot(p,vec2(-dirC.y,dirC.x)))*.89+
                                        vec2(-.16,.09)*t+.21*a.rg);
      vec2 capillary=dirC*(shortWaves.r-.5)+vec2(-dirC.y,dirC.x)*(shortWaves.g-.5);
      float gravityMotion=smoothstep(.021,.34,length(gravity.xy)+2.*abs(gravity.z));
      localSlope+=gravity.xy*(1.05+.12*shortWaves.b)+runout*
        (.49*(dirA*broadA+dirB*broadB+dirC*swell)+capillary*.17)*(1.-.73*gravityMotion);
      localSlope += current*(.012+.016*channel)*sin(dot(p,current)*5.3-2.2*t+3.*low.b);
      float shoreWet = smoothstep(0.,.105,depthAtPoint);
      vec3 normal = normalize(vec3(-localSlope.x*mix(.38,1.,shoreWet),1.,-localSlope.y*mix(.38,1.,shoreWet)));
      vec3 eye = normalize(cameraPosition-pWorld);
      float eyeCos = max(.002,dot(normal,eye));
      vec3 transmitted = refract(-eye,normal,.7502);
      vec2 floorPoint = p + transmitted.xz*depthAtPoint/max(.22,-transmitted.y);
      vec3 gravel = texture2D(bedMap,floorPoint*.85).rgb;
      float silt = texture2D(waveMap,floorPoint*.21+vec2(.19,.36)).b;
      gravel *= .75+.61*silt;
      float caustic = pow(clamp(1.-abs(a.r+b.g-1.1)*4.2,0.,1.),5.);
      gravel *= 1.+.135*caustic*exp(-2.0*depthAtPoint);
      float opticalPath = depthAtPoint/max(.25,-transmitted.y);
      vec3 attenuation = exp(-opticalPath*vec3(2.05,1.12,1.50));
      vec3 water = mix(vec3(.024,.066,.051)*(.85+.31*low.b),gravel,attenuation);
      water=mix(water,vec3(.036,.099,.093)*(.81+.32*a.b),.32*clearWater*(.7+.3*shelter));
      // Buried bubbles scatter a green, opalescent diffuse component. The
      // brighter, nearly neutral foam on the free surface is shaded separately.
      vec3 aeratedWater=mix(vec3(.077,.177,.157),vec3(.41,.575,.508),
        .14+.49*subsurfaceAir+.20*island+.12*fold);
      aeratedWater=mix(aeratedWater,vec3(.69,.80,.72),.79*core);
      float diffuseLight=.83+.15*max(0.,dot(normal,sunDirection))+.055*shortWaves.b;
      water=mix(water,aeratedWater*diffuseLight,milk);
      // The fish are viewed through the refracted ray at swimming depth; the
      // pebble shadow lies lower and follows the direction of incoming light.
      if (abs(p.x+4.83)<2.2 && abs(p.y+99.11)<1.7 && depthAtPoint>.035 && runout<.22) {
        for (int i=0;i<5;i++) {
          vec4 fish=minnowPose[i];
          float radius=minnowSize[i].x, below=minnowSize[i].y;
          vec2 perp=vec2(-fish.w,fish.z);
          if (below<.025) continue;
          float bedGap=max(0.,depthAtPoint-below);
          vec2 shadow=floorPoint-fish.xy+sunDirection.xz*bedGap/max(.2,sunDirection.y);
          vec2 blob=vec2(dot(shadow,fish.zw)/(radius+.08*bedGap),
                         dot(shadow,perp)/(radius*.24+.13*bedGap));
          water*=1.-.19*exp(-1.65*dot(blob,blob)-opticalPath*.58);
          vec2 offset=p+transmitted.xz*below/max(.25,-transmitted.y)-fish.xy;
          float axial=dot(offset,fish.zw)/radius;
          float across=dot(offset,perp)/radius;
          float tailBeat=sin(11.*seconds+float(i)*1.91+3.4*axial)*.104*smoothstep(.08,.9,-axial);
          across-=tailBeat;
          float along=clamp((axial+.70)/1.67,0.,1.);
          float bodyWidth=(.046+.181*pow(max(0.,sin(3.14159*along)),.74))*
                          mix(.61,1.13,smoothstep(.0,.56,along));
          float body=max(abs(across)-bodyWidth,max(-axial-.70,axial-.97));
          float tailWidth=.023+.209*smoothstep(.63,1.03,-axial);
          float tail=max(abs(across)-tailWidth,max(axial+.62,-axial-.91-.52*abs(across)));
          float aa=clamp(.57*(fwidth(axial)+fwidth(across)),.024,.46);
          float bodyMask=1.-smoothstep(-aa,aa,min(body,tail));
          float flank=(1.-smoothstep(.016,.106,abs(across+.095)))*smoothstep(-.54,-.20,axial)*
                      (1.-smoothstep(.58,.93,axial));
          vec3 skin=mix(vec3(.022,.038,.031),vec3(.17,.21,.16),flank*(.35+.32*a.b));
          vec3 skinLight=mix(vec3(.025,.068,.052),skin,exp(-below/max(.25,-transmitted.y)*vec3(2.05,1.12,1.50)));
          water=mix(water,skinLight,bodyMask*(1.-2.5*runout));
        }
      }
      vec3 R = reflect(-eye,normal);
      vec2 skyUV = vec2(atan(R.z,R.x)*.15915494+.5,asin(clamp(R.y,-1.,1.))*.31830989+.5);
      vec3 sky = mix(texture2D(skyMap,skyUV).rgb,texture2D(nightSky,skyUV).rgb,nightAmount);
      vec3 fallback = mix(vec3(.033,.062,.042)*openLight,sky,smoothstep(.075,.50,R.y));
      vec3 reflected = fallback;
      if (mirrorReady>.5) {
        // Reproject a perturbed reflection ray at the distance of the facing
        // cliff. A sloped facet can reflect a dark rock adjacent to the white
        // water, even when a flat surface at the same point sees the sheet.
        vec2 uv = projected.xy / projected.w;
        vec3 bend = mat3(viewMatrix)*vec3(normal.x,0.,normal.z);
        uv += vec2(bend.x, -normal.z*eye.z-normal.x*eye.x)*(.052+.075*(1.-eyeCos));
        float travel = R.z<-.11 ? clamp((p.y+112.8)/(-R.z),2.,34.) : 9.;
        vec4 rayClip = projected+travel*(textureMatrix*vec4(R.x,-R.z,R.y,0.));
        vec2 rayUV = rayClip.xy/max(.03,rayClip.w);
        uv = mix(uv,rayUV,runout);
        vec2 margin = min(uv,1.-uv);
        float valid = smoothstep(-.017,.017,min(margin.x,margin.y));
        vec3 mirror = texture2D(tDiffuse,clamp(uv,.001,.999)).rgb;
        if (runout>.018) {
          // A finite cone integrates unresolved capillary slopes seen across a
          // pixel. It opens across the rough current and collapses in still water.
          float cone=(.016+.041*runout+.064*entrainment)*(.67+.65*shortWaves.b);
          vec2 e1=cone*vec2(.94,.26), e2=cone*vec2(-.31,.78);
          vec3 surround=.25*(texture2D(tDiffuse,clamp(uv+e1,.001,.999)).rgb+
                              texture2D(tDiffuse,clamp(uv-e1,.001,.999)).rgb+
                              texture2D(tDiffuse,clamp(uv+e2,.001,.999)).rgb+
                              texture2D(tDiffuse,clamp(uv-e2,.001,.999)).rgb);
          mirror=mix(mirror,surround,max(runout*.72,.94*milk));
        }
        reflected = mix(fallback,mirror,valid);
      }
      float fresnel=(.0204+.9796*pow(1.-eyeCos,5.))*(1.-.95*milk)*(1.-.20*wellAir);
      // Below-horizon rays meet the backs of neighbouring waves. The masking
      // term keeps those facets dark between the isolated bright reflections.
      float slopeWidth=.31*runout;
      float visibleFacet=2.*eyeCos/(eyeCos+sqrt(eyeCos*eyeCos+(1.-eyeCos*eyeCos)*slopeWidth*slopeWidth));
      float escapes=smoothstep(-.055,.18,R.y+.045*(shortWaves.b-.5));
      fresnel *= mix(1.,visibleFacet*(.18+.82*escapes),runout);
      vec3 radiance = mix(water*openLight,reflected,fresnel);
      float trough = smoothstep(.015,.113,-gravity.z);
      radiance*=1.-trough*(.20+.20*smoothstep(.05,.47,dot(eye.xz,gravity.xy)))*(1.-.66*milk);
      vec3 halfVector = normalize(eye+sunDirection);
      radiance+=vec3(1.09,.94,.70)*openLight*pow(clamp(dot(normal,halfVector),0.,1.),260.)*.48*(1.-.94*milk);

      // Suspended air stays concentrated in the individual pressure wells.
      // Loose rafts peel away into the downstream current.
      vec2 eddyCoords = (p-.23*drift)*.45+vec2(low.b,a.b)*.72;
      float islands = texture2D(waveMap,eddyCoords).b;
      float halo=strayBubbles*smoothstep(.43,.68,islands*.74+b.b*.26);
      // Loose bubbles peel sideways toward the outlet in intermittent striae.
      float sideReach=fromFall.x;
      float arc=fromFall.y-(1.37+.35*sideReach+.47*sin(.92*sideReach-.51))+.24*(a.b-.5);
      vec2 bands=vec2(arc/(.125+.018*max(0.,sideReach)),(arc-.48-.20*sin(sideReach*.83))/.16);
      float streamers=exp(-bands.x*bands.x)+.55*exp(-bands.y*bands.y);
      float clumps=texture2D(waveMap,vec2(.28*sideReach-.14*t,.63*fromFall.y)+a.rg*.22).b;
      float slick=streamers*smoothstep(1.7,3.2,sideReach)*(1.-smoothstep(7.7,10.,sideReach))*
                  smoothstep(.43,.64,clumps*.72+b.b*.28);
      float shallow = 1.-smoothstep(.014,.175,depthAtPoint);
      float strand = shallow*smoothstep(.56,.67,low.b*.26+a.b*.74)*(.11+.34*channel);
      float wake = 0.;
      for (int i=0;i<6;i++) {
        vec2 offset = p-obstacles[i].xy;
        float downstream = dot(offset,current), crossStream = abs(dot(offset,vec2(current.y,-current.x)));
        float span = max(.015,obstacles[i].z);
        float fringe = abs(length(offset)/span-.97);
        float edge = (1.-smoothstep(.10,.40,fringe))*(1.-smoothstep(-.15,.39,downstream/span));
        float tail = (1.-smoothstep(.3,2.7,downstream/span))*smoothstep(0.,.4,downstream/span)
                    *(1.-smoothstep(.0,.62,abs(crossStream/span-.64)));
        wake = max(wake,(edge*.64+tail*.34)*smoothstep(.42,.67,a.b));
      }
      float tearing=smoothstep(.048,.132,gravity.z)*smoothstep(.46,.61,
                     .48*a.b+.37*shortWaves.b+.15*b.a);
      float foam=clamp(wellAir*(.21+.18*a.b)+halo*.46+strand+wake+.36*slick+.42*tearing,0.,.92)*
        (1.-.66*clearWater);
      float bubbles = texture2D(waveMap,(p-current*t*.105)*1.67+vec2(a.b,b.b)*.24).a;
      foam *= mix(.67,1.,bubbles);
      vec3 froth = mix(vec3(.32,.39,.35),vec3(.72,.76,.67),.56*bubbles+.44*a.b);
      radiance = mix(radiance,froth*openLight,foam);
      if(surfaceLoad>.018){
        vec2 flowTurn=(current-middleFlow)*(.14+.22*fold)*
          sin(.67*t-.64*basin.y+3.5*foamBody.b);
        vec2 cells=vec2(.328*pathDistance,2.34*transportCoord)+flowTurn+
          (foamBody.rg-.5)*(.19+.14*fold)+(foamFold.rg-.5)*.11+rockNormal*.14*nearRock;
        vec4 coarseCells=texture2D(foamCells,cells);
        vec4 finer=texture2D(foamCells,mat2(.849,-.528,.528,.849)*cells*1.91+
          coarseCells.rg*.065+(foamFold.rg-.5)*.13+vec2(.013,-.024)*t);
        // A high concentration increases the probability of connected films.
        // Ruptured membranes still expose water inside those films. The pale
        // cell walls and their thicker three-way junctions survive drainage.
        float localMass=.45*coarseCells.a+.23*finer.a+.21*foamFold.b+.11*island;
        float threshold=.68-.42*surfaceLoad+.054*age-.042*fold;
        float filled=smoothstep(threshold-.105,threshold+.105,localMass);
        float bulk=filled*(.42+.48*coarseCells.a)*(1.-.94*coarseCells.b)*(1.-.45*finer.b);
        float network=smoothstep(.12,.76,.69*coarseCells.r+.32*finer.r+.21*finer.g);
        float wall=network*(.23+.61*sqrt(surfaceLoad))*(1.-.70*coarseCells.b);
        float available=smoothstep(.018,.68,surfaceLoad);
        float coverage=clamp(available*max(bulk,wall)+.065*core*(1.-.73*coarseCells.b),0.,.955);
        float junction=smoothstep(.24,.83,.69*coarseCells.r+.29*finer.g+.15*fold);
        float crest=smoothstep(.032,.14,gravity.z)*(.38+.62*network);
        vec3 whiteWater=mix(vec3(.43,.57,.51),vec3(1.29,1.39,1.29),
          .21+.30*filled+.22*junction+.14*coarseCells.a+.10*island);
        whiteWater=whiteWater*diffuseLight+vec3(.19,.205,.17)*crest;
        radiance=mix(radiance,whiteWater*openLight,coverage);
      }
      gl_FragColor = vec4(radiance,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

// Each impact depresses the surface and returns upward in partial, rounded
// hydraulic rollers. The intervening water carries isolated strips of foam.
const foamDrift = `
  uniform sampler2D waveMap;
  uniform float seconds;
  vec2 foamAdvection(vec2 p) {
    float fan = 1.+.13*max(p.y,0.);
    return vec2(.34*p.x/fan+.075*sin(1.1*p.y+.48*seconds),
                .43*p.y-.025*abs(p.x)-.285*seconds);
  }
`;
const churn = `
  struct Boil { float height; vec2 slope; float air; float foam; };
  Boil returnFlow(vec2 p,float t) {
    Boil b=Boil(0.,vec2(0.),0.,0.);
    for (int i=0;i<wellCount;i++) {
      vec4 beat=wellBeat[i], foot=wellFoot[i];
      vec2 q=p-wellCentre(i,t);
      vec2 d=q/foot.zw;
      float r=max(.035,length(d));
      vec2 dir=d/r, radial=dir/foot.zw;
      float a=atan(d.y,d.x+.00001);
      float energy=plungePulse(t,beat.x,beat.y);
      float winding=.5+.5*sin(2.*a+beat.x-.60*t+.55*sin(a+.43*t+beat.x));
      float lip=.95+.14*sin(2.*a+beat.x+.62*t)+.11*energy;
      float width=.30+.10*winding+.055*energy;
      float dr=(r-lip)/width;
      float rim=exp(-dr*dr);
      float front=dot(dir,wellAxes(i));
      float arch=.08+.92*smoothstep(-.41,.78,.66*front+.52*sin(2.*a+beat.x+.43*t)
        +.22*sin(3.*a-.65*t+beat.x));
      float rollHeight=beat.z*(.12+.23*energy)*arch;
      float outerRadius=lip+.83+.17*sin(a+beat.x+.41*t);
      float tail=(r-outerRadius)/.59;
      float outer=exp(-tail*tail)*(.20+.80*winding)*smoothstep(-.48,.73,front);
      float returnHeight=beat.z*(.022+.067*energy)*outer;
      b.height+=rollHeight*rim+returnHeight;
      b.slope+=radial*(-2.*dr/width*rollHeight*rim-2.*tail/.59*returnHeight);
      float vent=exp(-.91*r*r);
      b.air=max(b.air,beat.z*(.68+.32*energy)*vent);
      float foam=beat.z*((.11+.76*energy)*rim*arch+
        (.12+.25*energy)*outer+.095*vent);
      b.foam=max(b.foam,foam);
    }
    return b;
  }
`;

function hydraulicJump(waveMap, daylight) {
  const group = new THREE.Group();
  group.name = 'Raised aerated water and drifting foam beneath the falls';
  const uniforms = {waveMap:{value:waveMap},seconds:{value:0},sunDirection:{value:daylight.sunDirection},openLight:daylight.openLight};
  const jumpMaterial = new THREE.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true,
    vertexShader:outgoingWaves+foamDrift+churn+`
      varying vec2 basin;
      varying float activity,air;
      varying vec2 slope;
      void main() {
        basin = position.xz;
        Boil boil=returnFlow(basin,seconds);
        vec3 wave=impactWaves(basin,seconds);
        activity=boil.foam; air=boil.air;
        slope=boil.slope+wave.xy;
        float height=.012+boil.height+wave.z;
        vec3 local = vec3(position.x,height,position.z);
        gl_Position = projectionMatrix*modelViewMatrix*vec4(local,1.);
      }`,
    fragmentShader:foamDrift+`
      uniform vec3 sunDirection,openLight;
      varying vec2 basin;
      varying float activity,air;
      varying vec2 slope;
      void main() {
        if (activity+.15*air<.020) discard;
        vec2 advect = foamAdvection(basin);
        vec4 coarse = texture2D(waveMap,advect);
        vec4 folded = texture2D(waveMap,advect*1.73+vec2(.17,.061)*seconds+coarse.rg*.37);
        float densityNoise = coarse.b*.62+folded.b*.38;
        float density=activity*(.72+.46*densityNoise)+.14*air+
          (2.*densityNoise-1.)*(.035+.16*activity);
        float cover=smoothstep(.045,.58,density);
        if (cover<.014) discard;
        vec4 detail = texture2D(waveMap,basin*1.43+vec2(.041,-.32)*seconds+folded.rg*.23);
        vec4 bubbles = texture2D(waveMap,basin*2.26+vec2(.03,-.29)*seconds+detail.rg*.13);
        float lacy = smoothstep(.27,.64,folded.b*.48+detail.b*.52+.12*bubbles.a);
        float lace=smoothstep(.27,.77,.55*detail.b+.29*folded.b+.16*bubbles.a);
        float alpha=cover*(.19+.46*lacy+.20*lace+.045*activity);
        if (alpha<.015) discard;
        // Interpolated analytical slopes keep each rounded collar continuous
        // at grazing incidence. Bubble texture does not displace the mesh.
        vec2 ripple=slope+(detail.rg-.5)*.13;
        vec3 n=normalize(vec3(-ripple.x,1.,-ripple.y));
        float slopeLight=clamp(.70+.32*dot(n,sunDirection)+.10*lace,.49,1.10);
        float white=clamp(.12+.32*lacy+.26*activity+.15*bubbles.a+.12*lace,0.,1.);
        vec3 froth=mix(vec3(.17,.29,.25),vec3(1.11,1.20,1.13),white);
        gl_FragColor = vec4(froth*slopeLight*openLight,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const jumpGeometry = new THREE.PlaneGeometry(11.2,6.1,106,60);
  jumpGeometry.rotateX(-Math.PI/2);
  jumpGeometry.translate(0,0,1.25);
  jumpGeometry.computeBoundingSphere();
  jumpGeometry.boundingSphere.radius += .7;
  const jump = new THREE.Mesh(jumpGeometry,jumpMaterial);
  jump.name = 'Broken foam collars over plunge wells'; jump.renderOrder = 6;
  group.add(jump);

  // Separate rafts rise out of the jump, spread sideways, unwind in the outward
  // current and finally break into isolated bubbles. Each has its own lifespan.
  const mainRafts = 35, count = mainRafts + 14;
  const square = new THREE.PlaneGeometry(2,2,7,6);
  square.rotateX(-Math.PI/2);
  const scatter = new THREE.InstancedBufferGeometry();
  scatter.setAttribute('position',square.getAttribute('position'));
  scatter.setIndex(square.getIndex());
  const source = [], motion = [], stretched = [];
  for (let i=0;i<count;i++) {
    const leaving=i>=mainRafts, well=samplePlungeWell(hash2(i,201));
    const heading=well.heading+(hash2(i,184)-.5)*(leaving?2.38:1.73);
    const lip=.62+.56*hash2(i,852);
    source.push(well.x+well.rx*Math.sin(heading)*lip,
      well.z+well.rz*Math.cos(heading)*lip,heading,hash2(i,743)*tau);
    motion.push((leaving?5.:3.4)+3.2*hash2(i,789),hash2(i,912),
                (leaving?4.7:3.35)+4.42*hash2(i,311),(leaving?.26:.42)+.60*hash2(i,677));
    stretched.push(leaving ? .65+.35*hash2(i,529) : 0);
  }
  scatter.setAttribute('source',new THREE.InstancedBufferAttribute(new Float32Array(source),4));
  scatter.setAttribute('motion',new THREE.InstancedBufferAttribute(new Float32Array(motion),4));
  scatter.setAttribute('stretched',new THREE.InstancedBufferAttribute(new Float32Array(stretched),1));
  scatter.instanceCount = count;
  scatter.boundingSphere = new THREE.Sphere(new THREE.Vector3(0,0,3.4),10.5);
  const raftMaterial = new THREE.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true,
    vertexShader:outgoingWaves+`
      uniform sampler2D waveMap;
      uniform float seconds;
      attribute vec4 source, motion;
      attribute float stretched;
      varying vec2 leaf;
      varying float age, phase, faceLight;
      varying vec2 sourceUV;
      void main() {
        leaf = position.xz;
        phase = source.w;
        age = fract(seconds/motion.x+motion.y);
        vec2 heading=vec2(sin(source.z),cos(source.z)), sideways=vec2(heading.y,-heading.x);
        vec2 centre=source.xy+heading*(.44+motion.z*age*(1.24-.24*age))+
                    sideways*(.10+.55*age)*sin(5.82*age+phase);
        float roll = source.z+mix(.54*sin(phase+3.1*age)+.07*seconds/motion.x,
                                   .26*sin(phase+3.8*age),stretched);
        vec2 longitudinal=vec2(sin(roll),cos(roll)), transverse=vec2(longitudinal.y,-longitudinal.x);
        float spread=motion.w*(.56+.22*age)*(1.-.19*smoothstep(.24,.80,age));
        vec2 local=centre+transverse*leaf.x*spread*(.54+.33*sin(phase)*sin(phase))*
                   (1.-.38*age)*(1.-.66*stretched)+
                   longitudinal*leaf.y*spread*(.95+.32*age)*(1.+.90*stretched);
        sourceUV=leaf*.42+vec2(phase*.64,phase*.29)+vec2(.021,-.053)*seconds;
        vec4 noise=texture2D(waveMap,sourceUV);
        float dome=max(0.,1.-dot(leaf,leaf));
        vec3 wave=impactWaves(local,seconds);
        float height=wave.z+.016+.042*(1.-age)*dome+.021*dome*(1.+sin(4.*leaf.x+phase+seconds*1.8))+
                     .023*(.3+dome)*noise.b;
        faceLight=clamp(.82-.23*wave.x-.29*wave.y+wave.z*.55,.46,1.15);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(local.x,height,local.y,1.);
      }`,
    fragmentShader:`
      uniform sampler2D waveMap;
      uniform vec3 openLight;
      varying vec2 leaf,sourceUV;
      varying float age,phase,faceLight;
      void main() {
        vec4 fold=texture2D(waveMap,sourceUV);
        vec4 foam=texture2D(waveMap,sourceUV*2.4+fold.rg*.19);
        float radius=length(leaf+vec2(.18*sin(leaf.y*3.3+phase),.13*cos(3.2*leaf.x+phase)));
        float edge=.93+.94*(fold.b-.5)+.22*(foam.b-.5);
        float film=1.-smoothstep(edge-.29,edge+.04,radius);
        float old=smoothstep(.22,.79,age);
        float life=smoothstep(.0,.08,age)*(1.-smoothstep(.44,.95,age));
        float tuft=smoothstep(.34+.115*age,.65,fold.b*.55+foam.b*.45+.105*foam.a);
        float lace=smoothstep(.31,.78,foam.a*.57+foam.b*.43);
        float alpha=life*film*(.10+.72*tuft)*mix(.94,.22+.62*lace,old);
        if (alpha<.035) discard;
        vec3 pigment=mix(vec3(.32,.45,.37),vec3(1.03,1.15,1.01),.52*tuft+.38*foam.a);
        gl_FragColor=vec4(pigment*faceLight*openLight,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const rafts = new THREE.Mesh(scatter,raftMaterial);
  rafts.name = 'Detached drifting foam rafts'; rafts.renderOrder = 6.1;
  group.add(rafts);
  return {group,update(t){uniforms.seconds.value=t;},dispose(){
    jumpGeometry.dispose(); jumpMaterial.dispose(); scatter.dispose(); raftMaterial.dispose(); square.dispose();
  }};
}

// The reflection shares real sky, rock, waterfall, ruin and foliage meshes.
// Only bankside batches appear at this resolution. Detached draw objects keep
// the reflection out of the main scene's traversal, shadow and effects passes.
function reflectionWorld(scene) {
  const proxy = new THREE.Scene();
  proxy.background = scene.background;
  proxy.environment = scene.environment;
  const pairs = [];
  const bounds = new THREE.Sphere();
  function addTree(source, inherited) {
    const architectural = inherited || source.userData.poolReflection || source.userData.ruinMasonry ||
      source.name === 'Sandstone escarpment' || /cascade|waterfall|cataract/i.test(source.name);
    const isSky = source.name === 'Sky above the forest';
    const bank = source.name === 'Broadleaf crown sprays' || source.name === 'Pale and exfoliating bark'
      || source.name === 'Fissured bark, roots and lianas' || source.name === 'Forest loam';
    if (source.isMesh && (architectural || isSky || bank)) {
      let close = true;
      if (bank) {
        const geometry = source.geometry;
        if (!geometry.boundingSphere) geometry.computeBoundingSphere();
        bounds.copy(geometry.boundingSphere).applyMatrix4(source.matrixWorld);
        close = bounds.center.z < -86 && Math.abs(bounds.center.x) < 37;
      }
      if (close) {
        const copy = source.clone(false);
        copy.onBeforeRender = THREE.Object3D.prototype.onBeforeRender;
        copy.castShadow = false; copy.receiveShadow = false;
        copy.matrixAutoUpdate = false;
        copy.matrix.copy(source.matrixWorld);
        proxy.add(copy);
      }
    }
    if (source.isDirectionalLight || source.isHemisphereLight) {
      const copy = source.clone(false);
      copy.castShadow = false;
      if (copy.target) proxy.add(copy.target);
      pairs.push([source,copy]); proxy.add(copy);
    }
    for (const child of source.children) addTree(child, architectural);
  }
  for (const child of scene.children) addTree(child,false);
  return {
    proxy,
    sync() {
      proxy.environment = scene.environment;
      proxy.environmentIntensity = scene.environmentIntensity;
      for (const [original,copy] of pairs) {
        copy.intensity = original.intensity;
        copy.color.copy(original.color);
        if(copy.isHemisphereLight)copy.groundColor.copy(original.groundColor);
        original.getWorldPosition(copy.position);
        if (copy.target) original.target.getWorldPosition(copy.target.position);
      }
    },
  };
}

/**
 * Add the plunge pool and its outlet. Call update(elapsedSeconds, activeCamera)
 * before the normal scene render. setImpact(worldX, worldZ, halfWidthMetres)
 * aligns the aeration and radial waves with a changed waterfall. dispose()
 * releases pool resources; shared forest, light, and cliff assets stay owned
 * by the scene that supplied them.
 */
export function buildPool(scene, renderer, camera, daylight) {
  const maps=opticalTextures(),shore=shoreCobbles(scene),rockWash=rockWashTexture(scene);
  const foamCells=createFoamCells();
  const jump = hydraulicJump(maps.waves,daylight);
  const width = 288, height = Math.max(120,Math.min(288,Math.round(width / camera.aspect)));
  const surface = new Reflector(wettedTerrain(),{shader,textureWidth:width,textureHeight:height,multisample:0,clipBias:.002});
  surface.name = 'Plunge pool and outlet';
  surface.rotation.x = -Math.PI / 2; surface.position.y = level;
  jump.group.position.set(1.4,level,-109.4);
  scene.add(surface,jump.group);
  const u = surface.material.uniforms;
  u.waveMap.value = maps.waves; u.bedMap.value = maps.bed;
  u.rockWash.value=rockWash;u.foamCells.value=foamCells;
  u.skyMap.value = daylight.skyTexture; u.sunDirection.value=daylight.sunDirection;
  u.nightSky={value:daylight.nightSkyTexture};u.nightAmount=daylight.nightAmount;u.openLight=daylight.openLight;
  u.minnowPose.value = shoalOffsets.map(()=>new THREE.Vector4());
  u.minnowSize.value = shoalOffsets.map(()=>new THREE.Vector2());
  moveMinnows(0,u.minnowPose.value,u.minnowSize.value);
  u.obstacles.value = Array.from({length:6},(_,i)=>{
    const stone = shore.obstacles[i];
    return stone ? new THREE.Vector3(stone.x,stone.z,stone.radius) : new THREE.Vector3(500,500,.01);
  });
  let reflectedScene, lastTime = -Infinity, lastNight=-1, activeCamera = camera, foamSimulation;
  const capture = surface.onBeforeRender;
  const reflectedFrom = new THREE.Vector3(), reflectedFacing = new THREE.Quaternion();
  surface.onBeforeRender = function(targetRenderer, world, observer) {
    if (targetRenderer !== renderer || world !== scene || observer !== activeCamera || -observer.position.z < 69) return;
    const now = u.seconds.value, elapsed = now - lastTime;
    const moved = observer.position.distanceToSquared(reflectedFrom) > .18 ** 2 ||
      observer.quaternion.angleTo(reflectedFacing) > .035;
    const night=daylight.nightAmount.value;
    if (elapsed >= 0 && elapsed < (moved ? .25 : .80) && Math.abs(night-lastNight)<.12 &&
        (night===lastNight || (night>0 && night<1))) return;
    if (!reflectedScene) reflectedScene = reflectionWorld(scene);
    reflectedScene.sync();
    // Reflector preserves the render target, viewport, XR and automatic shadow
    // settings. Preserve any pending manual shadow refresh for the main camera.
    const shadowRequest = targetRenderer.shadowMap.needsUpdate;
    const old = targetRenderer.getRenderTarget(), oldFace = targetRenderer.getActiveCubeFace?.() ?? 0;
    const oldMip = targetRenderer.getActiveMipmapLevel?.() ?? 0, oldXR = targetRenderer.xr.enabled;
    const oldShadowAuto = targetRenderer.shadowMap.autoUpdate;
    targetRenderer.shadowMap.needsUpdate = false;
    try {
      capture.call(surface,targetRenderer,reflectedScene.proxy,observer);
      u.mirrorReady.value = 1; lastTime = now;lastNight=night;
      reflectedFrom.copy(observer.position); reflectedFacing.copy(observer.quaternion);
    } finally {
      targetRenderer.shadowMap.needsUpdate = shadowRequest;
      targetRenderer.shadowMap.autoUpdate = oldShadowAuto;
      targetRenderer.xr.enabled = oldXR;
      surface.visible = true;
      if (targetRenderer.getRenderTarget() !== old || oldFace !== 0 || oldMip !== 0) {
        targetRenderer.setRenderTarget(old,oldFace,oldMip);
      }
    }
  };
  return {
    surface,
    update(seconds, observer=camera) {
      u.seconds.value = seconds;
      activeCamera = observer;
      const range=Math.hypot(observer.position.x-jump.group.position.x,observer.position.z-jump.group.position.z);
      u.waveReach.value=1-smoothstep(53,69,range);
      jump.group.visible=u.waveReach.value>0;
      jump.update(seconds);
      if(range<54){
        if(!foamSimulation){
          const impact=u.impact.value;
          foamSimulation=createFoamTransport(rockWash,impact.x,impact.y,impact.z,seconds);
          u.foamTransport.value=foamSimulation.texture;
        }else{
          foamSimulation.update(seconds);
        }
      }
      if (Math.abs(observer.position.z+99)<38) moveMinnows(seconds,u.minnowPose.value,u.minnowSize.value);
    },
    setImpact(x,z,halfWidth=3) {
      const width=Math.max(.10,halfWidth),prior=u.impact.value;
      if(foamSimulation&&(x!==prior.x||z!==prior.y||width!==prior.z)){
        foamSimulation.dispose();foamSimulation=undefined;u.foamTransport.value=null;
      }
      u.impact.value.set(x,z,width);
      jump.group.position.set(x,level,z);
      jump.group.scale.x = u.impact.value.z / 3;
    },
    dispose() {
      scene.remove(surface,shore.mesh,jump.group);
      jump.dispose();
      surface.geometry.dispose(); surface.dispose();
      shore.mesh.geometry.dispose(); shore.mesh.material.dispose(); shore.mesh.dispose();
      foamSimulation?.dispose();foamCells.dispose();
      maps.waves.dispose();maps.bed.dispose();rockWash.dispose();
      reflectedScene?.proxy.clear();
    },
  };
}
