import * as THREE from 'three';

// The same waterline feeds the cliff mesh, rock placement and moving surf.
export function shore(z) {
  return -227 - 41 * Math.sin(z * .0063 + 2.2) - 33 * Math.cos(z * .0141)
    - 12 * Math.sin(z * .0355 - .2) + 5 * Math.sin(z * .125) + 2.3 * Math.cos(z * .225 + 2);
}

// Shear the coastline into the 5500 K primary's light space. Each texel records
// the height of the first blocker on a ray from the sea toward the star.
const W = 1280, H = 2560, scale = .8;
const cache = new WeakMap();
const fallback = {};
function texture(data, width, height) {
  const map = new THREE.DataTexture(data, width, height, THREE.RedFormat, THREE.FloatType);
  map.minFilter = map.magFilter = THREE.NearestFilter;
  map.needsUpdate = true;
  return map;
}
export function createTideUniforms(ctx) {
  const key = ctx || fallback;
  if (!cache.has(key)) {
    const heights = new Float32Array(W * H);
    const coastline = Float32Array.from({length:4096}, (_,i)=>shore(i * 2 - 5500));
    cache.set(key, {
      uSlope: {value:new THREE.Vector2(Infinity,Infinity)},
      uEscarpment: {value:texture(heights, W, H)},
      uLittoral: {value:texture(coastline, 4096, 1)}
    });
  }
  return cache.get(key);
}

export function bakeLight(uniforms, positions, faces, trees, sun) {
  // Film can change the site and light direction. Cache by the exact
  // projection, so seeking from a different site always rebuilds its map.
  const dx=sun.x/Math.max(.045,sun.y), dz=sun.z/Math.max(.045,sun.y);
  const slope=uniforms.uSlope.value;
  if(slope.x===dx && slope.y===dz)return;
  slope.set(dx,dz);
  const map = uniforms.uEscarpment.value, data = map.image.data;
  data.fill(-32);
  const projected = new Float32Array(positions.length);
  const U = (x,y)=>(x - dx * y + 1280) * scale - .5;
  const V = (z,y)=>(z - dz * y + 2400) * scale - .5;
  for (let i=0; i<positions.length; i+=3) {
    const h = positions[i+1];
    projected[i]=U(positions[i], h);
    projected[i+2]=V(positions[i+2], h);
  }
  for (let i=0; i<faces.length; i+=3) {
    const a=faces[i]*3, b=faces[i+1]*3, c=faces[i+2]*3;
    const ax=projected[a], ay=projected[a+2], bx=projected[b], by=projected[b+2];
    const cx=projected[c], cy=projected[c+2];
    const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))), x1=Math.min(W-1,Math.floor(Math.max(ax,bx,cx)));
    const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))), y1=Math.min(H-1,Math.floor(Math.max(ay,by,cy)));
    if(x1<x0 || y1<y0) continue;
    const det=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
    if(Math.abs(det)<1e-6) continue;
    const ha=positions[a+1], hb=positions[b+1]-ha, hc=positions[c+1]-ha;
    for(let y=y0;y<=y1;y++) for(let x=x0;x<=x1;x++){
      const u=((x-ax)*(cy-ay)-(y-ay)*(cx-ax))/det;
      const v=((y-ay)*(bx-ax)-(x-ax)*(by-ay))/det;
      if(u>=0 && v>=0 && u+v<=1) {
        const k=y*W+x;
        data[k]=Math.max(data[k],ha+hb*u+hc*v);
      }
    }
  }
  // The lower and upper canopy lobes cast independently. A rounded depth
  // profile keeps their contact shadows softer than the edges of the cliffs.
  for (const tree of trees) {
    const {x,y,z,h,w}=tree;
    for (let l=0;l<2;l++) {
      const height=y+h*(.49+l*.31), u=U(x,height), v=V(z,height);
      const radius=Math.max(1,w*scale*(l===0?.88:.73));
      if(u+radius<0 || u-radius>W || v+radius<0 || v-radius>H) continue;
      for (let j=Math.max(0,Math.ceil(v-radius));j<Math.min(H,v+radius);j++) {
        for (let i=Math.max(0,Math.ceil(u-radius));i<Math.min(W,u+radius);i++) {
          const d=((i-u)**2+(j-v)**2)/(radius*radius);
          if(d>1) continue;
          data[j*W+i]=Math.max(data[j*W+i],height+h*(1-d)*.126);
        }
      }
    }
  }
  map.needsUpdate=true;
}

export const tideGLSL = /* glsl */ `
uniform vec2 uSlope;
uniform sampler2D uEscarpment;
uniform sampler2D uLittoral;
float coastalBlocker(vec2 uv, float h) {
  return smoothstep(.37, 2.1, texture2D(uEscarpment,uv).r-h);
}
float coastalShadow(vec3 p) {
  vec2 xy=(p.xz - p.y*uSlope + vec2(1280.,2400.))*.8;
  vec2 tsize=vec2(1280.,2560.);
  vec2 border=min(xy,tsize-xy);
  float fade=smoothstep(0.,90.,min(border.x,border.y));
  if(fade<=0.) return 1.;
  vec2 base=floor(xy-.5)+.5, f=xy-base;
  float a=coastalBlocker(base/tsize,p.y);
  float b=coastalBlocker((base+vec2(1.,0.))/tsize,p.y);
  float c=coastalBlocker((base+vec2(0.,1.))/tsize,p.y);
  float d=coastalBlocker((base+vec2(1.))/tsize,p.y);
  return 1.-fade*mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
vec2 tide(vec2 worldXZ) {
  float z=(worldXZ.y+5500.)*.5;
  float shoreA=texture2D(uLittoral,vec2((floor(z)+.5)/4096.,.5)).r;
  float shoreB=texture2D(uLittoral,vec2((floor(z)+1.5)/4096.,.5)).r;
  float d=worldXZ.x-mix(shoreA,shoreB,fract(z));
  float signedDistance=d*inversesqrt(1.+.25*(shoreB-shoreA)*(shoreB-shoreA));
  return vec2(mix(signedDistance,1e5,smoothstep(1650.,2200.,abs(worldXZ.y+1300.))),
              coastalShadow(vec3(worldXZ.x,0.,worldXZ.y)));
}
`;
