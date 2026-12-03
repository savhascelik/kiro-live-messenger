import type { SoundName } from '../state/effects';

export interface Note {
  type: OscillatorType | 'noise';
  freq: number;
  start: number; // seconds from play()
  dur: number; // seconds
  gain: number;
  attack?: number; // seconds
  tremoloHz?: number;
  lowpassHz?: number;
}

export const MAX_GAIN = 0.25;

/** Synthesized early-2000s messenger sound recipes. Pitches follow .kiro/steering/retro-art-audio.md. */
export const RECIPES: Record<SoundName, Note[]> = {
  signIn: [
    { type: 'triangle', freq: 587.33, start: 0, dur: 0.42, gain: 0.16, attack: 0.012, lowpassHz: 3200 },
    { type: 'sine', freq: 1174.66, start: 0, dur: 0.3, gain: 0.07, attack: 0.012, lowpassHz: 3200 },
    { type: 'triangle', freq: 739.99, start: 0.085, dur: 0.44, gain: 0.16, attack: 0.012, lowpassHz: 3200 },
    { type: 'sine', freq: 1479.98, start: 0.085, dur: 0.32, gain: 0.07, attack: 0.012, lowpassHz: 3200 },
    { type: 'triangle', freq: 880, start: 0.17, dur: 0.48, gain: 0.18, attack: 0.012, lowpassHz: 3200 },
    { type: 'sine', freq: 1174.66, start: 0.17, dur: 0.48, gain: 0.12, attack: 0.015, lowpassHz: 3200 },
  ],
  message: [
    { type: 'triangle', freq: 987.77, start: 0, dur: 0.22, gain: 0.19, attack: 0.004, lowpassHz: 3600 },
    { type: 'sine', freq: 1975.53, start: 0, dur: 0.14, gain: 0.07, attack: 0.003, lowpassHz: 3600 },
    { type: 'triangle', freq: 739.99, start: 0.075, dur: 0.22, gain: 0.17, attack: 0.004, lowpassHz: 3600 },
    { type: 'sine', freq: 1479.98, start: 0.075, dur: 0.14, gain: 0.06, attack: 0.003, lowpassHz: 3600 },
    { type: 'triangle', freq: 987.77, start: 0.15, dur: 0.28, gain: 0.21, attack: 0.004, lowpassHz: 3600 },
    { type: 'sine', freq: 1975.53, start: 0.15, dur: 0.18, gain: 0.08, attack: 0.003, lowpassHz: 3600 },
  ],
  nudge: [
    { type: 'sawtooth', freq: 68, start: 0, dur: 0.22, gain: 0.2, attack: 0.005, tremoloHz: 22, lowpassHz: 650 },
    { type: 'square', freq: 102, start: 0, dur: 0.22, gain: 0.14, attack: 0.005, tremoloHz: 22, lowpassHz: 650 },
    { type: 'noise', freq: 0, start: 0, dur: 0.22, gain: 0.14, attack: 0.004, tremoloHz: 25, lowpassHz: 1500 },
    { type: 'sawtooth', freq: 68, start: 0.26, dur: 0.26, gain: 0.22, attack: 0.005, tremoloHz: 22, lowpassHz: 650 },
    { type: 'square', freq: 102, start: 0.26, dur: 0.26, gain: 0.15, attack: 0.005, tremoloHz: 22, lowpassHz: 650 },
    { type: 'noise', freq: 0, start: 0.26, dur: 0.26, gain: 0.15, attack: 0.004, tremoloHz: 25, lowpassHz: 1500 },
  ],
  finished: [
    { type: 'triangle', freq: 523.25, start: 0, dur: 0.26, gain: 0.17, attack: 0.008, lowpassHz: 3800 },
    { type: 'triangle', freq: 659.25, start: 0.09, dur: 0.28, gain: 0.17, attack: 0.008, lowpassHz: 3800 },
    { type: 'triangle', freq: 783.99, start: 0.18, dur: 0.3, gain: 0.18, attack: 0.008, lowpassHz: 3800 },
    { type: 'triangle', freq: 1046.5, start: 0.27, dur: 0.44, gain: 0.2, attack: 0.008, lowpassHz: 4200 },
  ],
};
