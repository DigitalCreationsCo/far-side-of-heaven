// FreeBlock Day 2 — Standalone, UI-free Lego Slot Loader for modular 3D street worlds.
// Zero DOM coupling: integrates into any Three.js WebGPU / WebGL2 scene in ~5 lines.
import {
  Box3,
  Group,
  Matrix4,
  Vector3,
} from 'three';
import { cityStreetSigns } from './street-signs.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { disposeModelAssets } from './dispose-assets.js';

const DEFAULT_MANIFEST_URL = './worlds/assets/mercer/street-slots.json';
const DEFAULT_BASE_STREET_URL = './worlds/assets/mercer/mod_base_street.glb';
const DEG_TO_RAD = Math.PI / 180;

function resolveStaticAssetUrl(url) {
  if (typeof url !== 'string') return url;
  if (url.startsWith('/worlds/') && typeof document !== 'undefined' && document.baseURI) {
    return new URL(url.slice(1), document.baseURI).href;
  }
  return url;
}

// Extra proxy nodes attached to the Afterglow Bar slot on mod_base_street.glb.
const EXTRA_SLOT_PROXIES = {
  slot_afterglow_bar: ['proxy_afterglow_patio_1', 'proxy_afterglow_patio_2'],
};

const _vec = new Vector3();
const _mat = new Matrix4();
const _invRoot = new Matrix4();
const _rotMat = new Matrix4();

function clonePlain(value) {
  return JSON.parse(JSON.stringify(value));
}

function defaultTransform() {
  return {
    rotYDeg: 0,
    offsetX: 0,
    offsetZ: 0,
    scaleMultiplier: 1,
  };
}

function extractDimensions(slotSpec) {
  const dims = slotSpec?.dimensions || slotSpec;
  if (!dims || !Number.isFinite(dims.width) || !Number.isFinite(dims.depth) || !Number.isFinite(dims.height)) {
    throw new TypeError('autoFitToSlot requires slotSpec with finite { width, depth, height } dimensions.');
  }
  return {
    width: Math.max(0.01, Number(dims.width)),
    depth: Math.max(0.01, Number(dims.depth)),
    height: Math.max(0.01, Number(dims.height)),
  };
}

/**
 * Computes an exact vertex-level bounding box of `object3d` in its own
 * unscaled, untranslated coordinate frame (preserving its current rotation).
 */
export function computeObjectBounds(object3d, { includeInvisible = false } = {}) {
  const prevPos = object3d.position.clone();
  const prevScale = object3d.scale.clone();

  object3d.position.set(0, 0, 0);
  object3d.scale.set(1, 1, 1);
  object3d.updateMatrixWorld(true);

  _invRoot.copy(object3d.matrixWorld).invert();
  _rotMat.makeRotationFromQuaternion(object3d.quaternion);

  const box = new Box3();
  let meshCount = 0;

  object3d.traverse(node => {
    if (!node.isMesh) return;
    if (!includeInvisible && !node.visible) return;
    const geom = node.geometry;
    if (!geom) return;
    meshCount++;

    _mat.copy(_rotMat).multiply(_invRoot).multiply(node.matrixWorld);
    const pos = geom.getAttribute('position');
    if (pos && pos.count > 0) {
      for (let i = 0; i < pos.count; i++) {
        _vec.fromBufferAttribute(pos, i).applyMatrix4(_mat);
        box.expandByPoint(_vec);
      }
    } else {
      if (!geom.boundingBox) geom.computeBoundingBox();
      if (geom.boundingBox) {
        const b = geom.boundingBox.clone().applyMatrix4(_mat);
        box.union(b);
      }
    }
  });

  object3d.position.copy(prevPos);
  object3d.scale.copy(prevScale);
  object3d.updateMatrixWorld(true);

  if (meshCount === 0 || box.isEmpty()) {
    box.set(new Vector3(-0.5, 0, -0.5), new Vector3(0.5, 1, 0.5));
  }
  return box;
}

/**
 * Uniformly scales and aligns `object3d` to sit cleanly inside a FreeBlock slot:
 * - X centered on 0 (within [-width / 2, +width / 2])
 * - Grounded on sidewalk floor (minY === 0)
 * - Z contained within [-depth, 0] (centered at -depth / 2 by default, or flush front when alignZ === 'front')
 */
export function autoFitToSlot(object3d, slotSpec, options = {}) {
  if (!object3d?.isObject3D) {
    throw new TypeError('autoFitToSlot expects a THREE.Object3D as its first argument.');
  }
  const { width, depth, height } = extractDimensions(slotSpec);
  const alignZ = options.alignZ === 'front' ? 'front' : 'center';
  const padding = Number.isFinite(options.padding) ? Math.max(0, options.padding) : 0;

  const targetW = Math.max(0.01, width - padding * 2);
  const targetD = Math.max(0.01, depth - padding * 2);
  const targetH = Math.max(0.01, height - padding);

  const rawBox = computeObjectBounds(object3d);
  const rawSize = rawBox.getSize(new Vector3());
  const rawCenter = rawBox.getCenter(new Vector3());

  const sx = rawSize.x > 1e-6 ? targetW / rawSize.x : Infinity;
  const sy = rawSize.y > 1e-6 ? targetH / rawSize.y : Infinity;
  const sz = rawSize.z > 1e-6 ? targetD / rawSize.z : Infinity;
  let scale = Math.min(sx, sy, sz);
  if (!Number.isFinite(scale) || scale <= 0) scale = 1;

  const tx = -rawCenter.x * scale;
  const ty = -rawBox.min.y * scale;
  const tz = alignZ === 'front'
    ? -padding - rawBox.max.z * scale
    : -depth / 2 - rawCenter.z * scale;

  object3d.scale.setScalar(scale);
  object3d.position.set(tx, ty, tz);
  object3d.updateMatrixWorld(true);

  const fittedMin = [
    rawBox.min.x * scale + tx,
    rawBox.min.y * scale + ty,
    rawBox.min.z * scale + tz,
  ];
  const fittedMax = [
    rawBox.max.x * scale + tx,
    rawBox.max.y * scale + ty,
    rawBox.max.z * scale + tz,
  ];

  return {
    scale,
    offset: [tx, ty, tz],
    fittedBounds: {
      min: fittedMin,
      max: fittedMax,
      size: [
        fittedMax[0] - fittedMin[0],
        fittedMax[1] - fittedMin[1],
        fittedMax[2] - fittedMin[2],
      ],
    },
  };
}

function isBlobLike(value) {
  return value && typeof value === 'object' && typeof value.arrayBuffer === 'function';
}

function isBinaryBuffer(value) {
  return value instanceof ArrayBuffer || ArrayBuffer.isView(value);
}

export class StreetSlotLoader {
  /**
   * @param {object} [options]
   * @param {object} [options.manifest] Pre-loaded street-slots.json object.
   * @param {string} [options.manifestUrl] URL to fetch street-slots.json when manifest is omitted.
   * @param {string} [options.baseStreetUrl] URL to base street GLB.
   * @param {GLTFLoader} [options.gltfLoader] Optional custom GLTFLoader instance.
   * @param {'proxy'|'hologram'} [options.emptyDisplay='proxy'] Whether empty slots restore street proxies or stay open for holograms.
   * @param {(obj: import('three').Object3D, ctx: object) => void} [options.onPrepareObject] Hook called on newly loaded/created objects (e.g. WebGPU normal upgrade, lights, doors).
   * @param {(slotId: string, state: object) => void} [options.onChange] Hook fired whenever a slot mounts, unmounts, or updates transform.
   */
  constructor(options = {}) {
    this.manifest = options.manifest ? clonePlain(options.manifest) : null;
    this.manifestUrl = options.manifestUrl || DEFAULT_MANIFEST_URL;
    this.baseStreetUrl = options.baseStreetUrl || DEFAULT_BASE_STREET_URL;
    this.emptyDisplay = options.emptyDisplay === 'hologram' ? 'hologram' : 'proxy';
    this.onPrepareObject = typeof options.onPrepareObject === 'function' ? options.onPrepareObject : null;
    this.onChange = typeof options.onChange === 'function' ? options.onChange : null;

    this._gltfLoader = options.gltfLoader || null;
    this._bufferCache = new Map();
    this._slotRecords = new Map();

    this.rootGroup = new Group();
    this.rootGroup.name = 'freeblock_street_world';
    this.baseStreetRoot = null;
    this._baseStreetOwned = false;
  }

  _getGLTFLoader() {
    if (!this._gltfLoader) {
      this._gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).register(cityStreetSigns);
    }
    return this._gltfLoader;
  }

  async loadManifest() {
    if (this.manifest) return this.manifest;
    const res = await fetch(resolveStaticAssetUrl(this.manifestUrl));
    if (!res.ok) {
      throw new Error(`Failed to fetch slot manifest ${this.manifestUrl}: ${res.status}`);
    }
    this.manifest = await res.json();
    return this.manifest;
  }

  async _fetchArrayBuffer(url) {
    const resolvedUrl = resolveStaticAssetUrl(url);
    if (this._bufferCache.has(resolvedUrl)) {
      // Return a fresh slice so GLTFLoader / Meshopt never detaches the cached buffer.
      return this._bufferCache.get(resolvedUrl).slice(0);
    }
    const res = await fetch(resolvedUrl);
    if (!res.ok) {
      throw new Error(`Failed to fetch GLB ${resolvedUrl}: ${res.status}`);
    }
    const buffer = await res.arrayBuffer();
    this._bufferCache.set(resolvedUrl, buffer);
    return buffer.slice(0);
  }

  async _parseGLB(buffer) {
    const loader = this._getGLTFLoader();
    const arrayBuffer = buffer instanceof ArrayBuffer
      ? buffer
      : buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
    const gltf = await loader.parseAsync(arrayBuffer, '');
    const wrapper = new Group();
    wrapper.add(gltf.scene);
    return { object: wrapper, scenes: gltf.scenes };
  }

  _ensureSlotRecords() {
    if (!this.manifest?.slots) {
      throw new Error('StreetSlotLoader manifest is not loaded. Call loadBaseStreet() or loadManifest() first.');
    }
    for (const spec of this.manifest.slots) {
      if (this._slotRecords.has(spec.id)) continue;

      const anchor = new Group();
      anchor.name = `slot_anchor_${spec.id}`;
      anchor.position.fromArray(spec.position);
      anchor.rotation.fromArray([...spec.rotationEulerRad, 'XYZ']);

      // Center pivot on the slot floor so rotation/scale & drop-spin stay centered inside the recess.
      const halfDepth = spec.dimensions.depth / 2;
      const pivotGroup = new Group();
      pivotGroup.name = `slot_pivot_${spec.id}`;
      pivotGroup.position.set(0, 0, -halfDepth);
      anchor.add(pivotGroup);

      const animGroup = new Group();
      animGroup.name = `slot_anim_${spec.id}`;
      pivotGroup.add(animGroup);

      const transformGroup = new Group();
      transformGroup.name = `slot_transform_${spec.id}`;
      animGroup.add(transformGroup);

      const slotLocalGroup = new Group();
      slotLocalGroup.name = `slot_local_${spec.id}`;
      slotLocalGroup.position.set(0, 0, halfDepth);
      transformGroup.add(slotLocalGroup);

      this.rootGroup.add(anchor);

      this._slotRecords.set(spec.id, {
        id: spec.id,
        spec: clonePlain(spec),
        anchor,
        pivotGroup,
        animGroup,
        transformGroup,
        slotLocalGroup,
        proxyNodes: [],
        mounted: false,
        moduleId: null,
        label: null,
        sourceType: null,
        sourceUrl: null,
        autoFitted: false,
        fitInfo: null,
        transform: defaultTransform(),
        object: null,
        scenes: null,
        mountToken: 0,
      });
    }
  }

  _bindStreetProxies(streetRoot) {
    const proxyMap = new Map();
    for (const rec of this._slotRecords.values()) {
      rec.proxyNodes = [];
      const names = new Set([rec.spec.proxyNodeName, ...(EXTRA_SLOT_PROXIES[rec.id] || [])].filter(Boolean));
      for (const name of names) proxyMap.set(name, rec);
    }

    streetRoot.traverse(node => {
      if (node.name === 'veh_templates') {
        node.visible = false;
        return;
      }
      const rec = proxyMap.get(node.name);
      if (rec) rec.proxyNodes.push(node);
    });

    for (const rec of this._slotRecords.values()) {
      this._syncProxyVisibility(rec);
    }
  }

  _syncProxyVisibility(rec, overrideRestoreProxy) {
    const shouldShowProxy = rec.mounted
      ? false
      : (typeof overrideRestoreProxy === 'boolean'
        ? overrideRestoreProxy
        : this.emptyDisplay === 'proxy');
    for (const node of rec.proxyNodes) {
      node.visible = shouldShowProxy;
    }
  }

  setEmptyDisplayMode(mode) {
    this.emptyDisplay = mode === 'hologram' ? 'hologram' : 'proxy';
    for (const rec of this._slotRecords.values()) {
      if (!rec.mounted) this._syncProxyVisibility(rec);
    }
  }

  /**
   * Attaches an already-created or already-loaded base street Object3D.
   */
  attachBaseStreet(streetObject, { owned = false } = {}) {
    this._ensureSlotRecords();
    if (this.baseStreetRoot) {
      this.rootGroup.remove(this.baseStreetRoot);
      if (this._baseStreetOwned) disposeModelAssets(this.baseStreetRoot);
    }
    this.baseStreetRoot = streetObject;
    this._baseStreetOwned = owned;
    this.rootGroup.add(streetObject);
    this._bindStreetProxies(streetObject);
    this.rootGroup.updateWorldMatrix(true, true);
    return this.rootGroup;
  }

  /**
   * Loads the slot manifest (if needed) and base street GLB, returning the root Group to add to a Three.js Scene.
   */
  async loadBaseStreet(urlOverride) {
    await this.loadManifest();
    this._ensureSlotRecords();

    const streetUrl = urlOverride || this.baseStreetUrl;
    const buffer = await this._fetchArrayBuffer(streetUrl);
    const { object } = await this._parseGLB(buffer);
    object.name = 'base_street_chassis';

    if (this.onPrepareObject) {
      this.onPrepareObject(object, {
        kind: 'base_street',
        moduleId: this.manifest.moduleId || 'mod_base_street',
        url: streetUrl,
      });
    }

    return this.attachBaseStreet(object, { owned: true });
  }

  _getRecord(slotId) {
    this._ensureSlotRecords();
    const rec = this._slotRecords.get(slotId);
    if (!rec) throw new RangeError(`Unknown slotId: ${slotId}`);
    return rec;
  }

  _snapshotState(rec) {
    return {
      slotId: rec.id,
      spec: clonePlain(rec.spec),
      mounted: rec.mounted,
      moduleId: rec.moduleId,
      label: rec.label,
      sourceType: rec.sourceType,
      sourceUrl: rec.sourceUrl,
      autoFitted: rec.autoFitted,
      fitInfo: rec.fitInfo ? clonePlain(rec.fitInfo) : null,
      transform: { ...rec.transform },
      object: rec.object,
      anchor: rec.anchor,
      animGroup: rec.animGroup,
      pivotGroup: rec.pivotGroup,
    };
  }

  getSlots() {
    this._ensureSlotRecords();
    return Array.from(this._slotRecords.values(), rec => this._snapshotState(rec));
  }

  getSlotState(slotId) {
    return this._snapshotState(this._getRecord(slotId));
  }

  autoFitToSlot(object3d, slotOrId, options = {}) {
    const slotSpec = typeof slotOrId === 'string' ? this._getRecord(slotOrId).spec : slotOrId;
    return autoFitToSlot(object3d, slotSpec, options);
  }

  _applyTransformToGroup(rec) {
    const { rotYDeg, offsetX, offsetZ, scaleMultiplier } = rec.transform;
    rec.transformGroup.position.set(offsetX, 0, offsetZ);
    rec.transformGroup.rotation.set(0, rotYDeg * DEG_TO_RAD, 0);
    rec.transformGroup.scale.setScalar(scaleMultiplier);
    rec.anchor.updateMatrixWorld(true);
  }

  /**
   * Mounts a module into `slotId` from:
   * - a GLB URL string
   * - a local File or Blob
   * - an ArrayBuffer / TypedArray
   * - a THREE.Object3D instance or procedural factory function `({ slot }) => Object3D`
   */
  async mountModule(slotId, source, options = {}) {
    const rec = this._getRecord(slotId);
    const spec = rec.spec;
    const token = ++rec.mountToken;

    let object = null;
    let scenes = null;
    let sourceType = 'object3d';
    let sourceUrl = null;
    let label = options.label || null;
    let moduleId = options.moduleId || null;

    if (typeof source === 'string') {
      sourceType = 'url';
      sourceUrl = source;
      const buffer = await this._fetchArrayBuffer(source);
      const parsed = await this._parseGLB(buffer);
      object = parsed.object;
      scenes = parsed.scenes;
      if (!moduleId) {
        const fileName = source.split('/').pop()?.replace(/\.glb$/i, '') || 'module';
        moduleId = fileName;
      }
      if (!label) label = source.split('/').pop() || moduleId;
    } else if (isBlobLike(source)) {
      sourceType = 'file';
      const fileName = typeof source.name === 'string' && source.name ? source.name : 'custom.glb';
      sourceUrl = `local:${fileName}`;
      const buffer = await source.arrayBuffer();
      const parsed = await this._parseGLB(buffer);
      object = parsed.object;
      scenes = parsed.scenes;
      if (!moduleId) moduleId = `custom_${fileName.replace(/[^a-z0-9_-]/gi, '_').toLowerCase()}`;
      if (!label) label = fileName;
    } else if (isBinaryBuffer(source)) {
      sourceType = 'buffer';
      sourceUrl = options.sourceUrl || 'buffer:custom.glb';
      const parsed = await this._parseGLB(source);
      object = parsed.object;
      scenes = parsed.scenes;
      if (!moduleId) moduleId = 'custom_buffer';
      if (!label) label = 'custom.glb';
    } else if (typeof source === 'function') {
      sourceType = 'procedural';
      const created = await source({ slot: clonePlain(spec) });
      object = created?.isObject3D ? created : created?.object;
      if (!object?.isObject3D) {
        throw new TypeError('Procedural module factory must return a THREE.Object3D or { object }.');
      }
      if (!moduleId) moduleId = object.userData?.moduleId || 'procedural_module';
      if (!label) label = object.userData?.label || moduleId;
      sourceUrl = `procedural:${moduleId}`;
    } else if (source?.isObject3D) {
      sourceType = 'object3d';
      object = source;
      if (!moduleId) moduleId = object.userData?.moduleId || object.name || 'object3d_module';
      if (!label) label = object.userData?.label || moduleId;
      sourceUrl = `object3d:${moduleId}`;
    } else {
      throw new TypeError('mountModule expects a URL string, File/Blob, ArrayBuffer, Object3D, or factory function.');
    }

    // Guard against superseded async mounts: dispose stale parsed assets immediately.
    if (token !== rec.mountToken) {
      disposeModelAssets(scenes ? [object, ...scenes] : object);
      return this._snapshotState(rec);
    }

    object.name = object.name || `mounted_${moduleId}`;

    if (this.onPrepareObject) {
      this.onPrepareObject(object, {
        kind: 'slot_module',
        slotId,
        spec: clonePlain(spec),
        moduleId,
        sourceType,
        sourceUrl,
      });
    }

    const isNativeMatch = Boolean(
      (moduleId && moduleId === spec.moduleId) ||
      (sourceUrl && sourceUrl === spec.moduleUrl),
    );
    const shouldAutoFit = options.autoFit === true
      ? true
      : options.autoFit === false
        ? false
        : !isNativeMatch && sourceType !== 'procedural';

    let fitInfo = null;
    if (shouldAutoFit) {
      fitInfo = autoFitToSlot(object, spec, {
        alignZ: options.alignZ || 'center',
        padding: options.padding ?? 0,
      });
    }

    // Detach previous mounted object (handing off to caller for exit animation if provided).
    this._detachMounted(rec, options.onDetach);

    rec.object = object;
    rec.scenes = scenes;
    rec.mounted = true;
    rec.moduleId = moduleId;
    rec.label = label;
    rec.sourceType = sourceType;
    rec.sourceUrl = sourceUrl;
    rec.autoFitted = shouldAutoFit;
    rec.fitInfo = fitInfo;

    if (!options.preserveTransform) {
      rec.transform = {
        ...defaultTransform(),
        ...(options.transform || {}),
      };
    } else if (options.transform) {
      rec.transform = { ...rec.transform, ...options.transform };
    }

    rec.slotLocalGroup.add(object);
    this._applyTransformToGroup(rec);
    this._syncProxyVisibility(rec);

    const state = this._snapshotState(rec);
    this.onChange?.(slotId, state);
    return state;
  }

  _detachMounted(rec, onDetach) {
    if (!rec.object) return;
    const oldObject = rec.object;
    const oldScenes = rec.scenes;
    rec.slotLocalGroup.remove(oldObject);
    rec.object = null;
    rec.scenes = null;

    const disposeOld = () => {
      disposeModelAssets(oldScenes ? [oldObject, ...oldScenes] : oldObject);
    };

    if (typeof onDetach === 'function') {
      onDetach({
        slotId: rec.id,
        object: oldObject,
        dispose: disposeOld,
        anchor: rec.anchor,
        pivotGroup: rec.pivotGroup,
      });
    } else {
      disposeOld();
    }
  }

  /**
   * Unmounts whatever is in `slotId`, releases GPU memory, and restores the street proxy or empty slot.
   */
  unmountSlot(slotId, options = {}) {
    const rec = this._getRecord(slotId);
    rec.mountToken++;
    this._detachMounted(rec, options.onDetach);

    rec.mounted = false;
    rec.moduleId = null;
    rec.label = null;
    rec.sourceType = null;
    rec.sourceUrl = null;
    rec.autoFitted = false;
    rec.fitInfo = null;
    rec.transform = defaultTransform();
    this._applyTransformToGroup(rec);
    this._syncProxyVisibility(rec, options.restoreProxy);

    const state = this._snapshotState(rec);
    this.onChange?.(slotId, state);
    return state;
  }

  /**
   * Runs autoFitToSlot on the currently mounted object and resets user transform offsets.
   */
  refitSlot(slotId, options = {}) {
    const rec = this._getRecord(slotId);
    if (!rec.mounted || !rec.object) return this._snapshotState(rec);

    rec.fitInfo = autoFitToSlot(rec.object, rec.spec, options);
    rec.autoFitted = true;
    rec.transform = {
      ...rec.transform,
      offsetX: 0,
      offsetZ: 0,
      scaleMultiplier: 1,
      ...(options.resetRotation ? { rotYDeg: 0 } : {}),
    };
    this._applyTransformToGroup(rec);

    const state = this._snapshotState(rec);
    this.onChange?.(slotId, state);
    return state;
  }

  /**
   * Applies incremental transform tweaks to a mounted slot.
   */
  setSlotTransform(slotId, patch = {}) {
    const rec = this._getRecord(slotId);
    if (Number.isFinite(patch.rotYDeg)) {
      rec.transform.rotYDeg = ((patch.rotYDeg % 360) + 360) % 360;
    }
    if (Number.isFinite(patch.offsetX)) {
      rec.transform.offsetX = Math.max(-6, Math.min(6, patch.offsetX));
    }
    if (Number.isFinite(patch.offsetZ)) {
      rec.transform.offsetZ = Math.max(-6, Math.min(6, patch.offsetZ));
    }
    if (Number.isFinite(patch.scaleMultiplier)) {
      rec.transform.scaleMultiplier = Math.max(0.1, Math.min(3.0, patch.scaleMultiplier));
    }
    this._applyTransformToGroup(rec);

    const state = this._snapshotState(rec);
    this.onChange?.(slotId, state);
    return { ...rec.transform };
  }

  /**
   * Exports a valid street-slots.json manifest reflecting current slot mappings & transform tweaks.
   */
  exportManifest() {
    this._ensureSlotRecords();
    const out = clonePlain(this.manifest);
    out.exportedAt = new Date().toISOString();
    out.slots = out.slots.map(baseSlot => {
      const rec = this._slotRecords.get(baseSlot.id);
      if (!rec) return baseSlot;
      return {
        ...baseSlot,
        mounted: rec.mounted,
        moduleId: rec.mounted ? rec.moduleId : null,
        moduleUrl: rec.mounted ? rec.sourceUrl : null,
        label: rec.mounted ? rec.label : null,
        autoFitted: rec.autoFitted,
        transform: { ...rec.transform },
      };
    });
    return out;
  }

  /**
   * Releases all mounted modules, base street assets, and cached binary buffers.
   */
  dispose() {
    for (const rec of this._slotRecords.values()) {
      rec.mountToken++;
      this._detachMounted(rec);
      rec.mounted = false;
    }
    if (this.baseStreetRoot) {
      this.rootGroup.remove(this.baseStreetRoot);
      if (this._baseStreetOwned) disposeModelAssets(this.baseStreetRoot);
      this.baseStreetRoot = null;
    }
    this._bufferCache.clear();
  }
}
