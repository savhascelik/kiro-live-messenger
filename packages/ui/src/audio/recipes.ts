import type { SoundName } from '../state/effects';

export interface Note {
  type: OscillatorType | 'noise';
  freq: number;
  freqEnd?: number; // optional pitch sweep target at t + dur
  start: number; // seconds from play()
  dur: number; // seconds
  gain: number;
  attack?: number; // seconds
  hold?: number; // seconds to sustain peak before exponential decay
  tremoloHz?: number;
  lowpassHz?: number;
}

export const MAX_GAIN = 0.25;
export const NUDGE_HITS = 11;

function buildNudgeRattle(): Note[] {
  const notes: Note[] = [];
  for (let i = 0; i < NUDGE_HITS; i++) {
    const start = Number((i * 0.038).toFixed(3));
    const even = i % 2 === 0;
    notes.push(
      {
        type: even ? 'triangle' : 'sawtooth',
        freq: even ? 365 : 320,
        freqEnd: even ? 175 : 155,
        start,
        dur: 0.034,
        attack: 0.002,
        hold: 0.018,
        lowpassHz: 1500,
        gain: 0.23,
      },
      {
        type: 'noise',
        freq: 0,
        start,
        dur: 0.022,
        attack: 0.001,
        hold: 0.01,
        lowpassHz: 2800,
        gain: 0.14,
      },
    );
  }
  return notes;
}

/** Synthesized early-2000s messenger sound recipes. Pitches follow .kiro/steering/retro-art-audio.md. */
export const RECIPES: Record<SoundName, Note[]> = {
  signIn: [
    { type: 'triangle', freq: 587.33, start: 0, dur: 0.42, gain: 0.16, attack: 0.012, hold: 0.05, lowpassHz: 3200 },
    { type: 'sine', freq: 1174.66, start: 0, dur: 0.3, gain: 0.07, attack: 0.012, hold: 0.05, lowpassHz: 3200 },
    { type: 'triangle', freq: 739.99, start: 0.085, dur: 0.44, gain: 0.16, attack: 0.012, hold: 0.05, lowpassHz: 3200 },
    { type: 'sine', freq: 1479.98, start: 0.085, dur: 0.32, gain: 0.07, attack: 0.012, hold: 0.05, lowpassHz: 3200 },
    { type: 'triangle', freq: 880, start: 0.17, dur: 0.48, gain: 0.18, attack: 0.012, hold: 0.05, lowpassHz: 3200 },
    { type: 'sine', freq: 1174.66, start: 0.17, dur: 0.48, gain: 0.12, attack: 0.015, hold: 0.05, lowpassHz: 3200 },
  ],
  message: [
    { type: 'triangle', freq: 987.77, start: 0, dur: 0.22, gain: 0.19, attack: 0.004, hold: 0.035, lowpassHz: 3600 },
    { type: 'sine', freq: 1975.53, start: 0, dur: 0.14, gain: 0.07, attack: 0.003, hold: 0.035, lowpassHz: 3600 },
    { type: 'triangle', freq: 739.99, start: 0.075, dur: 0.22, gain: 0.17, attack: 0.004, hold: 0.035, lowpassHz: 3600 },
    { type: 'sine', freq: 1479.98, start: 0.075, dur: 0.14, gain: 0.06, attack: 0.003, hold: 0.035, lowpassHz: 3600 },
    { type: 'triangle', freq: 987.77, start: 0.15, dur: 0.28, gain: 0.21, attack: 0.004, hold: 0.035, lowpassHz: 3600 },
    { type: 'sine', freq: 1975.53, start: 0.15, dur: 0.18, gain: 0.08, attack: 0.003, hold: 0.035, lowpassHz: 3600 },
  ],
  nudge: buildNudgeRattle(),
  finished: [
    { type: 'triangle', freq: 523.25, start: 0, dur: 0.26, gain: 0.17, attack: 0.008, hold: 0.035, lowpassHz: 3800 },
    { type: 'triangle', freq: 659.25, start: 0.09, dur: 0.28, gain: 0.17, attack: 0.008, hold: 0.035, lowpassHz: 3800 },
    { type: 'triangle', freq: 783.99, start: 0.18, dur: 0.3, gain: 0.18, attack: 0.008, hold: 0.035, lowpassHz: 3800 },
    { type: 'triangle', freq: 1046.5, start: 0.27, dur: 0.44, gain: 0.2, attack: 0.008, hold: 0.045, lowpassHz: 4200 },
  ],
};
