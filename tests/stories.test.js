import assert from 'node:assert/strict'
import test from 'node:test'
import { isWasmTrap, loadEngine } from '../scripts/relate/engine.mjs'
import { Announcer } from '../src/radio.js'
import { STORY, Storyteller, caption, playerStories, rangeMarks, spoken } from '../src/relate/stories.js'

globalThis.__RELATE__ = false
const { createEngine } = await import('../src/relate/engine.js')
const { ask, closeHeatGraph, flush, openHeatGraph } = await import('../src/relate/heat-graph.js')
const relate = await loadEngine()
const engine = createEngine({ RelateDb: relate.RelateDb, isWasmTrap })

// A stand-in heat of four riders, the player first, with ranges at 420 m and 700 m.
function stand() {
  const riders = ['you', 'a', 'b', 'c'].map((id) => ({
    id,
    name: id === 'you' ? 'You' : id.toUpperCase(),
    race: { elapsed: 0 },
    splits: [],
  }))
  return {
    riders,
    player: riders[0],
    events: [],
    splits: [],
    clock: 0,
    seed: 11,
    course: { ranges: [420, 700], length: 1000 },
    standings: () => riders,
  }
}

const overtake = (t, rider, passed) => ({ t, rider, kind: 'overtake', passed })
const event = (t, rider, kind) => ({ t, rider, kind })
// Riders through a split mark in the order given, a hundredth of a second apart.
const through = (t, mark, ...order) => order.map((rider, i) => ({ t: t + i / 100, rider, mark }))

// Each story once, at least STORY.gap apart, so the caption gap never hides one.
const script = [
  overtake(3, 'you', 'b'), // before the start pack settles: no story
  through(6, 50, 'a', 'b', 'c', 'you'),
  overtake(7, 'you', 'a'), // playerPass
  through(11, 100, 'b', 'a', 'c', 'you'), // leadChange: a led at 50, b at 100
  overtake(12, 'b', 'c'),
  overtake(15, 'b', 'you'), // playerPassed
  overtake(20, 'c', 'b'), // duel: b passed c at 12
  event(25, 'c', 'lock'),
  overtake(28, 'c', 'a'), // stompPass
  event(30, 'c', 'exit'),
  through(31, 450, 'b', 'a', 'you', 'c'), // c 4th after its range, b still leads
  through(34, 500, 'c', 'a', 'b'), // comeback: c 1st, up three; not a common mark
  through(44, 700, 'a', 'b', 'c'),
  through(47, 750, 'b', 'a', 'c'), // rangeSwing at the second range
].flat()

const expected = [
  ['playerPass', 7, 'Passed A · 1st'],
  ['leadChange', 11.03, 'B takes the lead'],
  ['playerPassed', 15, 'B passed you · 1st'],
  ['duel', 20, 'C and B are trading places'],
  ['stompPass', 28, 'C stomped it and passed A'],
  ['comeback', 34, 'C is up 3 places since the range'],
  ['rangeSwing', 47.02, 'B leads out of the range'],
]

// Runs `items` into a stand-in heat at 10 ticks a second until `until`, telling stories as the
// game does. graph: read the heat graph; skip(t): the frame loop does not tick then; quiet(t): it
// ticks quietly (a range). Returns the stories told, each with the heat time it was told at.
async function tell(items, until, { graph = true, skip = () => false, quiet = () => false } = {}) {
  const heat = stand()
  const queue = items.toSorted((a, b) => a.t - b.t)
  const session = graph ? await openHeatGraph(engine, heat) : null
  const teller = new Storyteller(heat)
  // Each flush restores the race timeout; the reads here check what is told, not how fast.
  if (session)
    teller.attach((name, params) => {
      session.handle.setStatementTimeout(0)
      return ask(session, name, params)
    })
  const told = []
  for (let k = 0; k <= until * 10; k++) {
    heat.clock = k / 10
    heat.player.race.elapsed = heat.clock
    while (queue.length && queue[0].t <= heat.clock + 1e-9) {
      const { mark, ...item } = queue.shift()
      if (mark != null) heat.splits.push({ rider: item.rider, mark, d: mark, t: item.t })
      else heat.events.push({ seq: heat.events.length, d: 0, x: 0, score: 0, msg: item.kind, ...item })
    }
    if (session) await flush(session)
    if (skip(heat.clock)) continue
    const story = teller.tick(quiet(heat.clock))
    if (story) told.push({ ...story, at: heat.clock, text: caption(story, heat) })
    await teller.looking
  }
  if (session) await closeHeatGraph(session)
  return { told, heat, teller }
}

test('a scripted heat tells each story once, at the right time, with its caption', async () => {
  const { told } = await tell(script, 50)
  assert.deepEqual(
    told.map((s) => [s.kind, s.text]),
    expected.map(([kind, , text]) => [kind, text]),
  )
  told.forEach((s, i) => {
    const t = expected[i][1]
    assert.ok(Math.abs(s.t - t) < 1e-6, `${s.kind} became true at ${s.t}, not ${t}`)
    // Found at the next look, twice a second, and told on the tick after.
    assert.ok(s.at - s.t >= 0 && s.at - s.t <= STORY.every + 0.2, `${s.kind} told at ${s.at}`)
  })
})

test('no story is told when its rule is not met', async () => {
  const unmet = [
    through(6, 50, 'a', 'b', 'c', 'you'),
    through(11, 100, 'a', 'b', 'c', 'you'), // the same leader
    overtake(12, 'b', 'c'),
    overtake(33, 'c', 'b'), // a pass back 21 s later
    event(36, 'c', 'lock'),
    overtake(44.5, 'c', 'a'), // a pass 8.5 s after the landing
    event(46, 'c', 'exit'),
    through(47, 450, 'a', 'b', 'c', 'you'),
    through(48, 500, 'c', 'a', 'b'), // up two
    through(50, 700, 'a', 'b', 'c'),
    through(53, 750, 'a', 'b', 'c'), // the same three in the same order
    overtake(56, 'a', 'b'), // a pass between other riders
  ].flat()
  const { told } = await tell(unmet, 60)
  assert.deepEqual(told, [])
})

test("without Relate the player's own passes are still told, and nothing else", async () => {
  const { told } = await tell(script, 50, { graph: false })
  assert.deepEqual(
    told.map((s) => [s.kind, s.text]),
    [
      ['playerPass', 'Passed A · 1st'],
      ['playerPassed', 'B passed you · 1st'],
    ],
  )
})

test('no story older than 2 s is told: not after ticks were missed, nor after a quiet range', async () => {
  // The frame loop misses the duel's time and the next 2.5 s of heat time.
  const missed = await tell(script, 50, { skip: (t) => t >= 19.95 && t <= 22.5 })
  assert.ok(!missed.told.some((s) => s.kind === 'duel'))
  // At a range the teller looks but stays quiet; the stomp pass is stale when the range ends.
  const range = await tell(script, 50, { quiet: (t) => t >= 27.9 && t <= 30.2 })
  assert.ok(!range.told.some((s) => s.kind === 'stompPass'))
  for (const { told } of [missed, range]) for (const s of told) assert.ok(s.at - s.t <= STORY.stale, s.kind)
  // The rest are still told once.
  assert.equal(new Set(missed.told.map((s) => s.kind)).size, missed.told.length)
})

test('a story about the player outranks one about other riders found at the same look', async () => {
  const both = [overtake(9, 'b', 'c'), overtake(10, 'c', 'b'), overtake(10, 'you', 'a')]
  const { told } = await tell(both, 14)
  assert.deepEqual(
    told.map((s) => s.kind),
    ['playerPass'],
  )
})

test('stories are only spoken about the player or a lead change, with clips chosen by the heat seed', () => {
  const heat = stand()
  assert.ok(spoken({ kind: 'playerPass', rider: 'you', other: 'a' }, heat))
  assert.ok(spoken({ kind: 'leadChange', rider: 'a', other: 'b' }, heat))
  assert.ok(!spoken({ kind: 'duel', rider: 'a', other: 'b' }, heat))
  assert.ok(spoken({ kind: 'duel', rider: 'a', other: 'you' }, heat))
  // The same heat makes the same calls.
  const calls = () => {
    const teller = new Storyteller(stand())
    const announcer = new Announcer()
    const bank = new Proxy({}, { get: () => ['clip', 0.5] })
    return Array.from({ length: 6 }, (_, i) => announcer.cue('check', {}, i * 20, bank, teller.rnd))
  }
  assert.deepEqual(calls(), calls())
  // Every story kind but playerPassed has a clip to say.
  const announcer = new Announcer()
  const bank = new Proxy({}, { get: () => ['clip', 0.1] })
  const kinds = ['playerPass', 'duel', 'leadChange', 'comeback', 'stompPass', 'rangeSwing']
  kinds.forEach((kind, i) => assert.ok(announcer.cue(kind, {}, 100 * (i + 1), bank), kind))
  assert.equal(announcer.cue('playerPassed', {}, 1000, bank), undefined)
})

test('the range marks bracket each range, and player stories read heat.events alone', () => {
  assert.deepEqual(rangeMarks({ ranges: [420, 700] }), [
    { range: 0, before: 400, after: 450 },
    { range: 1, before: 700, after: 750 },
  ])
  const heat = stand()
  heat.events.push({ seq: 0, ...overtake(8, 'a', 'b') }, { seq: 1, ...overtake(9, 'a', 'you') })
  assert.deepEqual(playerStories(heat, 0, 0), [
    { kind: 'playerPassed', t: 9, seq: 1, rider: 'a', other: 'you' },
  ])
  assert.deepEqual(playerStories(heat, 0, 9), [])
})

test('a read that fails loses one look; three failures in a row stop the graph stories', async () => {
  const heat = stand()
  const teller = new Storyteller(heat)
  let calls = 0
  teller.attach(async () => {
    calls++
    throw new Error('over the race timeout')
  })
  const warn = console.warn
  console.warn = () => {}
  try {
    for (let k = 0; k < 40; k++) {
      heat.clock = k / 10
      teller.tick()
      await teller.looking
    }
  } finally {
    console.warn = warn
  }
  assert.equal(calls, 3 * 5)
  assert.equal(teller.ask, null)
})
