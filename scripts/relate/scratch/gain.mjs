// SCRATCH Q5: firm lane against what v3 does by itself, per shortcut. node gain.mjs
import { readFileSync } from 'node:fs'
import { OUT, mean, ci, fmt } from './lib.mjs'
const hs = ['worth', 'worth3'].flatMap((f) => readFileSync(OUT + f + '.jsonl', 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)).filter((h) => h.riders.some((r) => r.firm && r.natural))
for (const [k, v] of Map.groupBy(hs, (h) => h.c + ' ' + h.i)) {
  const bySeed = (f) => ci(v.map((h) => mean(h.riders.map(f))))
  const s = (f) => fmt(bySeed(f))
  const rs = v.flatMap((h) => h.riders)
  console.log(`${k.padEnd(18)} seeds ${v.length} entry ${(100 * mean(rs.map((r) => +r.natural.in))).toFixed(0)} -> ${(100 * mean(rs.map((r) => +r.firm.in))).toFixed(0)}% | rejoin ${s((r) => r.firm.rejoin - r.natural.rejoin)} finish ${s((r) => r.firm.time - r.natural.time)} place ${s((r) => r.firm.place - r.natural.place)} falls ${s((r) => r.firm.falls - r.natural.falls)}`)
}
