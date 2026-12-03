import type { SoundName } from '../state/effects';

export interface Note {
  type: OscillatorType | 'noise';
  freq: number;
  start: number; // seconds from play()
  dur: number; // seconds
  gain: number;
  tremoloHz?: number;
  lowpassHz?: number;
}

export const MAX_GAIN = 0.25;

/** Sound recipes as data. Pitches follow .kiro/steering/retro-art-audio.md. */
export const RECIPES: Record<SoundName, Note[]> = {
  signIn: [
    { type: 'sine', freq: 659.25, start: 0, dur: 0.09, gain: 0.2 },
    { type: 'sine', freq: 987.77, start: 0.09, dur: 0.09, gain: 0.2 },
  ],
  message: [{ type: 'triangle', freq: 880, start: 0, dur: 0.25, gain: 0.2 }],
  nudge: [
    { type: 'square', freq: 55, start: 0, dur: 0.45, gain: 0.22, tremoloHz: 18 },
    { type: 'noise', freq: 0, start: 0, dur: 0.45, gain: 0.12, lowpassHz: 900 },
  ],
  finished: [
    { type: 'sine', freq: 783.99, start: 0, dur: 0.16, gain: 0.18 },
    { type: 'sine', freq: 659.25, start: 0.16, dur: 0.16, gain: 0.18 },
    { type: 'sine', freq: 523.25, start: 0.32, dur: 0.3, gain: 0.18 },
  ],
};
