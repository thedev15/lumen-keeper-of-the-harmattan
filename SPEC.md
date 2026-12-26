# LUMEN — Keeper of the Harmattan

A browser arcade game with a premium, hand-crafted feel. No external assets: canvas, CSS and WebAudio only.

## Concept
Night has fallen on a dusty West-African market courtyard. You are the **Keeper**, a small lantern of warm light. Harmattan dust drifts across the square; **Gloomlings** (soft, shadowy creatures with pale eyes) crawl in from the dark edges to smother your light. Sweep up glowing **ember motes** to feed your lantern, chain them for multipliers, and burn the dark back with a **Pulse** of light.

Art direction: **"Harmattan dusk"** — deep indigo and plum night, amber lantern gold, dusty peach haze, thin grain, soft bloom. Typography: a serif display for the title, clean sans for UI. Everything glows; nothing is flat.

## Core loop
1. Move the Keeper around the circular courtyard.
2. Collect ember motes before they fade — each one builds the **Light Chain** (combo).
3. Gloomlings chase you. Burn them with **Pulse** (area burst) or slip past with **Dash**.
4. Fill the wave's mote quota to clear the wave and earn a bonus.
5. Every 5th wave, **The Long Dark** (a boss shade) arrives — hit it with three pulses.
6. Survive as long as you can; beat your best score.

## Controls
| Action | Keyboard / mouse | Touch |
|---|---|---|
| Move | WASD or Arrow keys | Drag anywhere — a joystick appears under your thumb |
| Pulse | Space, Left click, or click/tap the Pulse button | Pulse button (bottom-right) |
| Dash | Shift, Right click, or the Dash button | Dash button |
| Pause | P or Esc | Pause button (top-right) |

## Levels / progression
- Endless waves. Wave N needs `8 + 2N` motes and spawns more, faster Gloomlings.
- Every 5th wave: boss wave with The Long Dark (3 hits) plus a small escort.
- Wave-clear bonus: `50 × wave × multiplier`.
- Player has 3 **hearts** (light). A hit removes one, grants 1.2s of invulnerability, and breaks the chain.

## Boss / escalating waves
- **The Long Dark**: large shade, slow, leaves a dark trail, splits into 2 Gloomlings when defeated. Takes 3 pulses (a pulse on it flashes its ring).
- After wave 10, Gloomling speed and count keep ramping gently; no hard cap — it's an endless chase for score.

## Power-ups
Dropped every 12 motes collected (random, lasts a few seconds, shown in HUD):
- **Magnet** — motes drift toward the Keeper (8s).
- **Wide Pulse** — next 3 pulses have 1.6× radius.
- **Slow Dusk** — Gloomlings move at 45% speed (6s).

## Combos
- Each mote: `+10 × multiplier`; each Gloomling burned: `+25 × multiplier`.
- Chain timer 2.5s; multiplier = `1 + floor(chain / 4)`, capped at ×8.
- Taking damage resets the chain. HUD shows chain, timer bar and multiplier.

## Juice
- Screen shake on pulse, hit and boss kill; short hit-stop on boss kill.
- Expanding pulse rings, mote sparkles, Gloomling smoke puffs, floating score numbers.
- Player trail, glow, squash on dash; vignette flash on damage; combo colour shift.
- Harmattan dust drifting across the scene; moon halo; flickering lantern posts.
- Slow-motion beat when a wave is cleared.

## Sound design (WebAudio synth, no files)
- Pentatonic pluck per mote (pitch rises with chain).
- Low thump + shimmer for Pulse; filtered noise whoosh for Dash.
- Soft minor drone pad underneath; heartbeat when on the last heart.
- Wave-clear chime, boss horn, game-over fall, UI ticks. Mute toggle persisted.

## Menus / screens
- **Title**: logo, best score & best wave, Play, How to Play, Sound toggle.
- **How to Play**: controls (keyboard + touch), rules, power-ups, Back.
- **Pause**: Resume, Restart, Quit to title, Sound toggle.
- **Game Over**: final score, wave reached, best score, "New Best" badge when beaten, Play Again, Title.
- High score stored locally.

## Save state
`localStorage['lumen.save.v1']`: `{ best, bestWave, muted, runs }`. Written on game over, wave clear and mute toggle. Corrupt data is ignored safely.

## Responsive + touch
- Canvas fills the viewport; DPR-aware; arena scales with `min(width, height)`.
- Overlay screens are scrollable, safe-area aware, readable at 390px wide.
- Touch controls appear only on coarse pointers: drag joystick + Pulse / Dash buttons, with generous hit areas.

## Quality bar
Premium arcade polish: consistent palette, motion, sound, no dead buttons, no placeholder text, 60fps-friendly canvas, clean multi-file structure.

## File plan
- `index.html` — shell, canvas, HUD, all overlay screens.
- `style.css` — theme, layout, screens, responsive.
- `js/audio.js` — WebAudio synth (`LumenAudio`).
- `js/world.js` — canvas renderer (`LumenWorld`).
- `js/main.js` — game state, loop, input, rules, persistence, UI wiring.
- `tests/smoke.py` — static + logic checks runnable with plain Python.
- `README.md` — how to run and play.
