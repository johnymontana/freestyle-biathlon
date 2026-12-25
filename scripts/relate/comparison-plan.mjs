// Plans for compare.mjs. Keep seed order even with a non-monotone list. When learning
// is on it determines which heats each rider remembers.
import { BLIND_MAP } from '../../src/relate/map.js'
import { KNOWS, TEACH, entrances, trunkMemory } from './stand-in.mjs'
import { KNOWS as MINDS_KNOW, MIND } from '../../src/relate/minds.js'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'

export function seedList({ seeds, 'seed-start': first, 'seed-list': list }) {
  const valid = (n) => Number.isInteger(n) && n > 0 && n <= 0xffffffff
  if (list !== undefined) {
    if (first !== undefined || seeds !== undefined)
      throw new Error('--seed-list cannot be used with --seed-start or --seeds')
    const order = list.split(',').map(Number)
    if (!order.every(valid) || new Set(order).size !== order.length)
      throw new Error('--seed-list must name distinct positive 32-bit integers')
    return order
  }
  const start = Number(first ?? 1)
  const count = Number(seeds ?? 100)
  if (!valid(start) || !valid(count) || !valid(start + count - 1))
    throw new Error('seeds must be positive 32-bit integers')
  return Array.from({ length: count }, (_, i) => start + i)
}

// The minds a comparison can put in its mind column. built is the one openMinds opens by default: a rider
// goes round a tree its own graph says was struck, and nothing else on its map steers it. present is the
// one before it, which steered by everything the built one leaves off. An arm around the built mind takes
// every option it depends on from openMinds' own MIND, so what is measured is what the game races. PRESENT
// and LEFT_OFF name theirs here, so that a change of MIND cannot change what the past experiments raced.
export const PRESENT = Object.freeze({
  knows: 'none',
  routes: true,
  payoffs: true,
  trials: true,
  hazards: true,
  veto: true,
})
const LEFT_OFF = Object.freeze({ routes: false, payoffs: false, trials: false, hazards: false, veto: false })
export const BUILT_FLAGS = Object.freeze({ knows: MIND.knows, teach: MIND.teach })
// --map sets map, and no arm of the built mind but placebo names history or luck.
const { map: _map, history: _history, luck: _luck, ...BUILT_STEERS } = MIND
const BUILT = { knows: MINDS_KNOW, teach: TEACH }

// The candidate mind stands in for the built one with rows from ./stand-in.mjs in place of the graph's.
// It steers by what it learned: round trunks it knows were struck, and early to the side of a fork its
// jump would carry it past. It takes no lane for the prices every rider starts with or for believed ice
// and wells, and never tries or refuses a fork. knows and teach say how it comes to know a trunk, and
// late: 'off' lets it use what a turn perceives on that same turn. payoffs: 'off' keeps it from acting
// on learned payoffs. entry says who lines up for a fork: all, only a rider that finds the way clear, only
// one that also has a rival to catch, or nobody.
export const CANDIDATE_FLAGS = { knows: 'saw', teach: 'falls', payoffs: 'on', late: 'on', entry: 'all' }
const CHOICES = {
  knows: KNOWS,
  teach: TEACH,
  payoffs: ['on', 'off'],
  late: ['on', 'off'],
  entry: ['all', 'clear', 'chase', 'off'],
}
// A source is a function that opens its rows for one heat. Its name says in a report what it gives.
// learns, for a source of trunks, is what decides its rows (inEffect below).
const named = (name, source, learns) =>
  Object.assign(Object.defineProperty(source, 'name', { value: name }), learns && { learns })
const ENTRIES = {
  all: named('entrances for all', (heat) => entrances(heat)),
  clear: named('entrances for clear', (heat) => entrances(heat, { clear: true })),
  chase: named('entrances for chase', (heat) => entrances(heat, { chase: true })),
  off: null,
}
const memory = ({ knows, teach, late, read = true }) =>
  named(
    read ? `stand-in trunks, knows ${knows}, teach ${teach}, late ${late}` : 'stand-in trunks, none read',
    (heat) =>
      // Its rows are the ones the experiments raced, not rounded and merged as the graph's are.
      trunkMemory(heat, { knows, teach, read, late: late === 'on', asRaced: true }),
    { knows, teach, late, read },
  )

// Arms that each change one thing in the candidate. present is the mind of PRESENT.
function around({ knows, teach, late }) {
  const arms = {
    trunks: { trunks: memory({ knows, teach, late, read: false }) },
    entry: { entry: null },
    hazards: { hazards: true },
    present: { ...PRESENT, trunks: null, entry: null },
  }
  for (const level of KNOWS) arms['knows-' + level] = { trunks: memory({ knows: level, teach, late }) }
  for (const what of TEACH) arms['teach-' + what] = { trunks: memory({ knows, teach: what, late }) }
  for (const when of CHOICES.late) arms['late-' + when] = { trunks: memory({ knows, teach, late: when }) }
  for (const who of CHOICES.entry) arms['entry-' + who] = { entry: ENTRIES[who] }
  return arms
}

// Arms that each change one thing in the built mind.
const AROUND_BUILT = {
  trunks: { knows: 'none' },
  ...Object.fromEntries(MINDS_KNOW.filter((k) => k !== 'none').map((k) => ['knows-' + k, { knows: k }])),
  ...Object.fromEntries(TEACH.map((what) => ['teach-' + what, { teach: what }])),
  present: PRESENT,
}

// What each arm switches off.
const SWITCHES = {
  map: { routes: false },
  knowledge: { map: BLIND_MAP },
  // The same heat again. It must come out the same, paced or not: headless minds keep no real time.
  repeat: {},
  // Nothing is off, but the minds draw other random numbers, so any difference is chance. This is
  // a floor under the noise of the other arms, which can disturb a heat more than new draws do.
  placebo: { luck: 0x5bd1e995 },
  payoffs: { payoffs: false },
  'what-if': { trials: false },
  learning: { learning: null },
}
const CANDIDATE_ARMS = Object.keys(around(CANDIDATE_FLAGS))

// What the arms that switch off a part of the present mind would switch off in the built one: nothing. The
// candidate leaves the same parts off, but for payoffs, which have a flag there.
const OFF_ALREADY = {
  map: 'the lanes along its map',
  knowledge: 'what its map says beyond the public prices',
  payoffs: 'acting on what a tactic earned',
  'what-if': 'the trial of a shortcut',
}

// The switches openMinds takes for one rider (perRider). An arm with any other cannot be split.
const PER_RIDER = ['map', 'routes', 'payoffs', 'trials', 'knows', 'teach', 'luck']
const splittable = (switches) =>
  Object.keys(switches).filter((name) => Object.keys(switches[name]).every((key) => PER_RIDER.includes(key)))

// elsewhere says what an arm of another mind needs, for the message about one given here.
function armNames(option, list, allowed, map, elsewhere) {
  const names = list === undefined ? [] : list.split(',')
  if (elsewhere)
    for (const name of names)
      if (!allowed.includes(name) && (Object.hasOwn(AROUND_BUILT, name) || CANDIDATE_ARMS.includes(name)))
        throw new Error(`--${option} ${name} ${elsewhere}`)
  if (new Set(names).size !== names.length || names.some((name) => !allowed.includes(name)))
    throw new Error(`--${option} expects distinct names from ${allowed}`)
  for (const feature of ['map', 'knowledge', 'what-if'])
    if (names.includes(feature) && map !== 'on') throw new Error(`--${option} ${feature} requires --map on`)
  return names
}

// Refuses the arms that switch off a part the mind column leaves off already.
function refuseOff(option, names, where) {
  for (const name of names)
    if (Object.hasOwn(OFF_ALREADY, name))
      throw new Error(
        `--${option} ${name} would race the same heats twice: ${OFF_ALREADY[name]} is off ${where}. It switches off a part of --mind present`,
      )
}
// The candidate acts on payoffs unless its flag says not to.
function refuseOffCandidate(option, names, payoffs) {
  if (payoffs === 'off' && names.includes('payoffs'))
    throw new Error(
      `--${option} payoffs is the candidate itself under --payoffs off: it would race the same heats twice`,
    )
  refuseOff(
    option,
    names.filter((name) => name !== 'payoffs'),
    'in the candidate',
  )
}

// What an arm's switches come to in a heat, as text: two arms with the same text race the same heats.
function inEffect({ map, learning, knows, teach, trunks = null, entry = null, ...steers }) {
  const { read = true, ...learns } = trunks?.learns ?? { knows, teach }
  // The two lowest levels never give a rider a tree ahead, and then it makes no difference what teaches.
  const none = !read || learns.knows === 'none' || learns.knows === 'own'
  // What is told is there at once either way, and covers all a rider perceives.
  if (learns.knows === 'heard') delete learns.late
  const rows = none ? 'none' : { from: trunks ? 'stand-in' : 'graph', ...learns }
  const others = Object.entries(steers).sort(([a], [b]) => (a < b ? -1 : 1))
  return JSON.stringify({ map, learning: !!learning, rows, entry: entry?.name ?? null, others })
}

// Refuses an arm whose switches come to the mind column's, and two arms whose switches come to the same,
// so that no list of such arms has to be kept. arms: every switch of each arm, in the order of the arms'
// table, and column those of the mind column. repeat races the column again on purpose.
function refuseEqual(option, column, arms) {
  const raced = new Map([[inEffect(column), [null, column]]])
  const ownOnly = (arm) => (arm.trunks?.learns ?? arm).knows === 'own'
  for (const [name, arm] of Object.entries(arms)) {
    if (name === 'repeat') continue
    const effect = inEffect(arm)
    if (!raced.has(effect)) {
      raced.set(effect, [name, arm])
      continue
    }
    const [twin, other] = raced.get(effect)
    const why = ownOnly(arm) || ownOnly(other) ? ': a rider is past every tree it struck itself' : ''
    throw new Error(
      twin === null
        ? `--${option} ${name} is the mind column itself as its flags set it, and would race the same heats twice${why}`
        : `--${option} ${twin} and ${name} race the same heats twice${why}. Keep ${twin} and leave out ${name}`,
    )
  }
}

// The settings of the built mind that a command gives, each checked.
function builtFlags(mind, given) {
  if (mind !== undefined && !['built', 'present'].includes(mind))
    throw new Error('--mind must be one of built,present')
  const flags = { ...BUILT_FLAGS }
  for (const [name, allowed] of Object.entries(BUILT)) {
    if (given[name] === undefined) continue
    if (mind === 'present') throw new Error(`--${name} is a setting of the built mind, not of --mind present`)
    if (!allowed.includes(given[name])) throw new Error(`--${name} must be one of ${allowed}`)
    flags[name] = given[name]
  }
  return flags
}

// The mind compare.mjs puts in its mind column when a command names none: undefined with the candidate there.
export const columnMind = ({ candidate = 'off', mind }) => mind ?? (candidate === 'off' ? 'built' : undefined)

// Each comparison changes just one decision. Keep the private graph available
// to the other decisions. Each arm gets a separate session over the same ordered heats.
// mind: 'built' or 'present', for the mind column without a candidate. Left out, an arm holds only what
// it changes and no arm is refused for changing nothing: for a caller that lays the arms over a mind of
// its own, or that only checks their names.
export function comparisonArms({ ablate, learning, map, candidate = 'off', mind, ...rest }) {
  if (candidate === 'on' && mind !== undefined) throw new Error('--mind cannot be used with --candidate on')
  const column = candidate === 'on' ? aroundCandidate(rest) : aroundBuilt(mind, rest)
  // openMinds gives no field a rememberLearning(), so runMindHeat would throw at the first heat.
  if (column.whole && learning === 'on')
    throw new Error(
      '--learning on cannot race: no mind in this build keeps what it learned from one heat to the next',
    )
  const switches = { ...SWITCHES, ...column.arms }
  const known = Object.keys(switches)
  const names = armNames('ablate', ablate, known, map, column.only)
  if (names.includes('learning') && learning !== 'on')
    throw new Error('--ablate learning requires --learning on')
  column.refuse('ablate', names)
  if (column.needsMap && names.includes('present') && map !== 'on')
    throw new Error('--ablate present requires --map on')
  const steers = (name) => ({
    map: map === 'on',
    learning: learning === 'on' ? {} : null,
    ...column.steers,
    ...switches[name],
  })
  const arms = Object.fromEntries(['mind', ...names].map((name) => [name, steers(name)]))
  if (column.whole) refuseEqual('ablate', arms.mind, inOrder(known, names, steers))
  return arms
}
const inOrder = (known, names, steers) =>
  Object.fromEntries(known.filter((name) => names.includes(name)).map((name) => [name, steers(name)]))

function aroundBuilt(mind, given) {
  for (const name of ['payoffs', 'late', 'entry'])
    if (given[name] !== undefined) throw new Error(`--${name} requires --candidate on`)
  const flags = builtFlags(mind, given)
  return {
    arms: mind === 'present' ? {} : AROUND_BUILT,
    only: mind === 'present' ? 'requires --mind built' : 'requires --candidate on',
    needsMap: true,
    // Without a mind the switches are not all there to compare.
    whole: mind !== undefined,
    steers:
      mind === 'built'
        ? { ...BUILT_STEERS, ...flags }
        : mind === 'present'
          ? { ...PRESENT, trunks: null, entry: null }
          : {},
    refuse: (option, names) => mind === 'built' && refuseOff(option, names, 'by default now'),
  }
}

function aroundCandidate(given) {
  const flags = { ...CANDIDATE_FLAGS }
  for (const [name, allowed] of Object.entries(CHOICES)) {
    if (given[name] === undefined) continue
    if (!allowed.includes(given[name])) throw new Error(`--${name} must be one of ${allowed}`)
    flags[name] = given[name]
  }
  return {
    arms: around(flags),
    whole: true,
    refuse: (option, names) => refuseOffCandidate(option, names, flags.payoffs),
    steers: {
      ...LEFT_OFF,
      // Its rows take the place of what its graph would learn.
      knows: 'none',
      payoffs: flags.payoffs === 'on',
      entry: ENTRIES[flags.entry],
      trunks: memory(flags),
    },
  }
}

// The features raced as a split field, each with the switches a rider has when it is off, or has in place
// of the other half's. They are the ones the arm of that name sets for the whole field.
export function splitArms({ split, learning, map, candidate = 'off', mind, ...rest }) {
  const switches = candidate === 'on' || mind === 'present' ? SWITCHES : { ...SWITCHES, ...AROUND_BUILT }
  const known = splittable(switches)
  const names = armNames('split', split, known, map)
  // A rider would carry what it learned with the feature on into the heat where it is off.
  if (names.length && learning === 'on') throw new Error('--split requires --learning off')
  if (names.length) {
    const column = candidate === 'on' ? aroundCandidate(rest) : aroundBuilt(mind, rest)
    column.refuse('split', names)
    const steers = (name) => ({ map: map === 'on', learning: null, ...column.steers, ...switches[name] })
    if (column.whole) refuseEqual('split', steers(), inOrder(known, names, steers))
  }
  return Object.fromEntries(names.map((name) => [name, { ...switches[name] }]))
}

// The switches as they are raced, for a report: a source by its name, and learning, whose session fills up
// as the heats go by, by whether there is one.
const said = (switches) =>
  Object.fromEntries(
    Object.entries(switches).map(([name, value]) => [
      name,
      name === 'learning' ? value !== null : typeof value === 'function' ? value.name : value,
    ]),
  )
const eachSaid = (arms) => Object.fromEntries(Object.entries(arms).map(([name, arm]) => [name, said(arm)]))
// What a report says of the minds raced, from comparisonArms and splitArms. mind and each of arms hold every
// switch of openMinds' MIND, with its own default for one that the arm leaves out, as runMindHeat races it.
// An entry of splitChanges holds only what it changes in the mind column for half the field.
const whole = (arm) => ({ ...MIND, ...arm })
export const racedSwitches = ({ mind, ...arms }, split = {}) => ({
  mind: said(whole(mind)),
  arms: eachSaid(Object.fromEntries(Object.entries(arms).map(([name, arm]) => [name, whole(arm)]))),
  splitChanges: eachSaid(split),
})

// Accept saved v2 and all-on observations only for the same inputs and code, even in
// a worktree with uncommitted changes. Worker count and requested ablations may differ, and so may
// the plans and records of what CI measures, which no heat reads.
const RECORDS = [
  'scripts/relate/measure-plan.json',
  'scripts/relate/experiment-plan.json',
  'scripts/relate/held-out-blocks.json',
]
const REPO = new URL('../../', import.meta.url)
function hashCode(digest, root) {
  const inputs = ['pnpm-lock.yaml', 'src/assets/geo/glacier.bin']
  for (const dir of ['src', 'scripts/relate']) {
    for (const file of readdirSync(new URL(dir, root), { recursive: true }))
      if (/\.(m?js|json)$/.test(file)) inputs.push(dir + '/' + file)
  }
  for (const path of inputs.filter((p) => !RECORDS.includes(p)).sort())
    digest.update(path).update(readFileSync(new URL(path, root)))
  return digest.digest('hex')
}
// The code alone, for results of other seeds or settings that must be of one code (effects.mjs).
export const codeDigest = (root = REPO) => hashCode(createHash('sha256'), root)
export function baselineKey(
  { courses, riders, rules, difficulty, senses, map, learning, fps, candidate, mind = 'built', ...flags },
  seeds,
  root = REPO,
) {
  const digest = createHash('sha256')
  // Which mind it was and how it learns. A flag left out is the same as its default.
  const usual = candidate === 'on' ? CANDIDATE_FLAGS : mind === 'built' ? BUILT_FLAGS : {}
  const steers = Object.entries(usual).map(([name, value]) => [name, flags[name] ?? value])
  const column = candidate === 'on' ? 'candidate' : mind
  const about = { courses, riders, rules, difficulty, senses, map, learning, fps, column, steers, seeds }
  digest.update(JSON.stringify(about))
  return hashCode(digest, root)
}
