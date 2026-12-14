import {
  BoxGeometry,
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  Vector2,
} from 'three';

import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bakeStaticGeometry } from '../client/world/static-mesh-batch.js';

const ACCENT_HEX = 0x0071e3;
const HOVER_HEX = 0x3898ff;
const IDLE_HEX = 0xffffff;

function createBadgeTexture(numberText, selected, hovered) {
  const width = 128;
  const height = 64;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, width, height);
    const pad = 6;
    const w = width - pad * 2;
    const h = height - pad * 2;
    const r = h / 2;
    ctx.beginPath();
    ctx.roundRect(pad, pad, w, h, r);
    ctx.fillStyle = selected ? '#0071e3' : hovered ? '#1b6fd8' : 'rgba(24, 24, 28, 0.9)';
    ctx.fill();
    ctx.lineWidth = selected ? 3.5 : 2.5;
    ctx.strokeStyle = selected ? '#ffffff' : hovered ? '#ffffff' : 'rgba(255, 255, 255, 0.82)';
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 30px "Geist", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(numberText, width / 2, height / 2 + 1);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function createStudioSlotPicker(scene) {
  const root = new Group();
  root.name = 'Studio room slot picker';
  scene.add(root);

  const unitBox = new BoxGeometry(1, 1, 1);
  const raycaster = new Raycaster();
  const pointer = new Vector2();

  let entries = [];
  let pickTargets = [];
  let selectedId = null;
  let hoveredId = null;
  let visible = true;

  function clearEntries() {
    for (const entry of entries) {
      entry.frameGeometry.dispose();
      entry.frameMaterial.dispose();
      entry.proxyMaterial.dispose();
      entry.spriteMaterial.map?.dispose();
      entry.spriteMaterial.dispose();
    }
    root.clear();
    entries = [];
    pickTargets = [];
  }

  function refreshEntryVisual(entry) {
    const isSelected = entry.id === selectedId;
    const isHovered = !isSelected && entry.id === hoveredId;
    if (
      entry.renderedSelected === isSelected &&
      entry.renderedHovered === isHovered
    ) {
      return;
    }
    entry.renderedSelected = isSelected;
    entry.renderedHovered = isHovered;

    entry.frameMaterial.color.setHex(isSelected ? ACCENT_HEX : isHovered ? HOVER_HEX : IDLE_HEX);
    entry.frameMaterial.opacity = isSelected ? 0.96 : isHovered ? 0.8 : 0.36;

    const nextTexture = createBadgeTexture(`#${entry.ordinal}`, isSelected, isHovered);
    entry.spriteMaterial.map?.dispose();
    entry.spriteMaterial.map = nextTexture;
    entry.spriteMaterial.needsUpdate = true;

    const scale = isSelected ? 1.16 : isHovered ? 1.08 : 1.0;
    entry.sprite.scale.set(2.85 * scale, 1.42 * scale, 1);
  }

  function refreshAllVisuals() {
    for (const entry of entries) refreshEntryVisual(entry);
  }

  function setWorld(world) {
    clearEntries();
    if (!world?.roomSlots?.length) return;
    world.roomSlots.forEach((slot, index) => {
      const ordinal = index + 1;
      const slotGroup = new Group();
      slotGroup.name = `Slot picker · ${slot.id}`;
      const cx = slot.center?.x ?? slot.x;
      const cz = slot.center?.z ?? slot.z;
      const baseY = slot.y ?? 0;
      slotGroup.position.set(cx, baseY, cz);
      slotGroup.rotation.y = slot.yaw ?? 0;

      const frameW = (slot.width ?? 8) + 0.56;
      const frameD = (slot.depth ?? 8) + 0.56;
      const barThickness = 0.14;
      const barY = 0.045;

      const frameMaterial = new MeshBasicMaterial({
        color: IDLE_HEX,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      });

      const bars = [
        [0, barY, frameD / 2, frameW + barThickness, 0.04, barThickness * 1.4],
        [0, barY, -frameD / 2, frameW + barThickness, 0.04, barThickness],
        [-frameW / 2, barY, 0, barThickness, 0.04, frameD],
        [frameW / 2, barY, 0, barThickness, 0.04, frameD],
        // Front doorway threshold marker
        [0, barY + 0.01, frameD / 2 + 0.24, Math.min(2.4, frameW * 0.42), 0.045, 0.22],
      ];
      const bar = new Mesh(unitBox, frameMaterial);
      const parts = bars.map(([bx, by, bz, bw, bh, bd]) => {
        bar.position.set(bx, by, bz);
        bar.scale.set(bw, bh, bd);
        bar.updateMatrix();
        return bakeStaticGeometry(bar, bar.matrix);
      });
      const frameGeometry = mergeGeometries(parts);
      parts.forEach(part => part.dispose());
      const frame = new Mesh(frameGeometry, frameMaterial);
      frame.renderOrder = 12;
      slotGroup.add(frame);

      // Invisible raycast hit volume covering the storefront & ground footprint (zero pixels drawn).
      const proxyMaterial = new MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        colorWrite: false,
      });
      const hitProxy = new Mesh(unitBox, proxyMaterial);
      const hitH = Math.max(3.4, (slot.height ?? 3.4) + 0.6);
      hitProxy.position.set(0, hitH / 2, 0);
      hitProxy.scale.set(frameW, hitH, frameD);
      hitProxy.visible = false;
      hitProxy.userData.slotId = slot.id;
      slotGroup.add(hitProxy);

      // Lightweight floating #1..#N pill badge above the shop entrance
      const spriteMaterial = new SpriteMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
      const sprite = new Sprite(spriteMaterial);
      sprite.position.set(0, (slot.height ?? 3.4) + 1.25, frameD / 2 + 0.65);
      sprite.scale.set(2.85, 1.42, 1);
      sprite.renderOrder = 18;
      sprite.userData.slotId = slot.id;
      slotGroup.add(sprite);

      root.add(slotGroup);
      const entry = {
        id: slot.id,
        ordinal,
        slot,
        group: slotGroup,
        frameGeometry, frameMaterial,
        proxyMaterial,
        sprite,
        spriteMaterial,
        renderedSelected: null,
        renderedHovered: null,
      };
      entries.push(entry);
      pickTargets.push(sprite, hitProxy);
    });
    root.visible = visible;
    refreshAllVisuals();
  }

  function setSelected(slotId) {
    if (selectedId === slotId) return;
    selectedId = slotId;
    refreshAllVisuals();
  }

  function setHovered(slotId) {
    const next = slotId || null;
    if (hoveredId === next) return;
    hoveredId = next;
    refreshAllVisuals();
  }

  function setVisible(nextVisible) {
    visible = Boolean(nextVisible);
    root.visible = visible;
    if (!visible && hoveredId !== null) {
      hoveredId = null;
      refreshAllVisuals();
    }
  }

  function pickAtClientPoint(clientX, clientY, camera, domElement) {
    if (!visible || !pickTargets.length || !domElement) return null;
    const rect = domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(pickTargets, false);
    for (const hit of hits) {
      const id = hit.object?.userData?.slotId;
      if (id) return id;
    }
    return null;
  }

  function getState() {
    return {
      visible: root.visible,
      selectedSlotId: selectedId,
      hoveredSlotId: hoveredId,
      slotCount: entries.length,
      badgesVisible: root.visible && entries.every(e => e.sprite.visible && e.group.visible),
    };
  }

  function dispose() {
    clearEntries();
    unitBox.dispose();
    root.removeFromParent();
  }

  return {
    root,
    setWorld,
    setSelected,
    setHovered,
    setVisible,
    pickAtClientPoint,
    getState,
    dispose,
  };
}
