// Reads the rows of ./ties.mjs and prints what each arm changed, on minus off on the same seeds.
//   node scripts/relate/ties-report.mjs FILE... --arm NAME [--off none] [--measures falls,pairs] [--cells] [--fps 30]
//   node scripts/relate/ties-report.mjs FILE... --control     the heats without ties, by course and rules
//   node scripts/relate/ties-report.mjs FILE... --ground      how often a tie could act
// An interval is the 95% t interval of a paired difference over seeds. Pooled over courses and rules,
// every heat with the same seed is one cluster: its mean over the cells is one value.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { cast } from '../../src/rivals/personas.js'
import { MARKS, judge } from './marks.mjs'
import { estimate } from './split-field.mjs'
import { PLAYER, mates, rivals, shams } from './stand-in-ties.mjs'

const personas = new Map(cast.map((persona) => [persona.id, { id: persona.id, persona }]))
const rider = (id) => personas.get(id) ?? { id, persona: null }
const sum = (xs) => xs.reduce((s, x) => s + x, 0)
const mean = (xs) => (xs.length ? sum(xs) / xs.length : null)
const values = (o) => Object.values(o)

const three = (id) => rider(id).persona?.stance === 'rival'
// Kinds of pair, each a test of who did it and to whom.
const KINDS = {
  mates: (a, b) => mates(rider(a), rider(b)),
  rivals: (a, b) => rivals(rider(a), rider(b)),
  sham: (a, b) => shams(rider(a), rider(b)),
  you: (a, b) => b === PLAYER && three(a),
  youByOthers: (a, b) => b === PLAYER && !three(a),
}
const DONE = ['shoves', 'knockdowns', 'block', 'front', 'tow', 'bumps', 'passed']

// Every measure of a row, flat.
export function measures(row) {
  const falls = (where, cause) =>
    sum(where.map((w) => (cause ? (row.falls[w][cause] ?? 0) : sum(values(row.falls[w])))))
  const both = ['piste', 'fork']
  const out = {
    falls: falls(both),
    'falls.piste': falls(['piste']),
    'falls.fork': falls(['fork']),
    'falls.knockdown': falls(both, 'knockdown'),
    'falls.balance.piste': falls(['piste'], 'balance'),
    'falls.balance.fork': falls(['fork'], 'balance'),
    'falls.tree': falls(both, 'tree'),
    overtakesPerKm: row.overtakes / row.km,
    finish: mean(row.riders.map((r) => r.time)),
  }
  const pairs = Object.entries(row.pairs).map(([key, did]) => [...key.split('>'), did])
  for (const what of DONE) {
    out[what] = sum(pairs.map(([, , did]) => did[what] ?? 0))
    for (const [kind, is] of Object.entries(KINDS))
      out[`${what}.${kind}`] = sum(
        pairs.map(([a, b, did]) => (is(a, b) || (what === 'bumps' && is(b, a)) ? (did[what] ?? 0) : 0)),
      )
  }
  for (const [who, did] of Object.entries(row.target ?? {}))
    for (const what of ['shoves', 'knockdowns', 'tow', 'passed'])
      out[`target.${what}.${who}`] = did[what] ?? 0
  // Riders with a crew-mate in the heat who would shove, or else block, them: those a truce spares.
  for (const [name, least] of [
    ['unshoved', 0.5],
    ['unblocked', 0.41],
  ]) {
    const spared = row.riders.filter((r) =>
      row.riders.some((o) => mates(rider(o.id), rider(r.id)) && rider(o.id).persona.aggression >= least),
    )
    for (const key of ['time', 'position', 'falls']) out[`${name}.${key}`] = mean(spared.map((r) => r[key]))
  }
  const you = row.riders.find((r) => r.id === PLAYER)
  if (you) {
    out['you.falls'] = you.falls
    out['you.time'] = you.time
    out['you.place'] = you.position
    out['three.time'] = mean(row.riders.filter((r) => three(r.id)).map((r) => r.time))
    out['three.place'] = mean(row.riders.filter((r) => three(r.id)).map((r) => r.position))
    out['three.falls'] = sum(row.riders.filter((r) => three(r.id)).map((r) => r.falls))
  }
  return out
}

export const readRows = (files) =>
  files.flatMap((file) =>
    readFileSync(file, 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line)),
  )

const cellOf = (r) => [r.course, r.rules, r.fps].join(' ')

// The heats of an arm beside those without it, by cell and seed. Seeds that only one side has are out.
export function paired(rows, arm, off = 'none', { offBase, base } = {}) {
  const pick = (name, at) => rows.filter((r) => r.arm === name && r.swap === null && (!at || r.base === at))
  // The control has no pacing: it stands beside every one of the minds.
  const loose = offBase === 'control' && base === 'mind'
  const key = (r) => (loose ? [r.course, r.rules].join(' ') : cellOf(r)) + ' ' + r.seed
  const before = new Map(pick(off, offBase).map((r) => [key(r), measures(r)]))
  const cells = new Map()
  for (const r of pick(arm, base)) {
    const was = before.get(key(r))
    if (!was) continue
    const cell = cells.get(cellOf(r)) ?? cells.set(cellOf(r), []).get(cellOf(r))
    cell.push({ seed: r.seed, on: measures(r), off: was })
  }
  for (const pairs of cells.values()) pairs.sort((a, b) => a.seed - b.seed)
  return cells
}

// One value a seed: the mean over its cells of the difference, so heats that share a seed are not counted
// as if they were independent.
export function pooled(cells, measure) {
  const seeds = new Map()
  for (const pairs of cells.values())
    for (const { seed, on, off } of pairs)
      if (on[measure] !== null && off[measure] !== null && on[measure] !== undefined)
        (seeds.get(seed) ?? seeds.set(seed, []).get(seed)).push(on[measure] - off[measure])
  const all = [...cells.values()].flat()
  return {
    on: mean(all.map((p) => p.on[measure]).filter((v) => v != null)),
    off: mean(all.map((p) => p.off[measure]).filter((v) => v != null)),
    ...estimate([...seeds.values()].map(mean)),
  }
}

// Those who gave a tow and those who got one, each against itself in the heat without ties.
function showTows(rows, arm) {
  const before = new Map(rows.filter((r) => r.arm === 'none').map((r) => [cellOf(r) + r.seed, r]))
  const with_ = rows.filter((r) => r.arm === arm && r.swap === null && before.has(cellOf(r) + r.seed))
  const tows = with_.flatMap((r) => r.tows)
  console.log(
    `\ntows a heat ${f(tows.length / with_.length, 2)}, ` +
      ['came', 'time', 'lost']
        .map((why) => `${why} ${f(tows.filter((t) => t.why === why).length / with_.length, 2)}`)
        .join(', '),
  )
  for (const side of ['rider', 'mate'])
    for (const key of ['time', 'position', 'falls']) {
      const seeds = {}
      for (const r of with_)
        for (const id of new Set(r.tows.map((t) => t[side]))) {
          const at = (row) => row.riders.find((o) => o.id === id)[key]
          ;(seeds[r.seed] ??= []).push(at(r) - at(before.get(cellOf(r) + r.seed)))
        }
      const e = estimate(values(seeds).map(mean))
      if (e)
        console.log(
          `${side === 'rider' ? 'the one ahead' : 'the mate'}, ${key}: ${f(e.mean)} ${span(e.interval)}`,
        )
    }
}

// The ratio to the other side of each mark over all cells: the heats of a seed are added up first.
function pooledMark(mark, cells) {
  const seeds = new Map()
  for (const pairs of cells.values())
    for (const { seed, on, off } of pairs) {
      const s = seeds.get(seed) ?? seeds.set(seed, [0, 0]).get(seed)
      s[0] += off[mark.row]
      s[1] += on[mark.row]
    }
  const all = [...seeds.values()]
  return judge(mark, ...[0, 1].map((k) => all.map((s) => s[k] / cells.size)))
}

const f = (x, n = 3) => (x == null ? 'n/a' : x.toFixed(n))
const span = (i, n) => (i ? `[${f(i[0], n)}, ${f(i[1], n)}]` : '')
const table = (head, body) =>
  [head, head.map(() => '---'), ...body].map((row) => '| ' + row.join(' | ') + ' |').join('\n')

function showArm(rows, { arm, off, cells: each, measures: wanted, base, offBase }) {
  const cells = paired(rows, arm, off, { base, offBase })
  const heats = [...cells.values()].reduce((n, c) => n + c.length, 0)
  console.log(`\n## ${arm} against ${off}: ${cells.size} cells, ${heats} pairs of heats\n`)
  if (!heats) return
  const names = Object.keys([...cells.values()][0][0].on)
  const list = wanted ? names.filter((n) => wanted.split(',').some((w) => n.startsWith(w))) : names
  const signs = (m) => {
    const ds = [...cells.values()].map((pairs) => mean(pairs.map((p) => p.on[m] - p.off[m])))
    return `${ds.filter((d) => d > 0).length} up, ${ds.filter((d) => d < 0).length} down`
  }
  const body = list.flatMap((m) => {
    const p = pooled(cells, m)
    return p.on || p.off ? [[m, f(p.off), f(p.on), f(p.mean), span(p.interval), signs(m)]] : []
  })
  console.log(table(['a heat', 'off', 'on', 'on - off', '95%', 'cells'], body))
  for (const mark of MARKS) {
    const judged = [...cells].map(([name, pairs]) => {
      const [was, now] = ['off', 'on'].map((side) => pairs.map((p) => p[side][mark.row]))
      return { name, ...judge(mark, was, now) }
    })
    const all = pooledMark(mark, cells)
    const worst = judged.toSorted((a, b) => (mark.most ? b.ratio - a.ratio : a.ratio - b.ratio))
    const show = (c) => `${c.name} ${f(c.ratio)} ${span(c.interval)}`
    console.log(`\n${mark.title}: pooled ${f(all.ratio)} ${span(all.interval)}${all.pass ? '' : ' OUTSIDE'}`)
    console.log('worst: ' + show(worst[0]))
    console.log(
      'outside: ' +
        (judged
          .filter((c) => !c.pass)
          .map(show)
          .join('; ') || 'none'),
    )
    if (each) console.log(judged.map(show).join('\n'))
  }
  if (rows.some((r) => r.arm === arm && r.tows.length)) showTows(rows, arm)
  const did = {}
  for (const r of rows)
    if (r.arm === arm && (!base || r.base === base))
      for (const [name, c] of Object.entries(r.changed)) (did[name] ??= []).push(c)
  const count = Object.entries(did).map(
    ([name, cs]) =>
      `${name} ${f(sum(cs.map((c) => c.decisions)) / heats, 2)} in ${f(sum(cs.map((c) => c.episodes)) / heats, 2)} episodes`,
  )
  console.log('\nchoices changed a heat (no evidence of an effect): ' + count.join('; '))
}

function showControl(rows) {
  const cells = Map.groupBy(
    rows.filter((r) => r.arm === 'none'),
    cellOf,
  )
  const body = [...cells].map(([name, heats]) => {
    const all = heats.map(measures)
    const m = (key) => mean(all.map((h) => h[key]))
    const t = (key) => sum(all.map((h) => h[key]))
    const causes = `${t('falls.knockdown')} / ${t('falls.balance.piste') + t('falls.balance.fork')} / ${t('falls.tree')}`
    return [name, heats.length, f(m('falls'), 2), f(m('overtakesPerKm'), 2), f(m('shoves'), 2), causes]
  })
  const head = ['cell', 'heats', 'falls', 'overtakes a km', 'shoves', 'knockdown / balance / tree']
  console.log(table(head, body))
}

function showGround(rows) {
  const heats = rows.filter((r) => r.ground)
  const n = heats.length
  const kinds = {}
  for (const { ground } of heats)
    for (const [name, k] of Object.entries(ground.kinds)) {
      const to = (kinds[name] ??= { pairs: 0, near: 0, tow: 0, reach: 0, chances: {}, events: {} })
      for (const key of ['pairs', 'near', 'tow', 'reach']) to[key] += k[key]
      for (const [e, v] of Object.entries(k.events)) to.events[e] = (to.events[e] ?? 0) + v
      for (const [what, c] of Object.entries(k.chances)) {
        const at = (to.chances[what] ??= { decisions: 0, episodes: 0, tactics: {} })
        at.decisions += c.decisions
        at.episodes += c.episodes
        for (const [t, v] of Object.entries(c.tactics)) at.tactics[t] = (at.tactics[t] ?? 0) + v
      }
    }
  const chances = ['shove', 'block', 'pass', 'tow']
  const events = ['shoves', 'knockdowns', 'bumps', 'passes']
  const row = ([name, k]) => {
    const per = (v) => f((v ?? 0) / k.pairs, 2)
    return [
      name,
      f(k.pairs / n, 2),
      ...[k.near, k.tow, k.reach].map(per),
      ...chances.map(
        (c) => f((k.chances[c]?.episodes ?? 0) / n, 2) + ' (' + per(k.chances[c]?.episodes) + ')',
      ),
      ...events.map((e) => f((k.events[e] ?? 0) / n, 2) + ' (' + per(k.events[e]) + ')'),
    ]
  }
  console.log(`\n${n} heats. Seconds for each pair; the rest a heat, and in brackets for each pair.\n`)
  const seconds = ['20 m, s', 'tow, s', 'reach, s']
  console.log(
    table(
      ['pair', 'pairs', ...seconds, ...chances.map((c) => c + ' chances'), ...events],
      Object.entries(kinds).map(row),
    ),
  )
  console.log('\nWhat the control did at each chance, share of decisions:')
  for (const [name, k] of Object.entries(kinds))
    for (const [what, c] of Object.entries(k.chances)) {
      const top = Object.entries(c.tactics).sort((a, b) => b[1] - a[1])
      const list = top.slice(0, 5).map(([t, v]) => `${t} ${f((100 * v) / c.decisions, 0)}%`)
      console.log(`${name} ${what}: ${list.join(', ')}`)
    }
  const arms = {}
  for (const { ground, course } of heats)
    for (const [name, by] of Object.entries(ground.changed)) {
      const a = (arms[name] ??= { decisions: 0, episodes: 0, courses: {} })
      for (const c of values(by)) {
        a.decisions += c.decisions
        a.episodes += c.episodes
        a.courses[course] = (a.courses[course] ?? 0) + c.episodes
      }
    }
  const each = new Map()
  for (const r of heats) each.set(r.course, (each.get(r.course) ?? 0) + 1)
  const changed = Object.entries(arms).map(([name, a]) => {
    const by = [...each].map(([c, k]) => [c, (a.courses[c] ?? 0) / k]).sort((p, q) => q[1] - p[1])
    const [most, least] = [by[0], by.at(-1)].map(([c, v]) => c + ' ' + f(v, 2))
    return [name, f(a.decisions / n, 2), f(a.episodes / n, 2), most, least]
  })
  console.log('\n' + table(['arm would change', 'choices', 'episodes', 'most', 'least'], changed))
}

// A split field: the riders with the arm less those without, a rider's mean, averaged over the swap.
function showSplit(rows, arm) {
  const heats = rows.filter((r) => r.arm === arm && r.swap !== null)
  const pairs = Map.groupBy(heats, (r) => cellOf(r) + ' ' + r.seed)
  const seeds = {}
  for (const two of pairs.values()) {
    if (two.length !== 2) continue
    for (const key of ['position', 'time', 'falls', 'made', 'suffered', 'passes']) {
      const gap = mean(
        two.map(({ riders, on }) => {
          const half = (is) => mean(riders.filter((r) => on.includes(r.id) === is).map((r) => r[key]))
          return half(true) - half(false)
        }),
      )
      ;((seeds[key] ??= {})[two[0].seed] ??= []).push(gap)
    }
  }
  console.log(`\n## ${arm}, split field: ${pairs.size} pairs of heats\n`)
  const body = Object.entries(seeds).map(([key, by]) => {
    const e = estimate(values(by).map(mean))
    return [key, f(e.mean), span(e.interval)]
  })
  console.log(table(['a rider', 'on - off', '95%'], body))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values: v, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      arm: { type: 'string', multiple: true },
      off: { type: 'string', default: 'none' },
      base: { type: 'string' },
      fps: { type: 'string' },
      'off-base': { type: 'string' },
      measures: { type: 'string' },
      cells: { type: 'boolean' },
      control: { type: 'boolean' },
      ground: { type: 'boolean' },
      split: { type: 'boolean' },
    },
  })
  // The control has no pacing, so its rows stand at any.
  const rows = readRows(positionals).filter((r) => !v.fps || r.base === 'control' || r.fps === v.fps)
  if (v.control) showControl(rows)
  if (v.ground) showGround(rows)
  for (const arm of v.arm ?? [])
    if (v.split) showSplit(rows, arm)
    else showArm(rows, { ...v, arm, offBase: v['off-base'] ?? v.base })
}
