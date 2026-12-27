// The mind that is measured must be the mind the game races. What steers it is set once, in MIND of
// src/relate/minds.js. These tests hold the game, the headless runner and the comparison to that.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { course, engine, entries, lattice, lines, world } from './minds.js'
import { comparisonArms } from '../scripts/relate/comparison-plan.mjs'
import { runMindHeat } from '../scripts/relate/minds-runner.mjs'
import { Heat } from '../src/heat.js'
import { MIND, openMinds } from '../src/relate/minds.js'

// Written out here on purpose. Whoever changes what the game races changes it in both places, and races
// the comparison again.
const RACED = {
  map: true,
  knows: 'saw',
  teach: 'strikes',
  routes: false,
  payoffs: false,
  trials: false,
  hazards: false,
  veto: false,
  trunks: null,
  entry: null,
  history: true,
  luck: 0,
}

// What a field opened by the runner is steered by. It stops before the first tick.
async function openedBy(options) {
  let steers = null
  const stop = new Error('opened')
  const settings = { seed: 1, rules: '3', engine, world, lines, lattice, ...options }
  const onOpen = (field) => {
    steers = field.steers
    throw stop
  }
  await assert.rejects(runMindHeat(course, entries(2), { ...settings, onOpen }), stop)
  return steers
}
const arms = (over) => comparisonArms({ learning: 'off', map: 'on', mind: 'built', ...over })

test('what steers a mind is what the game was judged with', () => {
  assert.deepEqual(MIND, RACED)
  assert.ok(Object.isFrozen(MIND))
})

test('a field opened as the game opens it is steered by that and nothing else', async () => {
  const heat = new Heat(course, entries(2), { seed: 1, rules: '3' })
  const { signal } = new AbortController()
  const field = await openMinds(engine, heat, {
    lines,
    event: null,
    difficulty: 'hard',
    world: () => world,
    rate: 5,
    callMs: 1,
    signal,
  })
  try {
    assert.deepEqual(field.steers, RACED)
    assert.ok(Object.isFrozen(field.steers))
  } finally {
    await field.close()
  }
})

test('the headless runner opens the same mind, also where its caller names an option without a value', async () => {
  assert.deepEqual(await openedBy({}), RACED)
  const unset = Object.fromEntries(Object.keys(RACED).map((name) => [name, undefined]))
  assert.deepEqual(await openedBy(unset), RACED)
})

test('the comparison races the same mind, and --map off still takes its map away', async () => {
  assert.deepEqual(await openedBy(arms().mind), RACED)
  assert.deepEqual(await openedBy(arms({ ablate: 'trunks' }).trunks), { ...RACED, knows: 'none' })
  assert.deepEqual(await openedBy(arms({ map: 'off' }).mind), { ...RACED, map: false })
})

// What the game may give openMinds. None of it steers a rider: what does is MIND's alone. The signal
// says only that the heat has gone on without its minds (ADR 0062), so that none opens after that.
// `between` only paces when each rider's graph is asked for: the graphs and the heat are the same
// without it (tests/mind-join.test.js). The event and the difficulty say how the riders feel about the
// player as the heat starts, which no field without a player can show: the comparison races the same heats
// with any (#457, ADR 0066).
const PLAIN = ['lines', 'event', 'difficulty', 'world', 'rate', 'callMs', 'brains', 'signal', 'between']

// The options that the one openMinds call in a source text names.
function optionsGiven(text) {
  const opening = 'openMinds(engine, heat, {'
  const calls = text.split(/\bopenMinds\(/).length - 1
  assert.equal(calls, 1, 'one call of openMinds')
  const from = text.indexOf(opening)
  assert.ok(from >= 0, 'openMinds is called as ' + opening)
  // Split the object's text at the commas outside any bracket of its own.
  const parts = ['']
  let depth = 0
  let closed = false
  const body = text.slice(from + opening.length).replace(/\/\*[^]*?\*\/|\/\/.*/g, '')
  for (const c of body) {
    if (!depth && c === '}') {
      closed = true
      break
    }
    if ('([{'.includes(c)) depth++
    if (')]}'.includes(c)) depth--
    if (!depth && c === ',') parts.push('')
    else parts[parts.length - 1] += c
  }
  assert.ok(closed, 'the call has an end')
  return parts
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => /^(\w+)\s*(?=[:(]|$)/.exec(part)?.[1] ?? part)
}
function steersNothing(text) {
  for (const name of optionsGiven(text))
    assert.ok(PLAIN.includes(name), `the game gives openMinds "${name}": what steers a rider is set in MIND`)
}

test('the game gives openMinds no option that steers a rider', () => {
  const text = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8')
  steersNothing(text)
  assert.deepEqual(optionsGiven(text).sort(), [...PLAIN].sort())
  const added = (option) => {
    const altered = text.replace(/^( +)brains,\n( +)\}\)$/m, `$1brains,\n$1${option},\n$2})`)
    assert.notEqual(altered, text)
    return altered
  }
  for (const name of [...Object.keys(MIND), 'perRider'])
    for (const option of [name, `${name}: 'none'`, `'${name}': 'none'`, `['${name}']: 0`])
      assert.throws(() => steersNothing(added(option)), /what steers a rider is set in MIND/, option)
  assert.throws(() => steersNothing(added('...tuned')), /"\.\.\.tuned"/)
  assert.throws(() => steersNothing(text + '\nopenMinds(engine, heat, { knows: 1 })'), /one call/)
  assert.throws(() =>
    steersNothing(text.replace('openMinds(engine, heat, {', 'openMinds(engine, heat, opts, {')),
  )
})
