// The results' card of who knew of the ice and wells that the player skied over (#456): what the race says
// was ridden over, the words, and in raced heats each name, count and place against the graph and the snow.
import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import { rows, run } from '../scripts/relate/engine.mjs'
import { linesFor } from '../scripts/relate/heat-runner.mjs'
import { courseWorld } from '../scripts/relate/minds-runner.mjs'
import { levels, player as scripted } from '../scripts/relate/players.mjs'
import { randomFrom } from '../src/botany.js'
import { setUnits } from '../src/carto/units.js'
import { makeCourse } from '../src/geo.js'
import { Heat, human } from '../src/heat.js'
import { surface } from '../src/hud/surface.js'
import { circuitFeelings } from '../src/relate/feelings.js'
import { gateTips } from '../src/relate/gate-tips.js'
import { startGate } from '../src/relate/gossip.js'
import { whoKnew } from '../src/relate/knew-card.js'
import { LANES } from '../src/relate/lattice.js'
import { beliefKey, createMind, freeMind, observe } from '../src/relate/mind.js'
import { openMinds } from '../src/relate/minds.js'
import { knowledge } from '../src/relate/paddock.js'
import { ridden } from '../src/relate/ridden.js'
import { tipLines } from '../src/relate/tips.js'
import { knewLines } from '../src/relate/who-knew.js'
import { skierFields, snowFields } from '../src/replay/frames.js'
import { ReplayTape } from '../src/replay.js'
import { startHeat } from '../src/rivals/field.js'
import { mindedField } from '../src/rivals/minded.js'
import { cast } from '../src/rivals/personas.js'
import { UNDERFOOT } from '../src/ski-contact.js'
import { grid } from './grid.js'
import { truth } from './knew-truth.js'
import { course as wolf, engine, entries, lattice as wolfSnow, lines as wolfLines, world } from './minds.js'

afterEach(() => setUnits('metric'))

// ---- What was ridden over ----

const fork = wolf.glades[0]
// Rising Wolf with other snow: under(d, x) says what there is, with x from the middle of the piste.
const snowed = (under) =>
  Object.create(wolf, { snow: { value: { sample: (d, x) => ({ ice: 0, well: 0, ...under(d, x) }) } } })
const bare = snowed(() => ({}))
const between = (v, lo, hi) => v >= lo && v <= hi
// A frame of a tape: where the player is, on the piste or a fork, and how much of what is under the skis.
const frame = (d, x, { line = null, ice = 0, well = 0, ...rest } = {}) => ({
  phase: 'ski',
  line,
  air: null,
  ramp: null,
  down: null,
  skier: skierFields.map((k) => ({ d, x })[k] ?? 0),
  snow: { values: snowFields.map((k) => ({ ice, well })[k] ?? 0) },
  ...rest,
})
const event = (kind, d, more) => ({ rider: 'player', kind, d, ...more })
// All parts of the reading in one go.
function whole(parts) {
  for (;;) {
    const { done, value } = parts.next()
    if (done) return value
  }
}
const met = (frames, { course = bare, events = [] } = {}) =>
  whole(ridden({ course, frames }, events, 'player'))
const passed = (places) => places.map(({ kind, spots }) => [kind, spots.map((s) => s.spot)])

test('a place is ridden over from as much ice or well as the readout names, on the snow alone', () => {
  const ice = { ice: UNDERFOOT.ice + 0.01 }
  assert.deepEqual(passed(met([frame(500, 0, ice)])), [['ice', ['r13:s50:l4']]])
  assert.deepEqual(passed(met([frame(500, 0, { well: 0.21 })])), [['well', ['r13:s50:l4']]])
  assert.deepEqual(met([frame(500, 0, { ice: 0.42, well: 0.2 })]), [])
  for (const off of [{ air: {} }, { ramp: {} }, { down: {} }, { phase: 'range' }, { snow: null }])
    assert.deepEqual(met([frame(500, 0, { ...ice, ...off })]), [])
  // The readout itself: what it calls ice or a tree well is a place, and nothing less is.
  const quiet = { shock: 0, moguls: 0, powder: 0 }
  for (const kind of ['ice', 'well'])
    for (let much = 0.1; much < 0.6; much += 0.01) {
      const { text } = surface({ ...quiet, ice: 0, well: 0, [kind]: much })
      const says = text.startsWith(kind === 'ice' ? 'Ice' : 'Tree well')
      assert.equal(met([frame(500, 0, { [kind]: much })]).length, Number(says), `${much} of ${kind}: ${text}`)
    }
  // A shortcut has its own lanes, about its own line.
  const d = Math.ceil(fork.enter / 10) * 10 + 20
  const [place] = met([frame(d, 2, { ...ice, line: fork })])
  assert.deepEqual(passed([place]), [['ice', [`r13:s${d / 10}:l${LANES.length + 5 * fork.i + 3}`]]])
  assert.equal(place.fork, fork.i)
})

test('a place is one patch of the snow, with all the spots on it that a rival can have named', () => {
  // Ice from 495 to 522 m in the middle, and 5 m farther another patch, nearer than two stations are.
  const course = snowed((d, x) => ({
    ice: Number(Math.abs(x) <= 3 && (between(d, 495, 522) || between(d, 527, 540))),
    well: Number(between(d, 500, 502) && between(x, 7, 8)),
  }))
  const on = (d, x) => frame(d, x, { ice: 1 })
  // Off the first patch in between, and back.
  const [first, second, well, ...more] = met(
    [
      on(498, 0),
      on(504, 2.4),
      frame(510, 5),
      on(521, 0),
      on(528, 0),
      frame(533, 9),
      frame(501, 7.4, { well: 1 }),
    ],
    { course },
  )
  assert.deepEqual(more, [])
  assert.deepEqual(passed([first, second, well]), [
    ['ice', ['r13:s50:l4', 'r13:s50:l5', 'r13:s52:l4']],
    ['ice', ['r13:s53:l4']],
    ['well', ['r13:s50:l7']],
  ])
  const lanes = (...stations) =>
    new Set(stations.flatMap((s) => [3, 4, 5].map((lane) => `r13:s${s}:l${lane}`)))
  assert.deepEqual(first.patch, lanes(50, 51, 52))
  assert.deepEqual(second.patch, lanes(53, 54))
  assert.deepEqual(well.patch, new Set(['r13:s50:l7']))
  // The wells of two trees close together.
  const trees = snowed((d) => ({ well: Number(between(d, 499, 501) || between(d, 503, 505)) }))
  const wells = met([frame(500, 0, { well: 1 }), frame(504, 0, { well: 1 })], { course: trees })
  assert.equal(wells.length, 2)
})

test('a patch of a shortcut is on its own lanes, and has the edge that a rival would call ice', () => {
  const d = Math.ceil(fork.enter / 10) * 10 + 40
  const course = snowed((at, x) => ({
    ice: between(at, d - 5, d + 5) ? (Math.abs(x - fork.offset(at)) <= 1 ? 0.9 : 0.31) : 0.3,
  }))
  const ice = { ice: 0.9 }
  // The middle of the piste beside it is another place.
  const [place, beside] = met([frame(d, 0, { ...ice, line: fork }), frame(d, 0, ice)], { course })
  const first = LANES.length + 5 * fork.i
  assert.deepEqual(place.patch, new Set([0, 1, 2, 3, 4].map((i) => `r13:s${d / 10}:l${first + i}`)))
  assert.deepEqual([place.fork, beside.fork], [fork.i, null])
  assert.deepEqual(passed([beside]), [['ice', [`r13:s${d / 10}:l4`]]])
})

test('a fall counts where the snow had a part in it, before a tree that was only hit', () => {
  const on = (kind, ...events) =>
    met([frame(500, 0, { [kind]: 1 }), frame(502, 0), frame(550, 0)], { events })[0].trouble
  const balance = { cause: 'balance' }
  assert.deepEqual(on('ice', event('fall', 501, balance)), { tree: false, fell: true, station: 50 })
  assert.deepEqual(on('well', event('fall', 501, balance)), { tree: false, fell: true, station: 50 })
  assert.deepEqual(on('well', event('tree', 501)), { tree: true, fell: false, station: 50 })
  assert.deepEqual(on('well', event('tree', 501), event('fall', 501, { cause: 'tree' })), {
    tree: true,
    fell: true,
    station: 50,
  })
  // Knocked down by a rival, a bad landing, a tree with no well, another rider, and off the place.
  for (const other of [
    event('fall', 501, { ...balance, actor: 'rider-07' }),
    event('fall', 501, { cause: 'landing' }),
    event('fall', 501, { cause: 'tree' }),
    { ...event('fall', 501, balance), rider: 'rider-07' },
    event('fall', 503, balance),
  ])
    assert.equal(on('ice', other), null)
})

test('a fall is put down to the snow right before it, and the first of two is the one', () => {
  const ice = { ice: 1 }
  const fall = (d) => event('fall', d, { cause: 'balance' })
  const tape = (...at) => at.map((d) => frame(d, 0, ice))
  // In the air from the patch on: what the skis last touched is 5 m back, and then farther.
  assert.ok(met(tape(500), { events: [fall(505)] })[0].trouble)
  for (const d of [506, 530, 549]) assert.equal(met(tape(500), { events: [fall(d)] })[0].trouble, null)
  const course = snowed((d) => ({ ice: Number(between(d, 490, 530)) }))
  const both = met(tape(500, 510, 520), { course, events: [fall(501), fall(521)] })
  assert.deepEqual(
    both.map((p) => p.trouble),
    [{ tree: false, fell: true, station: 50 }],
  )
})

// ---- The words ----

const riders = [
  { id: 'player', name: 'You' },
  ...cast.slice(0, 7).map((persona) => ({ id: persona.id, name: persona.name, persona })),
]
const ids = cast.map((p) => p.id)
const names = cast.map((p) => p.short)
const keyOf = (station, lane = 4) => `r13:s${station}:l${lane}`
const spotOf = (station, lane) => ({ station, lane, spot: keyOf(station, lane) })
// A place that the player skied over at one spot. on: the other stations of its patch in that lane.
const over = (station, { lane = 4, kind = 'ice', on = [], ...trouble } = {}) => ({
  kind,
  fork: lane < 9 ? null : Math.floor((lane - 9) / 5),
  spots: [spotOf(station, lane)],
  patch: new Set([station, ...on].map((s) => keyOf(s, lane))),
  trouble: 'tree' in trouble ? { fell: true, station, ...trouble } : null,
})
// What riders know of a spot; those in `to` told the player, and those in `cut` were about to.
const know = (station, who, to = [], { lane = 4, kind = 'ice', source = 'scouted', cut = [] } = {}) => ({
  tips: to.length ? [{ ...spotOf(station, lane), kind, tellers: to.map((i) => ids[i]) }] : [],
  claims: who.map((i) => ({ id: ids[i], kind, source, spots: [keyOf(station, lane)] })),
  unsaid: cut.map((i) => ({ id: ids[i], kind, spot: keyOf(station, lane) })),
})
const all = (known) =>
  Object.fromEntries(['tips', 'claims', 'unsaid'].map((of) => [of, known.flatMap((k) => k[of])]))
const say = (places, ...known) =>
  knewLines(places, all(known), { course: wolf, riders, player: 'player' }).map((l) => l.text)
// A tip of another place each, nearer than any place here.
const busy = (...who) => who.map((i) => know(2 + 4 * i, [i], [i]))

test('rivals who knew and did not say so are named up to two, with what they did say, and else counted', () => {
  const rode = 'You rode over ice at 590 m.'
  assert.deepEqual(say([over(59)], know(59, [])), [])
  assert.deepEqual(say([over(59)], know(59, [2])), [`${rode} ${names[2]} knew and kept quiet.`])
  assert.deepEqual(say([over(59)], know(59, [3, 0])), [
    `${rode} ${names[0]} and ${names[3]} knew and kept quiet.`,
  ])
  // Two tips are all that a rival has, so those who gave them are not said to have kept quiet.
  assert.deepEqual(say([over(59)], know(59, [2]), ...busy(2)), [
    `${rode} ${names[2]} knew, but warned you of other places.`,
  ])
  assert.deepEqual(say([over(59)], know(59, [0, 2]), ...busy(0, 2)), [
    `${rode} ${names[0]} and ${names[2]} knew, but warned you of other places.`,
  ])
  assert.deepEqual(say([over(59)], know(59, [0, 2]), ...busy(0)), [
    `${rode} ${names[2]} knew and kept quiet. ${names[0]} knew, but warned you of other places.`,
  ])
  assert.deepEqual(say([over(59)], know(59, [3, 0, 1]), ...busy(0, 1, 3)), [
    `${rode} Three rivals knew. Nobody told you.`,
  ])
  assert.deepEqual(say([over(59)], know(59, [0, 1, 2, 3, 4, 5, 6]), ...busy(0, 1, 2, 3, 4, 5, 6)), [
    `${rode} Seven rivals knew. Nobody told you.`,
  ])
  const at = wolf.glades.findIndex((g) => g.type === 'shortcut')
  const lane = 9 + 5 * at + 2
  assert.deepEqual(say([over(30, { lane })], know(30, [0], [], { lane })), [
    `You rode over ice in the ${wolf.glades[at].name} shortcut at 300 m. ${names[0]} knew and kept quiet.`,
  ])
  assert.deepEqual(say([over(59, { kind: 'well' })], know(59, [0], [], { kind: 'well' })), [
    `You rode through a tree well at 590 m. ${names[0]} knew and kept quiet.`,
  ])
  // A claim on another kind of trouble is not about this one, nor one on a part that the skis did not pass.
  assert.deepEqual(say([over(59)], know(59, [0], [], { kind: 'well' })), [])
  assert.deepEqual(say([over(59, { on: [60] })], know(60, [0])), [])
})

test('of three or more who knew, those who told the player nothing are named or counted apart', () => {
  const rode = 'You rode over ice at 590 m.'
  const five = know(59, [0, 1, 2, 3, 4])
  for (const [talked, said] of [
    [[0, 1, 2, 3], `${names[4]} knew and kept quiet. Four others knew.`],
    [[1, 2, 4], `${names[0]} and ${names[3]} knew and kept quiet. Three others knew.`],
    [[1, 3], 'Three rivals knew and kept quiet. Two others knew.'],
    [[3], 'Four rivals knew and kept quiet. One other knew.'],
    [[], 'Five rivals knew and kept quiet.'],
  ])
    assert.deepEqual(say([over(59)], five, ...busy(...talked)), [`${rode} ${said}`])
  // Beside two who had warned the player of the place.
  const warned = `${names[5]} and ${names[6]} warned you of the ice at 590 m, and you rode over it.`
  for (const [talked, said] of [
    [[0, 1, 2, 3], `${names[4]} knew and kept quiet. Four others knew.`],
    [[1, 3], 'Three others knew and kept quiet. Two others knew.'],
    [[0, 1, 2, 3, 4], 'Five others knew.'],
  ])
    assert.deepEqual(say([over(59)], five, know(59, [5, 6], [5, 6]), ...busy(...talked)), [
      `${warned} ${said}`,
    ])
  assert.deepEqual(say([over(59, { tree: true })], five, ...busy(0, 1, 2, 3)), [
    `You hit a tree at 590 m. ${names[4]} knew and kept quiet. Four others knew.`,
  ])
})

test('a warning is one of the very patch that the skis were on', () => {
  const warned = (d) => `${names[0]} warned you of the ice at ${d} m, and you rode over it.`
  // At the distance that they named.
  assert.deepEqual(say([over(24, { on: [22, 23] })], know(22, [0], [0])), [warned(220)])
  // One station on, and another patch: they did not mean this one.
  assert.deepEqual(say([over(24)], know(23, [0], [0])), [])
  assert.deepEqual(say([over(24)], know(24, [0], [0], { lane: 5 })), [])
  assert.deepEqual(say([over(22)], know(22, [0, 1, 2], [0, 1])), [
    `${names[0]} and ${names[1]} warned you of the ice at 220 m, and you rode over it. ${names[2]} knew and kept quiet.`,
  ])
  assert.deepEqual(say([over(22)], know(22, [0, 1, 2, 3], [0])), [
    warned(220) + ' Three others knew and kept quiet.',
  ])
  // Whoever told of another part of the patch did not keep it to themselves.
  assert.deepEqual(say([over(22, { on: [23] })], know(22, [0, 1]), know(23, [0], [0])), [
    `${names[0]} warned you of the ice at 230 m, and you rode over it. ${names[1]} knew and kept quiet.`,
  ])
  setUnits('us')
  assert.match(say([over(22)], know(22, [0], [0]))[0], /the ice at 720 ft,/)
})

test('two patches that stood on one line before the start are quoted once', () => {
  const both = [know(22, [0, 1], [0, 1]), know(24, [0], [0])]
  assert.equal(tipLines(all(both).tips, { course: wolf, riders }).length, 1)
  assert.deepEqual(say([over(22), over(24)], ...both), [
    `${names[0]} and ${names[1]} warned you of the ice at 220 m, and you rode over it.`,
  ])
})

test('a tip that did not make the three lines at the start is neither a warning nor a silence', () => {
  // Two tellers each on the three lines.
  const lines = [10, 14, 18].map((station) => know(station, [5, 6], [5, 6]))
  const [five, six] = [names[5], names[6]]
  assert.equal(tipLines(all([...lines, know(59, [0], [0])]).tips, { course: wolf, riders }).at(-1).d, 180)
  assert.deepEqual(say([over(59)], ...lines, know(59, [0], [0])), [])
  assert.deepEqual(say([over(59, { kind: 'ice', tree: false })], ...lines, know(59, [0], [0])), [])
  assert.deepEqual(say([over(59)], ...lines, know(59, [0, 1, 2, 3], [0])), [
    'You rode over ice at 590 m. Three rivals knew and kept quiet.',
  ])
  // Nobody had told the player so that they could read it, and yet not "nobody told you".
  assert.deepEqual(say([over(59)], ...lines, know(59, [0, 4, 5, 6], [0]), know(70, [4], [4])), [
    'You rode over ice at 590 m. Three rivals knew.',
  ])
  assert.deepEqual(say([over(59)], ...lines, know(59, [0, 5, 6], [0])), [
    `You rode over ice at 590 m. ${five} and ${six} knew, but warned you of other places.`,
  ])
  // Nor is a rival said to have kept quiet, or to have warned of other places, whose tips went unread.
  assert.deepEqual(say([over(59)], ...lines, know(59, [0]), know(70, [0], [0])), [])
  assert.deepEqual(say([over(59, { tree: false })], ...lines, know(59, [0]), know(70, [0], [0])), [
    'You fell on ice at 590 m. Nobody warned you.',
  ])
  assert.deepEqual(say([], ...lines, know(164, [0], [0], { lane: 1, source: 'bluff' })), [])
})

test('a rival whom the start cut off is not said to have kept quiet', () => {
  assert.deepEqual(say([over(59)], know(59, [0]), know(80, [0], [], { cut: [0] })), [])
  assert.deepEqual(say([over(59)], know(59, [0, 1]), know(80, [0], [], { cut: [0] })), [
    `You rode over ice at 590 m. ${names[1]} knew and kept quiet.`,
  ])
  // And they were about to tell the player of this very place.
  assert.deepEqual(say([over(59)], know(59, [0, 1, 2, 3], [], { cut: [0] })), [
    'You rode over ice at 590 m. Three rivals knew and kept quiet.',
  ])
  assert.deepEqual(say([over(59)], know(59, [0, 1, 2, 3], [], { cut: [0] }), ...busy(1, 2, 3)), [
    'You rode over ice at 590 m. Three rivals knew.',
  ])
  assert.deepEqual(say([over(59, { tree: false })], know(59, [0], [], { cut: [0] })), [])
  assert.deepEqual(say([over(59, { tree: false })], know(80, [0], [], { cut: [0] })), [
    'You fell on ice at 590 m. Nobody warned you.',
  ])
})

test('a fall comes first, whoever knew, and then the place that most rivals knew', () => {
  const well = { kind: 'well' }
  const places = [over(20), over(40), over(60, { ...well, tree: false })]
  const known = [know(20, [0]), know(40, [0, 1, 2])]
  assert.deepEqual(say(places, ...known), [
    'You fell in a tree well at 600 m. Nobody warned you.',
    'You rode over ice at 400 m. Three rivals knew and kept quiet.',
  ])
  assert.equal(
    say(places, ...known, know(60, [4], [], well))[0],
    `You fell in a tree well at 600 m. ${names[4]} knew and kept quiet.`,
  )
  assert.deepEqual(say([over(60, { tree: false })], know(60, [4, 5], [5])), [
    `You fell on ice at 600 m. ${names[5]} warned you. ${names[4]} knew and kept quiet.`,
  ])
  // A tree is a tree, also where the player went down with it.
  for (const fell of [true, false])
    assert.deepEqual(say([over(60, { ...well, tree: true, fell })]), [
      'You hit a tree at 600 m. Nobody warned you.',
    ])
  assert.match(
    say([over(20, { tree: true, fell: false }), over(40, { tree: false })])[0],
    /^You fell on ice at 400 m/,
  )
  // Of two as well known the nearer, and a warning that the player skied past after them.
  assert.deepEqual(
    say([over(20), over(40), over(60)], know(20, [0, 1]), know(40, [0, 1]), know(60, [2], [2])),
    [
      `You rode over ice at 200 m. ${names[0]} and ${names[1]} knew and kept quiet.`,
      `${names[2]} warned you of the ice at 600 m, and you rode over it.`,
    ],
  )
})

test('a bluff is named from its source, and never counts as a warning or as knowledge', () => {
  const lie = (station, lane) => know(station, [3], [3], { lane, source: 'bluff' })
  const bluff = (where) => `${names[3]} warned you of ice ${where}. It was a bluff.`
  // The course has no ice at 1.64 km. At 1.18 km it has some in the middle and none on the right.
  assert.deepEqual(say([], lie(164, 1)), [bluff('on the left at 1.64 km') + ' There was none.'])
  assert.deepEqual(say([], lie(118, 4)), [bluff('in the middle at 1.18 km')])
  // Real ice beside the lie: nobody had told of it, and whoever lied elsewhere and knew did not say so.
  assert.deepEqual(say([over(118)], know(118, [0, 1, 2]), lie(118, 6)), [
    'You rode over ice at 1.18 km. Three rivals knew and kept quiet.',
    bluff('on the right at 1.18 km') + ' There was none.',
  ])
  assert.deepEqual(say([over(59)], know(59, [3]), lie(164, 1)), [
    `You rode over ice at 590 m. ${names[3]} knew, but bluffed about another place.`,
    bluff('on the left at 1.64 km') + ' There was none.',
  ])
  // A lie that comes true by chance is no knowledge, no warning and no silence.
  assert.deepEqual(say([over(118)], lie(118, 4)), [bluff('in the middle at 1.18 km')])
  assert.deepEqual(say([over(118, { tree: false })], lie(118, 4)), [bluff('in the middle at 1.18 km')])
  // Nor is one that only another rival was told.
  assert.deepEqual(say([over(59)], know(59, [3], [], { source: 'bluff' })), [])
  assert.deepEqual(say([over(59)], know(59, [0, 1]), know(59, [3], [], { source: 'bluff' })), [
    `You rode over ice at 590 m. ${names[0]} and ${names[1]} knew and kept quiet.`,
  ])
  // An honest tip beside it, on the same line before the start, keeps its own place.
  assert.deepEqual(say([over(116)], know(116, [0], [0]), lie(118, 4)), [
    `${names[0]} warned you of the ice at 1.16 km, and you rode over it.`,
    bluff('in the middle at 1.18 km'),
  ])
})

test('there was none only if the snow has none within a station either way', () => {
  const lie = know(164, [3], [3], { lane: 1, source: 'bluff' })
  const none = (course) =>
    /There was none\.$/.test(knewLines([], lie, { course, riders, player: 'player' })[0].text)
  const ice = (from, to, x = -7, much = 0.35) =>
    snowed((d, at) => ({ ice: between(d, from, to) && between(at, x - 1, x + 1) ? much : 0 }))
  assert.equal(none(bare), true)
  for (const [from, to] of [
    [1630, 1631],
    [1639, 1641],
    [1649, 1650],
  ])
    assert.equal(none(ice(from, to)), false, `${from} to ${to} m`)
  assert.equal(none(ice(1600, 1629)), true)
  assert.equal(none(ice(1651, 1700)), true)
  // On another side of the piste, and less than anybody calls ice.
  assert.equal(none(ice(1600, 1700, 0)), true)
  assert.equal(none(ice(1600, 1700, -7, 0.3)), true)
})

// ---- In raced heats ----

const DT = 1 / 60
// Goes for every fork, so that they jump and cut more than the others.
levels.cutter = { ...levels.expert, forks: 1, tuck: 0.9 }
// The player shoved these riders in an event's earlier heat. Five times is enough for Bram and Ilse, who are
// hot-headed, to lie.
function shoved(times, ...who) {
  const event = {}
  const shove = { heat: 1, kind: 'shove', t: 1, d: 1, rider: 'player', anger: 0.3, respect: 0 }
  const fresh = (other) => Array.from({ length: times }, (_, seq) => ({ ...shove, seq, other }))
  circuitFeelings(event).finish(
    who.map((name) => {
      const { id } = cast.find((p) => p.short === name)
      return { id, social: { causes: [], fresh: fresh(id) } }
    }),
  )
  return event
}
// A heat as the game races it, to the player's finish: a scripted player, the riders' minds, and the tape,
// also as a device at half the frames would make it. `ride` is where the player was on the snow at each step,
// taken from the race and not from the tape. The player leaves once the riders have said all, or once those of
// `until` have told them something, which cuts the others off.
async function race(id, n, seed, options = {}) {
  const { level = 'average', hand = seed * 104729 + 7, until, event, difficulty = null } = options
  const course = makeCourse(grid, id)
  const lines = linesFor(course)
  const world = await courseWorld(engine, course)
  const brains = new Map()
  const policy = mindedField(brains, { graded: true })
  const heat = startHeat(course, n, { seed, rules: '3', policy, difficulty: 'normal', lines })
  const field = await openMinds(engine, heat, {
    lines,
    brains,
    world: () => world,
    // Or a turn is skipped when the engine takes long, and the same seed races another heat.
    budgetMs: Infinity,
    difficulty,
    ...(event && { event }),
  })
  const told = async () => {
    const tellers = ((await field.tips()) ?? []).flatMap((tip) => tip.tellers)
    return until?.every((short) => tellers.some((id) => shortOf(heat, id) === short))
  }
  for (let k = 0; !field.settled && !(await told()); k++) {
    assert.ok(k < 1000, 'the riders come to an end')
    field.gather()
    await field.settle()
  }
  const me = heat.player.race
  const cut = !field.settled
  while (cut && me.phase === 'count') heat.update(DT, new Set(), 0)
  const shown = tipLines((await field.tips()) ?? [], { course, riders: heat.riders })
  const you = { id: 'player', race: me, input: { keys: new Set(), steer: 0 }, random: randomFrom(hand) }
  const drive = scripted(level)
  const [tape, coarse] = [new ReplayTape(me, heat), new ReplayTape(me, heat)]
  const sky = { seconds: 0, mode: 'clear' }
  const ride = []
  for (let k = 0; me.phase !== 'done'; k++) {
    assert.ok(heat.clock < 600)
    field.frame()
    await field.settle()
    drive(you, heat, DT)
    heat.update(DT, you.input.keys, you.input.steer, you.input.aim)
    tape.record(me, DT, sky)
    if (k % 2 === 0) coarse.record(me, 2 * DT, sky)
    if (me.phase === 'ski' && !me.air && !me.ramp && !me.down) {
      const { ice, well } = me.contact
      ride.push({ d: me.d, x: me.x, fork: me.line?.i ?? null, ice, well })
    }
  }
  const close = async () => {
    await field.close()
    await world.free?.()
  }
  return { course, heat, field, tape, coarse, ride, shown, close }
}

const query = (name, text, kind = 'read') => ({ name: 'test.' + name, text, kind, budgetMs: 5 })
// The whole paddock, by other statements than the card's.
const allClaims = query(
  'claims',
  `MATCH (r:Rider)-[:CLAIMS]->(c:Claim)-[:ABOUT]->(s:Spot)
   RETURN c.key AS key, r.id AS rider, c.kind AS kind, c.conf AS conf, c.source AS source,
          s.station AS station, s.lane AS lane ORDER BY key`,
)
const toPlayer = (link) =>
  query(link, `MATCH (c:Claim)-[:${link}]->(:Rider {player: true}) RETURN c.key AS key`)
const untell = query(
  'untell',
  'MATCH (:Claim)-[link:SHARED_WITH]->(p:Rider) WHERE p.player DELETE link',
  'write',
)
const disown = query('disown', 'MATCH (:Rider)-[link:CLAIMS]->(:Claim) DELETE link', 'write')

// As of now: the field itself keeps what it read first.
const card = async (r) => {
  const it = whoKnew({ ...r, field: { knowledge: () => knowledge(engine, r.field.paddock) } })
  await it.ready
  return it.lines
}
const shortOf = (heat, id) => heat.riders.find((r) => r.id === id).persona?.short
const textsOf = async (r) => (await card(r)).map((l) => l.text)

// Each a heat in which a card told by neighbouring stations, or by who has a claim at the end, was not true.
const heats = [
  {
    of: 'ice that a rival named and the player rode past, to another patch',
    race: ['iceberg-lake', 3, 1, { hand: 7932 }],
    never: /^Kestrel warned you of the ice at 1\.01 km/,
  },
  {
    of: 'ice that the player jumped over',
    race: ['josephine-bowl', 5, 22, { level: 'cutter' }],
    never: / warned you of the ice in the Spruce Hollow shortcut at 350 m/,
  },
  {
    of: 'a rival who heard of the ice after their own talk with the player',
    race: ['garden-wall', 5, 11, { hand: 87122 }],
    never: /Juno knew/,
  },
  {
    of: 'a lie on none of the three lines, beside an honest tip',
    race: ['numa-woods', 5, 21, { event: shoved(5, 'Bram', 'Ilse') }],
    never: /bluff/,
  },
  {
    of: 'two liars who knew better',
    race: ['rising-wolf', 5, 26, { event: shoved(5, 'Bram', 'Ilse') }],
    says: /Bram and Ilse knew, but bluffed about another place\.$/,
  },
  {
    of: 'one with a grudge among three who knew',
    race: ['rising-wolf', 3, 1, { event: shoved(2, 'Bram') }],
    says: /^You hit a tree at 1\.45 km\. Bram knew and kept quiet\. Two others knew\.$/,
  },
  {
    of: 'two who start with a grudge, before anybody touched them',
    race: ['garden-wall', 3, 1, { difficulty: 'normal' }],
    says: /^You rode over ice at 2\.02 km\. Kestrel and Bram knew and kept quiet\. One other knew\.$/,
  },
  {
    of: 'riders whom the start cut off',
    race: ['garden-wall', 5, 22, { until: ['Kestrel', 'Bram'] }],
    // Ilse and Elias knew of it too, and had not had their say.
    says: /^You rode over ice at 350 m\. Three rivals knew\. Nobody told you\.$/,
  },
]
for (const { of, race: args, never, says } of heats)
  test(`every line is true to the race and the paddock: ${of}`, async () => {
    const r = await race(...args)
    const { course, heat, field, ride, shown } = r
    try {
      const lines = await card(r)
      assert.ok(lines.length > 0 && lines.length <= 3)
      const texts = lines.map((l) => l.text)
      if (never) assert.ok(!texts.some((text) => never.test(text)), texts.join('\n'))
      if (says)
        assert.ok(
          texts.some((text) => says.test(text)),
          texts.join('\n'),
        )
      assert.deepEqual(await textsOf({ ...r, tape: r.coarse }), texts, 'the same at another frame rate')

      const graph = field.paddock.handle
      const [told, offered] = ['SHARED_WITH', 'OFFERS'].map(
        (link) => new Set(rows(graph, toPlayer(link)).map((c) => c.key)),
      )
      assert.equal(offered.size > 0, !!args[3]?.until, 'riders are cut off')
      const claims = rows(graph, allClaims).map((c) => ({
        ...c,
        told: told.has(c.key),
        offered: offered.has(c.key),
      }))
      const people = heat.riders.map(({ id }) => ({ id, short: shortOf(heat, id) }))
      const wrong = truth({ course, events: heat.events, riders: people, ride, claims, shown })
      for (const line of lines) assert.deepEqual(wrong(line), [], line.text)

      // Without the deliveries nobody warned the player, and without the claims nobody knew.
      run(graph, untell)
      const untold = await card(r)
      assert.ok(
        untold.every((l) => !l.warned.length && !/^(?!Nobody).*warned you/.test(l.text.split('. ').at(-1))),
      )
      assert.ok(untold.every((l) => !/bluff|warned you of/.test(l.text)))
      if (told.size && lines.some((l) => l.warned.length)) assert.notDeepEqual(untold, lines)
      run(graph, disown)
      const unknown = await card(r)
      assert.ok(unknown.every((l) => !l.quiet.length && /^You (fell|hit).*Nobody warned you\.$/.test(l.text)))
    } finally {
      await r.close()
    }
    assert.deepEqual(await card(r), [], 'nothing once the paddock is closed')
  })

// From a grudge of 0.35 a rider tells the player nothing, and a hot-headed one past 0.8 lies.
async function gate(grudge, body) {
  const rider = entries(1)[0]
  rider.persona = { ...rider.persona, aggression: 0.9 }
  const heat = new Heat(wolf, [{ id: 'player', name: 'You', drive: human }, rider], { rules: '2', seed: 1 })
  const mind = await createMind(engine, rider.persona, {
    rivals: [{ id: 'player', name: 'You', respect: 0.5, grudge }],
    lattice: wolfSnow,
    lines: wolfLines,
    scouting: 0,
    seed: 1,
  })
  const field = startGate(engine, [mind], heat)
  try {
    const spot = keyOf(164)
    const ice = { key: beliefKey('ice', spot), kind: 'ice', spot, station: 164, lane: 4, conf: 0.9 }
    await observe(engine, mind, { ...ice, t: 0, source: 'saw' })
    while (!field.told) await field.frame()
    const tape = { course: wolf, frames: [frame(1640, 0, { ice: 1 })] }
    await body({ heat, field, tape, who: shortOf(heat, rider.id) })
  } finally {
    await field.close()
    await freeMind(engine, mind)
  }
}

test('a rival who bears a grudge knew and kept quiet', () =>
  gate(0.5, async (r) => {
    assert.deepEqual(await textsOf(r), [`You rode over ice at 1.64 km. ${r.who} knew and kept quiet.`])
  }))

test('a bluff comes out after the race, from the source of its claim', () =>
  gate(0.9, async (r) => {
    const [tip] = await r.field.tips()
    const side = LANES[tip.lane] < 0 ? 'left' : 'right'
    assert.deepEqual(await textsOf(r), [
      `You rode over ice at 1.64 km. ${r.who} knew, but bluffed about another place.`,
      `${r.who} warned you of ice on the ${side} at 1.64 km. It was a bluff. There was none.`,
    ])
    // Any other source, and it is an honest tip of another place.
    run(r.field.paddock.handle, {
      name: 'test.honest',
      text: "MATCH (c:Claim) WHERE c.source = 'bluff' SET c.source = 'saw'",
      kind: 'write',
      budgetMs: 5,
    })
    assert.deepEqual(await textsOf(r), [
      `You rode over ice at 1.64 km. ${r.who} knew, but warned you of other places.`,
    ])
  }))

// ---- When the rows are read ----

// As much of the start's box of tips as it needs to run, for one frame of the game.
function start(t, field, heat) {
  const node = () => ({ setAttribute() {}, append() {}, remove() {}, replaceChildren() {}, style: {} })
  globalThis.document = { createElement: node }
  globalThis.addEventListener = () => {}
  t.after(() => (delete globalThis.document, delete globalThis.addEventListener))
  const hud = {
    append(style, over) {
      over.previousSibling = style
    },
  }
  return gateTips({ field, heat, hud, panel: { style: { removeProperty() {} } } })
}

test('who knew is read once, when the riders have said all and nobody has left', async (t) => {
  await gate(0.5, async ({ heat, field }) => {
    let reads = 0
    const watched = {
      get told() {
        return field.told
      },
      get settled() {
        return field.settled
      },
      tips: async () => null,
      knowledge: () => (reads++, field.knowledge()),
    }
    const tips = start(t, watched, heat)
    const go = (phase) => tips.frame(false, phase, 1 / 60)
    assert.ok(field.told && field.settled)
    heat.riders[1].race.phase = 'ski'
    go('count')
    assert.equal(reads, 0, 'not with a rider on the course')
    heat.riders[1].race.phase = 'count'
    for (let i = 0; i < 3; i++) go('count')
    assert.equal(reads, 1)
    const rows = await field.knowledge()
    assert.ok(rows.claims.length)
    assert.deepEqual(rows, await knowledge(engine, field.paddock))
    // The results get these rows, whatever becomes of the engine in the race.
    await field.close()
    assert.equal(await field.knowledge(), rows)
  })
})

// ---- The card ----

// As much of a page as the card uses, and the standings that the card goes after.
function page(t) {
  const node = (tag) => ({
    tag,
    textContent: '',
    children: [],
    attributes: {},
    setAttribute(name, value) {
      this.attributes[name] = value
    },
    removeAttribute(name) {
      delete this.attributes[name]
    },
    append(...more) {
      this.children.push(...more)
    },
    replaceChildren(...more) {
      this.children = more
    },
  })
  globalThis.document = { createElement: node }
  t.after(() => delete globalThis.document)
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const panel = []
  const table = { isConnected: true, after: (...more) => panel.push(...more) }
  return { panel, table, redraw: () => (panel.length = 0) }
}
const box = (panel) => panel.find((e) => e.tag === 'div')
const spoken = (card) => card.children.filter((c) => !('aria-hidden' in c.attributes))

// The rows of a paddock in which one rider knew of the ice at 1.70 km, when the caller lets them out.
function asked(places = [frame(1700, 0, { ice: 1 })], events = []) {
  const answer = Promise.withResolvers()
  const field = { knowledge: () => answer.promise }
  const heat = { player: riders[0], riders, events }
  const it = whoKnew({ field, heat, tape: { course: wolf, frames: places } })
  return { it, field, answer: answer.resolve, fail: answer.reject }
}

test('the card has its heading and lines at once, and is read out once', async (t) => {
  const { panel, table, redraw } = page(t)
  const { it, answer } = asked()
  answer(know(170, [2]))
  t.mock.timers.tick(16)
  await it.ready
  it.show(table)
  const [heading, list] = box(panel).children
  assert.deepEqual([heading.tag, heading.textContent], ['h3', 'Who knew?'])
  assert.deepEqual(
    list.children.map((li) => li.textContent),
    [`You rode over ice at 1.70\u00a0km. ${names[2]} knew and kept quiet.`],
  )
  assert.equal(box(panel).attributes.role, 'status')
  assert.deepEqual(spoken(box(panel)), [], 'the region is on the page before its text')
  t.mock.timers.tick(100)
  assert.equal(spoken(box(panel)).length, 2)
  redraw()
  it.show(table)
  assert.ok(!('role' in box(panel).attributes), 'plain text on a panel drawn again')
  assert.equal(spoken(box(panel)).length, 2)
})

test('lines that come within 300 ms of the results are drawn on them, once', async (t) => {
  const { panel, table } = page(t)
  const { it, answer } = asked()
  it.show(table)
  assert.deepEqual(panel, [], 'no gap where they may still come')
  t.mock.timers.tick(299)
  answer(know(170, [2]))
  await it.ready
  assert.equal(panel.filter((e) => e.tag === 'div').length, 1)
  assert.equal(box(panel).children[1].children.length, 1)
  assert.equal(box(panel).attributes.role, 'status')
  t.mock.timers.tick(100)
  assert.equal(spoken(box(panel)).length, 2)
  t.mock.timers.tick(1000)
  assert.equal(panel.filter((e) => e.tag === 'div').length, 1)
})

test('lines that come later than that are never drawn, for a finger may be on its way to a button', async (t) => {
  const { panel, table, redraw } = page(t)
  const { it, answer } = asked()
  it.show(table)
  t.mock.timers.tick(300)
  answer(know(170, [2]))
  await it.ready
  assert.deepEqual([it.lines, panel], [[], []])
  // Nor when a replay brings the panel back.
  redraw()
  it.show(table)
  assert.deepEqual(panel, [])
})

test('lines that come for a panel that has gone wait for the next', async (t) => {
  const { panel, table } = page(t)
  const { it, answer } = asked()
  it.show({ ...table, isConnected: false })
  answer(know(170, [2]))
  await it.ready
  assert.deepEqual(panel, [])
  it.show(table)
  assert.equal(box(panel).attributes.role, 'status')
})

test('the tape is read in slices, and what is left at once when the results come or not at all', async (t) => {
  const { panel, table, redraw } = page(t)
  const warned = t.mock.method(console, 'warn', () => {})
  // Down all of Rising Wolf from side to side, with a fall. Three riders know every spot of it.
  const tape = Array.from({ length: 5000 }, (_, i) => {
    const [d, x] = [100 + i / 3, 8 * Math.sin(i / 90)]
    const { ice, well } = wolf.snow.sample(d, x)
    return frame(d, x, { ice, well })
  })
  const on = tape.findLast((f) => f.snow.values[snowFields.indexOf('ice')] > 0.6)
  const fall = event('fall', on.skier[skierFields.indexOf('d')] + 0.1, { cause: 'balance' })
  const spots = Array.from({ length: 180 }, (_, station) => LANES.map((_, lane) => keyOf(station, lane)))
  const rows = {
    ...all([know(170, [])]),
    claims: [0, 1, 2].map((i) => ({ id: ids[i], kind: 'ice', source: 'saw', spots: spots.flat() })),
  }
  const words = { course: wolf, riders, player: 'player' }
  const lines = knewLines(met(tape, { course: wolf, events: [fall] }), rows, words)
  assert.match(lines[0].text, /^You fell on ice .+ Three rivals knew and kept quiet\.$/)
  assert.equal(lines.length, 2)

  // Every look at the clock takes a millisecond, so a slice is three parts.
  let now = 0
  t.mock.method(performance, 'now', () => ++now)
  // A frame of the finish camera, and what waited for it.
  async function frames(n) {
    for (let i = 0; i < n; i++) {
      t.mock.timers.tick(16)
      await new Promise(setImmediate)
    }
  }
  function finish() {
    const a = asked(tape, [fall])
    a.answer(rows)
    a.it.ready.then(() => (a.ready = true))
    return a
  }
  // Watched to the end.
  const watched = finish()
  let slices = 0
  for (; !watched.ready; slices++) await frames(1)
  assert.ok(slices > 9, `${slices} slices`)
  assert.deepEqual(watched.it.lines, lines)
  // Skipped at once, soon and late: the lines are there without another frame.
  for (const seen of [0, 1, 5, slices - 1]) {
    const skipped = finish()
    await frames(seen)
    assert.ok(!skipped.ready)
    redraw()
    skipped.it.show(table)
    await new Promise(setImmediate)
    assert.deepEqual(skipped.it.lines, lines, `after ${seen} slices`)
    assert.equal(box(panel).children[1].children.length, 2)
  }
  // Left for the menu in the middle: nothing more is read, and nothing said.
  const left = finish()
  await frames(4)
  left.field.closed = true
  await frames(1)
  const then = now
  assert.ok(left.ready)
  await frames(slices)
  assert.deepEqual([now, left.it.lines, warned.mock.callCount()], [then, [], 0])
})

test('with nothing to say there is no card, no heading and no gap', async (t) => {
  const { panel, table } = page(t)
  const warned = t.mock.method(console, 'warn', () => {})
  // Nothing was skied over.
  const none = asked([frame(1700, 0)])
  none.answer(know(170, [2]))
  t.mock.timers.tick(16)
  await none.it.ready
  // No paddock, nobody who knew, and a read that failed.
  const cards = [none.it]
  for (const end of [
    (a) => a.answer(null),
    (a) => a.answer(know(170, [])),
    (a) => a.fail(new Error('lost')),
  ]) {
    const a = asked()
    end(a)
    t.mock.timers.tick(16)
    await a.it.ready
    cards.push(a.it)
  }
  // A tape that cannot be read does not stop the finish either.
  const broken = whoKnew({ field: null, heat: { player: riders[0], riders, events: [] }, tape: {} })
  await broken.ready
  assert.equal(warned.mock.callCount(), 2)
  for (const it of [...cards, broken]) {
    assert.deepEqual(it.lines, [])
    it.show(table)
  }
  assert.deepEqual(panel, [])
})
