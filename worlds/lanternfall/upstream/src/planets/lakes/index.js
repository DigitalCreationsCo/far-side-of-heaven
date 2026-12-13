// Low gravity lava plain. All dimensions are in metres. The grids are fixed
// to the moon so the shoreline never pops as the camera sweeps over it.
export function makeLakes({THREE, quality, seed = 73193, sun, lakes, vents}) {
  const object = new THREE.Group();
  object.name = 'Patera volcanic plain';
  const detailed = quality === 'final';
  let state = (seed ^ 0x31be05af) >>> 0;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  // Four independent channels. Sampling the table at incommensurate scales
  // gives continuous, repeatable noise down to the grain of the frost.
  const texels = new Uint8Array(512 * 512 * 4);
  for (let i = 0; i < texels.length; i++) texels[i] = random() * 256;
  const field = new THREE.DataTexture(texels, 512, 512);
  field.wrapS = field.wrapT = THREE.RepeatWrapping;
  field.magFilter = THREE.LinearFilter;
  field.minFilter = THREE.LinearMipmapLinearFilter;
  field.generateMipmaps = true;
  field.needsUpdate = true;
  // Orthographic visibility of the small breccia, at one metre per texel.
  // Fragments use the two channels as direct and diffuse occlusion.
  const shades=new Uint8Array(2048*4096*2);
  const contacts=new THREE.DataTexture(shades,2048,4096,THREE.RGFormat);
  contacts.generateMipmaps=true;
  contacts.minFilter=THREE.LinearMipmapLinearFilter;
  contacts.magFilter=THREE.LinearFilter;
  contacts.needsUpdate=true;
  function imprint(stone) {
    const {x,z}=stone.position, r=stone.scale.z, h=stone.scale.y;
    const cx=x+1024-.48*sun.x*h/sun.y, cz=z+3072-.48*sun.z*h/sun.y;
    const bound=2.8*r+1;
    for(let j=Math.max(2,Math.floor(cz-bound));j<Math.min(4094,cz+bound);j++) {
      for(let i=Math.max(2,Math.floor(cx-bound));i<Math.min(2046,cx+bound);i++){
        const x0=i+.5-cx,z0=j+.5-cz;
        const a=(.62*x0-.52*z0)/Math.max(.6,r+.24*h);
        const b=(.62*z0+.52*x0)/Math.max(.6,.91*r);
        const coverage=THREE.MathUtils.clamp((1.13-a*a-b*b)*3.,0,1);
        const ao=Math.exp(-.92*((i+.5-1024-x)**2+(j+.5-3072-z)**2)/(r*r+.24));
        const k=(2048*j+i)*2;
        shades[k]=Math.max(shades[k],coverage*230);
        shades[k+1]=Math.max(shades[k+1],ao*195);
      }
    }
  }
  const uniforms = {
    uShadow:{value:contacts},uMacro:{value:0},
    uTex: {value: field}, uSun: {value: sun}, uTime: {value: 0},
    uBaths: {value: lakes.map(({x,z,rx,rz}) => new THREE.Vector4(x, z, 1/rx, 1/rz))},
    uVents: {value: vents.map(({x,z}) => new THREE.Vector2(x, z))},
  };
  const defines = {NBATH: lakes.length, NVENT: vents.length};
  const plain = new THREE.PlaneGeometry(2, 2, detailed ? 640 : 448, detailed ? 1280 : 800);
  const attr = plain.getAttribute('position');
  // Centre steps ~2 m across the flight corridor, rising continuously to
  // kilometre-sized facets well beyond the geometric horizon.
  function stretch(v, span, fringe) {
    const t = Math.max(0, (Math.abs(v) - fringe) / (1 - fringe));
    return span * v + Math.sign(v) * (4500 * t ** 3 + 115000 * t ** 8);
  }
  for (let i = 0; i < attr.count; i++) {
    attr.setXYZ(i, stretch(attr.getX(i), 745, .56), 0, -1140 - stretch(attr.getY(i), 1910, .67));
  }
  plain.setAttribute('grid',plain.getAttribute('uv'));
  plain.deleteAttribute('uv');
  plain.deleteAttribute('normal');
  const terrain = new THREE.Mesh(plain, new THREE.ShaderMaterial({
    uniforms, defines, vertexShader, fragmentShader,
  }));
  terrain.name = 'Frosted sulphur terraces and molten calderas';
  terrain.frustumCulled = false;
  object.add(terrain);

  // Fragments of explosion breccia and tilted pressure slabs, preferentially
  // clustered on the lips of the paterae and in local volcanic ejecta fans.
  const count = detailed ? 6000 : 3100;
  const stone = new THREE.IcosahedronGeometry(1, 1);
  const blocks = new THREE.InstancedMesh(stone, new THREE.ShaderMaterial({
    uniforms, defines: {...defines, BRECCIA: 1}, vertexShader, fragmentShader,
  }), count);
  blocks.name = 'Basalt rubble fans';
  blocks.frustumCulled = false;
  // Locate the exact face of the stretched grid under every loose block.
  const {widthSegments:nx,heightSegments:nz}=plain.parameters;
  const xs=Array.from({length:nx+1},(_,i)=>attr.getX(i));
  const zs=Array.from({length:nz+1},(_,i)=>attr.getZ((nx+1)*i));
  function cell(a,x){
    let l=0,r=a.length-1;
    while(r-l>1){const m=(l+r)>>1;if(x<a[m])r=m;else l=m;}
    return l;
  }
  const support=new THREE.InstancedBufferAttribute(new Float32Array(count*4),4);
  stone.setAttribute('cellBounds',support);
  const placement = new THREE.Object3D();
  let x=0, z=0, scale=1;
  for (let i=0; i<count; i++) {
    if (i % 7 === 0) {
      const a = random() * 2 * Math.PI;
      if (random() < .55) {
        const lake = lakes[Math.floor(random() * lakes.length)];
        const r = .92 + .43 * random();
        x = lake.x + r * Math.cos(a) * lake.rx;
        z = lake.z + r * Math.sin(a) * lake.rz;
      } else {
        x = (random() - .5) * 3600;
        z = random() * 4700 - 3700;
      }
      scale = 1.2 + 8 * random() ** 2;
    }
    const r = scale * (i % 7 === 0 ? 1 : .06 + .55 * random() ** 2);
    placement.position.set(x + scale * (random() - .5) * 6, 0, z + scale * (random() - .5) * 5);
    placement.rotation.set(.65*random() - .3, random()*6.283, .55*random() - .3);
    placement.scale.set(r * (1 + random()), r * (.38 + random() * .82), r);
    placement.updateMatrix();
    blocks.setMatrixAt(i, placement.matrix);
    const c=cell(xs,placement.position.x),row=cell(zs,placement.position.z);
    support.setXYZW(i,xs[c],zs[row],xs[c+1],zs[row+1]);
    imprint(placement);
  }
  object.add(blocks);
  // In free orbit, fade into the globe before the low-altitude grid ends.
  // Keep both surfaces depth-writing and ahead of the gas and dust.
  terrain.renderOrder=-48;
  blocks.renderOrder=-47;
  return {object, update(t, cameraPos) {
    const orbital=cameraPos.length()>3000;
    terrain.material.transparent=blocks.material.transparent=orbital;
    uniforms.uTime.value=t;
    uniforms.uMacro.value=1-THREE.MathUtils.smoothstep(cameraPos.y,38,120);
  }};
}

const shared = /* glsl */ `
uniform highp sampler2D uTex;
uniform vec3 uSun;
uniform float uTime,uMacro;
varying vec3 vP;
varying vec3 vN;
varying vec4 vBasin;
varying float vSun;
const mat2 turn = mat2(.8,.6,-.6,.8);
// Distance to the two closest seeds, with a separate quench-age sample on
// each raft. The anisotropic domain moves slowly with the overturning lake.
vec3 fracture(vec2 uv) {
  vec2 cell = floor(uv);
  vec2 rel = fract(uv);
  float d0=9., d1=9., age=0.;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec2 offset = vec2(float(i),float(j));
    vec3 pick = textureLod(uTex,(cell+offset+.5)/512.,0.).rgb;
    vec2 delta = offset + .06 + .88 * pick.xy - rel;
    float d = dot(delta,delta);
    d1 = min(d1,max(d0,d));
    if (d<d0) {d0=d;age=pick.z;}
  }
  return vec3(sqrt(d1)-sqrt(d0),age,sqrt(d0));
}


vec4 quartz(vec2 p) {
  vec2 a = fract(p);
  return textureLod(uTex,(floor(p)+a*a*(3.-2.*a)+.5)/512.,0.);
}
// The same fissure coordinates drive the displaced skin and the hot seams.
// Avoid frame-dependent derivatives, particularly on the edges of the rafts.
vec4 rafts(vec2 p, float t, out vec2 drift) {
  vec4 tide=quartz(turn*p*.015)-.5;
  vec4 pump=quartz(turn*p*.036+t*vec2(.003,-.006)+tide.rb*.67)-.5;
  vec4 wave=quartz(p*.048+tide.rg*1.6)-.5;
  vec4 tooth=quartz(turn*p*.17+wave.rg*1.2)-.5;
  vec4 flake=quartz(p*.62+tooth.rb*.69)-.5;
  drift=p+vec2(.62,-.35)*t+27.*tide.xy+12.*pump.rg+7.*wave.xy+2.9*tooth.zw+.81*flake.xy;
  vec3 plate=fracture(turn*drift*vec2(.028,.061));
  vec3 secondary=fracture((drift+.36*flake.zw)*.225);
  float vent=smoothstep(.058,.335,.46*pump.z+tide.r+.44*wave.r+.3*tooth.r+.18*flake.r);
  return vec4(plate.xy,secondary.x,vent);
}
uniform vec4 uBaths[NBATH];
uniform vec2 uVents[NVENT];

// Four outputs are height, radial distance on the irregular shoreline,
// vent radius in metres and the larger scale flow field.
vec4 relief(vec2 p) {
  vec2 q = p + vec2(0,1140);
  float radius = length(q);
  float offshore = smoothstep(750., 6400., length(max(abs(q)-vec2(0.,1150.),0.)));
  vec4 flow = quartz(p * .00247);
  vec4 n = quartz(turn*p * .0083);
  vec4 rock = quartz(p * .027 + .6*n.gb);
  vec4 scree = quartz(turn*p * .095);
  vec2 warp = (flow.xy-.5)*126. + (n.xy-.5)*53. + (rock.xy-.5)*17. + (scree.xy-.5)*6.;
  float bath = 4.;
  for (int i=0; i<NBATH; i++) {
    vec4 b = uBaths[i];
    vec2 pq = (p-b.xy)*b.zw;
    float d = length(pq);
    bath = min(bath, length(pq + b.zw*warp*smoothstep(.08,.77,d)));
  }
  float vent = 600.;
  for (int i=0; i<NVENT; i++) {
    float d = length(p - uVents[i]);
    vent = min(vent,d + smoothstep(12.,62.,d)*(.27*warp.y + 7.*(scree.a-.5)));
  }
  float rim = max(0., 1. - 0.67 * abs(1.1-bath)*6.);
  float salvo = (1.-smoothstep(38.,185.,vent));
  float strata = flow.z*.58+n.w*.29+rock.z*.13;
  float rift = 1.-abs(2.*strata - 1.);
  float crags = (1.-smoothstep(.17,.48,strata)) + smoothstep(.58,.85,strata);
  float h = 4. + 10.*flow.y + n.z*4. + 34.*crags*crags;
  h += rim * (7. + n.r * 9.) + salvo * (13. + rock.r*18.);
  h += (rock.b-.5)*(3.+9.*crags+7.*rim+6.*salvo) + (scree.z-.5)*(1.8+rim*2.8);
  // Sulphide fault scarps and shield volcanoes, progressively coarser and
  // larger away from the chase. Curvature for a moon of radius 1,810 km.
  vec4 ranges = quartz(q*.00023+flow.xw*.12);
  float spine = 1.-abs(ranges.a*1.65 + flow.w*.35 - 1.);
  float rangeH = 840.*spine*spine*spine*max(.12,ranges.x);
  h += offshore * (rangeH + 89.*rift + 36.*n.y - radius*radius/3620000.);
  // Eroded shoulders break up the repeated saw-tooth profile of the
  // more distant scarp. Keep the traversed central plain unchanged.
  float shoulder = smoothstep(360.,1950.,abs(p.x));
  float table = smoothstep(.19,.76,crags)*(.32+.68*flow.y);
  h += shoulder*(42.*crags+80.*table+43.*n.r*ranges.w);
  float dist = min((bath-1.)*190., vent - 21.);
  float floorY = (rock.x-.48)*.35 + (scree.y-.5)*.24;
  floorY += .065*sin(.29*p.x+.21*p.y + 2.6*n.x+uTime*1.8);
  floorY *= smoothstep(.035,.18,bath)*smoothstep(8.,21.,vent);
  // Breached rim with shallower alluvial fans. Vents have an irregular radial
  // fissure system around their throat.
  float screeWidth = 22.+25.*rock.x+16.*flow.r;
  float flank = smoothstep(-1.,screeWidth,dist);
  float terrace = (rock.r-.5)*7. + (scree.b-.5)*8.;
  h *= mix(.43+.62*n.a+.46*rock.g,.86+.18*ranges.z,smoothstep(850.,3800.,radius));
  float outcrop=(quartz(turn*p*.205).y-.48)*2.4+(quartz(turn*p*.37).w-.51)*.75;
  float ledge=smoothstep(.31,.68,fract(h*.23+rock.x*.49))-.5;
  h += (outcrop+.75*ledge)*(1.-smoothstep(2000.,5200.,radius))*(.36+rim+crags+salvo);
  h = mix(floorY, h + terrace*(1.-smoothstep(3.,45.,dist)), flank);
  return vec4(h,bath,vent,strata);
}
`;

const vertexShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
${shared}
#ifdef BRECCIA
  attribute vec4 cellBounds;
#else
  attribute vec2 grid;
#endif
void main() {
  vec2 p = position.xz;
  #ifdef BRECCIA
    p = instanceMatrix[3].xz;
  #else
    // Sub-decimetre spacing around a free camera approaching the surface.
    float orbit=length(cameraPosition);
    if(orbit>3000.) {
      // Expand both axes of the grid evenly in the free-camera ascent.
      vec2 q=2.*vec2(grid.x,1.-grid.y)-1.;
      float core=clamp(orbit*.85,5100.,51000.);
      vec2 broad=q*(core+(120000.-core)*pow(abs(q),vec2(7.)));
      p=mix(p,broad-vec2(0.,1140.),smoothstep(3000.,8500.,orbit));
    }
    if(uMacro>0.) {
      vec2 q=2.*vec2(grid.x,1.-grid.y)-1.;
      vec2 span=6.+58.*q*q+1850.*pow(abs(q),vec2(5.))+118000.*pow(abs(q),vec2(14.));
      p=mix(p,cameraPosition.xz+span*q,uMacro);
    }
  #endif
  vec4 base = relief(p);
  vec3 world = vec3(p.x,base.x,p.y);
  vBasin = base;
  #ifdef BRECCIA
    vec3 block = position;
    vec4 chip = quartz(block.xz * 8.9 + block.y * 2.3 + p * .48);
    block += (chip.xyz-.5) * .44;
    block.y = min(block.y,.52+chip.a*.22);
    vec3 delta = mat3(instanceMatrix) * block;
    vec2 f=(p-cellBounds.xy)/(cellBounds.zw-cellBounds.xy);
    float a=relief(cellBounds.xy).x,b=relief(cellBounds.xw).x;
    float c=relief(cellBounds.zy).x,d=relief(cellBounds.zw).x;
    float planeH=(f.x+f.y<=1.)?a+(c-a)*f.x+(b-a)*f.y:d+(b-d)*(1.-f.x)+(c-d)*(1.-f.y);
    world.y=mix(planeH,base.x,uMacro);
    vBasin.x=world.y;
    delta.y -= .39 * length(instanceMatrix[1].xyz);
    world += delta * smoothstep(.48,.92,base.y)*smoothstep(10.,20.,base.z);
    vN = normalize(mat3(instanceMatrix)*position);
    vSun = 1.;
  #else
    if(base.y<1.052){
      vec2 drift;
      vec4 plate=rafts(p,uTime-5.,drift);
      float gap=plate.x;
      float seam=smoothstep(.035,.12,plate.z);
      float uplift=smoothstep(.012,.091,gap)*(.17+.24*plate.y)*(.61+.39*seam);
      float curl=.116*exp(-abs(.084-gap)*41.);
      float wrinkle=(quartz(drift*.86).r-.5)*.073+(quartz(p*3.7).x-.5)*.046;
      world.y+=(uplift+curl+wrinkle)*(1.-plate.w*.87)*smoothstep(.04,.14,base.y)
                    *(1.-smoothstep(.964,1.,base.y))*smoothstep(14.,24.,base.z);
    }
    float e = mix(1.12,.21,uMacro) + smoothstep(1300.,11000.,length(p+vec2(0,1140)))*21.;
    vec2 shift = vec2(e, 0.);
    vec2 slope = vec2(relief(p-shift).x-relief(p+shift).x,
                      relief(p-shift.yx).x-relief(p+shift.yx).x);
    vN = normalize(vec3(slope.x, 2.*e, slope.y));
    // Directional heightfield horizon in the direction of the star.
    float shadow = 0.;
    float dist = 5.;
    for (int i=0; i<5; i++) {
      float obstruction = relief(p+dist*uSun.xz).x - base.x - dist*uSun.y;
      shadow = max(shadow, smoothstep(.03,.45+dist*.023,obstruction));
      dist *= 2.42;
    }
    vSun = 1.-shadow;
  #endif
  vP = world;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(world,1.);
  #include <logdepthbuf_vertex>
}
`;

const fragmentShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${shared}

uniform sampler2D uShadow;
// Minified noise converges to its mean rather than sparkling in motion.
vec4 grains(vec2 p) {
  return texture2D(uTex, (p+.5)/512.)-.5;
}

// Planck radiance sampled at 650, 550 and 460 nm, normalised to red at
// 1700 K. At these temperatures the omitted -1 is below display precision.
vec3 incandescent(float kelvin) {
  return 3.6 * vec3(1.,1.56,2.92)
      * exp(vec3(13.020)-vec3(22135.,26160.,31278.) / kelvin);
}

// Derivative of a height field on the actual mesh, including tilted rocks.
vec3 corrugate(vec3 n, vec3 dx, vec3 dy, float bump) {
  vec3 a=cross(dy,n), b=cross(n,dx);
  float det = dot(dx,a);
  vec3 grad = dFdx(bump)*a + dFdy(bump)*b;
  return normalize(max(abs(det),1.e-11)*n-sign(det)*grad);
}

// For a macro lens, take a centred height difference in metres. Screen
// derivatives form visible 2x2 quads on a shallow, reflective lava surface.
float rockTop(vec2 p,float t){
  vec2 drift;
  vec4 raft=rafts(p,t,drift);
  float gap=raft.x;
  float lift=smoothstep(.012,.091,gap)*(.17+.24*raft.y)*(.61+.39*smoothstep(.035,.12,raft.z));
  return (lift+.08*exp(-abs(.084-gap)*41.))*(1.-raft.w*.87);
}
vec3 skinNormal(vec2 p,float t,vec3 n){
  vec2 dx=vec2(.066,0.);
  vec2 slope=vec2(rockTop(p+dx,t)-rockTop(p-dx,t),rockTop(p+dx.yx,t)-rockTop(p-dx.yx,t))/.132;
  vec4 flow=quartz(turn*p*.65)-.5;
  vec4 a=quartz(p*3.82+flow.xy*1.73)-.5;
  vec4 b=quartz(turn*p*12.16+a.wz*1.02)-.5;
  vec4 c=quartz(turn*turn*p*61.33+b.wy*1.17)-.5;
  vec4 d=quartz(p*144.9+c.rg*.74)-.5;
  vec2 perturb=.29*a.xz+.28*b.zy+.215*c.xy+.131*d.zw;
  vec2 sub=slope/(1.+length(slope)*.64)+perturb;
  return normalize(n-vec3(sub.x,0.,sub.y));
}
void main() {
  #include <logdepthbuf_fragment>
  vec3 dx = dFdx(vP), dy = dFdy(vP);
  vec3 N = normalize(vN);
  vec2 p = vP.xz;
  // Evaluate smooth microrelief from the same coordinates as the displaced
  // vertices. A face normal here would reveal individual grid triangles.
  float bath = vBasin.y;
  float vent = vBasin.z;
  float footprint = max(length(dx),length(dy));
  float orbit=length(cameraPosition);
  float high=smoothstep(3000.,10000.,orbit);
  float strata=vBasin.w;
  #ifndef BRECCIA
    if(orbit>3000.) {
      vec4 basin=relief(p);
      float span=clamp(footprint,5.,67.);
      vec2 E=vec2(span,0.);
      float x=relief(p+E).x-relief(p-E).x;
      float z=relief(p+E.yx).x-relief(p-E.yx).x;
      N=normalize(mix(N,normalize(vec3(-x,2.*span,-z)),high));
      bath=mix(bath,basin.y,high);
      vent=mix(vent,basin.z,high);
      strata=mix(strata,basin.w,high);
    }
  #endif
  float bank=min((bath-1.)*190.,vent-21.);
  #ifdef BRECCIA
    N = normalize(cross(dx,dy));
    p += vec2(.52,-.73)*vP.y;
  #endif
  float t = uTime - 5.;
  vec4 swells = grains(turn*p*.015);
  vec4 ribbon = grains(p*.048 + swells.rg*1.6);
  vec4 plates = grains(turn*p*.17 + ribbon.rg*1.2);
  vec4 shards = grains(p*.62 + plates.rb*.69);
  vec4 pebbles = grains(turn*p*2.31 + shards.ra*.5);
  vec4 sand = grains(turn*p*10.37+pebbles.ra*.44);
  vec4 salt = grains(p*66.+sand.bg*.64);
  vec4 dust = grains(turn*p*337.+salt.ra);
  vec4 fine = shards*.48 + pebbles*.3 + sand*.15 + salt*.07;
  float rough = ribbon.r*.58 + plates.r*.27 + fine.r*.34;
  float flecks = pebbles.a*.83 + sand.g*.64 + salt.r*.44 + dust.b*.36;
  float border = bank + 2.5*plates.y+1.6*fine.y;
  float wet = 1.-smoothstep(-.9,1.8,border);
  float wetProx = exp(-max(border*.64+max(vP.y,0.)*.87,0.)*.135);
  float dusting = smoothstep(.60,.96,N.y) * (1.-smoothstep(.08,.31,rough));
  float rust = smoothstep(.08,.49,swells.a + .28*ribbon.y + fine.a*.31);
  float sulphur = .43 + (strata-.5)*1.8 + .67*swells.b + rough;
  vec3 ochre = mix(vec3(.43,.162,.037),vec3(.93,.69,.17),smoothstep(.06,.84,sulphur));
  ochre = mix(ochre,vec3(.56,.113,.032),rust*.74);
  vec3 frost = mix(ochre,vec3(.98,.835,.52),dusting*smoothstep(.45,.94,sulphur)*.81);
  float tide = sin(vP.y*.7 + swells.z*13. + ribbon.r*6.4 + plates.r*4.1 + fine.r*4.);
  vec3 rock = mix(vec3(.032,.028,.041),vec3(.136,.097,.084),.42 + tide*.24 + rough);
  float belt = abs(strata-.34+swells.a*.075+rough*.107);
  float basalt = 1.-smoothstep(.031,.072,belt);
  basalt=max(basalt,1.-smoothstep(.44,.88,N.y+rough*.36));
  basalt=max(basalt,1.-smoothstep(1.,26.,border+rough*36.));
  #ifdef BRECCIA
    wet = 0.;
    basalt = 1.-dusting*.29;
  #endif
  vec3 albedo = mix(frost,rock,basalt) * max(.32,1.+rough*.77+flecks*.37);
  float ao = clamp(.89+.20*fine.z+.11*tide*basalt+.07*flecks,.48,1.);
  // Discontinuous glowing rifts in the youngest basalt lobes.
  float channel = abs(belt-.016 + .0018*flecks);
  float seam = 1.-smoothstep(.0004,.0016+fwidth(channel),channel);
  seam *= basalt * smoothstep(-.02,.25,swells.y+plates.w*.33) * (1.-wet);
  seam *= 1.-smoothstep(.22,3.8,footprint);
  vec3 heat = incandescent(1450.+218.*plates.y) * seam;
  float molten = 0.;
  float hump = .31*plates.w + .093*shards.r + .037*pebbles.r
             + .012*sand.r + .0018*salt.y + .00032*dust.g;
  float bump = hump*(.75+.65*basalt);
  #ifndef BRECCIA
    // Predominantly dark floating crust, ember-red cooling edges and young
    // hot cracks. Heat opens a liquid upwelling beneath each plume base.
    // Evaluate derivative-dependent fields outside this shoreline branch.
    vec2 flow = turn*p*.036 + t*vec2(.003,-.006);
    vec4 overturn = grains(flow+swells.rb*.67);
    if (border < 3.) {
      vec2 drift;
      vec4 raft = rafts(p,t,drift);
      float age = raft.y;
      float gap = raft.x - .042*shards.y - .036*pebbles.r - .014*sand.w;
      float edge = 1.-smoothstep(.002,.054+footprint*.017,gap);
      float hot = raft.w;
      float dike = smoothstep(-.12,.26,swells.x+plates.b*.39+.7*fine.r);
      edge *= .48+.52*dike;
      float broken = 1.-smoothstep(.01,.13,raft.z+.06*shards.a);
      float crust = smoothstep(.04,.31,gap + .117*rough + .11*age);
      float nearView=1.-smoothstep(.02,.23,footprint);
      vec4 ropy=quartz(turn*p*1.8+shards.ra*2.8)-.5;
      vec4 stringer=quartz(turn*p*8.31+2.1*ropy.xy+.44*pebbles.ra)-.5;
      vec4 vesicle=quartz(turn*turn*p*36.17+stringer.xy*2.2+.7*salt.gb)-.5;
      vec4 fleck=quartz(p*92.37+vesicle.br*1.19)-.5;
      float fold=dot(p,vec2(9.28,4.7))+26.*shards.r+18.*plates.r+11.*ropy.z+1.7*stringer.a;
      float thread=1.-abs(sin(fold));
      float crease=pow(thread,2.6)*nearView*smoothstep(.03,.47,shards.b+ropy.b+.3*stringer.y);
      float tear=abs(ropy.z+.51*stringer.x+.22*vesicle.g+.06*salt.r);
      float rope=1.-smoothstep(.003,.024+.17*footprint,tear);
      float ventCore = max(1.-smoothstep(.002,.034,bath+.019*rough),
                           1.-smoothstep(9.,21.,vent));
      float jets = smoothstep(.17,.45,rough + .34*overturn.y);
      molten = max(edge,hot*.85 + jets*.45);
      molten = max(molten,broken*(.21+.39*hot+.42*dike+.23*edge));
      molten = max(molten,ventCore);
      molten = mix(molten,.51+.29*hot+.19*overturn.g,smoothstep(1.2,9.,footprint));
      molten = clamp(molten,0.,1.);
      float kelvin = 1145. + 520.*molten - crust*(117.+295.*age)*(1.-molten)
                    + 94.*overturn.r+81.*plates.g + 120.*fine.y;
      // Cool islands and tearing black strands ride the molten surface.
      float striae = abs(shards.x+.57*pebbles.r+.34*sand.a+.18*salt.w);
      kelvin -= (100.+172.*age)*smoothstep(.21,.43,striae)*smoothstep(.08,.34,bath);
      kelvin += 73.*shards.r + 47.*pebbles.r + 38.*sand.g;
      kelvin += nearView*(83.*ropy.a+68.*stringer.g+32.*vesicle.z+44.*fleck.g-73.*crease);
      float chill=abs(stringer.w+ropy.g+.29*vesicle.g+.13*salt.g+.12*fleck.b);
      kelvin-=nearView*330.*smoothstep(.34,.68,chill)*smoothstep(-.29,.27,ropy.b);
      kelvin+=nearView*79.*smoothstep(.02,.33,vesicle.w+.81*fleck.y+stringer.r*.67);
      kelvin=mix(kelvin,max(kelvin,1515.+127.*stringer.a),
                 rope*nearView*smoothstep(.012,.44,.36*ropy.r+shards.a+.17*pebbles.a));
      kelvin += 43.*sin(.66*t+.18*drift.x+.08*drift.y+3.*overturn.w);
      vec3 lava = incandescent(clamp(kelvin,740.,1780.));
      heat += wet*lava;
      vec3 crustColor = mix(vec3(.016,.012,.018),vec3(.089,.071,.067),age*.67+rough*.4+.16);
      albedo = mix(albedo,crustColor*max(.25,1.+flecks*.54),wet);
      float skin = .028*shards.w+.052*ropy.r+.009*stringer.b+.0021*vesicle.a
                 -.013*crease-.003*rope;
      // Use the bent upper lip to light the inside of a rift. Subsurface glow
      // travels a few centimetres beyond the edge of the solid crust.
      float lip=exp(-28.*abs(.071-raft.x));
      float shell=smoothstep(.012,.12,raft.x)*(.18+.21*age);
      float occlusion=.32+.68*smoothstep(.004,.126,raft.x);
      ao*=mix(1.,occlusion,nearView);
      heat+=vec3(.109,.012,.0018)*lip*wet;
      skin+=.034*lip+.43*shell;
      // Keep the thermal emission mask out of the normal derivative.
      float ridges=mix(skin,.0015*stringer.r+.00044*vesicle.z,smoothstep(.27,.9,hot));
      bump=mix(bump,ridges*nearView+.024*overturn.r,wet);
      ao*=1.-.48*crease;
      albedo*=1.+nearView*(.49*ropy.y+.55*stringer.z+.33*vesicle.r-.51*crease);
    }
  #endif
  vec3 litNormal=corrugate(N,dx,dy,bump);
  #ifndef BRECCIA
    if(uMacro>0. && wet>0. && footprint<.24) {
      float w=uMacro*wet*(1.-smoothstep(.045,.24,footprint));
      litNormal=normalize(mix(litNormal,skinNormal(p,t,N),w));
    }
  #endif
  N=litNormal;
  vec3 V = normalize(cameraPosition-vP);
  vec3 H = normalize(V+uSun);
  float NoL = max(dot(N,uSun),0.);
  float NoH = max(dot(N,H),0.);
  float NoV = max(dot(N,V),.01);
  float VoH = max(dot(V,H),0.);
  float gloss = clamp(.76-.23*basalt-.045*wet-.21*molten+.17*rough,.245,.96);
  float a2 = pow(gloss,4.);
  float d = NoH*NoH*(a2-1.)+1.;
  float D = a2/(PI*d*d);
  float k = .125*(gloss+1.)*(gloss+1.);
  float G = .25 / ((NoL*(1.-k)+k)*(NoV*(1.-k)+k));
  float F = .047+.953*pow(1.-min(1.,VoH),5.);
  float glint = min(1.17,D*G*F);
  float shadow = mix(vSun,1.,.89*high);
  #ifdef BRECCIA
    ao *= .46+.54*smoothstep(-.7,2.8,vP.y-vBasin.x);
    shadow *= smoothstep(-.6,.95,vP.y-vBasin.x);
  #else
    vec2 blockers=texture2D(uShadow,(vP.xz+vec2(1024.,3072.))/vec2(2048.,4096.)).rg;
    shadow *= 1.-blockers.r;
    ao *= 1.-blockers.g;
    heat *= 1.-blockers.g*.58;
  #endif
  vec3 direct = vec3(1.62,1.47,1.29)*(albedo+glint)*NoL*shadow;
  vec3 bounce = (.7+.3*N.y)*vec3(.144,.174,.254)*albedo;
  bounce += vec3(.012,.013,.019)*(1.-NoV)*(.5+.5*N.y);
  bounce += wetProx*(1.-wet)*vec3(.94,.111,.012)*(.17+.72*(1.-N.y)+albedo*.45);
  vec3 radiance = heat + direct + ao*bounce;
  // A veil of suspended sulphur particles downrange of the plume bases.
  float distanceM = length(cameraPosition-vP);
  float veil = 1.-exp(-distanceM*(.000127+.000192*smoothstep(720.,3600.,distanceM)));
  vec3 haze = mix(vec3(.107,.092,.128),vec3(.31,.187,.118),pow(max(dot(-V,uSun),0.),5.));
  radiance = mix(radiance,haze,veil*(.88-.75*high));
  float dissolve=high*smoothstep(5500.,92000.,length(vP.xz));
  float coverage=(1.-dissolve)*(1.-smoothstep(12000.,84500.,orbit));
  if(coverage<.0001)discard;
  gl_FragColor = vec4(radiance,coverage);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
