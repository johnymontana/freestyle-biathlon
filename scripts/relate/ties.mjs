// Races the candidate ties of ./stand-in-ties.mjs on tuning seeds, one JSON line a heat (#430, work 3).
//   node scripts/relate/ties.mjs --out FILE --arms 'none;truce-shove;feud-target+feud-pass' [options]
// An arm is one or more candidates joined by +, with @wide, @settle or @delay=1.2 for the settings of
// createTies. It may also name the pursuits of ./stand-in-pursuit.mjs, with @budget=10 and @cap=15 seconds a
// rider, @for=10 seconds after a shove, @one for one rider at a time, @redraw for new draws in their place, and
// @range=15 and @lead=0 for the two constants. --player shoving gives the scripted player of --level the keys
// of a shove. With --split and a pursuit, only the pursuits are switched by half. none is the heat without ties. Base control is policy v2 or v3 with ties and no Relate;
// base mind is the default mind with ties, where player-seed also gives the cast's rivals of the player a
// grudge in their graph. --ground adds how often each candidate could act. --split races each arm twice,
// on for half the riders and then for the other half. Tuning seeds are 1 to 100, the default; --seed-start
// begins elsewhere. --log keeps every choice an arm changed: the rider, the tick, and what became of what. A heat already in the file is not raced again.
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { Worker, isMainThread, parentPort } from 'node:worker_threads'
import { shoveKeys } from '../../src/race.js'
import { makeCourse } from '../../src/geo.js'
import { hypot } from '../../src/portable-math.js'
import { grid, heatSetup, runHeat } from './heat-runner.mjs'
import { gridHalves } from './split-field.mjs'
import { ARMS, PLAYER, bindTies, createTies, grudges, inReach, tieField } from './stand-in-ties.mjs'
import { PURSUITS, createPursuits } from './stand-in-pursuit.mjs'
import { levels } from './players.mjs'
import { countChanges, groundObserver, pursuitObserver, tieObserver } from './ties-measures.mjs'

export const COURSES = [
  'logan-pass',
  'rising-wolf',
  'lake-mcdonald',
  'garden-wall',
  'numa-woods',
  'hidden-lake',
  'many-glacier',
]
const SEEDED = 'player-seed'
// Seeds from here on are held out, and this tool never races them.
const HELD_OUT = 100001
// The grudge player-seed starts with: the least a mind acts on (THINK.grudge in src/relate/think.js).
const SEED = 0.6

// The settings of createTies an arm's name stands for.
export function readArm(name) {
  const [list, ...options] = name.split('@')
  const arms = list === 'none' ? [] : list.split('+')
  const seeded = arms.includes(SEEDED)
  const pursuits = arms.filter((a) => PURSUITS.includes(a))
  const out = { arms: arms.filter((a) => a !== SEEDED && !pursuits.includes(a)), seeded }
  if (pursuits.length) out.hunt = { pursuits }
  for (const arm of out.arms) if (!ARMS.includes(arm)) throw new Error('unknown arm ' + arm)
  for (const o of options) {
    const [key, value] = o.split('=')
    if (key === 'delay' && Number(value) >= 0) out.delay = Number(value)
    else if (key === 'wide' || key === 'settle') out[key] = true
    else if (out.hunt && (key === 'one' || key === 'redraw')) out.hunt[key] = true
    else if (out.hunt && ['budget', 'for', 'cap', 'range', 'lead'].includes(key) && Number(value) >= 0)
      out.hunt[key] = Number(value)
    else throw new Error('unknown setting ' + o)
  }
  return out
}

// The scripted player of players.mjs with the shove keys: it shoves whoever has been in its reach for its
// reaction time, and steers toward no one. It draws nothing at random.
export function shoving(drive, { reaction }) {
  const held = { [-1]: 0, 1: 0 }
  return function shover(rider, heat, dt) {
    drive(rider, heat, dt)
    const { race } = rider
    const by = {}
    for (const side of [-1, 1]) {
      by[side] = race.phase === 'ski' ? inReach(rider, heat, side) : null
      held[side] = by[side] ? held[side] + dt : 0
    }
    if (!race.canShove || race.shoveWait > 0 || race.balance <= 0.6) return
    const far = (side) => {
      const other = by[side].race
      return hypot(other.d - race.d, other.lateral - race.lateral)
    }
    const [side] = [-1, 1].filter((k) => held[k] >= reaction - 1e-9).sort((a, b) => far(a) - far(b))
    if (side) rider.input.keys.add(side > 0 ? shoveKeys.right : shoveKeys.left)
  }
}

const courses = new Map()
const courseOf = (id) => courses.get(id) ?? courses.set(id, makeCourse(grid, id)).get(id)

// What the mind base needs, opened on first use: an engine, and each course's world and lattice.
let minds
async function mindBase(course) {
  if (!minds) {
    const runner = await import('./minds-runner.mjs')
    const { courseLattice } = await import('../../src/relate/lattice.js')
    const { resent } = await import('../../src/relate/mind.js')
    minds = { ...runner, courseLattice, resent, engine: await runner.mindEngine({ worker: true }), at: {} }
  }
  if (minds.at.id !== course.id) {
    await minds.at.world?.free()
    const world = await minds.courseWorld(minds.engine, course)
    minds.at = { id: course.id, world, lattice: minds.courseLattice(course) }
  }
  return minds
}

// Races one heat and returns its row. watch: { each, bound(heat, brains) } for tests.
export async function raceTies(job, watch = {}) {
  const { course: id, seed, rules, arm = 'none', level = null, difficulty = 'normal' } = job
  const { base = 'control', fps = 'unpaced', swap = null, ground = false, log = false } = job
  const { player = null } = job
  const course = courseOf(id)
  const { seeded, hunt, ...settings } = readArm(arm)
  if (seeded && base !== 'mind') throw new Error('player-seed needs the mind base')
  const setup = heatSetup(course, { seed, riders: 8, rules, difficulty, level, policy: 'mind' })
  const entries = setup.make()
  if (player !== null) {
    if (player !== 'shoving' || !level) throw new Error('--player is shoving, and needs a --level')
    const you = entries.find((e) => e.id === PLAYER)
    you.drive = shoving(you.drive, levels[level])
  }
  const seen = tieObserver()
  const met = pursuitObserver()
  let ties = null
  let hunts = null
  let could = null
  function open(heat, mind) {
    const half = swap === null ? null : new Set(gridHalves(heat.riders)[swap])
    const on = (rider) => !half || half.has(rider.id)
    // With a pursuit in the arm the ties hold for every rider, and only who may pursue is split.
    ties = createTies(heat, { ...settings, difficulty, ...(!hunt && { on }) })
    if (hunt) {
      const { delay } = settings
      const holds = (rider) => mind?.holds?.(rider, heat) ?? null
      hunts = createPursuits(heat, { ...hunt, ...(delay !== undefined && { delay }), difficulty, on, holds })
    }
    if (ground) {
      const shadows = ARMS.map((name) => ({ name, arms: [name] }))
      const wide = ['feud-target', 'feud-pass', 'feud-aside']
      shadows.push(...wide.map((name) => ({ name: name + '@wide', arms: [name], wide: true })))
      could = groundObserver(heat, { shadows, difficulty })
    }
    const heard = (rider, view, taken, now) => {
      seen.decided(rider, view, taken)
      could?.decided(rider, view, now)
    }
    bindTies(entries.brains, tieField(heat, ties, { mind, heard, hunts }))
  }
  const each = (heat) => {
    if (!ties) open(heat)
    ties.watch()
    hunts?.watch()
    seen.each(heat)
    met.each(heat)
    could?.each(heat)
    watch.each?.(heat)
  }
  const options = { seed, rules, start: setup.start, each, ...setup.options }
  let heat
  if (base === 'mind') {
    const m = await mindBase(course)
    ;({ heat } = await m.runMindHeat(course, entries, {
      ...options,
      engine: m.engine,
      world: m.at.world,
      lattice: m.at.lattice,
      lines: setup.lines,
      brains: entries.brains,
      fps,
      async onOpen(field, heat) {
        if (seeded)
          for (const { id, mind } of field.minds())
            if (
              grudges(
                heat.riders.find((r) => r.id === id),
                difficulty,
              )
            )
              if (!(await m.resent(m.engine, mind, PLAYER, SEED))) throw new Error('no grudge was seeded')
        open(heat, field)
      },
    }))
  } else {
    // The field is bound on the first question, before any choice: runHeat makes the heat itself.
    const first = { due: () => false, lane: () => null, holds: () => null }
    first.inputs = (rider, view, h, choice) => {
      open(h)
      return entries.brains.get(rider.id).field.inputs(rider, view, h, choice)
    }
    bindTies(entries.brains, first)
    ;({ heat } = runHeat(course, entries, options))
  }
  return {
    ...{ course: id, km: Number(course.km), rules, seed, arm, base, fps, level, difficulty, swap },
    ...(player && { player }),
    ...met.result(heat, hunts?.close() ?? []),
    ...(hunts && { mind: hunts.mind }),
    ...seen.result(heat),
    ...(swap !== null && { on: gridHalves(heat.riders)[swap] }),
    changed: countChanges(ties.log),
    tows: ties.tows,
    ...(log && { log: ties.log }),
    ...(could && { ground: could.result() }),
  }
}

const keyOf = (j) =>
  [
    j.course,
    j.rules,
    j.seed,
    j.arm,
    j.base,
    j.fps,
    j.level,
    j.difficulty,
    j.swap ?? null,
    j.player ?? null,
  ].join()

async function main() {
  const { values } = parseArgs({
    options: {
      out: { type: 'string' },
      arms: { type: 'string', default: 'none' },
      courses: { type: 'string', default: COURSES.join() },
      seeds: { type: 'string', default: '100' },
      'seed-start': { type: 'string', default: '1' },
      log: { type: 'boolean', default: false },
      rules: { type: 'string', default: '2,3' },
      base: { type: 'string', default: 'control' },
      fps: { type: 'string', default: 'unpaced' },
      level: { type: 'string' },
      player: { type: 'string' },
      difficulty: { type: 'string', default: 'normal' },
      split: { type: 'boolean', default: false },
      ground: { type: 'boolean', default: false },
      workers: { type: 'string', default: String(availableParallelism()) },
    },
  })
  if (!values.out) throw new Error('--out FILE is needed')
  const seeds = Number(values.seeds)
  const start = Number(values['seed-start'])
  if (![seeds, start].every((n) => Number.isInteger(n) && n > 0))
    throw new Error('--seeds and --seed-start are positive whole numbers')
  if (start + seeds - 1 >= HELD_OUT) throw new Error('held-out seeds start at ' + HELD_OUT)
  if (!['control', 'mind'].includes(values.base)) throw new Error('--base is control or mind')
  const arms = values.arms.split(';')
  arms.forEach(readArm)
  const lines = existsSync(values.out) ? readFileSync(values.out, 'utf8').trim().split('\n') : []
  const done = new Set(lines.filter(Boolean).map((line) => keyOf(JSON.parse(line))))
  const jobs = []
  for (const course of values.courses.split(','))
    for (const arm of arms)
      for (const rules of values.rules.split(','))
        for (const fps of values.fps.split(','))
          for (let seed = start; seed < start + seeds; seed++)
            for (const swap of values.split && arm !== 'none' ? [0, 1] : [null])
              jobs.push({
                ...{
                  course,
                  arm,
                  rules,
                  fps,
                  seed,
                  swap,
                  base: values.base,
                  ground: values.ground,
                  log: values.log,
                },
                ...{
                  level: values.level ?? null,
                  difficulty: values.difficulty,
                  player: values.player ?? null,
                },
              })
  const left = jobs.filter((j) => !done.has(keyOf(j)))
  console.error(`${left.length} heats to race, ${jobs.length - left.length} already there`)
  const from = Date.now()
  let count = 0
  const race = () =>
    new Promise((resolve, reject) => {
      const thread = new Worker(fileURLToPath(import.meta.url))
      const give = () => {
        const job = left.shift()
        if (job) thread.postMessage(job)
        else thread.terminate().then(resolve)
      }
      thread.on('message', (row) => {
        appendFileSync(values.out, JSON.stringify(row) + '\n')
        if (++count % 100 === 0) console.error(count, Math.round((Date.now() - from) / 1000) + ' s')
        give()
      })
      thread.on('error', reject)
      give()
    })
  await Promise.all(Array.from({ length: Math.min(left.length, Number(values.workers)) }, race))
  console.error(`raced ${count} heats in ${Math.round((Date.now() - from) / 1000)} s`)
}

if (!isMainThread) {
  // Only a worker this script started: a test runner's worker has no jobs for it.
  parentPort.on('message', async (job) => parentPort.postMessage(await raceTies(job)))
} else if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
