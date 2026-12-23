// Plans for compare.mjs. Keep seed order even with a non-monotone list. When learning
// is on it determines which heats each rider remembers.
import { BLIND_MAP } from '../../src/relate/map.js'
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
export function comparisonArms({ ablate, learning, map }) {
  const names = armNames('ablate', ablate, Object.keys(SWITCHES), map)
  if (names.includes('learning') && learning !== 'on')
    throw new Error('--ablate learning requires --learning on')
  return Object.fromEntries(
    ['mind', ...names].map((name) => [
      name,
      {
        map: map === 'on',
        learning: learning === 'on' ? {} : null,
        ...SWITCHES[name],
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
// the records of what CI measured, which no heat reads.
const RECORDS = ['scripts/relate/measure-plan.json', 'scripts/relate/held-out-blocks.json']
export function baselineKey(
  { courses, riders, rules, difficulty, senses, map, learning, fps },
  seeds,
  root = new URL('../../', import.meta.url),
) {
  const digest = createHash('sha256')
  digest.update(JSON.stringify({ courses, riders, rules, difficulty, senses, map, learning, fps, seeds }))
  const inputs = ['pnpm-lock.yaml', 'src/assets/geo/glacier.bin']
  for (const dir of ['src', 'scripts/relate']) {
    for (const file of readdirSync(new URL(dir, root), { recursive: true }))
      if (/\.(m?js|json)$/.test(file)) inputs.push(dir + '/' + file)
  }
  for (const path of inputs.filter((p) => !RECORDS.includes(p)).sort())
    digest.update(path).update(readFileSync(new URL(path, root)))
  return digest.digest('hex')
}
