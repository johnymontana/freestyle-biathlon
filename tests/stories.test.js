import assert from 'node:assert/strict'
import test from 'node:test'
import { isWasmTrap, loadEngine } from '../scripts/relate/engine.mjs'
import { Announcer } from '../src/radio.js'
import {
  STORY,
  STORY_READS,
  Storyteller,
  caption,
  rangeMarks,
  trackStories,
  spoken,
} from '../src/relate/stories.js'

globalThis.__RELATE__ = false
const { createEngine } = await import('../src/relate/engine.js')
const { ask, closeHeatGraph, flush, openHeatGraph } = await import('../src/relate/heat-graph.js')
const relate = await loadEngine()
const engine = createEngine({ RelateDb: relate.RelateDb, isWasmTrap })

// A stand-in heat of four riders, the player in front, with ranges at 420 m and 700 m. The standings
// follow distance, as in a mass start; tell() moves a rider ahead of the one it passes.
function stand() {
  const riders = ['you', 'a', 'b', 'c'].map((id, i) => ({
    id,
    name: id === 'you' ? 'You' : id.toUpperCase(),
    race: { elapsed: 0, d: 40 - 10 * i },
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
    standings: () => riders.toSorted((x, y) => y.race.d - x.race.d),
  }
}

const overtake = (t, rider, passed) => ({ t, rider, kind: 'overtake', passed })
const event = (t, rider, kind) => ({ t, rider, kind })
// Riders through a split mark in the order given, a hundredth of a second apart.
const through = (t, mark, ...order) => order.map((rider, i) => ({ t: t + i / 100, rider, mark }))

// Each story once, at least STORY.gap apart, so the caption gap never hides one. The player leads
// when the start pack settles.
const script = [
  overtake(3, 'you', 'b'), // before the start pack settles: no story
  through(6, 50, 'a', 'b', 'c', 'you'),
  overtake(7, 'you', 'a'), // playerPass
  overtake(10, 'b', 'you'), // leadChange, at the pass, told for the player rather than playerPassed
  through(11, 100, 'b', 'a', 'c', 'you'),
  overtake(12, 'a', 'c'),
  overtake(14, 'c', 'you'), // playerPassed
  overtake(20, 'c', 'a'), // duel: a passed c at 12
  event(25, 'c', 'lock'),
  overtake(28, 'c', 'a'), // stompPass; the pair's duel was told at 20
  event(30, 'c', 'exit'),
  through(31, 450, 'b', 'a', 'you', 'c'), // c 4th after its range, b still leads
  through(34, 500, 'c', 'a', 'b'), // comeback: c 1st, up three; not a common mark
  through(44, 700, 'a', 'b', 'c'),
  through(47, 750, 'b', 'a', 'c'), // rangeSwing at the second range
].flat()

const expected = [
  ['playerPass', 7, 'Passed A · 1st'],
  ['leadChange', 10, 'B takes the lead from you'],
  ['playerPassed', 14, 'C passed you · 3rd'],
  ['duel', 20, 'C and A are trading places'],
  ['stompPass', 28, 'C stomped it and passed A'],
  ['comeback', 34, 'C is up 3 places since the range'],
  ['rangeSwing', 47.02, 'B leads out of the range'],
]

// Runs `items` into a stand-in heat at 10 ticks a second until `until`, telling stories as the
// game does. graph: read the heat graph; skip(t): the frame loop does not tick then; quiet(t): it
// ticks quietly (a range). Returns the stories told, each with the heat time it was told at.
async function tell(
  items,
  until,
  { graph = true, skip = () => false, quiet = () => false, covered = null } = {},
) {
  const heat = stand()
  const queue = items.toSorted((a, b) => a.t - b.t)
  const session = graph ? await openHeatGraph(engine, heat) : null
  const teller = new Storyteller(heat)
  teller.covered = covered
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
      else if (item.kind === 'overtake') {
        const [rider, passed] = [item.rider, item.passed].map((id) => heat.riders.find((r) => r.id === id))
        // Just ahead of the rider passed, a little further the later the pass.
        rider.race.d = Math.max(rider.race.d, passed.race.d + 2.5 + item.t / 100)
      }
      if (mark == null)
        heat.events.push({ seq: heat.events.length, d: 0, x: 0, score: 0, msg: item.kind, ...item })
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

test("without Relate lead changes and the player's own passes are still told, and nothing else", async () => {
  const { told } = await tell(script, 50, { graph: false })
  assert.deepEqual(
    told.map((s) => [s.kind, s.text]),
    [
      ['playerPass', 'Passed A · 1st'],
      ['leadChange', 'B takes the lead from you'],
      ['playerPassed', 'C passed you · 3rd'],
    ],
  )
})

test('a lead change or pass a named call covered is neither told nor holds the caption gap', async () => {
  // The calls of #181 said the lead change at 10 s; a pass 1.5 s later is told at once.
  const items = [...script.filter((e) => e.t < 14), overtake(11.5, 'c', 'you')]
  const covered = (s) => s.kind === 'leadChange'
  const { told } = await tell(items, 16, { graph: false, covered })
  assert.deepEqual(
    told.map((s) => [s.kind, s.t]),
    [
      ['playerPass', 7],
      ['playerPassed', 11.5],
    ],
  )
  // With nothing covered, as without the calls bank or below full commentary, the lead change is
  // told and the pass waits out the gap.
  const alone = await tell(items, 16, { graph: false })
  assert.deepEqual(
    alone.told.map((s) => s.kind),
    ['playerPass', 'leadChange', 'playerPassed'],
  )
})

test('a lead change is told at the pass in a spread-out field, before any mark is common', async () => {
  // The leaders pass at 400 m and 600 m while the last rider is still short of the first 50 m mark.
  const spread = [
    through(5, 50, 'you', 'a', 'b'),
    overtake(12, 'a', 'you'), // a takes the lead from the player
    through(20, 400, 'a', 'you'),
    overtake(24, 'b', 'c'), // a pass behind the leader: no lead change
    overtake(30, 'b', 'a'), // b takes the lead from a
    through(31, 600, 'b', 'a'),
  ].flat()
  const { told } = await tell(spread, 36)
  assert.deepEqual(
    told.map((s) => [s.kind, s.t, s.text]),
    [
      ['leadChange', 12, 'A takes the lead from you'],
      ['leadChange', 30, 'B takes the lead'],
    ],
  )
  for (const s of told) assert.ok(s.at - s.t <= STORY.every + 0.2, `${s.text} told at ${s.at}`)
  // The lead is read from the standings with the overtake events' margin, so it is never lost
  // when the pass that took it logged no overtake of the old leader.
  const heat = stand()
  const [, a, b] = heat.riders
  heat.clock = 9
  a.race.d = 41 // level with the player, inside the margin: no change
  assert.deepEqual(trackStories(heat, 0, 0, 'you'), { leader: 'you', stories: [] })
  a.race.d = 43 // clear, with no overtake logged: told now
  assert.deepEqual(trackStories(heat, 0, 0, 'you'), {
    leader: 'a',
    stories: [{ kind: 'leadChange', t: 9, rider: 'a', other: 'you' }],
  })
  // Clear with an overtake logged: timed by the pass, which is not told again as a pass.
  heat.clock = 11
  heat.events.push({ seq: 0, ...overtake(8, 'b', 'you') }, { seq: 1, ...overtake(10, 'b', 'a') })
  b.race.d = 46
  assert.deepEqual(trackStories(heat, 0, 0, 'a'), {
    leader: 'b',
    stories: [
      { kind: 'leadChange', t: 10, rider: 'b', other: 'a' },
      { kind: 'playerPassed', t: 8, seq: 0, rider: 'b', other: 'you' },
    ],
  })
  // A lead change already too old to tell still moves the leader.
  assert.deepEqual(trackStories(heat, 1, 10.5, 'a'), { leader: 'b', stories: [] })
})

test('no story older than 2 s is told: not after ticks were missed, nor after a quiet range', async () => {
  // The frame loop misses the duel's time and the next 2.5 s of heat time.
  const missed = await tell(script, 50, { skip: (t) => t >= 19.95 && t <= 22.5 })
  assert.ok(!missed.told.some((s) => s.kind === 'duel' && s.t === 20))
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
  assert.deepEqual(trackStories(heat, 0, 0, 'you').stories, [
    { kind: 'playerPassed', t: 9, seq: 1, rider: 'a', other: 'you' },
  ])
  assert.deepEqual(trackStories(heat, 0, 9, 'you').stories, [])
})

test('live reads skip stale evidence and retry recent candidates while a flush catches up', async () => {
  const heat = stand()
  const teller = new Storyteller(heat)
  const reads = []
  teller.attach(async (name) => {
    reads.push(name)
    return []
  })
  const poll = async (t, expected) => {
    heat.clock = t
    teller.tick()
    await teller.looking
    assert.deepEqual(reads.splice(0), expected)
  }
  heat.events.push(event(1, 'a', 'lock'))
  heat.splits.push(...through(4, 450, 'a'))
  await poll(6, [])
  heat.events.push(overtake(8.5, 'a', 'b'))
  await poll(8.5, ['storyDuel', 'storyStompPass'])
  await poll(10, ['storyDuel', 'storyStompPass'])
  await poll(10.5, [])
  heat.events.push(overtake(12, 'a', 'c'))
  heat.splits.push(...through(12, 700, 'a'))
  await poll(12, ['storyDuel', 'storyComeback'])
  heat.splits.push(...through(15, 750, 'a'))
  await poll(15, ['storyComeback', 'storyRangeSwing'])
})

test('a read that fails loses one look; three failures in a row stop the graph stories', async () => {
  const heat = stand()
  // Make all four reads eligible for the first three polls.
  heat.events.push(event(0, 'a', 'lock'), overtake(0, 'a', 'b'))
  heat.splits.push(...through(0, 450, 'a'))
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
  assert.equal(calls, 3 * STORY_READS.length)
  assert.equal(teller.ask, null)
})
