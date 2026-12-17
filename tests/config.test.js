import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CONFIG,
  TUNING_DEFAULTS,
  applyTuningConfig,
  createTuningConfig,
  diffTuningConfigs,
  formatTuningModuleSource,
  parseTuningModuleSource,
  resetTuningConfig,
  subscribeConfig,
  validateTuningConfig,
} from '../src/config.js';
import { bandMetersOf, blendAt, toWorldFrame } from '../src/atlas.js';
import { createBoundaryPlot, fadeBandsOf } from '../src/boundaries.js';
import { createCompositor } from '../src/compositor.js';
import { getQualityTier, impostorFov, QUALITY_TIERS, renderScaleForCell } from '../src/performance.js';
import { createStreamingPlan, preloadDepths } from '../src/streaming.js';
import { createPortalTransition, heightInScene, neighborRangeMeters, rasterReveal } from '../src/transitions.js';

afterEach(() => {
  resetTuningConfig();
});

describe('tuning config and validation', () => {
  it('validates defaults and rejects malformed values', () => {
    expect(validateTuningConfig(TUNING_DEFAULTS)).toEqual([]);
    const broken = createTuningConfig({
      compositor: {
        hazeColor: [0.5, 2, 0.5],
        coverageInsideThreshold: 0.2,
        coverageEmptyThreshold: 0.5,
      },
      host: { minTargetScale: 0.8, maxTargetScale: 0.4 },
      portal: { circleClipSegments: 4.5 },
    });
    const problems = validateTuningConfig(broken);
    expect(problems.join('\n')).toMatch(/hazeColor/);
    expect(problems.join('\n')).toMatch(/coverageEmptyThreshold/);
    expect(problems.join('\n')).toMatch(/minTargetScale/);
    expect(problems.join('\n')).toMatch(/circleClipSegments/);
    expect(validateTuningConfig(null)).toEqual(['config must be a plain object']);
  });

  it('diffs nested configs and round-trips src/tuning.js source formatting', () => {
    const modified = createTuningConfig({
      portal: { skyShiftSeconds: 3.1 },
      compositor: { hazeColor: [0.1, 0.2, 0.3] },
    });
    const diffs = diffTuningConfigs(TUNING_DEFAULTS, modified);
    expect(diffs).toEqual([
      { path: 'portal.skyShiftSeconds', from: 1.9, to: 3.1 },
      { path: 'compositor.hazeColor', from: [0.65, 0.69, 0.74], to: [0.1, 0.2, 0.3] },
    ]);
    const source = formatTuningModuleSource(modified);
    expect(parseTuningModuleSource(source)).toEqual(modified);
    expect(() => parseTuningModuleSource('export const OTHER = {};')).toThrow(/TUNING_DEFAULTS/);
  });

  it('notifies subscribers and syncs live QUALITY_TIERS on apply/reset', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeConfig(listener);
    applyTuningConfig({ performance: { tiers: { critical: { pixelScale: 0.35 } } } });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(QUALITY_TIERS[3].pixelScale).toBe(0.35);
    expect(getQualityTier('critical').pixelScale).toBe(0.35);
    resetTuningConfig();
    expect(QUALITY_TIERS[3].pixelScale).toBe(TUNING_DEFAULTS.performance.tiers.critical.pixelScale);
    unsubscribe();
  });
});

describe('live variable propagation across engine modules', () => {
  it('propagates portal, boundary, atlas and camera variables', () => {
    applyTuningConfig({
      position: { eyeHeightMeters: 2.5 },
      portal: {
        edgeFadeFraction: 0.3,
        minNeighborRangeMeters: 45,
        impostorFadeSeconds: 0.5,
        skyShiftSeconds: 4.0,
        bandMeters: 40,
        bandMaxFraction: 0.5,
        oneSided: true,
      },
    });
    expect(bandMetersOf(50)).toBe(25);
    expect(fadeBandsOf({ west: 100, east: 100, north: 100, south: 100 }).east).toBeCloseTo(30);
    expect(neighborRangeMeters(100, 1, 0)).toBe(45);
    const plot = createBoundaryPlot({ shape: { type: 'rect', center: [0, 0], width: 200, depth: 200 } }, {});
    expect(plot.bands.east).toBeCloseTo(30);
    expect(toWorldFrame({ origin: [0, 0], yaw: 0, unitsPerMeter: 1 }, { x: 0, z: 0 }, 0).y).toBeCloseTo(2.5);
    expect(heightInScene({ datum: 10, unitsPerMeter: 2 }, 1, 0)).toBeCloseTo(17);

    const portal = createPortalTransition(() => 100);
    portal({ i: 0, j: 0, u: 0.6, v: 0 }, 0);
    const mid = portal({ i: 0, j: 0, u: 0.6, v: 0 }, 250);
    expect(mid.blend.slots.find(s => s.i === 1)?.weight).toBeCloseTo(0.5);
    const runtime = {};
    expect(rasterReveal(runtime, { presentable: true, dt: 0 })).toBe(0);
    expect(rasterReveal(runtime, { presentable: true, dt: 0.25 })).toBeCloseTo(0.5);
    const blend = blendAt({ i: 0, j: 0, u: 0.9, v: 0 }, () => 100);
    expect(blend.slots.find(s => s.i === 0 && s.j === 0).weight).toBe(1);
  });

  it('propagates compositor uniforms, multipliers, debugMode and shader recompilation', () => {
    const calls = [];
    const renderer = {
      render(scene) { calls.push({ material: scene.children[0].material, target: this.target ?? null }); },
      setRenderTarget(target) { this.target = target; },
    };
    const compositor = createCompositor(renderer);
    const tex = { isTexture: true };
    compositor.configure({
      hazeColor: [0.2, 0.4, 0.6],
      opacityMultiplier: 0.5,
      debugMode: 2,
      coverageInsideThreshold: 0.8,
      coverageLogRange: 32,
    });
    compositor.draw([{ texture: tex, reveal: 1, weight: 1, i: 0, j: 0 }], { i: 0, j: 0 });
    const { material } = calls.at(-1);
    expect(material.uniforms.hazeColor.value.toArray()).toEqual([0.2, 0.4, 0.6]);
    expect(material.uniforms.opacity.value.toArray()).toEqual([0.5, 0, 0, 0]);
    expect(material.uniforms.debugMode.value).toBe(2);
    expect(material.fragmentShader).toContain('step(vec4(0.8), mask)');
    expect(material.fragmentShader).toContain('unpackRGBToDepth(hit.rgb) * 32.0');
    compositor.dispose();
  });

  it('propagates performance and streaming variables', () => {
    applyTuningConfig({
      performance: { impostorOverscan: 1.5, sameWorldUseCurrentScale: false },
      streaming: { preloadLeadMeters: 20, maxResidentWorlds: 2 },
    });
    expect(impostorFov(60)).toBeGreaterThan(80);
    expect(renderScaleForCell({ isCurrent: false, sameWorldAsCurrent: true, quality: { impostorScale: 0.5 } })).toBeCloseTo(0.75);
    const depths = preloadDepths({ halfSize: 200 });
    expect(depths.east).toBe(60);
    const atlas = { worldAt: (i, j) => ({ id: `${i},${j}`, halfSize: 200 }) };
    const plan = createStreamingPlan(atlas);
    const pos = { i: 0, j: 0, u: 0.9, v: 0.9 };
    const blend = { slots: [{ i: 0, j: 0, weight: 1, visible: true }, { i: 1, j: 0, weight: 0.5, visible: true }, { i: 0, j: 1, weight: 0.4, visible: true }] };
    expect(plan(pos, blend)).toHaveLength(2);
  });
});
