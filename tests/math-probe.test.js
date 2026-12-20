import test from 'node:test'
import { Hash } from '../scripts/relate/trace.mjs'

// Report only (#235): hashes the native Math functions the simulation calls over fixed inputs in
// the ranges a heat uses, beside the hashes saved on arm64 macOS. A function whose hash differs
// returns different bits on this platform, and anything a race computes with it may differ too.
// Inputs are built with exact arithmetic only, so they are the same everywhere.
const N = 4000
const sweep = (lo, hi) =>
  Array.from({ length: N }, (_, i) => lo + ((hi - lo) * i) / N + ((i * 7919) % 1000) / 1e7)
const pairs = (lo, hi) => sweep(lo, hi).map((x, i) => [x, sweep(lo, hi)[(i * 613) % N]])
export const probes = {
  exp: [Math.exp, sweep(-25, 5)],
  sin: [Math.sin, sweep(-60, 60)],
  cos: [Math.cos, sweep(-60, 60)],
  tan: [Math.tan, sweep(-1.5, 1.5)],
  atan: [Math.atan, sweep(-60, 60)],
  tanh: [Math.tanh, sweep(-12, 12)],
  atan2: [Math.atan2, pairs(-80, 80)],
  hypot: [Math.hypot, pairs(-120, 120)],
  sqrt: [Math.sqrt, sweep(0, 10000)],
}
// Saved on darwin arm64, node v26.13.0 and v24.24.0.
export const saved = {
  exp: '8c3f9efc',
  sin: 'efb140b2',
  cos: '22f8cb4e',
  tan: '1bb33906',
  atan: '235443f4',
  tanh: '1e1c791c',
  atan2: '469b2a65',
  hypot: 'b66f6597',
  sqrt: 'bd995353',
}

test('native Math functions give the saved bits (report only)', (t) => {
  const lines = []
  for (const [name, [fn, inputs]] of Object.entries(probes)) {
    const h = new Hash()
    for (const x of inputs) h.number(Array.isArray(x) ? fn(x[0], x[1]) : fn(x))
    const same = h.hex() === saved[name]
    lines.push(`math probe ${name}: ${h.hex()} saved ${saved[name]} ${same ? 'same' : 'DIFFERS'}`)
  }
  for (const line of lines) t.diagnostic(line)
  console.log(
    `math probe on ${process.platform} ${process.arch} node ${process.version}\n` + lines.join('\n'),
  )
})
