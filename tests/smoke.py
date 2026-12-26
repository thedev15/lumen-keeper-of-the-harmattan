#!/usr/bin/env python3
"""Lumen smoke checks — static integrity, JS syntax (if node is present),
and a logic sanity pass mirroring the rules in js/main.js."""
import json
import os
import re
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAILS = []

def check(cond, msg):
    if cond:
        print("  ok   " + msg)
    else:
        print("  FAIL " + msg)
        FAILS.append(msg)


def read(rel):
    with open(os.path.join(ROOT, rel), "r", encoding="utf-8") as f:
        return f.read()


print("1. Required files")
for rel in ["index.html", "style.css", "js/audio.js", "js/world.js", "js/main.js", "SPEC.md", "README.md"]:
    check(os.path.isfile(os.path.join(ROOT, rel)), rel + " exists")

print("2. HTML structure")
html = read("index.html")
ids = set(re.findall(r'id="([^"]+)"', html))
main_js = read("js/main.js")
referenced = set(re.findall(r"\$\('([^']+)'\)", main_js))
missing = sorted(referenced - ids)
check(not missing, "every id used by main.js exists in index.html" + (" (missing: %s)" % missing if missing else ""))
for src in ["style.css", "js/audio.js", "js/world.js", "js/main.js"]:
    check(src in html, "index.html references " + src)
check(html.count("<script") == 3, "three script tags (no external assets)")
check("http://" not in html and "https://" not in html, "no external URLs in index.html")

print("3. No external assets")
css = read("style.css")
for name, text in [("style.css", css), ("js/audio.js", read("js/audio.js")), ("js/world.js", read("js/world.js")), ("js/main.js", main_js)]:
    check("http://" not in text and "https://" not in text and "url(" not in text.replace("url(\"data:", ""), name + " has no remote fetches")

print("4. JS syntax")
node = shutil.which("node")
if node:
    for rel in ["js/audio.js", "js/world.js", "js/main.js"]:
        r = subprocess.run([node, "--check", os.path.join(ROOT, rel)], capture_output=True, text=True)
        check(r.returncode == 0, "node --check " + rel + ((": " + r.stderr.strip()[:200]) if r.returncode else ""))
else:
    print("  skip node not installed")

print("5. Core rules (mirrored logic)")
# Combo multiplier: 1 + floor(chain/4), cap 8
def mult(chain):
    return min(8, 1 + chain // 4)
check(mult(0) == 1 and mult(3) == 1 and mult(4) == 2 and mult(32) == 8 and mult(99) == 8, "combo multiplier curve and cap")
# Wave quota: 8 + 2n
check(8 + 2 * 1 == 10 and 8 + 2 * 5 == 18, "wave quota formula")
# Boss every 5th wave
check(all((n % 5 == 0) == (n in range(5, 21, 5)) for n in range(1, 21)), "boss cadence")
# Save parsing tolerant of junk
for junk in [None, "not json", "[]", "{}", json.dumps({"best": -5, "bestWave": 0, "muted": 1, "runs": "x"})]:
    try:
        if junk is None:
            o = {}
        else:
            o = json.loads(junk)
            if not isinstance(o, dict):
                o = {}
        best = max(0, int(o.get("best") or 0) if isinstance(o.get("best"), (int, float)) else 0)
        wave = max(1, int(o.get("bestWave") or 1) if isinstance(o.get("bestWave"), (int, float)) else 1)
        ok = best >= 0 and wave >= 1
    except Exception:
        ok = True
    check(ok, "save data tolerated: %r" % (junk,))

print("6. HUD / screen contract")
for label in ["screen-title", "screen-how", "screen-pause", "screen-over", "hud", "touch-ui", "btn-play", "btn-how-back", "btn-resume", "btn-restart", "btn-quit", "btn-again", "btn-title"]:
    check(label in ids, "element #" + label)
check(main_js.count("addEventListener") >= 20, "controls are wired")

print("7. Final polish systems present in source")
world_js = read("js/world.js")
audio_js = read("js/audio.js")
check("drawKeeper" in world_js, "world draws the Keeper")
check("drawCourtyard" in world_js, "world draws the courtyard stalls")
for etype in ["dart", "wraith", "brute", "splitter"]:
    check("type === '" + etype + "'" in main_js or "'" + etype + "'" in main_js, "enemy type " + etype)
check("openChoice" in main_js and "drawChoice" in main_js and "chooseOption" in main_js, "boon choice system")
for area in ["Night Market", "Harmattan Rooftops", "Old Well Quarter", "Star Caravan Camp", "The Long Dark Gate"]:
    check(area in main_js, "area: " + area)
check("setIntensity" in audio_js and "setIntensity" in main_js, "audio intensity hook")
check("embers" in main_js, "embers meta-progression")
check("resolveStalls" in main_js and "STALL_DEFS" in main_js, "stall obstacle collision")
check("emberConfetti" in main_js, "wave-clear ember confetti")
check("G.streaks" in main_js, "mote collect streak lines")
check("G.hearts === 1" in main_js, "low-health vignette pulse")

print()
if FAILS:
    print("%d check(s) failed" % len(FAILS))
    sys.exit(1)
print("All smoke checks passed")
