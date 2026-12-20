// A golden heat traced tick by tick, so a heat that differs on another platform says where it
// first differs, in which fields and for which riders (#235). Tooling and tests only; the game
// never imports it.
//   node scripts/relate/trace.mjs --write   saves tests/fixtures/golden-trace/<course>-v<rules>.json
//   node scripts/relate/trace.mjs --at N    prints every traced value at ticks N - 1 and N, as the
//                                           golden-trace test does on a failure, to diff the two
// golden.mjs --write refreshes the trace too. The fixture holds hashes of the course geometry and
// items, one hash per tick of all traced state, and per block of BLOCK ticks one hash per field
// and one per rider.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { makeCourse } from '../../src/geo.js'
import { grid } from './heat-runner.mjs'
import { summarise } from './golden.mjs'

export const traced = [{ course: 'two-medicine', rules: '3' }]
export const BLOCK = 100
export const traceFile = ({ course, rules }) =>
  new URL(`../../tests/fixtures/golden-trace/${course}-v${rules}.json`, import.meta.url)

// FNV-1a over the exact bits of each number and the UTF-16 units of each string.
const view = new DataView(new ArrayBuffer(8))
export class Hash {
  h = 0x811c9dc5
  byte(b) {
    this.h = Math.imul(this.h ^ b, 0x01000193) >>> 0
  }
  number(x) {
    view.setFloat64(0, x)
    for (let i = 0; i < 8; i++) this.byte(view.getUint8(i))
    return this
  }
  string(s) {
    for (let i = 0; i < s.length; i++) (this.byte(s.charCodeAt(i) & 0xff), this.byte(s.charCodeAt(i) >> 8))
    return (this.byte(0), this)
  }
  hex() {
    return this.h.toString(16).padStart(8, '0')
  }
}
// Every number, string and boolean reachable from value to depth most, in a fixed order; functions
// are skipped, and null and undefined count as a marker so their presence is traced.
function walk(value, hash, most = 6, depth = 0, seen = new Set()) {
  if (typeof value === 'number') return void hash.number(value)
  if (typeof value === 'string') return void hash.string(value)
  if (typeof value === 'boolean') return void hash.byte(value ? 2 : 1)
  if (value == null) return void hash.byte(3)
  if (typeof value !== 'object' || depth > most || seen.has(value)) return
  seen.add(value)
  const items =
    value instanceof Map
      ? [...value].flat()
      : value instanceof Set
        ? [...value]
        : Array.isArray(value) || ArrayBuffer.isView(value)
          ? value
          : Object.entries(value).flat()
  for (const v of items) walk(v, hash, most, depth + 1, seen)
}
const digest = (value, most) => {
  const h = new Hash()
  walk(value, h, most)
  return h.h
}

// Numbers that appear on a race only later in a heat, traced from the first tick.
const LATE = ['stanceSpeed', 'clock', 'ammo', 'focus', 'bonus']
// Object, boolean and string state, traced as a hash of what they hold to a shallow depth.
const COMPOSITE = {
  'air*': (r) => digest(r.air, 2),
  'contact*': (r) => digest(r.contact, 1),
  'impact*': (r) => digest(r.impact, 1),
  'weight*': (r) => digest(r.weight, 1),
  'surface*': (r) => digest(r.surface, 1),
  'down*': (r) => digest(r.down, 1),
  'chain*': (r) => digest(r.chain, 1),
  'rushTier*': (r) => digest(r.rushTier, 1),
  'line*': (r) => digest(r.line && { i: r.line.i, d: r.line.d, kind: r.line.kind }, 1),
  'flags*': (r) =>
    digest(
      Object.entries(r).filter(([, v]) => typeof v === 'boolean' || typeof v === 'string'),
      2,
    ),
}
// Heat-level state, one value per heat rather than per rider.
const HEAT = {
  'heat.clock': (h) => h.clock,
  'heat.touching*': (h) => digest(h.touching, 3),
  'heat.blocked*': (h) => digest(h.blocked, 3),
  'heat.input*': (h) => digest(h.input, 3),
  'heat.events': (h) => h.events.length,
  'heat.lastEvent*': (h) => digest(h.events.at(-1), 1),
  'riders.bumped*': (h) =>
    digest(
      h.riders.map((e) => e.bumped),
      2,
    ),
  'riders.input*': (h) =>
    digest(
      h.riders.map((e) => e.input),
      3,
    ),
}

// The traced state of a heat after one tick: [field, values], one value per rider for race
// fields and one for heat fields. fields is fixed at the first tick.
function sample(heat, fields) {
  const races = heat.riders.map((e) => e.race)
  return fields.map((f) => {
    if (f in HEAT) return [f, [HEAT[f](heat)]]
    if (f in COMPOSITE) return [f, races.map(COMPOSITE[f])]
    return [f, races.map((r) => (typeof r[f] === 'number' ? r[f] : NaN))]
  })
}
const fieldsOf = (heat) => {
  const race = heat.riders[0].race
  const numbers = Object.keys(race).filter((k) => typeof race[k] === 'number')
  return [
    ...numbers,
    ...LATE.filter((k) => !numbers.includes(k)),
    ...Object.keys(COMPOSITE),
    ...Object.keys(HEAT),
  ]
}

export function traceHeat({ course: id, rules }) {
  const course = makeCourse(grid, id)
  const geometry = new Hash()
  walk(course.pts, geometry)
  let fields = null
  let items = null
  const ticks = []
  const blocks = {}
  const riders = []
  let byField = {}
  let byRider = []
  const flush = () => {
    for (const f of fields) (blocks[f] ??= []).push((byField[f] ?? new Hash()).hex())
    riders.push(byRider.map((h) => h.hex()))
    byField = {}
    byRider = []
  }
  summarise(course, rules, 'race', 'baseline', (heat) => {
    fields ??= fieldsOf(heat)
    if (!items) walk(heat.riders[0].race.items, (items = new Hash()))
    const tick = new Hash()
    for (const [f, values] of sample(heat, fields)) {
      const field = (byField[f] ??= new Hash())
      values.forEach((x, i) => {
        tick.number(x)
        field.number(x)
        ;(byRider[i] ??= new Hash()).number(x)
      })
    }
    ticks.push(tick.hex())
    if (ticks.length % BLOCK === 0) flush()
  })
  if (ticks.length % BLOCK) flush()
  return { course: geometry.hex(), items: items.hex(), fields, ticks, blocks, riders }
}

// Every traced value at a tick, as decimal and exact hex bits, keyed by field.
export function valuesAt({ course: id, rules }, at, only = null) {
  const course = makeCourse(grid, id)
  let tick = 0
  let fields = null
  let out = null
  summarise(course, rules, 'race', 'baseline', (heat) => {
    fields ??= fieldsOf(heat)
    if (tick++ !== at) return
    out = Object.fromEntries(
      sample(heat, only ?? fields).map(([f, values]) => [
        f,
        values.map((x) => {
          view.setFloat64(0, x)
          return `${x} (0x${view.getBigUint64(0).toString(16)})`
        }),
      ]),
    )
  })
  return out
}
export const lines = (values, at) =>
  Object.entries(values ?? {}).map(([f, v]) => `  ${f} at tick ${at}: ${v.join(' | ')}`)

// Where a trace first differs from the saved one, or null: the tick, its block, the fields and
// riders whose block hash differs (they may include ones that differ later in the block).
export function firstDivergence(saved, now) {
  if (saved.course !== now.course) return { at: 'course geometry', fields: [], riders: [] }
  if (saved.items !== now.items) return { at: 'course items', fields: [], riders: [] }
  const n = Math.min(saved.ticks.length, now.ticks.length)
  let tick = saved.ticks.slice(0, n).findIndex((h, i) => h !== now.ticks[i])
  if (tick < 0 && saved.ticks.length === now.ticks.length) return null
  if (tick < 0) tick = n - 1
  const block = Math.floor(tick / BLOCK)
  const fields = saved.fields.filter((f) => saved.blocks[f]?.[block] !== now.blocks[f]?.[block])
  const riders = (saved.riders[block] ?? []).flatMap((h, i) => (h !== now.riders[block]?.[i] ? [i] : []))
  const length =
    saved.ticks.length === now.ticks.length ? '' : ` (length ${saved.ticks.length} -> ${now.ticks.length})`
  return { at: tick, block, fields, riders, length }
}

export const savedTrace = (set) => JSON.parse(readFileSync(traceFile(set), 'utf8'))
export const writeTraces = () =>
  traced.map((set) => {
    const now = traceHeat(set)
    writeFileSync(traceFile(set), JSON.stringify(now) + '\n')
    return `wrote ${fileURLToPath(traceFile(set))}: ${now.ticks.length} ticks`
  })

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf('--at')
  if (process.argv.includes('--write')) for (const line of writeTraces()) console.log(line)
  else if (at > 0) {
    const n = Number(process.argv[at + 1])
    for (const set of traced) {
      console.log(
        `${set.course} rules ${set.rules} on ${process.platform} ${process.arch} node ${process.version}`,
      )
      for (const k of [n - 1, n]) for (const line of lines(valuesAt(set, k), k)) console.log(line)
    }
  } else
    for (const set of traced)
      console.log(set.course, set.rules, JSON.stringify(firstDivergence(savedTrace(set), traceHeat(set))))
}
