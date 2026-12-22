// The colour-safe token sets under simulated colour vision deficiency (#300). Each class set is
// blended over the ground it draws on, at its layer's opacity, and the closest two colours
// (the bare ground among them) must stay apart in CIEDE2000.
import test from 'node:test'
import assert from 'node:assert/strict'
import { blend, closest, deltaE } from './cvd.js'
import * as style from '../src/carto/style.js'
import { bedrockLook, paletteKey, setColourSafe, slopeLook, zoneLook } from '../src/carto/palette.js'
import { slopeChunk } from '../src/carto/layers/slope.js'
import { grid } from './grid.js'

// Low, middle and high ground, forest and a shaded slope.
const GROUNDS = [
  style.tint(1200),
  style.tint(1600),
  style.tint(2200),
  style.multiply(style.tint(1600), style.forest.multiply),
  style.reliefTone(2000, 0.25),
]
const worst = (colours, alpha, vision, bare = true) =>
  Math.min(
    ...GROUNDS.map((ground) => {
      const set = Object.entries(colours).map(([name, c]) => [name, blend(c, ground, alpha)])
      if (bare) set.push(['ground', blend(ground, ground)])
      return closest(set, vision).value
    }),
  )
const { ice: _, ...zones } = style.zonesColourSafe.colours
const { taws, steps } = style.flight

test('CIEDE2000 matches published pairs', () => {
  // Sharma, Wu and Dalal (2005), pairs 1, 7 and 25.
  assert.equal(deltaE([50, 2.6772, -79.7751], [50, 0, -82.7485]).toFixed(4), '2.0425')
  assert.equal(deltaE([50, 0, 0], [50, -1, 2]).toFixed(4), '2.3669')
  assert.equal(deltaE([60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387]).toFixed(4), '1.2644')
})

// Class set: colours, opacity and the least difference it keeps.
const SETS = {
  slope: [style.slopeColourSafe.classes.map((c) => c.colour), style.slopeColourSafe.opacity, 11],
  zones: [zones, style.zonesColourSafe.opacity, 8],
  bedrock: [style.bedrockColourSafe.colours, style.bedrockColourSafe.opacity, 15],
  'terrain awareness': [{ amber: taws.amber, red: taws.red }, taws.alpha.amber, 13],
  'run speed': [style.runTrack.speed, 1, 13, false],
  'pads and marks': [{ acid: style.game.acid, cyan: style.game.cyan, orange: style.game.orange }, 1, 9],
}
for (const [name, [colours, alpha, least, bare]] of Object.entries(SETS))
  test('the ' + name + ' colours part under protanopia and deuteranopia', () => {
    for (const vision of ['normal', 'protan', 'deutan']) {
      const d = worst(colours, alpha, vision, bare)
      assert.ok(d >= least, vision + ' ' + d.toFixed(1))
    }
  })

test('the height steps run light to dark in one order for every eye', () => {
  const light = steps.colours.map((c) => style.luminance(c))
  const sorted = [...light].sort((a, b) => a - b)
  assert.ok(light.join() === sorted.join() || light.join() === sorted.reverse().join())
})

test('the setting swaps the sets, and cached tints follow it', () => {
  const pixels = () => {
    let image
    const makeCanvas = () => ({
      getContext: () => ({
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData: (i) => (image = i),
      }),
    })
    // A steep chunk by Logan Pass; undefined when it came from the cache.
    slopeChunk(grid, 10, 117, 82, makeCanvas)
    return image
  }
  assert.equal(slopeLook(), style.slope)
  const standard = pixels()
  assert.ok(standard)
  assert.equal(pixels(), undefined, 'the second call is cached')
  setColourSafe(true)
  try {
    assert.equal(paletteKey(), 'safe')
    assert.equal(slopeLook(), style.slopeColourSafe)
    assert.equal(zoneLook(), style.zonesColourSafe)
    assert.equal(bedrockLook(), style.bedrockColourSafe)
    const safe = pixels()
    assert.ok(safe, 'the other palette draws its own tint')
    assert.notDeepEqual(safe.data, standard.data)
  } finally {
    setColourSafe(false)
  }
})
