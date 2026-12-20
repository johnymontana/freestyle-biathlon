"""Render the riders' barks (#182) with a local Kokoro model.

Each rider speaks in a voice of their own from the Kokoro v1.0 voice pack. Until the maintainer
has listened to and approved each voice and its licence, only auditions are rendered, and never
into src/assets:

    python scripts/audio/barks.py /path/to/model-directory --audition /path/outside/the/repo
"""
import argparse
import subprocess
from pathlib import Path
import numpy as np
from kokoro_onnx import Kokoro
from render import band, rms

SR = 24000

# Rider id: (Kokoro voice, speed). All twelve are from Montana, so the voices are the American
# English ones, never am_michael, which is the announcer's.
VOICES = {
    "rider-01": ("af_nicole", 0.92),  # Wren: low, dry and unhurried
    "rider-02": ("af_heart", 0.98),  # Ilse: warm and measured, a coach's calm
    "rider-03": ("am_puck", 1.1),  # Pip: light and quick, apologises a lot
    "rider-04": ("am_liam", 1.14),  # Tobin: eager and fast, cracks when excited
    "rider-05": ("af_sarah", 0.94),  # Noor: quiet and precise
    "rider-06": ("am_eric", 1.02),  # Lio: big and theatrical
    "rider-07": ("am_fenrir", 1.0),  # Bram: loud and gravelly
    "rider-08": ("am_echo", 0.9),  # Elias: soft and careful
    "rider-09": ("af_bella", 1.04),  # Sunny: easy and teasing
    "rider-10": ("af_kore", 0.88),  # Hollis: slow, gravelly and plain-spoken
    "rider-11": ("af_nova", 1.12),  # Juno: bright and fast
    "rider-12": ("af_aoede", 1.04),  # Kestrel: clear, confident, a little impatient
}

# Audition lines: a taunt, a pass, a fall and a win in each rider's manner.
AUDITION = {
    "rider-01": ["Keep up.", "Excuse me.", "That'll leave a mark.", "Told you."],
    "rider-02": ["Breathe, then go.", "On your left, nice and easy.", "Okay. Up you get.", "Good race, everyone."],
    "rider-03": ["Sorry! Coming through!", "Oops, sorry, passing!", "Ow. Sorry. My fault.", "Wait, did I win?"],
    "rider-04": ["Watch this, watch this!", "Yes! Got you!", "No no no no!", "I won? I won!"],
    "rider-05": ["Five targets. Five.", "Passing.", "Recount.", "Clean."],
    "rider-06": ["Ladies and gentlemen!", "Make way for the show!", "And the crowd gasps!", "Thank you, thank you!"],
    "rider-07": ["Out of my way!", "Ha! Too slow!", "Argh! Who put that there?!", "Bram! Wins! Again!"],
    "rider-08": ["Take it steady.", "I'll just slip by.", "Hm. Too much edge.", "Oh. That went well."],
    "rider-09": ["Aw, you trying today?", "Bye now!", "Ha, okay, that was funny.", "Easy, easy."],
    "rider-10": ["Don't get clever.", "Coming by.", "Well. That's snow.", "That'll do."],
    "rider-11": ["Ha! Race you!", "Zoom! Sorry, not sorry!", "Whoa, ha, okay!", "Ha! Did you see that?"],
    "rider-12": ["Let's go, I'm waiting.", "Move.", "Seriously?", "As planned."],
}


def voice(wav):
    """Close and dry, as heard from a rider's emitter: trimmed, banded and lightly levelled."""
    live = np.flatnonzero(abs(wav) > max(abs(wav)) * .012)
    x = wav[max(0, live[0] - 240):live[-1] + 480]
    x = band(x, 90, 9000, SR)
    x = np.tanh(x * .36 / rms(x))
    return .9 * x * .2 / rms(x)


def audition(k, out):
    out.mkdir(parents=True, exist_ok=True)
    gap = np.zeros(int(.45 * SR))
    for rid, (name, speed) in VOICES.items():
        clips = []
        for line in AUDITION[rid]:
            raw, rate = k.create(line, voice=name, speed=speed, lang="en-us")
            assert rate == SR
            clips += [voice(raw), gap]
        path = out / f"{rid}-{name}.mp3"
        subprocess.run([
            "ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1",
            "-i", "-", "-codec:a", "libmp3lame", "-b:a", "48k", str(path),
        ], input=np.concatenate(clips).astype("<f4").tobytes(), check=True)
        print(path)


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("models", type=Path)
    args.add_argument("--audition", type=Path, required=True)
    a = args.parse_args()
    root = Path(__file__).resolve().parents[2]
    if root in a.audition.resolve().parents:
        raise SystemExit("Render auditions outside the repository until each voice is approved.")
    audition(Kokoro(str(a.models / "kokoro-v1.0.onnx"), str(a.models / "voices-v1.0.bin")), a.audition)
