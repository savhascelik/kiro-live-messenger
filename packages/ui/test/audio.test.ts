import { describe, expect, it, vi } from 'vitest';
import { createSoundEngine } from '../src/audio/engine';
import type { AudioContextLike, ParamLike } from '../src/audio/engine';
import { MAX_GAIN, RECIPES } from '../src/audio/recipes';

function param(): ParamLike & { ramps: number[] } {
  const ramps: number[] = [];
  return { value: 0, ramps, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: (v: number) => void ramps.push(v) };
}

function fakeContext(state = 'running') {
  const counts = { osc: 0, gain: 0, filter: 0, source: 0, buffer: 0 };
  const peaks: number[] = [];
  const node = () => ({ connect: vi.fn() });
  const ctx: AudioContextLike = {
    state,
    currentTime: 0,
    sampleRate: 8000,
    destination: {},
    resume: vi.fn(() => Promise.resolve()),
    createOscillator: () => (counts.osc++, { ...node(), type: 'sine' as const, frequency: param(), start: vi.fn(), stop: vi.fn() }),
    createGain: () => {
      counts.gain++;
      const gain = param();
      peaks.push(0);
      const idx = peaks.length - 1;
      const ramp = gain.exponentialRampToValueAtTime.bind(gain);
      gain.exponentialRampToValueAtTime = (v: number, t: number) => (peaks[idx] = Math.max(peaks[idx] ?? 0, v), ramp(v, t));
      return { ...node(), gain };
    },
    createBiquadFilter: () => (counts.filter++, { ...node(), type: 'lowpass' as const, frequency: param() }),
    createBuffer: () => (counts.buffer++, { getChannelData: () => new Float32Array(4000) }),
    createBufferSource: () => (counts.source++, { ...node(), buffer: null, loop: false, start: vi.fn(), stop: vi.fn() }),
  };
  return { ctx, counts, peaks };
}

describe('recipes', () => {
  it('keeps every note at or below the peak gain', () => {
    for (const notes of Object.values(RECIPES)) for (const n of notes) expect(n.gain).toBeLessThanOrEqual(MAX_GAIN);
  });
  it('uses the early-2000s messenger chordal, marimba, double-buzz and arpeggio pitches', () => {
    expect(RECIPES.signIn.filter((n) => n.type === 'triangle').map((n) => n.freq)).toEqual([587.33, 739.99, 880]);
    expect(RECIPES.signIn.some((n) => n.freq === 1174.66 && n.start === 0.17)).toBe(true);
    expect(RECIPES.message.filter((n) => n.type === 'triangle').map((n) => n.freq)).toEqual([987.77, 739.99, 987.77]);
    expect(RECIPES.nudge.filter((n) => n.type === 'noise').map((n) => n.start)).toEqual([0, 0.26]);
    expect(RECIPES.nudge[0]).toMatchObject({ type: 'sawtooth', freq: 68, tremoloHz: 22, lowpassHz: 650 });
    expect(RECIPES.finished.map((n) => n.freq)).toEqual([523.25, 659.25, 783.99, 1046.5]);
  });
});

describe('createSoundEngine', () => {
  it('builds layered oscillators and low-pass filters for each sound', () => {
    const { ctx, counts, peaks } = fakeContext();
    const engine = createSoundEngine({ createContext: () => ctx });
    engine.play('signIn');
    expect(counts.osc).toBe(RECIPES.signIn.length);
    engine.play('message');
    expect(counts.osc).toBe(RECIPES.signIn.length + RECIPES.message.length);
    engine.play('finished');
    expect(counts.osc).toBe(RECIPES.signIn.length + RECIPES.message.length + RECIPES.finished.length);
    expect(Math.max(...peaks)).toBeLessThanOrEqual(MAX_GAIN);
  });

  it('builds the double-burst rattle from buzz oscillators, tremolo LFOs and a single cached noise buffer', () => {
    const { ctx, counts } = fakeContext();
    const engine = createSoundEngine({ createContext: () => ctx });
    engine.play('nudge');
    engine.play('nudge');
    expect(counts.source).toBe(4);
    expect(counts.filter).toBe(12);
    expect(counts.buffer).toBe(1);
    expect(counts.osc).toBe(20);
  });

  it('plays nothing when disabled, suspended or unavailable', () => {
    const off = fakeContext();
    const engine = createSoundEngine({ createContext: () => off.ctx });
    engine.setEnabled(false);
    engine.play('message');
    expect(off.counts.osc).toBe(0);
    const sus = fakeContext('suspended');
    const e2 = createSoundEngine({ createContext: () => sus.ctx });
    e2.play('message');
    e2.unlock();
    expect(sus.counts.osc).toBe(0);
    expect(sus.ctx.resume).toHaveBeenCalled();
    expect(() => createSoundEngine({ createContext: () => null }).play('message')).not.toThrow();
    expect(() =>
      createSoundEngine({
        createContext: () => {
          throw new Error('no audio');
        },
      }).play('message'),
    ).not.toThrow();
  });
});
