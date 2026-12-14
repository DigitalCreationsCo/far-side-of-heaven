import { BoxGeometry, Mesh, MeshBasicMaterial, Raycaster, Vector2, Vector3 } from 'three';
import { GRID_TILE_SIZE as TILE, isRoadTile } from './world-blueprint.js';

const cycle = ['road_straight', 'plaza', 'lot_building', 'lot_shop'];
const footprints = {
  streetlight: [0.32, 4, 0.32],
  bench: [1.9, 0.8, 0.65],
  vending_machine: [1.1, 1.8, 0.8],
  sports_car: [1.8, 1.3, 3.9],
  police_car: [1.8, 1.3, 3.9],
  npc_spawn: [0.6, 1.7, 0.6],
};

export function createCanvasBuilder({
  canvas,
  camera,
  scene,
  getWorld,
  getTool,
  isBuild,
  apply,

}) {
  const ray = new Raycaster(),
    pointer = new Vector2(),
    normal = new Vector3();
  const preview = new Mesh(
    new BoxGeometry(),
    new MeshBasicMaterial({
      color: 0x72d9b2,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  );
  scene.add(preview);
  let start,
    hovered,
    selected,
    rotation = 0;
  const abort = new AbortController();
  function listen(target, event, fn) {
    target.addEventListener(event, fn, { signal: abort.signal });
  }
  function clear() {
    hovered = null;
    preview.visible = false;
  }
  function pick(e, dragging = false) {
    clear();
    const world = getWorld();
    if (!isBuild() || !world) return;
    const rect = canvas.getBoundingClientRect();
    pointer.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((e.clientY - rect.top) / rect.height) * 2,
    );
    camera.updateMatrixWorld();
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObjects(world.proxies, false)[0];
    if (!hit) return;
    const { x, y, z } = hit.point;
    const tile = world.tiles.find((t) => Math.abs(t.x - x) <= TILE / 2 && Math.abs(t.z - z) <= TILE / 2);
    const slot = world.roomSlots.find(
      (s) => x >= s.bounds.minX && x <= s.bounds.maxX && z >= s.bounds.minZ && z <= s.bounds.maxZ,
    );
    const tool = getTool();
    if (tool === 'view') return;
    hovered = { tile, slot, x, y, z };
    if (dragging) {
      if (!slot) return;
      preview.position.set(slot.center.x, slot.height + 0.1, slot.center.z);
      preview.scale.set(slot.width, 0.12, slot.depth);
      preview.rotation.y = slot.yaw;
    } else if (tool === 'tile') {
      if (!tile || world.blueprint.baseLayout !== 'generated') return;
      preview.position.set(tile.x, y + 0.12, tile.z);
      preview.scale.set(TILE - 0.24, 0.16, TILE - 0.24);
      preview.rotation.y = 0;
    } else {
      normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
      const ground = world.walking.floorAt(x, z, 0.42, 1.2);
      if (
        normal.y < 0.85 ||
        !Number.isFinite(ground) ||
        Math.abs(y - ground) > 0.22 ||
        world.walking.blocks({ x, y: ground, z }, 0.35)
      )
        return;
      hovered.y = ground;
      const [w, h, d] = footprints[tool] ?? [1, 1, 1];
      preview.position.set(x, ground + h / 2, z);
      preview.scale.set(w, h, d);
      preview.rotation.y = rotation;
    }
    preview.visible = true;
  }
  function nearest() {
    if (!hovered) return;
    return getWorld()
      .blueprint.props.map((p) => [p.id, Math.hypot(p.x - hovered.x, p.z - hovered.z)])
      .sort((a, b) => a[1] - b[1])
      .find(([, distance]) => distance < 3)?.[0];
  }
  function remove(id) {
    if (id) {
      apply([{ op: 'remove_prop', id }]);
      selected = null;
    }
  }
  listen(canvas, 'pointermove', (e) => pick(e));
  listen(canvas, 'pointerleave', clear);
  listen(canvas, 'pointerdown', (e) => {
    canvas.focus({ preventScroll: true });
    start = [e.clientX, e.clientY, e.button];
  });
  listen(canvas, 'pointerup', (e) => {
    if (!start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5 || !isBuild()) return;
    pick(e);
    start = null;
    if (e.button === 2) {
      remove(nearest());
      return;
    }
    if (e.button !== 0 || !preview.visible) return;
    const { tile, x, y, z } = hovered,
      tool = getTool();
    if (tool === 'tile') {
      const type = isRoadTile(tile.type) ? 'road_straight' : tile.type;
      apply([
        {
          op: 'set_tile',
          x: tile.gridX,
          z: tile.gridZ,
          type: cycle[(cycle.indexOf(type) + 1) % cycle.length],
        },
      ]);
    } else if (tool === 'delete') {
      remove(nearest());
    } else if (tool === 'zone') {
      apply([{ op:'add_zone', zone:{ x,z,radius:2.4,label:'警戒区 / Alarm zone',actions:[{type:'trigger_alarm'}] } }]);
    } else if (tool === 'npc_spawn') {
      apply([{ op: 'spawn_npc', npc: { x, y, z } }]);
    } else {
      selected = crypto.randomUUID();
      apply([{ op: 'place_prop', prop: { id: selected, type: tool, x, y, z, rotation } }]);
    }
  });
  listen(canvas, 'contextmenu', (e) => {
    if (isBuild()) e.preventDefault();
  });
  listen(window, 'keydown', (e) => {
    if (!isBuild() || e.target.matches('input,textarea') || (e.target.matches('select') && !hovered))
      return;
    if (e.code === 'KeyR') {
      rotation = (rotation + Math.PI / 4) % (Math.PI * 2);
      preview.rotation.y = rotation;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      remove(nearest() ?? selected);
    }
  });
  clear();
  return {
    clear,
    probe(x, y) {
      pick({ clientX: x, clientY: y });
      return (
        hovered && {
          x: hovered.x,
          z: hovered.z,
          tile: hovered.tile?.id,
          type: hovered.tile?.type,
          slot: hovered.slot?.id,
          valid: preview.visible,
        }
      );
    },
    dispose() {
      abort.abort();
      preview.removeFromParent();
      preview.geometry.dispose();
      preview.material.dispose();
    },
  };
}
