// The tables of the news arms (./news.mjs), as Markdown, from the heats compare.mjs saved.
//   node scripts/relate/news-report.mjs DIR... [--arms news-all,news-mixed] [--summary]
// Each DIR holds cells, or is one: a folder with the report.json and baseline.json of one command. Cells
// of one course, ruleset and pacing are read together, seed by seed. Differences are paired by seed, with
// the 95% t interval of ./split-field.mjs. Pooled means the two rulesets of a seed averaged first.
// A heat with no strike on the piste has nothing to tell, so a rule that was not raced on such a seed
// stands in the tables with the heat of news-sight. The tables count these.
// --summary leaves out all but the pooled tables. This is information: the exit code is 0 whatever the
// figures are.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { RULES } from './news.mjs'
import { SPLIT_MEASURES, estimate, splitDifference, student95 } from './split-field.mjs'

export const REFERENCE = 'news-sight'
// The trunks of Rising Wolf that carry nearly all repeats (#430), and the one behind a fork's exit.
const TRUNKS = { 'rising-wolf': [1129, 1382, 1654, 1669] }
const MARKS = { falls: 1.05, overtakes: 0.95 }

const MEASURES = [
  ['falls', (h) => h.falls],
  ['falls but repeats in shortcuts', (h) => h.falls - h.news.shortcutRepeats],
  ['tree falls', (h) => h.treeFalls],
  ['repeat tree falls', (h) => h.repeatTreeFalls],
  ['overtakes per km', (h) => h.overtakesPerKm],
  ['mean finish s', (h) => h.finishTime],
  ['winning finish s', (h) => h.winnerTime],
]
const falls = MEASURES[0][1]
const mean = (xs) => xs.reduce((n, x) => n + x, 0) / xs.length

// The mean over seeds of arm minus other, for one or more cells raced on the same seeds: their differences
// are averaged for each seed first. Seeds that some cell lacks are left out.
export function effectOf(cells, arm, other, measure, only = () => true) {
  const gaps = cells.map(
    (rows) =>
      new Map(
        rows.filter((r) => r[arm] && r[other]).map((r) => [r.seed, measure(r[arm]) - measure(r[other])]),
      ),
  )
  const seeds = [...(gaps[0]?.keys() ?? [])].filter((s) => only(s) && gaps.every((g) => g.has(s)))
  return estimate(seeds.map((s) => mean(gaps.map((g) => g.get(s)))))
}

// Arm over control, with the interval of a ratio of paired means.
export function ratioOf(rows, arm, control, measure) {
  const pairs = rows.filter((r) => r[arm] && r[control]).map((r) => [measure(r[arm]), measure(r[control])])
  const under = pairs.length && mean(pairs.map(([, c]) => c))
  if (pairs.length < 2 || !under) return null
  const ratio = mean(pairs.map(([a]) => a)) / under
  const { error } = estimate(pairs.map(([a, c]) => a - ratio * c))
  const reach = (student95(pairs.length - 1) * error) / under
  return { mean: ratio, interval: [ratio - reach, ratio + reach], seeds: pairs.length }
}

export function readCells(dirs) {
  const cells = new Map()
  const folders = dirs.flatMap((dir) =>
    existsSync(join(dir, 'baseline.json'))
      ? [dir]
      : readdirSync(dir)
          .map((name) => join(dir, name))
          .filter((d) => existsSync(join(d, 'baseline.json')))
          .sort(),
  )
  for (const dir of folders) {
    const read = (name) => JSON.parse(readFileSync(join(dir, name), 'utf8'))
    const { settings, report } = read('report.json')
    const { baseline } = read('baseline.json')
    report.forEach(({ course }, i) => {
      const key = [course, settings.fps, settings.rules].join(' ')
      if (!cells.has(key))
        cells.set(key, { course, fps: settings.fps, rules: settings.rules, rows: new Map(), filled: {} })
      const { rows } = cells.get(key)
      for (const { seed, ...arms } of baseline[i]) {
        const row = rows.get(seed) ?? rows.set(seed, { seed }).get(seed)
        for (const [name, heat] of Object.entries(arms)) {
          if (row[name] && (row[name].falls !== heat.falls || row[name].finishTime !== heat.finishTime))
            throw new Error(`${dir}: ${name} on seed ${seed} raced another heat before`)
          row[name] = heat
        }
      }
    })
  }
  for (const cell of cells.values()) {
    cell.rows = [...cell.rows.values()].sort((a, b) => a.seed - b.seed)
    cell.arms = [...new Set(cell.rows.flatMap((r) => Object.keys(r)))].filter((n) => n.startsWith('news-'))
    for (const name of cell.arms)
      for (const row of cell.rows)
        if (!row[name] && row[REFERENCE]?.news.strikes === 0 && !/-deaf/.test(name)) {
          row[name] = row[REFERENCE]
          cell.filled[name] = (cell.filled[name] ?? 0) + 1
        }
  }
  return [...cells.values()]
}

const num = (v, places = 2) => (v === null || v === undefined || Number.isNaN(v) ? '-' : v.toFixed(places))
const signed = (v, places) => (v > 0 ? '+' : '') + num(v, places)
const show = (e, places = 2) =>
  !e
    ? '-'
    : signed(e.mean, places) + (e.interval ? ` [${e.interval.map((v) => signed(v, places)).join(', ')}]` : '')
const showRatio = (e) => (!e ? '-' : `${num(e.mean, 3)} [${e.interval.map((v) => num(v, 3)).join(', ')}]`)
const table = (head, body) =>
  [head, head.map(() => '---'), ...body].map((cells) => `| ${cells.join(' | ')} |`).join('\n') + '\n'

// What became of passages at trunks the rider never saw struck, and what telling cost, over heats.
export function counts(heats) {
  const passages = heats.flatMap((h) => h.news.passages)
  const per = (n) => n / heats.length
  const costs = heats.map((h) => h.news.costs)
  const sum = (read) => costs.reduce((n, c) => n + read(c), 0)
  const turns = heats.reduce((n, h) => n + h.turns, 0)
  const chains = {}
  for (const c of costs) for (const [k, n] of Object.entries(c.chains)) chains[k] = (chains[k] ?? 0) + n
  const kept = Object.values(chains).reduce((n, k) => n + k, 0)
  const most = (key) => Math.max(...costs.map((c) => c.most[key]))
  const share = (n, all) => (all ? n / all : null)
  const told = passages.filter((p) => p.told)
  return {
    passages: per(passages.length),
    told: per(told.length),
    inTime: per(passages.filter((p) => p.notice >= 60).length),
    late: per(passages.filter((p) => p.notice !== null && p.notice < 60).length),
    round: per(passages.filter((p) => p.round).length),
    struck: share(passages.filter((p) => p.struck).length, passages.length),
    fell: share(passages.filter((p) => p.fell).length, passages.length),
    struckTold: share(told.filter((p) => p.struck).length, told.length),
    roundLong: share(
      passages.filter((p) => p.round && p.chain?.length > 2).length,
      passages.filter((p) => p.round).length,
    ),
    rows: per(sum((c) => c.rows)),
    links: per(sum((c) => c.links)),
    delivered: per(sum((c) => c.delivered)),
    wasted: share(
      sum((c) => c.wasted),
      sum((c) => c.delivered),
    ),
    rowsATurn: sum((c) => c.rows) / turns,
    linksATurn: sum((c) => c.links) / turns,
    readATurn: sum((c) => c.delivered) / turns,
    publishing: sum((c) => c.turns) / turns,
    most: ['rows', 'links', 'delivered'].map(most),
    chains: Object.entries(chains)
      .map(([k, n]) => `${k}: ${Math.round((100 * n) / kept)}%`)
      .join(', '),
    // Turns read or written after the tick they began on: the rules would then have used later places.
    late0: sum((c) => c.lateStarts + c.lateRecords),
  }
}

const CONTRASTS = [
  ['news-mixed', 'news-near80', 'what feelings change'],
  ['news-mixed-pass', 'news-near80-pass', 'what feelings change'],
  ['news-open', 'news-all', 'what feelings change'],
  ['news-friends-pass', 'news-friends', 'passing on once'],
  ['news-near80-pass', 'news-near80', 'passing on once'],
  ['news-open-pass', 'news-open', 'passing on once'],
  ['news-mixed-pass', 'news-mixed', 'passing on once'],
  ['news-friends-chain', 'news-friends-pass', 'passing on further'],
  ['news-mixed-chain', 'news-mixed-pass', 'passing on further'],
  ['news-all', 'news-now', 'what the delay and one turn cost'],
]

function report(cells, { arms, summary }) {
  const out = []
  const say = (...lines) => out.push(...lines, '')
  const effect = (view, ...rest) =>
    effectOf(
      view.map((c) => c.rows),
      ...rest,
    )
  const order = Object.keys(RULES)
  const rank = (name) => {
    const base = order.findLast((r) => name === r || name.startsWith(r + '-')) ?? name
    return order.indexOf(base) * 1000 + name.length
  }
  const groups = Object.values(Object.groupBy(cells, (c) => c.course + ' ' + c.fps))
  for (const group of groups) {
    group.sort((a, b) => a.rules - b.rules)
    const [{ course, fps }] = group
    const names = [...new Set(group.flatMap((c) => c.arms))]
      .filter((n) => n !== REFERENCE && (!arms || arms.includes(n)))
      .sort((a, b) => rank(a) - rank(b))
    const whole = names.filter((n) => !/-deaf/.test(n))
    const both = group.length > 1
    const seeds = group.map((c) => `rules ${c.rules}: ${c.rows.length} seeds`).join(', ')
    say(`## ${course}, ${fps === 'unpaced' ? 'unpaced' : 'at ' + fps} (${seeds})`)
    const views = [
      ...(both ? [['rulesets pooled', group]] : []),
      ...group.map((c) => ['rules ' + c.rules, [c]]),
    ]
    for (const [title, view] of summary && both ? views.slice(0, 1) : views) {
      say(`### Against ${REFERENCE}, ${title}`)
      say(
        table(
          ['arm', ...MEASURES.map(([name]) => name)],
          whole.map((n) => [n, ...MEASURES.map(([, m]) => show(effect(view, n, REFERENCE, m)))]),
        ),
      )
      const share = (n, of) => {
        const e = effect(view, n, REFERENCE, falls)
        const c = effect(view, of, REFERENCE, falls)
        return e && c?.mean ? num(e.mean / c.mean) : '-'
      }
      say(
        table(
          ['arm', 'falls, seeds 1 to 50', 'falls, seeds 51 to 100', 'share of news-all', 'share of news-now'],
          whole.map((n) => [
            n,
            show(effect(view, n, REFERENCE, falls, (s) => s <= 50)),
            show(effect(view, n, REFERENCE, falls, (s) => s > 50)),
            share(n, 'news-all'),
            share(n, 'news-now'),
          ]),
        ),
      )
      if (TRUNKS[course]) {
        const at = (d) => (h) => h.news.repeats.filter(([where]) => Math.abs(where - d) < 3).length
        const rest = (h) => h.news.repeats.length - TRUNKS[course].reduce((n, d) => n + at(d)(h), 0)
        const level = (m) =>
          num(mean(view.map((c) => mean(c.rows.filter((r) => r[REFERENCE]).map((r) => m(r[REFERENCE]))))))
        say(
          table(
            ['repeat tree falls at', ...TRUNKS[course].map((d) => d + ' m'), 'elsewhere'],
            [
              [REFERENCE + ' itself', ...TRUNKS[course].map((d) => level(at(d))), level(rest)],
              ...whole.map((n) => [
                n,
                ...TRUNKS[course].map((d) => show(effect(view, n, REFERENCE, at(d)))),
                show(effect(view, n, REFERENCE, rest)),
              ]),
            ],
          ),
        )
      }
      const variants = whole.flatMap((n) => {
        const base = order.findLast((r) => n.startsWith(r + '-') && n !== r && !order.includes(n))
        return base ? [[n, base, 'the variant']] : []
      })
      say(
        table(
          ['one rule minus another', 'shows', 'falls', 'repeat tree falls', 'overtakes per km'],
          [...CONTRASTS, ...variants]
            .filter(([a, b]) => whole.includes(a) && whole.includes(b))
            .map(([a, b, why]) => [
              `${a} minus ${b}`,
              why,
              ...[0, 3, 4].map((i) => show(effect(view, a, b, MEASURES[i][1]))),
            ]),
        ),
      )
    }

    say('### Against the control, whose marks are falls at most 1.05 and overtakes at least 0.95')
    const mark = (r, name) => {
      if (!r) return '-'
      const miss = name === 'falls' ? r.mean > MARKS.falls : r.mean < MARKS.overtakes
      return showRatio(r) + (miss ? ' **over**' : '')
    }
    say(
      table(
        ['arm', ...group.flatMap((c) => [`falls, rules ${c.rules}`, `overtakes, rules ${c.rules}`])],
        ['mind', REFERENCE, ...whole].map((n) => [
          n,
          ...group.flatMap((c) => [
            mark(ratioOf(c.rows, n, 'v2', falls), 'falls'),
            mark(
              ratioOf(c.rows, n, 'v2', (h) => h.overtakesPerKm),
              'overtakes',
            ),
          ]),
        ]),
      ),
    )

    say('### Passages at a struck tree the rider never saw struck, a heat (description, not evidence)')
    const heats = (n) => group.flatMap((c) => c.rows.filter((r) => r[n]).map((r) => r[n]))
    const pct = (v) => (v === null ? '-' : Math.round(v * 100) + '%')
    const counted = [REFERENCE, ...names].filter((n) => heats(n).length).map((n) => [n, counts(heats(n))])
    say(
      table(
        [
          'arm',
          'passages',
          'told',
          'in force 60 m before',
          'in force later',
          'went round',
          'struck it',
          'fell',
          'struck though told',
          'went round on a chain over one hop',
        ],
        counted.map(([n, c]) => [
          n,
          ...[c.passages, c.told, c.inTime, c.late, c.round].map((v) => num(v)),
          ...[c.struck, c.fell, c.struckTold, c.roundLong].map(pct),
        ]),
      ),
    )
    say('### What telling costs')
    say(
      table(
        [
          'arm',
          'rows published a heat',
          'links a heat',
          'rows read a heat',
          'read in vain',
          'turns that publish',
          'rows / links / reads a turn',
          'most in one turn',
          'hops of news kept',
          'turns off their tick',
        ],
        counted
          .filter(([, c]) => c.rows)
          .map(([n, c]) => [
            n,
            ...[c.rows, c.links, c.delivered].map((v) => num(v, 1)),
            pct(c.wasted),
            num(100 * c.publishing, 2) + '%',
            [c.rowsATurn, c.linksATurn, c.readATurn].map((v) => num(v, 4)).join(' / '),
            c.most.join(' / '),
            c.chains,
            c.late0,
          ]),
      ),
    )
    const four = heats(REFERENCE).map((h) => h.news)
    say(
      `Pairs with four passes of one by the other, a heat of ${REFERENCE}: ${num(mean(four.map((h) => h.fourPasses)))}, of which ${num(mean(four.map((h) => h.fourPassesNeutral)))} start neutral.`,
    )
    const filled = group.flatMap((c) =>
      Object.entries(c.filled).map(([n, k]) => `${n} rules ${c.rules}: ${k} of ${c.rows.length}`),
    )
    if (filled.length)
      say(`Heats taken from ${REFERENCE}, which had no strike on the piste: ${filled.join('; ')}.`)

    const deaf = names.filter((n) => n.endsWith('-deaf0') && names.includes(n.replace(/0$/, '1')))
    if (deaf.length) {
      say('### Half the field deaf: a rider that hears minus one that does not, a rider')
      const halved = (cell, n) =>
        new Map(
          cell.rows
            .filter((r) => r[n] && r[n.replace(/0$/, '1')])
            .map((r) => [r.seed, splitDifference([n, n.replace(/0$/, '1')].map((k) => r[k].news.halves))]),
        )
      say(
        table(
          ['arm', 'rules', ...SPLIT_MEASURES],
          deaf.flatMap((n) =>
            views.map(([title, view]) => {
              const maps = view.map((c) => halved(c, n))
              const shared = [...maps[0].keys()].filter((s) => maps.every((m) => m.has(s)))
              return [
                n.replace(/-deaf0$/, ''),
                title,
                ...SPLIT_MEASURES.map((k) =>
                  show(estimate(shared.map((s) => mean(maps.map((m) => m.get(s)[k]))))),
                ),
              ]
            }),
          ),
        ),
      )
    }
  }
  return out.join('\n')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { arms: { type: 'string' }, summary: { type: 'boolean', default: false } },
  })
  if (!positionals.length) throw new Error('name the folders of saved cells')
  console.log(report(readCells(positionals), { arms: values.arms?.split(','), summary: values.summary }))
}
