// A golden heat traced tick by tick, so a heat that differs on another platform says where it
// first differs, in which fields and for which riders (#235). Tooling and tests only; the game
// never imports it.
//   node scripts/relate/trace.mjs --write   saves tests/fixtures/golden-trace/<course>-v<rules>.json
//   node scripts/relate/trace.mjs --at N    prints every traced value at ticks N - 1 and N, as the
//                                           golden-trace test does on a failure, to diff the two
//   node scripts/relate/trace.mjs --course SECTION BLOCK
//                                           prints the course values in one block of a section
// golden.mjs --write refreshes the trace too. The fixture holds, per section of the course (each
// field of its points, each field of course.at every 5 m, its glades and its numbers), one hash per
// block of SPAN values; a hash of the items; one hash per tick of all traced state; and per block
// of BLOCK ticks one hash per field and one per rider.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { makeCourse } from '../../src/geo.js'
import { grid } from './heat-runner.mjs'
import { summarise } from './golden.mjs'

// Rules 2 (portable maths, ADR 0045) and rules 4 (economy v2, ADR 0040) over the same course.
export const traced = [
  { course: 'two-medicine', rules: '2' },
  { course: 'two-medicine', rules: '4' },
]
export const BLOCK = 100
export const SPAN = 64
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
    // One NaN for all: platforms differ in the bits of a NaN they compute.
    view.setFloat64(0, x === x ? x : NaN)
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

// The course as named lists of values: each field of its points, each field of course.at every
// 5 m, its glades and each of its numbers.
function courseValues(course) {
  const out = {}
  for (const k of Object.keys(course.pts[0])) out[`pts.${k}`] = course.pts.map((p) => p[k])
  const at = []
  for (let d = 0; d <= course.length; d += 5) at.push(course.at(d))
  for (const k of Object.keys(at[0])) out[`at.${k}`] = at.map((a) => a[k])
  out.glades = course.glades
  for (const [k, v] of Object.entries(course)) if (typeof v === 'number') out[k] = [v]
  return out
}
// One hash per block of SPAN values in each section.
const geometryOf = (course) =>
  Object.fromEntries(
    Object.entries(courseValues(course)).map(([name, values]) => {
      const hashes = []
      for (let i = 0; i < values.length; i += SPAN) {
        const h = new Hash()
        for (const v of values.slice(i, i + SPAN)) walk(v, h)
        hashes.push(h.hex())
      }
      return [name, hashes]
    }),
  )
const exact = (x) => {
  if (typeof x !== 'number') return JSON.stringify(x)
  view.setFloat64(0, x)
  return `${x} (0x${view.getBigUint64(0).toString(16)})`
}
// The values in one block of a course section, as lines with their index, decimal and exact bits.
export function courseLines({ course: id }, section, block) {
  const values = courseValues(makeCourse(grid, id))[section] ?? []
  return values
    .slice(block * SPAN, (block + 1) * SPAN)
    .map((v, i) => `  ${section}[${block * SPAN + i}]: ${exact(v)}`)
}

export function traceHeat({ course: id, rules }) {
  const course = makeCourse(grid, id)
  const geometry = geometryOf(course)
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
  return { geometry, items: items.hex(), fields, ticks, blocks, riders }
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
    out = Object.fromEntries(sample(heat, only ?? fields).map(([f, values]) => [f, values.map(exact)]))
  })
  return out
}
export const lines = (values, at) =>
  Object.entries(values ?? {}).map(([f, v]) => `  ${f} at tick ${at}: ${v.join(' | ')}`)

// Where a trace first differs from the saved one, or null. For the course: the first section and
// block that differ, and every section that differs. For the heat: the tick, its block, the fields
// and riders whose block hash differs (they may include ones that differ later in the block), and
// the fields traced on only one side (`added` now, `removed` since the save), which explain a
// difference in every tick hash.
export function firstDivergence(saved, now) {
  const sections = Object.keys({ ...saved.geometry, ...now.geometry }).filter(
    (k) => JSON.stringify(saved.geometry[k]) !== JSON.stringify(now.geometry[k]),
  )
  if (sections.length) {
    const section = sections[0]
    const a = saved.geometry[section] ?? [],
      b = now.geometry[section] ?? []
    const first = a.findIndex((h, i) => h !== b[i])
    const block = first >= 0 ? first : Math.min(a.length, b.length)
    return { at: 'course geometry', section, block, sections, fields: [], riders: [] }
  }
  if (saved.items !== now.items) return { at: 'course items', fields: [], riders: [] }
  const n = Math.min(saved.ticks.length, now.ticks.length)
  let tick = saved.ticks.slice(0, n).findIndex((h, i) => h !== now.ticks[i])
  if (tick < 0 && saved.ticks.length === now.ticks.length) return null
  if (tick < 0) tick = n
  const block = Math.floor(tick / BLOCK)
  const fields = saved.fields.filter((f) => saved.blocks[f]?.[block] !== now.blocks[f]?.[block])
  const added = now.fields.filter((f) => !saved.fields.includes(f))
  const removed = saved.fields.filter((f) => !now.fields.includes(f))
  const riders = (saved.riders[block] ?? []).flatMap((h, i) => (h !== now.riders[block]?.[i] ? [i] : []))
  const length =
    saved.ticks.length === now.ticks.length ? '' : ` (length ${saved.ticks.length} -> ${now.ticks.length})`
  return { at: tick, block, fields, added, removed, riders, length }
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
  const geometry = process.argv.indexOf('--course')
  if (process.argv.includes('--write')) for (const line of writeTraces()) console.log(line)
  else if (geometry > 0)
    for (const line of courseLines(
      traced[0],
      process.argv[geometry + 1],
      Number(process.argv[geometry + 2] ?? 0),
    ))
      console.log(line)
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
