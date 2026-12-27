// The results' card of who knew of the ice and wells that the player skied over (#456): what the race says
// was ridden over, the words, and in raced heats each name, count and place against the graph and the snow.
import assert from 'node:assert/strict'
import test, { afterEach } from 'node:test'
import { rows, run } from '../scripts/relate/engine.mjs'
import { linesFor } from '../scripts/relate/heat-runner.mjs'
import { player as scripted } from '../scripts/relate/players.mjs'
import { randomFrom } from '../src/botany.js'
import { setUnits } from '../src/carto/units.js'
import { makeCourse } from '../src/geo.js'
import { Heat, human } from '../src/heat.js'
import { gateTips } from '../src/relate/gate-tips.js'
import { startGate } from '../src/relate/gossip.js'
import { whoKnew } from '../src/relate/knew-card.js'
import { LANES } from '../src/relate/lattice.js'
import { beliefKey, createMind, freeMind, observe } from '../src/relate/mind.js'
import { openMinds } from '../src/relate/minds.js'
import { knowledge } from '../src/relate/paddock.js'
import { ridden } from '../src/relate/ridden.js'
import { knewLines } from '../src/relate/who-knew.js'
import { skierFields, snowFields } from '../src/replay/frames.js'
import { ReplayTape } from '../src/replay.js'
import { startHeat } from '../src/rivals/field.js'
import { mindedField } from '../src/rivals/minded.js'
import { cast } from '../src/rivals/personas.js'
import { UNDERFOOT } from '../src/ski-contact.js'
import { grid } from './grid.js'
import { course as wolf, engine, entries, lattice as wolfSnow, lines as wolfLines, world } from './minds.js'

afterEach(() => setUnits('metric'))

// ---- What was ridden over ----

const fork = wolf.glades[0]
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
const found = (frames, events = []) =>
  ridden({ course: wolf, frames }, events, 'player').map(({ kind, spots, trouble, at }) => [
    kind,
    spots.map((s) => s.spot),
    ...(trouble ? [trouble, at.spot] : []),
  ])

test('a place is ridden over from as much ice or well as the readout names, on the snow alone', () => {
  const ice = { ice: UNDERFOOT.ice + 0.01 }
  assert.deepEqual(found([frame(500, 0, ice)]), [['ice', ['r13:s50:l4']]])
  assert.deepEqual(found([frame(500, 0, { well: 0.21 })]), [['well', ['r13:s50:l4']]])
  assert.deepEqual(found([frame(500, 0, { ice: 0.42, well: 0.2 })]), [])
  for (const off of [{ air: {} }, { ramp: {} }, { down: {} }, { phase: 'range' }, { snow: null }])
    assert.deepEqual(found([frame(500, 0, { ...ice, ...off })]), [])
  // A shortcut has its own lanes, about its own line.
  const d = Math.ceil(fork.enter / 10) * 10 + 20
  assert.deepEqual(found([frame(d, 2, { ...ice, line: fork })]), [
    ['ice', [`r13:s${d / 10}:l${LANES.length + 5 * fork.i + 3}`]],
  ])
})

test('the stations of one patch are one place, and another patch or kind is another', () => {
  const ice = { ice: 1 }
  const frames = [500, 504, 511, 519, 530, 700].map((d) => frame(d, 0, ice))
  assert.deepEqual(found([...frames, frame(701, 0, { well: 1 })]), [
    ['ice', ['r13:s50:l4', 'r13:s51:l4', 'r13:s52:l4', 'r13:s53:l4']],
    ['ice', ['r13:s70:l4']],
    ['well', ['r13:s70:l4']],
  ])
})

test('a fall counts where the snow had a part in it, before a tree that was only hit', () => {
  const on = (kind, ...events) => found([frame(500, 0, { [kind]: 1 }), frame(502, 0)], events)
  const place = (kind, ...trouble) => [[kind, ['r13:s50:l4'], ...trouble]]
  const spot = 'r13:s50:l4'
  assert.deepEqual(on('ice', event('fall', 501, { cause: 'balance' })), place('ice', 'fall', spot))
  assert.deepEqual(on('well', event('tree', 501)), place('well', 'tree', spot))
  assert.deepEqual(
    on('well', event('tree', 501), event('fall', 501, { cause: 'tree' })),
    place('well', 'fall', spot),
  )
  // Knocked down by a rival, a bad landing, a tree with no well, another rider, and off the place.
  assert.deepEqual(on('ice', event('fall', 501, { cause: 'balance', actor: 'rider-07' })), place('ice'))
  assert.deepEqual(on('ice', event('fall', 501, { cause: 'landing' })), place('ice'))
  assert.deepEqual(on('ice', event('fall', 501, { cause: 'tree' })), place('ice'))
  assert.deepEqual(
    on('ice', { ...event('fall', 501, { cause: 'balance' }), rider: 'rider-07' }),
    place('ice'),
  )
  assert.deepEqual(on('ice', event('fall', 503, { cause: 'balance' })), place('ice'))
})

// ---- The words ----

const riders = [
  { id: 'player', name: 'You' },
  ...cast.slice(0, 7).map((persona) => ({ id: persona.id, name: persona.name, persona })),
]
const ids = cast.map((p) => p.id)
const names = cast.map((p) => p.short)
const spotOf = (station, lane) => ({ station, lane, spot: `r13:s${station}:l${lane}`, kind: 'ice' })
// A place of one spot that the player skied over.
const over = (station, lane = 4, { kind = 'ice', trouble } = {}) => {
  const spot = { ...spotOf(station, lane), kind, fork: lane < 9 ? null : Math.floor((lane - 9) / 5) }
  return { kind, spots: [spot], ...(trouble && { trouble, at: spot }) }
}
// What riders know of a spot; those in `to` told the player.
const know = (station, who, to = [], { lane = 4, kind = 'ice', source = 'saw' } = {}) => ({
  tips: to.length ? [{ ...spotOf(station, lane), kind, tellers: to.map((i) => ids[i]) }] : [],
  claims: who.map((i) => ({ id: ids[i], kind, source, spots: [spotOf(station, lane).spot] })),
})
const say = (places, ...known) =>
  knewLines(places, Object.fromEntries(['tips', 'claims'].map((of) => [of, known.flatMap((k) => k[of])])), {
    course: wolf,
    riders,
    player: 'player',
  }).map((l) => l.text)

test('rivals who knew and said nothing are named up to two and counted from three', () => {
  const quiet = (...who) => say([over(59)], know(59, who))
  assert.deepEqual(quiet(), [])
  assert.deepEqual(quiet(2), [`You rode over ice at 590 m. ${names[2]} knew and did not tell you.`])
  assert.deepEqual(quiet(3, 0), [
    `You rode over ice at 590 m. ${names[0]} and ${names[3]} knew and did not tell you.`,
  ])
  assert.deepEqual(quiet(3, 0, 1), ['You rode over ice at 590 m. Three rivals knew. Nobody told you.'])
  assert.deepEqual(quiet(0, 1, 2, 3, 4, 5, 6), [
    'You rode over ice at 590 m. Seven rivals knew. Nobody told you.',
  ])
  const lane = 9 + 5 * wolf.glades.findIndex((g) => g.type === 'shortcut') + 2
  const { name } = wolf.glades.find((g) => g.type === 'shortcut')
  assert.deepEqual(say([over(30, lane)], know(30, [0], [], { lane })), [
    `You rode over ice in the ${name} shortcut at 300 m. ${names[0]} knew and did not tell you.`,
  ])
  assert.deepEqual(say([over(59, 4, { kind: 'well' })], know(59, [0], [], { kind: 'well' })), [
    `You rode through a tree well at 590 m. ${names[0]} knew and did not tell you.`,
  ])
  // A claim on another kind of trouble is not about this one.
  assert.deepEqual(say([over(59)], know(59, [0], [], { kind: 'well' })), [])
})

test('a warning has the distance it had at the start, and the rivals who kept quiet beside it', () => {
  assert.deepEqual(say([over(24, 5)], know(22, [0, 1], [1, 0])), [
    `${names[0]} and ${names[1]} warned you of the ice at 220 m, and you rode over it.`,
  ])
  assert.deepEqual(say([over(22)], know(22, [0, 1, 2], [0])), [
    `${names[0]} warned you of the ice at 220 m, and you rode over it.` +
      ` ${names[1]} and ${names[2]} knew and did not tell you.`,
  ])
  assert.deepEqual(say([over(22)], know(22, [0, 1, 2, 3], [0])), [
    `${names[0]} warned you of the ice at 220 m, and you rode over it.` +
      ' Three others knew and did not tell you.',
  ])
  // Too far away to be the same place.
  assert.deepEqual(say([over(22)], know(25, [0], [0])), [])
  setUnits('us')
  assert.match(say([over(22)], know(22, [0], [0]))[0], /the ice at 720 ft,/)
})

test('a fall comes first, whoever knew, and then the place that most rivals knew', () => {
  const places = [over(20), over(40), over(60, 4, { kind: 'well', trouble: 'fall' })]
  const known = [know(20, [0]), know(40, [0, 1, 2])]
  assert.deepEqual(say(places, ...known), [
    'You fell in a tree well at 600 m. Nobody warned you.',
    'You rode over ice at 400 m. Three rivals knew. Nobody told you.',
  ])
  assert.deepEqual(
    say(places, ...known, know(60, [4], [], { kind: 'well' }))[0]
      .split('. ')
      .slice(1),
    [`${names[4]} knew and did not tell you.`],
  )
  assert.deepEqual(say([over(60, 4, { trouble: 'fall' })], know(60, [4, 5], [5])), [
    `You fell on ice at 600 m. ${names[5]} warned you. ${names[4]} knew and did not tell you.`,
  ])
  assert.deepEqual(say([over(60, 4, { kind: 'well', trouble: 'tree' })]), [
    'You hit a tree in its well at 600 m. Nobody warned you.',
  ])
  // Of two as well known the nearer, and a warning that the player skied past after them.
  const three = [over(20), over(40), over(60)]
  assert.deepEqual(say(three, know(20, [0, 1]), know(40, [0, 1]), know(60, [2], [2])), [
    `You rode over ice at 200 m. ${names[0]} and ${names[1]} knew and did not tell you.`,
    `${names[2]} warned you of the ice at 600 m, and you rode over it.`,
  ])
})

test('a bluff is named from its source, and never counts as a warning or as knowledge', () => {
  const lie = (station, lane) => know(station, [3], [3], { lane, source: 'bluff' })
  // The course has no ice at 1.64 km. At 1.18 km it has some in the middle and none on the right.
  assert.deepEqual(say([], lie(164, 1)), [
    `${names[3]} warned you of ice on the left at 1.64 km. It was a bluff. There was none.`,
  ])
  assert.deepEqual(say([], lie(118, 4)), [
    `${names[3]} warned you of ice in the middle at 1.18 km. It was a bluff.`,
  ])
  // Real ice beside the lie: the player heard of ice there, so the card does not say that nobody told them.
  assert.deepEqual(say([over(118)], know(118, [0, 1, 2]), lie(118, 6)), [
    'You rode over ice at 1.18 km. Three rivals knew.',
    `${names[3]} warned you of ice on the right at 1.18 km. It was a bluff. There was none.`,
  ])
})

// ---- In raced heats ----

const DT = 1 / 120
// A heat as the game races it, to the player's finish: a scripted player, the riders' minds, and the tape,
// also as a device at a quarter of the steps would make it. `ride` is where the player was at each step,
// with the snow there, taken from the race and not from the tape.
async function race(id, n, seed, level = 'average') {
  const course = makeCourse(grid, id)
  const lines = linesFor(course)
  const brains = new Map()
  const policy = mindedField(brains, { graded: true })
  const heat = startHeat(course, n, { seed, rules: '3', policy, difficulty: 'normal', lines })
  const field = await openMinds(engine, heat, { lines, brains })
  while (!field.told) {
    field.gather()
    await field.settle()
  }
  const me = heat.player.race
  const you = { id: 'player', race: me, input: { keys: new Set(), steer: 0 }, random: randomFrom(seed) }
  const drive = scripted(level)
  const [tape, coarse] = [new ReplayTape(me, heat), new ReplayTape(me, heat)]
  const sky = { seconds: 0, mode: 'clear' }
  const ride = []
  for (let k = 0; me.phase !== 'done'; k++) {
    assert.ok(heat.clock < 600)
    if (k % 2 === 0) {
      field.frame()
      await field.settle()
    }
    drive(you, heat, DT)
    heat.update(DT, you.input.keys, you.input.steer, you.input.aim)
    tape.record(me, DT, sky)
    if (k % 4 === 0) coarse.record(me, 4 * DT, sky)
    if (me.phase === 'ski' && !me.air && !me.ramp && !me.down)
      ride.push({
        d: me.d,
        x: me.lateral,
        line: me.line?.i ?? null,
        snow: course.snow.sample(me.d, me.lateral),
      })
  }
  return { course, heat, field, tape, coarse, ride }
}

const query = (name, text, kind = 'read') => ({ name: 'test.' + name, text, kind, budgetMs: 5 })
// The whole paddock, by other statements than the card's.
const allClaims = query(
  'claims',
  `MATCH (r:Rider)-[:CLAIMS]->(c:Claim)-[:ABOUT]->(s:Spot)
   RETURN c.key AS key, r.id AS id, c.kind AS kind, c.conf AS conf, c.source AS source, s.key AS spot,
          s.station AS station, s.lane AS lane ORDER BY key`,
)
const allTold = query('told', 'MATCH (c:Claim)-[:SHARED_WITH]->(:Rider {player: true}) RETURN c.key AS key')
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
const shortOf = (heat, id) => heat.riders.find((r) => r.id === id).persona.short
const COUNTS = { Three: 3, Four: 4, Five: 5, Six: 6, Seven: 7 }

// Every heat here is one of the seven icy courses, with five or three rivals.
for (const [id, n, seed] of [
  ['rising-wolf', 5, 1],
  ['numa-woods', 5, 1],
  ['mount-brown', 3, 2],
])
  test(`each name, count and place of ${id} is in the paddock and in the snow of the race`, async () => {
    const r = await race(id, n, seed)
    const { course, heat, field, ride } = r
    try {
      const lines = await card(r)
      assert.ok(lines.length > 0 && lines.length <= 3)
      assert.deepEqual(lines, await card({ ...r, tape: r.coarse }), 'the same at another frame rate')
      const graph = field.paddock.handle
      const claims = rows(graph, allClaims)
      const told = new Set(rows(graph, allTold).map((c) => c.key))
      for (const line of lines) {
        const about = claims.filter((c) => c.kind === line.kind && c.conf >= 0.2)
        // The snow: the player was on each spot of the place, and there was that much ice or well.
        const there = (spot) => {
          const [, station, lane] = spot.match(/:s(\d+):l(\d+)$/).map(Number)
          return ride.filter((p) => {
            const across = p.line === null ? LANES[lane] : [-4, -2, 0, 2, 4][(lane - LANES.length) % 5]
            const x = p.line === null ? p.x : p.x - course.glades[p.line].offset(p.d)
            const fork = lane < LANES.length ? null : Math.floor((lane - LANES.length) / 5)
            return p.line === fork && Math.abs(p.d - station * 10) <= 5.01 && Math.abs(x - across) <= 1.26
          })
        }
        const visits = line.spots.map(there)
        assert.ok(
          visits.every((v) => v.length),
          line.text,
        )
        assert.ok(Math.max(...visits.flat().map((p) => p.snow[line.kind])) > UNDERFOOT[line.kind], line.text)

        // The riders: those who told the player of this place, and those who knew a spot of it.
        const stations = line.spots.map((s) => Number(s.match(/:s(\d+)/)[1]))
        const teller = (c) =>
          told.has(c.key) && stations.some((s) => Math.abs(s - c.station) <= (line.fork === null ? 2 : 3))
        const warned = new Set(about.filter(teller).map((c) => c.id))
        assert.deepEqual(new Set(line.warned), warned, line.text)
        const holders = new Set(about.filter((c) => line.spots.includes(c.spot)).map((c) => c.id))
        assert.deepEqual(new Set(line.quiet), holders.difference(warned), line.text)
        assert.ok(about.every((c) => c.source !== 'bluff'))

        // The words say no more than that.
        const count = line.text.match(/(Three|Four|Five|Six|Seven) (rivals|others) knew/)
        if (count) assert.equal(COUNTS[count[1]], line.quiet.length)
        else for (const who of line.quiet) assert.match(line.text, new RegExp(shortOf(heat, who)))
        if (line.warned.length <= 3)
          for (const who of line.warned) assert.match(line.text, new RegExp(shortOf(heat, who)))
        assert.equal(/Nobody/.test(line.text), warned.size === 0 && (!line.quiet.length || !!count))
        const at = line.d < 1000 ? line.d + ' m' : (line.d / 1000).toFixed(2) + ' km'
        assert.ok(line.text.includes('at ' + at), line.text)
        assert.ok(Math.abs(line.d / 10 - Math.min(...stations)) <= 10 || line.warned.length, line.text)
      }

      // Without the deliveries nobody warned the player, and without the claims nobody knew.
      run(graph, untell)
      const untold = await card(r)
      assert.ok(
        untold.every((l) => !l.warned.length && !/warned you/.test(l.text.replace('Nobody warned', ''))),
      )
      if (lines.some((l) => l.warned.length)) assert.notDeepEqual(untold, lines)
      run(graph, disown)
      const unknown = await card(r)
      assert.ok(unknown.every((l) => !l.quiet.length && /^You (fell|hit).*Nobody warned you\.$/.test(l.text)))
      assert.notDeepEqual(unknown, untold)
    } finally {
      await field.close()
    }
    assert.deepEqual(await card(r), [], 'nothing once the paddock is closed')
  })

// A grudge comes with a Circuit's earlier heats, so give a rider one here: past 0.35 they tell the player
// nothing, and a hot-headed one past 0.8 lies.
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
    const spot = 'r13:s164:l4'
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
const textsOf = async (r) => (await card(r)).map((l) => l.text)

test('a rival who bears a grudge knew and did not say so', () =>
  gate(0.5, async (r) => {
    assert.deepEqual(await textsOf(r), [`You rode over ice at 1.64 km. ${r.who} knew and did not tell you.`])
  }))

test('a bluff comes out after the race, from the source of its claim', () =>
  gate(0.9, async (r) => {
    const [tip] = await r.field.tips()
    const side = LANES[tip.lane] < 0 ? 'left' : 'right'
    const lie = new RegExp(
      `^${r.who} warned you of ice on the ${side} at 1.64 km. It was a bluff. There was none.$`,
    )
    const lines = await textsOf(r)
    assert.equal(lines.length, 2)
    assert.equal(lines[0], `You rode over ice at 1.64 km. ${r.who} knew and did not tell you.`)
    assert.match(lines[1], lie)
    // Any other source, and the claim is as good as the rest.
    run(r.field.paddock.handle, {
      name: 'test.honest',
      text: "MATCH (c:Claim) WHERE c.source = 'bluff' SET c.source = 'saw'",
      kind: 'write',
      budgetMs: 5,
    })
    assert.deepEqual(await textsOf(r), [`${r.who} warned you of the ice at 1.64 km, and you rode over it.`])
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
  return { panel, table: { after: (...more) => panel.push(...more) }, redraw: () => (panel.length = 0) }
}
const box = (panel) => panel.find((e) => e.tag === 'div')
const spoken = (card) => card.children.filter((c) => !('aria-hidden' in c.attributes))

// The rows of a paddock in which one rider knew of the ice at 1.70 km, when the caller lets them out.
function asked(places = [frame(1700, 0, { ice: 1 })]) {
  const answer = Promise.withResolvers()
  const field = { knowledge: () => answer.promise }
  const heat = { player: riders[0], riders, events: [] }
  const it = whoKnew({ field, heat, tape: { course: wolf, frames: places } })
  return { it, answer: answer.resolve, fail: answer.reject }
}

test('the card has its heading and lines at once, and is read out once', async (t) => {
  const { panel, table, redraw } = page(t)
  const { it, answer } = asked()
  answer(know(170, [2]))
  await it.ready
  it.show(table)
  const [heading, list] = box(panel).children
  assert.equal(heading.textContent, 'Who knew?')
  assert.deepEqual(
    list.children.map((li) => li.textContent),
    [`You rode over ice at 1.70\u00a0km. ${names[2]} knew and did not tell you.`],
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

test('lines that come after the results wait for the panel to be drawn again', async (t) => {
  const { panel, table } = page(t)
  const { it, answer } = asked()
  it.show(table)
  answer(know(170, [2]))
  await it.ready
  assert.deepEqual(panel, [])
  it.show(table)
  assert.equal(box(panel).children[1].children.length, 1)
})

test('with nothing to say there is no card, no heading and no gap', async (t) => {
  const { panel, table } = page(t)
  const warned = t.mock.method(console, 'warn', () => {})
  // Nothing was skied over.
  const none = asked([frame(1700, 0)])
  none.answer(know(170, [2]))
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
