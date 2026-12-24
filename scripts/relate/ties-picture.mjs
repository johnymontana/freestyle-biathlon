// Draws one pursuit of a heat from above (#430, work 3): races the heat again and writes an SVG.
//   node scripts/relate/ties-picture.mjs --out FILE --course ID --seed N --arm NAME [--rules 3] [--level average]
//     [--player shoving] [--pursuit 0] [--list]
// Metres down the course run left to right and metres across it up and down, from 3 s before the pursuit to 3 s
// after it. --list prints the heat's pursuits, by the number --pursuit takes.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { PLAYER, lineKey } from './stand-in-ties.mjs'
import { raceTies } from './ties.mjs'

const { values: v } = parseArgs({
  options: {
    out: { type: 'string' },
    course: { type: 'string' },
    seed: { type: 'string' },
    arm: { type: 'string' },
    rules: { type: 'string', default: '3' },
    level: { type: 'string' },
    player: { type: 'string' },
    pursuit: { type: 'string', default: '0' },
    list: { type: 'boolean' },
  },
})
const [BEFORE, AFTER, NEAR] = [3, 3, 20]

// Where everyone was after each update: { t, at: Map of id to { d, x, line, ski } }.
const ticks = []
let names
const row = await raceTies(
  {
    ...{ course: v.course, seed: Number(v.seed), rules: v.rules, arm: v.arm },
    ...{ level: v.level ?? null, player: v.player ?? null },
  },
  {
    each(heat) {
      names ??= new Map(heat.riders.map((r) => [r.id, r.id === PLAYER ? 'the player' : r.name]))
      const at = heat.riders.map(({ id, race: r }) => [
        id,
        { d: r.d, x: r.lateral, line: lineKey(r), ski: r.phase === 'ski', down: !!r.down },
      ])
      ticks.push({ t: heat.clock, at: new Map(at) })
    },
  },
)
if (v.list) {
  row.pursuits.forEach((p, i) =>
    console.log(
      i,
      `${names.get(p.rider)} after ${names.get(p.target)}, ${p.kind}, ${p.start.t.toFixed(1)} to ${p.end.t.toFixed(1)} s,`,
      `beside ${p.beside.toFixed(2)} s, shoves ${p.shoves.length}, ended: ${p.why}`,
    ),
  )
  process.exit()
}
const hunt = row.pursuits[Number(v.pursuit)]
if (!hunt) throw new Error('the heat has no such pursuit: see --list')

const [from, to] = [hunt.start.t - BEFORE, hunt.end.t + AFTER]
const shown = ticks.filter((k) => k.t >= from && k.t <= to)
const when = (t) => shown.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a))
const target = hunt.target
// Everyone who goes after the same target in this time, this pursuit first.
const pursuers = [
  ...new Set([
    hunt.rider,
    ...row.pursuits
      .filter((p) => p.target === target && p.end.t >= from && p.start.t <= to)
      .map((p) => p.rider),
  ]),
]
const main = [target, ...pursuers]

const [W, LEFT, TOP, HIGH] = [1500, 70, 170, 340]
const ds = shown.flatMap((k) => main.map((id) => k.at.get(id).d))
const [d0, d1] = [Math.min(...ds) - 5, Math.max(...ds) + 5]
const X = (d) => LEFT + ((d - d0) / (d1 - d0)) * (W - LEFT - 30)
const HALF = 10
const Y = (x) => TOP + ((x + HALF) / (2 * HALF)) * HIGH
const n = (x) => Math.round(x * 10) / 10
const clean = (s) => String(s).replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`)
const text = (x, y, s, more = '') => `<text x="${n(x)}" y="${n(y)}" ${more}>${clean(s)}</text>`

// The stretches of a rider's way that pass `keep`, as lines.
function way(id, style, keep = () => true) {
  const parts = [[]]
  for (const k of shown) {
    const p = k.at.get(id)
    if (p.ski && p.d >= d0 && p.d <= d1 && keep(p, k)) parts.at(-1).push(`${n(X(p.d))},${n(Y(p.x))}`)
    else if (parts.at(-1).length) parts.push([])
  }
  return parts
    .filter((p) => p.length > 1)
    .map((p) => `<polyline points="${p.join(' ')}" fill="none" ${style}/>`)
    .join('\n')
}
const near = (p, k) =>
  main.some((id) => Math.abs(k.at.get(id).d - p.d) <= NEAR && k.at.get(id).line === p.line)
const DASH = ['7 4', '2 4', '12 3 2 3']
const lineOf = (id) =>
  id === target
    ? 'stroke="#000" stroke-width="3"'
    : `stroke="#000" stroke-width="2" stroke-dasharray="${DASH[pursuers.indexOf(id) % DASH.length]}"`

const out = []
// The piste, and how far its edges are from the middle.
for (const x of [-HALF, HALF])
  out.push(`<line x1="${LEFT}" x2="${W - 30}" y1="${Y(x)}" y2="${Y(x)}" stroke="#000" stroke-width="1.5"/>`)
for (const x of [-10, -5, 0, 5, 10]) out.push(text(LEFT - 8, Y(x) + 4, x, 'text-anchor="end"'))
out.push(text(LEFT - 8, Y(-10) - 10, 'm across', 'text-anchor="end"'))
for (let d = Math.ceil(d0 / 50) * 50; d <= d1; d += 50) {
  out.push(`<line x1="${n(X(d))}" x2="${n(X(d))}" y1="${Y(HALF)}" y2="${Y(HALF) + 6}" stroke="#000"/>`)
  out.push(text(X(d), Y(HALF) + 20, d + ' m', 'text-anchor="middle"'))
}
for (const id of names.keys())
  if (!main.includes(id)) out.push(way(id, 'stroke="#aaa" stroke-width="1"', near))
for (const id of main) out.push(way(id, lineOf(id)))
// A dot each second, filled for the target, with the time above the target's.
for (let t = Math.ceil(from); t <= to; t++)
  for (const id of main) {
    const p = when(t).at.get(id)
    // Standing at a range, its dots would lie on one another.
    if (t - 1 >= from && p.d - when(t - 1).at.get(id).d < 1) continue
    const [x, y] = [X(p.d), Y(p.x)]
    out.push(
      `<circle cx="${n(x)}" cy="${n(y)}" r="4.5" fill="${id === target ? '#000' : '#fff'}" stroke="#000" stroke-width="1.5"/>`,
    )
    // The other riders' dots are close to the target's, so only its times are written, on the free side.
    if (id === target) {
      const over = when(t).at.get(hunt.rider).x > p.x
      out.push(text(x, y + (over ? -11 : 21), t + ' s', 'text-anchor="middle"'))
    }
  }
// What happened, each with a line down to where it was: the start, beside, the shoves and the end.
const events = [
  { t: hunt.start.t, id: hunt.rider, say: 'start' },
  ...(hunt.met === null ? [] : [{ t: hunt.start.t + hunt.met, id: hunt.rider, say: 'beside' }]),
  ...row.shoves
    .map(([t, a, b]) => [t, ...[a, b].map((s) => (s === PLAYER ? s : 'rider-' + s))])
    .filter(([t, a, b]) => t >= from && t <= to && main.includes(a) && main.includes(b))
    .map(([t, a, b]) => ({ t, id: b, say: `${names.get(a)} shoves ${names.get(b)}` })),
  { t: hunt.end.t, id: hunt.rider, say: `end: ${hunt.why}` },
].sort((a, b) => a.t - b.t)
events.forEach((e, i) => {
  const p = when(e.t).at.get(e.id)
  const y = TOP - 22 - 17 * (i % 4)
  const last = X(p.d) > W - 330
  out.push(
    `<line x1="${n(X(p.d))}" x2="${n(X(p.d))}" y1="${y + 3}" y2="${n(Y(p.x))}" stroke="#000" stroke-width="0.8" stroke-dasharray="1 2"/>`,
    text(X(p.d) + (last ? -4 : 4), y, `${e.t.toFixed(1)} s ${e.say}`, last ? 'text-anchor="end"' : ''),
  )
})
const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim()
const player = v.level ? `${v.level} player${v.player ? ' who shoves' : ''}` : 'no player'
const title = `${names.get(hunt.rider)} goes after ${names.get(target)}: ${hunt.beside.toFixed(1)} s beside, ${hunt.shoves.length} shoves`
const foot = `${v.course}, seed ${v.seed}, rules ${v.rules}, ${player}. ${v.arm}. Commit ${commit}.`
out.push(text(LEFT, 30, title, 'font-size="20" font-weight="bold"'), text(LEFT, 52, foot))
main.forEach((id, i) => {
  const x = LEFT + i * 260
  out.push(
    `<line x1="${x}" x2="${x + 40}" y1="${Y(HALF) + 48}" y2="${Y(HALF) + 48}" ${lineOf(id)}/>`,
    `<circle cx="${x + 20}" cy="${Y(HALF) + 48}" r="4.5" fill="${i ? '#fff' : '#000'}" stroke="#000" stroke-width="1.5"/>`,
    text(x + 48, Y(HALF) + 52, names.get(id) + (i ? '' : ', the target')),
  )
})
out.push(
  `<line x1="${LEFT + main.length * 260}" x2="${LEFT + main.length * 260 + 40}" y1="${Y(HALF) + 48}" y2="${Y(HALF) + 48}" stroke="#aaa"/>`,
  text(LEFT + main.length * 260 + 48, Y(HALF) + 52, 'other riders within 20 m'),
)
const H = Y(HALF) + 70
writeFileSync(
  v.out,
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="sans-serif" font-size="13">\n<title>${clean(title)}</title>\n<rect width="${W}" height="${H}" fill="#fff"/>\n${out.filter(Boolean).join('\n')}\n</svg>\n`,
)
process.exit()
