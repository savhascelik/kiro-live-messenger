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
- Buddy avatars: deterministic from a seed string (hash to hue, shape, accessory), so a buddy always looks the same. The mascot is our own glowing "Kiro ghost" buddy.
- Nudge: 600 ms panel shake (CSS transform keyframes, max 6 px), disabled when `prefers-reduced-motion: reduce` (show a flash instead).

## Sounds (all short, peak gain at most 0.25)

- Sign-in: two rising sine notes (E5 then B5), 90 ms each, soft attack.
- Message: single triangle ding (A5) with 250 ms exponential decay.
- Nudge/buzz: 55 Hz square wave with 18 Hz tremolo plus low-passed noise rattle, 450 ms.
- Kiro finished: three-note descending chime (G5, E5, C5).
