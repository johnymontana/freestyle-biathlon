// Map style tokens for every 2D map. See ADR 0048 and docs/cartography/style.md.
// This file is the only place in src/carto/ that may hold a colour literal.
// It must not import three or touch the DOM.

// Five scale bands, from the whole park down to a few hundred metres.
// A map is in the first band whose floor is at or below its metres per pixel.
export const bands = Object.freeze([
  Object.freeze({ name: 'park', minMetresPerPixel: 60 }),
  Object.freeze({ name: 'district', minMetresPerPixel: 20 }),
  Object.freeze({ name: 'valley', minMetresPerPixel: 6 }),
  Object.freeze({ name: 'course', minMetresPerPixel: 1.5 }),
  Object.freeze({ name: 'detail', minMetresPerPixel: 0 }),
])

// Fixed drawing order, bottom to top. A layer never draws over a later one.
export const layers = Object.freeze([
  'relief',
  'cover',
  'ice',
  'water',
  'contours',
  'human',
  'game',
  'lettering',
])

// Winter shaded relief on a light ground. Heights in metres, azimuths in
// degrees clockwise from map north. Light comes from the north-west.
export const relief = Object.freeze({
  ramp: Object.freeze([
    Object.freeze({ height: 950, colour: '#c3ced0' }),
    Object.freeze({ height: 1800, colour: '#dfe6e9' }),
    Object.freeze({ height: 2600, colour: '#f4f6f7' }),
  ]),
  light: '#fffdf4',
  shadow: Object.freeze({ low: '#7f919b', high: '#55729f' }),
  lights: Object.freeze([
    Object.freeze({ name: 'north-west', azimuth: 315, weight: 0.7 }),
    Object.freeze({ name: 'west', azimuth: 270, weight: 0.15 }),
    Object.freeze({ name: 'north', azimuth: 0, weight: 0.15 }),
  ]),
  altitude: 45,
  // Aerial perspective: shadows are weaker in valleys than on summits.
  strength: Object.freeze({ low: 0.6, high: 1.0 }),
})

export const water = Object.freeze({ fill: '#a8c8dc', shore: '#5d8db0', label: '#2d6390' })
export const ice = Object.freeze({ fill: '#eaf3f9', edge: '#79a9c9', label: '#3d74a0' })
// Forest multiplies the shaded relief so the shading shows through.
export const forest = Object.freeze({ multiply: '#a9c0a0' })
export const rock = Object.freeze({ fill: '#c9c4bb', line: '#6e675f' })
export const contour = Object.freeze({
  ground: '#8c7b6b',
  ice: '#5f93bb',
  intervals: Object.freeze({ minor: 20, index: 100 }),
})
export const human = Object.freeze({
  boundary: '#4e8a3e',
  trail: '#8e4b2c',
  road: '#6b5a4e',
  building: '#4a4440',
})

// Line weights in CSS pixels per band. Zero means the feature is not drawn.
const weight = (minor, index, waterLine, trail, road, boundary, line, casing) =>
  Object.freeze({
    contour: Object.freeze({ minor, index }),
    water: waterLine,
    trail,
    road,
    boundary,
    race: Object.freeze({ line, casing }),
  })
export const weights = Object.freeze({
  park: weight(0, 0, 0.6, 0, 1, 1.6, 2, 1.5),
  district: weight(0, 0.6, 0.8, 0.6, 1.2, 1.8, 2.5, 1.5),
  valley: weight(0, 0.8, 1, 0.8, 1.6, 2, 3, 1.5),
  course: weight(0.5, 1, 1.2, 1, 2, 2.4, 4, 2),
  detail: weight(0.6, 1.2, 1.4, 1.2, 2.4, 2.8, 5, 2),
})

// Game colours mark game features only: race line, forks, ranges, pads and
// aircraft. The base map never uses them.
export const game = Object.freeze({
  acid: '#ddff31',
  cyan: '#41ecff',
  orange: '#ff8b49',
  ink: '#04172b',
})

// Colour-safe slot. It aliases the normal set until the colour-safe setting
// reaches the maps (#300). Replace the values there, keep the keys.
export const gameColourSafe = Object.freeze({ ...game, alias: true })

export const gameColours = (safe = false) => (safe ? gameColourSafe : game)

// The race line is acid with an ink casing on both sides.
export const raceLine = Object.freeze({ line: 'acid', casing: 'ink' })

const lettering = Object.freeze({ ink: '#2a3741', soft: '#5e6d77', light: '#6f7e88' })
const family = 'Barlow, sans-serif'
const condensed = '"Barlow Condensed", Barlow, sans-serif'
const type = (colour, options = {}) =>
  Object.freeze({
    family,
    style: 'normal',
    weight: 400,
    transform: 'none',
    tracking: 0,
    size: 12,
    colour,
    ...options,
  })
export const typeClasses = Object.freeze({
  water: type(water.label, { style: 'italic', weight: 500, size: 13 }),
  peak: type(lettering.ink, {
    weight: 500,
    size: 12.5,
    elevation: Object.freeze({ weight: 400, colour: lettering.soft, scale: 0.9 }),
  }),
  range: type(lettering.light, { weight: 300, transform: 'uppercase', tracking: 0.3, size: 16 }),
  valley: type(lettering.light, { weight: 300, transform: 'uppercase', tracking: 0.2, size: 12 }),
  region: type(lettering.soft, { transform: 'uppercase', tracking: 0.3, size: 13 }),
  pass: type(lettering.ink, { weight: 500, size: 11.5 }),
  glacier: type(ice.label, { style: 'italic', weight: 500, size: 11.5 }),
  facility: type(lettering.soft, { size: 11.5 }),
  game: type(game.ink, { family: condensed, weight: 700, size: 12 }),
})

// Lettering on the light sheet (#285): a soft halo in the ground tone under
// every name, the symbols beside points, and the placement rules.
export const labels = Object.freeze({
  halo: Object.freeze({ colour: '#f2f5f6', alpha: 0.85, width: 3.5 }),
  symbol: lettering.ink,
  // No name smaller than this, in CSS pixels, on any map.
  minSize: 11,
  // At most one name per this many square CSS pixels of map.
  density: 9000,
})
// Today's dark atlas colours, moved here unchanged when the drawing moved to
// src/carto/layers/ (#275). Only the layers use them. The base map issues of
// #273 replace each entry with the tokens above; delete the group when empty.
export const legacy = Object.freeze({
  acid: '#ddff31',
  ink: '#04172b',
  white: 'white',
  bright: '#fff',
  halo: '#061b32bd',
  grid: '#d4edff25',
  mask: '#0013288a',
  boundary: '#9cc9d6',
  trail: '#d2e8faac',
  trailWide: '#bcd9ef77',
  explored: '#63eaff',
  course: '#dcf4ff',
  forkCasing: '#061c32',
  fork: '#41ecff',
  range: '#ff8b49',
  tree: '#062738c9',
  treeEdge: '#d4fbff',
  trunk: '#ffc882',
  trunkEdge: '#13333d',
  track: '#65efff',
  heading: '#ff9247',
  pad: '#04172b88',
  pin: '#0e243c',
  pinEdge: '#d2edff',
  pinSelectedEdge: '#172d40',
  place: '#ebf6ff',
  water: '#8eeaff',
  elevation: '#c2e1f6',
  here: '#0cf',
  skiCourse: '#deebf7',
  skiRange: '#ff8747',
  skiRival: 'rgba(8, 16, 28, 0.85)',
  skier: '#0daaff',
})

// Symbol ids. Drawing code maps each id to a path, never to a Unicode glyph.
export const symbols = Object.freeze([
  'peak',
  'pass',
  'lake',
  'glacier',
  'viewpoint',
  'trailhead',
  'building',
  'campground',
  'ranger-station',
  'start',
  'finish',
  'fork',
  'range',
  'pad',
  'aircraft',
])

// Pick the band for a scale in metres per pixel.
export function band(metresPerPixel) {
  return bands.find((b) => metresPerPixel >= b.minMetresPerPixel) ?? bands.at(-1)
}

export function rgb(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!m) throw new Error('expected #rrggbb, got ' + hex)
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function hex([r, g, b]) {
  const part = (v) =>
    Math.round(Math.min(255, Math.max(0, v)))
      .toString(16)
      .padStart(2, '0')
  return '#' + part(r) + part(g) + part(b)
}

export const mix = (a, b, t) => {
  const p = rgb(a),
    q = rgb(b)
  return hex(p.map((v, i) => v + (q[i] - v) * t))
}

export const multiply = (a, b) => {
  const q = rgb(b)
  return hex(rgb(a).map((v, i) => (v * q[i]) / 255))
}

// WCAG relative luminance and contrast ratio.
export function luminance(colour) {
  const [r, g, b] = rgb(colour).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const clamp01 = (v) => Math.min(1, Math.max(0, v))
const span = (height) => {
  const { ramp } = relief
  return clamp01((height - ramp[0].height) / (ramp.at(-1).height - ramp[0].height))
}

// Ground tint for a height, before shading.
export function tint(height) {
  const { ramp } = relief
  if (height <= ramp[0].height) return ramp[0].colour
  for (let i = 1; i < ramp.length; i++) {
    const a = ramp[i - 1],
      b = ramp[i]
    if (height <= b.height) return mix(a.colour, b.colour, (height - a.height) / (b.height - a.height))
  }
  return ramp.at(-1).colour
}

// Shaded ground colour for a height and a light level in [0, 1], where 0 is
// full shadow and 1 faces the light. This is the proof method of #273.
export function reliefTone(height, light) {
  const t = span(height)
  const strength = relief.strength.low + (relief.strength.high - relief.strength.low) * t
  const shadow = mix(relief.shadow.low, relief.shadow.high, t)
  const base = tint(height)
  const l = clamp01(light)
  return l >= 0.5
    ? mix(base, relief.light, (l - 0.5) * 2 * strength * 0.5)
    : mix(base, shadow, (0.5 - l) * 2 * strength)
}
