// The shared ground of the paced comparison: the field a page can make, the draw loop beside the game's
// own stepRace, a heat's dt, and the trace of a heat and its first difference.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { lines as courses, makeCourse } from '../src/geo.js'
import { Heat, human } from '../src/heat.js'
import { SUBSTEP } from '../src/race.js'
import { castEntries } from '../src/rivals/field.js'
import { difficultyCast, directed, director } from '../src/rivals/director.js'
import { cast } from '../src/rivals/personas.js'
import { v2, v3 } from '../src/rivals/policy.js'
import { minded } from '../src/rivals/minded.js'
import { Storyteller } from '../src/relate/stories.js'
import { fieldLoop, playerView, storyTurn, ticksIn } from '../scripts/relate/field-loop.mjs'
import { fieldSetup, needsLines } from '../scripts/relate/heat-field.mjs'
import { fieldFor, heatSetup, linesFor, runHeat, startFor } from '../scripts/relate/heat-runner.mjs'
import { checkTrace, firstDifference, messageDigest, traceWriter } from '../scripts/relate/turn-trace.mjs'
import { grid } from './grid.js'
import { forbidHeldOut } from './held-out.js'
import { fromMain } from './main-source.js'

const none = new Set()
const course = makeCourse(grid, 'rising-wolf')

test('heatSetup and a page’s fieldSetup make the field the game’s own parts make, on every course', () => {
  const game = (course, seed, rules, policy) => {
    const lines = linesFor(course)
    const drive = (p) =>
      policy === 'mind'
        ? minded(p, lines, undefined, { graded: rules === '3' })
        : { v2, v3 }[policy](p, lines)
    const entries = castEntries(course, 8, seed, { cast: difficultyCast('normal', cast), drive })
    return directed(entries, director({ player: 'you' }))
  }
  // Who starts where, and where the first seconds take them: that shows each rider's policy too.
  const race = (course, entries, seed, rules, options) => {
    const heat = new Heat(course, entries, { seed, rules, ...options })
    while (heat.clock < 2) heat.update(1 / 60, none, 0)
    return heat.riders.map((r) => [r.id, r.name, r.persona, r.lane, r.race.d, r.race.x, r.race.speed])
  }
  assert.equal(courses.length, 14)
  for (const { id } of courses) {
    const course = makeCourse(grid, id)
    for (const [policy, rules] of [
      ['baseline', '1'],
      ['v2', '2'],
      ['v3', '3'],
      ['mind', '3'],
    ]) {
      const settings = {
        seed: 7,
        riders: 8,
        rules,
        policy,
        difficulty: policy === 'baseline' ? null : 'normal',
      }
      const setup = heatSetup(course, settings)
      const page = fieldSetup(course, settings, linesFor(course))
      assert.deepEqual(setup.start, { type: 'mass' })
      assert.equal(page.startType, setup.startType)
      assert.deepEqual(page.options, setup.options)
      assert.deepEqual(setup.options, policy === 'baseline' ? {} : { penalties: true })
      assert.deepEqual(page.lines, setup.lines)
      const made = setup.make()
      const ids = policy === 'mind' ? made.map((e) => e.id) : []
      assert.deepEqual([...made.brains.keys()], ids)
      const expected = policy === 'baseline' ? fieldFor(course.run, 7, 8) : game(course, 7, rules, policy)
      const raced = race(course, expected, 7, rules, setup.options)
      assert.deepEqual(race(course, made, 7, rules, setup.options), raced, `${id} ${policy}`)
      assert.deepEqual(race(course, page.make(), 7, rules, page.options), raced, `${id} ${policy} on a page`)
    }
  }
})

test('a field that cannot be made says why', () => {
  assert.throws(() => heatSetup(course, { seed: 1, riders: 8, policy: 'v9' }), /unknown policy v9/)
  assert.throws(() => heatSetup(course, { seed: 1, riders: 8, difficulty: 'normal' }), /a difficulty needs/)
  assert.throws(() => fieldSetup(course, { seed: 1, riders: 8, policy: 'v2' }, null), /has no baked lines/)
  assert.deepEqual(['baseline', 'rival', 'v2', 'v3', 'mind', 'toString'].map(needsLines), [
    ...[false, true, true, true, true],
    false,
  ])
})

test('the modules a page shares with Node reach no Node module', () => {
  const seen = new Set()
  const visit = (url) => {
    if (seen.has(url.href)) return
    seen.add(url.href)
    assert.ok(existsSync(url), url.href)
    const code = readFileSync(url, 'utf8')
    for (const [, from] of code.matchAll(/^(?:import|export)\b(?:[^'"()]*?\bfrom)?\s+['"]([^'"]+)['"]/gm)) {
      // The dev server serves packages to a page, but no module of Node's own.
      assert.match(from, /^(\.\.?\/|three\b)/, `${url.pathname} imports ${from}`)
      if (from.startsWith('.')) visit(new URL(from, url))
    }
  }
  for (const name of ['heat-field', 'field-loop', 'turn-trace'])
    visit(new URL(`../scripts/relate/${name}.mjs`, import.meta.url))
  assert.ok(seen.size > 20)
})

// The game's own stepRace over `heat`, logging what it calls. Returns (dt) => steps one drawn frame.
function gameLoop(heat, log) {
  const nothing = () => {}
  const race = heat.player.race
  return fromMain('stepRace', {
    __RELATE__: true,
    SUBSTEP,
    race,
    run: { update: (dt, keys, steer) => (log.push('tick ' + dt), heat.update(dt, keys, steer)) },
    riderMinds: { frame: () => log.push('frame'), stopTurns: () => log.push('stop') },
    stories: {},
    tellStory: () => log.push('story'),
    keys: none,
    world: { conditions: { gusts: null } },
    tape: { record: nothing, duration: 0 },
    atlas: { sight: nothing },
    sound: { fx: nothing, rangeCue: nothing },
    $: () => ({ hidden: true }),
    rangeInput: () => null,
    rangeCues: () => [],
    ...{ phases: null, debug: null, practice: false, hudDelta: 0, jostled: race.jostle ?? null },
    ...{ rangeTrack: null, cues: [], flinch: nothing, resetInput: nothing, closeCard: nothing },
  })
}
const ourLoop = (heat, log, options) =>
  fieldLoop(heat, {
    tick: (dt) => (log.push('tick ' + dt), heat.update(dt, none, 0)),
    frame: () => log.push('frame'),
    stop: () => log.push('stop'),
    story: () => log.push('story'),
    ...options,
  })

const FRAMES = { [1 / 60]: 2, [1 / 30]: 3, 0.0334: 4, 0.12: 11 }

// The player leaves with everyone, first or second at an interval start, and by its par in a pursuit:
// there it has riders away before it, as the second of an interval start does.
for (const [start, at] of [
  ['mass', 0],
  ['interval', 0],
  ['interval', 1],
  ['pursuit', 0],
])
  test(`a draw calls ticks, frame and story in the order of the game’s stepRace: ${start} start, player ${at}`, (t) => {
    forbidHeldOut(t)
    const setup = heatSetup(course, { seed: 3, riders: 8, rules: '3', policy: 'v3' })
    const make = () => {
      const entries = setup.make()
      Object.assign(entries[at], { id: 'player', persona: undefined, drive: human })
      return entries
    }
    const from = startFor(start, course, make, { seed: 3, rules: '3', pursuit: 'par', penalties: true })
    const field = () => new Heat(course, make(), { seed: 3, rules: '3', penalties: true, start: from })
    for (const [frame, ticks] of Object.entries(FRAMES)) {
      const dt = Number(frame)
      assert.equal(ticksIn(dt), ticks)
      const [theirs, ours] = [[], []]
      const [a, b] = [field(), field()]
      const [game, loop] = [gameLoop(a, theirs), ourLoop(b, ours)]
      const counted = new Set()
      const wait = a.player.start
      assert.equal(wait > 0, start === 'pursuit' || at > 0)
      for (let t = 0; t < wait + 6; t += dt) {
        const phase = a.player.race.phase
        const others = a.riders.some((r) => r !== a.player && r.race.phase !== 'count')
        counted.add(phase + (others ? ', others away' : ''))
        theirs.push('draw')
        ours.push('draw')
        game(dt, none, 0)
        assert.equal(loop(dt), ticks)
        const drawn = theirs.slice(theirs.lastIndexOf('draw') + 1)
        const steps = Array(ticks).fill('tick ' + dt / ticks)
        const order = phase === 'count' ? ['frame', ...steps, 'story'] : [...steps, 'frame', 'story']
        assert.deepEqual(drawn, order)
      }
      const alone = start === 'interval' && at === 0
      const waits = wait > 0 ? ['count, others away'] : []
      assert.deepEqual([...counted], ['count', ...waits, alone ? 'ski' : 'ski, others away'])
      assert.deepEqual(ours, theirs)
      assert.deepEqual(
        b.riders.map((r) => [r.race.d, r.race.x]),
        a.riders.map((r) => [r.race.d, r.race.x]),
      )
      assert.deepEqual(b.events, a.events)
    }
  })

test('the race and the minds stop within the draw in which the player finishes, as in the game', () => {
  // Three ticks of countdown and seven of race, whatever they last.
  const short = () => {
    let left = 10
    const race = { phase: 'count' }
    const update = () => (race.phase = --left > 7 ? 'count' : left > 0 ? 'ski' : 'done')
    return { player: { race }, riders: [{ race }], update }
  }
  for (const frame of Object.keys(FRAMES)) {
    const dt = Number(frame)
    const [theirs, ours] = [[], []]
    const [a, b] = [short(), short()]
    const [game, loop] = [gameLoop(a, theirs), ourLoop(b, ours)]
    for (let i = 0; i < 7; i++) {
      game(dt, none, 0)
      loop(dt)
    }
    assert.deepEqual(ours, theirs)
    assert.equal(ours.filter((s) => s.startsWith('tick')).length, 10)
    assert.ok(ours.includes('stop'))
  }
})

test('without a player the loop counts down to the first start and goes on to the last finish', () => {
  const riders = [{ race: { phase: 'count' } }, { race: { phase: 'count' } }]
  const heat = {
    riders,
    get done() {
      return riders.every((r) => r.race.phase === 'done')
    },
  }
  const log = []
  const step = fieldLoop(heat, {
    tick: () => log.push('tick'),
    frame: () => log.push('frame'),
    stop: () => log.push('stop'),
  })
  const drawn = () => (log.splice(0), step(1 / 60), log.join(' '))
  assert.equal(drawn(), 'frame tick tick')
  riders[1].race.phase = 'ski'
  assert.equal(drawn(), 'tick tick frame')
  riders[1].race.phase = 'done'
  assert.equal(drawn(), 'tick tick frame')
  riders[0].race.phase = 'done'
  assert.equal(drawn(), 'stop')
  assert.throws(() => step(0), /positive dt/)
  assert.throws(() => step(1 / 60, 1.5), /whole number of ticks/)
})

test('a draw takes the ticks it is given, each its share of the draw', () => {
  for (const [dt, ticks] of [
    [1 / 60, 5],
    [1 / 30, 1],
  ]) {
    const heat = new Heat(course, plainField(), { seed: 5, rules: '2' })
    const log = []
    const step = fieldLoop(heat, { tick: (dt) => log.push(dt) })
    assert.notEqual(ticksIn(dt), ticks)
    assert.equal(step(dt, ticks), ticks)
    assert.deepEqual(log, Array(ticks).fill(dt / ticks))
  }
})

const plainField = () => fieldFor(course.run, 5, 8)

test('a heat with no player tells stories through a view, which leaves it as it was', () => {
  const heat = new Heat(course, plainField(), { seed: 5, rules: '2' })
  assert.throws(() => new Storyteller(heat).tick(), TypeError)
  assert.throws(() => storyTurn(null, heat), /pass playerView/)
  const view = playerView(heat)
  assert.equal(view.player, heat.riders[0])
  assert.equal(playerView(heat, heat.riders[3]).player, heat.riders[3])
  assert.equal(heat.player, null)
  const asks = []
  const flushes = []
  let ms = 0
  const story = storyTurn({ elapsed: () => (ms += 2) }, view)
  const told = []
  const step = fieldLoop(heat, {
    story: () => {
      const it = story.tell()
      if (it) told.push(it)
    },
  })
  for (let i = 0; i < 60; i++) step(1 / 30)
  assert.deepEqual(asks, [])
  story.attach({
    ask: async (name) => (asks.push(name), []),
    flush: async (spent, listening) => flushes.push([spent, listening]),
  })
  while (heat.clock < 40) step(1 / 30)
  assert.ok(told.length > 0 && asks.length > 0)
  assert.ok(flushes.every(([spent, listening]) => spent === 2 && listening))
  // The same heat without a story races the same.
  const quiet = new Heat(course, plainField(), { seed: 5, rules: '2' })
  while (quiet.clock < heat.clock) quiet.update(1 / 30 / 3, none, 0)
  assert.deepEqual(quiet.events, heat.events)
})

test('storyTurn does as the game’s tellStory', () => {
  const run = (make) => {
    const log = []
    let ms = 0
    const heat = new Heat(course, plainField(), { seed: 5, rules: '2' })
    const view = playerView(heat)
    const relate = { elapsed: () => (ms += 3) }
    const session = {
      ask: async (name) => (log.push('ask ' + name), []),
      flush: async (...args) => log.push(args),
    }
    const tell = make({ view, relate, session, log })
    while (heat.clock < 30) {
      heat.update(1 / 30, none, 0)
      tell()
    }
    return log
  }
  const ours = run(({ view, relate, session, log }) => {
    const story = storyTurn(relate, view)
    story.attach(session)
    return () => {
      const it = story.tell()
      if (it) log.push(it)
    }
  })
  const theirs = run(({ view, relate, session, log }) => {
    const stories = new Storyteller(view)
    stories.attach(session.ask)
    return fromMain('tellStory', {
      ...{ __RELATE__: true, relate, stories, storyMark: 0, race: view.player.race },
      run: { session, heat: view },
      notify: () => {},
      caption: (story) => log.push(story),
      spoken: () => false,
    })
  })
  assert.ok(ours.some((entry) => entry.kind))
  assert.deepEqual(ours, theirs)
})

test('a story is told as quiet whenever the player does not ski, as in the game', () => {
  const run = (make) => {
    const race = { phase: 'count' }
    const log = []
    const tell = make({ ...new Heat(course, plainField(), { seed: 5 }), player: { race } }, race, log)
    for (const phase of ['count', 'ski', 'range', 'leaving', 'ski', 'done']) {
      race.phase = phase
      tell()
    }
    return log
  }
  const ours = run((view, race, log) => {
    const story = storyTurn(null, view)
    story.stories.tick = (quiet) => (log.push(quiet), null)
    return () => story.tell()
  })
  const theirs = run((view, race, log) =>
    fromMain('tellStory', {
      ...{ __RELATE__: true, relate: null, storyMark: 0, race, run: {} },
      stories: { tick: (quiet) => (log.push(quiet), null) },
    }),
  )
  assert.deepEqual(ours, [true, false, true, true, false, true])
  assert.deepEqual(theirs, ours)
})

test('the first flush of a story is told only what the engine spent since the loop began', () => {
  let ms = 5000
  const story = storyTurn({ elapsed: () => ms }, playerView(new Heat(course, plainField(), { seed: 5 })))
  const told = []
  const session = { ask: async () => [], flush: async (spent) => told.push(spent) }
  story.attach(session)
  for (const spent of [1.5, 0, 4]) {
    ms += spent
    story.tell()
  }
  assert.deepEqual(told, [1.5, 0, 4])
  // Without an engine there is no time to tell of.
  const without = storyTurn(null, playerView(new Heat(course, plainField(), { seed: 5 })))
  without.attach(session)
  without.tell()
  assert.deepEqual(told, [1.5, 0, 4, 0])
})

test('runHeat steps by dt, 1/60 s unless told otherwise', () => {
  const race = (options) => {
    const { heat, updates } = runHeat(course, plainField(), { seed: 5, rules: '2', ...options })
    return { updates, events: heat.events, splits: heat.splits, times: heat.riders.map((r) => r.finishedAt) }
  }
  const usual = race()
  const heat = new Heat(course, plainField(), { seed: 5, rules: '2' })
  let updates = 0
  for (; !heat.done; updates++) heat.update(1 / 60, none, 0)
  assert.equal(usual.updates, updates)
  assert.deepEqual(usual.events, heat.events)
  assert.deepEqual(race({ dt: 1 / 60 }), usual)
  // A draw of the game at 60 frames is two such updates.
  const fine = race({ dt: 1 / 120 })
  const drawn = new Heat(course, plainField(), { seed: 5, rules: '2' })
  const step = fieldLoop(drawn)
  while (!drawn.done) step(1 / 60)
  assert.ok(fine.updates > updates * 1.9)
  assert.deepEqual(drawn.events, fine.events)
  for (const dt of [0, -1, NaN]) assert.throws(() => race({ dt }), /positive dt/)
})

// A trace cut by hand with its counts put right, so that it is the trace of a heat that did less.
function recount(trace) {
  const ends = trace.finishes.filter((f) => f.time !== null).length
  const held = { ...trace, finishes: { length: ends } }
  for (const { lengths } of trace.draws)
    for (const list of Object.keys(lengths)) lengths[list] = Math.min(lengths[list], held[list].length)
  trace.draws.at(-1).lengths.finishes = ends
}

// A short heat with made-up minds: from draw 100, past the countdown, a read each fourth draw, answered in the gap after the next draw,
// and an intent when the answer comes.
function traced({ change = () => {}, handle = 40 } = {}) {
  const heat = new Heat(course, plainField(), { seed: 5, rules: '2' })
  heat.intents = []
  const trace = traceWriter(heat, { options: { fps: 30, senses: undefined }, commit: 'abc', engine: '1' })
  const step = fieldLoop(heat)
  let id = handle
  const waiting = []
  for (let k = 0; k < 300; k++) {
    trace.draw(1 / 30, 3)
    step(1 / 30)
    if (waiting.length) {
      const entry = trace.handled(waiting.shift(), { took: 1.5, reached: k, began: k, ended: k + 0.5 })
      entry.receive = 0.25
      const it = { tactic: 'block', target: 'r2', lane: null, expiry: heat.clock + 2, reason: 'grudge' }
      heat.intents.push({ tick: heat.ticks, t: heat.clock, rider: 'r1', ...it })
    }
    if (k < 100 || k % 4) continue
    const message = { id: ++id, op: 'call', handle: handle + (k % 8), statement: 'mind.turn' }
    trace.sent({ ...message, params: { station: k, near: ['r2'], gap: undefined } }).send = 0.5
    waiting.push(id)
  }
  const stats = { turns: 50, finished: 50, late: 0, records: { committed: 45, reasons: {} }, turnMs: [1] }
  const made = trace.finish(stats)
  change(made)
  return JSON.parse(JSON.stringify(made))
}

test('a trace survives JSON, and the same heat traced twice has no difference', () => {
  const a = traced()
  assert.deepEqual(checkTrace(a), a)
  assert.deepEqual(a, traced())
  assert.deepEqual(a.heat, {
    ...{ course: 'rising-wolf', seed: 5, rules: '2', options: { fps: 30 } },
    ...{ commit: 'abc', engine: '1' },
  })
  assert.equal(a.messages.length, 50)
  const { digest, ...first } = a.messages[0]
  assert.deepEqual(first, {
    ...{ op: 'call', name: 'mind.turn', graph: 0, draw: 100, send: 0.5, receive: 0.25 },
    ...{ reached: 101, began: 101, ended: 101.5, gap: 101, place: 0, error: null, took: 1.5 },
  })
  assert.equal(a.messages[1].graph, 1)
  assert.equal(a.messages[2].graph, 0)
  assert.ok(a.events.length > 0 && a.splits.length > 0)
  assert.deepEqual(Object.keys(a.counts), ['turns', 'finished', 'late', 'records'])
  // Handles, costs and worker times are a run's own.
  const other = traced({ handle: 900 })
  for (const m of other.messages) Object.assign(m, { send: 9, receive: 9, took: 9, began: null })
  assert.equal(firstDifference(a, other), null)
  assert.equal(firstDifference(a, other, { answers: true }), null)
})

test('the first difference of two traces is named, and the earliest wins', () => {
  const from = traced()
  const cases = [
    [
      (t) => (t.intents[9].lane = 2.5),
      { part: 'intent', index: 9, field: 'lane', expected: null, actual: 2.5 },
    ],
    [(t) => (t.messages[6].name = 'mind.turnAhead'), { part: 'message', index: 6, field: 'name', draw: 124 }],
    [
      (t) => (t.messages[6].digest = '0'.repeat(16)),
      { part: 'message', index: 6, field: 'digest', draw: 124 },
    ],
    [(t) => (t.messages.pop(), recount(t)), { part: 'message', index: 49, draw: 296 }],
    [(t) => (t.counts.late = 1), { part: 'count', field: 'late', expected: 0, actual: 1, draw: null }],
    [(t) => (t.counts.records.committed = 44), { part: 'count', field: 'records.committed' }],
    [(t) => (t.events[0].x += 1e-9), { part: 'event', index: 0, field: 'x' }],
    [(t) => (t.splits.pop(), recount(t)), { part: 'split', index: from.splits.length - 1 }],
    [(t) => ((t.finishes[3].time = 9), recount(t)), { part: 'finish', index: 3, field: 'time' }],
    [(t) => (t.draws[7].dt = 0.05), { part: 'draw', index: 7, draw: 7, field: 'dt' }],
    [(t) => (t.draws.at(-1).clock += 1), { part: 'clock', index: 299, field: 'clock' }],
    [(t) => (t.heat.options.fps = 60), { part: 'heat', field: 'options.fps', draw: null }],
    // What it causes comes later, whichever list it is in.
    [
      (t) => {
        t.counts.late = 1
        t.intents[9].lane = 2.5
        t.messages[6].digest = '0'.repeat(16)
      },
      { part: 'message', index: 6 },
    ],
    [
      (t) => {
        t.messages[20].digest = '0'.repeat(16)
        t.intents[3].holds = [{ lane: 1 }]
      },
      { part: 'intent', index: 3, field: 'holds' },
    ],
  ]
  for (const [change, expected] of cases) {
    const found = firstDifference(from, traced({ change }))
    assert.ok(found, String(change))
    for (const [key, value] of Object.entries(expected)) assert.deepEqual(found[key], value, found.text)
    assert.ok(found.text.startsWith(expected.part), found.text)
  }
  const late = firstDifference(from, traced({ change: (t) => (t.messages[6].name = 'mind.turnAhead') }))
  assert.equal(late.text, 'message 6 (mind.turn) in draw 124: name is "mind.turnAhead", not "mind.turn"')
})

test('an answer moved a draw later is a difference only where answers are compared', () => {
  const from = traced()
  const moved = traced({ change: (t) => t.messages[5].gap++ })
  assert.equal(firstDifference(from, moved), null)
  const found = firstDifference(from, moved, { answers: true })
  assert.deepEqual([found.part, found.index, found.field], ['message', 5, 'gap'])
})

test('a trace no heat could be replayed from is refused', () => {
  const cases = [
    [(t) => (t.format = 0), /format 0/],
    [(t) => (t.draws = []), /no draws/],
    [(t) => (t.draws[4].ticks = 0), /draw 4 has no length/],
    [(t) => (t.draws[200].tick += 9), /draw 200 moves the heat wrongly/],
    [(t) => (t.messages[3].draw = 107), /message 3 \(mind.turn\) is out of order/],
    [(t) => (t.messages[3].gap = 111), /answered too soon/],
    [(t) => (t.messages[3].place = 1), /no single order/],
    [(t) => (t.messages[3].place = null), /a gap or a place alone/],
    [(t) => (t.messages[3].ended = 0), /worker times out of order/],
    [(t) => (t.messages[3].took = -1), /no costs/],
    [(t) => delete t.messages[3].digest, /no digest/],
    [(t) => delete t.intents, /no list of intents/],
  ]
  const good = traced()
  for (const [change, says] of cases) {
    const bad = traced({ change })
    assert.throws(() => checkTrace(bad), says)
    assert.throws(() => firstDifference(good, bad), says)
  }
  const trace = traceWriter(new Heat(course, plainField(), { seed: 5 }))
  assert.throws(() => trace.handled(1), /no message waits/)
})

test('a message’s digest covers its parameters and none of its handles', () => {
  const message = { id: 1, op: 'call', handle: 2, tx: 3, statement: 's', params: { a: 1, b: [0.1, null] } }
  const digest = messageDigest(message)
  assert.match(digest, /^[0-9a-f]{16}$/)
  assert.equal(messageDigest({ ...message, id: 9, handle: 8, tx: undefined, pair: 7 }), digest)
  assert.equal(messageDigest({ ...message, params: { b: [0.1, null], a: 1, c: undefined } }), digest)
  const others = [{ a: 1, b: [0.1] }, { a: 2, b: [0.1, null] }, { a: Infinity }, { a: NaN }, { a: null }, {}]
  const digests = others.map((params) => messageDigest({ ...message, params }))
  assert.equal(new Set([digest, ...digests]).size, others.length + 1)
  const bytes = (...b) => messageDigest({ op: 'openBundle', bytes: new Uint8Array(b).buffer })
  assert.equal(bytes(1, 2), bytes(1, 2))
  assert.notEqual(bytes(1, 2), bytes(2, 1))
})
