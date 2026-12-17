// Strada · Passo Sera by Leonxlnx and contributors, MIT. upstream/ preserves the source.
// This is a walking-scale reduction of the opening Lago di Sera / first viaduct section,
// not the complete 24 km driving game. The original procedural route, detailed corridor,
// vegetation survey, lake shore, distant ridge, sky and water shaders are retained; cars,
// races, cockpit, audio, HUD, traffic and the game-state simulation are intentionally absent.
import * as THREE from 'three';

const START_STATION = 500;
const SEGMENT_FIRST_CHUNK = 4;
const SEGMENT_LAST_CHUNK = 13;
const SPAWN = [51.72, -477.75];
const PLOT_YAW = 0.161;
const ROAD_WALKING_HALF_WIDTH_METERS = 4.62;
const LAKE_WATER_LEVEL_METERS = 0;
const EYE_HEIGHT_METERS = 1.6;

// The rectangle is rotated onto the mean chord of the road, and plot.yaw is its exact
// inverse so movement cell edges follow the same long axis. In that frame the centreline
// meanders sideways over roughly 620 m of road and bridge deck while remaining inside the plot.
export const boundary = {
  floor: 0,
  plot: { center: SPAWN, yaw: PLOT_YAW },
  shape: { type: 'rect', center: [12, -735], width: 130, depth: 650, rotation: -0.161 },
  // The traversable road is narrow; the authored landscape includes the hills,
  // canopy, lake and ridge far outside it. Real surfaces, not this rectangle,
  // define the visual portal closure.
  materialShape: 'unbounded',
  imposterClip: true,
};

export const preload = [
  'assets/surface/weather.webp',
  'assets/surface/chip.webp',
  'assets/surface/fields.webp',
  'assets/surface/bark.webp',
  'assets/surface/schist.webp',
  'assets/surface/slate.webp',
  'assets/surface/groves.webp',
  'assets/surface/treeline.webp',
  'assets/surface/luce.webp',
  'assets/surface/tramonto.webp',
  'assets/surface/aretes.webp',
  'assets/surface/botany.webp',
  'assets/surface/bridges.webp',
  'upstream/public/surface/bosco.bin',
  'upstream/public/surface/onda.bin',
  'upstream/public/models/lago.bin',
  'upstream/public/models/promontorio.bin',
  'assets/models/pass.bin.gz',
  'upstream/public/models/crinale.bin',
  'assets/models/bridges-first.bin.gz',
];

function tierName(quality) {
  return typeof quality === 'string' ? quality : quality?.name ?? 'high';
}

export function stradaWalkingGroundHeight(survey, station, lateral) {
  if (Math.abs(lateral) <= ROAD_WALKING_HALF_WIDTH_METERS) {
    return survey.roadPoint(station, lateral, -0.00117 * lateral * lateral).y;
  }
  const parent = survey.roadPoint(station, lateral);
  const socketHeight = survey.socketHeight(station, lateral, survey.heading(station), 0, 0);
  const vergeHeight = Number.isFinite(socketHeight) ? parent.y + socketHeight : survey.groundPoint(station, lateral).y;
  return Math.max(LAKE_WATER_LEVEL_METERS, vergeHeight);
}

function installAssetMap(baseUrl) {
  const path = file => new URL(`upstream/public/${file}`, baseUrl).href;
  const derived = file => new URL(`assets/surface/${file}`, baseUrl).href;
  const model = file => new URL(`assets/models/${file}`, baseUrl).href;
  const files = {
    'surface/weather.webp': derived('weather.webp'),
    'surface/chip.webp': derived('chip.webp'),
    'surface/fields.webp': derived('fields.webp'),
    'surface/bark.webp': derived('bark.webp'),
    'surface/schist.webp': derived('schist.webp'),
    'surface/slate.webp': derived('slate.webp'),
    'surface/groves.webp': derived('groves.webp'),
    'surface/treeline.webp': derived('treeline.webp'),
    'surface/luce.webp': derived('luce.webp'),
    'surface/tramonto.webp': derived('tramonto.webp'),
    'surface/aretes.webp': derived('aretes.webp'),
    'surface/botany.webp': derived('botany.webp'),
    'surface/bosco.bin': path('surface/bosco.bin'),
    'surface/onda.bin': path('surface/onda.bin'),
    'surface/bridges.webp': derived('bridges.webp'),
    'models/pass.bin': model('pass.bin.gz'),
    'models/lago.bin': path('models/lago.bin'),
    'models/promontorio.bin': path('models/promontorio.bin'),
    'models/crinale.bin': path('models/crinale.bin'),
    'models/bridges.bin': model('bridges-first.bin.gz'),
  };
  globalThis.__stradaFiles = { ...(globalThis.__stradaFiles ?? {}), ...files };
}


// Native module workers do not inherit the page import map, while the upstream generation graph
// imports the bare specifier `three`. Rewrite the small, acyclic worker dependency graph into Blob
// modules at runtime. This keeps upstream/ byte-identical but still moves road/scatter/soil work
// off the first-person frame thread.
async function createLandscapeWorker(baseUrl) {
  const root = new URL('upstream/src/', baseUrl);
  const entry = 'scatter-worker.js';
  const vendorThree = new URL('/vendor/three/three.module.js', globalThis.location?.origin ?? baseUrl).href;
  const modulePattern = /(?<![\w$])((?:import\s+(?:[^'";]+?\s+from\s*)?|export\s+[^'";]+?\s+from\s*))(['"])([^'"]+)\2/gs;
  const resolveModule = (from, specifier) => {
    const parts = from.split('/').slice(0, -1);
    for (const part of specifier.split('/')) {
      if (!part || part === '.') continue;
      if (part === '..') parts.pop();
      else parts.push(part);
    }
    return parts.join('/');
  };
  const sources = new Map(), dependencies = new Map(), inflight = new Map();
  const visit = async file => {
    if (sources.has(file)) return;
    if (!inflight.has(file)) {
      inflight.set(file, (async () => {
        const response = await fetch(new URL(file, root));
        if (!response.ok) throw new Error(`[strada] worker module ${file} returned HTTP ${response.status}`);
        const source = await response.text();
        const local = [];
        for (const match of source.matchAll(modulePattern)) {
          const specifier = match[3];
          if (specifier.startsWith('.')) local.push(resolveModule(file, specifier));
        }
        sources.set(file, source);
        dependencies.set(file, local);
        await Promise.all(local.map(visit));
      })());
    }
    await inflight.get(file);
  };
  await visit(entry);

  const ordered = [], visiting = new Set(), visited = new Set();
  const place = file => {
    if (visited.has(file)) return;
    if (visiting.has(file)) throw new Error(`[strada] circular worker module dependency at ${file}`);
    visiting.add(file);
    for (const dependency of dependencies.get(file) ?? []) place(dependency);
    visiting.delete(file);
    visited.add(file);
    ordered.push(file);
  };
  place(entry);

  const blobUrls = new Map(), ownedUrls = [];
  for (const file of ordered) {
    const transformed = sources.get(file).replace(modulePattern, (statement, prefix, quote, specifier) => {
      let resolved = specifier;
      if (specifier === 'three') resolved = vendorThree;
      else if (specifier.startsWith('.')) resolved = blobUrls.get(resolveModule(file, specifier));
      if (!resolved) throw new Error(`[strada] unresolved worker module ${specifier} in ${file}`);
      return `${prefix}${quote}${resolved}${quote}`;
    });
    const url = URL.createObjectURL(new Blob([transformed], { type: 'text/javascript' }));
    blobUrls.set(file, url);
    ownedUrls.push(url);
  }
  return { url: blobUrls.get(entry), ownedUrls, moduleCount: ordered.length };
}

function makeMirrorTarget(width, height) {
  return new THREE.WebGLRenderTarget(width, height, {
    depthBuffer: true,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
  });
}

export async function create({ renderer, camera, breathe, disposeScene, quality: hostQuality, baseUrl, manifest }) {
  const quality = tierName(hostQuality);
  const debug = (message, detail) => console.debug('[strada]', message, detail ?? '');
  installAssetMap(baseUrl);

  const started = performance.now();
  const [
    lightModule,
    surfaceModule,
    roadModule,
    routeModule,
    landscapeModule,
    natureModule,
    basinModule,
    bridgesModule,
    crinaleModule,
    boscoModule,
    ondaModule,
    signageModule,
    soilViewModule,
    sunCacheModule,
    vergeGroundModule,
  ] = await Promise.all([
    import('./upstream/src/light.js'),
    import('./upstream/src/surface.js'),
    import('./upstream/src/road.js'),
    import('./upstream/src/route.js'),
    import('./landscape-local.js'),
    import('./nature-local.js'),
    import('./upstream/src/basin.js'),
    import('./upstream/src/bridges.js'),
    import('./upstream/src/crinale.js'),
    import('./upstream/src/bosco.js'),
    import('./upstream/src/onda.js'),
    import('./upstream/src/signage.js'),
    import('./upstream/src/soil-view.js'),
    import('./upstream/src/sun-cache.js'),
    import('./upstream/src/verge-ground.js'),
  ]);
  const {
    roadPoint, groundPoint, heading, grade, bank, mix, CHUNK, altitude,
  } = routeModule;
  const { fetchMaps, LightRig, makeSky, snapShadow } = lightModule;
  debug('modules loaded', { ms: Math.round(performance.now() - started) });

  const textureNames = [
    'weather.webp', 'chip.webp', 'fields.webp', 'bark.webp', 'schist.webp', 'slate.webp', 'groves.webp',
    'treeline.webp', 'luce.webp', 'tramonto.webp', 'aretes.webp', 'botany.webp',
  ];
  const [maps, habitat, bosco, onda] = await Promise.all([
    fetchMaps(textureNames),
    natureModule.habitatData(),
    boscoModule.boscoData(),
    ondaModule.ondaData(),
  ]);
  maps.signs = { value: signageModule.signage() };
  maps.bosco = { value: bosco };
  maps.onda = { value: onda };
  debug('surface and habitat data loaded', { textures: Object.keys(maps).length });
  await breathe();

  const rig = new LightRig(maps);
  rig.style = 'afternoon';
  rig.weather = 0; // Original changing climate: the lake section starts wet but without rain cover.
  const uniforms = rig.u;
  const scene = new THREE.Scene();
  scene.name = 'Strada · Lago di Sera and the first viaduct';

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = false;
  renderer.setClearColor(0x89949e, 1);

  const oldCameraMask = camera.layers.mask;
  for (const layer of [1, 3, 4, 6, 7]) camera.layers.enable(layer);
  camera.near = Math.min(camera.near, 0.18);
  camera.far = Math.max(camera.far, 6600);
  camera.updateProjectionMatrix();

  const view = {
    label: 'Walk', probe: quality === 'critical' ? 160 : 224,
    shadow: quality === 'high' ? 1536 : quality === 'critical' ? 768 : 1024,
    density: quality === 'critical' ? 0.48 : quality === 'low' ? 0.76 : 0.92,
    ahead: quality === 'critical' ? 320 : 430,
    back: 180,
    // Upstream dissolves tree crowns at 30–64 m, which suits a 100 km/h corridor. Walking the same
    // hillside puts the dissolve band in view: its ordered dither reads as halftone dots and the
    // slope beyond it loses its trees. Keep the solid crowns out past the walking sightline.
    forest: quality === 'critical' ? 150 : 260,
    crown: quality === 'critical' ? 120 : 240,
    limbs: quality === 'critical' ? 26 : 48,
    stone: quality === 'critical' ? 80 : 130,
    verge: quality === 'critical' ? 0.65 : 1,
    road: 6, rear: 2,
    sight: quality === 'critical' ? 300 : 410,
  };
  uniforms.sight.value = view.sight;

  const landscape = new landscapeModule.Landscape();
  // upstream/src/landscape.js expects Vite's `?worker&inline` import syntax. The host serves native
  // ES modules instead, so construct the same module worker explicitly and mirror Landscape's small
  // message protocol. Failure deliberately leaves the original synchronous fallback intact.
  let landscapeWorker = null, landscapeWorkerUrls = [];
  try {
    const generatedWorker = await createLandscapeWorker(baseUrl);
    landscapeWorkerUrls = generatedWorker.ownedUrls;
    landscapeWorker = new Worker(generatedWorker.url, { type: 'module' });
    landscapeWorker.onmessage = ({ data: { kind, index, data } }) => {
      landscape.busy = false;
      if (landscape.contains(kind, index) && !landscape[kind].has(index)) landscape[kind].set(index, data);
      landscape.advance();
    };
    landscapeWorker.onerror = error => {
      console.warn('[strada] landscape worker unavailable; using synchronous generation', {
        message: error.message ?? 'module loading failed', filename: error.filename ?? '', line: error.lineno ?? 0,
      });
      landscapeWorker?.terminate();
      landscapeWorker = null;
      landscape.worker = null;
    };
    landscape.worker = landscapeWorker;
    debug('landscape worker graph ready', { modules: generatedWorker.moduleCount });
  } catch (error) {
    console.warn('[strada] landscape worker could not start; using synchronous generation', error);
    landscapeWorker = null;
  }
  landscape.configure(view);
  // SoilView installs soilMap/soilFrame into the shared uniform bag. That must happen before
  // surfaceMaterials() and Nature() spread the bag into their ShaderMaterials: three.js allocates
  // texture units for sampler declarations that have no backing material uniform as unit zero,
  // which otherwise collides with the shadow-depth sampler and makes instanced draws invalid.
  const soil = new soilViewModule.SoilView(uniforms);
  const materials = surfaceModule.surfaceMaterials(uniforms);
  const nature = new natureModule.Nature(habitat, uniforms, landscape);
  // The upstream road shader projects the absent car's body and tyres at playerPos.
  // Keep playerPos for vegetation streaming, but remove its car-specific lighting/AO.
  const roadShader = materials.road;
  roadShader.fragmentShader = roadShader.fragmentShader.replace(
    'vec3 artificial=localLight(P,playerPos,playerDir,brakePower,max(inside,lampsOn),grain,lampOutput[0],ao);',
    'ao=1.; vec3 artificial=vec3(0.);',
  );
  // Settled leaves implement a second copy of the vehicle contact shadow.
  // Patch the adapter-created materials, not the upstream sources.
  function removeVehicleLeafShadow(root) {
    root.traverse(object => {
      for (const material of [].concat(object.material ?? [])) {
        const shader = material?.fragmentShader;
        if (!shader?.includes('if(settled>.01&&dot(delta,delta)<256.)')) continue;
        material.fragmentShader = shader.replace('if(settled>.01&&dot(delta,delta)<256.)', 'if(false)');
        material.needsUpdate = true;
      }
    });
  }
  nature.view = view;
  nature.density = view.density;
  scene.add(nature.root);

  const sky = makeSky(uniforms);
  scene.add(sky);

  const chunkRoot = new THREE.Group();
  chunkRoot.name = 'Strada procedural road corridor';
  scene.add(chunkRoot);
  for (let index = SEGMENT_FIRST_CHUNK; index <= SEGMENT_LAST_CHUNK; index++) {
    const chunkStarted = performance.now();
    const chunk = roadModule.corridor(index * CHUNK, materials, roadModule.roadData(index * CHUNK));
    chunkRoot.add(chunk);
    debug('road corridor chunk built', { index, ms: Math.round(performance.now() - chunkStarted) });
    await breathe();
  }

  const [basin, bridges, crinale] = await Promise.all([
    basinModule.loadBasin(uniforms),
    bridgesModule.loadBridges(uniforms),
    crinaleModule.loadCrinale(uniforms),
  ]);
  basin.crossings = bridges.root;
  scene.add(basin.root, bridges.root, crinale.root);
  debug('lake, viaduct and ridge surveys loaded');
  await breathe();

  // Store environment roots for lateral offset
  // Note: nature.root (vegetation) is excluded because it uses world-space coordinates
  // that are not compatible with simple group offsetting
  const environmentRoots = [basin.root, bridges.root, crinale.root];

  // A low-resolution planar mirror is enough for the wet asphalt projection. It refreshes only
  // after meaningful walking movement; the projection matrix remains world-space between refreshes.
  const mirrorTarget = makeMirrorTarget(quality === 'critical' ? 320 : 512, quality === 'critical' ? 180 : 288);
  mirrorTarget.texture.name = 'Strada / wet road reflection';
  uniforms.mirrorMap.value = mirrorTarget.texture;
  const mirrorCamera = new THREE.PerspectiveCamera();
  mirrorCamera.layers.enable(3);
  mirrorCamera.layers.enable(4);

  const shadowCamera = new THREE.OrthographicCamera(-55, 55, 33, -33, 1, 238);
  const sunCache = new sunCacheModule.SunCache();
  sunCache.resolution = view.shadow;
  const shadowDepth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  shadowDepth.colorWrite = false;

  // Centreline samples used both for walking height and for mapping the host camera back to the
  // road-station coordinate expected by the original shaders and streaming systems.
  const stationFirst = 350, stationLast = 1160;
  const line = [];
  for (let d = stationFirst; d <= stationLast; d += 1) {
    const p = roadPoint(d);
    line.push({ d, x: p.x, y: p.y, z: p.z });
  }
  function stationAt(x, z) {
    let best = 0, bestDistance = Infinity;
    for (let i = 0; i < line.length; i++) {
      const dx = x - line[i].x, dz = z - line[i].z;
      const distance = dx * dx + dz * dz;
      if (distance < bestDistance) { bestDistance = distance; best = i; }
    }
    // Project onto the two adjacent centreline segments, instead of quantizing to 1 m
    // stations. Continuous height is important for both walking and the contact shadow.
    let station = line[best].d;
    for (const index of [best - 1, best]) {
      const a = line[index], b = line[index + 1];
      if (!a || !b) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
      const distance = (x - a.x - t * dx) ** 2 + (z - a.z - t * dz) ** 2;
      if (distance <= bestDistance) { bestDistance = distance; station = a.d + t; }
    }
    return station;
  }
  function lateralAt(d, x, z) {
    const center = roadPoint(d);
    const angle = heading(d);
    return (x - center.x) * Math.cos(angle) + (z - center.z) * Math.sin(angle);
  }
  function groundAt(x, z) {
    const station = stationAt(x, z);
    const lateral = lateralAt(station, x, z);
    return stradaWalkingGroundHeight({
      roadPoint, groundPoint, heading, socketHeight: vergeGroundModule.socketHeight,
    }, station, lateral);
  }
  // The south entrance is on the hillside, about 59 m above the lake (scene y=0).
  // Anchor the atlas floor to that fixed walking surface rather than to water level.
  const southEdge = manifest.plot.edges.south * manifest.plot.frame.unitsPerMeter;
  const groundDatum = groundAt(SPAWN[0] + Math.sin(PLOT_YAW) * southEdge, SPAWN[1] + Math.cos(PLOT_YAW) * southEdge);

  let lightMark = -Infinity;
  function renderSun(plan) {
    const center = roadPoint(plan.anchor + 28, 0, 3.8);
    const direction = uniforms.sun.value.clone();
    direction.y = mix(0.537, 0.354, uniforms.dusk.value);
    shadowCamera.position.copy(center).addScaledVector(direction, 116);
    shadowCamera.lookAt(center);
    shadowCamera.updateMatrixWorld();
    snapShadow(shadowCamera, plan.target.width, plan.target.height);
    plan.vp.multiplyMatrices(shadowCamera.projectionMatrix, shadowCamera.matrixWorldInverse);

    const overridePrevious = scene.overrideMaterial;
    const clockPrevious = uniforms.clock.value;
    const skyWasVisible = sky.visible;
    scene.overrideMaterial = shadowDepth;
    sky.visible = false;
    uniforms.clock.value = plan.phase;
    renderer.setRenderTarget(plan.target);
    shadowCamera.layers.set(0);
    renderer.render(scene, shadowCamera);
    shadowCamera.layers.set(3);
    nature.selectPass(3);
    scene.overrideMaterial = nature.depth;
    renderer.autoClear = false;
    renderer.render(scene, shadowCamera);
    renderer.autoClear = true;
    uniforms.clock.value = clockPrevious;
    scene.overrideMaterial = overridePrevious;
    sky.visible = skyWasVisible;
    nature.selectPass(0);
    renderer.setRenderTarget(null);
    if (plan.complete(uniforms)) lightMark = plan.anchor;
  }

  const mirrorPosition = new THREE.Vector3(Infinity, 0, 0);
  let mirrorHeading = Infinity;
  function renderMirror(d, force = false) {
    const movement = camera.position.distanceToSquared(mirrorPosition);
    const headingChange = Math.abs(heading(d) - mirrorHeading);
    if (!force && movement < 2.1 && headingChange < 0.045) return;
    mirrorPosition.copy(camera.position);
    mirrorHeading = heading(d);

    const direction = new THREE.Vector3(Math.sin(heading(d)), 0, -Math.cos(heading(d)));
    const lateral = new THREE.Vector3(-direction.z, 0, direction.x);
    const normal = new THREE.Vector3(0, 1, 0)
      .addScaledVector(direction, -grade(d))
      .addScaledVector(lateral, -bank(d))
      .normalize();
    const plane = roadPoint(d);
    const height = camera.position.clone().sub(plane).dot(normal);
    mirrorCamera.position.copy(camera.position).addScaledVector(normal, -2 * height);
    mirrorCamera.up.set(0, 1, 0).applyQuaternion(camera.quaternion).reflect(normal);
    const viewDirection = camera.getWorldDirection(new THREE.Vector3()).reflect(normal);
    mirrorCamera.lookAt(viewDirection.add(mirrorCamera.position));
    mirrorCamera.fov = camera.fov + 4;
    mirrorCamera.aspect = camera.aspect;
    mirrorCamera.near = camera.near;
    mirrorCamera.far = camera.far;
    mirrorCamera.updateProjectionMatrix();
    mirrorCamera.updateMatrixWorld();
    uniforms.mirrorVP.value.multiplyMatrices(mirrorCamera.projectionMatrix, mirrorCamera.matrixWorldInverse);

    uniforms.passId.value = 1;
    nature.selectPass(1);
    renderer.setRenderTarget(mirrorTarget);
    renderer.render(scene, mirrorCamera);
    renderer.setRenderTarget(null);
    uniforms.passId.value = 0;
    nature.selectPass(0);
  }

  // Prime the walking-height, vegetation and reflection state before the first visible frame.
  const initialStation = START_STATION;
  rig.update(initialStation, 0);
  uniforms.playerPos.value.copy(roadPoint(initialStation));
  uniforms.eyePos.value.copy(camera.position);
  nature.populate(initialStation, true, false, false, camera);
  removeVehicleLeafShadow(nature.root);
  nature.selectPass(0);
  soil.update(landscape, initialStation);
  debug('initial vegetation and contact field ready', {
    station: initialStation,
    ms: Math.round(performance.now() - started),
  });

  // For neighbor connections: shift road chunks based on cell position
  // Vertical (j): shift station range along road's long axis
  // Horizontal (i): shift entire scene laterally perpendicular to road
  const ROAD_CHUNKS_PER_CELL = 8; // 640m = plot depth - buffer
  const LATERAL_OFFSET_PER_CELL = 130; // plot width in meters
  let currentChunkOffset = -1; // Initialize to -1 to force rebuild on first frame
  let currentLateralOffset = null;
  let currentVerticalOffset = null;


  let forcePasses = true;
  let lastStation = initialStation;
  let lastReflectionRefresh = -Infinity;
  // Both wet-road and lake reflections are planar scene renders. At a portal edge the same shared
  // instance can be posed twice in one host frame, which otherwise invalidates those passes back and
  // forth. Critical quality keeps them visually coherent but refreshes them on a coarse time cadence.
  return {
    groundAt,
    shadowGroundAt: (x, z) => { const y = groundAt(x, z); return y > LAKE_WATER_LEVEL_METERS ? y : null; },
    groundDatum,
    // Render The Narrows impostor at lake water level for correct water surface alignment
    // The Narrows exports LAKE_SURFACE_ATLAS_METERS = 0 (lake surface at floor level)
    impostorEyeHeight: (worldId, ni, nj, neighborGroundDatum) => {
      if (worldId !== 'the-narrows') return null;
      // Both lakes are at atlas floor level 0. Return absolute eye height (water surface + eye height)
      return LAKE_WATER_LEVEL_METERS + EYE_HEIGHT_METERS;
    },
    // Use the final camera's actual depth buffer. Strada's sky is depthless;
    // the foliage shaders' cutouts, per-instance transforms and displaced
    // terrain are already evaluated by the colour pass, so nothing is guessed.
    coverageFromDepth: true,
    coverageExclude: [sky],
    frame({ time, qualityTier, i = 0, j = 0 }) {
      const liveTier = tierName(qualityTier ?? quality);
      const reflectionInterval = liveTier === 'critical' ? 2 : liveTier === 'low' ? 0.75 : liveTier === 'balanced' ? 0.25 : 0;
      const x = camera.position.x, z = camera.position.z;
      const d = stationAt(x, z);
      lastStation = d;

      // Shift road chunks based on cell position for continuous neighbor connections
      // Vertical (j): shift station range along road's long axis
      // Horizontal (i): shift entire scene laterally perpendicular to road
      // Only apply offsets when not in the base cell (i=0, j=0)
      if (i !== 0 || j !== 0) {
        const chunkOffset = j * ROAD_CHUNKS_PER_CELL; // Shift along j (north-south in atlas)
        const lateralOffset = i * LATERAL_OFFSET_PER_CELL; // Shift along i (east-west in atlas)

        // Calculate vertical offset to match elevation at cell center
        // Use the road's elevation at the spawn point as reference for each cell
        // Each cell shift corresponds to moving ROAD_CHUNKS_PER_CELL chunks along the road
        const spawnStation = START_STATION;
        const cellStationOffset = j * ROAD_CHUNKS_PER_CELL * CHUNK;
        const currentCellStation = spawnStation + cellStationOffset;
        const originalElevation = altitude(spawnStation);
        const currentElevation = altitude(currentCellStation);
        const verticalOffset = originalElevation - currentElevation;

        if (chunkOffset !== currentChunkOffset || lateralOffset !== currentLateralOffset || verticalOffset !== currentVerticalOffset) {
          // Rebuild road chunks with new offset
          // Remove old chunks
          while (chunkRoot.children.length > 0) {
            const child = chunkRoot.children[0];
            chunkRoot.remove(child);
            if (child.geometry) child.geometry.dispose();
            if (child.material) {
              if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
              else child.material.dispose();
            }
          }
          const shiftedFirstChunk = SEGMENT_FIRST_CHUNK + chunkOffset;
          const shiftedLastChunk = SEGMENT_LAST_CHUNK + chunkOffset;
          for (let index = shiftedFirstChunk; index <= shiftedLastChunk; index++) {
            const chunk = roadModule.corridor(index * CHUNK, materials, roadModule.roadData(index * CHUNK));
            chunkRoot.add(chunk);
          }
          // Apply lateral offset (horizontal chaining)
          chunkRoot.position.x = lateralOffset;
          // Apply vertical offset (elevation matching)
          chunkRoot.position.y = verticalOffset;
          currentChunkOffset = chunkOffset;
          currentLateralOffset = lateralOffset;
          currentVerticalOffset = verticalOffset;

          // Also offset environment (lake, bridges, ridge) for horizontal and vertical chaining
          // Note: vegetation (nature.root) is excluded because it uses world-space coordinates
          for (const root of environmentRoots) {
            root.position.x = lateralOffset;
            root.position.y = verticalOffset;
          }

          debug('road chunks shifted for cell', { i, j, chunkOffset, lateralOffset, verticalOffset, shiftedFirstChunk, shiftedLastChunk });
        }
      } else {
        // Base cell: ensure no offsets are applied
        chunkRoot.position.x = 0;
        chunkRoot.position.y = 0;
        for (const root of environmentRoots) {
          root.position.x = 0;
          root.position.y = 0;
        }
        currentChunkOffset = 0;
        currentLateralOffset = 0;
        currentVerticalOffset = 0;
      }

      rig.update(d, time);
      uniforms.eyePos.value.copy(camera.position);
      uniforms.playerPos.value.copy(camera.position);
      camera.getWorldDirection(uniforms.playerDir.value);
      uniforms.playerDir.value.y = 0;
      if (uniforms.playerDir.value.lengthSq() < 1e-6) uniforms.playerDir.value.set(0, 0, -1);
      uniforms.playerDir.value.normalize();
      uniforms.brakePower.value = 0;
      uniforms.lampsOn.value = Math.max(uniforms.under.value, uniforms.dusk.value * 0.62, uniforms.rainCloud.value * 0.895);

      nature.populate(d, forcePasses, false, false, camera);
      soil.update(landscape, d);
      bridges.update(d, view, false);
      crinale.update(d, view, false);

      const request = sunCache.begin(d, lightMark, 1, uniforms.clock.value, forcePasses, true);
      sunCache.advance(uniforms, d, uniforms.clock.value, !!request);
      if (request) renderSun(request);
      if (forcePasses || time - lastReflectionRefresh >= reflectionInterval) {
        renderMirror(d, forcePasses);
        basin.update(renderer, camera, forcePasses, false, view);
        lastReflectionRefresh = time;
      }
      renderer.setRenderTarget(null);

      uniforms.passId.value = 0;
      nature.selectPass(0);
      renderer.render(scene, camera);
      forcePasses = false;
    },
    dispose() {
      camera.layers.mask = oldCameraMask;
      landscapeWorker?.terminate();
      for (const url of landscapeWorkerUrls) URL.revokeObjectURL(url);
      mirrorTarget.dispose();
      basin.target.dispose();
      for (const target of sunCache.maps) target.dispose();
      // Override-only materials are not reachable by scene traversal, so the shared resource
      // collector cannot release their programs unless the adapter disposes them explicitly.
      shadowDepth.dispose();
      nature.depth.dispose();
      if (currentRoadChunks) {
        scene.remove(currentRoadChunks);
        currentRoadChunks.traverse((child) => {
          if (child.geometry) child.geometry.dispose();
          if (child.material) {
            if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
            else child.material.dispose();
          }
        });
      }
      // Reset environment positions before disposal
      for (const root of environmentRoots) {
        root.position.x = 0;
        root.position.y = 0;
      }
      // Reset chunk root position
      chunkRoot.position.x = 0;
      chunkRoot.position.y = 0;
      disposeScene(scene);
      debug('disposed', { station: Math.round(lastStation) });
    },
  };
}
