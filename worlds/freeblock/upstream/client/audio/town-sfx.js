// Offline Web Audio synthesizer for Mercer Street chaos interactions.
const VALID_SFX = new Set([
  'snatch',
  'spill',
  'shove',
  'scare',
  'tire_screech',
  'traffic_horn',
]);

export function createTownSfx({ muted: initialMuted = false } = {}) {
  let context = null;
  let noiseBuffer = null;
  let muted = Boolean(initialMuted);
  let disposed = false;
  const history = [];
  const events = [];

  function ensureContext() {
    if (disposed || muted) return null;
    const AudioCtor = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtor) return null;
    try {
      context ||= new AudioCtor();
      if (context.state === 'suspended') {
        void context.resume().catch(() => {});
      }
      if (!noiseBuffer) {
        const length = Math.floor(context.sampleRate * 0.5);
        noiseBuffer = context.createBuffer(1, length, context.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        let seed = 0x51f3a9;
        for (let i = 0; i < length; i++) {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          data[i] = (seed / 0xffffffff) * 2 - 1;
        }
      }
      return context;
    } catch {
      return null;
    }
  }

  function playTone(ctx, {
    type = 'sine',
    freqStart = 440,
    freqMid = null,
    freqEnd = 440,
    startOffset = 0,
    duration = 0.15,
    peak = 0.08,
  }) {
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
    if (Number.isFinite(freqMid)) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqMid), now + duration * 0.45);
    }
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + Math.min(0.02, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }

  function playNoise(ctx, {
    filterType = 'bandpass',
    freqStart = 900,
    freqEnd = 500,
    q = 1.6,
    startOffset = 0,
    duration = 0.18,
    peak = 0.08,
  }) {
    if (!noiseBuffer) return;
    const now = ctx.currentTime + startOffset;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.setValueAtTime(q, now);
    filter.frequency.setValueAtTime(Math.max(40, freqStart), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + Math.min(0.025, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.01);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
  }

  function synthesize(ctx, name) {
    switch (name) {
      case 'snatch':
        // Quick cup-grab whoosh + playful upward chirp.
        playNoise(ctx, { filterType: 'bandpass', freqStart: 1200, freqEnd: 2400, q: 1.8, duration: 0.075, peak: 0.07 });
        playTone(ctx, { type: 'triangle', freqStart: 290, freqEnd: 680, startOffset: 0.015, duration: 0.14, peak: 0.085 });
        break;
      case 'spill':
        // Liquid splash wash + hollow paper-cup double bounce.
        playNoise(ctx, { filterType: 'bandpass', freqStart: 920, freqEnd: 310, q: 1.1, duration: 0.26, peak: 0.095 });
        playTone(ctx, { type: 'sine', freqStart: 235, freqEnd: 155, startOffset: 0.05, duration: 0.075, peak: 0.065 });
        playTone(ctx, { type: 'sine', freqStart: 190, freqEnd: 135, startOffset: 0.145, duration: 0.065, peak: 0.045 });
        break;
      case 'shove':
        // Punchy low-mid body thud.
        playNoise(ctx, { filterType: 'lowpass', freqStart: 420, freqEnd: 130, q: 0.9, duration: 0.09, peak: 0.09 });
        playTone(ctx, { type: 'sine', freqStart: 155, freqEnd: 52, duration: 0.12, peak: 0.11 });
        break;
      case 'scare':
        // Startled rising-falling vocal slide.
        playTone(ctx, { type: 'triangle', freqStart: 390, freqMid: 840, freqEnd: 540, duration: 0.22, peak: 0.08 });
        playTone(ctx, { type: 'sine', freqStart: 520, freqMid: 1060, freqEnd: 690, startOffset: 0.02, duration: 0.19, peak: 0.05 });
        break;
      case 'tire_screech':
        // High-Q resonant tire friction sweep.
        playNoise(ctx, { filterType: 'bandpass', freqStart: 2350, freqEnd: 1280, q: 7.5, duration: 0.29, peak: 0.085 });
        playTone(ctx, { type: 'sawtooth', freqStart: 1480, freqEnd: 980, duration: 0.24, peak: 0.024 });
        break;
      case 'traffic_horn':
        // Impatient NYC taxi dual-tone double honk (distinct from player coupe [318, 405]).
        for (const [offset, dur] of [[0, 0.11], [0.145, 0.18]]) {
          playTone(ctx, { type: 'sawtooth', freqStart: 440, freqEnd: 436, startOffset: offset, duration: dur, peak: 0.045 });
          playTone(ctx, { type: 'triangle', freqStart: 554, freqEnd: 549, startOffset: offset, duration: dur, peak: 0.055 });
        }
        break;
      default:
        break;
    }
  }

  function play(name) {
    if (disposed || !VALID_SFX.has(name)) return false;
    history.push(name);
    if (history.length > 64) history.shift();
    events.push({ name, time: Date.now() });
    if (events.length > 64) events.shift();
    if (muted) return true;
    const ctx = ensureContext();
    if (ctx) {
      try {
        synthesize(ctx, name);
      } catch {
        // Ignore browser autoplay restrictions or missing audio hardware.
      }
    }
    return true;
  }

  function stop() {
    if (context && context.state === 'running') {
      void context.suspend().catch(() => {});
    }
  }

  function clearHistory() {
    history.length = 0;
    events.length = 0;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    noiseBuffer = null;
    if (context && context.state !== 'closed') {
      void context.close().catch(() => {});
    }
    context = null;
  }

  return {
    play,
    stop,
    clearHistory,
    dispose,
    isMuted: () => muted,
    setMuted(next) {
      muted = Boolean(next);
      if (muted) stop();
      return muted;
    },
    toggleMuted() {
      return this.setMuted(!muted);
    },
    getHistory: () => history.slice(),
    getEvents: () => events.slice(),
  };
}
