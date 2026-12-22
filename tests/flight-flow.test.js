import assert from 'node:assert/strict'
import test from 'node:test'
import { rules2 } from '../src/flight-rules2.js'
import { dropFor } from '../src/flight-sites.js'
import { fromMain } from './main-source.js'

// The map opened over a flight, and what follows when it closes.
function map({ paused, card, model = { brief: () => card } }) {
  const calls = []
  const env = {
    race: null,
    paused,
    air: { flight: { model }, names: true, autopilot: {} },
    tour: { objective: 'logan-pass', completed: new Map(), target: () => true, best: () => null },
    dropFor,
    $: () => ({ hidden: true }),
    atlas: { flight: { route: () => null }, openFlight: (options) => (env.opened = options) },
    freeze: () => calls.push('freeze'),
    pause: () => calls.push('pause'),
    resume: () => calls.push('resume'),
    panel: (kicker) => calls.push(kicker),
  }
  env.briefing = fromMain('briefing', env)
  fromMain('openMap', env)()
  calls.length = 0
  return { calls, close: () => env.opened.onClose(), pick: () => env.opened.onGuide('many-glacier') }
}

test('picking a run on the map from the pause menu goes back there when no card is due', () => {
  const card = { title: 't', html: '', go: 'Ready' }
  // Rules 1 has no cards, and rules 2 none for a pad whose card was put away.
  for (const way of [{ model: null }, { card: null }]) {
    const paused = map({ paused: true, ...way })
    paused.pick()
    paused.close()
    assert.deepEqual(paused.calls, ['pause'])
    const flying = map({ paused: false, ...way })
    flying.pick()
    flying.close()
    assert.deepEqual(flying.calls, ['resume'])
  }
  const shown = map({ paused: true, card })
  shown.pick()
  shown.close()
  assert.deepEqual(shown.calls, ['freeze', 'Leg briefing'])
  // Closed without a pick, the map never briefs.
  const plain = map({ paused: true, card })
  plain.close()
  assert.deepEqual(plain.calls, ['pause'])
})

// updateFlight() over stand-ins, a frame at a time. `events` are what the contact reports.
function frames({ school = null, model = rules2, auto = false, notice = null } = {}) {
  const calls = []
  const flight = { yawRate: 0, speed: 0, bank: 0, vy: 0 }
  const contact = { flight, parked: false, stage: null, update: () => env.event }
  const pad = { buttons: [{ pressed: false }] }
  const env = {
    event: null,
    pad,
    contact,
    calls,
    pilot: { frame: () => ({ commands: env.commands ?? [] }) },
    air: {
      school,
      contact,
      lesson: 0,
      elapsed: 0,
      flight: { model: model && { ...model, radio: () => null, unload: () => null } },
      autopilot: { isActive: auto, control: () => ({ controls: {}, notice }), disengage() {} },
      views: { cycle() {} },
    },
    tour: { contact: () => undefined, choices: [], checkpoint: 'stop', objective: 'logan-pass' },
    log: { news: () => ['Solo'] },
    destination: () => null,
    dropFor: () => null,
    readPad: () => pad,
    skipStage: () => calls.push('skip'),
    resetInput() {},
    freeze() {},
    menu() {},
    openSchool: () => calls.push('school'),
    announce: (names) => calls.push('new ' + names),
    flownRules1: () => calls.push('rules 1'),
    graphics: { sample: () => false, due: () => false },
    sound: { flight() {} },
    drawFlight() {},
    offerRuns() {},
    options: { rumble: true },
    mobile: () => false,
    rumble() {},
  }
  if (env.air.flight.model) env.air.flight.model.wait = (_, site) => calls.push('wait at ' + site)
  if (env.air.flight.model) env.air.flight.model.restart = () => {}
  const update = fromMain('updateFlight', env)
  return { env, calls, frame: (event = null) => ((env.event = event), update(0, 1 / 60, 1 / 60)) }
}

test('no group waits at the school base after a third strike', () => {
  const school = { update: () => false }
  for (const [at, expected] of [
    [null, ['wait at stop']],
    [school, []],
  ]) {
    const f = frames({ school: at })
    f.env.contact.parked = true
    f.frame({ type: 'recovered' })
    assert.deepEqual(f.calls, expected)
  }
})

test('A skips the unloading on a fresh press, not when held since the touchdown', () => {
  const f = frames()
  f.env.pad.buttons[0].pressed = true
  f.frame()
  f.calls.length = 0
  f.env.contact.stage = { skip() {} }
  f.frame()
  f.frame()
  assert.deepEqual(f.calls, [])
  f.env.pad.buttons[0].pressed = false
  f.frame()
  f.env.pad.buttons[0].pressed = true
  f.frame()
  f.frame()
  assert.deepEqual(f.calls, ['skip'])
})

test('the control hints wait while the autopilot flies', () => {
  for (const [auto, hint] of [
    [true, 0],
    [false, 1],
  ]) {
    const f = frames({ auto })
    f.env.contact.flight.yawRate = 1
    f.frame()
    assert.equal(f.env.air.lesson, hint)
  }
})

test('in school the autopilot key says to fly by hand, and the end announces a new rating', () => {
  const f = frames({ school: { update: () => true }, notice: 'no-objective' })
  f.frame()
  assert.equal(f.env.air.notice, 'school')
  assert.deepEqual(f.calls, ['new Solo', 'school'])
  const tour = frames({ notice: 'no-objective' })
  tour.frame()
  assert.equal(tour.env.air.notice, 'no-objective')
})

test('a rules 1 leg is noted for Chief pilot, a rules 2 leg is not', () => {
  const one = frames({ model: null })
  one.frame()
  assert.deepEqual(one.calls, [])
  one.frame({ type: 'parked' })
  assert.deepEqual(one.calls, ['rules 1'])
  const two = frames()
  two.frame({ type: 'parked' })
  assert.deepEqual(two.calls, [])
})

test('leaving a flight writes its time to the logbook', () => {
  let closed = 0
  const env = {
    air: { log: { close: () => closed++ } },
    pilot: { dispose() {} },
    show() {},
    nav: {},
  }
  fromMain('releaseFlight', env)()
  assert.equal(closed, 1)
  assert.equal(env.air, null)
})
