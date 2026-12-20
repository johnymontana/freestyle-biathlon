import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as P from '../src/portable-math.js'

// src/portable-math.js gives the simulation and course building the same bits on every platform
// (#235); tests/math-probe.test.js pins those bits. This file checks it stays close to the native
// functions and that nothing the heat or makeCourse reaches calls a native one.

const root = fileURLToPath(new URL('..', import.meta.url))
const bits = new BigInt64Array(1)
const asDouble = new Float64Array(bits.buffer)
const ulps = (a, b) => {
  if (Object.is(a, b)) return 0
  if (a !== a || b !== b) return Infinity
  asDouble[0] = a
  const x = bits[0]
  asDouble[0] = b
  const d = x - bits[0]
  return Number(d < 0n ? -d : d)
}
let seed = 1
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const spread = (n, lo, hi) => Array.from({ length: n }, () => lo + (hi - lo) * random())

test('portable functions stay within a few ulps of the native ones', () => {
  const cases = [
    ['sin', 1, [...spread(20000, -10, 10), ...spread(20000, -1e5, 1e5)]],
    ['cos', 1, [...spread(20000, -10, 10), ...spread(20000, -1e5, 1e5)]],
    ['tan', 1, [...spread(20000, -1.57, 1.57), ...spread(20000, -1e4, 1e4)]],
    ['atan', 1, [...spread(20000, -5, 5), ...spread(20000, -1e6, 1e6)]],
    ['exp', 1, [...spread(20000, -745, 709), ...spread(20000, -1, 1)]],
    ['log', 1, [...spread(20000, 0, 2), ...spread(20000, 0, 1e9), 5e-324]],
    ['tanh', 8, [...spread(20000, -25, 25), ...spread(20000, -0.01, 0.01)]],
  ]
  for (const [name, most, xs] of cases) {
    const worst = Math.max(...xs.map((x) => ulps(P[name](x), Math[name](x))))
    assert.ok(worst <= most, `${name} is ${worst} ulps from Math.${name}`)
  }
  const ys = spread(4000, -100, 100)
  const worst = Math.max(
    ...ys.flatMap((y) => [-3, -0.01, 0.5, 7].map((x) => ulps(P.atan2(y, x), Math.atan2(y, x)))),
  )
  assert.ok(worst <= 1, `atan2 is ${worst} ulps from Math.atan2`)
  for (const x of spread(4000, 0, 1))
    for (const y of [0.72, 1.38, 1.55]) assert.ok(ulps(P.pow(x, y), x ** y) <= 64, `pow(${x}, ${y})`)
  for (const [x, y] of spread(4000, -1e3, 1e3).map((x) => [x, random() * 50 - 25]))
    assert.ok(Math.abs(P.hypot(x, y) - Math.hypot(x, y)) <= 2 * Number.EPSILON * Math.hypot(x, y))
})

test('portable functions keep the special values of the native ones', () => {
  const special = [0, -0, Infinity, -Infinity, NaN, 1, -1, Math.PI, -Math.PI / 2, 1e-300, -5e-324, 1e300]
  for (const name of ['sin', 'cos', 'tan', 'atan', 'tanh'])
    for (const x of special.filter((x) => !Number.isFinite(x) || Math.abs(x) < 1e6 || name === 'atan'))
      assert.ok(ulps(P[name](x), Math[name](x)) <= 1, `${name}(${x}) = ${P[name](x)}, not ${Math[name](x)}`)
  for (const x of [0, -0, Infinity, -Infinity, NaN, 1e-320, 710, -746])
    assert.ok(Object.is(P.exp(x), Math.exp(x)), `exp(${x})`)
  for (const x of [0, -0, -1, Infinity, NaN, 1, 1e-320])
    assert.ok(Object.is(P.log(x), Math.log(x)), `log(${x})`)
  for (const [y, x] of [
    [0, 0],
    [-0, 0],
    [0, -0],
    [-0, -0],
    [1, 0],
    [-1, -0],
    [0, -1],
    [-0, -1],
    [Infinity, Infinity],
    [-Infinity, -Infinity],
    [1, Infinity],
    [1, -Infinity],
    [-1, -Infinity],
    [Infinity, 1],
    [NaN, 1],
  ])
    assert.ok(Object.is(P.atan2(y, x), Math.atan2(y, x)), `atan2(${y}, ${x})`)
  assert.equal(P.pow(0, 1.5), 0)
  assert.equal(P.pow(2, 0), 1)
  assert.ok(Number.isNaN(P.pow(-2, 0.5)))
  assert.equal(P.square(-3), 9)
})

// Every module the heat and course building import, found by following static imports from the
// heat runner (with the scripted players the golden heats race), the heat, the course and every
// rival module that does not draw (imports no three). Rendering modules are not reached, so they
// keep the native functions.
const rivals = readdirSync(resolve(root, 'src/rivals'))
  .map((f) => `src/rivals/${f}`)
  .filter((f) => !/from 'three'/.test(readFileSync(resolve(root, f), 'utf8')))
const entries = ['scripts/relate/heat-runner.mjs', 'src/heat.js', 'src/geo.js', 'src/race.js', ...rivals]
function reached() {
  const seen = new Set()
  const visit = (file) => {
    if (seen.has(file) || !existsSync(file)) return
    seen.add(file)
    for (const [, a, b] of readFileSync(file, 'utf8').matchAll(
      /(?:import|export)[^'"]*?from\s+['"](\.[^'"]+)['"]|import\s*\(?\s*['"](\.[^'"]+)['"]/g,
    )) {
      const path = resolve(dirname(file), a ?? b)
      if (/\.m?js$/.test(path)) visit(path)
      else if (!/\.\w+$/.test(path)) visit(`${path}.js`)
    }
  }
  for (const e of entries) visit(resolve(root, e))
  return [...seen].map((f) => relative(root, f)).sort()
}
const NATIVE =
  'sin|cos|tan|asin|acos|atan|atan2|sinh|cosh|tanh|asinh|acosh|atanh|exp|expm1|log|log1p|log2|log10|pow|hypot|cbrt'

test('the simulation and course building call no native transcendental function', () => {
  const files = reached()
  for (const f of [
    'src/race.js',
    'src/snowpack.js',
    'src/terrain.js',
    'src/ski-contact.js',
    'src/wildlife.js',
  ])
    assert.ok(files.includes(f), `${f} is reached`)
  const found = []
  for (const file of files.filter((f) => f !== 'src/portable-math.js')) {
    const code = readFileSync(resolve(root, file), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:'"\\])\/\/.*$/gm, '$1')
    const at = (index) => `${file}:${code.slice(0, index).split('\n').length}`
    const patterns = [
      // Math.sin(...), Math['sin'] and the like.
      new RegExp(`\\bMath\\s*(?:\\.\\s*(?:${NATIVE})\\b|\\[)`, 'g'),
      // const { sin } = Math, across lines too.
      new RegExp(`\\{[^}]*\\b(?:${NATIVE})\\b[^}]*\\}\\s*=\\s*Math\\b`, 'g'),
      // Math given another name or passed on: const M = Math, f(Math).
      /(?:\b(?:const|let|var)\s+\w+\s*=|[(,]|return)\s*Math\s*(?=[,;)\n]|$)/g,
      // x ** y and x **= y.
      /[\w)\]]\s*\*\*\s*=?\s*[-\w(.+]/g,
    ]
    for (const pattern of patterns)
      for (const m of code.matchAll(pattern)) found.push(`${at(m.index)}: ${m[0].replace(/\s+/g, ' ')}`)
  }
  assert.deepEqual(found, [], 'use src/portable-math.js instead')
})
