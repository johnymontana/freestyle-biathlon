// SCRATCH: pools the scored outcomes of a recording into one payoff table. node table.mjs <mode> <rules> <block> <name>
import { readFileSync, writeFileSync } from 'node:fs'
import { OUT } from './lib.mjs'
const [mode, rules, block, name] = process.argv.slice(2)
const rows = new Map()
for (const line of readFileSync(`${OUT}${mode}-r${rules}-${block}.jsonl`, 'utf8').trim().split('\n'))
  for (const s of JSON.parse(line).scored) {
    if (!s[2]) continue
    const k = [s[3], s[4], s[2]].join('|')
    const p = rows.get(k) ?? rows.set(k, { n: 0, mean: 0, past: true }).get(k)
    p.mean = (p.mean * p.n + s[5]) / ++p.n
  }
writeFileSync(OUT + name + '.json', JSON.stringify([...rows]))
console.log(name, rows.size, 'rows, median n', [...rows.values()].map((r) => r.n).sort((a, b) => a - b)[rows.size >> 1])
