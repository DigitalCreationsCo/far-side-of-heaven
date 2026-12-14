import {
  Color, DirectionalLight, HemisphereLight, MathUtils,
  PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { disposeModelAssets } from './dispose-model-assets.js';
import { createAssetLoader } from './foundry-runtime/asset-loader.js';
import { applyCharacterMaterials } from './foundry-runtime/character-materials.js';
import { disposeAvatar } from './foundry-runtime/dispose-avatar.js';
import { ExpressionDriver } from './foundry-runtime/expression-driver.js';
import { lights, makeStudio } from './foundry-runtime/lighting-presets.js';
import { applyFoundrySurface, fitFoundryLayers, foundryValues } from './foundry-look.js';
import { ModularAssembler, applyCustomization } from './foundry-runtime/modular-assembler.js';

const foundryEngine = 'foundry-modular-v1';
const cameraYaw = { front: 0, angle: Math.PI / 4, side: Math.PI / 2, full: .07 };

function relaxArms(model) {
  model.updateMatrixWorld(true);
  const start = new Vector3(), end = new Vector3(), aim = new Vector3();
  const parent = new Quaternion(), difference = new Quaternion(), world = new Quaternion();
  function direct(bone, child, x, z) {
    if (!bone?.parent || !child) return;
    bone.getWorldPosition(start);
    child.getWorldPosition(end);
    aim.set(x, -1, z).normalize();
    difference.setFromUnitVectors(end.sub(start).normalize(), aim);
    bone.getWorldQuaternion(world).premultiply(difference);
    bone.parent.getWorldQuaternion(parent).invert();
    bone.quaternion.copy(parent.multiply(world));
    bone.updateWorldMatrix(false, true);
  }
  for (const side of ['left', 'right']) {
    const upper = model.getObjectByName(side + 'UpperArm');
    const lower = model.getObjectByName(side + 'LowerArm');
    const hand = model.getObjectByName(side + 'Hand');
    const direction = side === 'left' ? 1 : -1;
    direct(upper, lower, direction * .24, -.06);
    direct(lower, hand, direction * .04, .19);
  }
}

export function keepApronCuffSkin(entry) {
  const { assembler } = entry;
  const top = assembler.parts.get('top');
  if (top?.item.id !== 'shop-apron' || top.variant === entry.apronVariant) return;
  if (!entry.apronVariant) {
    const skeleton = assembler.skeleton;
    const bindPosition = name => {
      const index = skeleton.bones.findIndex(bone => bone.name === name);
      return new Vector3().setFromMatrixPosition(skeleton.boneInverses[index].clone().invert());
    };
    const arms = ['left', 'right'].map(side => {
      const start = bindPosition(side + 'UpperArm');
      const axis = bindPosition(side + 'LowerArm').sub(start);
      return { start, projection: axis.divideScalar(axis.lengthSq()) };
    });
    const keep = new Set(), position = new Vector3();
    for (const mesh of assembler.body) {
      const attrs = mesh.geometry.attributes;
      if (!attrs._bodyindex) continue;
      for (let vertex = 0; vertex < attrs.position.count; vertex++) {
        const region = assembler.catalog.regions[Math.round(attrs._bodyregion.getX(vertex))];
        if (region !== 'upperArms' && region !== 'forearms') continue;
        position.fromBufferAttribute(attrs.position, vertex);
        const { start, projection } = arms[position.x >= 0 ? 0 : 1];
        // The shortened sleeve ends above the elbow in bind pose.
        if (position.sub(start).dot(projection) > .58) keep.add(Math.round(attrs._bodyindex.getX(vertex)));
      }
    }
    const hideVertexRanges = [];
    for (const [first, last] of top.variant.hideVertexRanges) {
      for (let id = first; id <= last; id++) {
        if (keep.has(id)) continue;
        const previous = hideVertexRanges.at(-1);
        if (previous?.[1] === id - 1) previous[1] = id;
        else hideVertexRanges.push([id, id]);
      }
    }
    entry.apronVariant = { ...top.variant, hideVertexRanges };
  }
  top.variant = entry.apronVariant;
  assembler.refresh();
}

export function createStage(container, catalog, { onBusy = () => {}, onError = () => {} } = {}) {
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const canvas = renderer.domElement;
  canvas.className = 'workbench-canvas';
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  canvas.setAttribute('aria-hidden', 'true');
  container.append(canvas);

  const scene = new Scene();
  scene.background = new Color(lights.studio.bg);
  const camera = new PerspectiveCamera(32, 1, .01, 150);
  const orbit = new OrbitControls(camera, canvas);
  orbit.enableDamping = true;
  orbit.dampingFactor = .12;
  orbit.enablePan = false;
  orbit.minDistance = .3;
  orbit.maxDistance = 12;
  orbit.minPolarAngle = .25;
  orbit.maxPolarAngle = Math.PI / 2 + .04;
  const loader = createAssetLoader(renderer, './dist/basis/');
  const msaa = renderer.getContext().getContextAttributes().antialias;
  const items = new Map(catalog.items.map(item => [item.id, item]));

  let view = null, sized = false, preset = 'full', light = 'studio', tone = 'aces';
  let request = null, processing = null, pending = null, disposed = false, busy = false;
  let studio = null, lightingReady = false;
  const studioReady = makeStudio(scene, renderer).then(result => {
    if (disposed) result.dispose();
    else { studio = result; studio.select(light, tone); }
  }).catch(error => {
    if (disposed) return;
    scene.add(new HemisphereLight(0xffffff, 0xcccccc, 1.5));
    const key = new DirectionalLight(0xfffbf7, 2);
    key.position.set(2.2, 3.1, 3.5);
    scene.add(key);
    onError(new Error('摄影棚灯光未能加载。', { cause: error }));
  }).finally(() => { lightingReady = true; });

  function frameCamera() {
    const height = view?.height ?? 1.7;
    const full = preset === 'full';
    // A fixed full-length frame keeps the floor and the scale constant across height edits.
    const referenceHeight = full ? (view && !view.assembler ? 2.2 : 1.9) : 1.7;
    const aim = full ? referenceHeight * .50 : height * .90;
    const tangent = Math.tan(MathUtils.degToRad(camera.fov / 2));
    const frameHeight = referenceHeight * (full ? 1.10 : .35);
    const frameWidth = referenceHeight * (full ? Math.max(.49, view?.widthRatio ?? 0) : .31);
    const distance = Math.max(frameHeight, frameWidth / camera.aspect) / (2 * tangent);
    const angle = cameraYaw[preset];
    orbit.target.set(0, aim, 0);
    camera.position.set(Math.sin(angle) * distance, aim + (full ? .055 : .02), Math.cos(angle) * distance);
    orbit.update();
  }

  function resize() {
    const width = container.clientWidth, height = container.clientHeight;
    if (disposed || !(width && height)) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (!sized) frameCamera();
    sized = true;
  }
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();
  frameCamera();

  let previousTime;
  renderer.setAnimationLoop(now => {
    const dt = previousTime === undefined ? 0 : Math.min((now - previousTime) / 1000, .05);
    previousTime = now;
    if (!container.clientWidth || !container.clientHeight) return;
    view?.tick(dt);
    orbit.update();
    renderer.render(scene, camera);
  });

  function markBusy(value) {
    if (busy === value) return;
    busy = value;
    onBusy(value);
  }

  function recordView() {
    container.dataset.ready = String(Boolean(view));
    container.dataset.parts = String(view?.assembler?.parts.size ?? 0);
    container.dataset.model = view?.modelId ?? '';
  }
  recordView();

  function outfitFor(body) {
    const { gender, appearance = {} } = body;
    const selected = new Map();
    const defaults = catalog.defaults[gender];
    const core = { ...(defaults.appearance?.items ?? defaults), ...appearance.items };
    for (const id of [...Object.values(core), ...(appearance.accessories ?? [])].filter(Boolean)) {
      const item = items.get(id);
      if (!item?.variants?.[gender]) throw new Error('此底模无法穿戴所选部件。');
      for (const [slot, previous] of selected) {
        if (item.excludes?.includes(slot) || previous.excludes?.includes(item.slot)) selected.delete(slot);
      }
      selected.set(item.slot, item);
    }
    return selected;
  }

  function applyFoundryLook(entry, body) {
    const { appearance = {}, height } = body;
    applyCustomization(entry.gltf, foundryValues(appearance, height), entry.baseHeight);
    keepApronCuffSkin(entry);
    fitFoundryLayers(entry.assembler);
    applyFoundrySurface(entry.assembler, appearance, entry.baseHeight);
  }

  function createFoundryView(gltf, body) {
    const root = gltf.scene;
    applyCharacterMaterials(root, { msaa });
    relaxArms(root);
    const assembler = new ModularAssembler(gltf, catalog, body.gender, loader, { msaa });
    const expression = new ExpressionDriver(gltf);
    const chest = root.getObjectByName('chest');
    const restChest = chest?.quaternion.clone();
    const breathOffset = new Quaternion(), chestAxis = new Vector3(1, 0, 0);
    let elapsed = 0;
    return {
      root, assembler, gltf, baseHeight: catalog.bodies[body.gender].height,
      tick(dt) {
        elapsed += dt;
        expression.clearOffsets();
        if (chest) chest.quaternion.copy(restChest).multiply(breathOffset.setFromAxisAngle(chestAxis, Math.sin(elapsed * 1.7) * .008));
        root.updateMatrixWorld(true);
        expression.tick(dt);
      },
      dispose() {
        assembler.dispose();
        disposeAvatar(gltf);
      },
    };
  }

  async function applyBody(selection) {
    const { body, key } = selection;
    const isActive = () => !disposed && request === selection;
    if (!body) {
      view?.dispose();
      view = null;
      recordView();
      return;
    }
    const modular = body.engine === foundryEngine;
    const outfit = modular ? outfitFor(body) : null;
    const replace = view?.key !== key;
    let next = view, gltf;
    try {
      if (replace) {
        markBusy(true);
        gltf = await loader.load(body.modelUrl);
        if (!isActive()) return;
        next = createFoundryView(gltf, body);
        gltf = null;
      }
      if (modular) {
        applyFoundryLook(next, body);
        const changes = [...outfit].filter(([slot, item]) => next.assembler.parts.get(slot)?.item.id !== item.id);
        const removed = [...next.assembler.parts.keys()].filter(slot => !outfit.has(slot));
        if (changes.length) {
          markBusy(true);
          // The update loop serializes requests, while unrelated slots can load together.
          const results = await Promise.allSettled(changes.map(([, item]) => next.assembler.equip(item.id)));
          if (!isActive()) return;
          const error = results.find(result => result.status === 'rejected');
          if (error) throw error.reason;
        }
        for (const slot of removed) next.assembler.remove(slot);
        if (changes.length || removed.length) applyFoundryLook(next, body);
      } else next.apply(body);
      const previousHeight = view?.height;
      next.height = body.height;
      next.modelId = body.modelId;
      if (replace) {
        next.key = key;
        view?.dispose();
        view = next;
        scene.add(view.root);
      }
      if (replace) frameCamera();
      else if (preset !== 'full' && previousHeight !== body.height) {
        // Track the face without losing the angle or zoom the user chose.
        const rise = (body.height - previousHeight) * .90;
        orbit.target.y += rise;
        camera.position.y += rise;
        orbit.update();
      }
      recordView();
    } finally {
      if (gltf) disposeModelAssets(gltf.scenes);
      if (next !== view) next?.dispose();
    }
  }

  async function processRequests() {
    try {
      while (request && !disposed) {
        const selection = processing = request;
        try {
          await applyBody(selection);
          selection.resolve();
        } catch (error) {
          if (request === selection && !disposed) {
            recordView();
            onError(error);
            selection.reject(error);
          } else selection.resolve();
        } finally {
          if (request === selection) request = null;
          processing = null;
        }
      }
    } finally {
      markBusy(false);
    }
  }

  function startRequests() {
    if (pending || disposed) return;
    pending = Promise.resolve().then(processRequests).finally(() => {
      pending = null;
      if (request) startRequests();
    });
  }

  return {
    setBody(body) {
      if (disposed) return Promise.resolve();
      if (request && request !== processing) request.resolve();
      const key = body ? [body.engine, body.gender, body.modelUrl].join('|') : null;
      const result = new Promise((resolve, reject) => {
        request = { body: body ? structuredClone(body) : null, key, resolve, reject };
      });
      startRequests();
      return result;
    },
    camera(name) {
      if (disposed || !Object.hasOwn(cameraYaw, name)) return;
      preset = name;
      frameCamera();
    },
    lighting(name, mapping) {
      if (disposed || !Object.hasOwn(lights, name) || !['aces', 'agx'].includes(mapping)) return;
      light = name;
      tone = mapping;
      studio?.select(light, tone);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      request?.resolve();
      request = null;
      observer.disconnect();
      renderer.setAnimationLoop(null);
      orbit.dispose();
      canvas.remove();
      const release = () => {
        view?.dispose();
        studio?.dispose();
        loader.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
      };
      if (!pending && lightingReady) release();
      else void Promise.allSettled([pending, studioReady]).then(release);
    },
  };
}
