// Races one arm list of the reading-distance experiment (#430, work 7) and appends a row a heat.
//   node scripts/relate/mark-exp.mjs <checkout> --arms saw,m40g --course rising-wolf --out rows.csv
//     [--rules 2,3] [--fps 30|unpaced] [--seeds 1-50] [--part 0/4] [--fill] [--prove 5]
//     [--intents DIR] [--keep saw,m40g] [--from m40g] [--watch FILE] [--riders FILE]
// <checkout> is an absolute path, and everything raced is imported from there. Seeds are tuning seeds,
// 1 to 100, and the start is always a mass start. Rows already in the file are not raced again, so a
// stopped run resumes. --part k/n takes every nth seed.
//
// Arms: control (the frozen policy, fps written as none), none, saw, down, marks (80 m, no line of
// sight), mR and mRg (marks read to R metres, g with the ground in the way), any of them with @2 for two
// turns a second, redraw1 and redraw2 (saw, with new draws for every rider from the tick at which the arm
// --from first differs from saw, by the intents in --intents), split0 and split1 (half the riders read
// marks as --from does and half only see, the halves swapped).
//
// --fill copies the row of saw, with filled 1, where no tree on the piste was struck: no mind arm
// can differ there. --prove N races the first N such seeds of each cell all the same, and fails if a row
// differs. --intents keeps heat.intents of the arms in --keep. --watch writes what riders did at the
// trees whose marks they read, --riders each rider's outcome in a split field. <out>.hash holds a hash of
// each heat's events, intents and finish times.
import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    arms: { type: 'string' },
    course: { type: 'string' },
    out: { type: 'string' },
    rules: { type: 'string', default: '2,3' },
    fps: { type: 'string', default: '30' },
    seeds: { type: 'string', default: '1-50' },
    part: { type: 'string', default: '0/1' },
    fill: { type: 'boolean', default: false },
    prove: { type: 'string', default: '0' },
    intents: { type: 'string' },
    keep: { type: 'string', default: 'saw,m40g' },
    from: { type: 'string', default: 'm40g' },
    watch: { type: 'string' },
    riders: { type: 'string' },
  },
})
const need = (ok, what) => {
  if (!ok) throw new Error(what)
}
need(positionals[0]?.startsWith('/'), 'the checkout is an absolute path')
need(values.arms && values.course && values.out, '--arms, --course and --out are needed')
need(['30', 'unpaced'].includes(values.fps), '--fps is 30 or unpaced')
const rulesets = values.rules.split(',')
need(
  rulesets.every((r) => r === '2' || r === '3'),
  '--rules takes 2 and 3',
)
const [first, last = first] = values.seeds.split('-').map(Number)
const [part, parts] = values.part.split('/').map(Number)
const whole = Number.isInteger
need(whole(first) && whole(last) && first >= 1 && last <= 100 && first <= last, 'seeds lie in 1 to 100')
need(whole(part) && whole(parts) && part >= 0 && part < parts, '--part is k/n')
const seeds = Array.from({ length: last - first + 1 }, (_, i) => first + i).filter((s) => s % parts === part)
const arms = values.arms.split(',')

const root = 'file://' + positionals[0].replace(/\/$/, '') + '/'
// The runner comes before anything of src/relate/.
const { courseWorld, mindEngine, runMindHeat } = await import(root + 'scripts/relate/minds-runner.mjs')
const { grid, heatSetup, runHeat } = await import(root + 'scripts/relate/heat-runner.mjs')
const { finishTimes, treeFalls } = await import(root + 'scripts/relate/mind-measures.mjs')
const { splitSwitches, gridHalves } = await import(root + 'scripts/relate/split-field.mjs')
const { makeCourse } = await import(root + 'src/geo.js')
const { courseLattice } = await import(root + 'src/relate/lattice.js')
const { strikeOf } = await import(root + 'src/rivals/perceive.js')
const { heldSteer } = await import(root + 'src/rivals/holds.js')
const { formed } = await import(root + 'src/rivals/policy.js')
const { randomFrom } = await import(root + 'src/botany.js')
const { riderSeed } = await import(root + 'src/heat.js')

// The options of runMindHeat for a mind arm.
async function optionsOf(arm) {
  const [, name, metres, ground, rate] =
    /^(none|saw|down|marks|m(\d+)(g?))(?:@(\d))?$/.exec(arm) ?? need(false, `unknown arm ${arm}`)
  const options = { knows: metres ? 'marks' : name }
  if (metres) {
    const { legible } = await import(root + 'scripts/relate/mark-sight.mjs')
    options.legible = legible(Number(metres), { ground: ground === 'g' })
  }
  if (rate) options.rate = Number(rate)
  return options
}

const COLUMNS =
  'arm,course,rules,fps,seed,falls,pisteFalls,treeFalls,repeatTreeFalls,overtakesPerKm,meanFinish,spread,strikes,repeatAt,finishes,filled'
const NAMES = COLUMNS.split(',')
const KEY = NAMES.slice(0, 5)
const keyOf = (row) => KEY.map((k) => row[k]).join()
const rows = new Map()
if (existsSync(values.out)) {
  const [head, ...lines] = readFileSync(values.out, 'utf8').trim().split('\n')
  need(head === COLUMNS, `${values.out} has other columns`)
  for (const line of lines) {
    const row = Object.fromEntries(line.split(',').map((v, i) => [NAMES[i], v]))
    rows.set(keyOf(row), row)
  }
} else writeFileSync(values.out, COLUMNS + '\n')
const RIDERS = 'arm,course,rules,fps,seed,rider,reads,place,finish,falls'
if (values.riders && !existsSync(values.riders)) writeFileSync(values.riders, RIDERS + '\n')

const course = makeCourse(grid, values.course)
const lattice = courseLattice(course)
const engine = await mindEngine({ worker: true })
const world = await courseWorld(engine, course)
const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length

// Falls at a tree already struck in the heat, by tree, as treeFalls counts them.
function repeatsByTree(events) {
  const trunkAt = (e) => {
    let best = null
    let nearest = Infinity
    for (const t of lattice.trees) {
      const off = Math.abs(t.d - e.d) + Math.abs(t.x - e.ax)
      if (t.line === e.line && off < nearest) [best, nearest] = [t, off]
    }
    return best
  }
  const struck = new Map()
  for (const e of events) if (e.kind === 'tree' && !struck.has(trunkAt(e))) struck.set(trunkAt(e), e.seq)
  const at = new Map()
  for (const e of events) {
    if (e.kind !== 'fall' || e.cause !== 'tree') continue
    const strike = strikeOf(events, e)
    const trunk = strike && trunkAt(strike)
    if (!strike || struck.get(trunk) >= strike.seq) continue
    const metres = Math.round(trunk.d) + (trunk.line < 0 ? '' : 'f' + trunk.line)
    at.set(metres, (at.get(metres) ?? 0) + 1)
  }
  return at
}

function rowOf(key, heat) {
  const { events } = heat
  const falls = events.filter((e) => e.kind === 'fall')
  const trees = treeFalls(events, lattice.trees)
  const at = repeatsByTree(events)
  const times = heat.riders.map((r) => r.finishedAt)
  need(
    [...at.values()].reduce((s, n) => s + n, 0) === trees.repeatTreeFalls,
    'repeat falls by tree do not add up',
  )
  return {
    ...key,
    falls: falls.length,
    pisteFalls: falls.filter((e) => e.line === -1).length,
    treeFalls: trees.treeFalls,
    repeatTreeFalls: trees.repeatTreeFalls,
    overtakesPerKm: events.filter((e) => e.kind === 'overtake').length / Number(course.km),
    meanFinish: mean(times),
    spread: Math.max(...times) - Math.min(...times),
    strikes: events.filter((e) => e.kind === 'tree' && e.line === -1).length,
    repeatAt: [...at].map(([metres, n]) => metres + ':' + n).join('|'),
    finishes: Object.entries(finishTimes(heat.riders))
      .map(([id, s]) => id + ':' + s)
      .join('|'),
    filled: 0,
  }
}

const hashOf = (heat) =>
  createHash('sha256')
    .update(JSON.stringify([heat.events, heat.intents ?? null, heat.riders.map((r) => r.finishedAt)]))
    .digest('hex')
    .slice(0, 16)

const intentsFile = (arm, { rules, fps, seed }) =>
  join(values.intents, [values.course, 'r' + rules, fps, 's' + seed, arm].join('-') + '.json')

// The tick of the first intent that differs between two heats, or null.
function parting(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++)
    if (JSON.stringify(a[i]) !== JSON.stringify(b[i]))
      return Math.min(a[i]?.tick ?? Infinity, b[i]?.tick ?? Infinity)
  return null
}

// Every rider draws from a new stream from the end of this tick on.
function redraw(tick, seed, salt) {
  const each = (heat) => {
    if (heat.ticks !== tick) return
    each.done = true
    for (const r of heat.riders) r.random = randomFrom(riderSeed(seed, r.id + '/redraw/' + salt))
  }
  return each
}

// What riders did at the trees whose marks they read, seen from outside: every wrapped call goes through
// unchanged. A tree counts as gone round when a hold a mark taught asked for a steer in its last 60 m
// and the rider then passed it on the piste.
function watcher(options, brains) {
  const reads = []
  const holds = new Map()
  let heat = null
  if (options.legible) {
    const { legible } = options
    options.legible = (rider, strike, h) => {
      const can = legible(rider, strike, h)
      if (can)
        reads.push({
          tick: h.ticks,
          rider: rider.id,
          seq: strike.seq,
          gap: strike.d - rider.race.d,
          d: strike.d,
        })
      return can
    }
  }
  for (const brain of brains.values()) {
    const { holds: own } = brain
    brain.holds = function (rider, h) {
      const answer = own.call(this, rider, h)
      heat = h
      const s = formed(rider.persona).skill
      const follower = { gain: 0.6 + 0.6 * s, damping: 0.2 + 0.3 * s, margin: 0.2 + 0.9 * s }
      const { d, lateral, line } = rider.race
      for (const it of answer ?? []) {
        if (it.kind !== 'avoid' || it.cause?.how !== 'mark') continue
        const key = rider.id + '@' + it.d + '@' + it.x
        const seen =
          holds.get(key) ??
          holds
            .set(key, { rider: rider.id, d: it.d, x: it.x, from: it.d - d, tick: h.ticks, asked: 0 })
            .get(key)
        if (d < it.d) Object.assign(seen, { at: lateral, onPiste: !line })
        if (d >= it.d || it.d - d > 60) continue
        if (heldSteer(rider.race, rider.input.steer, [it], follower) === null) continue
        if (!seen.asked++) Object.assign(seen, { steersAt: it.d - d, was: lateral })
      }
      return answer
    }
  }
  return () => {
    const passes = [...holds.values()].map((p) => {
      const own = heat.events.filter((e) => e.rider === p.rider)
      const struck = own.some((e) => e.kind === 'tree' && e.line === -1 && Math.abs(e.d - p.d) < 3)
      const fell = own.some((e) => e.kind === 'fall' && e.d >= p.d - 3 && e.d <= p.d + 60)
      const round = p.asked > 0 && p.onPiste && heat.riders.find((r) => r.id === p.rider).race.d > p.d
      return { ...p, round, clean: round && !struck && !fell }
    })
    // The first look of each rider that read each strike, and the furthest look of all.
    const looks = new Map()
    for (const r of reads) if (!looks.has(r.rider + r.seq)) looks.set(r.rider + r.seq, r)
    const furthest = reads.reduce((m, r) => Math.max(m, r.gap), 0)
    return { reads: reads.length, furthest, looks: [...looks.values()], passes }
  }
}

async function race(arm, key) {
  const { rules, seed } = key
  const base = { seed, riders: 8, rules, difficulty: 'normal' }
  if (arm === 'control') {
    const setup = heatSetup(course, { ...base, policy: 'v' + rules })
    return runHeat(course, setup.make(), { seed, rules, start: setup.start, ...setup.options }).heat
  }
  let options
  let swap = null
  if (/^redraw[12]$/.test(arm)) {
    const [a, b] = ['saw', values.from].map((of) => JSON.parse(readFileSync(intentsFile(of, key), 'utf8')))
    const tick = parting(a, b)
    options = { ...(await optionsOf('saw')), each: tick === null ? () => {} : redraw(tick, seed, arm.at(-1)) }
    if (tick === null) options.each.done = true
  } else if (/^split[01]$/.test(arm)) {
    swap = Number(arm.at(-1))
    options = { ...(await optionsOf(values.from)), perRider: splitSwitches({ knows: 'saw' }, swap) }
  } else options = await optionsOf(arm)
  const setup = heatSetup(course, { ...base, policy: 'mind' })
  const entries = setup.make()
  const report = values.watch && watcher(options, entries.brains)
  const { heat } = await runMindHeat(course, entries, {
    seed,
    rules,
    start: setup.start,
    fps: key.fps,
    engine,
    world,
    lines: setup.lines,
    lattice,
    brains: entries.brains,
    ...setup.options,
    ...options,
  })
  need(!arm.startsWith('redraw') || options.each.done, 'the riders never drew anew')
  if (report) appendFileSync(values.watch, JSON.stringify({ ...key, ...report() }) + '\n')
  if (swap !== null && values.riders) {
    const readers = new Set(gridHalves(heat.riders)[swap])
    const place = new Map(heat.standings().map((r, i) => [r.id, i + 1]))
    const falls = (id) => heat.events.filter((e) => e.kind === 'fall' && e.rider === id).length
    for (const r of heat.riders)
      appendFileSync(
        values.riders,
        [
          ...KEY.map((k) => key[k]),
          r.id,
          readers.has(r.id) ? 1 : 0,
          place.get(r.id),
          Math.round(r.finishedAt * 1000) / 1000,
          falls(r.id),
        ].join() + '\n',
      )
  }
  if (values.intents && values.keep.split(',').includes(arm)) {
    mkdirSync(values.intents, { recursive: true })
    writeFileSync(intentsFile(arm, key), JSON.stringify(heat.intents))
  }
  return heat
}

const MEASURES = NAMES.slice(5, -1)
let raced = 0
const began = Date.now()
const proved = {}
for (const rules of rulesets)
  for (const seed of seeds)
    for (const arm of arms) {
      const key = { arm, course: values.course, rules, fps: arm === 'control' ? 'none' : values.fps, seed }
      if (rows.has(keyOf(key))) continue
      // The arm with sight alone at the same number of turns.
      const sight = 'saw' + (/@\d$/.exec(arm)?.[0] ?? '')
      const saw = rows.get(keyOf({ ...key, arm: sight }))
      const same = values.fill && arm !== 'control' && arm !== sight && saw && Number(saw.strikes) === 0
      const spare = same && (proved[rules + arm] ?? 0) >= Number(values.prove)
      let row
      if (spare) row = { ...saw, ...key, filled: 1 }
      else {
        const heat = await race(arm, key)
        row = rowOf(key, heat)
        raced++
        appendFileSync(values.out + '.hash', KEY.map((k) => key[k]).join() + ',' + hashOf(heat) + '\n')
        if (same) {
          proved[rules + arm] = (proved[rules + arm] ?? 0) + 1
          for (const m of MEASURES)
            need(String(row[m]) === String(saw[m]), `${keyOf(key)}: ${m} differs from ${sight}`)
        }
      }
      rows.set(keyOf(key), row)
      appendFileSync(values.out, NAMES.map((n) => row[n]).join() + '\n')
    }
await world.free()
console.log(`${raced} heats in ${((Date.now() - began) / 1000).toFixed(0)} s`)
