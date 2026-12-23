// Races three trick strategies alone on a course and compares their finish times (#155, ADR 0040):
//   node scripts/relate/strategies.mjs [--courses logan-pass,rising-wolf] [--seeds 20] [--rules N] [--json]
// --rules defaults to the newest rules version with economy v2 (held grabs).
// Each strategy rides the course as the expert scripted player (scripts/relate/players.mjs) and
// differs only in the air. none throws nothing. balanced throws the best move that still finishes
// with room to spare, prefers a move it has used least, releases a held grab inside the stomp window
// and throws a signature trick in a Rush window only when it fits with the same margin.
// heavy commits to every move that might fit, always the top scorer, and holds a grab to the last
// moment, with the timing error of a person at the keyboard. Tooling only: the game never imports it.
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'
import { bindings, moves, stompWindow } from '../../src/freestyle.js'
import { Heat } from '../../src/heat.js'
import { makeCourse } from '../../src/geo.js'
import { allMoves, isGrab, signatureKey } from '../../src/economy.js'
import { RULES, RULESETS } from '../../src/race.js'
import { guardSeed } from './held-out.mjs'
import { grid } from './heat-runner.mjs'
import { player } from './players.mjs'

export const STRATEGIES = ['none', 'balanced', 'heavy']
// The newest rules version with held grabs (ADR 0040).
export const ECONOMY_RULES = RULES.findLast((rules) => RULESETS[rules].holds)
const dt = 1 / 60
const LIMIT = 900
// Seconds of air the balanced rider keeps free after a move, and a person's timing error.
const MARGIN = 0.3
const JITTER = 0.08
const trickKeys = [...Object.keys(bindings), signatureKey]

const byScore = Object.keys(moves).toSorted((a, b) => moves[b].score - moves[a].score)

// A strategy's drive: the expert player on the snow and at the range, its own choices in the air.
export function strategy(kind, level = 'expert') {
  if (!STRATEGIES.includes(kind)) throw new Error(`unknown strategy ${kind}; use ${STRATEGIES}`)
  const base = player(level)
  const used = new Map()
  let air = null
  let release = 0
  let slack = 0
  return function drive(rider, heat, step) {
    base(rider, heat, step)
    const r = rider.race
    const k = rider.input.keys
    for (const code of trickKeys) k.delete(code)
    const a = r.air
    if (!a || kind === 'none') {
      air = null
      return
    }
    if (air !== a) {
      air = a
      // When this rider lets go of a grab, in seconds before the landing.
      release = kind === 'balanced' ? stompWindow * 0.6 : 0.02 + (rider.random() - 0.5) * 2 * JITTER
      slack = kind === 'heavy' ? (rider.random() - 0.5) * 2 * JITTER : MARGIN
    }
    const left = a.duration - a.t
    const last = a.rot.at(-1)
    // Keep a held grab's key down until the release point: the grab plays out half its own
    // duration after the key comes up.
    if (last?.holding && left - allMoves[last.type].duration / 2 > release) k.add(allMoves[last.type].key)
    if ((last && a.t < last.end) || a.queue.length) return
    // Rush: a signature trick when the window is open and the air is big enough.
    const next = r.nextSignature?.()
    if (next && allMoves[next].duration + slack <= left && r.trick(next) !== false) {
      if (a.rot.at(-1)?.type === next) return
    }
    const fits = (type) => allMoves[type].duration + slack <= left
    let type
    if (kind === 'heavy') type = byScore.find(fits)
    else
      type = Object.keys(moves)
        .filter(fits)
        .toSorted((x, y) => (used.get(x) ?? 0) - (used.get(y) ?? 0) || moves[y].score - moves[x].score)[0]
    if (!type) return
    const before = a.rot.length
    r.trick(type)
    if (a.rot.length === before) return
    used.set(type, (used.get(type) ?? 0) + 1)
    if (isGrab(type)) k.add(moves[type].key)
  }
}

// One rider on its own: the strategy's finish time and Race counters on one seed.
export function raceStrategy(course, kind, { seed, rules }) {
  guardSeed(seed, 'raceStrategy')
  const heat = new Heat(course, [{ id: 'p1', name: kind, drive: strategy(kind) }], { seed, rules })
  while (!heat.done && heat.clock < LIMIT) heat.update(dt, new Set(), 0)
  const [rider] = heat.riders
  const r = rider.race
  if (rider.finishedAt === null) throw new Error(`${course.id} seed ${seed}: ${kind} did not finish`)
  return {
    time: rider.finishedAt,
    score: r.score,
    tricks: r.tricks,
    distinct: r.counts?.size ?? 0,
    falls: r.falls,
    steps: r.rushSteps ?? 0,
  }
}

const mean = (xs) => xs.reduce((s, x) => s + x, 0) / Math.max(1, xs.length)

// Mean time, score, tricks and falls per strategy over seeds 1 to seeds, per course.
export function compare(ids, { seeds = 20, rules = ECONOMY_RULES } = {}) {
  return ids.map((id) => {
    const course = makeCourse(grid, id)
    const rows = STRATEGIES.map((kind) => {
      const runs = Array.from({ length: seeds }, (_, i) => raceStrategy(course, kind, { seed: i + 1, rules }))
      const avg = (f) => Number(mean(runs.map((x) => x[f])).toFixed(2))
      return {
        strategy: kind,
        time: avg('time'),
        score: Math.round(mean(runs.map((x) => x.score))),
        tricks: avg('tricks'),
        distinct: avg('distinct'),
        falls: avg('falls'),
        steps: avg('steps'),
      }
    })
    const best = rows.reduce((b, x) => (x.time < b.time ? x : b)).strategy
    return { course: id, rules, seeds, best, rows }
  })
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({
    args: process.argv.slice(2).filter((a) => a !== '--'),
    options: {
      courses: { type: 'string', default: 'logan-pass,rising-wolf' },
      seeds: { type: 'string', default: '20' },
      rules: { type: 'string', default: ECONOMY_RULES },
      json: { type: 'boolean', default: false },
    },
  })
  const out = compare(values.courses.split(','), { seeds: Number(values.seeds), rules: values.rules })
  if (values.json) console.log(JSON.stringify(out))
  else
    for (const { course, rules, seeds, best, rows } of out) {
      console.log(`## ${course} · rules ${rules} · ${seeds} seeds · best ${best}\n`)
      console.log('| strategy | mean time | score | tricks | distinct | falls | Rush steps |')
      console.log('| --- | --- | --- | --- | --- | --- | --- |')
      for (const x of rows)
        console.log(
          `| ${x.strategy} | ${x.time} | ${x.score} | ${x.tricks} | ${x.distinct} | ${x.falls} | ${x.steps} |`,
        )
      console.log()
    }
}
