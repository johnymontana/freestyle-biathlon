// The frozen rival policies, raced with no mind bound and digested tick by tick (#430). baseline, v2
// and v3 must not move: rider minds are compared against them, and a silent mind races as them. The
// golden heats catch a changed count or time; this catches one changed bit in one rider on one tick.
//
// The script races the heat code of any checkout, so the same measurement runs on two trees:
//   node scripts/relate/frozen-policies.mjs --root ../main --out main.json
//   node scripts/relate/frozen-policies.mjs --out here.json
//   node scripts/relate/frozen-policies.mjs --compare main.json here.json
// Without --out it races this tree against the saved fixture. Narrow any run with --configs v2,v3,
// --courses rising-wolf, --seeds 1,2 or --shard 1/2. --root is a checkout with its own scripts/.
//
// --write saves the fixture from --root, which must be named: a checkout of main, never the branch
// under review. Only a maintainer decides that a frozen policy may move.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const here = fileURLToPath(new URL('../..', import.meta.url))
export const fixture = join(here, 'tests', 'fixtures', 'frozen-policies.json')
export const SEEDS = [1, 2, 3, 4, 5]

// Two 32-bit FNV-1a hashes over words, from different starts, read as one 64-bit digest. A number
// goes in as its exact bits: portable maths (ADR 0045) makes them the same on every machine.
const view = new DataView(new ArrayBuffer(8))
class Digest {
  a = 0x811c9dc5
  b = 0x9e3779b9
  word(w) {
    this.a = Math.imul(this.a ^ w, 0x01000193)
    this.a ^= this.a >>> 15
    this.b = Math.imul(this.b ^ w, 0x85ebca6b)
    this.b ^= this.b >>> 13
  }
  number(x) {
    // One NaN for all: platforms differ in the bits of a NaN they compute.
    view.setFloat64(0, x === x ? x : NaN)
    this.word(view.getInt32(0))
    this.word(view.getInt32(4))
  }
  // Plain data to any depth, each value behind a mark of its type. Functions are left out.
  add(value, skip = none, seen = new Set()) {
    if (typeof value === 'number') return (this.word(1), this.number(value))
    if (typeof value === 'boolean') return this.word(value ? 2 : 3)
    if (value == null) return this.word(4)
    if (typeof value === 'string') {
      this.word(5 + 16 * value.length)
      for (let i = 0; i < value.length; i++) this.word(value.charCodeAt(i))
      return
    }
    if (typeof value !== 'object' || seen.has(value)) return
    seen.add(value)
    if (value instanceof Set || value instanceof Map) value = [...value]
    if (Array.isArray(value) || ArrayBuffer.isView(value)) {
      this.word(6 + 16 * value.length)
      for (const v of value) this.add(v, skip, seen)
    } else
      for (const k of Object.keys(value).sort())
        if (!skip.has(k) && typeof value[k] !== 'function')
          (this.add(k, skip, seen), this.add(value[k], skip, seen))
    seen.delete(value)
  }
  hex() {
    return [this.a, this.b].map((h) => (h >>> 0).toString(16).padStart(8, '0')).join('')
  }
}
const none = new Set()
const digest = (...values) => {
  const d = new Digest()
  for (const v of values) d.add(v)
  return d.hex()
}

// What a tick says of a rider: where it is, what it holds and what it pressed. Named, so a new
// field for the HUD or a pose does not read as a policy that moved.
const NUMBERS = [
  ...['d', 'x', 'v', 'speed', 'elapsed', 'score', 'boost', 'balance', 'tow', 'lift', 'tuck', 'turn', 'grade'],
  ...['rush', 'wind', 'protect', 'shoveWait', 'shoving', 'clock', 'cooldown', 'bpm', 'exertion', 'next'],
  ...['gates', 'streak', 'hits', 'bulls', 'fired', 'spares', 'tricks', 'stomps', 'woods', 'gems', 'passes'],
  ...['treeHits', 'falls', 'penalty', 'penalties'],
]
const FLAGS = ['boosting', 'launchReady', 'heldBack']
function sample(d, heat) {
  d.number(heat.clock)
  d.number(heat.ticks)
  for (const r of heat.riders) {
    const { race, input } = r
    for (const f of NUMBERS) d.number(race[f] ?? NaN)
    for (const f of FLAGS) d.word(race[f] ? 1 : 0)
    d.number(race.line ? race.line.i : -1)
    d.number(race.air ? race.air.t : -1)
    d.number(race.down ? race.down.t : -1)
    d.add(race.phase)
    d.add(race.chamber)
    d.number(r.thoughts ?? 0)
    d.add(r.tactic)
    d.number(input.steer)
    d.add([...input.keys].sort())
    d.add(input.aim)
  }
}

// Everything a tick holds, for comparing two trees in one run and never for the fixture: every own
// value of every rider's Race, whatever its name, but the course and its fixed features. The gates,
// crystals and animals are many and change seldom, so they are read once a second.
const FIXED = new Set(['course', 'ruleset', 'signatures', 'scrapes', 'flybys', 'climbs', 'setup'])
const MOST = new Set([...FIXED, 'items'])
const everything = (d, heat) => {
  const skip = heat.ticks % 60 ? MOST : FIXED
  for (const { race, input, tactic, shot } of heat.riders) {
    d.add(race, skip)
    d.add([input, tactic, shot])
  }
}

// The words shown for an event and its sound are presentation; the rest of the log is the race.
const said = ({ msg, sound, ...event }) => event

// Watches a heat: pass each to it after every update, then read result(heat). state covers every
// tick, log the events and splits, and end the finish: order, times, scores, ranges and the next draw
// of every rider's stream, which a policy that drew once more or once less would move. Reading end
// draws from the streams, so read it once, last.
export function frozenWatch({ deep = false } = {}) {
  const state = new Digest()
  const all = deep ? new Digest() : null
  return {
    each(heat) {
      sample(state, heat)
      if (deep) everything(all, heat)
    },
    result: (heat) => ({
      state: state.hex(),
      log: digest(heat.events.map(said), heat.splits),
      end: digest(
        heat.standings().map((r) => r.id),
        heat.riders.map((r) => [
          ...[r.id, r.lane, r.start, r.finishedAt, heat.netTime(r), r.race.score, r.towSeconds],
          ...[r.splits, r.race.rangeLog, r.random()],
        ]),
      ),
      ...(deep && { deep: all.hex() }),
    }),
  }
}

// The heats to race. settings go to heatSetup of ./heat-runner.mjs: eight riders, and for the cast
// normal difficulty under the heat director. The first three are the controls the minds are measured
// against; ?rules=1 races v3 on 1b and, with ?range=1, v2 on 1. golden races golden.mjs's
// own heat, and game startHeat's at the game's 90 Hz, with a player who presses nothing.
const cast = { riders: 8, difficulty: 'normal' }
export const CONFIGS = {
  baseline: { settings: { riders: 8, rules: '2' } },
  v2: { settings: { ...cast, policy: 'v2', rules: '2' } },
  v3: { settings: { ...cast, policy: 'v3', rules: '3' } },
  'v2-rules-1': { settings: { ...cast, policy: 'v2', rules: '1' } },
  'v3-rules-1b': { settings: { ...cast, policy: 'v3', rules: '1b' } },
  'baseline-rules-1': { settings: { riders: 8, rules: '1' } },
  'baseline-rules-3': { settings: { riders: 8, rules: '3' } },
  'rival-rules-1': { settings: { riders: 8, policy: 'rival', rules: '1' } },
  'v3-pursuit': { settings: { ...cast, policy: 'v3', rules: '3', format: 'pursuit', pursuit: 'par' } },
  'v3-showoff': { settings: { ...cast, policy: 'v3', rules: '3', format: 'showoff' } },
  'v2-game': { game: { policy: 'v2', rules: '2' } },
  'v3-game': { game: { policy: 'v3', rules: '3' } },
  golden: { golden: true },
}

// Opens a checkout's heat code: run(config, course id, seed) gives a heat's digests, golden() the
// golden heats' names, and inputs(course id) a digest of what the policies race on: the course, its
// baked lines and the cast.
export async function openTree(root = here, { deep = false } = {}) {
  const load = (path) => import(pathToFileURL(join(resolve(root), path)))
  const [runner, golden, geo, field, policies, race, personas] = await Promise.all(
    [
      'scripts/relate/heat-runner.mjs',
      'scripts/relate/golden.mjs',
      'src/geo.js',
      'src/rivals/field.js',
      'src/rivals/policy.js',
      'src/race.js',
      'src/rivals/personas.js',
    ].map(load),
  )
  const built = new Map()
  const course = (id) => {
    if (!built.has(id)) built.set(id, geo.makeCourse(runner.grid, id))
    return built.get(id)
  }
  function game(id, seed, { policy, rules }) {
    const watch = frozenWatch({ deep })
    const lines = runner.linesFor(course(id))
    const heat = field.startHeat(course(id), field.MAX_RIVALS, {
      ...{ seed, rules, lines, policy: policies[policy], difficulty: 'normal' },
    })
    const none = new Set()
    while (!heat.done && heat.clock < runner.LIMIT) {
      heat.update(race.SUBSTEP, none, 0)
      watch.each(heat)
    }
    if (!heat.done) throw new Error(`${id} seed ${seed}: the game's heat did not finish`)
    return watch.result(heat)
  }
  return {
    courses: geo.lines.map((l) => l.id),
    // Each golden heat as [name, course id, rules, format, policy].
    golden: () =>
      golden.goldenSets.flatMap(({ rules, policy, courses = geo.lines.map((l) => l.id) }) => [
        ...courses.map((id) => [`${id} ${policy} ${rules}`, id, rules, 'race', policy]),
        ...golden
          .formatHeatsFor(rules, policy)
          .map((f) => [`logan-pass ${policy} ${rules} ${f}`, 'logan-pass', rules, f, policy]),
      ]),
    runGolden([, id, rules, format, policy]) {
      const watch = frozenWatch({ deep })
      let last = null
      golden.summarise(course(id), rules, format, policy, (heat) => watch.each((last = heat)))
      return watch.result(last)
    },
    run(config, id, seed) {
      const { settings, game: played } = CONFIGS[config]
      if (played) return game(id, seed, played)
      const watch = frozenWatch({ deep })
      const { make, options, start } = runner.heatSetup(course(id), { seed, ...settings })
      const { rules } = settings
      const { heat } = runner.runHeat(course(id), make(), {
        ...{ seed, rules, start, each: watch.each },
        ...options,
      })
      return watch.result(heat)
    },
    inputs(id) {
      const { length, km, ranges, glades, pts, snow } = course(id)
      const across = [-8, -4, 0, 4, 8]
      const samples = []
      if (snow) for (let d = 0; d < length; d += 5) samples.push(across.map((x) => snow.sample(d, x)))
      return digest(...[length, km, ranges, glades, pts, samples], runner.linesFor(course(id)), personas.cast)
    },
  }
}

// One heat as the fixture keeps it, and what the parts are.
export const PARTS = ['state', 'log', 'end']
export const line = (result) => [...PARTS, ...(result.deep ? ['deep'] : [])].map((p) => result[p]).join(' ')
// The parts of a heat that differ between two lines, as words, or null when none does.
export function moved(was, now) {
  if (was === now) return null
  if (!was || !now) return was ? 'not raced' : 'not saved'
  const [a, b] = [was.split(' '), now.split(' ')]
  return [...PARTS, 'deep'].filter((p, i) => a[i] !== b[i]).join(', ')
}

// Races every heat asked for: { inputs: { course: digest }, heats: { config: { course or golden
// name: { seed: line } } } }. shard [k, n] takes every nth heat, so processes can share the work.
export async function race({ root, configs, courses, seeds = SEEDS, shard = [1, 1], deep = false }) {
  const tree = await openTree(root, { deep })
  const on = courses ?? tree.courses
  const heats = {}
  let k = 0
  const mine = () => k++ % shard[1] === shard[0] - 1
  const keep = (config, name, seed, result) => (((heats[config] ??= {})[name] ??= {})[seed] = line(result))
  for (const config of configs ?? Object.keys(CONFIGS)) {
    if (CONFIGS[config].golden) {
      for (const heat of tree.golden())
        if (on.includes(heat[1]) && mine()) keep(config, heat[0], 2026, tree.runGolden(heat))
    } else
      for (const id of on)
        for (const seed of seeds) if (mine()) keep(config, id, seed, tree.run(config, id, seed))
  }
  return { inputs: Object.fromEntries(on.map((id) => [id, tree.inputs(id)])), heats }
}

// Every raced heat that differs from the saved one, as [heat, parts]. Heats only saved are left to
// the caller, since most runs race a part of the matrix.
export function differences(saved, now) {
  const out = []
  for (const [config, names] of Object.entries(now.heats))
    for (const [name, seeds] of Object.entries(names))
      for (const [seed, heat] of Object.entries(seeds)) {
        const parts = moved(saved.heats[config]?.[name]?.[seed], heat)
        if (parts) out.push([`${config} ${name} seed ${seed}`, parts])
      }
  return out
}
export const count = ({ heats }) =>
  Object.values(heats)
    .flatMap((names) => Object.values(names))
    .reduce((n, seeds) => n + Object.keys(seeds).length, 0)

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))
// Shards' files as one.
const merge = (files) =>
  files.map(readJson).reduce((all, { inputs, heats }) => {
    Object.assign(all.inputs, inputs)
    for (const [config, names] of Object.entries(heats))
      for (const [name, seeds] of Object.entries(names))
        Object.assign(((all.heats[config] ??= {})[name] ??= {}), seeds)
    return all
  })

async function main(argv) {
  const at = (flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined)
  const list = (flag) => at(flag)?.split(',')
  const report = (saved, now) => {
    const out = differences(saved, now)
    for (const [heat, parts] of out) console.log(`${heat}: ${parts}`)
    for (const id of Object.keys(now.inputs))
      if (saved.inputs[id] !== now.inputs[id]) console.log(`${id}: the course, its lines or the cast differ`)
    console.log(`${count(now)} heats raced, ${out.length} differ`)
    process.exitCode = out.length ? 1 : 0
  }
  if (argv.includes('--compare')) {
    // Each side is one file, or its shards joined by commas.
    const [a, b] = argv.slice(argv.indexOf('--compare') + 1).map((s) => merge(s.split(',')))
    if (count(a) !== count(b)) throw new Error(`${count(a)} heats against ${count(b)}: race the same matrix`)
    return report(a, b)
  }
  const root = at('--root')
  if (argv.includes('--write') && !root)
    throw new Error('--write needs --root, a checkout of main: the fixture is never taken from a branch')
  const now = await race({
    root: root ?? here,
    configs: list('--configs'),
    courses: list('--courses'),
    seeds: list('--seeds')?.map(Number),
    shard: at('--shard')?.split('/').map(Number),
    deep: argv.includes('--deep'),
  })
  if (at('--out')) writeFileSync(at('--out'), JSON.stringify(now, null, 1) + '\n')
  else if (argv.includes('--write')) {
    const commit = execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
    writeFileSync(fixture, JSON.stringify({ commit, ...now }, null, 1) + '\n')
    console.log(`wrote ${count(now)} heats from ${commit}`)
  } else if (!existsSync(fixture)) throw new Error(`no fixture at ${fixture}`)
  else report(readJson(fixture), now)
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2))
