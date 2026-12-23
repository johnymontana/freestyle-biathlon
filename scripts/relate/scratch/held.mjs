// SCRATCH Q1: how much evidence a rider holds against an opponent at the end of a heat. node held.mjs <mode-rules-block ...>
import { readFileSync } from 'node:fs'
import { OUT, mean } from './lib.mjs'
for (const f of process.argv.slice(2)) {
  const hs = readFileSync(`${OUT}${f}.jsonl`, 'utf8').trim().split('\n').map(JSON.parse)
  const riders = hs.flatMap((h) => h.held.map((m) => m.rows.filter(([k]) => !/\|(null|)$/.test(k))))
  const n = (k) => mean(riders.map((r) => r.filter((x) => x[1] >= k).length)).toFixed(2)
  // Two tactics tried on one opponent in one context is the least that lets a rider compare.
  const pairs = mean(riders.map((r) => [...Map.groupBy(r, ([k]) => k.split('|')[0] + k.split('|')[2]).values()].filter((g) => g.length > 1).length)).toFixed(2)
  const out = hs.flatMap((h) => Object.values(h.out))
  console.log(`${f} riders ${riders.length} rows ${n(1)} with 2+ outcomes ${n(2)} with 3+ ${n(3)}; opponent-contexts with two tactics tried ${pairs}; per rider: shoves ${mean(out.map((o) => o.shoves)).toFixed(2)} falls ${mean(out.map((o) => o.falls)).toFixed(2)} passes ${mean(out.map((o) => o.made)).toFixed(2)}`)
}
