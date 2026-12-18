import * as T from 'three';
import { target } from './atmosphere.js';
import { field, emitters, diffuse } from './media.js';

// The composer supplies linear scene radiance after temporal resolve and
// before bloom. Add in-scattered light here, once for every material type.
const composite = /* glsl */`
  uniform sampler2D source, media, depthMap, soft, wide;
  uniform vec2 planes, focal;
  uniform vec3 cameraY,eye;
  uniform bool pierVisible;
  uniform mat3 viewToWorld;
  uniform highp sampler3D vapour;
  uniform float uTime, heat, eyeY, uRain, uNight, uSeaFog;
  // The water is a continuous plane even where a fixed-point depth
  // buffer quantises a distant sea surface into metre-wide terraces.
  // Use depth for visibility only. Wave coordinates and pier projection
  // use an analytical ray hit evaluated at the actual output pixel.
  vec4 pierReflection(vec2 screen){
    vec3 dir=vec3((screen*2.-1.)/focal,-1.);
    vec3 ray=viewToWorld*normalize(dir);
    if(ray.y>=-.00005 || eye.y<.25)return vec4(0.);
    vec2 delta=vec2(7150.,3890.)-eye.xz;
    float range=length(delta);
    vec2 n=delta/max(.1,range);
    float facing=dot(n,ray.xz);
    if(facing<.6)return vec4(0.);
    float t=range/facing;
    vec3 port=eye+ray*t;
    float width=length(port.xz-vec2(7150.,3890.));
    if(width>655. || port.y>1. || port.y< -775.)return vec4(0.);
    float z=texture2D(depthMap,screen).r;
    if(z>=.9999999)return vec4(0.);
    float observed=planes.x*planes.y*length(dir)/(planes.y-z*(planes.y-planes.x));
    float waterDepth=-eye.y/ray.y;
    vec2 p=eye.xz+ray.xz*waterDepth;
    float diff=abs(eye.y+ray.y*observed);
    float shore=smoothstep(1200.,1295.,p.x)*(1.-smoothstep(1.4,5.3,diff));
    if(shore<=.0)return vec4(0.);
    vec2 side=vec2(n.y,-n.x);
    vec2 water=vec2(dot(p,side),dot(p,n));
    vec4 swell=textureLod(vapour,vec3(water*vec2(.00052,.0017),uTime*.033),0.);
    vec4 wave=textureLod(vapour,vec3(water*vec2(.0019,.0039),uTime*.064),0.);
    // Projected distance covered by a single pixel in the longitudinal
    // direction. Roll off waves smaller than this footprint at grazing angles.
    vec2 texel=1./vec2(textureSize(source,0));
    float footprint=2.*texel.y*waterDepth/max(.001,-focal.y*ray.y);
    float detail=1.-smoothstep(4.,29.,footprint);
    float farBank=1.-smoothstep(18.,74.,footprint);
    vec2 slope=(swell.rb-.5)*farBank+(wave.ga-.5)*detail*.59;
    float crest=cos(water.y*.449+.87*uTime+6.*swell.g+.048*water.x);
    slope.y+=.092*crest*detail;
    vec2 ripple=slope*mix(vec2(39.,29.),vec2(103.,74.),smoothstep(8.,640.1,-port.y));
    vec3 bounce=vec3(port.x,abs(port.y+ripple.y),port.z);
    bounce.xz+=side*ripple.x;
    vec3 v=(bounce-eye)*viewToWorld;
    vec2 uv=.5-.5*focal*v.xy/v.z;
    if(any(greaterThan(abs(uv-.5),vec2(.498))))return vec4(0.);
    vec2 spread=vec2(1.25,2.34)*texel*(1.+min(1.5,footprint*.16));
    vec3 colour=texture2D(source,uv).rgb*.30;
    colour+=.22*(texture2D(source,uv+spread).rgb+texture2D(source,uv-spread).rgb);
    spread*=vec2(-1.8,1.68);
    colour+=.13*(texture2D(source,uv+spread).rgb+texture2D(source,uv-spread).rgb);
    float mask=shore*(1.-smoothstep(452.,649.,width))*(1.-smoothstep(365.,775.,-port.y));
    float rippleLight=mix(.68,.78+.22*crest,detail)*(.15+.42*swell.g+.20*wave.g);
    float a=mask*rippleLight*mix(.29,1.,farBank);
    return vec4(colour*vec3(.82,.91,1.)*a,a);
  }
  void main(){
    vec2 pos=uv0;
    if(heat>.001){
      float Z=texture2D(depthMap,uv0).r;
      float depth=planes.x*planes.y/(planes.y-Z*(planes.y-planes.x));
      vec3 dir=vec3((uv0*2.-1.)/focal,-1.);
      float h=eyeY+dot(dir,cameraY)*depth;
      float band=smoothstep(24.,85.,depth)*(1.-smoothstep(140.,270.,depth));
      float strength=heat*band*smoothstep(.9,1.62,h)*(1.-smoothstep(2.4,5.,h));
      float ripple=sin(uv0.y*570.+uTime*5.+sin(uv0.x*54.-uTime*1.8)*2.);
      pos.y+=ripple*.00057*strength;
    }
    vec4 scatter=texture2D(media,pos);
    vec3 water=texture2D(source,pos).rgb;
    vec3 L=water*(1.-scatter.a)+scatter.rgb;
    if(pierVisible){
      // The source already includes the terminal's aerial perspective.
      // Reflect it onto the resolved shelf instead of fogging it twice.
      vec4 mirror=pierReflection(pos);
      L=L*(1.-mirror.a)+mirror.rgb;
    }
    if(uNight>.01){
      vec3 nearLight=texture2D(soft,pos).rgb;
      vec3 broad=texture2D(wide,pos).rgb;
      float moisture=uRain+uSeaFog;
      vec3 halo=nearLight*(.071+.21*moisture)+broad*(.058+.284*moisture);
      L+=uNight*halo/(1.+.58*halo);
    }
    gl_FragColor=vec4(L,1.);
  }
`;

export function addOptics(game, pass, sky) {
  if (!game.render.composer?.addPass) return;
  const scattering = target(1, 1), image = target(1, 1);
  const bright = target(1, 1), tmp = target(1, 1), tmpWide = target(1, 1), wide = target(1, 1);
  const u = {
    ...sky,
    source: { value: sky.skyView.value }, depthMap: { value: sky.skyView.value },
    media: { value: scattering.texture }, soft: { value: bright.texture }, wide: { value: wide.texture },
    emission: { value: bright.texture }, axis: { value: new T.Vector2() }, pixel: { value: new T.Vector2() },
    disc: { value: new T.Vector2() }, aspect: { value: new T.Vector2(1,1) },
    planes: { value: new T.Vector2(.15,14000) }, focal: { value: new T.Vector2(1,1) },
    eye: { value: game.camera.position }, viewToWorld: { value: new T.Matrix3() },
    cameraY: { value: new T.Vector3() }, eyeY: { value: 0 }, pierVisible: { value:false },
    gaps: { value: Array.from({length:8},()=>new T.Vector4()) }, gapCount: { value: 0 },
    apertureAxis: { value: new T.Vector3(0, -.349, .937) }, aperturePower: { value: 0 },
    glare: { value: 0 }, heat: { value: 0 }, marineLayer: { value: 0 },
  };
  const radiance = pass('Marine scattering', u, field);
  const gather = pass('Humid emitters', u, emitters);
  const blur = pass('Humid diffusion', u, diffuse);
  const combine = pass('Atmospheric optics', u, composite);
  function spread(src, horizontal, dest, scale) {
    u.emission.value = src.texture;
    u.axis.value.set(scale / horizontal.width, 0);
    blur(horizontal);
    u.emission.value = horizontal.texture;
    u.axis.value.set(0, scale / dest.height);
    blur(dest);
  }
  let quality;
  function allocate(width, height) {
    quality = game.render.quality;
    const div = quality === 'medium' ? 5 : 4;
    for (const rt of [bright, tmp, scattering]) rt.setSize(Math.ceil(width / div), Math.ceil(height / div));
    for (const rt of [tmpWide, wide]) rt.setSize(Math.ceil(width / 12), Math.ceil(height / 12));
    image.setSize(width, height);
  }
  // Touch every conditional pass before the first visible frame, including
  // the night-time colour pyramid. Prevent a cold start on the first night.
  const size = game.uniforms.uResolution.value;
  allocate(size.x || 1, size.y || 1);
  radiance(scattering);
  gather(bright);
  spread(bright, tmp, bright, .8);
  spread(bright, tmpWide, wide, 1.2);
  combine(image);
  const sun = new T.Vector3();
  let bridgeSource;
  // Use real intervals between the Spires. Choose one long opening per
  // sector, alternating levels to break up the repeated bridge spacing.
  function findOpenings(bridges) {
    bridgeSource = bridges;
    const winners = new Map();
    for (const {a,b} of bridges) {
      if (a[1] > 640) continue;
      const x = (a[0]+b[0])*.5, z = (a[2]+b[2])*.5;
      const sector = Math.floor((z+750)/125);
      const width = Math.abs(a[2]-b[2]);
      const score = width+.26*x-.38*Math.abs(a[1]-(sector%2 ? 262 : 412));
      if (score <= (winners.get(sector)?.score ?? -Infinity)) continue;
      winners.set(sector,{x,y:a[1]-42,z,width,score});
    }
    let n=0;
    for (const {x,y,z,width} of winners.values()) {
      if (n>=u.gaps.value.length) break;
      u.gaps.value[n++].set(x,y,z,T.MathUtils.clamp(width*.093,8,20));
    }
    u.gapCount.value=n;
  }
  game.render.composer.addPass(({ input, depth }) => {
    if (game.render.quality === 'low') return input;
    const { camera } = game;
    const { width, height } = input;
    const P = camera.projectionMatrix.elements;
    const elevation = u.uSunDir.value.y;
    sun.copy(u.uSunDir.value).transformDirection(camera.matrixWorldInverse);
    let glow = 0;
    if (sun.z < -.45 && elevation > 0) {
      const uv = u.disc.value.set(.5 - .5 * P[0] * sun.x / sun.z, .5 - .5 * P[5] * sun.y / sun.z);
      glow = 1 - T.MathUtils.smoothstep(Math.max(Math.abs(uv.x - .5), Math.abs(uv.y - .5)), .43, .526);
    }
    const dawn = T.MathUtils.smoothstep(elevation, -.166, .012) * (1 - T.MathUtils.smoothstep(elevation, .08, .35));
    u.marineLayer.value = Math.max(dawn, u.uSeaFog.value);
    u.glare.value = glow * (1 - u.stratus.value);
    // Share the exact mechanical rotation, including reel overrides.
    const tower = game.buildings;
    if (tower?.sealed && tower.skyBridges?.length && tower.skyBridges!==bridgeSource) findOpenings(tower.skyBridges);
    const bearing = tower?.aperture?.value;
    u.aperturePower.value = tower?.sealed && Number.isFinite(bearing) ? 1 : 0;
    if (u.aperturePower.value) {
      u.apertureAxis.value.set(.937 * Math.sin(bearing), -.349, .937 * Math.cos(bearing)).normalize();
    }
    u.heat.value = T.MathUtils.smoothstep(elevation, .64, .94) * (1 - sky.stratus.value);
    u.source.value = input.texture;
    u.depthMap.value = depth;
    u.aspect.value.set(width / height, 1);
    u.pixel.value.set(1 / width, 1 / height);
    u.focal.value.set(P[0], P[5]);
    u.planes.value.set(camera.near, camera.far);
    u.eyeY.value = camera.position.y;
    u.viewToWorld.value.setFromMatrix4(camera.matrixWorld);
    const M = camera.matrixWorld.elements;
    u.cameraY.value.set(M[1], M[5], M[9]);
    // Cull the entire full-resolution pier trace if the reflected
    // terminal's enclosing sphere misses the camera cone.
    const px=7150-camera.position.x,py=-380-camera.position.y,pz=3890-camera.position.z;
    const range=Math.hypot(px,py,pz);
    const cone=Math.atan(Math.hypot(1/P[0],1/P[5]))+Math.asin(Math.min(1,800/Math.max(range,1)));
    u.pierVisible.value=range<800 || -(px*M[8]+py*M[9]+pz*M[10])>Math.cos(cone)*range;
    if (image.width !== width || image.height !== height || quality !== game.render.quality) allocate(width, height);
    radiance(scattering);
    if (u.uNight.value > .01) {
      gather(bright);
      spread(bright, tmp, bright, .8);
      spread(bright, tmpWide, wide, 1.2);
    }
    combine(image);
    return image;
  });
}
