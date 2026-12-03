import type { SoundName } from '../state/effects';
import { MAX_GAIN, RECIPES } from './recipes';
import type { Note } from './recipes';

/** The slice of the Web Audio API the engine uses, so tests can fake it. */
export interface ParamLike {
  value: number;
  setValueAtTime(value: number, time: number): unknown;
  exponentialRampToValueAtTime(value: number, time: number): unknown;
}
export interface NodeLike {
  connect(dest: unknown): unknown;
}
export interface OscillatorLike extends NodeLike {
  type: OscillatorType;
  frequency: ParamLike;
  start(time: number): void;
  stop(time: number): void;
}
export interface AudioContextLike {
  readonly state: string;
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly destination: unknown;
  resume(): Promise<void>;
  createOscillator(): OscillatorLike;
  createGain(): NodeLike & { gain: ParamLike };
  createBiquadFilter(): NodeLike & { type: BiquadFilterType; frequency: ParamLike };
  createBuffer(channels: number, length: number, rate: number): { getChannelData(ch: number): Float32Array };
  createBufferSource(): NodeLike & { buffer: unknown; loop: boolean; start(time: number): void; stop(time: number): void };
}

export interface SoundEngine {
  play(name: SoundName): void;
  unlock(): void;
  setEnabled(enabled: boolean): void;
}

const FLOOR = 0.0001;
const ATTACK = 0.01;

export function createSoundEngine(deps: { createContext: () => AudioContextLike | null }): SoundEngine {
  let ctx: AudioContextLike | null = null;
  let tried = false;
  let enabled = true;
  let noise: unknown = null;

  const ensure = (): AudioContextLike | null => {
    if (!tried) {
      tried = true;
      try {
        ctx = deps.createContext();
      } catch {
        ctx = null;
      }
    }
    return ctx;
  };

  const noiseBuffer = (c: AudioContextLike): unknown => {
    if (noise === null) {
      const buf = c.createBuffer(1, Math.floor(c.sampleRate * 0.5), c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      noise = buf;
    }
    return noise;
  };

  const envelope = (c: AudioContextLike, note: Note, t: number): NodeLike & { gain: ParamLike } => {
    const g = c.createGain();
    const peak = Math.min(note.gain, MAX_GAIN);
    const attack = note.attack ?? ATTACK;
    const hold = note.hold ?? 0;
    if (typeof g.gain.setValueAtTime === 'function') g.gain.setValueAtTime(FLOOR, t);
    if (typeof g.gain.exponentialRampToValueAtTime === 'function') {
      g.gain.exponentialRampToValueAtTime(peak, t + attack);
    }
    if (hold > 0 && typeof g.gain.setValueAtTime === 'function') {
      g.gain.setValueAtTime(peak, t + attack + hold);
    }
    if (typeof g.gain.exponentialRampToValueAtTime === 'function') {
      g.gain.exponentialRampToValueAtTime(FLOOR, t + Math.max(note.dur, attack + hold + 0.005));
    }
    return g;
  };

  const playNote = (c: AudioContextLike, note: Note): void => {
    const t = c.currentTime + note.start;
    const end = t + note.dur + 0.02;
    const amp = envelope(c, note, t);
    let source: { start(time: number): void; stop(time: number): void } & NodeLike;
    if (note.type === 'noise') {
      const src = c.createBufferSource();
      src.buffer = noiseBuffer(c);
      src.loop = true;
      source = src;
    } else {
      const osc = c.createOscillator();
      osc.type = note.type;
      if (typeof osc.frequency.setValueAtTime === 'function') osc.frequency.setValueAtTime(note.freq, t);
      if (note.freqEnd !== undefined && typeof osc.frequency.exponentialRampToValueAtTime === 'function') {
        osc.frequency.exponentialRampToValueAtTime(Math.max(note.freqEnd, 1), t + note.dur);
      }
      source = osc;
    }
    let tail: NodeLike = source;
    if (note.lowpassHz !== undefined) {
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      if (typeof filter.frequency.setValueAtTime === 'function') filter.frequency.setValueAtTime(note.lowpassHz, t);
      source.connect(filter);
      tail = filter;
    }
    if (note.tremoloHz !== undefined) {
      const lfo = c.createOscillator();
      const depth = c.createGain();
      const wobble = c.createGain();
      lfo.frequency.setValueAtTime(note.tremoloHz, t);
      depth.gain.setValueAtTime(0.5, t);
      wobble.gain.setValueAtTime(0.5, t);
      lfo.connect(depth);
      depth.connect(wobble.gain);
      tail.connect(wobble);
      tail = wobble;
      lfo.start(t);
      lfo.stop(end);
    }
    tail.connect(amp);
    amp.connect(c.destination);
    source.start(t);
    source.stop(end);
  };

  return {
    unlock() {
      const c = ensure();
      if (c && c.state === 'suspended') void c.resume().catch(() => undefined);
    },
    play(name) {
      if (!enabled) return;
      const c = ensure();
      if (!c || c.state !== 'running') return;
      for (const note of RECIPES[name]) playNote(c, note);
    },
    setEnabled(value) {
      enabled = value;
    },
  };
}

/** Browser factory: null when Web Audio is unavailable. */
export function browserAudioContext(): AudioContextLike | null {
  const g = globalThis as unknown as { AudioContext?: new () => AudioContextLike; webkitAudioContext?: new () => AudioContextLike };
  const Ctor = g.AudioContext ?? g.webkitAudioContext;
  return Ctor ? new Ctor() : null;
}
