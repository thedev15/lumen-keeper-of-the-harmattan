# LUMEN — Keeper of the Harmattan: DeepSeek on AgentRouter $20 game test

26 Dec 2026. Precious asked: "Use deep seek instead on agentrouter let's see how a 20 dollars premium feel game will look"

## Verdict first

**Closest yet, still not $20.** The look is genuinely premium — Harmattan-dusk art direction, serif display type, glow, moon, skyline, polished menus — and DeepSeek wrote **all** of the game code itself this time (unlike the Kyma run, where Oscar finished `main.js`). But the moment-to-moment game is thin: you are a glowing orb in a big empty circle collecting dots while small shadow blobs drift at you. A $20 game needs character, density, variety and depth this does not have yet. As a free browser arcade game it would impress; as a paid $20 product, not yet.

## Route verification

- AgentRouter model list: HTTP 200, only `deepseek-v4.1-flash` listed.
- Tiny live probe: HTTP 200, exact reply `SCADA_OK`, served model `deepseek-v4.1-flash`, 2.4s, 64 total tokens. No dollar cost/balance was exposed by the relay.
- Engine preset `agentrouter` (all roles → deepseek-v4.1-flash). Key used only via Secure Vault runtime surrogate; never printed, logged or shown on screen.

## What Scadacode/DeepSeek built

One concept, chosen by the model: **LUMEN — Keeper of the Harmattan**. Night market courtyard, you are a lantern Keeper; collect ember motes to build a Light Chain combo, pulse/dash to burn back Gloomlings, fill each wave's mote quota, boss "The Long Dark" every 5th wave (3 pulse hits).

Files (all model-written): `SPEC.md`, `index.html`, `style.css`, `js/audio.js` (WebAudio synth music/SFX + mute), `js/world.js`, `js/main.js`, `tests/smoke.py`, `README.md`. No external assets.

Features present in code and/or verified by play-test: title/how-to/pause/game-over screens, best score + best wave saved (localStorage), HUD (light, chain multiplier, wave, embers, hearts), waves with quotas, boss cadence every 5th wave, combo multiplier, pulse + dash, particles/rings/floating text, damage + invulnerability, responsive canvas, touch UI elements, sound toggle.

## Oscar vs Scada split (honest)

- **Scadacode/DeepSeek:** concept, spec, every line of game code, smoke tests, the Stage 2 fix of its own failing boss-cadence test, audio/world/main updates.
- **Oscar:** prompts, approvals, recording rig, restarting after the browser crashed under load, stopping the Stage 2 run once the smoke suite passed (a later approval card would not render/scroll into view), copying files to the deliverable folder, vision play-test, video edit, this report. **Oscar wrote no game code.**

## Play-test evidence (Oscar vision)

- Title screen: premium, clean, best-light/best-wave cards, Play/How to Play, sound toggle.
- Gameplay: arena, motes, Gloomlings with pale eyes, pulse ring visible, HUD live, hearts + wave progress bottom-left.
- Pause: polished card, Resume/Restart/Quit, blurred world behind.
- Game over (idle until hearts ran out): "The Light Fades", final light / wave reached / best light, Play Again / Title.
- `python3 tests/smoke.py`: **All smoke checks passed** (after Stage 2 fix; Stage 1 had 1 failure, boss cadence).
- Not verified by play: boss fight itself (needs reaching wave 5), power-ups in action, touch controls on a real phone, audio quality by ear.

## Numbers

- Prompts sent: 2 (Stage 1 spec+skeleton, Stage 2 finish/polish). Both logged verbatim in `work/prompts.txt`.
- Engine calls: 33. Input tokens 766,195; output tokens 126,257 (output includes heavy reasoning; one Stage 1 call alone returned ~47k output tokens).
- Dollar cost: **not exposed by AgentRouter** (`cost_usd: null`). Token volume is high because the engine resends growing context/files each call — that is the real cost risk to watch, even on a cheap flash model.
- Recording: ~29 minutes real capture edited to 52.8s, 1920×1080 master, WhatsApp encode 385 KB.
- Failures on camera: browser/rig crash mid-Stage-1 (files survived), empty chat history after restart (fresh chat, workspace intact), approval cards needing manual hunting, final approval card unreachable so Oscar stopped the run after tests passed.

## vs Pixel Quest (Kyma free models)

- Kyma: provider reliability was the blocker, Oscar finished `main.js`, verdict not $20.
- DeepSeek/AgentRouter: route stayed up, model followed the action format, finished a complete playable game alone, art direction far stronger. New blockers are different: token/context burn, slow long reasoning calls, and game-design depth — not reliability.

## What would make it $20

A real Keeper character with animation, denser courtyard (stalls, lanterns, obstacles), enemy variety + behaviours, power-up choices between waves, levels/areas beyond one circle, boss patterns, music that evolves, meta-progression/unlocks, and juice tuned by playing it — several more staged prompts, each play-tested.

Nothing pushed, posted or deployed.

## Continuation — 26 Dec 2026 (Precious: continue to full $20)

Route re-verified live: AgentRouter models HTTP 200, only deepseek-v4.1-flash; probe SCADA_OK.
Staged Scadacode CLI prompts (DeepSeek/AgentRouter), Oscar wrote no game code:
- Stage 3: animated Keeper character (hooded robe, swinging lantern, facing/bob/hurt/dash) + denser courtyard (stalls, awnings, crates, pots, rugs, lantern strings), wired into draw.
- Stage 4a: 5 enemy types — Gloomling chaser, Dart telegraph-lunge, Splitter, Wraith orbit-dive, Brute 3HP — distinct drawing, wave unlocks.
- Stage 4b: boon choice between waves (3 cards, keys 1/2/3 + tap: heart/wider pulse/dash/boots/chain/ember), 5 areas (Night Market, Harmattan Rooftops, Old Well Quarter, Star Caravan Camp, The Long Dark Gate) with tints/banners, boss patterns (telegraphed charge, summon, shadow ring, enrage, hp scales).
- Stage 5: evolving music layers via setIntensity, meta-progression embers + 4 unlocks, juice (low-health vignette, wave-clear confetti, mote streaks, dash rings), stall obstacle collision, smoke tests expanded, drawGlow NaN guard after play-test error.
Failures honest: first stage-3 prompt reread loop + empty responses (output cap 8192 eaten by reasoning; fixed max_output_tokens 32768 in project config), approval-mode blocked edits until full autonomy set in isolated workspace, one DSML tool-format leak, stage 4b combined prompt failed empty twice before splitting. Commands denied in-engine; Oscar verified externally.
QA (Oscar headless Chromium vision): title, gameplay with Keeper+courtyard, enemy lineup, boon choice cards, wave-5 boss, pause, game over — zero console errors final run. tests/smoke.py all pass. Choice flow verified state play->choice->play wave2; boss wave5 verified.
Numbers continuation: ~127 logged turns in final logs, 2.34M input (2.07M cache-read), 272k output, 1.67M weighted; plus ~350k weighted in overwritten failed stage-3a attempts, so ~2.0M weighted total continuation. Dollar cost still not exposed by AgentRouter. Cumulative with v1 (892k raw) this is expensive context burn — cache saved most input.
APK: lumen-keeper-of-the-harmattan.apk 37,621 bytes, signed v2/v3 verified, WebView wrapper by Oscar containing final game assets (main.js 50,031 bytes in APK). Not device-tested on Infinix.
Dev log: 35s master 1.9MB + WhatsApp 326KB, burned captions, honest split. Poster from boss frame.
Verdict: much closer — real character, density, enemy variety, build choices, areas, boss patterns, meta, evolving music. Still honest: not proven $20. Arena remains one circle with tint changes, Keeper small, stalls tangential, no story/levels beyond waves, touch/audio/boss-ring not device-verified, balance untuned by long human play. As premium free/cheap arcade it now impresses; $20 needs content depth + tuning + device polish.
Nothing posted/pushed/deployed.
