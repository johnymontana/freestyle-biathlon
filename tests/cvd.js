// Colour vision deficiency simulation and colour difference for the map palettes' tests (#300).
// The matrices are Machado, Oliveira and Fernandes (2009) at full severity, applied in linear
// RGB; the difference is CIEDE2000 on CIELAB (D65), where about 2 is just noticeable.
const MATRICES = {
  normal: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritan: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
}
export const VISIONS = Object.keys(MATRICES)

const parse = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const linear = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const clamp = (v) => Math.min(1, Math.max(0, v))

// `over` at `alpha` on `ground`, as [r, g, b].
export const blend = (over, ground, alpha = 1) => {
  const a = parse(over),
    b = parse(ground)
  return a.map((v, i) => v * alpha + b[i] * (1 - alpha))
}

// A colour ([r, g, b]) as CIELAB, as that vision sees it.
export function lab(colour, vision = 'normal') {
  const c = colour.map(linear),
    m = MATRICES[vision]
  const [r, g, b] = [0, 3, 6].map((o) => clamp(m[o] * c[0] + m[o + 1] * c[1] + m[o + 2] * c[2]))
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116)
  const x = f((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047),
    y = f(0.2126729 * r + 0.7151522 * g + 0.072175 * b),
    z = f((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}

export function deltaE([L1, a1, b1], [L2, a2, b2]) {
  const rad = Math.PI / 180
  const mean = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2
  const G = 0.5 * (1 - Math.sqrt(mean ** 7 / (mean ** 7 + 25 ** 7)))
  const p1 = a1 * (1 + G),
    p2 = a2 * (1 + G)
  const C1 = Math.hypot(p1, b1),
    C2 = Math.hypot(p2, b2)
  const hue = (a, b) => (a || b ? (Math.atan2(b, a) / rad + 360) % 360 : 0)
  const h1 = hue(p1, b1),
    h2 = hue(p2, b2)
  let dh = C1 * C2 ? h2 - h1 : 0
  if (dh > 180) dh -= 360
  if (dh < -180) dh += 360
  const dL = L2 - L1,
    dC = C2 - C1,
    dH = 2 * Math.sqrt(C1 * C2) * Math.sin((dh / 2) * rad)
  const L = (L1 + L2) / 2,
    C = (C1 + C2) / 2
  let h = C1 * C2 ? (h1 + h2) / 2 : h1 + h2
  if (C1 * C2 && Math.abs(h1 - h2) > 180) h += h < 180 ? 180 : -180
  const T =
    1 -
    0.17 * Math.cos((h - 30) * rad) +
    0.24 * Math.cos(2 * h * rad) +
    0.32 * Math.cos((3 * h + 6) * rad) -
    0.2 * Math.cos((4 * h - 63) * rad)
  const SL = 1 + (0.015 * (L - 50) ** 2) / Math.sqrt(20 + (L - 50) ** 2),
    SC = 1 + 0.045 * C,
    SH = 1 + 0.015 * C * T
  const RT =
    -2 * Math.sqrt(C ** 7 / (C ** 7 + 25 ** 7)) * Math.sin(60 * Math.exp(-(((h - 275) / 25) ** 2)) * rad)
  return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH))
}

// The closest pair of a set of colours in one vision: { value, pair }. colours: [[name, [r, g, b]]].
export function closest(colours, vision) {
  let best = { value: Infinity, pair: '' }
  for (let i = 0; i < colours.length; i++)
    for (let j = i + 1; j < colours.length; j++) {
      const value = deltaE(lab(colours[i][1], vision), lab(colours[j][1], vision))
      if (value < best.value) best = { value, pair: colours[i][0] + ' / ' + colours[j][0] }
    }
  return best
}
