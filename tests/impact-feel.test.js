import assert from 'node:assert/strict'
import test from 'node:test'
import { HIT_STOP, ImpactFeel, topTier } from '../src/impact-feel.js'
import { GRADES, gradeLanding } from '../src/economy.js'

const stomped = { impact: { grade: 'stomp', tricks: 2, speed: 15 } }

// The game loop's shape: the race steps every frame; the feel only decides whether to draw.
function loop(feel, frames, events = {}) {
  let steps = 0
  let drawn = 0
  for (let i = 0; i < frames; i++) {
    if (events[i]) feel.hear(events[i], stomped)
    steps++
    if (feel.frame(1 / 60).draw) drawn++
  }
  return { steps, drawn }
}

test('the simulation takes the same steps with impact effects on and off; only drawing pauses', () => {
  const events = { 10: 'land', 40: 'rush-complete' }
  const on = loop(new ImpactFeel({}), 120, events)
  const off = loop(new ImpactFeel({ reduceMotion: true }), 120, events)
  assert.equal(on.steps, off.steps)
  assert.equal(off.drawn, 120)
  assert.ok(on.drawn < 120 && on.drawn >= 120 - Math.ceil((2 * HIT_STOP.top) / (1 / 60)) - 2, `${on.drawn}`)
})

test('reduce motion turns off hit-stop and flash; a knockdown stops longer than a stomp', () => {
  const calm = new ImpactFeel({ reduceMotion: true })
  calm.hear('fall', { down: { cause: 'knockdown' } })
  assert.deepEqual(calm.frame(1 / 60), { draw: true, flash: 0 })
  const feel = new ImpactFeel({})
  assert.equal(feel.hear('fall', { down: { cause: 'knockdown' } }), 0.9)
  assert.equal(feel.stop, HIT_STOP.knockdown)
  assert.ok(feel.frame(1 / 60).flash > 0.9)
  assert.ok(topTier(stomped))
  assert.equal(topTier({ impact: { grade: 'clean', tricks: 3 } }), false)
})

test('no error where the haptics API is missing or refuses, and rumble follows the setting', () => {
  const pads = [
    null,
    {},
    { vibrationActuator: {} },
    {
      vibrationActuator: {
        playEffect: () => {
          throw new Error('no')
        },
      },
    },
    { vibrationActuator: { playEffect: () => Promise.reject(new Error('busy')) } },
  ]
  for (const pad of pads) assert.doesNotThrow(() => new ImpactFeel({}, () => pad).hear('land', stomped))
  let played = 0
  const pad = { vibrationActuator: { playEffect: () => (played++, Promise.resolve()) } }
  new ImpactFeel({ rumble: true }, () => pad).hear('fall', { down: { cause: 'tree' } })
  new ImpactFeel({ rumble: false }, () => pad).hear('fall', { down: { cause: 'tree' } })
  assert.equal(played, 1)
})

test('landings grade stomp, clean or sketchy from release timing and slope match', () => {
  const air = (stomp, end) => ({ stomp, duration: 2, rot: end == null ? [] : [{ end }] })
  assert.equal(gradeLanding(air(true, 1.8), 15), 'stomp')
  assert.equal(gradeLanding(air(false, 1.5), 15), 'clean')
  assert.equal(gradeLanding(air(false, 1.95), 15), 'sketchy', 'a move ending at touchdown')
  assert.equal(gradeLanding(air(true, 1.5), GRADES.speed + 1), 'sketchy', 'a hard landing')
  assert.equal(gradeLanding(air(false), 15), 'clean')
  assert.ok(GRADES.boost.stomp > GRADES.boost.clean && GRADES.boost.clean > GRADES.boost.sketchy)
})
