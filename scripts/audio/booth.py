"""Render the original Glacier Rush radio script with a local Kokoro model.

Also renders the race calls (#181): each rider's first name, as the subject of a call and as its
last word, and the phrases that follow it, from src/assets/audio/stories.json. The game joins a
name clip and a phrase clip into one call. Writes booth.mp3 and calls.mp3 with their cue sheets.
"""
import json
import re
import sys
from pathlib import Path
import numpy as np
from scipy.signal import fftconvolve
from kokoro_onnx import Kokoro
from render import band, rms, sprite

LINES = {
    "intro": "Welcome to Glacier Rush!",
    "mountain": "Glacier Park! Turn it UP!",
    "back": "Back on the mountain!",
    "go": "Let's ride!",
    "drop": "Drop IN!",
    "send": "Send it!",
    "air": "Oh, that's HUGE!",
    "orbit": "Are we landing today?!",
    "lift": "Look at that hang time!",
    "spin": "Three sixty!",
    "flip": "Back flip!",
    "front": "Front flip!",
    "grab": "Tail grab!",
    "cork": "Cork seven twenty!",
    "rodeo": "Rodeo!",
    "cross": "Cross mute!",
    "daffy": "Daffy!",
    "double": "Make it a double!",
    "chain": "Keep it going!",
    "combo": "What a combo!",
    "ice": "That landing was ice cold!",
    "stomp": "Stomped it!",
    "bolt": "Bolted to the snow!",
    "smooth": "Butter smooth!",
    "clean": "Oh, nice and clean!",
    "rush": "Glacier RUSH!",
    "fire": "You just lit up the mountain!",
    "triple": "Three tricks, one jump! That's wild!",
    "crush": "You're crushing it!",
    "forest": "Taking the tree line!",
    "woods": "Into the woods!",
    "secret": "Found the secret line!",
    "gates": "Five gates in a row!",
    "streak": "Still on a roll!",
    "fast": "Now we're moving!",
    "range": "On the range. Stay cool!",
    "steady": "Steady now!",
    "bull": "Bullseye!",
    "dead": "Dead center!",
    "sweep": "Clean sweep!",
    "five": "Five for five!",
    "last": "Bring it home!",
    "finish": "Across the line!",
    "wrap": "What a run, Glacier Park!",
    "best": "New record! That's how it's done!",
    "check": "Mic check! Glacier Radio, live!",
}

SR = 24000
rng = np.random.default_rng(865)
# Short stadium reflections, then a filtered slapback below the direct signal.
t = np.arange(int(.39 * SR)) / SR
room = rng.normal(size=len(t)) * np.exp(-t * 14) * (t > .019)
room *= .22 / np.linalg.norm(room)
for delay, mix in [(0, 1), (.038, .15), (.092, .11), (.182, .085), (.28, .052)]:
    room[int(SR * delay)] += mix


def announce(key, wav):
    live = np.flatnonzero(abs(wav) > max(abs(wav)) * .012)
    x = wav[max(0, live[0]-420):live[-1]+860]
    # Accentuate the attack, stretch the stressed vowel and pitch down the release.
    u = np.linspace(0, 1, len(x))
    lift = 1.065 if key in ("go", "rush", "air", "sweep", "fire", "drop") else 1.015
    playback = lift + .082 * np.sin(2 * np.pi * (.74*u + .06)) + .019*np.sin(16*u)
    pos = np.cumsum(playback)
    x = np.interp(pos[pos < len(x)], np.arange(len(x)), x)
    x = band(x, 112, 9400, SR)
    x += .42 * band(x, 1550, 4150, SR)
    x = np.tanh(x * .49 / rms(x))
    # Cut the first syllable on two of the big combo drops like a DJ cue pad.
    if key in ("rush", "fire"):
        chop = x[:int(.128*SR)].copy()
        chop[-360:] *= np.linspace(1, 0, 360)
        x = np.concatenate([chop*.6, chop*.83, x])
    x = fftconvolve(x, room)
    x = band(x, 94, 9700, SR)
    x *= .219 / rms(x[:-len(room)])
    return .95 * np.tanh(x)


ROOT = Path(__file__).resolve().parents[2]
STORIES = json.loads((ROOT / "src/assets/audio/stories.json").read_text())


def riders():
    """Each rider's permanent id and first name, from the cast vault (#163)."""
    for note in sorted((ROOT / "docs/cast/Rider").glob("rider-*.md")):
        text = note.read_text()
        rid = re.search(r'^name: "?([a-z0-9-]+)"?$', text, re.M).group(1)
        short = re.search(r'^short: "?([^"\n]+)"?$', text, re.M).group(1)
        yield rid, short


def calls():
    """The call scripts: who.<id> opens a call, whom.<id> ends one, <story>.<n> is a phrase."""
    lines = {}
    for rid, short in riders():
        lines[f"who.{rid}"] = f"{short},"
        lines[f"whom.{rid}"] = f"{short}!"
    for story, phrases in STORIES.items():
        for n, phrase in enumerate(phrases):
            lines[f"{story}.{n}"] = phrase
    return lines


def render(k, lines):
    bank = {}
    for key, script in lines.items():
        raw, rate = k.create(script, voice="am_michael", speed=1.04, lang="en-us")
        assert rate == SR
        bank[key] = announce(key, raw)
    return bank


if __name__ == "__main__":
    home = Path(sys.argv[1])
    k = Kokoro(str(home / "kokoro-v1.0.onnx"), str(home / "voices-v1.0.bin"))
    sprite("booth", render(k, LINES), SR, 96)
    # Calls are short and many: speech at 32 kbps keeps the bank small (#181).
    sprite("calls", render(k, calls()), SR, 32)
