// SCRATCH Q6: the most any go-or-stay verdict could add to sending everyone: a perfect judge that knows each
// rider's own saving at the rejoin beforehand, and one that knows only each rider's average. node oracle.mjs
import { readFileSync } from 'node:fs'
import { OUT, mean } from './lib.mjs'
const hs = ['worth', 'worth3'].flatMap((f) => readFileSync(OUT + f + '.jsonl', 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse))
const rows = hs.flatMap((h) => h.riders.filter((r) => r.firm).map((r) => ({ k: h.c + ' ' + h.i, id: r.id, got: r.piste.rejoin - r.firm.rejoin })))
const half = (g) => mean([...Map.groupBy(g, (r) => r.id).values()].map((v) => Math.max(0, mean(v.map((r) => r.got))) * v.length)) / (g.length / new Set(g.map((r) => r.id)).size)
for (const [k, g] of [...Map.groupBy(rows, (r) => r.k), ['all', rows]]) {
  const all = mean(g.map((r) => r.got))
  const perfect = mean(g.map((r) => Math.max(0, r.got)))
  console.log(`${k.padEnd(18)} n=${g.length} everyone goes ${all.toFixed(2)} s, perfect hindsight +${(perfect - all).toFixed(2)} s${k === 'all' ? '' : `, by each rider's average +${(half(g) - all).toFixed(2)} s`}; riders who lost by going ${(100 * mean(g.map((r) => +(r.got < 0)))).toFixed(0)}%, by ${mean([0, ...g.filter((r) => r.got < 0).map((r) => -r.got)].slice(g.some((r) => r.got < 0) ? 1 : 0)).toFixed(2)} s`)
}
