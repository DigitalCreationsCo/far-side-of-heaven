import { PointLight } from 'three';

const ACTION_TONES = {
  inspect_mailbox: [523.25, 0.12, 0.18, 'sine'],
  search_trash: [220, 0.14, 0.18, 'triangle'],
  use_checkout: [880, 0.15, 0.25, 'sine'],
  buy_coffee: [659.25, 0.14, 0.20, 'sine'],
  grab_drink: [587.33, 0.12, 0.18, 'sine'],
  bank_service: [783.99, 0.15, 0.20, 'sine'],
  rob_bank: [185, 0.28, 0.36, 'sawtooth'],
  use_atm: [1046.5, 0.10, 0.18, 'square'],
  trigger_bank_alarm: [196, 0.22, 0.25, 'triangle'],
  reset_bank_alarm: [392, 0.15, 0.18, 'sine'],
  toggle_jukebox: [493.88, 0.15, 0.18, 'sine'],
  order_drink: [440, 0.16, 0.20, 'sine'],
  sit_booth: [329.63, 0.14, 0.16, 'sine'],
};

// Declarative world fixture registration helper (L3).
// Adds a custom interactive landmark + action handler into a world manifest without mutating built-in fixtures.
export function registerWorldFixture(manifest, fixture) {
  if (!manifest || !Array.isArray(manifest.landmarks) || !Array.isArray(manifest.interactions)) {
    throw new TypeError('registerWorldFixture requires a world manifest with landmarks and interactions arrays');
  }
  if (!fixture?.node || !fixture?.action || !fixture?.label || !Array.isArray(fixture?.approachPoints) || !fixture.approachPoints.length) {
    throw new TypeError('registerWorldFixture requires node, action, label, and non-empty approachPoints');
  }
  const landmark = {
    node: fixture.node,
    name: fixture.name || fixture.label,
    category: fixture.category || 'prop',
    description: fixture.description || fixture.label,
    aliases: Array.isArray(fixture.aliases) ? [...fixture.aliases] : [fixture.node],
    isObstacle: fixture.isObstacle === true,
    approachPoints: fixture.approachPoints.map(p => ({ x: p.x, y: p.y ?? 0, z: p.z, ...(p.yaw !== undefined && { yaw: p.yaw }) })),
  };
  const interaction = {
    target: fixture.node,
    handler: fixture.action,
    action: fixture.action,
    label: fixture.label,
    description: fixture.description || fixture.label,
    requiresApproach: fixture.requiresApproach !== false,
  };
  if (manifest.landmarks.some(l => l.node === landmark.node) ||
      manifest.interactions.some(i => i.action === interaction.action)) {
    throw new Error('Fixture node and action must be unique');
  }
  if (fixture.tone) interaction.tone = [...fixture.tone];
  interaction.labelEn = fixture.labelEn || fixture.label;
  manifest.landmarks.push(landmark);
  manifest.interactions.push(interaction);
  return { landmark, interaction };
}

export function createActions(loaded, { getAudioInput, spatialJukebox = false } = {}) {
  const { manifest, modules } = loaded;
  const state = {
    alarm: false,
    jukebox: false,
    mailboxInspected: false,
    trashSearched: false,
    coffeeCount: 0,
    drinkCount: 0,
    seated: false,
    uses: {},
  };
  const signals = [];
  const lamps = [];
  let audio, bus, beat = 0, nextBeat = 0;

  for (const mod of modules) {
    if (!['mod_bank_lobby', 'mod_afterglow_bar'].includes(mod.id)) continue;
    const bank = mod.id === 'mod_bank_lobby';
    const light = new PointLight(bank ? 0xff1414 : 0xff4e97, 0, 5);
    light.position.fromArray(bank ? [-2.96, 1.16, -4.38] : [3.32, 1.14, -2.28]);
    mod.root.add(light);
    lamps.push({ bank, light });
    const seen = new Set();
    mod.root.traverse(node => {
      for (const material of [].concat(node.material || [])) {
        if (seen.has(material) || !material.emissive) continue;
        const security = /emissive_security_red|Mat_SecurityRedGlow/i.test(material.name) ||
          /emissive_security_red/.test(node.parent?.name || node.name);
        if (!security && !/emissive_jukebox/.test(material.name)) continue;
        seen.add(material);
        signals.push({ bank: security, material, base: material.emissiveIntensity });
      }
    });
  }

  function triggerAction(action) {
    const entry = manifest.interactions.find(item => item.action === action);
    if (!entry) {
      throw Error('当前世界没有这个交互');
    }
    state.uses = { ...state.uses, [action]: (state.uses[action] || 0) + 1 };
    if (action === 'toggle_jukebox') state.jukebox = !state.jukebox;
    if (action === 'trigger_bank_alarm' || action === 'rob_bank') state.alarm = true;
    if (action === 'reset_bank_alarm') state.alarm = false;
    if (action === 'inspect_mailbox') state.mailboxInspected = true;
    if (action === 'search_trash') state.trashSearched = true;
    if (action === 'buy_coffee') state.coffeeCount += 1;
    if (action === 'grab_drink' || action === 'order_drink') state.drinkCount += 1;
    if (action === 'sit_booth') state.seated = !state.seated;

    const input = getAudioInput?.();
    if (!audio && (input || (!getAudioInput && typeof AudioContext !== 'undefined' && navigator.userActivation?.hasBeenActive))) {
      audio = input?.context ?? new AudioContext();
      bus = audio.createGain();
      bus.gain.value = 0.1;
      bus.connect(input ?? audio.destination);
    }
    if (audio?.state === 'suspended') audio.resume().catch(() => {});
    const cue = entry.tone || ACTION_TONES[action];
    if (cue && audio) tone(...cue);
    return { ...state };
  }

  function tone(frequency, duration, gain, type) {
    const oscillator = audio.createOscillator();
    const envelope = audio.createGain();
    const now = audio.currentTime;
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(gain, now + 0.035);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(envelope).connect(bus);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
    };
    oscillator.start();
    oscillator.stop(now + duration);
  }

  function nearest([x, y, z], maxDist = 2.0, filter = () => true) {
    let best = null;
    let bestDist = maxDist;
    for (const item of manifest.interactions) {
      if (item.action === (state.alarm ? 'trigger_bank_alarm' : 'reset_bank_alarm')) continue;
      if (!filter(item)) continue;
      const landmark = manifest.landmarks.find(l => l.node === item.target);
      if (!landmark?.approachPoints?.length) continue;
      for (const p of landmark.approachPoints) {
        const dist = Math.hypot(x - p.x, y - p.y, z - p.z);
        if (dist <= maxDist && (!best || dist < bestDist)) {
          bestDist = dist;
          best = { item, distance: dist, position: { x: p.x, y: p.y, z: p.z } };
        }
      }
    }
    return best;
  }

  return {
    state,
    triggerAction,
    nearest([x, y, z], maxDist = 1.6, filter) {
      return nearest([x, y, z], maxDist, filter)?.item ?? null;
    },
    nearestDetailed([x, y, z], maxDist = 2.0, filter) {
      return nearest([x, y, z], maxDist, filter);
    },
    setActive(active) {
      for (const { light } of lamps) light.visible = active;
      if (!active) {
        for (const { material, base } of signals) material.emissiveIntensity = base;
      }
    },
    update(t) {
      const pulse = 0.5 + 0.5 * Math.cos(t * 6);
      for (const { bank, material, base } of signals) {
        material.emissiveIntensity = bank
          ? (state.alarm ? 2 + 8 * pulse : base)
          : (state.jukebox ? Math.max(1, base) * (1.5 + 0.9 * pulse) : base);
      }
      for (const { bank, light } of lamps) {
        light.visible = true;
        light.intensity = bank
          ? Number(state.alarm) * (6 + 22 * pulse)
          : Number(state.jukebox) * (2 + 2 * pulse);
      }
      if (!audio || audio.state !== 'running' || t < nextBeat) return;
      nextBeat = t + 0.49;
      if (state.alarm) tone(146, 0.24, 0.44, 'triangle');
      if (state.jukebox && !spatialJukebox) {
        const chords = [
          [130.81, 164.81, 196, 246.94],
          [110, 130.81, 164.81, 196],
          [146.83, 174.61, 220, 261.63],
          [98, 123.47, 146.83, 174.61],
        ];
        const chord = chords[Math.floor(beat / 4) % 4];
        tone(chord[beat % 4] * 2, 0.46, 0.22, 'sine');
        if (beat % 2 === 0) tone(chord[0] / 2, 0.65, 0.55, 'triangle');
        beat++;
      }
    },
    dispose() {
      for (const { material, base } of signals) material.emissiveIntensity = base;
      for (const { light } of lamps) {
        light.removeFromParent();
        light.dispose();
      }
      bus?.disconnect();
      if (!getAudioInput) audio?.close().catch(() => {});
    },
  };
}
