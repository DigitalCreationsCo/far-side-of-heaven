// Publish one receipt when a synchronous room action succeeds without emitting its own event.
export function observeRoomInteractions({ rooms, world, submit, signal }) {
  if (signal.aborted) return;
  const interact = rooms.interact;
  let current;
  const unsubscribe = world?.onEvent(event => {
    if (current && (event.type === current.action ||
        (event.type === 'bank_robbery' && current.action === 'rob_bank'))) {
      current.emitted = true;
    }
  });
  rooms.interact = function (position, override) {
    let action = override ?? rooms.nearestInteractable?.(position, 1.85)?.action;
    if (!action) {
      rooms.zoneAt?.(position)?.group.traverse(node => {
        if (action) return;
        const nearby = node.userData.ciwLandmark?.approachPoints?.some(point =>
          Math.hypot(point.x - position.x, point.y - position.y, point.z - position.z) < 1.4);
        if (nearby) {
          const skip = rooms.alarmActive ? 'trigger_bank_alarm' : 'reset_bank_alarm';
          action = node.userData.ciwActions?.find(item => item.action !== skip)?.action;
        }
      });
    }
    const previous = current;
    const frame = { action, emitted: false };
    current = frame;
    try {
      const success = interact.call(this, position, override);
      if (success && action && !frame.emitted) submit({ type: action, position, sourceChannel: 'action' });
      return success;
    } finally {
      current = previous;
    }
  };
  signal.addEventListener('abort', () => {
    rooms.interact = interact;
    unsubscribe?.();
  }, { once: true });
}
