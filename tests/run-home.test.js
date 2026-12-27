// The rest of the field, raced home with its rider minds once the player has finished (#440). The
// riders take their turns by race time and the heat waits for each decision that is due, so no way
// off the finish screens changes a result, however fast the engine answers.
import assert from 'node:assert/strict'
import test from 'node:test'
import { captureHeat } from '../src/heat-capture.js'
import { SUBSTEP } from '../src/race.js'
import { whoKnew } from '../src/relate/knew-card.js'
import { writeTape } from '../src/replay/file.js'
import { ANSWER_MS } from '../src/rivals/field.js'
import { stageFinale, outcome } from './finale.js'
import { PRESENT } from './present-mind.js'
import { FRAME, answers, raceToLine, track } from './run-home.js'

const rising = await track('rising-wolf')
// The mind with all that ever steered a rider, which takes up far more intents than the game's.
const SEED = 3
const eager = { seed: SEED, mind: PRESENT }

const ended = (r) => ({ ...outcome(r), intents: structuredClone(r.heat.intents) })
const drawn = () => new Promise((resolve) => setTimeout(resolve, 1))

// The heat with every rider home watched at 60 frames a second: a turn a frame, answered in it.
async function watched(r) {
  r.field.home()
  for (let k = 0; !r.heat.done; k++) {
    if (Math.floor(k * SUBSTEP * 60 + 1e-6) > Math.floor((k - 1) * SUBSTEP * 60 + 1e-6)) r.field.frame()
    await r.field.settle()
    r.heat.update(SUBSTEP, new Set(), 0)
  }
  return ended(r)
}
let control = null
const expected = async () => (control ??= await watched(await raceToLine(rising, eager)))

// [how the player leaves, how long an answer takes in ms after the line]
const leave = {
  'Escape at the line': [(s) => s.flow.key('Escape'), () => 0],
  'Escape after two seconds': [
    async (s) => {
      for (let i = 0; i < 2 / FRAME; i++) (s.frames(1), await drawn())
      s.flow.key('Escape')
    },
    () => 2,
  ],
  'an early Continue': [
    async (s) => {
      for (let i = 0; i < 20; i++) (s.frames(1), await drawn())
      s.flow.key('Enter')
      s.frames(1)
      s.press('Continue')
    },
    // Slower and faster in turn.
    (
      (n) => () =>
        1 + (n++ % 5)
    )(0),
  ],
}
for (const [name, [go, ms]] of Object.entries(leave))
  test(`${name} gives the heat that is watched to the end`, async (t) => {
    const r = await raceToLine(rising, eager)
    r.link.ms = ms
    assert.equal(r.run.settled, false, 'rivals are still on the course')
    const before = r.field.stats.turns
    const s = stageFinale(t, r)
    await go(s)
    for (let i = 0; !s.log.includes('results') && i < 20_000; i++) (s.frames(1), await drawn())
    assert.deepEqual(s.log, ['settled', 'results'])
    assert.ok(r.field.stats.turns - before > 50, 'the minds go on taking turns')
    assert.equal(r.field.stats.late, 0)
    assert.deepEqual(ended(r), await expected())
    await r.field.close()
  })

test('the card of who knew changes no result, record or tape, watched or skipped', async () => {
  const all = (r) => ({ ...ended(r), career: captureHeat(r.heat), tape: Buffer.from(writeTape(r.tape)) })
  const home = async (card, finish) => {
    const r = await raceToLine(rising, { ...eager, card })
    assert.equal(r.reads.length > 0, card, 'the rows are read at the start')
    // Asked as main.js does, with the field still on the course.
    const knew = card ? whoKnew(r) : null
    await finish(r)
    await knew?.ready
    const lines = knew?.lines.map((l) => l.text)
    await r.field.close()
    return { lines, after: all(r) }
  }
  const skip = async ({ run }) => {
    while (!run.finish(2)) await drawn()
  }
  const off = await home(false, skip)
  const skipped = await home(true, skip)
  const seen = await home(true, watched)
  assert.ok(skipped.lines.length > 0)
  assert.deepEqual(seen.lines, skipped.lines)
  assert.deepEqual(skipped.after, off.after)
  assert.deepEqual(seen.after, off.after)
})

test('the page engine, whose turns wait for frames in a race, gives one heat too', async () => {
  const page = await track('rising-wolf', { worker: false })
  const home = async (finish) => {
    const r = await raceToLine(page, eager)
    await finish(r)
    await r.field.close()
    return ended(r)
  }
  const skipped = await home(async ({ run }) => {
    while (!run.finish(2)) await drawn()
  })
  assert.deepEqual(await home(watched), skipped)
})

test('the tape of a heat that was skipped gives that heat without Relate', async () => {
  const { intents, ...rest } = await expected()
  const r = await raceToLine(rising, { seed: SEED, mind: intents })
  assert.equal(r.run.finish(), true, 'with no minds the field is home at once')
  assert.deepEqual(ended(r), { ...rest, intents })
})

test('an engine that stops answering holds the field for a second, then it races on without', async () => {
  const r = await raceToLine(rising, eager)
  r.link.ms = () => Infinity
  const start = performance.now()
  assert.equal(r.run.finish(), false)
  const { ticks } = r.heat
  await answers()
  assert.equal(r.run.finish(), false)
  assert.equal(r.heat.ticks, ticks, 'the field waits, and the page does not')
  while (!r.run.finish()) await drawn()
  const waited = performance.now() - start
  assert.ok(waited >= ANSWER_MS - 5 && waited < ANSWER_MS * 3, waited + ' ms')
  assert.ok(r.heat.riders.every((rider) => rider.finishedAt !== null))
  r.link.ms = () => 0
  r.link.die()
  await r.field.close()
})

// The heat raced on from the line with one answer that takes `ms`, to the end. watched: the field comes
// home in real time, so the answer has a head start on the step that needs it. Resolves to the heat and
// the turns that the minds took after the line.
async function slowAnswer(ms, watched) {
  const r = await raceToLine(rising, eager)
  const before = r.field.stats.turns
  let first = true
  r.link.ms = () => (first ? ((first = false), ms) : 0)
  for (let i = 0; watched && i < 12; i++) {
    r.run.finish(FRAME)
    await new Promise((resolve) => setTimeout(resolve, 1000 * FRAME))
  }
  while (!r.run.finish()) await drawn()
  const turns = r.field.stats.turns - before
  await r.field.close()
  return [turns, ended(r)]
}
test('an answer slower than a second ends the minds, whether the heat is watched or skipped', async () => {
  // A decision is due 0.13 s after it is asked for, at the earliest.
  const [turns, skipped] = await slowAnswer(ANSWER_MS + 60, false)
  assert.ok(turns < 20, turns + ' turns')
  assert.deepEqual((await slowAnswer(ANSWER_MS + 60, true))[1], skipped)
  for (const watched of [false, true])
    assert.deepEqual((await slowAnswer(ANSWER_MS - 200, watched))[1], await expected())
})

test('a page that was held reads the answers that came meanwhile before it gives the engine up', async () => {
  const r = await raceToLine(rising, eager)
  // Answers that are in, but that the page can only read once it has run its timers.
  let held = false
  let read = false
  r.link.read = () => {
    if (read) return null
    const until = held ? 0 : performance.now() + ANSWER_MS + 50
    held = true
    while (performance.now() < until);
    return answers().then(() => (read = true))
  }
  while (!r.run.finish()) await drawn()
  assert.ok(held)
  assert.deepEqual(ended(r), await expected())
  await r.field.close()
})

test('the page gets its turns while the field races home on answers that come at once', async () => {
  const r = await raceToLine(rising, eager)
  r.run.finish()
  let turns = 0
  for (; !r.run.settled; turns++) await drawn()
  // It works for 8 ms at most, and the way home takes many times that.
  assert.ok(turns >= 5, turns + ' turns')
  assert.deepEqual(ended(r), await expected())
  await r.field.close()
})

test('the time that Relate takes on the page costs no rider a turn on the way home', async () => {
  const r = await raceToLine(rising, eager)
  const { skipped } = r.field.stats
  // Every frame finds the budget of a race spent.
  let spent = 0
  r.link.engine.pageTime = () => (spent += 10)
  while (!r.run.finish(2)) await drawn()
  assert.equal(r.field.stats.skipped, skipped)
  assert.deepEqual(ended(r), await expected())
  await r.field.close()
})

test('the field is home only once the last turns are over, for the next heat of a Circuit', async () => {
  // In this heat a rider's turn is under way as the last one crosses the line.
  const r = await raceToLine(rising, { seed: 4, mind: PRESENT })
  r.link.ms = () => 3
  let open = false
  while (!r.run.finish(2)) {
    open ||= r.heat.done && r.field.busy
    await drawn()
  }
  assert.ok(open, 'a turn was still under way')
  assert.equal(r.field.busy, false)
  assert.equal(r.field.stats.finished, r.field.stats.turns)
  await r.field.close()
})

test('an engine that dies on the way home leaves the riders to their policy', async () => {
  const r = await raceToLine(rising, eager)
  r.link.ms = () => 1
  assert.equal(r.run.finish(4), false)
  await drawn()
  r.link.die()
  while (!r.run.finish(2)) await drawn()
  assert.ok(r.field.failed)
  assert.ok(r.heat.riders.every((rider) => rider.finishedAt !== null))
  await r.field.close()
})

test('leaving on the way home ends the heat there', async () => {
  const r = await raceToLine(rising, eager)
  r.link.ms = () => 1
  assert.equal(r.run.finish(), false)
  const closing = r.field.close()
  const { ticks } = r.heat
  await closing
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.equal(r.heat.ticks, ticks)
  assert.ok(!r.heat.done)
})

test('minds that open too late for the start are freed and never join the heat', async () => {
  const late = new AbortController()
  const freed = []
  let made = 0
  const engine = {
    ...rising.engine,
    seed: undefined,
    create: (...args) => {
      // Gives up while the second of three minds opens.
      if (++made === 2) late.abort()
      return rising.engine.create(...args)
    },
    free: (handle) => (freed.push(handle), rising.engine.free(handle)),
  }
  const r = await raceToLine({ ...rising, engine }, { seed: SEED, signal: late.signal })
  assert.equal(r.field, null)
  assert.equal(made, 2)
  assert.equal(freed.length, 2)
  assert.ok(!r.heat.minded)
  assert.ok([...r.brains.values()].every((brain) => brain.field === null))
  const control = await raceToLine(rising, { seed: SEED, mind: false })
  assert.equal(r.run.finish(), true)
  assert.equal(control.run.finish(), true)
  assert.deepEqual(ended(r), ended(control), 'it is the heat of rivals without minds')
})
