// SCRATCH: the hooks are inert when off, and what one heat of each new arm looks like.
import { race } from './lib.mjs'
for (const [c, a] of process.argv.slice(2).map((x) => x.split('/'))) {
  const x = await race(c, '3', 1, a)
  console.log(c, a.padEnd(18), x.falls.length, 'tree', x.falls.filter((f) => f.cause === 'tree').length, 'short', x.riders.reduce((s, r) => s + r.short, 0), x.riders.map((r) => r.time.toFixed(3) + (r.know ? '*' : '')).join(' '))
}
