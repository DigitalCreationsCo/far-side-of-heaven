import { roomContains } from '../world/world-zones.js';

const STREET_HZ = 16000;
const ROOM_HZ = 750;
const TRANSITION = 0.35;
const chords = [
  [130.81, 155.56, 196, 233.08],
  [110, 138.59, 164.81, 196],
  [116.54, 146.83, 174.61, 220],
];

export function createSpatialSoundscape({
  AudioContext = globalThis.AudioContext ?? globalThis.webkitAudioContext,
} = {}) {
  let context, audio;
  let muted = true,
    zone = 'street',
    disposed = false;
  let cutoff = STREET_HZ,
    fromCutoff = cutoff,
    elapsed = TRANSITION,
    clock = 0,
    lastBeat = -1;
  let enginePhase = 0, selection, noteIndex = 0, musicScale = 0, startedAt = 0;
  const transients = new Set();

  function smooth(param, value, time = 0.08) {
    if (param) param.setTargetAtTime(value, context.currentTime, time);
  }

  function positionNode(node, at) {
    node.positionX.value = at.x;
    node.positionY.value = (at.y ?? 0) + 1;
    node.positionZ.value = at.z;
  }

  function build() {
    context = new AudioContext();
    const mix = context.createDynamicsCompressor();
    mix.threshold.value = -16;
    mix.knee.value = 12;
    mix.ratio.value = 8;

    const master = context.createGain();
    master.gain.value = muted ? 0 : 0.48;
    mix.connect(master).connect(context.destination);

    const outside = context.createBiquadFilter();
    outside.type = 'lowpass';
    outside.frequency.value = cutoff;
    outside.Q.value = 0.28;
    outside.connect(mix);
    const rain = context.createGain();
    rain.gain.value = 0;
    const rainEQ = context.createBiquadFilter();
    rainEQ.type = 'highpass';
    rainEQ.frequency.value = 240;
    const noise = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
    const wave = noise.getChannelData(0);
    let seed = 7919,
      color = 0;
    for (let i = 0; i < wave.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const sample = seed / 2147483648 - 1;
      color = color * 0.82 + sample * 0.18;
      wave[i] = sample * 0.48 + color;
    }
    const rainSource = context.createBufferSource();
    rainSource.buffer = noise;
    rainSource.loop = true;
    rainSource.connect(rainEQ).connect(rain).connect(outside);
    rainSource.start();

    function oscillator(frequency, type, bus, gainValue = 0) {
      const oscillator = context.createOscillator();
      oscillator.frequency.value = frequency;
      oscillator.type = type;
      const volume = context.createGain();
      volume.gain.value = gainValue;
      oscillator.connect(volume).connect(bus);
      oscillator.start();
      return { oscillator, volume };
    }
    const hum = oscillator(54, 'sine', outside, 0.052);
    const cooler = oscillator(116, 'sine', mix);
    const engineFilter = context.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 230;
    engineFilter.connect(mix);
    const engine = oscillator(45, 'sawtooth', engineFilter);
    const jukebox = context.createPanner();
    jukebox.distanceModel = 'exponential';
    jukebox.refDistance = 2.6;
    jukebox.maxDistance = 20;
    jukebox.rolloffFactor = 1.35;
    jukebox.connect(mix);
    audio = { mix, master, outside, rain, hum, cooler, engine, engineFilter, jukebox, rainSource };
  }

  function tone(hz, time, duration, level, type = 'sine', bus = audio.mix) {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = hz;
    oscillator.connect(envelope).connect(bus);
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.exponentialRampToValueAtTime(level, time + 0.02);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    oscillator.start(time);
    oscillator.stop(time + duration + 0.01);
    const transient = { oscillator, envelope };
    transients.add(transient);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
      transients.delete(transient);
    };
  }

  function playSfx(name, at) {
    if (disposed || context?.state !== 'running' || muted) return false;
    const now = context.currentTime;
    let bus = audio.mix;
    let panner;
    if (Number.isFinite(at?.x) && Number.isFinite(at?.z)) {
      panner = context.createPanner();
      panner.refDistance = 3;
      panner.rolloffFactor = 1.15;
      positionNode(panner, at);
      panner.connect(bus);
      bus = panner;
    }
    if (/alarm/i.test(name)) {
      for (let i = 0; i < 8; i++) tone(i % 2 ? 615 : 825, now + i * 0.19, 0.18, 0.16, 'triangle', bus);
    } else if (/horn/i.test(name)) {
      tone(392, now, 0.28, 0.15, 'triangle', bus);
      tone(494, now, 0.27, 0.1, 'triangle', bus);
    } else if (/brake/i.test(name)) {
      tone(95, now, 0.17, 0.12, 'triangle', bus);
    } else {
      tone(659.25, now, 0.28, 0.115, 'sine', bus);
      tone(880, now + 0.12, 0.34, 0.1, 'sine', bus);
    }
    if (panner) {
      const disconnect = [...transients].at(-1).oscillator;
      disconnect.addEventListener('ended', () => panner.disconnect(), { once: true });
    }
    return true;
  }

  return {
    async unlock() {
      if (!AudioContext || disposed) return false;
      try {
        if (!context) build();
        if (context.state !== 'running') await context.resume();
        return !disposed && context.state === 'running';
      } catch {
        return false;
      }
    },
    setMuted(value) {
      muted = Boolean(value);
      if (audio) smooth(audio.master.gain, muted ? 0 : 0.48, 0.035);
      return muted;
    },
    getInput: () => audio?.mix,
    playSfx,
    update(dt, { position, slots = [], jukebox, weather = '', vehicle, yaw = 0 } = {}) {
      if (disposed || !Number.isFinite(dt) || dt < 0) return;
      clock += dt;
      const room = position && slots.find((item) => roomContains(item, position));
      const store = room?.moduleId ?? room?.slot?.semantic ?? room?.semantic ?? '';
      const next = (room?.slot ?? room)?.id ?? 'street';
      if (zone !== next) {
        zone = next;
        elapsed = 0;
        fromCutoff = cutoff;
        if (/convenience/i.test(store)) playSfx('door_chime', position);
      }
      elapsed = Math.min(TRANSITION, elapsed + dt);
      const target = room ? ROOM_HZ : STREET_HZ;
      cutoff = fromCutoff * (target / fromCutoff) ** (elapsed / TRANSITION);
      if (!audio || context.state !== 'running') return;
      const now = context.currentTime;
      audio.outside.frequency.setValueAtTime(Math.min(cutoff, context.sampleRate / 2), now);
      smooth(
        audio.rain.gain,
        /rain|storm|sleet/i.test(weather) ? 0.25 : /snow|blizzard/i.test(weather) ? 0.08 : 0.025,
      );
      smooth(audio.hum.volume.gain, room ? 0.031 : 0.065);
      smooth(audio.cooler.volume.gain, /convenience/i.test(store) ? 0.045 : 0);
      if (position) {
        positionNode(context.listener, position);
        context.listener.forwardX.value = -Math.sin(yaw);
        context.listener.forwardZ.value = -Math.cos(yaw);
      }
      // One positional source for both the house jazz and a collected record.
      if (selection !== jukebox) {
        selection = jukebox;
        startedAt = clock;
        noteIndex = 0;
        lastBeat = -1;
      }
      const bar = slots.find((item) => jukebox
        ? (item.slot ?? item).id === jukebox.id
        : /afterglow_bar/i.test(item.moduleId ?? (item.slot ?? item).semantic ?? (item.slot ?? item).id));
      const barCenter = bar?.slot?.center ?? bar?.center ?? (bar?.slot ?? bar)?.position;
      const beat = Math.floor((clock - startedAt) / 0.43);
      const nearby = barCenter && position && Math.hypot(position.x - barCenter.x, position.z - barCenter.z) < 18;
      musicScale = nearby && !muted && jukebox?.active !== false ? (room === bar ? 1 : 0.25) : 0;
      if (musicScale && beat > lastBeat) {
        lastBeat = beat;
        positionNode(audio.jukebox, barCenter);
        if (jukebox?.notes) {
          const note = jukebox.notes[noteIndex++ % jukebox.notes.length];
          tone(note, now, .41, .11 * musicScale, 'triangle', audio.jukebox);
          tone(note / 2, now, .34, .065 * musicScale, 'sine', audio.jukebox);
        } else {
          const chord = chords[Math.floor(beat / 4) % chords.length];
          tone(chord[0] / 2, now, 0.31, 0.11 * musicScale, 'triangle', audio.jukebox);
          for (const hz of chord.slice(1))
            tone(hz, now + (beat % 2 ? 0.06 : 0.02), 0.25, 0.038 * musicScale, 'sine', audio.jukebox);
        }
      }
      const speed = Math.abs(vehicle?.speed ?? 0);
      enginePhase += dt * 18;
      smooth(audio.engine.oscillator.frequency, 43 + Math.min(speed, 22) * 4 + Math.sin(enginePhase) * 2);
      smooth(audio.engineFilter.frequency, 180 + Math.min(speed, 22) * 21);
      smooth(audio.engine.volume.gain, vehicle ? 0.047 + Math.min(speed, 15) * 0.003 : 0);
    },
    getState() {
      return {
        zone,
        musicScale,
        lowpassHz: Math.round(audio?.outside.frequency.value ?? cutoff),
        contextState: context?.state ?? 'idle',
        muted,
        unlocked: context?.state === 'running',
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const { oscillator } of transients) {
        try {
          oscillator.stop();
        } catch {}
      }
      transients.clear();
      if (audio) {
        audio.rainSource.stop();
        audio.hum.oscillator.stop();
        audio.cooler.oscillator.stop();
        audio.engine.oscillator.stop();
      }
      context?.close().catch(() => {});
    },
  };
}
