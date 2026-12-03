---
inclusion: always
---

# Retro art and audio rules

## Royalty-free, procedural only

- Every visual is SVG generated in code (React components or functions that return SVG markup) or CSS gradients. No raster images except the store icon PNG, which is rendered from our own `icon.svg`.
- Every sound is synthesized at runtime with the Web Audio API (oscillators, gain envelopes, filters, noise buffers). No `.wav`, `.mp3`, `.ogg` or sampled audio in the repo.
- No Microsoft icons, logos, butterflies, sounds, fonts (no Tahoma, Segoe or Trebuchet files) or trademarks. Use only the generic stack `font-family: system-ui, sans-serif`; never name or bundle a specific font.
- No third-party icon packs, clip art or fonts.

## Look

- Luna/Aero feel: glossy blue title bar (vertical gradient `#3d8eed` to `#0a58c9` with a white 35% highlight band on the top half), rounded 6 px window corners, pale blue list background `#eef4fd`, glass buttons with inner highlight.
- Status orbs: radial gradients. Online `#4cd44c`, Busy `#e03c31`, Away `#f2b632`, Offline `#9aa4ad`.
- Buddy avatars: deterministic from a seed string (hash to hue, shape, accessory), so a buddy always looks the same. The mascot is our own 3D volumetric Aero glass Kiro pawn/ghost buddy (sculpted spherical head, rounded translucent glass bell body with scalloped hem, curved dome specular arc, dark-navy eyes with catchlights); the sign-in screen orbits an Emerald-Mint twin (`#e8fff1` -> `#29c968` -> `#0b6b34`) and a Sapphire-Azure twin (`#e6f4ff` -> `#2b8bf3` -> `#0c49a1`) over floor drop shadows on a luminous tilted 3D ring.
- Nudge: 600 ms panel shake (CSS transform keyframes, max 6 px), disabled when `prefers-reduced-motion: reduce` (show a flash instead).

## Sounds (all short, peak gain at most 0.25)

- Sign-in: warm 3-step glass electric-piano / celesta rising chordal flourish (`D5 587.33 Hz` at 0.00 s, `F#5 739.99 Hz` at 0.085 s, `A5 880 Hz` + shimmer `D6 1174.66 Hz` at 0.17 s; layered `triangle` body + soft `sine` harmonic overtone, `lowpassHz: 3200`, ~0.48 s decay).
- Message: crisp 3-note woody-glass marimba triad (`B5 987.77 Hz` at 0.00 s, `F#5 739.99 Hz` at 0.075 s, `B5 987.77 Hz` at 0.15 s; layered `triangle` + octave `sine` ping, `lowpassHz: 3600`, ~0.28 s decay).
- Nudge/buzz: double-burst physical window buzz/rattle (`0.00 s–0.22 s` and `0.26 s–0.52 s`): layered low buzz (`sawtooth` 68 Hz + `square` 102 Hz with `tremoloHz: 22`, `lowpassHz: 650`) plus crisp frame rattle (`noise`, `lowpassHz: 1500`, `tremoloHz: 25`) synced to the 600 ms shake.
- Kiro finished: bright 4-note crystal arpeggio (`C5 523.25 Hz` -> `E5 659.25 Hz` -> `G5 783.99 Hz` -> `C6 1046.50 Hz`).
