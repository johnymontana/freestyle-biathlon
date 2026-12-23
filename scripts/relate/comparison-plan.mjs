// Plans for compare.mjs. Keep seed order even with a non-monotone list. When learning
// is on it determines which heats each rider remembers.
import { BLIND_MAP } from '../../src/relate/map.js'
import { KNOWS, TEACH, entrances, trunkMemory } from './stand-in.mjs'
import { newsArms } from './news.mjs'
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

// The candidate mind steers by what it learned: round trunks it knows were struck, and early to the side of
// a fork its jump would carry it past. It takes no lane for the prices every rider starts with or for
// believed ice and wells, and never refuses a fork. Its rows come from ./stand-in.mjs. knows and teach
// say how it comes to know a trunk, and late: 'off' lets it use what a turn perceives on that same turn.
// payoffs: 'off' keeps it from acting on learned payoffs. entry says who lines up for a fork: all, only
// a rider that finds the way clear, only one that also has a rival to catch, or nobody.
export const CANDIDATE_FLAGS = { knows: 'saw', teach: 'falls', payoffs: 'on', late: 'on', entry: 'all' }
const CHOICES = {
  knows: KNOWS,
  teach: TEACH,
  payoffs: ['on', 'off'],
  late: ['on', 'off'],
  entry: ['all', 'clear', 'chase', 'off'],
}
const ENTRIES = {
  all: entrances,
  clear: (heat) => entrances(heat, { clear: true }),
  chase: (heat) => entrances(heat, { chase: true }),
  off: null,
}
const memory =
  ({ knows, teach, late, read }) =>
  (heat) =>
    trunkMemory(heat, { knows, teach, read, late: late === 'on' })

// Arms that each change one thing in the candidate. present is the mind as it is without --candidate.
function around({ knows, teach, payoffs, late }) {
  const arms = {
    trunks: { trunks: memory({ knows, teach, late, read: false }) },
    entry: { entry: null },
    hazards: { hazards: true },
    present: {
      routes: true,
      hazards: true,
      veto: true,
      trunks: null,
      entry: null,
      ...(payoffs === 'off' && { payoffs: true }),
    },
  }
  for (const level of KNOWS) arms['knows-' + level] = { trunks: memory({ knows: level, teach, late }) }
  for (const what of TEACH) arms['teach-' + what] = { trunks: memory({ knows, teach: what, late }) }
  for (const when of CHOICES.late) arms['late-' + when] = { trunks: memory({ knows, teach, late: when }) }
  for (const who of CHOICES.entry) arms['entry-' + who] = { entry: ENTRIES[who] }
  return arms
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
// The switches openMinds takes for one rider (perRider). An arm with any other cannot be split.
const PER_RIDER = ['map', 'routes', 'payoffs', 'trials', 'luck']
const SPLITS = Object.keys(SWITCHES).filter((name) =>
  Object.keys(SWITCHES[name]).every((key) => PER_RIDER.includes(key)),
)

function armNames(option, list, allowed, map) {
  const names = list === undefined ? [] : list.split(',')
  if (new Set(names).size !== names.length || names.some((name) => !allowed.includes(name)))
    throw new Error(`--${option} expects distinct names from ${allowed}`)
  for (const feature of ['map', 'knowledge', 'what-if'])
    if (names.includes(feature) && map !== 'on') throw new Error(`--${option} ${feature} requires --map on`)
  return names
}

// Each comparison switches off just one decision. Keep the private graph available
// to the other decisions. Each arm gets a separate session over the same ordered heats.
export function comparisonArms({ ablate, learning, map, candidate = 'off', ...rest }) {
  const flags = { ...CANDIDATE_FLAGS }
  for (const [name, allowed] of Object.entries(CHOICES)) {
    if (rest[name] === undefined) continue
    if (candidate !== 'on') throw new Error(`--${name} requires --candidate on`)
    if (!allowed.includes(rest[name])) throw new Error(`--${name} must be one of ${allowed}`)
    flags[name] = rest[name]
  }
  const arounds = around(flags)
  const switches = { ...SWITCHES, ...arounds, ...newsArms(ablate, candidate) }
  const names = armNames('ablate', ablate, Object.keys(switches), map)
  if (names.includes('learning') && learning !== 'on')
    throw new Error('--ablate learning requires --learning on')
  for (const name of names)
    if (Object.hasOwn(arounds, name) && candidate !== 'on')
      throw new Error('--ablate ' + name + ' requires --candidate on')
  const same = Object.fromEntries(
    ['knows', 'teach', 'late', 'entry'].map((flag) => [flag + '-' + flags[flag], flag]),
  )
  if (flags.payoffs === 'off') same.payoffs = 'payoffs'
  if (flags.entry === 'off') same.entry = 'entry'
  // What is told is there at once either way, and covers all a rider perceives.
  if (flags.knows === 'heard') same['late-on'] = same['late-off'] = 'knows'
  // A rider is past every trunk it struck itself, so rows of its own strikes are never ahead of it.
  if (flags.knows === 'own')
    for (const name of ['trunks', 'teach-falls', 'teach-strikes', 'late-on', 'late-off']) same[name] = 'knows'
  for (const name of names)
    if (candidate === 'on' && Object.hasOwn(same, name))
      throw new Error(
        `--ablate ${name} is the candidate itself under --${same[name]} ${flags[same[name]]}: it would race the same heats twice`,
      )
  if (names.includes('entry') && names.includes('entry-off'))
    throw new Error('--ablate entry and entry-off are one arm: it would race the same heats twice')
  const steers = {
    routes: false,
    hazards: false,
    veto: false,
    entry: ENTRIES[flags.entry],
    trunks: memory(flags),
    ...(flags.payoffs === 'off' && { payoffs: false }),
  }
  return Object.fromEntries(
    ['mind', ...names].map((name) => [
      name,
      {
        map: map === 'on',
        learning: learning === 'on' ? {} : null,
        ...(candidate === 'on' && steers),
        ...switches[name],
      },
    ]),
  )
}

// The features raced as a split field, each with the switches a rider has when it is off. They are
// the ones the arm of that name sets for the whole field.
export function splitArms({ split, learning, map }) {
  const names = armNames('split', split, SPLITS, map)
  // A rider would carry what it learned with the feature on into the heat where it is off.
  if (names.length && learning === 'on') throw new Error('--split requires --learning off')
  return Object.fromEntries(names.map((name) => [name, { ...SWITCHES[name] }]))
}

// Accept saved v2 and all-on observations only for the same inputs and code, even in
// a worktree with uncommitted changes. Worker count and requested ablations may differ, and so may
// the plans and records of what CI measures, which no heat reads.
const RECORDS = [
  'scripts/relate/measure-plan.json',
  'scripts/relate/experiment-plan.json',
  'scripts/relate/held-out-blocks.json',
]
export function baselineKey(
  { courses, riders, rules, difficulty, senses, map, learning, fps, candidate, ...flags },
  seeds,
  root = new URL('../../', import.meta.url),
) {
  const digest = createHash('sha256')
  // A flag of the candidate left out is the same as its default.
  const steers = Object.entries(CANDIDATE_FLAGS).map(([name, usual]) => flags[name] ?? usual)
  const about = { courses, riders, rules, difficulty, senses, map, learning, fps, candidate, steers, seeds }
  digest.update(JSON.stringify(about))
  const inputs = ['pnpm-lock.yaml', 'src/assets/geo/glacier.bin']
  for (const dir of ['src', 'scripts/relate']) {
    for (const file of readdirSync(new URL(dir, root), { recursive: true }))
      if (/\.(m?js|json)$/.test(file)) inputs.push(dir + '/' + file)
  }
  for (const path of inputs.filter((p) => !RECORDS.includes(p)).sort())
    digest.update(path).update(readFileSync(new URL(path, root)))
  return digest.digest('hex')
}
