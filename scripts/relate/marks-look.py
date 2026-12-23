"""Prototype (#430, work 7): measures the captures of marks-look.mjs and draws the contact sheets.

    python3 scripts/relate/marks-look.py measure OUT results.json
    python3 scripts/relate/marks-look.py sheets OUT captures/marks-look
    python3 scripts/relate/marks-look.py strips OUT captures/marks-look
    python3 scripts/relate/marks-look.py frames OUT captures/marks-look
    python3 scripts/relate/marks-look.py colours

Needs numpy and Pillow. Measures come from the PNG captures only. The colour maths is that of
tests/cvd.js, over whole pictures.
"""
import glob
import json
import os
import re
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

LOOKS = ['none', 'natural', 'patrol', 'both']
TITLES = {'none': 'No mark', 'natural': 'Natural', 'patrol': 'Patrol', 'both': 'Both'}
MATRICES = {
    'normal': [1, 0, 0, 0, 1, 0, 0, 0, 1],
    'protan': [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
    'deutan': [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
    'tritan': [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
}


def lab(rgb, vision='normal'):
    v = np.asarray(rgb, float) / 255
    c = np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)
    c = np.clip(c @ np.array(MATRICES[vision]).reshape(3, 3).T, 0, 1)
    m = np.array([[0.4124564, 0.3575761, 0.1804375], [0.2126729, 0.7151522, 0.072175], [0.0193339, 0.119192, 0.9503041]])
    t = c @ m.T / np.array([0.95047, 1, 1.08883])
    f = np.where(t > 216 / 24389, np.cbrt(t), ((24389 / 27) * t + 16) / 116)
    x, y, z = f[..., 0], f[..., 1], f[..., 2]
    return np.stack([116 * y - 16, 500 * (x - y), 200 * (y - z)], -1)


def delta_e(p, q):
    (l1, a1, b1), (l2, a2, b2) = p, q
    rad = np.pi / 180
    mean = (np.hypot(a1, b1) + np.hypot(a2, b2)) / 2
    g = 0.5 * (1 - np.sqrt(mean**7 / (mean**7 + 25**7)))
    p1, p2 = a1 * (1 + g), a2 * (1 + g)
    c1, c2 = np.hypot(p1, b1), np.hypot(p2, b2)
    hue = lambda a, b: (np.arctan2(b, a) / rad + 360) % 360 if a or b else 0
    h1, h2 = hue(p1, b1), hue(p2, b2)
    dh = h2 - h1 if c1 * c2 else 0
    dh += -360 if dh > 180 else 360 if dh < -180 else 0
    dl, dc, dH = l2 - l1, c2 - c1, 2 * np.sqrt(c1 * c2) * np.sin(dh / 2 * rad)
    L, C = (l1 + l2) / 2, (c1 + c2) / 2
    h = (h1 + h2) / 2 if c1 * c2 else h1 + h2
    if c1 * c2 and abs(h1 - h2) > 180:
        h += 180 if h < 180 else -180
    cos = lambda d: np.cos(d * rad)
    t = 1 - 0.17 * cos(h - 30) + 0.24 * cos(2 * h) + 0.32 * cos(3 * h + 6) - 0.2 * cos(4 * h - 63)
    sl = 1 + 0.015 * (L - 50) ** 2 / np.sqrt(20 + (L - 50) ** 2)
    sc, sh = 1 + 0.045 * C, 1 + 0.015 * C * t
    rt = -2 * np.sqrt(C**7 / (C**7 + 25**7)) * np.sin(60 * np.exp(-(((h - 275) / 25) ** 2)) * rad)
    return float(np.sqrt((dl / sl) ** 2 + (dc / sc) ** 2 + (dH / sh) ** 2 + rt * dc / sc * dH / sh))


def pixels(path):
    return np.asarray(Image.open(path).convert('RGB')).astype(int)


def moved(a, b):
    return np.abs(a - b).max(-1)


def box(mask, ratio):
    ys, xs = np.nonzero(mask)
    if not len(xs):
        return None
    return [round(float(v) / ratio, 1) for v in (xs.min(), ys.min(), xs.max() - xs.min() + 1, ys.max() - ys.min() + 1)]


def measure_stop(out, name):
    facts = json.load(open(f'{out}/{name}.json'))
    get = lambda part: pixels(f'{out}/{name}.{part}.png')
    none = get('none')
    ratio = facts['canvas'][0] / facts['viewport'][0]
    row = {k: facts[k] for k in ('name', 'device', 'quality', 'seed', 'tree', 'asked', 'd', 'x', 'speed', 'distance', 'camera', 'canvas', 'mode', 'conditions', 'frozen', 'place')}
    row['pixelRatio'] = round(ratio, 3)
    looks = {l: get(l) for l in LOOKS[1:]}
    row['changed'] = {}
    for look, im in looks.items():
        d = moved(im, none)
        n = int((d > 16).sum())
        row['changed'][look] = {'over16': n, 'over8': int((d > 8).sum()), 'over32': int((d > 32).sum()), 'css': round(n / ratio**2), 'box': box(d > 16, ratio)}
    if not os.path.exists(f'{out}/{name}.mask0.png'):
        return row
    code = sum((moved(get(f'mask{b}'), none) > 8).astype(int) << b for b in range(3))
    crown = code == 1
    row['crown'] = {'pixels': int(crown.sum()), 'css': round(int(crown.sum()) / ratio**2)}
    L0, Ln = lab(none), lab(looks['natural'])
    neighbours = [L0[code == i + 2].mean(0) for i in range(len(facts['others'])) if (code == i + 2).sum() >= 40]
    row['crown']['neighbours'] = len(neighbours)
    if crown.sum() >= 20:
        row['crown']['unmarked'] = [round(float(v), 1) for v in L0[crown].mean(0)]
        row['crown']['natural'] = [round(float(v), 1) for v in Ln[crown].mean(0)]
        row['crown']['drop'] = round(float((Ln[crown].mean(0) - L0[crown].mean(0))[0]), 1)
        if len(neighbours) > 1:
            near = np.array(neighbours)[:, 0]
            sd = near.std(ddof=1)
            row['crown'].update(
                neighbourL=[round(float(v), 1) for v in near],
                spread=round(float(sd), 2),
                difference=round(float(Ln[crown].mean(0)[0] - near.mean()), 1),
                ratio=round(float((Ln[crown].mean(0)[0] - near.mean()) / sd), 1),
                unmarkedRatio=round(float((L0[crown].mean(0)[0] - near.mean()) / sd), 1),
            )
    # What stands before the crown: the skier, then the page's own display.
    whole = moved(get('alone0'), get('alone1')) > 8
    skier = whole & (moved(none, get('alone1')) > 8)
    hud = np.zeros_like(whole)
    for _, x, y, w, h in facts['covers']:
        x0, y0 = max(0, int(x * ratio)), max(0, int(y * ratio))
        hud[y0 : max(0, int((y + h) * ratio)), x0 : max(0, int((x + w) * ratio))] = True
    n = max(1, int(whole.sum()))
    row['hidden'] = {'crownWithoutSkier': int(whole.sum()), 'bySkier': round(float(skier.sum() / n), 2), 'byDisplay': round(float((whole & hud).sum() / n), 2)}
    # The marker's bright bands as drawn, against what stood behind them.
    im = looks['patrol']
    bright = (moved(im, none) > 16) & (im[..., 0] - im[..., 1] > 40) & (im[..., 2] - im[..., 1] > 20)
    row['patrol'] = {'bright': int(bright.sum()), 'box': row['changed']['patrol']['box']}
    if bright.sum() >= 3:
        a, b = im[bright].mean(0), none[bright].mean(0)
        row['patrol'].update(
            colour=[int(v) for v in a],
            behind=[int(v) for v in b],
            deltaE={v: round(delta_e(lab(a, v), lab(b, v)), 1) for v in MATRICES},
        )
    return row


def measure(out, target):
    rows = []
    for path in sorted(glob.glob(f'{out}/full-*.json') + glob.glob(f'{out}/flat-*.json')):
        rows.append(measure_stop(out, os.path.basename(path)[:-5]))
    data = json.load(open(target)) if os.path.exists(target) else {}
    data['stops'] = rows
    json.dump(data, open(target, 'w'), indent=1)
    print(f"{'stop':32} seed frozen speed   changed>16 (css) nat/pat/both     crown drop ratio(unm) skier hud  marker css  dE n/p/d/t")
    for r in rows:
        c, k = r['changed'], r.get('crown', {})
        p = r.get('patrol', {})
        b = p.get('box')
        print(
            f"{r['name']:32} {r['seed']:3} {str(r['frozen']):5} {r['speed']:5.1f}  "
            + '/'.join(f"{c[l]['over16']}({c[l]['css']})" for l in LOOKS[1:])
            + f"  {k.get('css', '')} {k.get('drop')} {k.get('ratio')}({k.get('unmarkedRatio')}) "
            + f"{r.get('hidden', {}).get('bySkier')} {r.get('hidden', {}).get('byDisplay')} "
            + (f"{b[2]:.0f}x{b[3]:.0f}" if b else '-')
            + ' ' + '/'.join(str(v) for v in p.get('deltaE', {}).values())
        )


def font(size):
    for path in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'):
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default(size)


def fit(sheet, path, limit=1_480_000):
    """Saves as JPEG at 85 or better, scaling the sheet down only if it would pass the limit."""
    while True:
        for quality in (92, 88, 85):
            sheet.save(path, quality=quality, subsampling=0, optimize=True)
            if os.path.getsize(path) <= limit:
                print(path, sheet.size, quality, os.path.getsize(path) // 1000, 'kB')
                return
        sheet = sheet.resize((int(sheet.width * 0.9), int(sheet.height * 0.9)), Image.LANCZOS)


def panel(path, facts, w, h, scale):
    """The page cut round the tree, `scale` picture pixels to a CSS pixel and never enlarged."""
    im = Image.open(path).convert('RGB')
    s = im.width / facts['viewport'][0]
    vw, vh = facts['viewport']
    p = facts['place']
    # Low on the tree, where the boughs and the marker are, and always inside the page.
    cx = min(max(p['x'], w / 2), vw - w / 2)
    cy = min(max(p['foot'] - 0.3 * h, h / 2), vh - h / 2)
    cut = im.crop(tuple(round(v * s) for v in (cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2)))
    return cut.resize((round(w * scale), round(h * scale)), Image.LANCZOS)


def sheet(out, stem, distances, target, w, h, scale, title):
    top, bar = 62, 26
    pw, ph = round(w * scale), round(h * scale)
    canvas = Image.new('RGB', (pw * len(distances) + 4 * (len(distances) - 1), top + (ph + bar) * len(LOOKS)), 'white')
    pen = ImageDraw.Draw(canvas)
    pen.text((8, 8), title, fill='black', font=font(20))
    note = 'Every column is one frozen moment. '
    if '-1382' in stem:
        note += 'At 60 and 80 m the large spruce is a nearer one, never marked: it hides most of the marked tree. See the 1669 m sheet for those distances.'
    elif '-1669' in stem:
        note += 'At 80 m the player stands in the hollow of a nearer tree: the marked pine is far off, beside it.'
    size = 14
    while pen.textlength(note, font=font(size)) > canvas.width - 16:
        size -= 1
    pen.text((8, 36), note, fill='black', font=font(size))
    for j, distance in enumerate(distances):
        name = f'{stem}-{distance}'
        if not os.path.exists(f'{out}/{name}.json'):
            continue
        facts = json.load(open(f'{out}/{name}.json'))
        for i, look in enumerate(LOOKS):
            x, y = j * (pw + 4), top + i * (ph + bar)
            pen.text((x + 6, y + 4), f'{TITLES[look]}, {distance} m', fill='black', font=font(16))
            canvas.paste(panel(f'{out}/{name}.{look}.page.png', facts, w, h, scale), (x, y + bar))
    fit(canvas, target, 1_480_000 if re.search(r'sheet-\w+\.jpg$', target) else 1_150_000)


DEVICES = {
    'desktop': (2, 300, 330, 1.6, 'Desktop 1280x720'),
    'phone390': (1, 230, 330, 2, 'Phone 390x844'),
    'phone360': (1, 230, 330, 2, 'Phone 360x780'),
}


def sheets(out, target):
    os.makedirs(target, exist_ok=True)
    far = [15, 25, 40, 60, 80]
    for device, (quality, w, h, scale, title) in DEVICES.items():
        for tree in (1382, 1669):
            stem = f'full-{device}-q{quality}-{tree}'
            if glob.glob(f'{out}/{stem}-*.json'):
                name = f'sheet-{device}' + ('' if tree == 1382 else '-1669')
                sheet(out, stem, far, f'{target}/{name}.jpg', w, h, scale, f'{title}, the tree at {tree} m, default graphics')
        if glob.glob(f'{out}/full-{device}-q0-1382-*.json'):
            sheet(out, f'full-{device}-q0-1382', far, f'{target}/sheet-{device}-lowest.jpg', w, h, scale, f'{title}, the tree at 1382 m, lowest graphics')
        if device != 'phone360' and glob.glob(f'{out}/flat-{device}-1382-*.json'):
            sheet(out, f'flat-{device}-1382', [25, 40, 60], f'{target}/sheet-{device}-flat-light.jpg', w, h, scale, f'{title}, 1382 m, snowfall and grey light')


# The part of the page a strip shows, in CSS pixels, and the size of a panel.
STRIPS = {'desktop': (330, 240), 'phone390': (280, 270), 'phone360': (280, 270)}


def strips(out, target):
    """One strip a device: rows the four scenes, columns every 0.2 s, one picture pixel to a CSS pixel."""
    plan = {}
    for device, (w, h) in STRIPS.items():
        name = f'approach-{device}-1382'
        if not os.path.exists(f'{out}/{name}.json'):
            continue
        frames = json.load(open(f'{out}/{name}.json'))['frames']
        vw, vh = frames[0]['viewport']
        # One place on the page for the whole strip, so that what moves in it moved on the screen.
        far = [f['place'] for f in frames if f['distance'] > 12]
        cx = min(max(float(np.median([p['x'] for p in far])), w / 2), vw - w / 2)
        cy = min(max(float(np.median([p['foot'] for p in far])) - 0.2 * h, h / 2), vh - h / 2)
        canvas = Image.new('RGB', (w * len(frames), h * len(LOOKS)))
        for i in range(len(frames)):
            for j, look in enumerate(LOOKS):
                im = Image.open(f'{out}/{name}.{i:02}.{look}.page.png').convert('RGB')
                s = im.width / vw
                cut = im.crop(tuple(round(v * s) for v in (cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2)))
                canvas.paste(cut.resize((w, h), Image.LANCZOS), (i * w, j * h))
        fit(canvas, f'{target}/approach-{device}.jpg', 1_480_000)
        if Image.open(f'{target}/approach-{device}.jpg').width != canvas.width:
            print('the strip was scaled down: make its panels smaller')
        plan[device] = {'w': w, 'h': h, 'metres': [round(f['distance']) for f in frames]}
    page = open(os.path.join(os.path.dirname(__file__), 'marks-look-motion.html')).read()
    open(f'{target}/motion.html', 'w').write(page.replace('/*PLAN*/ {}', json.dumps(plan)))


def frames(out, target):
    """Whole pages, as a player sees them."""
    for device, quality, size in (('desktop', 2, (1440, 810)), ('phone390', 1, (780, 1688))):
        for tree, distance in ((1382, 25), (1382, 40), (1669, 60)):
            for look in LOOKS[:3]:
                im = Image.open(f'{out}/full-{device}-q{quality}-{tree}-{distance}.{look}.page.png').convert('RGB')
                im = im.resize(size, Image.LANCZOS)
                fit(im, f'{target}/frame-{device}-{distance}m-{look}.jpg', 340_000)


def colours():
    rgb = lambda h: [int(h[i : i + 2], 16) for i in (1, 3, 5)]
    against = {'orange gates': '#ff5018', 'cyan fork gates': '#29e4ff', 'navy': '#0a2040', 'lime pennants': '#dbff19', 'blue edge flags': '#1c75cc', 'rider 06 violet': '#c03ad8', 'snow': '#dfe8f2', 'dark band': '#14101c'}
    print(f"{'#ff2fa8 against':18}" + ''.join(f'{v:>9}' for v in MATRICES))
    for name, h in against.items():
        print(f'{name:18}' + ''.join(f"{delta_e(lab(rgb('#ff2fa8'), v), lab(rgb(h), v)):9.0f}" for v in MATRICES))


if __name__ == '__main__':
    {'measure': measure, 'sheets': sheets, 'strips': strips, 'frames': frames, 'colours': colours}[sys.argv[1]](*sys.argv[2:])
