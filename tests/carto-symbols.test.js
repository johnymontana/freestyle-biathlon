// The symbol family (#286): every point symbol is a drawn path on a 16 unit
// grid that stays inside its box, uses only style tokens and never a glyph.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as style from '../src/carto/style.js'
import { SYMBOL_IDS, padSize, sizeOf, symbol } from '../src/carto/symbols.js'
import { tokenColours } from './map-calls.js'

// A context that records path points (arcs sampled), paint and text calls.
function pen() {
  const points = [],
    colours = [],
    calls = []
  let depth = 0
  const target = {
    moveTo: (x, y) => points.push([x, y]),
    lineTo: (x, y) => points.push([x, y]),
    arc(x, y, r, a0, a1) {
      for (let i = 0; i <= 32; i++) {
        const a = a0 + ((a1 - a0) * i) / 32
        points.push([x + r * Math.cos(a), y + r * Math.sin(a)])
      }
    },
    save: () => depth++,
    restore: () => depth--,
  }
  const ctx = new Proxy(target, {
    get: (o, k) => o[k] ?? ((...args) => calls.push([k, ...args])),
    set(o, k, v) {
      if (k === 'fillStyle' || k === 'strokeStyle') colours.push(v)
      calls.push(['=' + k, v])
      return true
    },
  })
  return { ctx, points, colours, calls, depth: () => depth }
}

test('every symbol id in the style module is drawn, and nothing else', () => {
  assert.deepEqual([...SYMBOL_IDS].sort(), [...style.symbols].sort())
  for (const id of SYMBOL_IDS) assert.ok(Object.values(style.marks.sizes).includes(sizeOf(id)), id)
  assert.throws(() => symbol(pen().ctx, 'lake', 0, 0))
})

test('symbols keep inside their box at every size, in tokens only, without glyphs', () => {
  const tokens = tokenColours()
  for (const id of SYMBOL_IDS)
    for (const size of [sizeOf(id), 9, 24, padSize(12)]) {
      const p = pen()
      symbol(p.ctx, id, 50, 40, size)
      assert.ok(p.points.length > 1, id)
      for (const [x, y] of p.points) {
        assert.ok(Math.abs(x - 50) <= size / 2 + 1e-9, id + ' x ' + x + ' at ' + size)
        assert.ok(Math.abs(y - 40) <= size / 2 + 1e-9, id + ' y ' + y + ' at ' + size)
      }
      for (const c of p.colours) assert.ok(tokens.has(c), id + ' uses ' + c)
      assert.ok(!p.calls.some((c) => c[0] === 'fillText' || c[0] === 'strokeText'), id + ' draws text')
      assert.ok(
        p.calls.some((c) => c[0] === 'fill' || c[0] === 'stroke'),
        id,
      )
      assert.equal(p.depth(), 0, id + ' restores the context')
    }
})

test('base map symbols share one line weight and halo; game symbols an ink casing', () => {
  const widths = (id) => {
    const p = pen()
    symbol(p.ctx, id, 0, 0)
    return p.calls.filter((c) => c[0] === '=lineWidth').map((c) => c[1])
  }
  const { stroke, casing, gameStroke } = style.marks
  for (const id of ['pass', 'triple-divide']) assert.deepEqual(widths(id), [stroke + 2 * casing, stroke], id)
  for (const id of ['peak', 'place']) assert.deepEqual(widths(id), [2 * casing], id)
  for (const id of ['start', 'finish', 'range', 'check'])
    assert.ok(widths(id).includes(gameStroke + 2 * casing), id)
})

test('the three pad kinds differ in shape, not only in colour', () => {
  // What each pad draws inside its ring: path points after the ring's stroke.
  const inside = (id) => {
    const p = pen()
    const at = []
    const ctx = new Proxy(p.ctx, {
      get: (o, k) => (k === 'beginPath' ? () => at.push(p.points.length) : o[k]),
      set: (o, k, v) => ((o[k] = v), true),
    })
    symbol(ctx, id, 0, 0, 32)
    const shape = p.points.slice(at[1]).map(([x, y]) => [Math.round(x), Math.round(y)])
    return JSON.stringify(shape)
  }
  const shapes = ['pad-base', 'pad-drop', 'pad-pickup', 'pad-target'].map(inside)
  assert.equal(new Set(shapes).size, 4)
  // The ring sits at the pad's radius.
  const p = pen()
  symbol(p.ctx, 'pad-drop', 0, 0, padSize(12))
  assert.ok(Math.abs(Math.max(...p.points.map(([x]) => x)) - 12) < 1e-9)
})

test('no Unicode shape character draws a map symbol', () => {
  const glyphs = /[▲△≈◇◆●○◎✓✔■□⬤]/
  for (const file of [
    'src/carto/symbols.js',
    'src/carto/legend.js',
    'src/carto/layers/pins.js',
    'src/carto/layers/pads.js',
    'src/carto/layers/places.js',
    'src/carto/layers/courses.js',
  ])
    assert.doesNotMatch(readFileSync(new URL('../' + file, import.meta.url), 'utf8'), glyphs, file)
})
