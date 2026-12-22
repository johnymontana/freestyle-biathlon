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
  // Light level per unit of slope lighting, about flat ground at 0.5.
  gain: 1.25,
  // How each band generalises the relief (#277): metres per tile pixel,
  // smoothing passes over the sampled heights, whether to sample only the
  // 40 m base, and vertical exaggeration. Contours are in `contours` below.
  bands: Object.freeze({
    park: Object.freeze({ name: 'park', metres: 80, smooth: 2, base: true, exaggeration: 3 }),
    district: Object.freeze({ name: 'district', metres: 40, smooth: 2, base: true, exaggeration: 2 }),
    valley: Object.freeze({ name: 'valley', metres: 10, smooth: 1, base: false, exaggeration: 1.2 }),
    course: Object.freeze({ name: 'course', metres: 5, smooth: 0, base: false, exaggeration: 1 }),
    detail: Object.freeze({ name: 'detail', metres: 1.25, smooth: 0, base: false, exaggeration: 1 }),
  }),
  // One tile of the whole park, the fallback while a band's tiles paint.
  overview: Object.freeze({ name: 'overview', metres: 240, smooth: 1, base: true, exaggeration: 3 }),
})

export const water = Object.freeze({ fill: '#a8c8dc', shore: '#5d8db0', label: '#2d6390' })
export const ice = Object.freeze({ fill: '#eaf3f9', edge: '#79a9c9', label: '#3d74a0' })
// Forest multiplies the shaded relief so the shading shows through (#279): a
// muted, snow-dusted spruce green, with darker crowns at the closest bands.
export const forest = Object.freeze({ multiply: '#aec2b0', crown: '#8fa894', krummholz: '#5f7c68' })
// Rock (#279): a warm grey multiplied over steep rock, and the hachure and
// scree ink.
export const rock = Object.freeze({ fill: '#d6cfc6', line: '#5e554c' })
// Contour inks (#278): brown-grey on ground, blue on ice and perennial snow.
export const contour = Object.freeze({
  ground: '#8c7b6b',
  ice: '#5f93bb',
  label: '#7a6858',
  iceLabel: '#4f83ab',
  intervals: Object.freeze({ minor: 20, index: 100 }),
})
// Share of the ice colour in the tint for perennial snow off the named glaciers.
export const iceTint = 0.6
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
  valley: weight(0.5, 0.8, 1, 0.8, 1.6, 2, 3, 1.5),
  course: weight(0.6, 0.96, 1.2, 1, 2, 2.4, 4, 2),
  detail: weight(0.65, 1.04, 1.4, 1.2, 2.4, 2.8, 5, 2),
})

// Game colours mark game features only: race line, forks, ranges, pads and
// aircraft. The base map never uses them.
export const game = Object.freeze({
  acid: '#ddff31',
  cyan: '#41ecff',
  orange: '#ff8b49',
  ink: '#04172b',
})

// The colour-safe setting keeps the game colours: they part under simulated protanopia and
// deuteranopia too (tests/carto-palette.test.js), and every mark in them has its own shape.
export const gameColourSafe = game

export const gameColours = (safe = false) => (safe ? gameColourSafe : game)

// The race line is acid with an ink casing on both sides.
export const raceLine = Object.freeze({ line: 'acid', casing: 'ink' })

const lettering = Object.freeze({ ink: '#2a3741', soft: '#5e6d77', light: '#6f7e88' })

// Map furniture on the light sheet: the UTM grid, the veil that lightens land
// outside the park, the scale bar and north mark, and the probe dot.
export const sheet = Object.freeze({
  grid: '#3c4c5626',
  outside: '#f3f6f78c',
  ink: lettering.ink,
  halo: '#ffffffd0',
  probe: '#ffffff',
})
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
  halo: '#061b32bd',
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
  pin: '#0e243c',
  pinEdge: '#d2edff',
  pinSelectedEdge: '#172d40',
  here: '#0cf',
  skiCourse: '#deebf7',
  skiRival: 'rgba(8, 16, 28, 0.85)',
  skier: '#0daaff',
})

// Symbol ids (#286). src/carto/symbols.js draws each id as a path on a
// 16 unit grid, never as a Unicode glyph.
export const symbols = Object.freeze([
  'peak',
  'pass',
  'place',
  'fall',
  'visitor-centre',
  'lodge',
  'chalet',
  'ranger-station',
  'headquarters',
  'entrance',
  'store',
  'triple-divide',
  'start',
  'finish',
  'range',
  'check',
  'pad-base',
  'pad-drop',
  'pad-pickup',
  'pad-target',
  'jump',
  'fork-shortcut',
  'fork-air',
  'fork-safe',
])

// The symbol family (#286): one grid, one line weight per group, a few sizes
// and one halo rule. Base-map symbols sit on a light halo, game symbols on an
// ink casing. Sizes are the side of the 16 unit box in CSS pixels.
export const marks = Object.freeze({
  grid: 16,
  stroke: 1.4,
  gameStroke: 2,
  casing: 1.5,
  halo: '#ffffff',
  sizes: Object.freeze({ small: 10, medium: 12, large: 16 }),
})

// Landing pads on flight maps: a dark translucent disc, a light ring and a
// shape inside that tells the kind apart without colour.
export const pads = Object.freeze({ fill: '#04172b88', edge: '#ffffff', target: game.acid })

// The map key (#286): a lit sheet like the map, ink lettering.
export const key = Object.freeze({
  paper: '#f6f8f8',
  rule: '#2a37412e',
  ink: lettering.ink,
  soft: lettering.soft,
  // Swatch box in CSS pixels, and the height ramp's span in metres.
  swatch: Object.freeze({ w: 34, h: 18 }),
  ramp: Object.freeze([1000, 2600]),
})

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
const lerp = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t)

function tintRGB(height) {
  const { ramp } = relief
  let i = 1
  while (i < ramp.length - 1 && height > ramp[i].height) i++
  const a = ramp[i - 1],
    b = ramp[i]
  return lerp(rgb(a.colour), rgb(b.colour), clamp01((height - a.height) / (b.height - a.height)))
}

// Ground tint for a height, before shading.
export const tint = (height) => hex(tintRGB(height))

// Shaded ground colour as [r, g, b] for a height and a light level in [0, 1],
// where 0 is full shadow, 0.5 is flat ground and 1 faces the light. This is
// the proof method of #273: lit slopes go to a warm white, shadows from
// grey-blue low down to a cleaner blue high up, stronger on the summits.
export function reliefRGB(height, light) {
  const t = span(height)
  const strength = relief.strength.low + (relief.strength.high - relief.strength.low) * t
  const base = tintRGB(height)
  const l = clamp01(light)
  return l >= 0.5
    ? lerp(base, rgb(relief.light), (l - 0.5) * strength)
    : lerp(base, lerp(rgb(relief.shadow.low), rgb(relief.shadow.high), t), (0.5 - l) * 2 * strength)
}

export const reliefTone = (height, light) => hex(reliefRGB(height, light))

// Roads, facilities, borders and divides (#282, #283). Weights scale the band's
// `weights[band].road` or `.boundary`; a road's casing adds `casing` px each side.
export const roads = Object.freeze({
  casing: '#4f4036',
  fill: Object.freeze({ highway: '#f7e2a6', main: '#fffdf8', minor: '#fffdf8' }),
  // Width of the fill per class, as a share of the band's road weight. 0 hides the class.
  scale: Object.freeze({ highway: 1.5, main: 1.15, minor: 0.8 }),
  minor: Object.freeze(['valley', 'course', 'detail']),
  casingWidth: 0.85,
  // The stretch of Going-to-the-Sun Road shut by snow: a broken, paler casing.
  closed: Object.freeze({ casing: '#6d5d50', fill: '#dfe3e5', dash: Object.freeze([6, 4]) }),
  name: type('#5c4c41', { style: 'italic', weight: 500, size: 11 }),
  shield: Object.freeze({
    type: type(lettering.ink, { family: condensed, weight: 700, size: 11 }),
    fill: '#ffffff',
    edge: '#5c4c41',
  }),
})
export const facilityMark = Object.freeze({ fill: '#5e6d77', edge: '#ffffff', size: 3.2 })
export const borders = Object.freeze({
  // Long dash, dot: the US–Canada line; the neighbours in quieter lines.
  international: Object.freeze({ colour: '#4d4a55', width: 1.1, dash: Object.freeze([10, 3, 2, 3]) }),
  park: Object.freeze({ colour: human.boundary, width: 0.7, dash: Object.freeze([]), band: '#4e8a3e30' }),
  reservation: Object.freeze({ colour: '#7d6655', width: 0.8, dash: Object.freeze([7, 2.5]) }),
  // The forest's line shows from the district band in; its name shows at the park band too.
  forest: Object.freeze({
    colour: '#6c8a5a',
    width: 0.7,
    dash: Object.freeze([2, 2.5]),
    bands: Object.freeze(['district', 'valley']),
  }),
  halo: '#ffffff80',
  label: type(lettering.light, { transform: 'uppercase', tracking: 0.28, size: 11.5 }),
  bands: Object.freeze(['park', 'district', 'valley']),
})
// The park boundary in the NPS manner: a fine green line and a soft green band inside it.
export const boundaryBand = Object.freeze({ colour: '#4e8a3e2e', width: 7, line: 0.55 })
export const divides = Object.freeze({
  continental: Object.freeze({ colour: '#4e4846', scale: 0.95, dash: Object.freeze([16, 3, 2.5, 3]) }),
  hudson: Object.freeze({ colour: '#857d78', scale: 0.65, dash: Object.freeze([8, 3, 1.6, 3]) }),
  halo: '#fffdf4e0',
  label: type('#4e4846', { weight: 500, transform: 'uppercase', tracking: 0.32, size: 11 }),
  labelBands: Object.freeze(['park', 'district']),
  // Triple Divide Peak: a ring at the district band and closer, sea names at the valley band.
  triple: Object.freeze({
    colour: '#4e4846',
    radius: 7.5,
    bands: Object.freeze(['district', 'valley', 'course']),
  }),
  sea: type(water.label, { style: 'italic', weight: 500, size: 11 }),
  arrow: water.shore,
})

// Water (#280): lakes drawn as frozen winter lakes, a pale centre inside a
// band of open-water blue, a fine shore line and a snow-white rim outside it,
// and streams in blue whose width tapers by Strahler order (1 to 8) and band.
// Widths are CSS pixels. A band shows streams of `minOrder` and up, and named
// streams of `named` and up.
export const lakes = Object.freeze({
  centre: '#bcd6e7',
  edge: water.fill,
  shore: water.shore,
  rim: '#f7fafb',
  // Inner edge band, shore line and outer rim widths per band.
  widths: Object.freeze({
    park: Object.freeze({ edge: 0, shore: 0.5, rim: 0 }),
    district: Object.freeze({ edge: 1.5, shore: 0.6, rim: 1 }),
    valley: Object.freeze({ edge: 2.5, shore: 0.7, rim: 1.5 }),
    course: Object.freeze({ edge: 3.5, shore: 0.8, rim: 2 }),
    detail: Object.freeze({ edge: 4.5, shore: 0.9, rim: 2 }),
  }),
})
export const streams = Object.freeze({
  colour: '#3c78ad',
  byOrder: Object.freeze([0.7, 0.8, 1, 1.2, 1.5, 1.9, 2.4, 3]),
  scale: Object.freeze({ park: 0.85, district: 0.85, valley: 0.9, course: 1, detail: 1.15 }),
  minOrder: Object.freeze({ park: 6, district: 4, valley: 2, course: 1, detail: 1 }),
  named: Object.freeze({ park: 6, district: 3, valley: 1, course: 1, detail: 1 }),
})
// Waterfalls: a drawn symbol from the valley band in, by gazetteer rank.
export const falls = Object.freeze({ colour: water.label, size: 5, width: 1.3 })

// Ice (#281): 2015 glacier ice as a pale blue-white fill that lets the relief
// show through, a fine blue casing, and the 1966 margin as a thin dashed blue
// line from the valley band in. Widths and dashes are CSS pixels.
export const glaciers = Object.freeze({
  fill: '#d2e5f2',
  alpha: 0.85,
  edge: '#6c9ec4',
  edgeWidth: Object.freeze({ park: 0.5, district: 0.6, valley: 0.8, course: 1, detail: 1.1 }),
  margin: '#5d8db5',
  marginWidth: 0.9,
  marginDash: Object.freeze([3, 2.5]),
  marginBands: Object.freeze(['valley', 'course', 'detail']),
})

// Ground (#278, #279): forest, rock and contours, baked into the relief tiles.
// Slopes are in degrees; sizes in tile pixels unless they say CSS pixels.
export const ground = Object.freeze({
  forest: Object.freeze({
    // Width of the soft forest edge, in tile pixels.
    edge: 1.4,
    // Darker crowns as smooth noise of this size in metres, at these bands.
    crowns: Object.freeze({ course: 40, detail: 14 }),
    crownAmount: 0.3,
    // The modelled treeline (habitat().limit in src/botany.js) west and east
    // of the Continental Divide, plus its bonus in forest; the fill fades out
    // from `fade[0]` below it to `fade[1]` above it, into krummholz dots.
    treeline: Object.freeze({ west: 2090, east: 1830, forest: 63, fade: Object.freeze([150, 40]) }),
    // Krummholz dots at the course and detail bands, up to `reach` metres
    // above the treeline.
    krummholz: Object.freeze({
      bands: Object.freeze(['course', 'detail']),
      spacing: 4,
      radius: 0.7,
      alpha: 0.55,
      reach: 140,
    }),
  }),
  rock: Object.freeze({
    // Share of rock.fill multiplied over steep rock, per band.
    tone: Object.freeze({
      overview: 0.3,
      park: 0.35,
      district: 0.45,
      valley: 0.55,
      course: 0.6,
      detail: 0.6,
    }),
    // Rock class drawn from `scree` degrees, hachured from `steep`; any snow-free
    // ground steeper than `cliff` counts as rock.
    scree: 25,
    steep: 40,
    cliff: 52,
    hachure: Object.freeze({
      bands: Object.freeze(['course', 'detail']),
      spacing: 4,
      length: 4.5,
      width: 0.7,
      // Opacity on lit and shadowed faces.
      lit: 0.2,
      shadow: 0.45,
    }),
    // Scree dots on every other hachure site.
    stipple: Object.freeze({ radius: 0.6, alpha: 0.4 }),
  }),
})

// Contours (#278): traced from the tile heights by marching squares and
// stroked at a constant width. `minor` and `index` are intervals in metres, 0
// for none; `helper` lines, dashed, only on ground flatter than `flat` degrees.
// Widths are weights[band].contour in CSS pixels, at `scale` CSS pixels per
// tile pixel, the middle of the band's zoom.
const lines = (minor, index, scale, helper = 0) => Object.freeze({ minor, index, scale, helper })
export const contours = Object.freeze({
  bands: Object.freeze({
    park: null,
    district: lines(0, 100, 0.75),
    valley: lines(50, 250, 0.7),
    course: lines(20, 100, 0.75),
    detail: lines(20, 100, 0.75, 10),
  }),
  // The intervals in feet for US units (#300), near the metric spacing.
  feet: Object.freeze({
    district: Object.freeze({ minor: 0, index: 400 }),
    valley: Object.freeze({ minor: 200, index: 1000 }),
    course: Object.freeze({ minor: 80, index: 400 }),
    detail: Object.freeze({ minor: 80, index: 400, helper: 40 }),
  }),
  flat: 8,
  dash: Object.freeze([5, 4]),
  opacity: Object.freeze({ minor: 0.55, index: 0.78, helper: 0.45 }),
  // Where minor lines come closer than this many CSS pixels only index lines stay.
  thin: 2,
  // Index heights at these bands, upright to the slope with the top uphill, in
  // ladders up the fall line at most `ladders` tile pixels apart.
  label: Object.freeze({
    bands: Object.freeze(['course', 'detail']),
    type: type(contour.label, { family: condensed, weight: 500, size: 11 }),
    ice: contour.iceLabel,
    ladders: 190,
    // Numbers each way from a ladder's seed.
    perLadder: 3,
    // Clear space around the number, CSS pixels, and the halo under it.
    gap: 2,
    halo: Object.freeze({ colour: labels.halo.colour, alpha: 0.55, width: 2.5 }),
  }),
})

// The ski minimap (#290): a track-up view of the course ahead, a progress
// strip down one side and a north pointer on the rim. Sizes are CSS pixels,
// distances metres along the course.
export const skiMini = Object.freeze({
  // Track-up view: the skier sits `behind` metres above the bottom edge and
  // the map shows `ahead` metres beyond. The canvas is `aspect` times as tall as wide.
  behind: 150,
  ahead: 450,
  aspect: 1.25,
  // Narrower than this, the map draws only the line, two features and the skier.
  compact: 110,
  // The map turns with the course heading averaged over [behind, ahead] metres
  // around the skier, and never faster than turnRate degrees a second at topSpeed m/s.
  smooth: Object.freeze([40, 160]),
  turnRate: 30,
  topSpeed: 45,
  line: Object.freeze({ ahead: 4, behind: 3, casing: 2.5, compact: 3.5 }),
  // The course ahead is the race line; the part skied is the light course colour.
  colour: Object.freeze({ ahead: game.acid, behind: legacy.skiCourse, casing: game.ink }),
  // Forks take the course map's line style for each kind (scoutLine.forks).
  fork: Object.freeze({ casing: legacy.forkCasing, width: 2.4 }),
  tree: Object.freeze({ fill: legacy.tree, edge: legacy.treeEdge, min: 1.3 }),
  skier: Object.freeze({ fill: legacy.skier, edge: '#ffffff', radius: 5.5, rim: 2.5 }),
  // Rivals: crew-colour dots on a dark rim; the riders just ahead and just
  // behind get a triangle, pointing up and down the course.
  rival: Object.freeze({ rim: legacy.skiRival, radius: 4, width: 1.6, mark: 6.5 }),
  symbols: Object.freeze({ range: 16, jump: 12, large: 15, finish: 14 }),
  north: Object.freeze({ fill: game.ink, letter: '#ffffff', radius: 7, inset: 9, size: 11 }),
  strip: Object.freeze({
    x: 5,
    width: 4,
    inset: 9,
    track: '#04172b8c',
    done: game.acid,
    range: game.orange,
    skier: '#ffffff',
  }),
})
// The course map dialog (#287, #288, #289): districts, difficulty pins, the
// locator inset, the scouting overlays and the elevation profile.

// Districts on the park view: names in the regional class, set darker so they
// read at the park band, and a faint corner bracket around each district's courses.
export const districts = Object.freeze({
  type: type(lettering.ink, { weight: 600, transform: 'uppercase', tracking: 0.2, size: 13 }),
  // Smaller names on maps under `narrow` CSS pixels wide.
  narrowSize: 12,
  narrow: 480,
  bracket: Object.freeze({ colour: '#2a3741', alpha: 0.7, width: 1.4, arm: 9, pad: 13 }),
  // The badge: the district's course count on an ink pill.
  badge: Object.freeze({ fill: game.ink, edge: '#ffffff', text: '#ffffff', height: 24, font: 14 }),
  focus: game.acid,
  // The course card's other courses in the district and its name size.
  card: Object.freeze({ line: '#ffffff', casing: '#2a3741', size: 11 }),
})

// Difficulty classes, in the North American trail sign manner: a green
// circle, a blue square, a black diamond and a double black diamond.
export const difficulty = Object.freeze({
  easy: Object.freeze({ colour: '#2f8a46', shape: 'circle', label: 'Easier' }),
  intermediate: Object.freeze({ colour: '#1f63b8', shape: 'square', label: 'More difficult' }),
  advanced: Object.freeze({ colour: '#1b2128', shape: 'diamond', label: 'Most difficult' }),
  expert: Object.freeze({ colour: '#1b2128', shape: 'double', label: 'Experts only' }),
  edge: '#ffffff',
  number: '#ffffff',
  selected: game.acid,
  selectedNumber: game.ink,
})

// The locator inset in the NPS manner: north-west Montana, the park and its
// neighbours, the border and three towns.
export const inset = Object.freeze({
  paper: '#f4f6f6',
  frame: '#2a3741',
  land: '#e3e8e6',
  canada: '#eef1f1',
  park: '#7fa86f',
  parkEdge: '#4e8a3e',
  neighbour: '#b9cfb0',
  border: '#4d4a55',
  town: '#2a3741',
  dot: game.acid,
  dotEdge: game.ink,
  type: type(lettering.ink, { weight: 500, size: 11 }),
  caption: type(lettering.soft, { style: 'italic', weight: 500, size: 11 }),
  // Width in CSS pixels, and the map width under which the course map hides it.
  width: 120,
  hideUnder: 500,
  card: 30,
})

// The scale bar's plate and its second unit (#300), and the width and height under which
// the readout is short.
export const furniture = Object.freeze({
  plate: '#f3f6f7b8',
  second: type(lettering.soft, { family: condensed, weight: 500, size: 11 }),
  narrow: 480,
  short: 420,
})

// Slope classes for the scouting overlay and the profile line, in the colours
// of ski-touring maps: yellow, orange, red and violet from 30 degrees.
export const slope = Object.freeze({
  classes: Object.freeze([
    Object.freeze({ from: 30, colour: '#f2e23a', label: '30–35 degrees' }),
    Object.freeze({ from: 35, colour: '#f39a2b', label: '35–40 degrees' }),
    Object.freeze({ from: 40, colour: '#e0412f', label: '40–45 degrees' }),
    Object.freeze({ from: 45, colour: '#9a4fc4', label: 'over 45 degrees' }),
  ]),
  opacity: 0.45,
  // Samples every `step` CSS pixels, smoothed when scaled up.
  step: 3,
  bands: Object.freeze(['valley', 'course', 'detail']),
  // Fall-line arrows on open slopes from `min` to `max` degrees, every `spacing` px.
  arrows: Object.freeze({ colour: '#2a3741', alpha: 0.55, spacing: 64, min: 12, max: 50, size: 7 }),
})
// The colour-safe set (#300) keeps the order yellow, orange, red, violet with wider steps of
// lightness, and stripes the two steepest classes: the share of each period drawn denser.
const safeSlope = ['#fff04a', '#e8791a', '#c22f5a', '#6a50f5']
export const slopeColourSafe = Object.freeze({
  ...slope,
  classes: Object.freeze(slope.classes.map((c, i) => Object.freeze({ ...c, colour: safeSlope[i] }))),
  opacity: 0.55,
  stripes: Object.freeze({ period: 8, share: Object.freeze([0, 0, 2, 4]), alpha: 0.85 }),
})

// Snow along the course corridor (runs 8 to 13): colour and pattern by surface.
export const snowBand = Object.freeze({
  ice: '#9fdcef',
  iceHatch: '#2f7fa6',
  moguls: '#e7d7f1',
  mogulDot: '#6f4f8a',
  powder: Object.freeze(['#f7fbff', '#d6e8fb', '#a9cdf2', '#77acea']),
  // Powder depth class limits in centimetres, as the HUD rounds them.
  depths: Object.freeze([10, 25, 40]),
  well: '#0f3a2a',
  alpha: 0.85,
  // Half width of the corridor beyond the course and its forks, metres.
  margin: 10,
})

// Hazards near the line: cliff bands within 60 m and water within 40 m.
export const hazards = Object.freeze({
  cliff: '#a3262a',
  water: water.shore,
  halo: '#ffffff',
  cliffAngle: 45,
  cliffReach: 60,
  waterReach: 40,
})

// The race line on the light sheet: ink casing, acid core, downhill chevrons
// every `chevron` metres and distance marks every `mark` metres.
export const scoutLine = Object.freeze({
  casing: game.ink,
  core: game.acid,
  chevron: 200,
  mark: 500,
  markType: type(game.ink, { family: condensed, weight: 700, size: 11 }),
  halo: '#ffffffd9',
  // Forks by type: a line style each, so they part without colour.
  forks: Object.freeze({
    shortcut: Object.freeze({ colour: game.cyan, dash: Object.freeze([7, 4]) }),
    air: Object.freeze({ colour: game.cyan, dash: Object.freeze([]) }),
    safe: Object.freeze({ colour: game.cyan, dash: Object.freeze([1.5, 4]) }),
  }),
  rangeType: type(game.ink, { family: condensed, weight: 700, size: 12 }),
})

// The elevation profile on the dark side panel (#289).
export const profile = Object.freeze({
  axis: '#9fb6cf',
  grid: '#9fb6cf33',
  text: '#c7def5',
  soft: '#93adca',
  line: game.acid,
  trail: '#63eaff',
  casing: '#04172b',
  cursor: '#ffffff',
  treeline: '#e8f3ff',
  tree: '#0b2a20',
  // Life zones under the line, bottom to top; #295 will refine the limits.
  zones: Object.freeze({
    montane: '#2f5d47',
    subalpine: '#2a5148',
    belt: '#4b6660',
    alpine: '#7d8fa0',
  }),
  // The montane zone's top (habitat() in src/botany.js turns at 1170 to 1650 m)
  // and the treeline belt's depth below the treeline.
  montaneTop: 1410,
  belt: 150,
  exaggerations: Object.freeze([0.25, 0.5, 1, 1.5, 2, 3, 5]),
  type: type('#c7def5', { family: condensed, weight: 500, size: 11 }),
  small: type('#93adca', { family: condensed, weight: 500, size: 11 }),
})

// Big lakes letter larger (#287): a lake's name grows with the length of its
// long axis on screen, from `from` pixels up to `max` times the class size at
// `to` pixels, so Lake McDonald and St. Mary Lake read as the park's big water.
export const lakeGrowth = Object.freeze({ from: 140, to: 480, max: 1.5 })

// Flight maps (#291, #292, #293): the terrain awareness tint, the chart's
// stepped height tints, maximum elevation figures, range rings, the rim
// compass, the route's turn points and the bearing ruler.
export const flight = Object.freeze({
  // Ground within `caution` (heights.js) below the aircraft is amber, at or above it red.
  taws: Object.freeze({
    amber: '#f2a516',
    red: '#e3242b',
    alpha: Object.freeze({ amber: 0.45, red: 0.5, stripe: 0.82 }),
  }),
  // Five steps from valley green-grey to white, laid over the relief.
  steps: Object.freeze({
    limits: Object.freeze([1300, 1700, 2100, 2500]),
    colours: Object.freeze(['#8aa38c', '#b2c2ab', '#d4dbcb', '#ecede7', '#ffffff']),
    alpha: 0.6,
  }),
  // Aeronautical blue for the maximum elevation figures and the chart's route data.
  mef: type('#24508f', { family: condensed, weight: 700, size: 19 }),
  // Maximum elevation squares per band, metres on a side: wider at the park band.
  mefSquare: Object.freeze({ park: 20000, district: 10000, valley: 10000 }),
  // Fewest pixels between figures; a narrower square doubles until it fits.
  mefSpacing: 110,
  data: type('#24508f', { family: condensed, weight: 600, size: 11.5 }),
  ring: '#04172b',
  ringAlpha: 0.55,
  rim: Object.freeze({ ink: '#04172b', halo: '#ffffffd9', north: '#e3242b' }),
  spot: type(lettering.ink, { family: condensed, weight: 600, size: 11 }),
  valley: type(lettering.soft, { weight: 500, transform: 'uppercase', tracking: 0.12, size: 11 }),
  ruler: '#41ecff',
})

// The 3D views (#294): the scout's and the race skyline's names, the scout's
// plates, scale bar and map drape. Ground features take the maps' type
// classes and halo, a little larger over the panorama; game features (start,
// finish, ranges, the cursor) keep dark plates in the game colours.
export const scene = Object.freeze({
  // Type sizes are the maps' times this.
  scale: 1.15,
  // A lake name lies on the water no flatter than this, as height over width.
  flattest: 0.42,
  // Names within this many metres of the course centre.
  reach: 10000,
  halo: Object.freeze({ ...labels.halo, alpha: 0.9, width: 4 }),
  plate: '#031830dc',
  casing: '#001b35cd',
  line: game.acid,
  glade: game.cyan,
  range: game.orange,
  cursor: game.cyan,
  // The 500 m scale bar: ink and paper blocks with a halo under them.
  bar: Object.freeze({ ink: lettering.ink, paper: '#ffffff', halo: '#ffffffb0', width: 5 }),
  // The map drape: contours and the slope classes at the course band, this
  // many metres a CSS pixel, at most `pixels` texels a side, over a square
  // `cover` times the course's chord (at least `least` metres).
  drape: Object.freeze({
    metresPerPixel: 5.5,
    pixels: 2048,
    cover: 2.6,
    least: 3200,
    opacity: 0.95,
    // The slope tints' share of their strength on the 2D map, per colour set: they lie over
    // lit rock and snow, which must still read as ground.
    slope: Object.freeze({ standard: 0.5, safe: 0.42 }),
  }),
  // On a map narrower or shorter than `furniture.narrow` or `short`: the maps' own type sizes, at
  // most this many names, the best rank first, the camera this much further back so the ground
  // round the course shows, and the pixels a name may stand over its symbol on a thin leader.
  phone: Object.freeze({
    scale: 1,
    most: 5,
    back: 1.2,
    lifts: Object.freeze([0, 14, 28, 44, 62]),
    leader: 1,
  }),
})

// The run map (#299): the player's track in five speed steps, slowest first, from the viridis
// ramp so the steps read in order without hue (the colour-safe setting needs no other set),
// over an ink casing on the light sheet. Gains and losses on the best ghost are wide pale bands
// under the track, blue and orange; jumps are arcs, range stops a disc with hits, falls a cross.
export const runTrack = Object.freeze({
  speed: Object.freeze(['#440154', '#3b528b', '#21918c', '#5ec962', '#fde725']),
  width: 3.4,
  casing: game.ink,
  casingWidth: 1.6,
  raceLine: '#ffffff',
  raceWidth: 1.4,
  jump: game.ink,
  jumpDash: Object.freeze([2.5, 2]),
  range: Object.freeze({ fill: game.ink, edge: '#ffffff', radius: 8 }),
  rangeType: type('#ffffff', { family: condensed, weight: 700, size: 11 }),
  fall: '#d7191c',
  fallSize: 4.5,
  gain: '#2b83ba66',
  loss: '#e6610166',
  shadeWidth: 12,
  rivalWidth: 1.6,
  playhead: Object.freeze({ fill: '#ffffff', edge: game.ink, radius: 5.5 }),
  // Pixels within which a tap on the map picks the track.
  reach: 28,
})

// Life zones (#295): soft tints over the relief, darkest in the valley forests
// and lightest in the alpine, so the steps read by lightness as well as hue;
// the treeline belt adds a dot pattern. Ice and water keep the base map.
// `step` is the fewest CSS pixels a sample spans.
export const zones = Object.freeze({
  colours: Object.freeze({
    cedar: '#1e5b4a',
    montane: '#9bbb59',
    subalpine: '#3f7f8c',
    belt: '#d9a441',
    alpine: '#c3b3dd',
    ice: '#ffffff',
  }),
  opacity: 0.42,
  step: 2,
  // Tint cells a sample is cut into, and how sharply the zones part at their rounded edges.
  feather: Object.freeze({ finer: 2, crisp: 4 }),
  belt: Object.freeze({ spacing: 7, radius: 0.95, colour: '#5c4210', alpha: 0.7 }),
})
// The colour-safe set (#300): near-black green, olive, blue, orange with its dots, and violet.
export const zonesColourSafe = Object.freeze({
  ...zones,
  colours: Object.freeze({
    cedar: '#14302b',
    montane: '#6f8a2a',
    subalpine: '#2450b4',
    belt: '#f7a51c',
    alpine: '#ab86f7',
    ice: '#ffffff',
  }),
  opacity: 0.55,
})

// Bedrock (#298): the four rock families of the scenery `stone` layer in their
// colours in the field, the same linear colours the 3D cliffs use (rockGLSL in
// src/winter-shader.js) in sRGB, as tints on rock and open ground above the
// treeline. `cell` is the clip's sample spacing in metres.
export const bedrock = Object.freeze({
  colours: Object.freeze(['#a1766b', '#6a807b', '#aaa9a1', '#666971']),
  opacity: 0.62,
  cell: 40,
  // Tint cells a sample is cut into, the width of the rounded edge as a share of bare ground
  // either side of half, and the metres over which the tint fades at the mapped area's edge.
  feather: Object.freeze({ finer: 2, edge: 0.3, fade: 240 }),
})
// The colour-safe set (#300) gives up the rocks' field colours for four that part.
export const bedrockColourSafe = Object.freeze({
  ...bedrock,
  colours: Object.freeze(['#9a4a1c', '#2f63a8', '#f0e48a', '#2c1c28']),
})
// The Lewis Overthrust and the Purcell Sill (#298), drawn with the bedrock in the source
// map's symbols: a near-black thrust with sawteeth on the upper plate, dashed where covered,
// and a plain wine line for the diorite. Shape tells them apart, so both colour sets share
// them; the light halo parts them from every tint. Widths and teeth are CSS pixels.
export const bedrockLines = Object.freeze({
  halo: '#fffdf4d0',
  // Width of the thin leader to a name that stands off its line.
  leader: 0.9,
  lewis: Object.freeze({
    colour: '#241c22',
    width: Object.freeze({ park: 1.4, district: 1.6, valley: 1.9, course: 2.1, detail: 2.3 }),
    covered: Object.freeze([7, 3]),
    label: type('#241c22', { weight: 600, transform: 'uppercase', tracking: 0.16, size: 11 }),
  }),
  tooth: Object.freeze({ gap: 26, base: 8, height: 6 }),
  // At the park band the covered dashes would read as the Divide's, so the thrust is one solid line.
  park: Object.freeze({ gap: 19, base: 6.5, height: 5 }),
  sill: Object.freeze({
    colour: '#a3245e',
    fill: '#a3245e66',
    dash: Object.freeze([]),
    bands: Object.freeze(['district', 'valley', 'course', 'detail']),
    width: Object.freeze({ district: 1.1, valley: 1.6, course: 2, detail: 2.4 }),
    label: type('#a3245e', { style: 'italic', weight: 600, size: 11 }),
    labelBands: Object.freeze(['valley', 'course', 'detail']),
  }),
})

// Wildlife (#296). Range maps in the wildlife and forest guides: three steps of one hue over
// the relief, rust for animals and green for trees, by opacity, so they read in order without
// a second hue. The eagles' flyby stretches lie on the course line. On the course map a
// sighting is a rust diamond with a white edge and an eye, apart from the round tree wells and
// range marks; the cliffs a goat may climb are a dashed rock-brown outline at the detail
// band, named once a goat has been seen there.
export const wildlife = Object.freeze({
  range: Object.freeze({
    animal: '#9c3d22',
    tree: '#1f6b3a',
    alpha: Object.freeze([0.16, 0.36, 0.6]),
    // CSS pixels between samples on a guide map.
    step: 3,
  }),
  flyby: Object.freeze({ colour: '#9c3d22', casing: '#ffffff', width: 7 }),
  sighting: Object.freeze({ fill: '#9c3d22', ring: '#ffffff', eye: game.ink, radius: 6 }),
  cliff: Object.freeze({
    line: rock.line,
    seen: '#7a3b12',
    dash: Object.freeze([3, 2.5]),
    width: 1.4,
    pad: 7,
  }),
  cliffType: type(rock.line, { style: 'italic', weight: 500, size: 11 }),
})
