// SCRATCH: where a mind heat's engine time goes.
import { race, ARMS } from './lib.mjs'
const t = performance.now()
const x = await race('rising-wolf', '3', 1, process.argv[2] ?? 'full', { probe: true })
console.log(Math.round(performance.now() - t), x.falls.length, x.riders.map((q) => q.time.toFixed(3)).join(' '))
for (const [k, v] of Object.entries(x.calls ?? {}).map(([k, v]) => [k, v.length, v.reduce((a, b) => a + b, 0)]).sort((a, b) => b[2] - a[2]).map((q) => [q[0], q.slice(1)])) console.log(k, v[0], Math.round(v[1]) + ' ms')
