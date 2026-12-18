import * as T from 'three';
import { curtainGLSL } from './front.js';

// World-locked toroidal height cache. Fill a few rows per frame until warm,
// then query new cells only when the camera crosses a grid line.
function rainHeights(game) {
  const side = 32, cell = 1.75;
  const data = new Float32Array(side * side * 2).fill(1e4);
  const texture = new T.DataTexture(data, side, side, T.RGFormat, T.FloatType);
  texture.name = 'Precipitation occluders';
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.needsUpdate = true;
  let cx = Infinity, cz = Infinity, warm = 0, startZ = 0;
  function sample(x, z) {
    const ax=(x+.5)*cell, az=(z+.5)*cell;
    const hit = game.physics.groundAt(ax, az);
    const i = ((z & 31) * side + (x & 31)) * 2;
    data[i] = Math.max(0, hit?.y ?? 0);
    const kind = game.city?.surfaceAt(ax,az);
    data[i+1] = kind==='road' || kind==='crosswalk' || kind==='bridge' || kind==='highway' ? 1 : 0;
  }
  function update() {
    const p = game.camera.position;
    const x = Math.floor(p.x / cell) - 16, z = Math.floor(p.z / cell) - 16;
    const dx = x - cx, dz = z - cz;
    if (Math.abs(dx) + Math.abs(dz) >= 12) {
      warm = 0;
      startZ = z;
      data.fill(1e4);
    } else if (warm === side && !dx && !dz) return;
    else {
      if (dx) for (let a = dx > 0 ? cx + side : x; a < (dx > 0 ? x + side : cx); a++)
        for (let b = z; b < z + side; b++) sample(a, b);
      if (dz) for (let b = dz > 0 ? cz + side : z; b < (dz > 0 ? z + side : cz); b++)
        for (let a = x; a < x + side; a++) sample(a, b);
    }
    cx = x;
    cz = z;
    // Start at the camera. Cover the whole 56 m square in 16 frames.
    for (let n = 0; n < 2 && warm < side; ++n, ++warm) {
      // Keep this sweep anchored even if the car is moving at first rain.
      const row = startZ + 16 + (warm & 1 ? -(warm + 1) / 2 : warm / 2);
      if (row >= z && row < z + side)
        for (let i = 0; i < side; i++) sample(x + i, row);
    }
    texture.needsUpdate = true;
  }
  return { texture, update };
}

const vertex = /* glsl */`
  attribute vec4 seed;
  uniform vec3 uSkyAmbient, uSunColor, cameraVelocity;
  uniform vec2 uWind, drift;
  uniform float uRain, seconds, uLattice;
  ${curtainGLSL}
  uniform sampler2D heights;
  uniform int projectorCount;
  uniform vec4 lens[4], cone[4], beam[4];
  vec3 headlights(vec3 p){
    vec3 scatter=vec3(0.);
    for(int i=0;i<4;i++){
      if(i>=projectorCount) break;
      vec3 d=p-lens[i].xyz;
      float d2=max(.01,dot(d,d));
      float f=max(0.,1.-d2*lens[i].w);
      vec3 dir=d*inversesqrt(d2);
      float gain=smoothstep(cone[i].w,beam[i].w,dot(dir,cone[i].xyz));
      float forward=max(0.,dot(dir,normalize(cameraPosition-p)));
      scatter+=beam[i].rgb*(gain*f*f*(.23+.77*pow(forward,5.))/(2.+d2));
    }
    return scatter;
  }
  varying vec2 coords;
  varying vec4 tint;
  varying float surface;
  float roof(vec2 xz) { return texture2D(heights,xz/56.).r; }
  void main() {
    coords=position.xy;
    surface=position.z;
    vec3 center, velocity=vec3(0.);
    float opacity, life;
    #ifdef SPLASH
      vec2 offset=mod(seed.xy*33.-cameraPosition.xz+16.5,33.)-16.5;
      center.xz=cameraPosition.xz+offset;
      float ground=roof(center.xz);
      center.y=ground+.018;
      life=fract(seed.z+seconds*(1.4+seed.w));
      float nearRoof=roof(center.xz+vec2(.8,.4));
      bool drip=nearRoof>ground+1.8 && nearRoof-ground<12.;
      if(drip && life<.53) center.y+=(nearRoof-ground)*(1.-life*life*3.56);
      opacity=(1.-smoothstep(9.,16.,length(offset)))*(.65+.35*seed.w)*uRain;
      if(surface>.5){
        if(drip) opacity=0.;
        opacity*=1.-smoothstep(.13,.8,life);
      }else if(!drip) opacity*=1.-smoothstep(.1,.47,life);
    #else
      float speed=9.+6.*seed.z;
      vec3 volume=vec3(51.,24.,51.);
      vec3 world=seed.xyz*volume+vec3(drift.x,-speed*seconds,drift.y);
      vec3 offset=mod(world-cameraPosition+volume*.5,volume)-volume*.5;
      center=cameraPosition+offset;
      velocity=vec3(uWind.x*.65,-speed,uWind.y*.65)-cameraVelocity;
      float above=center.y-roof(center.xz);
      opacity=smoothstep(.0,.27,above)*(1.-smoothstep(16.,25.,length(offset.xz)));
      opacity*=1.-smoothstep(8.,12.,abs(offset.y));
      opacity*=smoothstep(0.,.15,uRain-seed.w*.83);
    #endif
    opacity*=rainMask(center.x);
    vec4 view=viewMatrix*vec4(center,1.);
    float z=-view.z;
    if(opacity<.002 || z<.4 || z>36. || abs(view.x)>z*1.25+1. || abs(view.y)>z*.86+1.){
      gl_Position=vec4(2.,2.,2.,1.);
      tint=vec4(0.);
      return;
    }
    vec3 grid=psLightIrradiance(center,vec3(0.));
    vec3 illumination=grid*.83+headlights(center)*.54;
    vec3 glow=illumination/(1.+.105*illumination);
    vec3 light=uSkyAmbient*1.72+uSunColor*.23+vec3(.15,.17,.21)+glow;
    #ifdef SPLASH
      if(surface>.5){
        float radius=(.034+.146*life)*(.82+.42*seed.w);
        view.xyz+=mat3(viewMatrix)*vec3(position.x,0.,position.y)*radius;
        opacity*=.44*min(1.,4.8/z);
      }else{
        float scale=(.022+.035*seed.x)*(.48+life);
        // Fan drops away from the impact at a different angle for each seed.
        coords.x*=seed.x<.5?-1.:1.;
        coords.y+=coords.x*(seed.y-.5)*.81;
        view.x+=(seed.y-.5)*life*.16;
        view.y+=(.42+.28*seed.x)*life*(.49-life);
        view.xy+=vec2(position.x,position.y+.88)*scale;
        opacity*=.79*min(1.,7.2/z);
        if(drip && life<.53) {
          view.x-=position.x*scale*.82;
          view.y+=position.y*.052;
        }
      }
    #else
      vec3 local=mat3(viewMatrix)*velocity;
      vec2 projected=local.xy+local.z*view.xy/z;
      vec2 axis=normalize(projected+vec2(0.,1e-6));
      float width=max(.0025,z*.00104);
      float halfLen=clamp(length(projected)*(.008+.009*seed.x),.024,.31);
      view.xy+=axis*position.y*halfLen+vec2(-axis.y,axis.x)*position.x*width;
      opacity*=smoothstep(.82,2.38,z)*(.29+.39*seed.y)*min(1.,8.6/z);
    #endif
    tint=vec4(light,opacity);
    gl_Position=projectionMatrix*view;
  }
`;

const fragment = /* glsl */`
  varying vec2 coords;
  varying vec4 tint;
  varying float surface;
  void main() {
    #ifdef SPLASH
      // Three separate beads form the splash crown.
      float a=.92*exp(-25.*dot(coords,coords));
      vec2 q=coords-vec2(.59,-.41);
      a+=.72*exp(-45.*dot(q,q));
      q=coords-vec2(-.46,.25);
      a+=.5*exp(-19.*dot(q,q));
      if(surface>.5){
        float radius=length(coords);
        float width=clamp(fwidth(radius)*.65,.034,.2);
        float ring=1.-smoothstep(.0,width,abs(radius-.79));
        float echo=1.-smoothstep(.0,width,abs(radius-.46));
        float glints=.58+.38*cos(2.*atan(coords.y,coords.x)+.8);
        a=(ring+.38*echo)*glints*(.066/width);
      }
    #else
      float a=(1.-coords.x*coords.x)*(1.-smoothstep(.27,1.,abs(coords.y)));
    #endif
    gl_FragColor=vec4(tint.rgb,tint.a*a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function precipitation(game, uniforms, splash) {
  const count = splash ? 3600 : 24576;
  const geometry = new T.InstancedBufferGeometry();
  const vertices = [-1,-1,0, 1,-1,0, 1,1,0, -1,1,0], indices = [0, 1, 2, 2, 3, 0];
  // Keep the impact crown and its horizontal capillary waves in a single draw.
  if (splash) {
    vertices.push(-1,-1,1, 1,-1,1, 1,1,1, -1,1,1);
    indices.push(4, 5, 6, 6, 7, 4);
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  const seed = new Float32Array(count * 4), rng = game.rng(splash ? 'rain:splash' : 'rain:streak');
  for (let i = 0; i < seed.length; i++) seed[i] = rng();
  geometry.setAttribute('seed', new T.InstancedBufferAttribute(seed, 4));
  geometry.instanceCount = count;
  const grid = game.render.lights;
  const material = new T.ShaderMaterial({
    uniforms: { ...uniforms, ...grid?.uniforms },
    defines: splash ? { SPLASH: 1 } : {},
    transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, forceSinglePass: true,
    vertexShader: (grid?.glsl ?? 'vec3 psLightIrradiance(vec3 w,vec3 n){return vec3(0.);}') + vertex,
    fragmentShader: fragment,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = splash ? 'Splash crowns and runoff' : 'Rain streaks';
  mesh.frustumCulled = false;
  mesh.userData.shadow = 'none';
  mesh.visible = false;
  mesh.renderOrder = splash ? 1001 : 1002;
  game.scene.add(mesh);
  return mesh;
}

export function createRain(game) {
  const heights = rainHeights(game);
  const last = game.camera.position.clone(), velocity = new T.Vector3(), instant = new T.Vector3();
  const vectors = () => Array.from({ length: 4 }, () => new T.Vector4());
  const lens = vectors(), cone = vectors(), beam = vectors(), dir = new T.Vector3();
  const projectors = {
    streetMap: { value: heights.texture },
    lens: { value: lens }, cone: { value: cone }, beam: { value: beam }, projectorCount: { value: 0 },
  };
  const uniforms = {
    ...game.uniforms, ...projectors,
    heights: { value: heights.texture }, cameraVelocity: { value: velocity },
    drift: { value: new T.Vector2() }, seconds: { value: 0 },
  };
  const rain = precipitation(game, uniforms, false), splash = precipitation(game, uniforms, true);
  // Vehicle projectors are pooled at the scene root. Sample their final pose
  // after the fleet moves, sharing the same light data across both rain draws.
  game.onBeforeRender(() => {
    if (!rain.visible && uniforms.uNight.value < .01 && uniforms.uSeaFog.value < .01) {
      projectors.projectorCount.value = 0;
      return;
    }
    let n = 0;
    for (const lamp of game.scene.children) {
      if (!lamp.isSpotLight || !lamp.visible || !lamp.intensity) continue;
      const p = lamp.position, c = lamp.color, f = lamp.intensity;
      dir.subVectors(lamp.target.position, p).normalize();
      lens[n].set(p.x, p.y, p.z, lamp.distance ? 1 / (lamp.distance ** 2) : 0);
      cone[n].set(dir.x, dir.y, dir.z, Math.cos(lamp.angle));
      const inner = Math.max(cone[n].w + .0001, Math.cos(lamp.angle * (1 - lamp.penumbra)));
      beam[n].set(c.r * f, c.g * f, c.b * f, inner);
      if (++n === 4) break;
    }
    uniforms.projectorCount.value = n;
  });
  function quality() {
    const scale = { low: .35, medium: .68, high: 1, ultra: 1 }[game.render.quality];
    for (const obj of [rain, splash]) obj.geometry.instanceCount = Math.round(obj.geometry.attributes.seed.count * scale);
  }
  quality();
  game.events.on('quality:changed', quality);
  // A dry first draw clips every vertex, but still creates the VAOs, uploads
  // the instance buffers and finishes any deferred driver shader work.
  let first = true;
  function update(dt) {
    const wet = uniforms.uRain.value > .001;
    splash.visible = rain.visible = first || wet;
    first = false;
    if (wet || uniforms.uSteam.value > .001) heights.update();
    if (wet) {
      uniforms.seconds.value += dt;
      uniforms.drift.value.addScaledVector(uniforms.uWind.value, dt * .65);
      instant.subVectors(game.camera.position, last).divideScalar(Math.max(.001, dt)).clampLength(0, 44);
      velocity.lerp(instant, 1 - Math.exp(-dt * 8));
    }
    last.copy(game.camera.position);
  }
  return { update, projectors };
}