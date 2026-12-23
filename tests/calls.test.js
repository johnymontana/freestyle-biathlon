import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import test from 'node:test'
import { makeCourse } from '../src/geo.js'
import { rival } from '../src/rivals/policy.js'
import { riders } from '../src/rivals/cast.js'
import { PLAYER, startHeat } from '../src/rivals/field.js'
import { heatOptions } from '../src/formats.js'
import { CALL_GAP, Caller, SETTLE, callLength } from '../src/audio/calls.js'
import { Storyteller } from '../src/relate/stories.js'
import { Announcer } from '../src/radio.js'
import { createServer } from 'vite'
import { grid } from './grid.js'

// Let Vite resolve the real MP3 imports and cue sheets without opening a port.
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
const { Sound } = await vite.ssrLoadModule('/src/audio.js')
await vite.close()

// Named race calls (#181).
const logan = makeCourse(grid, 'logan-pass')
const stories = JSON.parse(readFileSync(new URL('../src/assets/audio/stories.json', import.meta.url)))
const sheet = JSON.parse(readFileSync(new URL('../src/assets/audio/calls.json', import.meta.url)))
const wolf = makeCourse(grid, 'rising-wolf')
const wolfLines = JSON.parse(readFileSync(new URL('../src/assets/lines/rising-wolf.json', import.meta.url)))
const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/logan-pass.json', import.meta.url)))

// A seeded heat of eight on Logan Pass, run home, with every call the caller makes and the
// player's range phase when it made it. Every call is said, as in full commentary with the voice
// free. tell: a Storyteller ticked each frame as the game does, its told stories returned too.
function callHeat(seed, heatSetup, course = logan, { tell = false, covered = true } = {}) {
  const caller = new Caller(sheet, stories)
  const made = []
  const told = []
  let heat = null
  const hear = (rider, event) => {
    const call = caller.story(event, heat)
    if (!call) return
    caller.said(call)
    made.push({ t: event.t, ...call, phase: heat.player.race.phase })
  }
  heat = startHeat(course, 7, {
    seed,
    hear,
    policy: rival,
    lines: course === logan ? lines : wolfLines,
    heat: heatSetup,
  })
  caller.reset(seed)
  heat.player.drive = rival(riders[2], course === logan ? lines : wolfLines)
  const teller = tell ? new Storyteller(heat) : null
  if (teller && covered) teller.covered = (s) => caller.covers(s)
  const none = new Set()
  while (!heat.done && heat.clock < 400) {
    heat.update(1 / 60, none, 0)
    const s = teller?.tick(heat.player.race.phase !== 'ski')
    if (s) told.push({ at: heat.clock, ...s })
  }
  return tell ? { made, told } : made
}

test('the calls bank has every name and phrase, and stays small', () => {
  for (const r of riders) {
    assert.ok(sheet['who.' + r.id]?.[1] > 0.3, r.id)
    assert.ok(sheet['whom.' + r.id]?.[1] > 0.3, r.id)
  }
  for (const [story, phrases] of Object.entries(stories))
    phrases.forEach((_, n) => assert.ok(sheet[story + '.' + n]?.[1] > 0.4, story + '.' + n))
  assert.equal(stories.place.length, 3, 'places are called into the top three')
  const bytes = statSync(new URL('../src/assets/audio/calls.mp3', import.meta.url)).size
  assert.ok(bytes < 900_000, 'the bank grows by under 900 KB: ' + bytes)
})

test('a call names its riders in its parts and its caption', () => {
  const caller = new Caller(sheet, stories)
  caller.reset(1)
  const heat = { player: { race: { phase: 'ski' } } }
  const pass = caller.make(heat, 0, 'pass', 'rider-01', 'rider-05')
  assert.deepEqual([pass.parts[0], pass.parts[2]], ['who.rider-01', 'whom.rider-05'])
  assert.match(pass.caption, /^Wren (passes|gets by) Noor!$/)
  assert.ok(callLength(sheet, pass.parts) < sheet['who.rider-01'][1] + sheet['whom.rider-05'][1] + 1.5)
  assert.ok(caller.make(heat, 1, 'fall', 'rider-02'), 'a call not said does not hold the air')
  caller.said(pass)
  assert.equal(caller.make(heat, 1, 'fall', 'rider-02'), null, 'one call every three seconds')
  assert.equal(caller.make(heat, CALL_GAP + 0.1, 'fall', 'rider-02').caption.startsWith('Ilse '), true)
  heat.player.race.phase = 'range'
  assert.equal(caller.make(heat, 99, 'fall', 'rider-02'), null, 'none over the range scope')
})

test('a seeded heat makes the same calls each run, one every three seconds, none at the range', () => {
  const one = callHeat(41)
  const two = callHeat(41)
  assert.deepEqual(one, two)
  assert.ok(one.length >= 3, 'a heat of eight is called: ' + one.map((c) => c.caption).join(' / '))
  for (let i = 1; i < one.length; i++) assert.ok(one[i].t - one[i - 1].t >= CALL_GAP - 1e-9)
  for (const c of one) assert.notEqual(c.phase, 'range')
  for (const c of one) for (const key of c.parts) assert.ok(sheet[key], key)
  assert.ok(new Set(one.map((c) => c.story)).size >= 2, 'more than one kind of story')
  assert.ok(
    one.every((c) => !c.parts.includes('who.' + PLAYER)),
    'the player is never called by name',
  )
})

test('the player is called by place into the top three, from the heat events', () => {
  // The first seed whose player moves up into the top three.
  const places = callHeat(2, undefined, wolf).filter((c) => c.story === 'place')
  assert.ok(places.length > 0)
  for (const c of places) assert.match(c.caption, /^(Into the lead|Up to (second|third))!$/)
})

test('Show Off and an interval start call no winner, leader or passes', () => {
  for (const format of ['showoff', 'sprint']) {
    const made = callHeat(41, heatOptions(format))
    for (const c of made) assert.ok(['fall', 'sweep'].includes(c.story), format + ': ' + c.caption)
  }
})

// A stand-in road heat: the standings follow distance, as in a mass start.
function road(ds) {
  const riders = Object.entries(ds).map(([id, d]) => ({ id, race: { d, phase: 'ski', next: 0 } }))
  return {
    riders,
    player: riders.find((r) => r.id === PLAYER),
    format: 'race',
    start: { type: 'mass' },
    course: { length: 2000, ranges: [700, 1400] },
    standings: () => riders.toSorted((x, y) => y.race.d - x.race.d),
  }
}

test('riders level on distance do not trade the lead call back and forth', () => {
  const caller = new Caller(sheet, stories)
  caller.reset(5)
  const heat = road({ 'rider-01': 500, 'rider-02': 499, [PLAYER]: 400 })
  const at = (id) => heat.riders.find((r) => r.id === id).race
  const leads = []
  // The two swap the front by a metre, again and again, each swap seen as an overtake event.
  for (let k = 0; k < 12; k++) {
    const [ahead, behind] = k % 2 ? ['rider-01', 'rider-02'] : ['rider-02', 'rider-01']
    at(ahead).d = 500 + k * 10 + 1
    at(behind).d = 500 + k * 10
    const t = SETTLE + 1 + k * (CALL_GAP + 1)
    const call = caller.story({ kind: 'overtake', rider: ahead, passed: behind, t }, heat)
    if (call) caller.said(call)
    if (call?.story === 'lead') leads.push(call.caption)
  }
  assert.deepEqual(leads, [], 'no lead call inside the pass margin')
  // Clear by more than the margin, the lead is called once.
  at('rider-01').d = 700
  const t = SETTLE + 100
  assert.equal(
    caller.story({ kind: 'overtake', rider: 'rider-01', passed: 'rider-02', t }, heat)?.story,
    'lead',
  )
})

test('a named call covers the story of its own overtake, and only that one', () => {
  const caller = new Caller(sheet, stories)
  caller.reset(1)
  const heat = { player: { race: { phase: 'ski' } } }
  const lead = Object.assign(caller.make(heat, 20, 'lead', 'rider-03'), { seq: 4 })
  const took = { kind: 'leadChange', t: 20, rider: 'rider-03', other: 'rider-04' }
  assert.equal(caller.covers(took), false, 'not said')
  caller.said(lead)
  assert.ok(caller.covers(took))
  assert.ok(caller.covers({ kind: 'playerPassed', t: 20, seq: 4, rider: 'rider-03', other: PLAYER }))
  assert.equal(caller.covers({ ...took, rider: 'rider-05' }), false, 'another rider')
  assert.equal(caller.covers({ ...took, t: 21.5 }), false, 'the lead retaken by a later pass')
  assert.equal(caller.covers({ ...took, kind: 'duel' }), false)
  caller.said(Object.assign(caller.make(heat, 30, 'passYou', 'rider-06'), { seq: 9 }))
  assert.ok(caller.covers({ kind: 'playerPassed', t: 30, seq: 9, rider: 'rider-06', other: PLAYER }))
  assert.equal(
    caller.covers({ kind: 'playerPassed', t: 30, seq: 9, rider: 'rider-07', other: PLAYER }),
    false,
  )
  assert.equal(
    caller.covers({ kind: 'playerPassed', t: 31, seq: 10, rider: 'rider-06', other: PLAYER }),
    false,
  )
  caller.said(Object.assign(caller.make(heat, 40, 'place', null, null, 0), { seq: 12 }))
  assert.ok(caller.covers({ kind: 'leadChange', t: 40, rider: PLAYER, other: 'rider-06' }))
  assert.ok(caller.covers({ kind: 'playerPass', t: 40, seq: 12, rider: PLAYER, other: 'rider-06' }))
})

test('a pass the gap kept off the air is left to the storyteller, though a call was just said', () => {
  const caller = new Caller(sheet, stories)
  caller.reset(2)
  const heat = road({ 'rider-01': 900, 'rider-02': 800, 'rider-03': 700, [PLAYER]: 650 })
  const at = (id) => heat.riders.find((r) => r.id === id).race
  const overtake = (seq, t, rider, passed) => {
    const call = caller.story({ kind: 'overtake', seq, t, rider, passed }, heat)
    if (call) caller.said(call)
    return call
  }
  // Into third at 30 s: called by place.
  at(PLAYER).d = 703
  assert.equal(overtake(10, 30, PLAYER, 'rider-03')?.caption, 'Up to third!')
  assert.ok(caller.covers({ kind: 'playerPass', t: 30, seq: 10, rider: PLAYER, other: 'rider-03' }))
  // Into second at 31.5 s: the gap holds the call, so the storyteller's pass is not covered.
  at(PLAYER).d = 803
  assert.equal(overtake(11, 31.5, PLAYER, 'rider-02'), null)
  assert.equal(
    caller.covers({ kind: 'playerPass', t: 31.5, seq: 11, rider: PLAYER, other: 'rider-02' }),
    false,
  )
  // Nor is a pass further back, or a lead change at another moment.
  assert.equal(
    caller.covers({ kind: 'playerPass', t: 30.5, seq: 12, rider: PLAYER, other: 'rider-04' }),
    false,
  )
  assert.equal(caller.covers({ kind: 'leadChange', t: 31, rider: PLAYER, other: 'rider-01' }), false)
})

test('a phrase depends on the seed and the moment, not on which calls were said', () => {
  const heat = { player: { race: { phase: 'ski' } } }
  const pick = (sayFirst) => {
    const caller = new Caller(sheet, stories)
    caller.reset(41)
    const first = caller.make(heat, 10, 'fall', 'rider-02')
    if (sayFirst) caller.said(first)
    return caller.make(heat, 20, 'pass', 'rider-01', 'rider-05').caption
  }
  assert.equal(pick(true), pick(false))
  const phrases = new Set()
  for (let t = 10; t < 30; t++) {
    const caller = new Caller(sheet, stories)
    caller.reset(41)
    phrases.add(caller.make(heat, t, 'pass', 'rider-01', 'rider-05').caption)
  }
  assert.equal(phrases.size, stories.pass.length, 'every phrase comes up')
})

test('in a seeded heat each lead change and pass is announced once, by the call or the story', () => {
  const kinds = new Set(['leadChange', 'playerPass', 'playerPassed'])
  let covered = 0
  for (const [course, seed] of [
    [logan, 3],
    [logan, 41],
    [wolf, 7],
  ]) {
    const { made, told } = callHeat(seed, heatOptions('race'), course, { tell: true })
    const caller = new Caller(sheet, stories)
    for (const c of made) caller.told.push(c)
    for (const s of told) if (kinds.has(s.kind)) assert.equal(caller.covers(s), false, s.kind + ' at ' + s.t)
    // Without the calls (no bank, or commentary below full) the storyteller tells them all.
    const alone = callHeat(seed, heatOptions('race'), course, { tell: true, covered: false }).told
    const left = alone.filter((s) => !kinds.has(s.kind) || !caller.covers(s))
    covered += alone.length - left.length
    assert.ok(told.length >= left.length - 1, 'other stories are still told')
  }
  assert.ok(covered >= 3, 'calls took over some stories: ' + covered)
})

// The voice's speak() with stand-ins for the audio graph, a named call on the air.
function booth(cooldown = 0) {
  const stopped = []
  const fake = {
    booth: true,
    muted: false,
    levels: { voice: 1 },
    voiceMode: 'full',
    ctx: { currentTime: 10 },
    announcer: new Announcer(),
    voice: { call: true },
    duck: { gain: {} },
    fade() {},
    sample: () => ({ source: {} }),
    stopVoice(free) {
      stopped.push(free)
      this.voice = null
    },
  }
  fake.announcer.busy = 12
  fake.announcer.next.finish = 10 + cooldown
  return { fake, stopped }
}

test('a priority line cuts a named call only when it is said', () => {
  const cut = booth()
  Sound.prototype.speak.call(cut.fake, 'finish', { score: 0 })
  assert.deepEqual(cut.stopped, [false], 'the call stops for the finish line')
  assert.equal(cut.fake.voice.call, undefined, 'the finish line is on the air')
  const kept = booth(5)
  Sound.prototype.speak.call(kept.fake, 'finish', { score: 0 })
  assert.deepEqual(kept.stopped, [], 'a refused cue leaves the call playing')
  assert.equal(kept.fake.voice.call, true)
  assert.equal(kept.fake.announcer.busy, 12, 'and the announcer still waits for it')
})

test('under the graded range a top-three rival into the loop and the leader missing the last target are called', () => {
  const graded = (ruleset) => {
    const heat = road({
      'rider-01': 1400,
      'rider-02': 1300,
      'rider-03': 1200,
      'rider-04': 1100,
      [PLAYER]: 900,
    })
    heat.ruleset = ruleset
    return heat
  }
  const at = (heat, id) => heat.riders.find((r) => r.id === id).race
  for (const range of [1, 2]) {
    const caller = new Caller(sheet, stories)
    caller.reset(5)
    const heat = graded({ range })
    // rider-03 leaves the first range with a target standing, for the loop.
    Object.assign(at(heat, 'rider-03'), { next: 1, penalty: 1.5 })
    const loop = caller.story({ kind: 'exit', rider: 'rider-03', t: SETTLE + 1 }, heat)
    // The leader at the last range misses its last round, after a miss already called there.
    Object.assign(at(heat, 'rider-01'), { next: 1, phase: 'range', ammo: 1 })
    const first = caller.story({ kind: 'miss', rider: 'rider-01', t: SETTLE + 10 }, heat)
    caller.said(first)
    at(heat, 'rider-01').ammo = 0
    const last = caller.story({ kind: 'miss', rider: 'rider-01', t: SETTLE + 20 }, heat)
    // A rival outside the top three into the loop is not called.
    Object.assign(at(heat, 'rider-04'), { next: 1, penalty: 1.5 })
    const back = caller.story({ kind: 'exit', rider: 'rider-04', t: SETTLE + 30 }, heat)
    assert.equal(first?.story, 'miss')
    assert.equal(back, null)
    if (range === 2) {
      assert.equal(loop?.caption, 'Pip drops a target!')
      assert.equal(last?.caption, 'Wren drops a target!')
    } else assert.deepEqual([loop, last], [null, null], 'the old range calls neither')
  }
})
