// node mark-intervals.mjs <a> <b> <measure> <file.csv,...> <course,...> <rules,...> <fps> [1-100]
// Arm a against arm b on the same seeds: the difference and the ratio with 95% bootstrap intervals, the seed
// being the unit. Rows are those of mark-exp.mjs. <measure> is a column, or repeatAt:<metres> for the repeat
// falls at one tree.
import { readFileSync } from 'node:fs'
const [a, b, key, files, courses, rules, fps, span = '1-100'] = process.argv.slice(2)
const [first, last] = span.split('-').map(Number)
const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length
let state = 20261223 // a fixed start
const random = () => {
  let t = (state = (state + 0x6d2b79f5) | 0)
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const valueOf = (row) => {
  const [column, metres] = key.split(':')
  if (!metres) return Number(row[column])
  const at = row[column].split('|').find((v) => v.startsWith(metres + ':'))
  return at ? Number(at.split(':')[1]) : 0
}
const cells = new Map() // seed -> course and rules -> { arm: value }
for (const file of files.split(',')) {
  const [head, ...lines] = readFileSync(file, 'utf8').trim().split('\n')
  const names = head.split(',')
  for (const line of lines) {
    const r = Object.fromEntries(line.split(',').map((v, i) => [names[i], v]))
    // The control's one row serves both pacings.
    if (r.arm !== 'control' && r.fps !== fps) continue
    if (!courses.split(',').includes(r.course) || !rules.split(',').includes(r.rules)) continue
    if (+r.seed < first || +r.seed > last) continue
    const seed = cells.get(r.seed) ?? cells.set(r.seed, new Map()).get(r.seed)
    const at = r.course + r.rules
    seed.set(at, { ...seed.get(at), [r.arm]: valueOf(r) })
  }
}
const want = courses.split(',').length * rules.split(',').length
const units = []
const short = []
for (const [seed, by] of cells) {
  const both = [...by.values()].filter((v) => a in v && b in v)
  if (both.length !== want) short.push(seed)
  else units.push([a, b].map((arm) => mean(both.map((v) => v[arm]))))
}
if (short.length) console.log('left out, a cell is missing:', short.join(' '))
if (!units.length) throw new Error('no seed has every cell')
const figures = (us) => {
  const [x, y] = [0, 1].map((i) => mean(us.map((u) => u[i])))
  return [x, y, x - y, x / y]
}
const draws = Array.from({ length: 20000 }, () =>
  figures(units.map(() => units[Math.floor(random() * units.length)])),
)
const all = figures(units)
const show = (i) => {
  const xs = draws.map((d) => d[i]).sort((p, q) => p - q)
  return `${all[i].toFixed(3)} [${xs[499].toFixed(3)}, ${xs[19499].toFixed(3)}]`
}
console.log(`${units.length} seeds; ${a} ${all[0].toFixed(3)}, ${b} ${all[1].toFixed(3)}`)
console.log(`difference ${show(2)}; ratio ${show(3)}`)
