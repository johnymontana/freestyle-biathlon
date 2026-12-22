// SCRATCH: where early riders are on the approach, and what else steers them. node approach.mjs <course> <seeds> [firm]
import { race, courseOf, halfOf } from './lib.mjs'
import { tactics, rangeTactics } from '../../../src/rivals/tactics.js'
import { forksOf } from './forklib.mjs'
const [c, n, firm] = process.argv.slice(2)
const course = courseOf(c), g = forksOf(course)[0]
const marks = [175, 160, 145, 130, 120, 110, 60, 20, 12, 6, 1]
const rows = []
for (let seed = 1; seed <= +n; seed++) {
  const at = new Map()
  let items
  const { heat } = race(course, seed, '3', {
    wrap(brains) {
      const on = halfOf([...brains.keys()], seed, 0)
      for (const [id, b] of brains) {
        if (!on.has(id)) continue
        const inside = (r) => !r.line && r.course.glades[r.next] === g && g.enter > r.d && g.enter - r.d < 175
        b.lane = (r) => (inside(r.race) ? g.side * 6.5 : null)
        if (firm) b.inputs = (r, v, h, ch) => (ch && inside(r.race) ? { name: ch, inputs: { ...(tactics[ch] ?? rangeTactics[ch])(v), aim: { at: g.side * 6.5 } } } : null)
        at.set(id, { x: {}, air: {}, tac: {} })
      }
    },
    each(h) {
      for (const r of h.riders) {
        const o = at.get(r.id)
        if (!o || r.race.line || r.race.d > g.enter) { if (o && o.in == null && r.race.d > g.enter) o.in = r.race.line === g ? 1 : 0; continue }
        items ??= r.race.items.filter((i) => !i.line && i.d > g.enter - 200 && i.d < g.enter + 20 && ['gate', 'jump'].includes(i.kind)).map((i) => `${i.kind}@${(g.enter - i.d).toFixed(0)} x${(i.x * g.side).toFixed(1)} w${i.width}`)
        for (const m of marks) if (o.x[m] == null && g.enter - r.race.d <= m) { o.x[m] = r.race.x * g.side; o.air[m] = r.race.air ? 1 : 0; o.tac[m] = r.tactic; o.v = r.race.speed }
      }
    },
  })
  if (seed === 1) console.log(c, 'items toward the fork', items.join(' | '))
  rows.push(...at.values())
}
const show = (rs, l) => rs.length && console.log(l.padEnd(9), rs.length, marks.map((m) => { const v = rs.map((r) => r.x[m]).filter((x) => x != null); return v.length ? `${m}:${(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1)}${rs.filter((r) => r.air[m]).length * 2 > rs.length ? 'air' : ''}` : m + ':-' }).join(' '))
show(rows.filter((r) => r.in), 'entered'); show(rows.filter((r) => !r.in), 'missed')
for (const m of [145, 120]) console.log('tactics at', m, JSON.stringify(Object.fromEntries(Object.entries(Object.groupBy(rows, (r) => r.tac[m])).map(([k, v]) => [k, v.length + ' in ' + v.filter((r) => r.in).length]))))
