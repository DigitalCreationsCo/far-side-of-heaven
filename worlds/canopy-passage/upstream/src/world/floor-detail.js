import * as THREE from 'three';
import { pathX, trailWidth, terrainY, noise2 } from './trail.js';
import { addCoarseGrid, sampleSteps, setDistantIndex } from './scene-detail.js';

const TAU = Math.PI * 2;
const linear = ([r, g, b]) => new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);

function generator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function newBatch() {
  return { position: [], color: [], uv: [], index: [], far: [] };
}

function makeMesh(batch, material, parent, name, alpha = false) {
  if (!batch.index.length) return;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(batch.position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(batch.color, alpha ? 4 : 3));
  if (batch.uv.length) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(batch.uv, 2));
  geometry.setIndex(batch.index);
  if (!alpha) geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  if (batch.far.length) setDistantIndex(geometry, batch.far);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.receiveShadow = !alpha;
  if (alpha) mesh.renderOrder = 1;
  parent.add(mesh);
}

// The atlas holds leaf skins. All silhouettes, folds and tears are in the mesh.
function litterTexture() {
  const rand = generator(24029);
  const table = new Float32Array(4096);
  for (let i = 0; i < table.length; i++) table[i] = rand();
  function noise(x, y) {
    const i = Math.floor(x), j = Math.floor(y);
    let u = x - i, v = y - j;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    const index = (i & 63) + (j & 63) * 64;
    const right = ((i + 1) & 63) + (j & 63) * 64;
    const down = (index + 64) & 4095, corner = (right + 64) & 4095;
    return (table[index] * (1-u) + table[right] * u) * (1-v)
      + (table[down] * (1-u) + table[corner] * u) * v;
  }
  const canvas = document.createElement('canvas');
  const w = 128, h = 256;
  canvas.width = w * 4;
  canvas.height = h * 2;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(canvas.width, canvas.height);
  const pal = [[119,89,54], [89,62,39], [141,98,62], [87,79,50],
    [110,77,47], [164,132,82], [95,68,48], [124,109,74]];
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const tile = Math.floor(x / w) + Math.floor(y / h) * 4;
      const u = (x % w) / w;
      const blot = noise(x * .061, y * .037) * .45 + noise(x * .131, y * .112) * .32
        + noise(x * .31, y * .27) * .23;
      const grain = (rand() - .5) * 9;
      const patches = noise(x * .018 + 12, y * .014) - .5;
      const rot = Math.min(0, blot - .47) * 117;
      const edge = Math.pow(Math.abs(u * 2 - 1), 3) * 9;
      const light = (blot - .5) * 44 + grain + patches * 49 + rot - edge;
      const at = (x + y * canvas.width) * 4;
      image.data[at] = pal[tile][0] + light;
      image.data[at+1] = pal[tile][1] + light * .86;
      image.data[at+2] = pal[tile][2] + light * .58;
      image.data[at+3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  for (let tile = 0; tile < 8; tile++) {
    ctx.save();
    ctx.translate((tile % 4) * w, Math.floor(tile / 4) * h);
    ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
    const mid = t => w * (.5 + Math.sin(t * 5 + tile) * .008);
    for (let j = 0; j < 2; j++) {
      ctx.strokeStyle = j ? 'rgba(172,146,86,.51)' : 'rgba(39,31,20,.64)';
      ctx.lineWidth = j ? 1.05 : 2.6;
      ctx.beginPath();
      for (let n = 0; n <= 24; n++) {
        const t = n / 24;
        if (n === 0) ctx.moveTo(mid(t) + j * .45, t * h);
        else ctx.lineTo(mid(t) + j * .45, t * h);
      }
      ctx.stroke();
    }
    for (let side = -1; side <= 1; side += 2) {
      for (let row = 0; row < 12; row++) {
        const y = (row + .5 + rand() * .55) * h / 12;
        const reach = (w * .45 + rand() * 5) * side;
        const tip = y + (13 + rand() * 13);
        ctx.strokeStyle = row % 3 ? 'rgba(176,148,92,.32)' : 'rgba(181,151,91,.44)';
        ctx.lineWidth = .64 + rand() * .44;
        ctx.beginPath(); ctx.moveTo(mid(y/h), y);
        ctx.bezierCurveTo(mid(y/h)+reach*.32, y+1, mid(y/h)+reach*.77, tip+4, mid(y/h)+reach, tip+6);
        ctx.stroke();
        for (let b = 0; b < 3; b++) {
          const branch = .27 + b * .2;
          const bx = mid(y/h) + reach * branch, by = y + (tip-y)*branch;
          ctx.lineWidth = .57;
          ctx.strokeStyle = 'rgba(173,147,96,.24)';
          ctx.beginPath(); ctx.moveTo(bx, by);
          ctx.quadraticCurveTo(bx+reach*.08, by-3, bx+reach*.13, by-6-rand()*4); ctx.stroke();
        }
      }
    }
    // Irregular spots where the lamina has thinned, rotted or fallen away.
    const lesions = 5 + Math.floor(rand() * 16);
    for (let k = 0; k < lesions; k++) {
      const x = (rand() < .5 ? rand() * .29 : .71 + rand() * .29) * w;
      const y = rand() * h, size = 1.1 + rand() * 5;
      const shape = new Path2D();
      for (let l = 0; l < 9; l++) {
        const angle = l * TAU / 9, radius = size * (.64 + rand() * .58);
        const dx = Math.cos(angle) * radius, dy = Math.sin(angle) * radius * 1.44;
        if (!l) shape.moveTo(x+dx, y+dy); else shape.lineTo(x+dx, y+dy);
      }
      shape.closePath();
      ctx.strokeStyle = 'rgba(64,43,26,.7)';
      ctx.lineWidth = 1.2; ctx.stroke(shape);
      ctx.fillStyle = 'rgba(48,37,24,.54)';
      if (rand() < .34) {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = 'rgba(0,0,0,1)';
      }
      ctx.fill(shape);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function addLeaf(batch, shadows, rand, x, z, crowded, layer, surface=terrainY) {
  const length = (.087 + Math.pow(rand(), 1.25) * .255) * (crowded ? 1 : .83);
  const width = length * (.12 + rand() * .18);
  const angle = rand() * TAU;
  const fx = Math.sin(angle), fz = Math.cos(angle), rx = fz, rz = -fx;
  const y = surface(x,z), dx = (surface(x+.08,z)-y)/.08, dz = (surface(x,z+.08)-y)/.08;
  const lift = .012 + layer * .0045;
  const blade = .39 + rand() * .45, bend = (rand()-.5) * length * .19;
  const twist = (rand()-.5) * .75, curl = width * (.09 + rand()*.48);
  const tip = length * Math.pow(rand(), 3) * .23;
  const fade = .68 + rand() * .51;
  const tile = Math.floor(rand()*8);
  const col = tile % 4, row = Math.floor(tile/4);
  const first = batch.position.length/3, torn = rand() < .30, tear = 1 + Math.floor(rand()*4);
  const acrossBlade = width > .047 ? [-1,-.49,0,.54,1] : [-1,0,1];
  const columns = acrossBlade.length, profile=rand(), warp=(rand()-.5)*.25;
  const fragment=(tile===1||tile===6)&&profile<.78;
  for (let i = 0; i <= 6; i++) {
    const t = i / 6, membrane=fragment?.16+profile*.15+t*(.60+profile*.13):t;
    const skew=membrane+warp*Math.sin(membrane*Math.PI);
    const bell = Math.pow(Math.max(0,Math.sin(Math.PI*skew)),blade) * (.94+profile*.25-t*.17) + .011;
    for (const j of acrossBlade) {
      const cut = torn && i === tear && j < -.8 ? .53 : .90 + rand() * .14;
      const across = width * bell * j * cut;
      const off = Math.sin(t * Math.PI) * bend + across;
      const rip=fragment ? j*(.055+.056*Math.cos(i*2.83+j)) : .018*j*bell*warp;
      const along=(membrane-.48+rip)*length;
      const ox = fx*along + rx*off, oz = fz*along + rz*off;
      const folded = Math.pow(Math.abs(j),1.5)*curl*bell + j*twist*width*(t-.5)
        + Math.abs(j)*bell*width*.065*Math.cos(t*10+profile*5);
      batch.position.push(x+ox, y+lift*(fragment?.48:1)+dx*ox+dz*oz+folded+tip*(t**5), z+oz);
      const value = fade * (j === 0 ? .88 : 1) * (.92+t*.13) * (fragment?.74:1);
      batch.color.push(value, value * .99, value * .97);
      batch.uv.push((col+.008+(j+1)*.492)/4, 1-(row+.008+(1-membrane)*.984)/2);
    }
  }
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < columns-1; j++) {
      const a = first+i*columns+j;
      batch.index.push(a, a+columns, a+1, a+1, a+columns, a+columns+1);
    }
  }
  addCoarseGrid(batch.far,first,columns,[0,2,4,6],[0,(columns-1)/2,columns-1],true);
  if (shadows && length>.18 && layer<2) addShadow(shadows,x,z,length*.56,width*1.20,Math.atan2(fz,fx),.31);
}

export function buildFloatingLeaves(scene,floor){
  const rand=generator(16370),group=new THREE.Group(),leaves=[];
  const material=floor.getObjectByName('Curled leaf litter').material.clone();
  material.roughness=.39;material.color.setHex(0xc1c7be);
  group.name='Leaves caught in the slow water';scene.add(group);
  for(let i=0;i<17;i++){
    const quietLeft=i<9, x=(quietLeft?-4.71:7.21)+(rand()-.5)*4.15;
    const z=(quietLeft?-101.5:-102.4)+(rand()-.5)*3.0;
    const b=newBatch();addLeaf(b,null,rand,0,0,false,0,()=>-.008);
    makeMesh(b,material,group,'Floating leaf');
    leaves.push({mesh:group.children.at(-1),x,z,phase:rand()*TAU,sign:quietLeft?-1:1,tempo:.10+rand()*.14});
  }
  return (t,s)=>{
    group.visible=s>76;if(!group.visible)return;
    for(const {mesh,x,z,phase,sign,tempo} of leaves){
      const a=phase+sign*t*tempo,px=x+.56*Math.cos(a)+.11*Math.cos(a*2.7),pz=z+.29*Math.sin(a);
      mesh.visible=terrainY(px,pz)<-.515;
      mesh.position.set(px,-.473+.009*Math.sin(t*2.6+phase)+.005*Math.sin(t*3.9+x),pz);
      mesh.rotation.set(.038*Math.sin(t*2.6+phase),.40*a+.14*Math.sin(a*2.8),.035*Math.cos(t*3.1+phase));
    }
  };
}

function layLeaves(sectorAt, rand, start, end) {
  for (let i = 0; i < (end-start) * 13.8; i++) {
    const s = start + rand()*(end-start), w = trailWidth(s), side = rand()<.5 ? -1 : 1;
    const drift = noise2(s*.25+side*9.7,5.81);
    const shoulder = w*(.38 + rand()*1.48) + (drift-.5)*1.56;
    const cx = pathX(s)+side*shoulder, cz = -s;
    const pocket = .47 + noise2(cx*.83,cz*.65) * 1.02;
    const count = 3 + Math.floor(Math.pow(rand(),1.28) * 9 * pocket);
    for (let j = 0; j < count; j++) {
      const x = cx + (rand()+rand()-1)*.42, z = cz + (rand()+rand()-1)*.60;
      const {litter,shadows}=sectorAt(-z);
      addLeaf(litter,shadows,rand,x,z,true,j%4);
    }
  }
  for (let i = 0; i < (end-start)*3.2; i++) {
    const s = start+rand()*(end-start);
    const {litter,shadows}=sectorAt(s);
    addLeaf(litter,shadows,rand,pathX(s)+(rand()*2-1)*trailWidth(s)*.88,-s,false,0);
  }
}

function addShadow(batch, x, z, halfLength, halfWidth, angle, alpha) {
  const y = terrainY(x,z), dx = (terrainY(x+.08,z)-y)/.08, dz = (terrainY(x,z+.08)-y)/.08;
  const start = batch.position.length/3, cs=Math.cos(angle), sn=Math.sin(angle);
  batch.position.push(x,y+.006,z); batch.color.push(.014,.012,.007,alpha);
  for (let i=0; i<9; i++) {
    const a=i*TAU/9, u=Math.cos(a)*halfLength, v=Math.sin(a)*halfWidth;
    const ox=u*cs-v*sn, oz=u*sn+v*cs;
    batch.position.push(x+ox,y+.006+ox*dx+oz*dz,z+oz);
    batch.color.push(.014,.012,.007,0);
    batch.index.push(start,start+1+(i+1)%9,start+1+i);
  }
}

const stoneColors = [[94,91,78],[76,78,66],[111,103,86],[86,79,70],[93,96,90],[105,99,84]].map(linear);
function addStone(batch, shadows, rand, x, z, large) {
  const length = large ? .12 + Math.pow(rand(),2.4)*.44 : .016 + rand()*.082;
  const w = length * (.44 + rand()*.48), height = length * (.19 + rand()*.40);
  const yaw = rand()*TAU, cs=Math.cos(yaw), sn=Math.sin(yaw);
  const count = large ? 14+Math.floor(rand()*6) : 8+Math.floor(rand()*4), first = batch.position.length/3;
  const shade = stoneColors[Math.floor(rand()*stoneColors.length)], value = .76+rand()*.52;
  const y = terrainY(x,z), dx = (terrainY(x+.11,z)-y)/.11, dz = (terrainY(x,z+.11)-y)/.11;
  const p1=rand()*TAU,p2=rand()*TAU,p3=rand()*TAU, burial=.22+rand()*.40;
  const shape = Array.from({length:count}, (_,i) => {
    const a=TAU*(i+(rand()-.5)*.18)/count;
    const lobe=1+.12*Math.cos(a*2+p1)+.08*Math.sin(a*3+p2)+.036*Math.cos(a*5+p3);
    return [a,lobe,.5+.5*Math.sin(a+p3)+.17*Math.cos(a*4+p1)];
  });
  const rings = large ? [[.71,-.1],[.96,.13],[1,.32],[.94,.55],[.80,.72],[.58,.88],[.33,.965],[.14,.993]]
    : [[.77,-.1],[1,.28],[.87,.62],[.53,.88],[.20,.987]];
  const offsetX=(rand()-.5)*.31, offsetZ=(rand()-.5)*.22;
  for (const [spread,level] of rings) {
    for (const [angle,r,rough] of shape) {
      const u = (Math.cos(angle)*spread*r+offsetX*level)*length*.5;
      const v = (Math.sin(angle)*spread*r+offsetZ*level)*w*.5;
      const ox=u*cs-v*sn, oz=u*sn+v*cs;
      const h = (level-burial + (rough-.5)*spread*.19) * height;
      batch.position.push(x+ox,y+ox*dx+oz*dz+h,z+oz);
      const ao = value * (.57+.48*level) * (.94+rough*.12);
      const ochre = .21*Math.max(0, (.62+burial*.35-level));
      batch.color.push((shade.r+ochre*.16)*ao,(shade.g+ochre*.07)*ao,shade.b*ao);
    }
  }
  const top = batch.position.length/3;
  const tx=length*offsetX*.5*cs-w*offsetZ*.5*sn, tz=length*offsetX*.5*sn+w*offsetZ*.5*cs;
  batch.position.push(x+tx, y+dx*tx+dz*tz+height*(1-burial), z+tz);
  batch.color.push(shade.r*value,shade.g*value,shade.b*value);
  for (let j=0;j<count;j++) {
    const next=(j+1)%count;
    for (let r=0;r<rings.length-1;r++) {
      const a=first+r*count+j, b=first+r*count+next;
      batch.index.push(a,a+count,b,b,a+count,b+count);
    }
    batch.index.push(first+count*(rings.length-1)+j,top,first+count*(rings.length-1)+next);
  }
  const around=sampleSteps(count,large?7:5,true);
  addCoarseGrid(batch.far,first,count,large?[0,2,5,7]:[0,2,4],around,true);
  const lastRing=first+(rings.length-1)*count;
  for(let i=1;i<around.length;i++) batch.far.push(lastRing+around[i-1],top,lastRing+around[i]);
  if (length > .09) addShadow(shadows,x,z,length*.65,w*.69,yaw,.35);
}

const barkColors = [[78,64,45],[75,63,48],[70,62,48],[86,72,51],[76,69,52]].map(linear);
function addWood(batch, rand, points, rootRadius, twig, baseColor) {
  const rings = points.length, sides = twig ? 5 : 15, start = batch.position.length/3;
  const grain = Array.from({length:sides}, () => .78 + rand()*.33);
  const signature=Math.sin(points[0][0]*1.3+points[0][2]*2.65);
  let travelled=0;
  for (let k=0;k<rings;k++) {
    const p=points[k], before=points[Math.max(0,k-1)], after=points[Math.min(rings-1,k+1)];
    if (k) travelled+=Math.hypot(p[0]-before[0],p[1]-before[1],p[2]-before[2]);
    let tx=after[0]-before[0], ty=after[1]-before[1], tz=after[2]-before[2];
    const tl=Math.hypot(tx,ty,tz)||1; tx/=tl; ty/=tl; tz/=tl;
    const h=Math.hypot(tx,tz)||1, sx=tz/h, sz=-tx/h;
    const ux=ty*sz, uy=h, uz=-ty*sx;
    const t=k/(rings-1);
    const radius=rootRadius*(.15 + .90*((1-t)**.63));
    const knuckle=Math.exp(-Math.pow((t-(.37+signature*.16))/.082,2))
      + Math.exp(-Math.pow((t-(.71+signature*.08))/.054,2))*.67;
    const knot=1+.19*knuckle+.045*Math.sin(t*17+signature*3);
    for (let i=0;i<sides;i++) {
      const a=TAU*i/sides + (twig ? 0 : Math.sin(t*5+signature)*.18);
      const rib=twig?1:1+.077*Math.sin(a*6+t*3+signature)+.056*Math.cos(a*3-t*4);
      const c=Math.cos(a)*radius*grain[i]*knot*rib, sn=Math.sin(a)*radius*grain[i]*knot*rib;
      batch.position.push(p[0]+sx*c+ux*sn, p[1]+uy*sn, p[2]+sz*c+uz*sn);
      const ao=(.53+.47*(.5+.5*Math.sin(a))) * grain[i] * (.91+rand()*.12);
      batch.color.push(baseColor.r*ao,baseColor.g*ao,baseColor.b*ao);
      batch.uv.push(i/sides, travelled/Math.max(rootRadius,.012));
    }
  }
  for (let k=0;k<rings-1;k++) {
    for (let i=0;i<sides;i++) {
      const a=start+k*sides+i, b=start+k*sides+(i+1)%sides;
      batch.index.push(a,b,a+sides,b,b+sides,a+sides);
    }
  }
  addCoarseGrid(batch.far,start,sides,sampleSteps(rings-1,Math.ceil((rings-1)/3)),
    sampleSteps(sides,twig?3:6,true));
}

function placeWood(batch, shadows, rand, s, twig) {
  const w=trailWidth(s), side=rand()<.5?-1:1;
  const x=pathX(s)+side*(twig ? (.37+rand()*2.4)*w : w+1.25+rand()*2.4), z=-s;
  const length=twig ? .12+Math.pow(rand(),2.0)*.76 : 1.6+rand()*2.85;
  const angle=twig ? rand()*TAU : (side>0?Math.PI:0)+(rand()-.5)*1.7;
  const fx=Math.cos(angle), fz=Math.sin(angle), px=-fz,pz=fx;
  const seed=rand()*TAU, bend=(rand()-.5)*(twig?.47:.53);
  const radius=twig ? .004+Math.pow(rand(),2)*.012 : .033+Math.pow(rand(),1.5)*.092;
  const count=twig?6:29, points=[];
  for (let n=0;n<count;n++) {
    const t=n/(count-1);
    const drift=length*(Math.sin(t*Math.PI)*bend +
      Math.sin(t*TAU*(twig?1.1:1.65)+seed)*Math.sin(t*Math.PI)*(twig?.034:.075));
    const xx=x+fx*length*t+drift*px, zz=z+fz*length*t+drift*pz;
    const localRadius=radius*(.15+.90*Math.pow(1-t,.63));
    const crest=Math.max(0,Math.min(1,.57+.57*Math.sin(t*TAU*1.7+seed)
      +.27*Math.cos(t*TAU*3.15+seed*.61)));
    const envelope=Math.pow(Math.max(0,Math.sin(Math.PI*t)),.66);
    const opening=twig ? radius*(.60+.32*Math.sin(t*7+seed))
      : -.012 - localRadius*(1.53-1.11*crest*envelope);
    points.push([xx,terrainY(xx,zz)+opening,zz]);
    if (!twig && crest*envelope>.61 && n%2===0) {
      addShadow(shadows,xx,zz,length/(count-1)*1.55,localRadius*1.47,angle,.19);
    }
  }
  const color=barkColors[Math.floor(rand()*barkColors.length)];
  addWood(batch,rand,points,radius,twig,color);
  const branches=twig ? (rand()<.59?1+Math.floor(rand()*2):0) : (rand()<.68?1:0);
  for (let branch=0;branch<branches;branch++) {
    const i=Math.floor(count*(.30+rand()*.4)), parent=points[i], sign=rand()<.5?-1:1;
    const a=angle+sign*(.44+rand()*.96), span=length*(.12+rand()*.29), fork=[];
    const sideRadius=radius*(twig?.30:.41);
    for (let k=0;k<7;k++) {
      const t=k/6, offset=span*.13*Math.sin(Math.PI*t)*sign;
      const xx=parent[0]+Math.cos(a)*t*span+px*offset;
      const zz=parent[2]+Math.sin(a)*t*span+pz*offset;
      const localRadius=sideRadius*(.15+.90*Math.pow(1-t,.63));
      const opening=Math.exp(-Math.pow((t-.43)/.25,2));
      const burial=twig ? radius*.35 : -.014-localRadius*(1.62-.99*opening);
      const yy=k===0?parent[1]:terrainY(xx,zz)+burial;
      fork.push([xx,yy,zz]);
    }
    addWood(batch,rand,fork,sideRadius,twig,color);
  }
}

// Sand grains on the stones and fibrous streaks along the dead wood stay in
// object space as the observer moves and share the material's normal lighting.
function detailMaterial(wood) {
  const material = new THREE.MeshStandardMaterial({
    vertexColors:true, roughness:wood?.84:.70, metalness:0
  });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>',
      '#include <common>\nvarying vec3 vFloorP;' + (wood?'varying vec2 vGrain;':''))
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvFloorP = position;'+(wood?'vGrain=uv;':''));
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>',
      '#include <common>\nvarying vec3 vFloorP;\n' + (wood?'varying vec2 vGrain;\n':'') +
      'float gdHash(vec3 p){p=fract(p*vec3(.1031,.1137,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}\n' +
      'float gdNoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(gdHash(i),gdHash(i+vec3(1,0,0)),f.x),mix(gdHash(i+vec3(0,1,0)),gdHash(i+vec3(1,1,0)),f.x),f.y),mix(mix(gdHash(i+vec3(0,0,1)),gdHash(i+vec3(1,0,1)),f.x),mix(gdHash(i+vec3(0,1,1)),gdHash(i+vec3(1)),f.x),f.y),f.z);}')
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (wood
        ? 'float bend=gdNoise(vec3(vGrain.x*5.,vGrain.y*.11,4.)); float fib=gdNoise(vec3(vGrain.x*61.+2.7*bend,vGrain.y*.52,7.)); float ridge=gdNoise(vec3(vGrain.x*18.+bend,vGrain.y*.22,2.)); float crack=smoothstep(.64,.84,fib)*smoothstep(.43,.73,ridge); float scar=smoothstep(.73,.88,ridge)*(.43+.57*fib); diffuseColor.rgb*=.62+.45*fib+.31*ridge-.32*crack+.13*gdNoise(vFloorP*139.); diffuseColor.rgb+=vec3(.054,.038,.024)*scar;'
        : 'float band=gdNoise(vFloorP*vec3(19.,43.,21.)); float grain=gdNoise(vFloorP*43.)*.58+gdNoise(vFloorP*131.)*.30+gdNoise(vFloorP*263.)*.12; diffuseColor.rgb*=.59+grain*.74+band*.22; float feldspar=smoothstep(.66,.82,gdNoise(vFloorP*91.)*.61+gdNoise(vFloorP*29.+4.)*.39); diffuseColor.rgb+=vec3(.058,.052,.041)*feldspar; diffuseColor.rgb+=vec3(.023,.020,.015)*smoothstep(.74,.86,band);'));
  };
  material.customProgramCacheKey = () => wood ? 'litter-wood' : 'trail-lithic';
  return material;
}

export function buildFloorDetail(scene) {
  const group = new THREE.Group();
  group.name = 'Forest floor';
  const leaves = new THREE.MeshStandardMaterial({
    map:litterTexture(), vertexColors:true, side:THREE.DoubleSide, alphaTest:.45,
    roughness:.82, metalness:0
  });
  const wood = detailMaterial(true), stone = detailMaterial(false);
  const shade = new THREE.MeshBasicMaterial({
    vertexColors:true, transparent:true, depthWrite:false, polygonOffset:true,
    polygonOffsetFactor:-1, polygonOffsetUnits:-1
  });
  const rand = generator(0x4e75a9);
  for (let slice=0;slice<4;slice++) {
    const start=-5+slice*26, end=start+26;
    const sectors=Array.from({length:3},()=>({litter:newBatch(),lithic:newBatch(),branches:newBatch(),shadows:newBatch()}));
    const sectorAt=s=>sectors[THREE.MathUtils.clamp(Math.floor((s-start)*3/26),0,2)];
    layLeaves(sectorAt,rand,start,end);
    for (let i=0;i<204;i++) {
      const s=start+rand()*(end-start), w=trailWidth(s), side=rand()<.5?-1:1;
      const large=rand()<.105;
      const offset=large ? w*(.79+rand()*1.92) : rand()*w*2.45;
      const x=pathX(s)+side*offset;
      const {lithic,shadows}=sectorAt(s);
      addStone(lithic,shadows,rand,x,-s,large);
      if (rand()<.21) {
        for (let j=0;j<3;j++) addStone(lithic,shadows,rand,x+(rand()-.5)*.33,-s+(rand()-.5)*.49,false);
      }
    }
    for (const [n,twig] of [[48,true],[10,false]]) for(let i=0;i<n;i++){
      const s=start+rand()*(end-start),{branches,shadows}=sectorAt(s);
      placeWood(branches,shadows,rand,s,twig);
    }
    for (const {litter,lithic,branches,shadows} of sectors) {
      makeMesh(litter,leaves,group,'Curled leaf litter');
      makeMesh(lithic,stone,group,'Embedded stones');
      makeMesh(branches,wood,group,'Root flares and fallen branches');
      makeMesh(shadows,shade,group,'Ground contact',true);
    }
  }
  scene.add(group);
  return group;
}
