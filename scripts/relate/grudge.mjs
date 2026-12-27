// What the grudge that three riders start with against the player (resents() in src/rivals/personas.js, #457)
// changes in a heat. Tooling only.
//   node scripts/relate/grudge.mjs [--courses rising-wolf,garden-wall] [--seeds 20] [--seed-start 1]
//     [--rivals 5] [--difficulty normal] [--player plain|shover|none] [--level average] [--workers 3]
//     [--json FILE] | --judge FILE,FILE
// It races the game's field twice on the same seeds, with that grudge and without: the player first, who hears
// the rivals' tips behind the line-up card, then riders of the cast with their minds, under the heat director
// and rules 3. The player is the scripted one of ./players.mjs. As a shover it goes after one of the three who
// is in the field until it has shoved that rider twice, before the last third of the course, and rides on as it
// always does. none: the riders talk at the start and nobody races.
// It prints how many heats are the same tick for tick and when the others part, and for each course and
// difficulty the marks of ./marks.mjs, with the heats without the grudge as the control, and the finish times.
// --judge FILE,FILE does that for heats that --json saved. compare.mjs cannot show any of this, since no player
// rides in its field.
import { readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { makeCourse } from '../../src/geo.js'
import { randomFrom } from '../../src/botany.js'
import { pairKey } from '../../src/heat.js'
import { shove } from '../../src/race.js'
import { clamp } from '../../src/terrain.js'
import { startHeat } from '../../src/rivals/field.js'
import { mindedField } from '../../src/rivals/minded.js'
import { resents } from '../../src/rivals/personas.js'
import { LIMIT, grid, linesFor } from './heat-runner.mjs'
import { guardSeed } from './held-out.mjs'
import { MARKS, judge } from './marks.mjs'
import { courseWorld, mindEngine } from './minds-runner.mjs'
import { player } from './players.mjs'

const { openMinds } = await import('../../src/relate/minds.js')
const { tipLines } = await import('../../src/relate/tips.js')

const DT = 1 / 60
const lineKey = (race) => (race.line ? race.line.i : -1)
// The other rider's place from `race` on the same snow: { along, across }, or null.
const placeOf = (race, other) =>
  race.phase === 'ski' && other.phase === 'ski' && lineKey(race) === lineKey(other)
    ? { along: other.d - race.d, across: other.lateral - race.lateral }
    : null

// The metres along the course within which the shover turns to a rider, and the share of the course before
// which its shoves must land.
const NEAR = 25
export const UNTIL = 2 / 3

// player(level) that shoves one rival twice: it turns to the nearest of `wanted` on its snow, slows down for
// one behind, steers to that rider's side, and presses the game's own shove key when it is in reach. From the
// first shove that lands it wants that rider alone. It draws nothing of its own, so without one near it rides
// as player(level) does.
export function shover(level, wanted) {
  const ride = player(level)
  let landed = 0
  let target = null
  let read = 0
  return function drive(rider, heat, dt) {
    ride(rider, heat, dt)
    for (; read < heat.events.length; read++) {
      const e = heat.events[read]
      if (e.kind !== 'shove' || e.rider !== rider.id) continue
      target ??= e.victim
      if (e.victim === target) landed++
    }
    const r = rider.race
    if (landed >= 2 || r.d > UNTIL * r.course.length) return
    if (r.phase !== 'ski' || r.air || r.down || r.runIn || r.elapsed < shove.start - 1) return
    let best = null
    for (const other of heat.riders) {
      if (target ? other.id !== target : !wanted.has(other.id)) continue
      const at = placeOf(r, other.race)
      if (!at || other.race.down || Math.abs(at.along) > NEAR) continue
      const far = Math.abs(at.along) + Math.abs(at.across)
      if (!best || far < best.far) best = { ...at, far }
    }
    if (!best) return
    const { along, across } = best
    const side = Math.sign(across) || 1
    const { keys } = rider.input
    // To its shoulder, on the side the player is on.
    rider.input.steer = clamp((across - side * 0.95) / 2.5, -1, 1)
    if (along > 0.5) {
      keys.add('ArrowUp')
      if (r.boost > 0) keys.add('ShiftLeft')
    } else if (along < -0.5) {
      keys.delete('ArrowUp')
      keys.delete('ShiftLeft')
      if (along < -2) keys.add('ArrowDown')
    }
    if (Math.abs(along) < shove.along && Math.abs(across) <= shove.across && r.canShove && r.shoveWait <= 0)
      keys.add(side > 0 ? 'Period' : 'Comma')
  }
}

// One heat as the game starts it. grudge: the difficulty that openMinds is given, or null for a heat in which
// nobody resents the player. The riders have told each other all before anyone leaves. Resolves to
// { heat, field, shown }, the field open and its minds' turns still to come; shown: the lines the player reads.
export async function open(course, { seed, rivals = 5, difficulty = 'normal', grudge = difficulty }, on) {
  guardSeed(seed, 'grudge.mjs')
  const lines = linesFor(course)
  const brains = new Map()
  const policy = mindedField(brains, { graded: true })
  const heat = startHeat(course, rivals, { seed, rules: '3', policy, difficulty, lines })
  const { engine, world } = on
  // No turn is skipped for the time the last one took, so that a seed always gives the same heat.
  const options = { lines, brains, world: () => world, difficulty: grudge, budgetMs: Infinity }
  const field = await openMinds(engine, heat, options)
  for (let k = 0; !field.settled; k++) {
    if (k > 200) throw new Error('the riders never finish talking')
    field.gather()
    await field.settle()
  }
  return { heat, field, shown: tipLines(await field.tips(), { course, riders: heat.riders }) }
}

// Steps an open heat until everyone is home. each(heat) runs after every tick.
export async function ride({ heat, field }, { drive, seed, each = () => {} }) {
  const none = new Set()
  const input = { keys: new Set(), steer: 0 }
  const you = { id: heat.player.id, race: heat.player.race, input, random: randomFrom(seed * 104729 + 7) }
  while (!heat.done) {
    if (heat.clock > LIMIT) throw new Error(`${heat.course.id} seed ${seed}: heat unfinished`)
    field.frame()
    await field.settle()
    if (you.race.phase === 'done') heat.update(DT, none, 0)
    else {
      drive(you, heat, DT)
      heat.update(DT, input.keys, input.steer, input.aim)
    }
    each(heat)
  }
  if (field.stats.failed) throw new Error('Relate stopped, so the riders raced without their minds')
}

const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length
const round = (x, n = 1000) => Math.round(x * n) / n

// Whether the player is in contact with one of `held` on this tick, or an event of it names both.
function meets(heat, held, fresh) {
  const { player, riders } = heat
  const me = riders.indexOf(player)
  return riders.some((r, i) => {
    if (!held.has(r.id)) return false
    const id = pairKey(me, i, riders.length)
    if (heat.touching.has(id) || heat.blocked.has(id)) return true
    return fresh.some((e) => {
      if (e.kind !== 'bump' && e.kind !== 'shove') return false
      const both = [e.rider, e.kind === 'bump' ? e.other : e.victim]
      return both.includes(r.id) && both.includes(player.id)
    })
  })
}

// The heat with the grudge or without: its measures, where everyone was at each tick, and the shoves.
async function raced(course, options, on, track) {
  const { heat, field, shown } = await open(course, options, on)
  try {
    const { silent } = field
    const out = { silent, tips: shown.length }
    const held = new Set(
      heat.riders.filter((r) => r.persona && resents(r.persona, 'normal')).map((r) => r.id),
    )
    // Without one of the three both heats are one, so there is nothing to race.
    if (options.player === 'none' || !held.size) return out
    const drive =
      options.player === 'shover' ? shover(options.level, held) : player(options.level ?? 'average')
    // The clock at which the player and one of the three first touch, a brush without a bump included.
    let touched = null
    let read = 0
    const each = () => {
      track.push([heat.clock, ...heat.riders.flatMap(({ race: r }) => [r.d, r.lateral, r.speed, r.score])])
      const fresh = heat.events.slice(read)
      read = heat.events.length
      if (touched === null && meets(heat, held, fresh)) touched = heat.clock
    }
    await ride({ heat, field }, { drive, seed: options.seed, each })
    const of = (kind) => heat.events.filter((e) => e.kind === kind)
    const moves = heat.intents.filter((it) => it.reason === 'grudge' && it.target === heat.player.id)
    return {
      ...out,
      ticks: heat.ticks,
      falls: of('fall').length,
      overtakesPerKm: of('overtake').length / Number(course.km),
      // The mean over everyone, the player included, and over those of the three who ride.
      finish: mean(heat.riders.map((r) => r.finishedAt)),
      three: mean(heat.riders.filter((r) => held.has(r.id)).map((r) => r.finishedAt)),
      you: heat.player.finishedAt,
      touched: touched === null ? null : round(touched),
      place: heat.standings().indexOf(heat.player) + 1,
      shoves: of('shove')
        .filter((e) => e.rider === heat.player.id || e.victim === heat.player.id)
        .map((e) => ({ t: round(e.t), by: e.rider, on: e.victim, fell: e.fell })),
      // What the three did to the player because of it, once their mind was made up.
      moves: moves
        .filter((it) => held.has(it.rider))
        .map(({ rider, tactic, t }) => ({ rider, tactic, t: round(t) })),
    }
  } finally {
    await field.close()
  }
}

// Both heats of a seed, and the heat clock at which they part: null when they never do.
export async function pair(course, options, on) {
  const [a, b] = [[], []]
  const resented = await raced(course, options, on, a)
  const without = await raced(course, { ...options, grudge: null }, on, b)
  const ticks = Math.max(a.length, b.length)
  let at = 0
  while (at < ticks && a[at]?.every((x, i) => x === b[at]?.[i])) at++
  return {
    course: course.id,
    seed: options.seed,
    difficulty: options.difficulty,
    rivals: options.rivals,
    with: resented,
    without,
    parts: at < ticks ? round((a[at] ?? b[at])[0]) : null,
  }
}

// A stripe of the seeds per worker, one course at a time.
async function stripe(index, values) {
  const engine = await mindEngine()
  const heats = []
  for (const id of values.courses.split(',')) {
    const course = makeCourse(grid, id)
    const world = await courseWorld(engine, course)
    for (let k = index; k < Number(values.seeds); k += Number(values.workers)) {
      const { difficulty, level, player } = values
      const options = { seed: Number(values['seed-start']) + k, rivals: Number(values.rivals) }
      heats.push(await pair(course, { ...options, difficulty, level, player }, { engine, world }))
      console.error(id, 'finished seed', options.seed)
    }
    await world.free()
  }
  return heats
}

// The most a mean finish time may move.
const FINISH = 0.005

// The heats' figures, over the heats that have one of the three in them: the others cannot change. A cell is a
// course at one difficulty, and is judged on its own. At Relaxed nobody is silent, and nothing may change.
export function summary(heats) {
  const field = heats.filter((h) => h.with.ticks)
  const parted = field.filter((h) => h.parts !== null)
  const count = (list, has) => list.filter(has).length
  const out = {
    heats: heats.length,
    withOneOfThree: count(heats, (h) => h.with.silent.length),
    silent: [1, 2, 3].map((n) => count(heats, (h) => h.with.silent.length === n)),
    aTip: { with: count(heats, (h) => h.with.tips), without: count(heats, (h) => h.without.tips) },
  }
  if (!field.length) return out
  const cells = Map.groupBy(field, (h) => `${h.course} ${h.difficulty}`)
  return {
    ...out,
    raced: field.length,
    touched: count(field, (h) => h.with.touched !== null),
    shoved: count(field, (h) => h.with.shoves.some((s) => h.with.silent.includes(s.on))),
    parted: parted.map((h) => [h.course, h.difficulty, h.seed, h.parts]),
    // Before the player had touched one of the three, or on that very tick: one is a miss.
    tooSoon: parted
      .filter((h) => h.with.touched === null || h.parts <= h.with.touched)
      .map((h) => [h.course, h.difficulty, h.seed, h.parts, h.with.touched]),
    // Heats in which one of the three made up its mind to a move against the player.
    acted: {
      with: count(field, (h) => h.with.moves.length),
      without: count(field, (h) => h.without.moves.length),
    },
    cells: [...cells].map(([name, of]) => ({ name, ...cell(of) })),
  }
}

function cell(heats) {
  const column = (side, key) => heats.map((h) => h[side][key])
  const marks = MARKS.map(({ row, ...mark }) => {
    const { control, mind, ratio, interval, pass } = judge(mark, column('without', row), column('with', row))
    const [without, resented] = [control, mind].map((x) => round(x))
    // One heat has no interval.
    const range = interval?.map((x) => round(x, 1e4)) ?? null
    return [mark.name, { without, with: resented, ratio: round(ratio, 1e4), interval: range, pass }]
  })
  const times = ['three', 'finish', 'you'].map((key) => {
    const [without, resented] = ['without', 'with'].map((side) => mean(column(side, key)))
    const ratio = resented / without
    // The player's own time is only reported.
    const pass = key === 'you' ? null : Math.abs(ratio - 1) <= FINISH
    return [key, { without: round(without), with: round(resented), ratio: round(ratio, 1e5), pass }]
  })
  return { heats: heats.length, ...Object.fromEntries([...marks, ...times]) }
}

async function main() {
  const { values } = parseArgs({
    args: process.argv.slice(2).filter((a) => a !== '--'),
    options: {
      courses: { type: 'string', default: 'logan-pass,rising-wolf,lake-mcdonald,garden-wall,numa-woods' },
      seeds: { type: 'string', default: '20' },
      'seed-start': { type: 'string', default: '1' },
      rivals: { type: 'string', default: '5' },
      difficulty: { type: 'string', default: 'normal' },
      player: { type: 'string', default: 'shover' },
      level: { type: 'string', default: 'average' },
      workers: { type: 'string', default: String(Math.min(3, availableParallelism())) },
      json: { type: 'string' },
      judge: { type: 'string' },
    },
  })
  if (values.judge) {
    const files = values.judge.split(',').map((file) => JSON.parse(readFileSync(file, 'utf8')))
    return console.log(JSON.stringify(summary(files.flatMap((it) => it.heats)), null, 2))
  }
  if (!['plain', 'shover', 'none'].includes(values.player))
    throw new Error('--player must be plain, shover or none')
  if (!isMainThread) return parentPort.postMessage(await stripe(workerData, values))
  const parts = await Promise.all(
    Array.from(
      { length: Number(values.workers) },
      (_, i) =>
        new Promise((resolve, reject) => {
          const thread = new Worker(new URL(import.meta.url), { workerData: i, argv: process.argv.slice(2) })
          thread.once('message', resolve)
          thread.once('error', reject)
        }),
    ),
  )
  const heats = parts.flat().sort((a, b) => a.course.localeCompare(b.course) || a.seed - b.seed)
  if (values.json) writeFileSync(values.json, JSON.stringify({ settings: values, heats }))
  console.log(JSON.stringify(summary(heats), null, 2))
}

if (!isMainThread || import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main()
