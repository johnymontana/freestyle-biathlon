// Minds that open while the countdown runs (ADR 0062): the page lets them in until the first rider leaves
// the start, so that a slow phone's rivals have theirs too. No rider moves or decides before that.
import assert from 'node:assert/strict'
import test from 'node:test'
import { Heat } from '../src/heat.js'
import { openMinds, practise } from '../src/relate/minds.js'
import { writeSteps } from '../src/relate/seed.js'
import { course, dt, engine, entries, finishes, lattice, lines, world } from './minds.js'

const waiting = (heat) => heat.riders.every((r) => r.race.phase === 'count')

// How many updates the riders wait at the start.
const COUNTDOWN = (() => {
  const heat = new Heat(course, entries(4), { seed: 4, rules: '2' })
  let updates = 0
  while (waiting(heat)) (heat.update(dt, new Set(), 0), updates++)
  return updates
})()

// The heat with minds that open before the update `join`. `gate` is how many frames of the countdown the
// field gets, in which the riders exchange tips (src/relate/gossip.js). `given` is what else the page
// gives openMinds.
async function race(join, gate = Infinity, given = {}) {
  const heat = new Heat(course, entries(4), { seed: 4, rules: '2' })
  let field = null
  for (let k = 0; !heat.done && heat.clock < 900; k++) {
    if (k === join) {
      assert.ok(waiting(heat))
      field = await openMinds(engine, heat, {
        lines,
        lattice,
        world: () => world,
        budgetMs: Infinity,
        ...given,
      })
    }
    if (field && (!waiting(heat) || gate-- > 0)) {
      field.frame()
      await field.settle()
    }
    heat.update(dt, new Set(), 0)
  }
  assert.ok(heat.done)
  const taken = field.stats.gateMs.length
  await field.close()
  assert.ok(heat.intents.length > 5, `${heat.intents.length} decisions`)
  return { intents: heat.intents, events: heat.events, finishes: finishes(heat), taken }
}

const early = await race(0)

test('minds that open during the countdown race as those that opened before it', async (t) => {
  t.diagnostic(`the tips took ${early.taken} frames of ${COUNTDOWN}`)
  assert.ok(early.taken < COUNTDOWN / 2)
  const late = await race(COUNTDOWN - early.taken - 1)
  assert.equal(late.taken, early.taken, 'they still hear every tip')
  for (const what of ['intents', 'events', 'finishes']) assert.deepEqual(late[what], early[what], what)
})

test('minds that open on the last tick before Go race too, without the tips', async () => {
  const last = await race(COUNTDOWN - 1, 0)
  assert.equal(last.taken, 0)
  // Only the tips make the difference: a heat whose minds were there all along and heard none is the same.
  const deaf = await race(0, 0)
  for (const what of ['intents', 'events', 'finishes']) assert.deepEqual(last[what], deaf[what], what)
})

// A race worker that counts, and fails from the write `fails` on.
function worker({ fails = Infinity, onWrite = () => {} } = {}) {
  const open = new Set()
  let opened = 0
  let written = 0
  return {
    counts: () => [opened, written, open.size],
    create: async () => (open.add(++opened), opened),
    writeSteps: async (handle, steps) => {
      assert.ok(open.has(handle))
      if (written + steps.length >= fails) return null
      onWrite((written += steps.length))
      return true
    },
    free: async (handle) => open.delete(handle),
  }
}

test('practice opens three minds, leaves none open and says that it came to its end', async () => {
  const whole = worker()
  assert.equal(await practise(whole, course, lines, new AbortController().signal), true)
  const [opened, written, open] = whole.counts()
  assert.deepEqual([opened, open], [3, 0])
  assert.ok(written > 60)

  // The player goes on after the fifth statement, or the engine fails there, or never opens a graph.
  const gone = new AbortController()
  const left = worker({ onWrite: (n) => n === 5 && gone.abort() })
  assert.equal(await practise(left, course, lines, gone.signal), false)
  assert.deepEqual(left.counts(), [1, 5, 0])
  assert.equal(await practise(left, course, lines, gone.signal), false)
  assert.deepEqual(left.counts(), [1, 5, 0])
  const broken = worker({ fails: 6 })
  assert.equal(await practise(broken, course, lines, new AbortController().signal), false)
  assert.deepEqual(broken.counts(), [1, 5, 0])
  const none = { ...worker(), create: async () => null }
  assert.equal(await practise(none, course, lines, new AbortController().signal), false)
})

test('a field asked for a rider at a time has the same graphs and races the same heat', async () => {
  // What a race worker is sent, which takes a rider's whole graph as one message.
  const asking = async (given) => {
    const sent = []
    engine.seed = async (steps) => {
      sent.push(steps)
      const handle = await engine.create()
      assert.ok(await writeSteps(engine, handle, steps))
      return handle
    }
    try {
      return { sent, heat: await race(0, Infinity, given) }
    } finally {
      delete engine.seed
    }
  }
  let waits = 0
  const between = () => new Promise((resolve) => (waits++, setTimeout(resolve)))
  const atOnce = await asking({})
  const byTurns = await asking({ between })
  assert.equal(waits, 3)
  assert.ok(atOnce.sent.length >= 4)
  assert.deepEqual(byTurns.sent, atOnce.sent)
  assert.deepEqual(byTurns.heat, atOnce.heat)
  for (const what of ['intents', 'events', 'finishes'])
    assert.deepEqual(byTurns.heat[what], early[what], what)
})

test("a visit's first heat asks for one rider's mind at a time, and frees them if it goes on without", async () => {
  // A race worker that takes a whole seed as one message.
  const open = new Set()
  let asked = 0
  const worker = Object.create(engine, {
    seed: { value: async () => (open.add(++asked), asked) },
    free: { value: async (handle) => open.delete(handle) },
  })
  const heat = new Heat(course, entries(4), { seed: 4, rules: '2' })
  const gone = new AbortController()
  const before = []
  const between = async () => {
    before.push(asked)
    if (asked === 2) gone.abort()
  }
  const options = { lines, lattice, world: () => world, between }
  assert.equal(await openMinds(worker, heat, { ...options, signal: gone.signal }), null)
  assert.deepEqual([before, asked, open.size], [[1, 2], 2, 0])
})

test('a mind that fails while others are still being asked for ends the opening once', async (t) => {
  const stray = t.mock.fn()
  process.on('unhandledRejection', stray)
  t.after(() => process.off('unhandledRejection', stray))
  const freed = []
  let asked = 0
  const worker = Object.create(engine, {
    seed: {
      value: async () => {
        if (++asked === 1) throw new Error('no memory')
        return asked
      },
    },
    free: { value: async (handle) => void freed.push(handle) },
  })
  const heat = new Heat(course, entries(4), { seed: 4, rules: '2' })
  // Long enough for the process to call a rejection stray.
  const between = () => new Promise((resolve) => setTimeout(resolve, 5))
  await assert.rejects(openMinds(worker, heat, { lines, lattice, world: () => world, between }), /no memory/)
  assert.equal(stray.mock.callCount(), 0)
  assert.equal(asked, 4)
  assert.deepEqual(freed, [2, 3, 4])
})
