import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import * as style from '../src/carto/style.js'

const root = new URL('../', import.meta.url)
const read = (file) => readFileSync(new URL(file, root), 'utf8')
const isHex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/.test(v)
const bandNames = ['park', 'district', 'valley', 'course', 'detail']

// Files that still define their own colours. Later cartography issues move
// them to src/carto/style.js. The counts may only go down: lower a pin when
// you remove literals, and drop the entry when it reaches zero.
const notYetMigrated = {
  'src/flight-guidance.js': 4,
}

// Hex colours and rgb()/hsl() calls with literal numbers, outside comments.
function colourLiterals(source) {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1')
  const hex = code.match(/#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![0-9a-zA-Z_])/g) ?? []
  const fn = code.match(/\b(?:rgba?|hsla?)\(\s*[\d.]/g) ?? []
  return [...hex, ...fn]
}

test('every token group exists and is well formed', () => {
  assert.deepEqual(
    style.bands.map((b) => b.name),
    bandNames,
  )
  for (let i = 1; i < style.bands.length; i++)
    assert.ok(style.bands[i].minMetresPerPixel < style.bands[i - 1].minMetresPerPixel)
  assert.equal(style.bands.at(-1).minMetresPerPixel, 0)
  assert.equal(style.band(150).name, 'park')
  assert.equal(style.band(30).name, 'district')
  assert.equal(style.band(10).name, 'valley')
  assert.equal(style.band(4).name, 'course')
  assert.equal(style.band(0.5).name, 'detail')

  assert.deepEqual(style.layers, [
    'relief',
    'cover',
    'ice',
    'water',
    'contours',
    'human',
    'game',
    'lettering',
  ])

  const { relief } = style
  assert.ok(relief.ramp.length >= 2)
  for (let i = 0; i < relief.ramp.length; i++) {
    assert.ok(isHex(relief.ramp[i].colour))
    if (i) assert.ok(relief.ramp[i].height > relief.ramp[i - 1].height)
    if (i) assert.ok(style.luminance(relief.ramp[i].colour) > style.luminance(relief.ramp[i - 1].colour))
  }
  assert.ok(isHex(relief.light) && isHex(relief.shadow.low) && isHex(relief.shadow.high))
  assert.deepEqual(
    relief.lights.map((l) => [l.azimuth, l.weight]),
    [
      [315, 0.7],
      [270, 0.15],
      [0, 0.15],
    ],
  )
  assert.equal(
    relief.lights.reduce((sum, l) => sum + l.weight, 0),
    1,
  )
  assert.ok(relief.altitude > 0 && relief.altitude < 90)
  assert.deepEqual([relief.strength.low, relief.strength.high], [0.6, 1])

  for (const group of [style.water, style.ice, style.forest, style.rock, style.human, style.game])
    for (const [key, value] of Object.entries(group)) assert.ok(isHex(value), key + ' ' + value)
  assert.ok(isHex(style.contour.ground) && isHex(style.contour.ice))
  assert.deepEqual(style.contour.intervals, { minor: 20, index: 100 })
  assert.deepEqual(Object.keys(style.game), ['acid', 'cyan', 'orange', 'ink'])
  assert.equal(style.game.acid, '#ddff31')

  assert.deepEqual(Object.keys(style.weights), bandNames)
  for (const name of bandNames) {
    const w = style.weights[name]
    for (const v of [w.contour.minor, w.contour.index, w.water, w.trail, w.road, w.boundary])
      assert.ok(Number.isFinite(v) && v >= 0, name)
    assert.ok(w.race.line > 0 && w.race.casing > 0, name)
  }

  const classes = ['water', 'peak', 'range', 'valley', 'region', 'pass', 'glacier', 'facility', 'game']
  assert.deepEqual(Object.keys(style.typeClasses), classes)
  for (const [name, t] of Object.entries(style.typeClasses)) {
    assert.ok(isHex(t.colour), name)
    assert.ok(['normal', 'italic'].includes(t.style), name)
    assert.ok(t.size > 0 && t.weight >= 100 && t.weight <= 900, name)
    assert.match(t.family, /\S/, name)
  }
  assert.equal(style.typeClasses.water.style, 'italic')
  assert.equal(style.typeClasses.peak.style, 'normal')
  assert.ok(style.typeClasses.peak.elevation.weight < style.typeClasses.peak.weight)
  for (const name of ['range', 'valley', 'region']) {
    assert.equal(style.typeClasses[name].transform, 'uppercase')
    assert.ok(style.typeClasses[name].tracking > 0)
  }

  assert.ok(style.symbols.length && new Set(style.symbols).size === style.symbols.length)
  for (const id of style.symbols) assert.match(id, /^[a-z]+(?:-[a-z]+)*$/)

  assert.deepEqual(Object.keys(style.gameColourSafe).sort(), ['acid', 'alias', 'cyan', 'ink', 'orange'])
  assert.equal(style.gameColours(false), style.game)
  assert.equal(style.gameColours(true), style.gameColourSafe)
  assert.ok(Object.isFrozen(style.game) && Object.isFrozen(style.relief.ramp))
})

test('the base map never uses a game colour', () => {
  const game = new Set(Object.values(style.game))
  const base = [
    ...style.relief.ramp.map((r) => r.colour),
    style.relief.light,
    style.relief.shadow.low,
    style.relief.shadow.high,
    ...Object.values(style.water),
    ...Object.values(style.ice),
    ...Object.values(style.forest),
    ...Object.values(style.rock),
    style.contour.ground,
    style.contour.ice,
    ...Object.values(style.human),
  ]
  for (const colour of base) assert.ok(!game.has(colour), colour)
})

test('the colour helpers agree with WCAG', () => {
  assert.deepEqual(style.rgb('#ff8000'), [255, 128, 0])
  assert.equal(style.hex([255, 128, 0]), '#ff8000')
  assert.equal(style.contrast('#000000', '#ffffff').toFixed(2), '21.00')
  assert.equal(style.contrast('#777777', '#777777'), 1)
  assert.equal(style.mix('#000000', '#ffffff', 0.5), '#808080')
  assert.equal(style.multiply('#ffffff', '#a9c0a0'), '#a9c0a0')
  assert.throws(() => style.rgb('#fff'))
  assert.equal(style.tint(0), style.relief.ramp[0].colour)
  assert.equal(style.tint(9000), style.relief.ramp.at(-1).colour)
})

test('the race line with its casing reaches 3:1 on the lightest snow and the darkest forest', () => {
  let snow = null,
    darkForest = null
  for (let h = 900; h <= 3200; h += 10)
    for (let l = 0; l <= 1; l += 0.05) {
      const ground = style.reliefTone(h, l)
      const wooded = style.multiply(ground, style.forest.multiply)
      if (!snow || style.luminance(ground) > style.luminance(snow)) snow = ground
      if (!darkForest || style.luminance(wooded) < style.luminance(darkForest)) darkForest = wooded
    }
  const line = style.game[style.raceLine.line],
    casing = style.game[style.raceLine.casing]
  // The casing must separate the line itself, and one of the two must stand
  // out from the ground on each side.
  assert.ok(style.contrast(line, casing) >= 3)
  for (const ground of [snow, darkForest, style.relief.light]) {
    const best = Math.max(style.contrast(line, ground), style.contrast(casing, ground))
    assert.ok(best >= 3, ground + ' reaches only ' + best.toFixed(2))
  }
})

test('map code holds no literal colour outside the style module', () => {
  const carto = readdirSync(new URL('src/carto/', root), { recursive: true })
    .filter((f) => f.endsWith('.js') && f !== 'style.js')
    .map((f) => 'src/carto/' + f)
  for (const file of carto) assert.deepEqual(colourLiterals(read(file)), [], file)
  for (const file of ['src/relief.js', 'src/summits.js', 'src/skyline.js', 'src/survey.js', 'src/scout.js'])
    assert.deepEqual(colourLiterals(read(file)), [], file)
  for (const [file, pin] of Object.entries(notYetMigrated)) {
    const count = colourLiterals(read(file)).length
    assert.ok(count <= pin, file + ' gained colour literals: ' + count + ' > ' + pin)
    assert.equal(count, pin, file + ' has ' + count + ' colour literals now; lower its pin to match')
  }
})

test('map code imports neither three nor the DOM', () => {
  for (const f of readdirSync(new URL('src/carto/', root), { recursive: true }).filter((f) =>
    f.endsWith('.js'),
  )) {
    const source = read('src/carto/' + f)
    assert.doesNotMatch(source, /from\s+['"]three/, f)
    assert.doesNotMatch(source, /\b(?:document|window|HTMLCanvasElement|OffscreenCanvas)\b/, f)
  }
})
