"""Glacier Radio. Three original stereo arrangements, rendered at build source time."""
from functools import lru_cache
import numpy as np
from numpy import exp, sin, pi
from render import encode, band, rms

SR = 44100
rng = np.random.default_rng(3234)


def time(seconds):
    return np.arange(round(seconds * SR)) / SR


def sweep(hz):
    return sin(2 * pi / SR * np.cumsum(hz))


def noise(t, lo, hi):
    x = band(rng.normal(size=len(t)), lo, hi, SR)
    return x / rms(x)


def env(t, attack=.001, release=.018):
    return np.minimum(1, t / attack) * np.minimum(1, (t[-1] - t) / release)


def kit(style):
    # Musical kick tail with a fast pitch dive and a little beater noise.
    t = time(.52)
    body = sweep([48, 52, 46][style] + 135*exp(-t*39) + 260*exp(-t*280))
    kick = np.tanh(1.9*body*exp(-t*8) + .31*noise(t, 2200, 8100)*exp(-t*280))
    sounds = {"k": kick * env(t, .0003)}
    skin = sweep(183 + 135*exp(-t*60)) + .58*sin(2*pi*336*t)
    snap = noise(t, 1200, 10300)
    clap = 0
    for tap in [0, .009, .017, .026]:
        clap += noise(t, 710, 3600)*(t>tap)*exp(-np.maximum(t-tap, 0)*85)
    dry = .85*skin*exp(-t*25) + .43*snap*exp(-t*16)
    sounds["s"] = np.tanh(dry + [.4, .72, .49][style]*clap)*env(t)
    sounds["rim"] = np.tanh(.65*noise(t, 600, 6200)*exp(-t*105) +
                             (sin(2*pi*545*t)+sin(2*pi*918*t))*exp(-t*68))*env(t)
    for key, decay in [("hat", 51), ("open", 12), ("ride", 5)]:
        metal = sum(np.sign(sin(2*pi*hz*t)) for hz in (373, 511, 881, 1021, 1481, 1799))
        x = .31*band(metal, 6500, 15000, SR) + .48*noise(t, 6750, 15800)
        sounds[key] = np.tanh(x)*exp(-decay*t)*env(t, .00025)
    t = time(2.9)
    sounds["crash"] = noise(t, 4400, 15400)*exp(-1.9*t)*env(t, .005)
    return sounds


@lru_cache(maxsize=320)
def synth(kind, midi, span, glide=0, detune=0):
    t = time(span)
    freq = 440 * 2 ** ((midi - 69 + detune)/12)
    p = 2*pi*freq*t
    if kind in ("sub", "bounce", "reese"):
        rise = np.clip((t/span-.55)/.36, 0, 1)
        p = 2*pi/SR*np.cumsum(freq * 2**(glide*rise/12) * (1+.32*exp(-t*92)))
        x = sin(p) + .20*sin(2*p) - .13*sin(3*p)
        if kind == "sub":
            x = np.tanh(1.6*x)*exp(-t*.7)
        if kind == "bounce":
            x = np.tanh(x + .62*sin(2*p+3.3*sin(p)*exp(-t*16)))*exp(-t*3.3)
        if kind == "reese":
            x = np.tanh(1.65*x + .33*sin(3.024*p+sin(p*2)*.8) + .35*sin(1.975*p))
        return x*env(t, .004, .034)
    if kind == "keys":
        # Electric piano tine and hammer.
        x = sin(p + 1.65*exp(-t*8)*sin(2.005*p)) + .28*sin(2.002*p)*exp(-t*3)
        x += .14*sin(6.98*p)*exp(-t*21)
        return x*exp(-t*2.6)*env(t, .003, .075)
    if kind == "bell":
        x = sin(p + 2.1*exp(-t*11)*sin(2.73*p)) + .28*sin(2.01*p) + .17*sin(1.5*p)
        return x*exp(-t*3.3)*env(t, .002, .055)
    if kind == "brass":
        a = p - (1-exp(-t*62))*freq*.012 + .044*sin(t*34)
        x = sum(sin(a*n + .14*sin(a))*exp(-t*n*.53)/n**.8 for n in range(1, 13))
        return np.tanh(x*1.34)*env(t, .021, .072)
    if kind == "pad":
        x = sum(sin(p*n + n*.1*sin(14*t))/n for n in range(1, 6))
        return x*env(t, .21, .28)
    # Bright unison saw with a decaying harmonic envelope.
    x = 0
    for cents in [-.147, -.036, .079, .155]:
        a = p*2**(cents/12) + cents*26
        x += sum(sin(a*n)*exp(-t*n*.55)/n for n in range(1, min(21, int(15400/freq))))
    return np.tanh(x*.57)*env(t, .008, .08)

# Sixteenth-note grids. Chords are voiced independently of the bass line.
SCORES = [
    ("cold-snap", 104, [
        (29, [53, 60, 63, 68, 72]), (37, [53, 60, 65, 68]),
        (32, [55, 60, 63, 67]), (27, [55, 61, 65, 70]),
    ], [
        [(0, 77, 2), (3, 80, 1.7), (6, 75, 3), (10, 72, 1.6), (13, 68, 2)],
        [(1, 72, 1.2), (3, 73, 2.5), (9, 68, 1), (10, 72, 1.4), (13, 65, 2)],
        [(0, 75, 1), (1, 77, 1), (3, 75, 3), (8, 72, 1.4), (11, 68, 3)],
        [(2, 70, 2), (5, 67, 1.7), (9, 65, 1), (10, 67, 1.7), (13, 70, 1)],
    ]),
    ("lift-off", 128, [
        (30, [54, 61, 69, 73]), (38, [54, 62, 66, 69]),
        (33, [52, 61, 64, 69]), (28, [52, 59, 68, 71]),
    ], [
        [(0, 78, 3), (3, 73, 2), (6, 81, 4), (11, 80, 2), (14, 76, 2)],
        [(2, 78, 3), (6, 73, 2), (9, 74, 2), (12, 73, 2), (14, 69, 2)],
        [(0, 76, 3), (3, 73, 2), (6, 81, 4), (11, 80, 2), (14, 76, 2)],
        [(2, 80, 3), (6, 76, 2), (9, 71, 2), (12, 73, 2), (14, 76, 2)],
    ]),
    ("night-line", 146, [
        (31, [55, 62, 70, 74]), (27, [51, 58, 67, 74]),
        (34, [53, 58, 65, 74]), (29, [53, 60, 69, 75]),
    ], [
        [(0, 79, 4), (4, 74, 2), (7, 70, 2), (10, 74, 3), (14, 69, 2)],
        [(0, 67, 4), (3, 70, 2), (6, 74, 3), (12, 75, 2), (14, 74, 1)],
        [(0, 77, 3), (3, 74, 2), (6, 70, 2), (10, 74, 2), (11, 77, 2), (14, 81, 2)],
        [(0, 75, 3), (4, 72, 2), (6, 69, 3), (10, 65, 2), (13, 69, 1), (14, 70, 1)],
    ]),
]


def render(style, loop=None):
    # loop: the first bar of an 8-bar section to render as four looping stems (#180) instead
    # of the whole arrangement. Two bars of tail are rendered past it and folded back.
    name, bpm, chords, hook = SCORES[style]
    unit = 15 / bpm
    bars = [48, 64, 72][style]
    first = loop or 0
    size = round(unit * 16 * (bars if loop is None else LOOP_BARS + 2) * SR)
    rhythm, bass, melody = [np.zeros((size, 2), np.float32) for _ in range(3)]
    harmony, lead = (melody, melody) if loop is None else (melody, np.zeros((size, 2), np.float32))
    duck = np.ones(size, np.float32)
    sounds = kit(style)
    pump = [.61, .89, .67][style] * exp(-time(.42) * [19, 12, 22][style])
    swing = [.16, .034, .063][style]

    def position(step):
        delay = swing if step % 2 == 1 else 0
        return round((16 * (bar - first) + step + delay) * unit * SR)

    def play(bus, step, wav, vol, pan=0):
        start = position(step)
        n = min(len(wav), size-start)
        if n > 0:
            bus[start:start+n, 0] += wav[:n] * vol * np.sqrt(1-pan)
            bus[start:start+n, 1] += wav[:n] * vol * np.sqrt(1+pan)

    def hit(key, step, vol, pan=0):
        play(rhythm, step, sounds[key], vol, pan)
        if key == "k":
            start = position(step)
            n = min(len(pump), size-start)
            duck[start:start+n] = 1 - pump[:n]

    def note(key, step, pitch, span, vol, pan=0, width=0, bus=None):
        for part in [-1, 1] if width else [0]:
            wav = synth(key, pitch, unit*span, detune=part*width)
            play(bus if bus is not None else harmony, step, wav, vol*(.63 if width else 1), pan+part*.66)

    for bar in range(first, bars if loop is None else first + LOOP_BARS):
        i, j, section = bar % 4, bar % 8, bar // 8
        drop = section in (0, 2, 3, 5, 7)
        build = section in (1, 4, 6) and j >= 4
        stripped = not drop and not build
        fill = i == 3
        root, chord = chords[i]
        if not j and drop:
            hit("crash", 0, .086, .16)
        kicks = [
            [[0, 3, 6, 10, 11], [0, 2, 7, 10, 14], [0, 3, 6, 8, 11, 14], [0, 6, 9, 10]],
            [[0, 4, 8, 12]]*4,
            [[0, 6, 11], [2, 5, 10, 14], [0, 3, 6, 10, 13], [0, 7, 12]],
        ][style][i]
        if stripped:
            kicks = [0, 10] if section == 1 else []
        if build and j >= 6:
            kicks = [0, 4] if j == 6 else [0]
        for k in kicks:
            hit("k", k, .87 if k % 2 == 0 else .74)
        if not stripped or section == 1:
            for s in ([8] if style == 2 else [4, 12]):
                hit("s", s + (.066 if not style else 0), .64)
                if drop:
                    hit("s", s+.155, .18, -.45)
            if fill and not build:
                for s in ([13, 14, 15.5] if j == 7 else [7, 15]):
                    hit("rim" if style == 2 else "s", s, .23, .38)
            if style == 0:
                hit("s", 7, .119, -.4)
                hit("rim", 13 if i % 2 else 9, .19, .55)
        if build:
            for s in np.arange(0, 14 if j == 7 else 16, [2, 2, 1, .5][j-4]):
                hit("s", s, .045 + (j-4+s/16)*.072, .38*sin(s))
            if j == 4:
                t = time(62*unit)
                up = t / t[-1]
                riser = noise(t, 800, 8100)*.108 + .054*sweep(153*2**(up*3))
                play(rhythm, 0, riser*up**2*env(t, .2, .04), 1)
        for s in range(16):
            if stripped and s % 4 != 2 or build and j == 7 and s > 12:
                continue
            if s % 2 == 1 and rng.random() < [.6, .8, .36][style]:
                continue
            opened = (s%4 == 2 and style == 1) or (s == 14 and not fill)
            vol = .2 if opened else (.07 if s % 2 else .15)
            hit("open" if opened else "hat", s, vol*rng.uniform(.76, 1.08), .14*sin(s)-.18)
        if style == 2 and not stripped:
            for roll in range(6):
                hit("hat", (4 if i%2 else 12)+roll/3, .1+.02*roll, -.64+.2*roll)
        if section in (3, 5) and drop:
            for step in [2, 6, 10, 14]:
                hit("ride", step, .064, .58)

        if not stripped and not (build and j >= 6):
            pattern = [
                [(0, 3, 0), (3, 2, 12), (6, 3, 0), (10, 3, 7), (14, 2, 0)],
                [(2, 1.9, 0), (6, 1.9, 0), (9, 1, 12), (10, 2, 0), (14, 1.4, 7)],
                [(k, (kicks+[16])[idx+1]-k, 0) for idx, k in enumerate(kicks)],
            ][style]
            for step, length, offset in pattern:
                slide = 12 if style != 1 and step >= 10 and i % 2 == 1 and length >= 2 else 0
                pitch = root + offset
                if pitch > 46:
                    pitch -= 12
                wav = synth(["sub", "bounce", "reese"][style], pitch, unit*length, slide)
                play(bass, step, wav, [.46, .62, .45][style])

        if stripped or section in (3, 5, 7) or style == 2:
            for m, n in enumerate(chord):
                note("pad", 0, n, 16, .046 if style != 2 else .031, width=.072)
        if style != 2 or stripped:
            stabs = [0, 6, 11] if style == 0 else [2, 6, 10, 14]
            if stripped:
                stabs = [0, 9]
            for step in stabs:
                for m, n in enumerate(chord):
                    note("keys" if not style or stripped else "saw", step+m*.018, n,
                         7 if stripped else 2.9, .102 if not style or stripped else .069, -.35+m*.17)
        if drop or stripped:
            voice = ["brass", "saw", "bell"][style] if drop else ["keys", "bell", "keys"][style]
            for step, pitch, span in hook[i]:
                if (stripped or section == 3) and step >= 8:
                    continue
                if j > 3 and step >= 8:
                    pitch -= 12
                note(voice, step, pitch, span + (2 if voice in ("bell", "keys") else 0),
                     [.165, .196, .221][style], width=.052, bus=lead)
                if section in (2, 5, 7) and step < 7:
                    note("keys", step, pitch-12, 4, .092, .31, bus=lead)
            if section == 3 or stripped:
                for k in range(4):
                    note("bell" if style == 1 else "keys", 8+k*2, chord[(k+bar)%4]+12,
                         3.5, .145, .58*sin(k))
        if style == 0 and fill:
            # Record-stop chirps, cut rhythmically against the last snare.
            t = time(3*unit)
            phase = 2*pi*t/t[-1]
            scratch = sweep(300+590*sin(phase) + 103*sin(phase*3))
            scratch = band(np.tanh(scratch*4)+.24*rng.standard_normal(len(t)), 370, 3800, SR)
            play(rhythm, 12.7, scratch*env(t, .02, .03)*abs(sin(phase*1.5)), .155, .24)

    if loop is not None:
        return stems(name, bpm, unit, size, rhythm, bass, harmony, lead, duck)
    # Stereo dotted-eighth delay returns, sidechain pump and soft bus saturation.
    for step, amount in [(6, .094), (3, .203)]:
        samples = round(step * unit * SR)
        melody[samples:] += melody[:-samples, ::-1]*amount
    mix = rhythm + bass*duck[:, None] + melody*(.19+.81*duck[:, None])
    mix *= env(time(size/SR), .001, 1.45)[:, None]
    mix = .89*np.tanh(1.44*mix)
    mix *= .198/rms(mix)
    print(name, round(size/SR, 1), "s, peak", abs(mix).max(), flush=True)
    encode(name, mix, SR)
    synth.cache_clear()


# Adaptive music (#180). Each track's second drop, bars 16 to 23, as four stems that loop and
# can be mixed: drums, bass, harmony and lead. Each file holds the loop with PAD seconds of its
# own end before it and of its start after it, so playback can loop from PAD to PAD + length
# without a seam whatever the decoder's delay, and the four stems share one timing.
LOOP_BARS = 8
LOOP_FROM = 16
PAD = .5
STEMS = {"drums": 80, "bass": 48, "harmony": 64, "lead": 64}


def stems(name, bpm, unit, size, rhythm, bass, harmony, lead, duck):
    length = round(unit * 16 * LOOP_BARS * SR)
    for bus in (harmony, lead):
        for step, amount in [(6, .094), (3, .203)]:
            samples = round(step * unit * SR)
            bus[samples:] += bus[:-samples, ::-1]*amount
    parts = {"drums": rhythm, "bass": bass*duck[:, None],
             "harmony": harmony*(.19+.81*duck[:, None]), "lead": lead*(.19+.81*duck[:, None])}
    for key, x in parts.items():
        # Fold the tail past the loop back onto its start, so the loop is circular.
        x = x[:length] + np.pad(x[length:], ((0, 2*length - size), (0, 0)))
        parts[key] = x
    # Saturate each stem as the full mix is saturated, then scale the set so all four
    # together match the full tracks' loudness.
    parts = {key: np.tanh(1.44*x) for key, x in parts.items()}
    norm = .198 / rms(sum(parts.values()))
    pad = round(PAD * SR)
    for key, x in parts.items():
        x = x*norm
        x = np.concatenate([x[-pad:], x, x[:pad]])
        encode(f"stems/{name}-{key}", x if key != "bass" else x.mean(axis=1), SR, STEMS[key])
    print(name, "stems", round(length/SR, 3), "s", flush=True)
    return {"bpm": bpm, "bars": LOOP_BARS, "loop": [PAD, round(length/SR, 6)]}


def stingers(style):
    # Short phrases in the track's key: a Rush step, Rush complete, taking the lead, a clean
    # range and the finish.
    name, bpm, chords, hook = SCORES[style]
    root, chord = chords[0]
    beat = 60 / bpm
    out = {}

    def phrase(notes, seconds, crash=0):
        x = np.zeros((round(seconds*SR), 2))
        for at, kind, pitch, span, vol, pan in notes:
            wav = synth(kind, pitch, span)
            start = round(at*SR)
            n = min(len(wav), len(x)-start)
            x[start:start+n, 0] += wav[:n]*vol*np.sqrt(1-pan)
            x[start:start+n, 1] += wav[:n]*vol*np.sqrt(1+pan)
        if crash:
            t = time(seconds)
            x += (crash*noise(t, 4400, 15400)*exp(-2.4*t))[:, None]
        x[-round(.05*SR):] *= np.linspace(1, 0, round(.05*SR))[:, None]
        return .8*np.tanh(1.5*x)

    top = sorted(chord)[-1]
    out["step"] = phrase([(i*beat/4, "bell", top+o, beat/2, .32, .3*(i-1)) for i, o in enumerate([0, 5, 12])], .9)
    out["rush"] = phrase([(0, "brass", n, beat*2, .2, (k-1.5)*.3) for k, n in enumerate(chord[:4])] +
                         [(0, "sub", root+12, beat*2, .5, 0)], 1.8, .12)
    out["lead"] = phrase([(i*beat/2, "brass", top+o, beat*.6, .3, 0) for i, o in enumerate([-5, 0, 2, 7])], 1.6)
    out["clean"] = phrase([(i*beat/6, "bell", n+12, beat, .22, .25*(k-1.5))
                           for i, (k, n) in enumerate(enumerate(chord[:4]))], 1.3)
    out["finish"] = phrase([(0, "pad", n, beat*4, .12, (k-1.5)*.4) for k, n in enumerate(chord)] +
                           [(0, "brass", n+12, beat*3, .16, (k-1.5)*.3) for k, n in enumerate(chord[:3])] +
                           [(0, "sub", root+12, beat*3, .5, 0)], 2.6, .16)
    return {f"{name}:{k}": v for k, v in out.items()}


if __name__ == "__main__":
    import json
    import sys
    from render import OUT, sprite
    if "--stems" not in sys.argv:
        for index in range(3):
            render(index)
    (OUT / "stems").mkdir(exist_ok=True)
    # Stems draw from their own seed, so they render the same with or without the full tracks.
    rng = np.random.default_rng(180)
    sheet = {}
    for index in range(3):
        sheet[SCORES[index][0]] = render(index, LOOP_FROM)
        synth.cache_clear()
    cues = {}
    for index in range(3):
        cues.update(stingers(index))
    sprite("stems/stingers", cues, SR, 64)
    sheet["stingers"] = json.loads((OUT / "stems/stingers.json").read_text())
    (OUT / "stems/stingers.json").unlink()
    (OUT / "stems.json").write_text(json.dumps(sheet, indent=2) + "\n")
