import assert from 'node:assert/strict'
import test from 'node:test'
import { setUnits } from '../src/carto/units.js'
import { briefing, padMargin } from '../src/flight-briefing.js'
import { flightGround } from '../src/flight-ground.js'
import { calls, clock, ideas, side, spoken } from '../src/flight-lines.js'
import { Flight } from '../src/flight-motion.js'
import { createAir, landingZones, rules2 } from '../src/flight-rules2.js'
import { dropFor, sites } from '../src/flight-sites.js'
import { panelControls } from '../src/controls.js'
import { Touchdown, readings } from '../src/touchdown.js'
import { grid } from './grid.js'
import { store } from './storage.js'

function flightTo(objective, { handling = 'standard', out = 2500, up = 200, turn = 0 } = {}) {
  const ground = flightGround(grid, landingZones({ handling }))
  const site = dropFor(objective)
  const s = Math.sin(site.heading),
    c = Math.cos(site.heading)
  const x = site.x - out * s,
    z = site.z + out * c
  const flight = new Flight(
    ground,
    { x, z, y: ground.height(x, z) + up, heading: site.heading + turn, rotor: 1 },
    { model: rules2, handling, air: createAir(ground, { handling }) },
  )
  flight.objective = objective
  const contact = new Touchdown(flight)
  // Puts the aircraft `out` metres short of the pad and `up` metres above the ground there.
  function at(out, up) {
    flight.x = site.x - out * s
    flight.z = site.z + out * c
    flight.y = ground.height(flight.x, flight.z) + up
    contact.reading = readings(ground, flight.pose())
  }
  const wind = (speed, from) => (flight.wind = { speed, from, wx: 0, wy: 0, wz: 0 })
  wind(0, 0)
  const say = (dt = 1 / 60, event = null) => rules2.radio(contact, event, dt)
  return { ground, site, flight, contact, at, wind, say }
}

test('the pad comes in sight 2 km out, with the wind from the nose in words', () => {
  const f = flightTo('two-medicine')
  assert.equal(f.say(), null)
  f.at(1950, 200)
  const call = f.say()
  assert.equal(call.id, 'sight')
  assert.equal(typeof call.priority, 'number')
  assert.match(call.text, /^Pad in sight\. Wind (on the nose|from your (left|right)), five gusting nine\.$/)
  // It stays up for five seconds, then goes.
  assert.equal(f.say(3).id, 'sight')
  assert.equal(f.say(3), null)
  // Units follow the setting.
  setUnits('us')
  try {
    const us = flightTo('two-medicine')
    us.at(1950, 200)
    assert.match(us.say().text, /sixteen gusting thirty\.$/)
  } finally {
    setUnits('metric')
  }
  const calm = flightTo('logan-pass')
  calm.at(1950, 200)
  assert.equal(calm.say().text, calls.calm)
})

test('words for numbers and for directions from the nose', () => {
  assert.deepEqual([0, 6, 10, 19, 20, 36].map(spoken), [
    'calm',
    'six',
    'ten',
    'nineteen',
    'twenty',
    'thirty-six',
  ])
  assert.equal(clock(0), 'twelve o’clock')
  assert.equal(clock(-Math.PI / 3), 'ten o’clock')
  assert.equal(clock(Math.PI / 2), 'three o’clock')
  assert.equal(clock(-10 * Math.PI), 'twelve o’clock')
  assert.equal(side(0.1), 'on the nose')
  assert.equal(side(-1), 'from your left')
  assert.equal(side(1), 'from your right')
  assert.equal(side(3.1), 'behind you')
})

test('each call answers its own moment', () => {
  const near = (objective = 'two-medicine', options) => {
    const f = flightTo(objective, options)
    f.at(200, 80)
    // Past the pad in sight and, on a slope, the reminder.
    f.say()
    f.say(9)
    f.say(9)
    return f
  }
  const gust = near()
  gust.wind(8.5, gust.flight.heading)
  assert.equal(gust.say().text, 'Gust. Hold what you have.')

  const down = near()
  down.at(150, 40)
  down.wind(5, down.flight.heading + Math.PI)
  assert.equal(down.say().text, 'You are downwind. Go around and come in from your twelve o’clock.')
  const high = near()
  high.at(150, 70)
  high.wind(5, high.flight.heading + Math.PI)
  assert.equal(high.say(), null)

  // A climb away from the pad after a take-off is not a go-around.
  const away = near()
  away.contact.parked = true
  away.at(0, 0)
  away.say()
  away.contact.parked = false
  away.at(0, 15)
  away.say()
  away.at(40, 45)
  assert.notEqual(away.say(9)?.id, 'around')

  const around = near()
  around.at(120, 45)
  around.say()
  around.at(60, 15)
  assert.equal(around.say(), null)
  around.at(40, 45)
  assert.equal(around.say().text, 'Good call. Take it round again.')

  const sink = near()
  sink.flight.updraft = -3.2
  assert.equal(sink.say().id, 'sink')

  const settled = near('josephine-bowl')
  settled.flight.settling = true
  settled.flight.settles = 1
  assert.equal(settled.say(), null)
  settled.flight.settling = false
  assert.equal(settled.say().id, 'settled')

  const white = near('mount-brown')
  white.flight.cloud = 0.5
  assert.equal(white.say().id, 'whiteout')

  const toes = flightTo('rising-wolf')
  toes.at(250, 80)
  assert.equal(toes.say().id, 'toes')
  const slope = flightTo('piegan-shoulder')
  slope.at(250, 80)
  assert.equal(slope.say().id, 'slope')
  const level = flightTo('piegan-shoulder', { handling: 'assisted' })
  level.at(250, 80)
  assert.equal(level.say().id, 'sight')
})

test('an S and a firm arrival are answered, others are not', () => {
  const land = (objective, event) => {
    const f = flightTo(objective)
    f.at(0, 0)
    f.contact.parked = true
    return f.say(1 / 60, { type: 'arrival', site: f.site, ...event })
  }
  assert.equal(land('bowman-lake', { grade: 'S' }).text, 'On the stake. Nice.')
  // The first sites have no stake.
  assert.equal(land('logan-pass', { grade: 'S' }).id, 'spot')
  assert.equal(land('logan-pass', { grade: 'A' }), null)
  assert.equal(land('logan-pass', { grade: 'C', firm: true }).text, 'That was firm. Everyone okay back here.')
})

test('one call every eight seconds, each at most twice a leg, and none beside a warning', () => {
  const f = flightTo('two-medicine')
  f.at(200, 80)
  const heard = []
  let last = null
  for (let i = 0; i < 60 * 200; i++) {
    // Gusts come and go every 5 s.
    f.wind(Math.floor(i / 300) % 2 ? 9 : 3, f.flight.heading)
    const call = f.say()
    if (call && call !== last) heard.push([call.id, i / 60])
    last = call
  }
  assert.deepEqual(
    heard.map(([id]) => id),
    ['sight', 'gust', 'gust'],
  )
  for (let i = 1; i < heard.length; i++) assert.ok(heard[i][1] - heard[i - 1][1] >= 8 - 1e-6)
  // A new leg starts afresh.
  f.flight.objective = 'bowman-lake'
  f.wind(9, f.flight.heading)
  assert.equal(f.say().id, 'gust')

  for (const warn of [
    (flight, on) => (flight.terrainWarning = on),
    (flight, on) => (flight.settling = on),
    (flight, on) => (flight.overTorque = on),
  ]) {
    const w = flightTo('two-medicine')
    w.at(1500, 200)
    warn(w.flight, true)
    assert.equal(w.say(), null)
    warn(w.flight, false)
    // It was held back, not lost, and a warning hides it again in the same frame.
    assert.equal(w.say().id, 'sight')
    warn(w.flight, true)
    assert.equal(w.say(), null)
  }
})

const text = (html) => html.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|')

test('the briefing names the pad, its wind, the group and the grade’s new idea', () => {
  const card = (objective, options) => {
    const { flight } = flightTo(objective, options)
    return briefing(flight, objective, [flight, dropFor(objective)])
  }
  const one = card('logan-pass')
  assert.equal(one.title, 'Leg to 01 Logan Pass')
  assert.match(text(one.html), /Hidden Lake Overlook/)
  assert.match(text(one.html), /Landing zone\|Level shelf · 12 m ring\|Elevation\|2,1\d\d m/)
  assert.match(text(one.html), /Surface wind\|From \w+ · 0 gusting 2 m\/s/)
  assert.match(text(one.html), /Group\|Guide \+ 2\|Light\|Clear\|Route\|2\.5 km · about 1 min on autopilot/)
  assert.match(text(one.html), /First landing/)

  const eight = card('piegan-shoulder')
  assert.equal(eight.title, 'Leg to 08 Piegan Shoulder')
  assert.match(text(eight.html), /Sloped pad · 10 m ring\|Elevation\|2,03\d m/)
  assert.match(text(eight.html), /· 6 gusting 10 m\/s/)
  assert.match(
    eight.html,
    /<i role="img" aria-label="from your (left|right) as you fly the marked approach" style="rotate:-?\d+deg">/,
  )
  assert.match(text(eight.html), /Guide \+ 3/)
  assert.match(
    text(eight.html),
    /Slope landing\.\| Uphill skid first, hold level, lower the other skid slowly/,
  )

  const thirteen = card('rising-wolf')
  assert.match(text(thirteen.html), /Toe-in bar · 8 m ring/)
  assert.match(text(thirteen.html), /12 gusting 18 m\/s/)
  assert.match(text(thirteen.html), /Guide \+ 5/)
  assert.match(text(thirteen.html), /Hover margin at the pad\|-?\d+%/)
  const fourteen = card('iceberg-lake')
  assert.equal(fourteen.title, 'Leg to 14 Iceberg Lake')
  assert.match(text(fourteen.html), /Sloped pad · 8 m ring/)
  assert.match(text(fourteen.html), /12 gusting 18 m\/s/)
  assert.match(text(fourteen.html), /Guide \+ 5/)
  assert.match(text(fourteen.html), /Slope in a strong wind/)
  assert.match(text(card('mount-brown').html), /Light\|Flat light/)
  // Handling scales the wind, and Rising Wolf is a knoll on Assisted.
  const easy = text(card('rising-wolf', { handling: 'assisted' }).html)
  assert.match(easy, /Knoll · 8 m ring/)
  assert.match(easy, /6 gusting 9 m\/s/)
  assert.doesNotMatch(easy, /Toes/)
  for (const site of sites.filter((s) => s.role === 'drop')) assert.ok(card(site.courses[0]), site.id)
  assert.equal(Object.keys(ideas).length, 13)
})

test('the hover margin falls with height and the group, and under 5% shows amber', () => {
  const margin = (objective, handling = 'standard') => {
    const { flight, site } = flightTo(objective, { handling })
    return padMargin(flight, site, objective)
  }
  assert.ok(margin('logan-pass', 'assisted') > margin('logan-pass') + 0.07)
  const { flight, site } = flightTo('logan-pass')
  assert.ok(padMargin(flight, site, 'logan-pass') > padMargin(flight, site, 'rising-wolf'))
  for (const s of sites.filter((s) => s.role === 'drop')) {
    const objective = s.courses[0]
    const { html } = briefing(flightTo(objective).flight, objective)
    assert.equal(/class="thin"/.test(html), margin(objective) < 0.05, objective)
  }
})

test('a card can be put away for a pad only after an S or an A there, and asked for again', () => {
  const { flight, site } = flightTo('two-medicine')
  const storage = store()
  const ask = (options) => rules2.brief({ flight, objective: 'two-medicine', storage, ...options })
  assert.equal(ask({ best: null }).mute, null)
  assert.equal(ask({ best: 74 }).mute, null)
  const [label, putAway] = ask({ best: 75 }).mute
  assert.equal(label, 'Don’t show again')
  putAway()
  assert.deepEqual(JSON.parse(storage.getItem('rush.briefed.flight2')), [site.id])
  assert.equal(ask({ best: 75 }), null)
  assert.equal(ask({ best: 75, force: true }).mute, null)
  // Another pad still shows its card, and a corrupt record shows them all.
  const other = flightTo('bowman-lake').flight
  assert.ok(rules2.brief({ flight: other, objective: 'bowman-lake', storage }))
  storage.setItem('rush.briefed.flight2', '{"no":')
  assert.ok(ask({ best: 75 }))
})

test('a controller moves between the card’s buttons and confirms', () => {
  const clicked = []
  const buttons = ['Ready', 'Don’t show again'].map((name) => ({
    focus() {
      doc.activeElement = this
    },
    click: () => clicked.push(name),
  }))
  const doc = { activeElement: buttons[0] }
  const panel = { ownerDocument: doc, querySelectorAll: () => buttons, querySelector: () => buttons[0] }
  panelControls(panel, (code) => code === 'Space')
  panelControls(panel, (code) => code === 'MenuDown')
  panelControls(panel, (code) => code === 'Space')
  assert.deepEqual(clicked, ['Ready', 'Don’t show again'])
})

test('one descent makes one go-around, and a strike makes none (#355)', () => {
  const f = flightTo('reynolds-creek')
  const step = (out, up) => (f.at(out, up), f.say())
  const count = () => f.flight.arounds ?? 0
  for (const up of [90, 45, 15, 30]) step(100, up)
  assert.equal(count(), 0)
  // Hovering about 40 m after going around is still the one.
  for (const up of [41, 39, 42, 38, 45, 30, 41]) step(100, up)
  assert.equal(count(), 1)
  step(100, 15)
  step(100, 41)
  assert.equal(count(), 2)
  // A strike near the pad goes back to the approach fix, high above it.
  for (let k = 0; k < 2; k++) {
    step(40, 10)
    f.flight.striking = true
    step(40, 1)
    step(500, 144)
    f.flight.striking = false
    step(500, 144)
  }
  assert.equal(count(), 2)
})
