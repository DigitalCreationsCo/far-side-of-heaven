// Live-mutable runtime configuration backed by src/tuning.js defaults.
// Every engine subsystem reads defaults and runtime overrides from CONFIG (or explicit options).
import { TUNING_DEFAULTS } from './tuning.js';

export { TUNING_DEFAULTS };

const isPlainObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export function deepClone(value) {
  if (Array.isArray(value)) return value.map(deepClone);
  if (isPlainObject(value)) {
    const out = {};
    for (const [key, entry] of Object.entries(value)) out[key] = deepClone(entry);
    return out;
  }
  return value;
}

export function mergeDeep(target, patch) {
  if (!isPlainObject(patch)) return target;
  for (const [key, value] of Object.entries(patch)) {
    if (Array.isArray(value)) {
      target[key] = [...value];
    } else if (isPlainObject(value)) {
      if (!isPlainObject(target[key])) target[key] = {};
      mergeDeep(target[key], value);
    } else if (value !== undefined) {
      target[key] = value;
    }
  }
  return target;
}

export function createTuningConfig(overrides = null) {
  const config = deepClone(TUNING_DEFAULTS);
  if (overrides) mergeDeep(config, overrides);
  return config;
}

export const CONFIG = createTuningConfig();

const listeners = new Set();

export function subscribeConfig(listener) {
  if (typeof listener !== 'function') return () => {};
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notifyConfigChange(source = CONFIG) {
  for (const listener of [...listeners]) listener(source);
}

export function applyTuningConfig(nextConfig, target = CONFIG) {
  if (!isPlainObject(nextConfig)) return target;
  mergeDeep(target, nextConfig);
  if (target === CONFIG) notifyConfigChange(target);
  return target;
}

export function resetTuningConfig(target = CONFIG) {
  return applyTuningConfig(deepClone(TUNING_DEFAULTS), target);
}

const NUMBER_RULES = [
  ['position.i', { integer: true }],
  ['position.j', { integer: true }],
  ['position.fovDegrees', { min: 10, max: 160 }],
  ['position.eyeHeightMeters', { min: 0.05, max: 50 }],
  ['position.eyeFollowRate', { min: 0.01, max: 200 }],
  ['position.walkSpeed', { min: 0.01, max: 200 }],
  ['position.sprintFactor', { min: 1, max: 50 }],
  ['position.liftSpeed', { min: 0.01, max: 200 }],
  ['position.gravity', { min: 0.01, max: 100 }],
  ['position.terminalVelocityUpright', { min: 0.1, max: 200 }],
  ['position.terminalVelocityStreamlined', { min: 0.1, max: 200 }],
  ['position.playerHeightMeters', { min: 0.2, max: 10 }],
  ['position.physicsSubstepSeconds', { min: 0.0001, max: 0.1 }],
  ['position.waterEntrySpeed', { min: 0, max: 100 }],
  ['position.waterDragUpright', { min: 0, max: 100 }],
  ['position.waterDragStreamlined', { min: 0, max: 100 }],
  ['position.waterBuoyancy', { min: 0, max: 100 }],
  ['position.waterLinearDrag', { min: 0, max: 100 }],
  ['position.swimThrust', { min: 0, max: 100 }],
  ['position.stepDownMeters', { min: 0, max: 2 }],
  ['position.headBobMeters', { min: 0, max: 0.2 }],
  ['position.pitchLimit', { min: 0.1, max: Math.PI / 2 }],
  ['position.mouseSensitivity', { min: 0, max: 0.2 }],
  ['position.touchSensitivity', { min: 0, max: 0.2 }],
  ['position.arrowTurnSpeed', { min: 0, max: 20 }],
  ['position.pixelRatioMax', { min: 0.1, max: 4 }],
  ['position.pixelsMax', { min: 10000, max: 40000000 }],
  ['position.frameSecondsMax', { min: 0.001, max: 2 }],
  ['position.playerSaveIntervalMs', { min: 10, max: 60000 }],
  ['position.visibleWeightThreshold', { min: 0, max: 1 }],
  ['position.fpsEmaAlpha', { min: 0.001, max: 1 }],
  ['portal.impostorFadeSeconds', { min: 0.001, max: 30 }],
  ['portal.skyShiftSeconds', { min: 0.001, max: 30 }],
  ['portal.minNeighborRangeMeters', { min: 0, max: 10000 }],
  ['portal.edgeFadeFraction', { min: 0, max: 1 }],
  ['portal.circleClipSegments', { min: 8, max: 256, integer: true }],
  ['portal.boundaryEpsilon', { min: 1e-12, max: 1e-3 }],
  ['portal.bandMeters', { min: 0.1, max: 10000 }],
  ['portal.bandMaxFraction', { min: 0.01, max: 1 }],
  ['portal.revealSeconds', { min: 0.001, max: 30 }],
  ['portal.miniatureViewPadding', { min: 0.5, max: 10 }],
  ['portal.snapshotWaitFrameMs', { min: 1, max: 1000 }],
  ['portal.snapshotMaxWaitMs', { min: 10, max: 60000 }],
  ['compositor.coverageLogRange', { min: 8, max: 96, integer: true }],
  ['compositor.coverageInsideThreshold', { min: 0, max: 1 }],
  ['compositor.coverageEmptyThreshold', { min: 0, max: 1 }],
  ['compositor.reprojectionIterations', { min: 0, max: 16, integer: true }],
  ['compositor.rayEpsilon', { min: 1e-9, max: 0.1 }],
  ['compositor.originEpsilon', { min: 1e-12, max: 0.1 }],
  ['compositor.depthEpsilon', { min: 1e-9, max: 1 }],
  ['compositor.defaultFov', { min: 10, max: 160 }],
  ['compositor.snapshotMaxSize', { min: 32, max: 4096, integer: true }],
  ['compositor.maxSlots', { min: 1, max: 4, integer: true }],
  ['compositor.skyRevealMax', { min: 0, max: 2 }],
  ['compositor.opacityMultiplier', { min: 0, max: 2 }],
  ['compositor.skyOpacityMultiplier', { min: 0, max: 2 }],
  ['compositor.exteriorOpacityMultiplier', { min: 0, max: 2 }],
  ['compositor.neighborExteriorOpacityMultiplier', { min: 0, max: 2 }],
  ['compositor.debugMode', { min: 0, max: 5, integer: true }],
  ['performance.targetFps', { min: 5, max: 240 }],
  ['performance.maxRenderLayers', { min: 1, max: 4, integer: true }],
  ['performance.impostorOverscan', { min: 1, max: 3 }],
  ['performance.layerAlignmentThreshold', { min: -1, max: 1 }],
  ['performance.viewBoundsHeadingRad', { min: 0, max: Math.PI }],
  ['performance.viewBoundsPitchRad', { min: 0, max: Math.PI }],
  ['performance.viewBoundsDistanceMeters', { min: 0, max: 1000 }],
  ['performance.impostorUrgencyIntervalFactor', { min: 0, max: 0.99 }],
  ['performance.impostorUrgencyDistanceFactor', { min: 0, max: 0.99 }],
  ['performance.impostorUrgencyAngleFactor', { min: 0, max: 0.99 }],
  ['performance.impostorForceRefreshMultiplier', { min: 1, max: 100 }],
  ['performance.downgradeCooldownMs', { min: 0, max: 60000 }],
  ['performance.upgradeCooldownMs', { min: 0, max: 120000 }],
  ['performance.sampleWindow', { min: 1, max: 1000, integer: true }],
  ['performance.minSamples', { min: 1, max: 1000, integer: true }],
  ['performance.downgradeThreshold', { min: 0.5, max: 5 }],
  ['performance.upgradeThreshold', { min: 0.1, max: 2 }],
  ['streaming.edgeMeters', { min: 0, max: 1000 }],
  ['streaming.preloadLeadMeters', { min: 0, max: 10000 }],
  ['streaming.preloadEdgeFraction', { min: 0, max: 1 }],
  ['streaming.assetPrefetchLeadMeters', { min: 0, max: 10000 }],
  ['streaming.assetPrefetchEdgeFraction', { min: 0, max: 1 }],
  ['streaming.maxResidentWorlds', { min: 1, max: 16, integer: true }],
  ['streaming.maxAssetPrefetchWorlds', { min: 0, max: 16, integer: true }],
  ['host.snapshotLimit', { min: 0, max: 32, integer: true }],
  ['host.msaaSamples', { min: 0, max: 8, integer: true }],
  ['host.minTargetScale', { min: 0.01, max: 1 }],
  ['host.maxTargetScale', { min: 0.05, max: 1 }],
  ['host.defaultCameraFov', { min: 10, max: 160 }],
  ['host.defaultCameraNear', { min: 0.001, max: 100 }],
  ['host.defaultCameraFar', { min: 10, max: 1e7 }],
  ['host.cameraMatchEpsilonSq', { min: 1e-12, max: 1 }],
  ['host.outsideCoverageClass', { min: 0, max: 1 }],
  ['host.captureMiniatureSize', { min: 32, max: 2048, integer: true }],
];

function getAtPath(obj, path) {
  return path.split('.').reduce((acc, part) => (acc == null ? undefined : acc[part]), obj);
}

export function validateTuningConfig(candidate) {
  const problems = [];
  if (!isPlainObject(candidate)) return ['config must be a plain object'];
  const checkTemplate = (template, actual, prefix = '') => {
    for (const [key, expected] of Object.entries(template)) {
      const path = prefix ? `${prefix}.${key}` : key;
      const value = actual?.[key];
      if (Array.isArray(expected)) {
        if (!Array.isArray(value) || value.length !== expected.length || !value.every(item => typeof item === 'number' && Number.isFinite(item))) {
          problems.push(`${path} must be a ${expected.length}-element finite number array`);
        }
      } else if (isPlainObject(expected)) {
        if (!isPlainObject(value)) problems.push(`${path} must be an object`);
        else checkTemplate(expected, value, path);
      } else if (typeof expected === 'boolean') {
        if (typeof value !== 'boolean') problems.push(`${path} must be a boolean`);
      } else if (typeof expected === 'number') {
        if (typeof value !== 'number' || !Number.isFinite(value)) problems.push(`${path} must be a finite number`);
      }
    }
  };
  checkTemplate(TUNING_DEFAULTS, candidate);
  for (const [path, rule] of NUMBER_RULES) {
    const value = getAtPath(candidate, path);
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    if (rule.integer && !Number.isInteger(value)) problems.push(`${path} must be an integer`);
    if (rule.min !== undefined && value < rule.min) problems.push(`${path} must be >= ${rule.min}`);
    if (rule.max !== undefined && value > rule.max) problems.push(`${path} must be <= ${rule.max}`);
  }
  const haze = candidate?.compositor?.hazeColor;
  if (Array.isArray(haze) && haze.some(channel => channel < 0 || channel > 1)) {
    problems.push('compositor.hazeColor channels must be within [0, 1]');
  }
  if (candidate?.host?.minTargetScale > candidate?.host?.maxTargetScale) {
    problems.push('host.minTargetScale must be <= host.maxTargetScale');
  }
  if (candidate?.compositor?.coverageEmptyThreshold >= candidate?.compositor?.coverageInsideThreshold) {
    problems.push('compositor.coverageEmptyThreshold must be < compositor.coverageInsideThreshold');
  }
  return problems;
}

export function diffTuningConfigs(base, current, prefix = '') {
  const diffs = [];
  if (!isPlainObject(base) || !isPlainObject(current)) return diffs;
  for (const key of new Set([...Object.keys(base), ...Object.keys(current)])) {
    const path = prefix ? `${prefix}.${key}` : key;
    const left = base[key], right = current[key];
    if (Array.isArray(left) && Array.isArray(right)) {
      if (left.length !== right.length || left.some((v, idx) => !Object.is(v, right[idx]))) {
        diffs.push({ path, from: [...left], to: [...right] });
      }
    } else if (isPlainObject(left) && isPlainObject(right)) {
      diffs.push(...diffTuningConfigs(left, right, path));
    } else if (!Object.is(left, right)) {
      diffs.push({ path, from: left, to: right });
    }
  }
  return diffs;
}

const TUNING_HEADER = '// Canonical saved defaults for tunable engine parameters.\n'
  + '// Managed as strict JSON inside a single export so both runtime modules and dev tuning tools can read, diff, save, undo, and git-restore deterministically.\n'
  + 'export const TUNING_DEFAULTS = ';

export function formatTuningModuleSource(config) {
  const normalized = createTuningConfig(config);
  return `${TUNING_HEADER}${JSON.stringify(normalized, null, 2)};\n`;
}

export function parseTuningModuleSource(source) {
  const marker = 'export const TUNING_DEFAULTS =';
  const index = source.indexOf(marker);
  if (index < 0) throw new Error('src/tuning.js does not contain export const TUNING_DEFAULTS =');
  let body = source.slice(index + marker.length).trim();
  if (body.endsWith(';')) body = body.slice(0, -1).trim();
  const parsed = JSON.parse(body);
  return createTuningConfig(parsed);
}

if (import.meta.hot) {
  import.meta.hot.accept('./tuning.js', mod => {
    if (mod?.TUNING_DEFAULTS) applyTuningConfig(mod.TUNING_DEFAULTS, CONFIG);
  });
}
