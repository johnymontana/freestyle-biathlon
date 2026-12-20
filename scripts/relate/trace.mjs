// A golden heat traced tick by tick, so a heat that differs on another platform says where it
// first differs and in which fields (#235 review). Tooling and tests only; the game never imports it.
//   node scripts/relate/trace.mjs --write   saves tests/fixtures/golden-trace/<course>-v<rules>.json
// The fixture holds a hash of the course geometry, one hash per tick of every rider's numeric
// state, and one hash per field per block of BLOCK ticks.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { makeCourse } from '../../src/geo.js'
import { grid } from './heat-runner.mjs'
import { summarise } from './golden.mjs'

export const traced = [{ course: 'two-medicine', rules: '3' }]
export const BLOCK = 100
export const traceFile = ({ course, rules }) =>
  new URL(`../../tests/fixtures/golden-trace/${course}-v${rules}.json`, import.meta.url)

// FNV-1a over the exact bits of each number.
const view = new DataView(new ArrayBuffer(8))
export class Hash {
  h = 0x811c9dc5
  number(x) {
    view.setFloat64(0, x)
    for (let i = 0; i < 8; i++) this.h = Math.imul(this.h ^ view.getUint8(i), 0x01000193) >>> 0
    return this
  }
  hex() {
    return this.h.toString(16).padStart(8, '0')
  }
}
// Every number reachable from value, in a fixed order, depth-limited; functions are skipped.
function walk(value, hash, depth = 0, seen = new Set()) {
  if (typeof value === 'number') return void hash.number(value)
  if (!value || typeof value !== 'object' || depth > 6 || seen.has(value)) return
  seen.add(value)
  for (const v of Array.isArray(value) || ArrayBuffer.isView(value) ? value : Object.values(value))
    walk(v, hash, depth + 1, seen)
}

// The numeric fields of a rider's race, in the order of the first rider's first tick.
const numeric = (race) => Object.keys(race).filter((k) => typeof race[k] === 'number')

export function traceHeat({ course: id, rules }) {
  const course = makeCourse(grid, id)
  const geometry = new Hash()
  walk(course.pts, geometry)
  let fields = null
  let items = null
  const ticks = []
  const blocks = {}
  let running = {}
  summarise(course, rules, 'race', 'baseline', (heat) => {
    const races = heat.riders.map((r) => r.race)
    fields ??= numeric(races[0])
    if (!items) walk(races[0].items, (items = new Hash()))
    const tick = new Hash()
    for (const f of fields) {
      const field = (running[f] ??= new Hash())
      for (const r of races) {
        const x = typeof r[f] === 'number' ? r[f] : NaN
        tick.number(x)
        field.number(x)
      }
    }
    ticks.push(tick.hex())
    if (ticks.length % BLOCK === 0) {
      for (const f of fields) (blocks[f] ??= []).push(running[f].hex())
      running = {}
    }
  })
  return { course: geometry.hex(), items: items.hex(), fields, ticks, blocks }
}

// The values of fields at a tick, as decimal and exact hex bits, for a report.
export function valuesAt({ course: id, rules }, at, fields) {
  const course = makeCourse(grid, id)
  let tick = 0
  let out = null
  summarise(course, rules, 'race', 'baseline', (heat) => {
    if (tick++ !== at) return
    out = Object.fromEntries(
      fields.map((f) => [
        f,
        heat.riders.map((r) => {
          view.setFloat64(0, r.race[f])
          return `${r.race[f]} (0x${view.getBigUint64(0).toString(16)})`
        }),
      ]),
    )
  })
  return out
}

// Where a trace first differs from the saved one, or null.
export function firstDivergence(saved, now) {
  if (saved.course !== now.course) return { at: 'course geometry', fields: [] }
  if (saved.items !== now.items) return { at: 'course items', fields: [] }
  const tick = saved.ticks.findIndex((h, i) => h !== now.ticks[i])
  if (tick < 0)
    return saved.ticks.length === now.ticks.length
      ? null
      : { at: `length ${saved.ticks.length} -> ${now.ticks.length}`, fields: [] }
  const block = Math.floor(tick / BLOCK)
  const fields = saved.fields.filter((f) => saved.blocks[f]?.[block] !== now.blocks[f]?.[block])
  return { at: tick, block, fields }
}

export const savedTrace = (set) => JSON.parse(readFileSync(traceFile(set), 'utf8'))

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const set of traced) {
    const now = traceHeat(set)
    if (process.argv.includes('--write')) {
      writeFileSync(traceFile(set), JSON.stringify(now) + '\n')
      console.log(`wrote ${fileURLToPath(traceFile(set))}: ${now.ticks.length} ticks`)
    } else console.log(set.course, set.rules, JSON.stringify(firstDivergence(savedTrace(set), now)))
  }
}
