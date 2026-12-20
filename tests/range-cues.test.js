// The graded range's sound cues (#322): what src/audio/range-cues.js asks to hear, step by step,
// from the race state alone.
import test from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { unpack } from '../src/terrain.js'
import { makeCourse, lines } from '../src/geo.js'
import { Race } from '../src/race.js'
import { randomFrom } from '../src/botany.js'
import { TARGETS } from '../src/marksmanship.js'
import { rangeCues, rangeTracker, WIND_STEP } from '../src/audio/range-cues.js'
import { rivalCue } from '../src/audio/cues.js'

const data = gunzipSync(readFileSync(new URL('../src/assets/geo/glacier.bin', import.meta.url)))
const grid = unpack(data.buffer.slice(data.byteOffset, data.byteOffset + data.length))
const byRun = lines.toSorted((a, b) => a.run - b.run).map(({ id }) => makeCourse(grid, id))
const empty = new Set()
const DT = 1 / 90

function graded(run, { rules = '1b', next = 0, wind = () => 0 } = {}) {
  const race = new Race(byRun[run - 1], () => {}, randomFrom(7), { rules })
  race.windOf = wind
  race.next = next
  race.enterRange()
  return race
}
const count = (cues, kind) => cues.filter((c) => c.kind === kind).length

// Steps race once and returns this step's cues, with whether a heartbeat landed in it.
function step(race, track, aim = null, keys = empty) {
  race.update(DT, keys, 0, aim)
  const beat = race.phase === 'range' && race.shooting.beat
  return { beat, cues: [...rangeCues(track, race)] }
}

test('one beat per heartbeat, one shot per round, and hits and misses as race.impacts has them (#322)', () => {
  for (const run of [1, 13]) {
    const race = graded(run)
    const track = rangeTracker()
    // The first step at a range only takes its bearings.
    assert.deepEqual(rangeCues(track, race), [])
    const heard = []
    let beats = 0
    let k = 0
    const breath = new Set(['ShiftLeft'])
    while (race.phase === 'range' && k++ < 90 * 60) {
      // Every other shot aims high and misses; the rest aim at the next standing target. Half the
      // bout holds the breath.
      let aim = null
      if (race.canFire && k % 30 === 0) {
        const i = race.targets.findIndex((t) => !t)
        aim = { fire: true, to: race.fired % 2 ? { x: TARGETS[i].x, y: 1.6 } : TARGETS[i] }
        race.shooting.hold.x = race.shooting.hold.y = 0
      }
      const { beat, cues } = step(race, track, aim, (k >> 8) % 2 ? breath : empty)
      if (beat) beats++
      assert.equal(count(cues, 'beat'), beat ? 1 : 0)
      for (const c of cues) if (c.kind === 'beat') assert.equal(c.held, race.shooting.held)
      heard.push(...cues)
    }
    // The step that clears the range still cues its last shot.
    assert.equal(race.phase, 'leaving')
    heard.push(...step(race, track).cues)
    assert.ok(beats > 5, run + ': heartbeats ' + beats)
    assert.equal(count(heard, 'beat'), beats)
    assert.ok(race.fired >= 5)
    assert.equal(count(heard, 'shot'), race.fired)
    const hits = heard.filter((c) => c.kind === 'hit').map((c) => c.i)
    const impacted = race.impacts.flatMap((p, i) => (p ? [i] : []))
    assert.deepEqual(hits.toSorted(), impacted)
    assert.equal(count(heard, 'miss'), race.fired - impacted.length)
    assert.ok(count(heard, 'miss') > 0 && hits.length > 0, run + ': both a hit and a miss')
    // Each shot is followed by its sound: a shot cue, then its hit or miss.
    heard
      .filter((c) => c.kind !== 'beat' && c.kind !== 'bolt')
      .forEach((c, n, all) => {
        if (c.kind === 'shot') assert.match(all[n + 1].kind, /^(hit|miss)$/)
      })
    // The bolt cycles after every shot but the last, which clears the range.
    assert.equal(count(heard, 'bolt'), race.fired - 1)
    // Nothing more once the rider has left.
    for (let n = 0; n < 90; n++) assert.deepEqual(step(race, track).cues, [])
  }
})

test('sight clicks, a spare loaded by hand and the wind each cue; a new stint starts afresh (#322)', () => {
  // Grade 6 zeroes by hand and loads its spares by hand.
  let w = 0
  const race = graded(6, { wind: () => w })
  assert.equal(race.zero, 'manual')
  assert.equal(race.setup.load, 'hand')
  const track = rangeTracker()
  rangeCues(track, race)
  const heard = []
  const run = (steps, aim = null) => {
    for (let n = 0; n < steps; n++) heard.push(...step(race, track, n ? null : aim).cues)
  }
  run(1, { click: 1 })
  run(1, { click: 1 })
  run(60)
  assert.equal(count(heard, 'click'), 2)
  assert.equal(race.clicks, 2)
  // The wind rising by a step cues once; easing below where it last cued, once more.
  w = WIND_STEP * 0.6
  run(5)
  assert.equal(count(heard, 'wind'), 0)
  w = WIND_STEP * 1.2
  run(5)
  w = WIND_STEP * 0.5
  run(5)
  w = -WIND_STEP * 0.1
  run(5)
  assert.deepEqual(
    heard.filter((c) => c.kind === 'wind').map((c) => c.rising),
    [true, false],
  )
  // Five shots high empty the magazine, and the spare is loaded by hand.
  for (let shot = 0; shot < 5; shot++) {
    while (!race.canFire) run(1)
    race.shooting.hold.x = race.shooting.hold.y = 0
    run(1, { fire: true, to: { x: 0, y: 1.6 } })
  }
  assert.equal(race.chamber, 'empty')
  assert.equal(count(heard, 'load'), 0)
  run(1, { load: true })
  assert.equal(race.chamber, 'loading')
  while (race.chamber === 'loading') run(1)
  assert.equal(count(heard, 'load'), 1)
  // At the second range, the clicks carried over and the new wind cue nothing on arrival.
  race.clearRange()
  run(1)
  w = 0.5
  race.enterRange()
  assert.deepEqual(step(race, track).cues, [])
  assert.deepEqual(
    step(race, track).cues.filter((c) => c.kind !== 'beat'),
    [],
  )
})

test('rules without the graded range cue nothing, and a graded rival miss thuds into the bank (#322)', () => {
  for (const rules of ['1', '2']) {
    const race = new Race(byRun[0], () => {}, randomFrom(7), { rules })
    race.enterRange()
    const track = rangeTracker()
    for (let n = 0; n < 200; n++) {
      race.update(DT, empty)
      assert.deepEqual(rangeCues(track, race), [])
    }
  }
  assert.equal(rivalCue({ kind: 'miss', seq: 2 }).then, null)
  assert.equal(rivalCue({ kind: 'miss', seq: 2 }, {}, true).then, 'thud')
  assert.equal(rivalCue({ kind: 'hit', seq: 2 }, {}, true).then, 'ring')
  assert.equal(rivalCue({ kind: 'hit', seq: 2 }).thenRate, 1)
})
