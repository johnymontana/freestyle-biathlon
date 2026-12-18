"""Offline sound bank helpers. Only the rendered MP3s and cue sheets ship."""
from pathlib import Path
import json
import subprocess
import numpy as np
from scipy.signal import butter, sosfilt

OUT = Path(__file__).resolve().parents[2] / "src/assets/audio"
OUT.mkdir(parents=True, exist_ok=True)


def band(x, lo, hi, rate):
    return sosfilt(butter(2, [lo, hi], btype="bandpass", fs=rate, output="sos"), x, axis=0)


def rms(x):
    return np.sqrt(np.mean(x ** 2)) + 1e-9


def encode(name, samples, rate, bitrate=192):
    channels = 1 if samples.ndim == 1 else samples.shape[1]
    subprocess.run([
        "ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(rate),
        "-ac", str(channels), "-i", "-", "-codec:a", "libmp3lame", "-b:a",
        f"{bitrate}k", str(OUT / f"{name}.mp3")
    ], input=samples.astype("<f4").tobytes(), check=True)


def sprite(name, clips, rate, bitrate):
    gap = np.zeros((round(rate * .17), *next(iter(clips.values())).shape[1:]))
    chunks, index, offset = [gap], {}, len(gap)
    for key, x in clips.items():
        index[key] = [round(offset / rate, 6), round(len(x) / rate, 6)]
        chunks.extend([x, gap])
        offset += len(x) + len(gap)
    encode(name, np.concatenate(chunks), rate, bitrate)
    (OUT / f"{name}.json").write_text(json.dumps(index, indent=2) + "\n")
