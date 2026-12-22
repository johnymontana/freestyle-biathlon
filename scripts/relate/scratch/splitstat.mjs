// SCRATCH: rider with the feature minus the same rider without, on the same seed; 95% t intervals over
// seed-course heats. Usage: node splitstat.mjs file...
import { readFileSync } from 'node:fs'
import { ci, fmt, mean } from './lib.mjs'
const rows = process.argv.slice(2).flatMap((f) => readFileSync(f, 'utf8').trim().split('\n').map(JSON.parse))
const keys = ['place', 'time', 'net', 'falls', 'shoves', 'shoved', 'made', 'cut']
const by = new Map()
for (const r of rows) {
  const k = r.arm + '|' + r.c + '|' + r.seed
  ;(by.get(k) ?? by.set(k, {}).get(k))[r.half ?? 'control'] = r
}
const table = (pick) => {
  for (const arm of new Set(rows.map((r) => r.arm))) {
    if (arm === 'control') continue
    const split = Object.fromEntries(keys.map((k) => [k, []]))
    const whole = Object.fromEntries(keys.map((k) => [k, []]))
    let intents = []
    for (const [k, g] of by) {
      const [a, c, seed] = k.split('|')
      if (a !== arm || !pick(c)) continue
      const base = by.get('control|' + c + '|' + seed)?.control
      if (g[0] && g[1]) {
        for (const key of keys) {
          const ds = []
          for (const id of Object.keys(g[0].out)) {
            const [on, off] = g[0].on.includes(id) ? [g[0], g[1]] : [g[1], g[0]]
            ds.push(on.out[id][key] - off.out[id][key])
          }
          split[key].push(mean(ds))
        }
        intents.push(g[0].intents, g[1].intents)
      }
      if (g[2] && base)
        for (const key of keys) whole[key].push(mean(Object.keys(base.out).map((id) => g[2].out[id][key] - base.out[id][key])))
    }
    const show = (o) => keys.map((k) => (o[k].length ? `${k} ${fmt(ci(o[k]), 3)}` : '')).join('  ')
    console.log(`${arm} n=${split.place.length} intents/split heat ${intents.length ? mean(intents).toFixed(1) : '-'}\n   split: ${show(split)}`)
    if (whole.place.length) console.log('   whole-control: ' + show(whole))
  }
}
console.log('ALL')
table(() => true)
if (!process.env.POOLED) for (const c of new Set(rows.map((r) => r.c))) console.log('== ' + c) ?? table((x) => x === c)
