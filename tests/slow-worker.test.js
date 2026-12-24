// The simulated race worker (scripts/relate/slow-worker.mjs) and the `device` of runMindHeat: with no
// delay it changes nothing, with one the game's own rules of a slow turn apply, and a heat repeats. The
// heats here are short forms of longer runs: fields of three and few seeds.
import assert from 'node:assert/strict'
import test from 'node:test'
import { makeCourse } from '../src/geo.js'
import { Heat } from '../src/heat.js'
import { FRAME_BUDGET_MS } from '../src/relate/scheduler.js'
import { LAG, openMinds, tapedMinds } from '../src/relate/minds.js'
import { fieldLoop } from '../scripts/relate/field-loop.mjs'
import { frozenWatch } from '../scripts/relate/frozen-policies.mjs'
import { heatSetup, runHeat } from '../scripts/relate/heat-runner.mjs'
import {
  courseWorld,
  deviceTick,
  mindEngine,
  runDrawnHeat,
  runMindHeat,
} from '../scripts/relate/minds-runner.mjs'
import {
  DEVICES,
  NO_DELAY,
  handSetTimes,
  mixedDraws,
  normalAt,
  rankOf,
  slowWorker,
} from '../scripts/relate/slow-worker.mjs'
import { compareTraces } from '../scripts/relate/turn-trace.mjs'
import { grid } from './grid.js'

const none = new Set()
const course = makeCourse(grid, 'rising-wolf')
const engine = await mindEngine({ worker: true })
const world = await courseWorld(engine, course)
const setupOf = (seed, rules, policy = 'mind') =>
  heatSetup(course, { seed, riders: 3, rules, difficulty: 'normal', policy })

function race({ seed = 1, rules = '2', ...options } = {}) {
  const setup = setupOf(seed, rules)
  const entries = setup.make()
  const { start, lines } = setup
  const { brains } = entries
  return runMindHeat(course, entries, {
    ...{ seed, rules, start, lines, brains, engine, world },
    ...setup.options,
    ...options,
  })
}
const table = (changes) => ({ ...NO_DELAY, ...changes })
const READS = ['mind.turn', 'mind.turnAhead']
const isRead = (m) => READS.includes(m.name)
const readsOf = (raced) => raced.device.messages.filter(isRead)

// What a heat became, and the minds' counts. A device counts draws the minds let pass for the page.
function outcome({ heat, field }, { skips = true } = {}) {
  const { turns, finished, onTime, late, missed, retries, errors, skipped, queueSkips, records } = field.stats
  return {
    ...{ intents: heat.intents, events: heat.events, splits: heat.splits },
    finishes: heat.riders.map((r) => [r.id, r.finishedAt, r.race.score]),
    counts: { turns, finished, onTime, late, missed, retries, errors, records },
    ...(skips && { skipped, queueSkips }),
  }
}

test('without a delay the simulated worker races the unpaced heat, intent for intent', async () => {
  for (const rules of ['2', '3']) {
    const [plain, sim] = [await race({ rules }), await race({ rules, device: { stories: false } })]
    assert.ok(plain.heat.intents.length > 0)
    assert.ok(sim.device.messages.length > plain.field.stats.turns)
    assert.deepEqual(outcome(sim), outcome(plain))
  }
})

test('without a delay the game’s loop races as with an instant engine, heat graph and stories or not', async () => {
  const setup = setupOf(1, '2')
  const entries = setup.make()
  const heat = new Heat(course, entries, { seed: 1, rules: '2', start: setup.start, ...setup.options })
  const field = await openMinds(engine, heat, {
    ...{ lines: setup.lines, brains: entries.brains, world: () => world },
    ...{ budgetMs: Infinity, callMs: Infinity },
  })
  const step = fieldLoop(heat, {
    player: null,
    frame: () => field.frame(),
    stop: () => field.stopTurns(),
  })
  while (!heat.done) {
    step(1 / 30, 3)
    await field.settle()
  }
  await field.close()
  const alone = await race({ fps: '30', device: { stories: false } })
  assert.deepEqual(outcome(alone), outcome({ heat, field }))
  const told = await race({ fps: '30', device: {} })
  assert.ok(told.device.messages.some((m) => m.op === 'stories'))
  assert.ok(told.device.messages.some((m) => m.op === 'writeSteps'))
  assert.deepEqual(outcome(told, { skips: false }), outcome({ heat, field }, { skips: false }))
})

test('a slow heat with late turns repeats, replays from its trace, and from its tape without Relate', async () => {
  // Reads around the 100 ms a turn has at 60 draws and the 133 ms it has at 30.
  const slow = handSetTimes('4x')
  const times = {
    ...slow,
    service: (name, rank) => (READS.includes(name) ? 40 + 160 * rank : slow.service(name, rank)),
  }
  for (const [fps, rules, seed] of [
    ['60', '3', 2],
    ['30', '2', 1],
  ]) {
    const options = { knows: 'saw' }
    const first = await race({ seed, rules, fps, device: { times, trace: { options } } })
    const { heat, field, device } = first
    assert.ok(field.stats.late > 5 && field.stats.onTime > 5 && field.stats.retries > 0)
    // No rider of the field is a player, and the stories are told all the same.
    assert.equal(heat.player, null)
    assert.ok(device.told.length > 0)

    const { trace } = device
    if (fps === '60') {
      // On an engine that has raced nothing before.
      const fresh = await mindEngine({ worker: true })
      const own = await courseWorld(fresh, course)
      const again = await race({
        ...{ seed, rules, fps, engine: fresh, world: own },
        device: { times, trace: { options } },
      })
      await own.free()
      assert.deepEqual(again.device.trace, trace)
    }

    const replayed = await race({ seed, rules, fps, device: { replay: JSON.parse(JSON.stringify(trace)) } })
    const same = compareTraces(trace, replayed.device.trace, { answers: true })
    assert.equal(same.first, null, same.text)
    for (const field of ['gap', 'place', 'error', 'tx', 'pair'])
      assert.ok(same.compared.includes('messages.' + field), same.text)
    assert.deepEqual(outcome(replayed), outcome(first))

    const setup = setupOf(seed, rules)
    const riders = setup.make()
    const copy = new Heat(course, riders, { seed, rules, start: setup.start, ...setup.options })
    tapedMinds(copy, heat.intents, riders.brains)
    while (!copy.done) copy.update(deviceTick(fps), none, 0)
    for (const list of ['intents', 'events', 'splits']) assert.deepEqual(copy[list], heat[list])
    assert.deepEqual(
      copy.riders.map((r) => r.finishedAt),
      heat.riders.map((r) => r.finishedAt),
    )
    if (fps === '60') continue

    // One answer a draw later is another heat, and says where.
    const moved = structuredClone(trace)
    const alone = (m) => !moved.messages.some((o) => o !== m && o.gap >= m.gap && o.gap <= m.gap + 1)
    const at = moved.messages.findIndex((m) => m.name === 'mind.turn' && m.draw > 200 && alone(m))
    moved.messages[at].gap++
    const says = new RegExp(`message ${at}\\b|message ${at + 1}\\b`)
    let text
    try {
      const other = await race({ seed, rules, fps, device: { replay: moved } })
      text = compareTraces(trace, other.device.trace, { answers: true }).text
    } catch (error) {
      text = error.message
    }
    assert.match(text, says)
    // So is a message it does not expect.
    const strange = structuredClone(trace)
    strange.messages[at].digest = '0'.repeat(16)
    await assert.rejects(
      race({ seed, rules, fps, device: { replay: strange } }),
      new RegExp(
        `does not expect message ${at} \\(mind.turn\\) in draw ${strange.messages[at].draw}: digest`,
      ),
    )
    // A call that leaves its transaction is one too, though nothing else about it changes.
    const loose = structuredClone(trace)
    const inside = loose.messages.findIndex((m) => m.op === 'call' && m.tx !== undefined)
    delete loose.messages[inside].tx
    await assert.rejects(
      race({ seed, rules, fps, device: { replay: loose } }),
      new RegExp(`does not expect message ${inside} .*: tx is \\d+, not undefined`),
    )
    // A page may stop a heat early. Its trace begins with its first draw and ends with its last.
    assert.ok(trace.messages[0].draw === 0)
    const short = structuredClone(trace)
    short.draws.length = 600
    const { tick, clock, lengths } = short.draws.at(-1)
    short.messages = short.messages.filter((m) => m.draw < 600)
    for (const m of short.messages)
      if (m.gap >= 600) Object.assign(m, { gap: null, place: null, took: 0, receive: 0, error: null })
    for (const key of ['events', 'intents', 'splits']) short[key].length = lengths[key]
    for (const f of short.finishes) if (f.time > clock) f.time = null
    const early = await race({ seed, rules, fps, device: { replay: short } })
    assert.equal(early.heat.ticks, tick)
    const said = (t) =>
      t.messages.map((m) => [m.name, m.digest, m.graph, m.tx, m.draw, m.gap, m.place].join())
    assert.deepEqual(said(early.device.trace), said(short))
    for (const key of ['intents', 'events']) assert.deepEqual(early.device.trace[key], short[key])
    // Traces of format 1 had no tx, no pair, and numbered a graph only once it was sent something.
    const old = structuredClone(short)
    const seen = new Map([[null, null]])
    old.format = 1
    for (const d of old.draws) delete d.lengths
    for (const m of old.messages) {
      if (!seen.has(m.graph)) seen.set(m.graph, seen.size - 1)
      m.graph = seen.get(m.graph)
      delete m.tx
      delete m.pair
    }
    const fromOld = await race({ seed, rules, fps, device: { replay: old } })
    const told = early.device.trace
    for (const key of ['intents', 'events', 'splits', 'finishes', 'counts'])
      assert.deepEqual(fromOld.device.trace[key], told[key])
    assert.deepEqual(said(fromOld.device.trace), said(told))
    await assert.rejects(race({ seed: 3, fps, device: { replay: trace } }), /the trace is of seed 1, not 3/)
  }
})

test('silent minds race exactly as their control at the game’s ticks', async () => {
  for (const [fps, rules, control, times] of [
    ['60', '2', 'v2', DEVICES['1x']],
    ['30', '3', 'v3', DEVICES['4x']],
  ]) {
    const plain = setupOf(4, rules, control)
    const watch = frozenWatch()
    const { heat } = runHeat(course, plain.make(), {
      ...{ seed: 4, rules, start: plain.start, each: watch.each, dt: deviceTick(fps) },
      ...plain.options,
    })
    const expected = watch.result(heat)
    const silences = {
      'no answer at all': () => null,
      'every read of a turn answered with null': ({ statement }) =>
        READS.includes(statement) ? { result: null } : undefined,
    }
    for (const [how, answer] of Object.entries(silences)) {
      const seen = frozenWatch()
      const raced = await race({ seed: 4, rules, fps, each: seen.each, device: { times, answer } })
      // With no answer the first turn never ends, and no other starts beside it.
      assert.ok(raced.field.stats.turns >= 1, how)
      assert.ok(!raced.heat.intents.some((e) => e.tactic !== null), how)
      assert.deepEqual(seen.result(raced.heat), expected, `${how}, ${fps}`)
    }
  }
})

test('a slow read is late and takes effect on the first tick after its answer', async () => {
  const times = table({ service: (name, rank) => (isRead({ name }) ? 80 + 120 * rank : 0) })
  const raced = await race({ fps: '30', device: { times, stories: false } })
  const { stats } = raced.field
  const reads = readsOf(raced).filter((m) => m.handled !== null)
  const due = new Set()
  let late = 0
  for (const m of reads) {
    assert.ok(m.handled >= m.sent + m.took)
    if (m.handledTick >= m.tick + LAG) late++
    due.add(m.rider + '@' + Math.max(m.tick + LAG, m.handledTick + 1))
  }
  assert.ok(late > 20 && late < reads.length)
  // A rider that finished in the meantime is asked no more.
  assert.ok(stats.late <= late && stats.late > late - 5)
  assert.equal(stats.missed, 0)
  for (const { rider, tick } of raced.heat.intents) assert.ok(due.has(rider + '@' + tick), `${rider} ${tick}`)
})

test('a stopped read is sent again once, at once, and a second stop ends the turn', async () => {
  const stopped = () => 9
  const once = await race({
    fps: '30',
    device: { times: table({ timeoutRate: (_, attempt) => (attempt === 1 ? 1 : 0), stopped }) },
  })
  const reads = readsOf(once).filter((m) => m.handled !== null)
  const { stats } = once.field
  assert.ok(stats.turns > 100)
  assert.equal(stats.retries, stats.turns)
  assert.equal(stats.missed, 0)
  assert.ok(once.heat.intents.length > 0)
  for (let i = 0; i + 1 < reads.length; i += 2) {
    const [first, second] = [reads[i], reads[i + 1]]
    assert.deepEqual([first.attempt, second.attempt], [1, 2])
    assert.match(first.error, /^mind\.turn(Ahead)?: query timed out after 8ms$/)
    assert.deepEqual([second.error, first.took], [null, 9])
    assert.deepEqual([second.rider, second.name], [first.rider, first.name])
    assert.equal(second.sent, first.handled)
  }
  const never = await race({ fps: '30', device: { times: table({ timeoutRate: () => 1, stopped }) } })
  assert.equal(never.field.stats.retries, never.field.stats.turns)
  assert.ok(never.field.stats.missed > 100)
  assert.equal(never.heat.intents.length, 0)
  assert.ok(!never.device.messages.some((m) => m.op === 'record'))
})

test('a record that fails joins the next, and after three the oldest is dropped but for its strikes', async () => {
  // Eight records of one rider fail in a row, from the first that carries a strike.
  let bad = null
  let left = 8
  const sent = []
  const raced = await race({
    fps: '30',
    seed: 1,
    device: {
      stories: false,
      times: DEVICES['1x'],
      answer(message, { rider, strikes }) {
        if (message.op !== 'record') return
        if (bad === null && strikes.length) bad = rider
        if (rider !== bad) return
        const fails = left-- > 0
        sent.push({ fails, records: message.records.length, seqs: strikes.map((s) => s.seq) })
        return fails ? { error: 'mind.record: broken' } : undefined
      },
    },
  })
  const { records } = raced.field.stats
  assert.deepEqual(
    sent.slice(0, 8).map((s) => s.fails),
    Array(8).fill(true),
  )
  const sizes = sent.map((s) => s.records)
  // Turns with nothing new wait with the others without adding a record worth sending.
  assert.ok(sizes[0] === 1 && sizes[1] > sizes[0])
  assert.ok(Math.max(...sizes) <= 4)
  assert.equal(records.failed, 8)
  assert.ok(records.dropped > 0)
  for (let i = 1; i <= 8; i++)
    for (const seq of sent[i - 1].seqs)
      assert.ok(sent[i].seqs.includes(seq), `record ${i} lost strike ${seq}`)
  // Written once it can be, and then not again.
  assert.ok(!sent[9].seqs.includes(sent[0].seqs[0]))
})

test('work queued ahead of a rider costs it one draw, not two', async () => {
  // A heat graph write keeps the worker for three draws.
  const times = table({ service: (name) => (name === 'writeSteps' ? 100 : 0) })
  const log = []
  const raced = await race({
    fps: '30',
    device: { times },
    each: (heat, { stats }) =>
      log.push([stats.queueSkips, stats.turns, heat.riders.filter((r) => r.race.phase === 'ski').length]),
  })
  assert.ok(raced.field.stats.queueSkips > 20)
  let turns = -1
  let skiing = 0
  for (let i = 1; i < log.length; i++) {
    if (log[i][0] === log[i - 1][0]) continue
    assert.equal(log[i][0], log[i - 1][0] + 1)
    // The rider made to wait last time has had its turn, unless it has stopped to shoot or finished.
    assert.ok(log[i][1] > turns || log[i][2] < skiing, JSON.stringify([i, ...log[i]]))
    turns = log[i][1]
    skiing = log[i][2]
  }
  const writes = raced.device.messages.filter((m) => m.name === 'writeSteps')
  const behind = readsOf(raced).filter((m) => writes.some((w) => w.sent < m.sent && w.handled > m.sent))
  assert.ok(behind.length > 20)
  assert.ok(behind.every((m) => m.handled === null || m.handled > m.sent))
})

test('messages cost the page what the table says, and a dear draw starts no turn', async () => {
  const dear = await race({ fps: '30', device: { times: table({ send: () => FRAME_BUDGET_MS }) } })
  const { messages } = dear.device
  assert.ok(messages.every((m) => m.send === (m.draw < 0 ? 0 : FRAME_BUDGET_MS)))
  assert.ok(dear.field.stats.skipped > 100 && dear.field.stats.turns > 100)
  const sent = new Set(messages.map((m) => m.draw))
  // A turn starts after the ticks of its draw, so what the draw before it sent counts against it.
  for (const m of readsOf(dear)) assert.ok(!sent.has(m.draw - 1), `a turn in draw ${m.draw}`)
})

test('draws of two lengths come in the share asked for, and the control gets the same', async () => {
  const draws = mixedDraws(0.37)
  const mix = Array.from({ length: 4000 }, (_, i) => draws(i, 4))
  assert.ok(mix.every(({ dt, ticks }) => (dt === 0.0333 ? ticks === 3 : dt === 0.0334 && ticks === 4)))
  assert.ok(Math.abs(mix.filter((d) => d.ticks === 4).length / mix.length - 0.37) < 0.025)
  assert.deepEqual(draws(9, 4), draws(9, 4))
  const plain = setupOf(4, '2', 'v2')
  const watch = frozenWatch()
  const { heat } = runDrawnHeat(course, plain.make(), draws, {
    ...{ seed: 4, rules: '2', start: plain.start, each: watch.each },
    ...plain.options,
  })
  const seen = frozenWatch()
  const trace = { options: {} }
  const raced = await race({
    ...{ seed: 4, fps: '30', each: seen.each },
    device: { times: DEVICES['4x'], draws, trace, answer: () => null },
  })
  assert.deepEqual(seen.result(raced.heat), watch.result(heat))
  const slow = await race({ seed: 4, fps: '30', device: { times: DEVICES['4x'], draws, trace } })
  assert.deepEqual(new Set(slow.device.trace.draws.map((d) => d.ticks)), new Set([3, 4]))
  const again = await race({ seed: 4, fps: '30', device: { replay: slow.device.trace } })
  const same = compareTraces(slow.device.trace, again.device.trace, { answers: true })
  assert.equal(same.first, null, same.text)
  await assert.rejects(race({ device: { draws } }), /have their draws/)
  assert.throws(() => mixedDraws(37), /from 0 to 1/)
})

test('no answer comes while a draw keeps the page busy, and one worker takes all messages in turn', async () => {
  const slow = DEVICES['4x']
  // As long as such a write or a poll takes on a page slowed four times.
  const service = (name, rank) => (['writeSteps', 'stories'].includes(name) ? 60 : slow.service(name, rank))
  const raced = await race({ fps: '30', device: { times: { ...slow, service }, busyMs: 20 } })
  let last = null
  for (const m of raced.device.messages.filter((m) => m.handled !== null && m.draw >= 0)) {
    assert.ok(m.sent <= m.reached && m.reached <= m.began && m.began <= m.ended && m.ended <= m.handled)
    const into = m.handled % (1000 / 30)
    assert.ok(into > 20 - 1e-6 || into < 1e-6 || 1000 / 30 - into < 1e-6, `handled ${into} ms into a draw`)
    if (last) assert.ok(m.reached >= last.reached)
    last = m
  }
  // One worker takes them in turn, so a read waits for a heat graph write or a story before it.
  const messages = raced.device.messages.filter((m) => m.draw >= 0 && m.began !== null)
  let free = 0
  const behind = { writeSteps: 0, stories: 0 }
  let before = null
  for (const m of messages.toSorted((a, b) => a.began - b.began || a.ended - b.ended)) {
    assert.ok(m.began >= free, `${m.name} began while ${before?.name} ran`)
    if (isRead(m) && before && m.reached < before.ended && before.name in behind) {
      assert.equal(m.began, before.ended)
      behind[before.name]++
    }
    free = m.ended
    before = m
  }
  assert.ok(behind.writeSteps > 0 && behind.stories > 0, JSON.stringify(behind))
  const heat = race({ fps: '30', device: { busyMs: 40 } })
  await assert.rejects(heat, /cannot keep the page busy/)
})

test('the race starts only once every message of the loading is answered, and none is in a trace', async () => {
  const heat = new Heat(course, setupOf(1, '2').make(), { seed: 1, rules: '2' })
  const sim = await slowWorker(engine, heat, { times: DEVICES['4x'], trace: {} })
  const opening = sim.client.create()
  assert.throws(() => sim.start([]), /a message of the loading is still open/)
  const handle = await sim.during(opening)
  sim.start([])
  await sim.draw(1 / 30, 3)
  const freed = sim.client.free(handle)
  const { messages, draws } = await sim.finish()
  assert.deepEqual(
    messages.map((m) => [m.op, m.draw, m.graph]),
    [['free', 0, 0]],
  )
  assert.equal(draws.length, 1)
  sim.stop()
  await sim.during(freed)
  sim.close()
})

test('a held-out seed is refused, and no option lets one through', async () => {
  // Entries of another seed and a limit of no time, so no heat of a held-out seed is raced here.
  const setup = setupOf(1, '2')
  const entries = setup.make()
  const options = { seed: 100001, rules: '2', limit: 0 }
  const more = { engine, world, lines: setup.lines, brains: entries.brains }
  const refused = /seed 100001 is held out/
  await assert.rejects(runMindHeat(course, entries, { ...options, ...more, device: {} }), refused)
  assert.throws(() => runDrawnHeat(course, entries, mixedDraws(0), options), refused)
  const asked = { ...options, heldOut: true }
  assert.throws(() => runDrawnHeat(course, entries, mixedDraws(0), asked), refused)
  await assert.rejects(
    runMindHeat(course, entries, { ...asked, ...more, device: { heldOut: true } }),
    refused,
  )
})

test('what a table or a device lacks stops the heat with its name', async () => {
  const some = table({
    service(name) {
      if (name === 'mind.witness') throw new Error('no time for ' + name)
      return 1
    },
  })
  await assert.rejects(race({ fps: '30', device: { times: some } }), /no time for mind\.witness/)
  assert.throws(() => DEVICES['4x'].service('mind.choice', 0.5), /none for mind\.choice/)
  assert.throws(() => handSetTimes('6x'), /1x or 4x, not 6x/)
  await assert.rejects(race({ device: { times: {} } }), /a table of times needs service/)
  await assert.rejects(race({ world: { handle: 1 }, device: {} }), /list of hazards/)
  await assert.rejects(race({ fps: '20', device: {} }), /60, 30 or unpaced, not 20/)
  await assert.rejects(race({ device: { trace: {} } }), /game’s loop/)
  // Both engines still race.
  assert.ok((await race({ fps: '30', device: {} })).heat.done)
})

test('a rank depends on its key alone, and the hand-set curves run through their points', () => {
  const ranks = Array.from({ length: 4000 }, (_, i) => rankOf('7|p03|' + i + '|mind.turn|1|work'))
  assert.equal(rankOf('a|b'), rankOf('a|b'))
  assert.ok(ranks.every((r) => r > 0 && r < 1))
  for (const p of [0.05, 0.5, 0.95])
    assert.ok(Math.abs(ranks.filter((r) => r < p).length / ranks.length - p) < 0.025)
  // Neighbouring ticks have nothing to do with each other.
  const steps = ranks.slice(1).map((r, i) => (r - 0.5) * (ranks[i] - 0.5))
  assert.ok(Math.abs(steps.reduce((a, b) => a + b) / steps.length) * 12 < 0.06)
  for (const [p, z] of [
    [0.5, 0],
    [0.95, 1.6448536],
    [0.01, -2.3263479],
    [0.999, 3.0902323],
  ])
    assert.ok(Math.abs(normalAt(p) - z) < 1e-6)
  const near = (a, b) => assert.ok(Math.abs(a - b) < b * 1e-3, `${a} ${b}`)
  near(DEVICES['4x'].service('mind.turn', 0.5), 5.8)
  near(DEVICES['4x'].service('mind.turn', 0.95), 12.2)
  near(handSetTimes('4x', { scale: 3 }).recordFixed(0.5), 7.5)
  assert.equal(handSetTimes('4x', { scale: 3 }).timeoutRate('mind.turnAhead', 1), 0.36)
})
