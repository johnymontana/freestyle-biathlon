// The frozen rival policies (#430): baseline, v2 and v3 with no mind bound race exactly as the saved
// digests, which scripts/relate/frozen-policies.mjs took from main. This races a part of the
// fixture; the script with no arguments races all of it.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  CONFIGS,
  SEEDS,
  count,
  differences,
  fixture,
  openTree,
  race,
} from '../scripts/relate/frozen-policies.mjs'

const saved = JSON.parse(readFileSync(fixture, 'utf8'))

// The heats raced here. The two controls on five courses, from the gentlest range to the
// steepest, the baseline field on two, and every other configuration but the golden heats, which
// tests/golden-heats.test.js races, on one.
const CONTROLS = ['logan-pass', 'two-medicine', 'lake-mcdonald', 'garden-wall', 'rising-wolf']
const heats = [
  { configs: ['v2', 'v3'], courses: CONTROLS, seeds: [1] },
  { configs: ['baseline'], courses: ['two-medicine', 'rising-wolf'], seeds: [2] },
  {
    configs: Object.keys(CONFIGS).filter((c) => !['v2', 'v3', 'baseline', 'golden'].includes(c)),
    courses: ['rising-wolf'],
    seeds: [3],
  },
]

const why = (out, moved) =>
  [
    'The frozen rival policies must not move: a heat with no mind bound no longer races as it did on main.',
    ...out.map(([heat, parts]) => `  ${heat}: ${parts}`),
    ...(moved.length
      ? [
          `The course, its baked lines or the cast changed too (${moved.join(', ')}), which moves a heat by itself.`,
        ]
      : ['The courses, their baked lines and the cast are as saved, so the race or a policy changed.']),
    'Make the change behind a mind, a new policy or a new rules version instead. tests/fixtures/frozen-policies.json',
    'is rewritten only on a maintainer decision, from a checkout that holds it:',
    '  node scripts/relate/frozen-policies.mjs --root <checkout> --write',
    'node scripts/relate/frozen-policies.mjs races the whole fixture.',
  ].join('\n')

test('the fixture holds every configuration on every course and seed, from one commit', async () => {
  const tree = await openTree()
  assert.match(saved.commit, /^[0-9a-f]{40}$/)
  assert.deepEqual(Object.keys(saved.heats), Object.keys(CONFIGS))
  for (const [config, names] of Object.entries(saved.heats)) {
    const golden = !!CONFIGS[config].golden
    assert.deepEqual(Object.keys(names), golden ? tree.golden().map(([name]) => name) : tree.courses, config)
    for (const [name, seeds] of Object.entries(names))
      assert.deepEqual(Object.keys(seeds).map(Number), golden ? [2026] : SEEDS, `${config} ${name}`)
  }
})

test('with no mind bound, the frozen policies race exactly as on main', async () => {
  const out = []
  const moved = new Set()
  let raced = 0
  for (const part of heats) {
    const now = await race(part)
    raced += count(now)
    out.push(...differences(saved, now))
    for (const [id, inputs] of Object.entries(now.inputs)) if (inputs !== saved.inputs[id]) moved.add(id)
  }
  assert.equal(raced, 21)
  assert.ok(!out.length, why(out, [...moved]))
})
