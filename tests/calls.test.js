import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import test from 'node:test'
import { makeCourse } from '../src/geo.js'
import { rival } from '../src/rivals/policy.js'
import { riders } from '../src/rivals/cast.js'
import { PLAYER, startHeat } from '../src/rivals/field.js'
import { CALL_GAP, Caller, SETTLE, callLength } from '../src/audio/calls.js'
import { grid } from './grid.js'

// Named race calls (#181).
const logan = makeCourse(grid, 'logan-pass')
const stories = JSON.parse(readFileSync(new URL('../src/assets/audio/stories.json', import.meta.url)))
const sheet = JSON.parse(readFileSync(new URL('../src/assets/audio/calls.json', import.meta.url)))
const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/logan-pass.json', import.meta.url)))

// A seeded heat of eight on Logan Pass, run home, with every call the caller makes and the
// player's range phase when it made it.
function callHeat(seed) {
  const caller = new Caller(sheet, stories)
  const made = []
  let heat = null
  const hear = (rider, event) => {
    const call = caller.story(event, heat)
    if (call) made.push({ t: event.t, ...call, phase: heat.player.race.phase })
  }
  heat = startHeat(logan, 7, { seed, hear, policy: rival, lines })
  caller.reset(seed)
  heat.player.drive = rival(riders[2], lines)
  const none = new Set()
  while (!heat.done && heat.clock < 400) {
    heat.update(1 / 60, none, 0)
    const place = heat.standings().indexOf(heat.player) + 1
    const call = caller.standing(place, heat, heat.clock)
    if (call) made.push({ t: heat.clock, ...call, phase: heat.player.race.phase })
  }
  return made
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
  assert.equal(caller.make(heat, 1, 'fall', 'rider-02'), null, 'one call every three seconds')
  assert.equal(caller.make(heat, CALL_GAP + 0.1, 'fall', 'rider-02').caption.startsWith('Ilse '), true)
  heat.player.race.phase = 'range'
  assert.equal(caller.make(heat, 99, 'fall', 'rider-02'), null, 'none over the range scope')
  caller.reset(1)
  const t = SETTLE
  assert.equal(caller.standing(5, heat, t), null, 'the first place sets the mark')
  heat.player.race.phase = 'ski'
  assert.equal(caller.standing(4, heat, t + 1), null, 'only the top three are called')
  assert.equal(caller.standing(2, heat, t + 2).caption, 'Up to second!')
  assert.equal(caller.standing(3, heat, t + 9), null, 'a place lost is not called')
  assert.equal(caller.standing(1, heat, t + 10).caption, 'Into the lead!')
  caller.reset(1)
  caller.standing(5, heat, 0)
  assert.equal(caller.standing(1, heat, 1), null, 'not while the start settles')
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
