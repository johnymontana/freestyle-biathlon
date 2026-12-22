// SCRATCH Q7
import { readFileSync } from 'node:fs'
import { OUT, ci, fmt, mean } from './lib.mjs'
const rows = readFileSync(OUT + 'sweep.jsonl', 'utf8').trim().split('\n').map(JSON.parse)
for (const [c, hs] of Map.groupBy(rows, (r) => r.c + ' ' + r.i)) {
  const nat = hs.flatMap((h) => Object.values(h.base))
  console.log(`## ${c} seeds ${new Set(hs.map((h) => h.seed)).size}: natural entry ${(100 * mean(nat.map((o) => o.in))).toFixed(0)}% landed ${mean(nat.filter((o) => o.landed != null).map((o) => o.landed)).toFixed(1)} m before; falls near fork and in it ${mean(nat.map((o) => o.through)).toFixed(3)}`)
  for (const arm of new Set(hs.flatMap((h) => Object.keys(h.arms)))) {
    const use = hs.filter((h) => h.arms[arm])
    const all = use.flatMap((h) => Object.values(h.arms[arm]))
    const diff = (k) => fmt(ci(use.map((h) => mean(Object.entries(h.arms[arm]).map(([id, o]) => o[k] - h.base[id][k])))))
    console.log(`${arm.padEnd(13)} n=${all.length} entry ${(100 * mean(all.map((o) => o.in))).toFixed(0)}% off at entrance ${mean(all.map((o) => o.off)).toFixed(1)} | minus natural: falls near+in ${diff('through')} falls race ${diff('falls')} gates before ${diff('gate')} gates race ${diff('gates')} rejoin ${diff('rejoin')} finish ${diff('time')} place ${diff('place')}`)
  }
}
