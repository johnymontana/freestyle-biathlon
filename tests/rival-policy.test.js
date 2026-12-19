import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { makeCourse } from '../src/geo.js'
import { Heat } from '../src/heat.js'
import { baseline } from '../src/rivals/policy.js'
import { grid } from './grid.js'

const dt = 1 / 60
const persona = (over = {}) => ({
  skill: 0.7,
  risk: 0.5,
  aggression: 0.5,
  accuracy: 0.8,
  flair: 0.5,
  ...over,
})
const entries = (n, over = (i) => persona()) =>
  Array.from({ length: n }, (_, i) => ({
    id: 'r' + i,
    name: 'Rider ' + i,
    persona: over(i),
    drive: baseline(over(i)),
  }))

function run(heat) {
  for (let k = 0; k < 400 / dt && !heat.done; k++) heat.update(dt, new Set(), 0)
  return heat
}

for (const id of ['logan-pass', 'rising-wolf'])
  test(`eight baseline riders finish ${id} under 180 s`, () => {
    const heat = run(
      new Heat(
        makeCourse(grid, id),
        entries(8, (i) => persona({ skill: 0.45 + i * 0.07 })),
        { seed: 3 },
      ),
    )
    assert.ok(heat.done)
    for (const r of heat.riders) assert.ok(r.finishedAt < 180, `${r.id} ${r.finishedAt}`)
  })

test('a risk 0.9 rider takes more forest forks than a risk 0.1 rider over 10 seeds', () => {
  const course = makeCourse(grid, 'rising-wolf')
  const forks = (risk) => {
    let woods = 0
    for (let seed = 1; seed <= 10; seed++)
      woods += run(
        new Heat(
          course,
          entries(1, () => persona({ risk })),
          { seed },
        ),
      ).riders[0].race.woods
    return woods
  }
  assert.ok(forks(0.9) > forks(0.1))
})

test('the policy uses only rider.random, so a throwing Math.random breaks nothing', () => {
  const real = Math.random
  Math.random = () => {
    throw new Error('Math.random called')
  }
  try {
    assert.ok(run(new Heat(makeCourse(grid, 'logan-pass'), entries(4), { seed: 2 })).done)
  } finally {
    Math.random = real
  }
})

test('heats.mjs writes byte-identical output for one course and seed', () => {
  const dir = mkdtempSync(join(tmpdir(), 'heats-'))
  const write = (name) => {
    const out = join(dir, name)
    execFileSync(
      process.execPath,
      ['scripts/relate/heats.mjs', '--courses', 'logan-pass', '--riders', '4', '--seeds', '1', '--out', out],
      { stdio: 'ignore' },
    )
    return readFileSync(out)
  }
  const a = write('a.json')
  assert.deepEqual(a, write('b.json'))
  assert.equal(JSON.parse(a).heats.length, 1)
})
