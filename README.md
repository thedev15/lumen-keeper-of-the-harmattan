# LUMEN — Keeper of the Harmattan

A premium-feel browser arcade game. Canvas, CSS and WebAudio only — no images, fonts or libraries.

## Run it
Open `index.html` in any modern browser (double-click works), or serve the folder:

    python3 -m http.server 8080

Then visit `http://localhost:8080`.

## Play
- **Move:** WASD / arrow keys, hold left mouse to steer, or drag on touch.
- **Pulse:** Space, left click, or the Pulse button — bursts light, burns nearby Gloomlings, damages the boss.
- **Dash:** Shift, right click, or the Dash button.
- **Pause:** P / Esc or the pause button.

Collect embers to clear the wave and build the Light Chain (up to ×8). Every fifth wave brings **The Long Dark** boss. Three hearts; a hit breaks the chain. Best score and best wave are saved on the device.

## Files
| File | Role |
|---|---|
| `index.html` | Shell, canvas, HUD, title / how / pause / game-over screens |
| `style.css` | Harmattan-dusk theme, responsive layout, screens |
| `js/audio.js` | WebAudio synth (`LumenAudio`): plucks, pulse, pad, chimes |
| `js/world.js` | Canvas renderer (`LumenWorld`): sky, moon, dust, arena, lanterns |
| `js/main.js` | Loop, input, rules, HUD, persistence, screen wiring |
| `tests/smoke.py` | Static + logic checks (plain Python, no installs) |
| `SPEC.md` | Full design spec |

## Verify

    python3 tests/smoke.py
