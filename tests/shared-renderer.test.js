import { describe, it, expect, vi } from 'vitest';
import { createRendererView, createWorldRendererState, beginWorldFrame, suspendWorldFrame, endWorldFrame } from '../src/shared-renderer.js';
import { setCurrentWorld, acquireRendererView } from '../src/host-context.js';

const vector = () => ({ set(x, y) { this.x = x; this.y = y; return this; }, copy(v) { return this.set(v.x, v.y); }, isVector4: false });
function fakeRenderer() {
  return {
    toneMapping: 0, toneMappingExposure: 1, outputColorSpace: 'srgb', autoClear: true, autoClearColor: true, autoClearDepth: true,
    autoClearStencil: true, sortObjects: true, localClippingEnabled: false, clippingPlanes: [], transmissionResolutionScale: 1,
    shadowMap: { enabled: false, type: 1, autoUpdate: true, needsUpdate: false, extra: 1 },
    target: null, info: { render: {} },
    setRenderTarget: vi.fn(function (target) { this.target = target; }), getRenderTarget() { return this.target; },
    setClearColor: vi.fn(), setClearAlpha: vi.fn(), render: vi.fn(), clear: vi.fn(), setSize: vi.fn(), setAnimationLoop: vi.fn(),
  };
}
const output = () => ({ width: 640, height: 360, viewport: { set: vi.fn(), copy: vi.fn() }, scissor: { set: vi.fn(), copy: vi.fn() }, scissorTest: false });

describe('createRendererView', () => {
  it('requires a renderer', () => expect(() => createRendererView(null, createWorldRendererState(), {})).toThrow(/required/));

  it('maps the screen to the world output and hides it from the world', () => {
    const renderer = fakeRenderer(), target = output(), state = createWorldRendererState();
    const view = createRendererView(renderer, state, { getOutput: () => target });
    view.setRenderTarget(null);
    expect(renderer.target).toBe(target);
    expect(view.getRenderTarget()).toBeNull();
    const other = {}; view.setRenderTarget(other);
    expect(view.getRenderTarget()).toBe(other);
    expect(view.getSize(vector())).toMatchObject({ x: 640, y: 360 });
    expect(view.getDrawingBufferSize(vector())).toMatchObject({ x: 640, y: 360 });
    expect(view.getPixelRatio()).toBe(1);
    view.setViewport(1, 2, 3, 4); view.setViewport({ isVector4: true });
    view.setScissor(1, 2, 3, 4); view.setScissor({ isVector4: true }); view.setScissorTest(true);
    expect(target.viewport.set).toHaveBeenCalledWith(1, 2, 3, 4);
    expect(target.scissor.copy).toHaveBeenCalled();
    expect(target.scissorTest).toBe(true);
  });

  it('throws when drawing to the screen without an output', () => {
    const view = createRendererView(fakeRenderer(), createWorldRendererState(), { getOutput: () => null });
    expect(() => view.setRenderTarget(null)).toThrow(/outside its frame/);
  });

  it('records state per world and ignores host-owned methods', () => {
    const renderer = fakeRenderer(), state = createWorldRendererState(), log = vi.fn();
    let owner = true;
    const view = createRendererView(renderer, state, { getOutput: output, isOwner: () => owner, log });
    view.toneMapping = 4; view.shadowMap.enabled = true; view.setClearColor({ isColor: true, getHex: () => 0xff }, 0.5);
    expect(state.properties.toneMapping).toBe(4); expect(renderer.toneMapping).toBe(4);
    expect(state.shadowMap.enabled).toBe(true); expect(state.clearColor).toBe(0xff);
    owner = false;
    view.toneMappingExposure = 2; view.shadowMap.type = 3; view.setClearAlpha(0.2); view.setClearColor(0x123);
    expect(renderer.toneMappingExposure).toBe(1); expect(renderer.shadowMap.type).toBe(1);
    expect(view.toneMappingExposure).toBe(2); expect(view.shadowMap.type).toBe(3);
    expect(state.clearAlpha).toBe(1); expect(state.clearColor).toBe(0x123);
    view.setSize(1, 2); view.setSize(3, 4);
    expect(renderer.setSize).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledTimes(1);
    const loop = () => {}; view.setAnimationLoop(loop);
    expect(state.animationLoop).toBe(loop); expect(renderer.setAnimationLoop).not.toHaveBeenCalled();
    expect(view.info).toBe(renderer.info);
  });

  it('takes the renderer back before drawing outside its frame', () => {
    const renderer = fakeRenderer(), takeOwnership = vi.fn();
    const view = createRendererView(renderer, createWorldRendererState(), { getOutput: output, isOwner: () => false, takeOwnership });
    view.clear(); view.shadowMap.extra = 2; view.custom = 1;
    expect(takeOwnership).toHaveBeenCalledTimes(3);
    expect(view.clear).toBe(view.clear);
  });

  it('lets the host steer top-level perspective cameras only', () => {
    const renderer = fakeRenderer(), adoptCamera = vi.fn();
    const view = createRendererView(renderer, createWorldRendererState(), { getOutput: output, adoptCamera });
    view.render({}, { isPerspectiveCamera: true, fov: 50 });
    view.render({}, { isPerspectiveCamera: true, fov: 90 });
    view.render({}, { isOrthographicCamera: true });
    expect(adoptCamera).toHaveBeenCalledTimes(1);
    expect(renderer.render).toHaveBeenCalledTimes(3);
  });
});

describe('world frames', () => {
  it('applies a world state, keeps consumed shadow updates and restores the host', () => {
    const renderer = fakeRenderer(), world = createWorldRendererState(), host = createWorldRendererState(), target = output();
    world.properties.toneMapping = 4; world.shadowMap.enabled = true; world.shadowMap.needsUpdate = true;
    beginWorldFrame(renderer, world, target);
    expect(renderer.toneMapping).toBe(4); expect(renderer.shadowMap.needsUpdate).toBe(true); expect(renderer.target).toBe(target);
    renderer.shadowMap.needsUpdate = false;
    suspendWorldFrame(renderer, world);
    expect(world.shadowMap.needsUpdate).toBe(false);
    endWorldFrame(renderer, host);
    expect(renderer.toneMapping).toBe(0); expect(renderer.shadowMap.enabled).toBe(false); expect(renderer.target).toBeNull();
  });
});

describe('host context', () => {
  it('hands out renderers only while a world is being created', () => {
    expect(() => acquireRendererView({})).toThrow(/only be constructed/);
    const world = { acquireRenderer: vi.fn(() => 'view') };
    setCurrentWorld(world);
    expect(acquireRendererView({ antialias: true })).toBe('view');
    expect(world.acquireRenderer).toHaveBeenCalledWith({ antialias: true });
    setCurrentWorld(null);
  });
});
