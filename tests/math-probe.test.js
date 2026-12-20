import test from 'node:test'
import assert from 'node:assert/strict'
import { Hash } from '../scripts/relate/trace.mjs'
import * as P from '../src/portable-math.js'

// Hashes of maths functions over fixed inputs in the ranges the simulation and course building
// use. Inputs are built with exact arithmetic only, so they are the same everywhere.
//
// Portable rows (src/portable-math.js) must give the pinned bits on every platform: a difference
// means the module is no longer portable, or was changed and needs its hashes re-pinned.
//
// Native rows only report (#235). On x64 Linux under Node 24.24, Math.sin, cos, tan, atan, atan2,
// exp and x ** 6 gave different bits from arm64 macOS, which is why the simulation stopped using
// them. A native row that differs here explains nothing by itself any more.
const N = 4000
const sweep = (lo, hi) =>
  Array.from({ length: N }, (_, i) => lo + ((hi - lo) * i) / N + ((i * 7919) % 1000) / 1e7)
const pairs = (lo, hi) => {
  const xs = sweep(lo, hi)
  return xs.map((x, i) => [x, xs[(i * 613) % N]])
}
const hash = (fn, inputs) => {
  const h = new Hash()
  for (const x of inputs) h.number(Array.isArray(x) ? fn(x[0], x[1]) : fn(x))
  return h.hex()
}

const native = {
  exp: [Math.exp, sweep(-25, 5)],
  sin: [Math.sin, sweep(-60, 60)],
  cos: [Math.cos, sweep(-60, 60)],
  tan: [Math.tan, sweep(-1.5, 1.5)],
  atan: [Math.atan, sweep(-60, 60)],
  tanh: [Math.tanh, sweep(-12, 12)],
  atan2: [Math.atan2, pairs(-80, 80)],
  hypot: [Math.hypot, pairs(-120, 120)],
  sqrt: [Math.sqrt, sweep(0, 10000)],
  pow2: [(x) => x ** 2, sweep(-50, 50)],
  pow6: [(x) => x ** 6, sweep(-2, 2)],
  powHalf: [(x) => x ** 0.5, sweep(0, 100)],
}
// Saved on darwin arm64, node v26.13.0 and v24.24.0.
const nativeSaved = {
  exp: '8c3f9efc',
  sin: 'efb140b2',
  cos: '22f8cb4e',
  tan: '1bb33906',
  atan: '235443f4',
  tanh: '1e1c791c',
  atan2: '469b2a65',
  hypot: 'b66f6597',
  sqrt: 'bd995353',
  pow2: '2da8c212',
  pow6: 'd14a6f8f',
  powHalf: 'eacac7d5',
}

// Each portable function over small, everyday and large arguments: the snow's waves take sin and
// cos of distances in metres, and the projection takes tan of latitudes.
const portable = {
  sin: [P.sin, [...sweep(-60, 60), ...sweep(-1, 1), ...sweep(-20000, 20000)]],
  cos: [P.cos, [...sweep(-60, 60), ...sweep(-1, 1), ...sweep(-20000, 20000)]],
  tan: [P.tan, [...sweep(-1.5, 1.5), ...sweep(0.83, 0.86), ...sweep(-300, 300)]],
  atan: [P.atan, [...sweep(-60, 60), ...sweep(-0.5, 0.5)]],
  atan2: [P.atan2, [...pairs(-80, 80), ...pairs(-1, 1)]],
  exp: [P.exp, [...sweep(-25, 5), ...sweep(-0.2, 0.2), ...sweep(-700, 700)]],
  log: [P.log, [...sweep(0, 1), ...sweep(0, 10000)]],
  pow: [(x) => P.pow(x, 1.38) + P.pow(x, 0.72) + P.pow(x, 1.55), sweep(0, 1)],
  tanh: [P.tanh, [...sweep(-12, 12), ...sweep(-0.01, 0.01)]],
  hypot: [P.hypot, pairs(-120, 120)],
  square: [P.square, sweep(-50, 50)],
}
// Pinned on darwin arm64, node v26.13.0 and v24.24.0; the same everywhere by construction.
const pinned = {
  sin: '5828ad76',
  cos: 'a3a53858',
  tan: '92ac862d',
  atan: '3d398502',
  atan2: 'db0fb287',
  exp: '0b581280',
  log: '3f2923bc',
  pow: '351e90b8',
  tanh: 'a9bd8dd5',
  hypot: '998ac57b',
  square: '2da8c212',
}

test('portable maths functions give the pinned bits on this platform', (t) => {
  const differ = []
  for (const [name, [fn, inputs]] of Object.entries(portable)) {
    const h = hash(fn, inputs)
    t.diagnostic(`portable ${name}: ${h} pinned ${pinned[name]}`)
    if (h !== pinned[name]) differ.push(`${name} ${h} (pinned ${pinned[name]})`)
  }
  assert.deepEqual(differ, [], `on ${process.platform} ${process.arch} node ${process.version}`)
})

test('native Math functions give the saved bits (report only)', (t) => {
  const lines = []
  for (const [name, [fn, inputs]] of Object.entries(native)) {
    const h = hash(fn, inputs)
    lines.push(
      `math probe ${name}: ${h} saved ${nativeSaved[name]} ${h === nativeSaved[name] ? 'same' : 'DIFFERS'}`,
    )
  }
  for (const line of lines) t.diagnostic(line)
  console.log(
    `math probe on ${process.platform} ${process.arch} node ${process.version}\n` + lines.join('\n'),
  )
})
