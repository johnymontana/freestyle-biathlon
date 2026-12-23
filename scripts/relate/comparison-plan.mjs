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

// Each comparison switches off just one decision. Keep the private graph available
// to the other decisions. Each arm gets a separate session over the same ordered heats.
export function comparisonArms({ ablate, learning, map }) {
  const switches = {
    map: { routes: false },
    knowledge: { map: BLIND_MAP },
    // A second all-on race shows variation due to real engine timings.
    repeat: {},
    payoffs: { payoffs: false },
    'what-if': { trials: false },
    learning: { learning: null },
    hazards: { hazards: false },
    feelings: { feelings: false },
    recover: { recover: false },
    // Every source of an intent off, so each rider races as the control.
    bare: { routes: false, trials: false, payoffs: false, hazards: false, feelings: false, recover: false },
  }
  const names = ablate === undefined ? [] : ablate.split(',')
  if (new Set(names).size !== names.length || names.some((name) => !Object.hasOwn(switches, name)))
    throw new Error('--ablate expects distinct names from ' + Object.keys(switches).join(','))
  if (names.includes('learning') && learning !== 'on')
    throw new Error('--ablate learning requires --learning on')
  for (const feature of ['map', 'knowledge', 'what-if'])
    if (names.includes(feature) && map !== 'on') throw new Error('--ablate ' + feature + ' requires --map on')
  return Object.fromEntries(
    ['mind', ...names].map((name) => [
      name,
      {
        map: map === 'on',
        learning: learning === 'on' ? {} : null,
        ...switches[name],
      },
    ]),
  )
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
