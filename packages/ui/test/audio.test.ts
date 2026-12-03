import { describe, expect, it, vi } from 'vitest';
import { createSoundEngine } from '../src/audio/engine';
import type { AudioContextLike, ParamLike } from '../src/audio/engine';
import { MAX_GAIN, NUDGE_HITS, RECIPES } from '../src/audio/recipes';

function param(): ParamLike & { sets: [number, number][]; ramps: [number, number][] } {
  const sets: [number, number][] = [];
  const ramps: [number, number][] = [];
  return {
    value: 0,
    sets,
    ramps,
    setValueAtTime: (v: number, t: number) => void sets.push([v, t]),
    exponentialRampToValueAtTime: (v: number, t: number) => void ramps.push([v, t]),
  };
}

function fakeContext(state = 'running') {
  const counts = { osc: 0, gain: 0, filter: 0, source: 0, buffer: 0 };
  const peaks: number[] = [];
  const oscFreqs: ReturnType<typeof param>[] = [];
  const gainParams: ReturnType<typeof param>[] = [];
  const node = () => ({ connect: vi.fn() });
  const ctx: AudioContextLike = {
    state,
    currentTime: 0,
    sampleRate: 8000,
    destination: {},
    resume: vi.fn(() => Promise.resolve()),
    createOscillator: () => {
      counts.osc++;
      const frequency = param();
      oscFreqs.push(frequency);
      return { ...node(), type: 'sine' as const, frequency, start: vi.fn(), stop: vi.fn() };
    },
    createGain: () => {
      counts.gain++;
      const gain = param();
      gainParams.push(gain);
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
  return { ctx, counts, peaks, oscFreqs, gainParams };
}

describe('recipes', () => {
  it('keeps every note at or below the peak gain', () => {
    for (const notes of Object.values(RECIPES)) for (const n of notes) expect(n.gain).toBeLessThanOrEqual(MAX_GAIN);
  });

  it('uses warm held chimes and an 11-hit percussive spring/frame rattle for nudge', () => {
    expect(RECIPES.signIn.every((n) => n.hold === 0.05)).toBe(true);
    expect(RECIPES.message.every((n) => n.hold === 0.035)).toBe(true);
    expect(RECIPES.nudge).toHaveLength(NUDGE_HITS * 2);
    const bodies = RECIPES.nudge.filter((n) => n.type !== 'noise');
    const transients = RECIPES.nudge.filter((n) => n.type === 'noise');
    expect(bodies).toHaveLength(11);
    expect(transients).toHaveLength(11);
    expect(bodies[0]).toMatchObject({ type: 'triangle', freq: 365, freqEnd: 175, start: 0, dur: 0.034, hold: 0.018, gain: 0.23 });
    expect(bodies[1]).toMatchObject({ type: 'sawtooth', freq: 320, freqEnd: 155, start: 0.038, dur: 0.034, hold: 0.018, gain: 0.23 });
    expect(transients[0]).toMatchObject({ type: 'noise', dur: 0.022, hold: 0.01, lowpassHz: 2800, gain: 0.14 });
    expect(RECIPES.finished.map((n) => n.freq)).toEqual([523.25, 659.25, 783.99, 1046.5]);
  });
});

describe('createSoundEngine', () => {
  it('holds peak amplitude across note.hold and sweeps frequency to note.freqEnd', () => {
    const { ctx, counts, peaks, oscFreqs, gainParams } = fakeContext();
    const engine = createSoundEngine({ createContext: () => ctx });
    engine.play('nudge');
    expect(counts.osc).toBe(11);
    expect(counts.source).toBe(11);
    expect(counts.buffer).toBe(1);
    expect(Math.max(...peaks)).toBeLessThanOrEqual(MAX_GAIN);
    // First hit oscillator sweeps 365 -> 175 Hz, and envelope holds peak before decaying to FLOOR.
    expect(oscFreqs[0]?.sets[0]).toEqual([365, 0]);
    expect(oscFreqs[0]?.ramps[0]).toEqual([175, 0.034]);
    expect(gainParams[0]?.sets).toHaveLength(2);
    expect(gainParams[0]?.sets[1]?.[0]).toBeCloseTo(0.23);

    engine.play('nudge');
    expect(counts.buffer).toBe(1);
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
