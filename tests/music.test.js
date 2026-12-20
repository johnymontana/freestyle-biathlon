import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Director, HOLD, secondKind, MIXES, RISEN, clockOf, mood, moodOf } from '../src/audio/music.js'

// Adaptive music (#180). stems.js imports its MP3s through Vite, so its scheduling is checked
// through clockOf and a copy of the cue sheet; the player itself runs in the browser.
const sheet = JSON.parse(readFileSync(new URL('../src/assets/audio/stems.json', import.meta.url)))
const course = { length: 2000, ranges: [600, 1300] }
const racer = (over = {}) => ({ course, d: 400, next: 0, phase: 'ski', speed: 20, air: null, ...over })

test('the mood follows place, falls, the final leg and boosts', () => {
  const out = mood()
  assert.equal(moodOf(racer(), 0, 1, false, out).name, 'full', 'alone the whole song plays')
  assert.equal(moodOf(racer(), 1, 4, false, out).name, 'full', 'the leader hears everything')
  assert.equal(moodOf(racer(), 2, 4, false, out).name, 'pack')
  assert.equal(moodOf(racer(), 4, 4, false, out).name, 'last')
  assert.deepEqual(MIXES.last, [1, 1, 0, 0], 'last place strips to drums and bass')
  assert.equal(moodOf(racer({ down: { cause: 'balance' } }), 2, 4, false, out).name, 'fallen')
  // A stall alone is not a fall.
  assert.equal(moodOf(racer({ speed: 2 }), 2, 4, false, out).name, 'pack')
  // Back only once speed returns past RISEN.
  assert.equal(moodOf(racer({ speed: RISEN / 2 }), 2, 4, true, out).name, 'fallen')
  assert.equal(moodOf(racer({ speed: RISEN + 1 }), 2, 4, true, out).name, 'pack')
  assert.equal(moodOf(racer({ d: 1700, next: 2 }), 4, 4, false, out).final, true)
  assert.equal(moodOf(racer({ d: 1700, next: 2 }), 4, 4, false, out).name, 'full')
  assert.equal(moodOf(racer({ d: 1700, next: 1 }), 4, 4, false, out).final, false)
  assert.equal(moodOf(racer({ boosting: true }), 2, 4, false, out).open, true)
  assert.equal(moodOf(racer(), 2, 4, false, out).open, false)
  assert.equal(moodOf(racer(), 2, 4, false, out), out, 'the mood is written in place')
})

// A fake clock: bars of 2 s and beats of 0.5 s from 0.
const bar = 2
const nextBar = (t) => Math.ceil(t / bar) * bar
const nextBeat = (t) => Math.ceil(t / 0.5) * 0.5
const named = (name) => ({ name, fallen: name === 'fallen', final: false, open: false })

test('state changes land on bar lines and hold, and a fall cuts in on the beat', () => {
  const d = new Director()
  const step = (t, name) => {
    const change = d.update(t, named(name), nextBar(t), nextBeat(t), bar)
    return change && { ...change }
  }
  assert.equal(step(0.3, 'full'), null)
  assert.deepEqual(step(0.3, 'pack'), { state: 'pack', at: 2 })
  // Held for HOLD bars from where it landed: a swap back waits.
  assert.equal(step(2.4, 'full'), null)
  assert.equal(step(2 + HOLD * bar - 0.1, 'full'), null)
  assert.deepEqual(step(2 + HOLD * bar + 0.1, 'full'), { state: 'full', at: 8 })
  // A fall cuts in at the next beat even inside a hold, and the music returns on a bar line.
  assert.deepEqual(step(8.6, 'fallen'), { state: 'fallen', at: 9 })
  assert.deepEqual(step(9.2, 'pack'), { state: 'pack', at: 10 })
  assert.equal(step(9.3, 'pack'), null)
  // Flapping inside a hold changes nothing.
  for (const t of [10.5, 11, 11.5, 12, 13]) assert.equal(step(t, t % 1 ? 'last' : 'full'), null)
  assert.equal(d.state, 'pack')
})

test('taking the lead is reported once, and only in a field', () => {
  const d = new Director()
  assert.equal(d.takeLead(3, 4), false)
  assert.equal(d.takeLead(1, 4), true)
  assert.equal(d.takeLead(1, 4), false)
  assert.equal(d.takeLead(2, 4), false)
  assert.equal(d.takeLead(1, 4), true)
  d.reset()
  assert.equal(d.takeLead(1, 4), false, 'the start is not a lead change')
  assert.equal(new Director().takeLead(1, 1), false)
})

test('the stem clock keeps bar lines exact over a three-minute run', () => {
  for (const [name, { bpm, bars, loop }] of Object.entries(sheet)) {
    if (name === 'stingers') continue
    const clock = clockOf(loop[1], bars, 12.345)
    assert.ok(Math.abs(clock.bar - 240 / bpm) < 1e-6, name)
    const loops = 180 / loop[1]
    // Every stem loops at the same length from the same start, so after three minutes a bar
    // line still falls on a loop boundary a whole number of bars later.
    const t = clock.start + Math.ceil(loops) * loop[1]
    assert.ok(Math.abs(clock.nextBar(t - 0.001) - t) < 1e-9, name)
    assert.ok(Math.abs((clock.nextBeat(t + 0.1) - t) / clock.beat - 1) < 1e-9, name)
    assert.equal(clock.nextBar(clock.start - 3), clock.start)
  }
})

// Samples in an MP3 from its frame headers (MPEG-1 Layer III, 1152 samples a frame).
function mp3Samples(bytes) {
  const rates = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
  let i = 0
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33)
    i = 10 + ((bytes[6] << 21) | (bytes[7] << 14) | (bytes[8] << 7) | bytes[9])
  let frames = 0
  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xff || (bytes[i + 1] & 0xe0) !== 0xe0) break
    const rate = rates[bytes[i + 2] >> 4]
    const pad = (bytes[i + 2] >> 1) & 1
    i += Math.floor((144000 * rate) / 44100) + pad
    frames++
  }
  return frames * 1152
}

test('the four stems of a track are the same length, eight bars of loop with a pad each side', () => {
  for (const [name, { bpm, bars, loop }] of Object.entries(sheet)) {
    if (name === 'stingers') continue
    assert.ok(Math.abs(loop[1] - (bars * 240) / bpm) < 1e-4, name)
    const lengths = ['drums', 'bass', 'harmony', 'lead'].map((stem) =>
      mp3Samples(readFileSync(new URL(`../src/assets/audio/stems/${name}-${stem}.mp3`, import.meta.url))),
    )
    assert.equal(new Set(lengths).size, 1, `${name}: ${lengths}`)
    assert.ok(lengths[0] / 44100 >= loop[0] * 2 + loop[1], name)
  }
  for (const track of ['cold-snap', 'lift-off', 'night-line'])
    for (const key of ['step', 'rush', 'lead', 'clean', 'finish'])
      assert.ok(sheet.stingers[`${track}:${key}`])
})

test('the step stinger fires once, on the move that brings a combo to two kinds', () => {
  const combo = (...types) => types.map((type) => ({ type }))
  assert.equal(secondKind(combo('spin')), false)
  assert.equal(secondKind(combo('spin', 'spin')), false)
  assert.equal(secondKind(combo('spin', 'flip')), true)
  assert.equal(secondKind(combo('spin', 'flip', 'spin')), false)
  assert.equal(secondKind(combo('spin', 'flip', 'flip')), false)
  assert.equal(secondKind(combo('spin', 'spin', 'grab')), true)
  assert.equal(secondKind(combo('spin', 'flip', 'grab')), false)
})
