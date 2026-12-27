// The tips that the player reads at the start (#455), from the riders' own graphs to the line: each says
// what its tellers told, of snow that is there unless one of them lied, and none changes the heat.
import assert from 'node:assert/strict'
import test from 'node:test'
import { rows, run } from '../scripts/relate/engine.mjs'
import { linesFor } from '../scripts/relate/heat-runner.mjs'
import { makeCourse } from '../src/geo.js'
import { Heat, human } from '../src/heat.js'
import { circuitFeelings } from '../src/relate/feelings.js'
import { gateTips } from '../src/relate/gate-tips.js'
import { startGate } from '../src/relate/gossip.js'
import { LANES } from '../src/relate/lanes.js'
import { courseLattice } from '../src/relate/lattice.js'
import { beliefKey, createMind, freeMind, observe } from '../src/relate/mind.js'
import { openMinds } from '../src/relate/minds.js'
import { claimKey } from '../src/relate/paddock.js'
import { MOST, tipLines } from '../src/relate/tips.js'
import { mindedField } from '../src/rivals/minded.js'
import { cast } from '../src/rivals/personas.js'
import { startHeat } from '../src/rivals/field.js'
import { grid } from './grid.js'
import {
  course as wolf,
  dt,
  engine,
  entries,
  lattice as wolfSnow,
  lines as wolfLines,
  world,
} from './minds.js'

// As the game starts a Quick Run heat, with its minds open and nothing told yet.
async function start(id, n, seed, { on = engine, ...options } = {}) {
  const course = makeCourse(grid, id)
  const lines = linesFor(course)
  const brains = new Map()
  const policy = mindedField(brains, { graded: true })
  const heat = startHeat(course, n, { seed, rules: '3', policy, difficulty: 'normal', lines })
  return { course, heat, field: await openMinds(on, heat, { lines, brains, ...options }) }
}
// What the line-up card does while it waits. Resolves to the frames until the player has heard all.
async function gather(field) {
  let frames = 0
  for (; !field.told; frames++) {
    assert.ok(frames < 100)
    field.gather()
    await field.settle()
  }
  return frames
}

const told = {
  name: 'test.told',
  text: `MATCH (p:Rider)<-[:SHARED_WITH]-(c:Claim)-[:ABOUT]->(s:Spot) WHERE p.player
         RETURN c.key AS key, c.rider AS teller, c.kind AS kind, c.station AS station, s.lane AS lane,
                s.key AS spot, c.source AS source`,
  kind: 'read',
  budgetMs: 5,
}
const forget = {
  name: 'test.forget',
  text: `MATCH (c:Claim)-[link:SHARED_WITH]->(p:Rider) WHERE p.player AND c.key IN $keys DELETE link`,
  kind: 'write',
  budgetMs: 5,
}
// The claims behind a line, by their keys in the paddock.
const claimsOf = (line, tips) =>
  line.spots.flatMap((spot) =>
    tips
      .find((t) => t.spot === spot && t.kind === line.kind)
      .tellers.map((id) => claimKey(id, line.kind, spot)),
  )

test('every line matches its claims in the paddock, and the snow; without the delivery there is none', async () => {
  for (const id of ['rising-wolf', 'piegan-shoulder', 'numa-woods', 'iceberg-lake']) {
    const { course, heat, field } = await start(id, 5, 1)
    try {
      await gather(field)
      const tips = await field.tips()
      const lines = tipLines(tips, { course, riders: heat.riders })
      assert.ok(lines.length > 0 && lines.length <= MOST, id)
      const graph = field.paddock.handle
      const delivered = new Map(rows(graph, told).map((c) => [c.key, c]))
      const snow = new Map(courseLattice(course).cells.map((c) => [c.key, c]))
      for (const line of lines) {
        const claims = claimsOf(line, tips).map((key) => delivered.get(key))
        assert.deepEqual(new Set(claims.map((c) => c.teller)), new Set(line.tellers), line.text)
        assert.equal(Math.min(...claims.map((c) => c.station)) * 10, line.d, line.text)
        for (const spot of line.spots) {
          const cell = snow.get(spot)
          assert.equal(cell.line, line.fork ?? -1, line.text)
          // Nobody in a Quick Run lies to the player: that takes more than the grudge some start with.
          assert.ok(claims.every((c) => c.source !== 'bluff'))
          assert.ok(line.kind === 'ice' ? cell.ice > 0.3 : cell.well > 0.2, spot)
        }
      }
      const [first, ...rest] = lines
      run(graph, forget, { keys: claimsOf(first, tips) })
      const left = tipLines(await field.tips(), { course, riders: heat.riders })
      assert.ok(!left.some((line) => line.text === first.text))
      for (const line of rest) assert.ok(left.some((l) => l.text === line.text))
      run(graph, forget, { keys: [...delivered.keys()] })
      assert.deepEqual(await field.tips(), [])
    } finally {
      await field.close()
    }
    assert.equal(await field.tips(), null, 'nothing to read once the field is closed')
  }
})

test('on a course with no ice and no wells the rivals say nothing to show', async () => {
  const { field } = await start('logan-pass', 5, 1)
  try {
    await gather(field)
    assert.ok(rows(field.paddock.handle, told).length > 0, 'they told the player of other things')
    assert.deepEqual(await field.tips(), [])
  } finally {
    await field.close()
  }
})

// A grudge as strong as this comes with a Circuit's earlier heats, so give a rider one here.
test('a rival that bears a grudge sends the player to the wrong place, and the line does not say so', async () => {
  const rider = entries(1)[0]
  rider.persona = { ...rider.persona, aggression: 0.9 }
  const heat = new Heat(wolf, [{ id: 'player', name: 'You', drive: human }, rider], { rules: '2', seed: 1 })
  const mind = await createMind(engine, rider.persona, {
    rivals: [{ id: 'player', name: 'You', respect: 0.5, grudge: 0.9 }],
    lattice: wolfSnow,
    lines: wolfLines,
    scouting: 0,
    seed: 1,
  })
  const gate = startGate(engine, [mind], heat)
  try {
    const spot = 'r13:s50:l4'
    const ice = { key: beliefKey('ice', spot), kind: 'ice', spot, station: 50, lane: 4, conf: 0.9 }
    await observe(engine, mind, { ...ice, t: 0, source: 'saw' })
    while (!gate.told) await gate.frame()
    const tips = await gate.tips()
    const [claim, ...more] = rows(gate.paddock.handle, told)
    assert.deepEqual(more, [])
    assert.equal(claim.source, 'bluff')
    assert.notEqual(tips[0].spot, spot)
    assert.deepEqual(gate.silent, [], 'a liar has said something')
    const [line] = tipLines(tips, { course: wolf, riders: heat.riders })
    assert.match(line.text, /^Ice on the (left|right) at 500 m: \w+$/)
    assert.ok(!('source' in tips[0]))
  } finally {
    await gate.close()
    await freeMind(engine, mind)
  }
})

// Two riders whom the player shoved in an event's earlier heat, so that each may lie once at the start.
function shoved(names) {
  const event = {}
  const shove = { heat: 1, kind: 'shove', t: 1, d: 1, rider: 'player', anger: 0.3, respect: 0 }
  const minds = cast
    .filter((p) => names.includes(p.short))
    .map(({ id }) => ({
      id,
      social: { causes: [], fresh: [0, 1, 2, 3, 4].map((seq) => ({ ...shove, seq, other: id })) },
    }))
  circuitFeelings(event).finish(minds)
  return event
}

// Heats in which a lie lies beside the ice that others tell of, once told as one place with it.
test('with liars in the field no rival is quoted for a place that they did not name', async () => {
  const heats = { 'numa-woods': [22, 31, 34, 39], 'piegan-shoulder': [23, 34, 37], 'garden-wall': [32] }
  const side = ({ lane }) =>
    LANES[lane] < -4 ? 'on the left' : LANES[lane] > 4 ? 'on the right' : 'in the middle'
  for (const [id, seeds] of Object.entries(heats))
    for (const seed of seeds) {
      const { course, heat, field } = await start(id, 5, seed, { event: shoved(['Ilse', 'Bram']) })
      try {
        await gather(field)
        const claims = rows(field.paddock.handle, told)
        const lines = tipLines(await field.tips(), { course, riders: heat.riders })
        assert.ok(
          claims.some((c) => c.source === 'bluff'),
          id + ' ' + seed,
        )
        for (const { text, kind, fork, spots, tellers } of lines) {
          const said = claims.filter((c) => c.kind === kind && spots.includes(c.spot))
          assert.deepEqual(new Set(said.map((c) => c.teller)), new Set(tellers), text)
          for (const claim of said) {
            const place = fork === null ? side(claim) : `in the ${course.glades[fork].name} shortcut`
            assert.ok(
              text.includes(` ${place} at `),
              `${id} ${seed}: ${claim.teller} said ${place}, not ${text}`,
            )
          }
        }
        if (id === 'numa-woods' && seed === 39)
          assert.deepEqual(
            lines.filter((line) => line.fork === null).map((line) => line.text),
            [
              'Ice in the middle at 1.02 km: Lio, Elias and Kestrel',
              // The lie, and what Kestrel says of a second spot, at 1.04 km.
              'Ice on the right at 1.02 km: Ilse and Kestrel',
            ],
          )
      } finally {
        await field.close()
      }
    }
})

test('a device too slow for the timeout of the race still hears everything', async () => {
  // In the game a single statement is cut off after 8 ms, and one within a transaction is not.
  const on = {
    ...engine,
    call: async (handle, { name }) => {
      throw new Error(name + ': query timed out after 8ms')
    },
  }
  const hear = async (options) => {
    const { field } = await start('rising-wolf', 5, 1, options)
    try {
      for (let frames = -1; frames < field.stats.gateMs.length;) {
        frames = field.stats.gateMs.length
        field.gather()
        await field.settle()
      }
      return { frames: field.stats.gateMs.length, tips: await field.tips() }
    } finally {
      await field.close()
    }
  }
  const slow = await hear({ on })
  assert.ok(slow.tips.length > 0)
  assert.deepEqual(slow, await hear())
})

test('the player hears first and the rivals hear the same', async () => {
  const { field } = await start('rising-wolf', 5, 1)
  try {
    const frames = await gather(field)
    // Open, publish and load each of five riders, link, then five tellers.
    assert.equal(frames, 2 * 5 + 2 + 5)
    const everyone = (await field.tips()).length
    assert.ok(everyone > 0)
    while (field.stats.gateMs.length < 100) {
      const before = field.stats.gateMs.length
      field.gather()
      await field.settle()
      if (field.stats.gateMs.length === before) break
    }
    assert.equal((await field.tips()).length, everyone, 'nothing comes for the player later')
  } finally {
    await field.close()
  }
})

test('an exchange that Start cuts short shows what was told by then, and nothing else', async () => {
  const { heat, field } = await start('rising-wolf', 5, 1)
  const ofPlayer = (link) => ({
    ...told,
    name: 'test.' + link,
    text: told.text.replace('SHARED_WITH', link),
  })
  try {
    // Two of the five have told the player as the countdown ends.
    for (let frames = 0; frames < 2 * 5 + 2 + 2; frames++) {
      field.gather()
      await field.settle()
    }
    assert.equal(field.told, false)
    heat.riders[0].race.phase = 'ski'
    field.gather()
    await field.settle()
    assert.equal(field.told, true, 'no more will come, so the lines need not wait')
    const tellers = (claims) => new Set(claims.map((c) => c.teller))
    const heard = tellers(rows(field.paddock.handle, told))
    assert.equal(heard.size, 2)
    assert.equal(tellers(rows(field.paddock.handle, ofPlayer('OFFERS'))).size, 3)
    assert.deepEqual(new Set((await field.tips()).flatMap((tip) => tip.tellers)), heard)
  } finally {
    await field.close()
  }
})

test('lines that come late in the countdown stay for five seconds, and leave nothing behind', async (t) => {
  // As much of the page as they need.
  const element = () => ({
    firstChild: null,
    gone: false,
    append() {},
    setAttribute() {},
    replaceChildren(child) {
      this.firstChild = child
    },
    remove() {
      this.gone = true
    },
  })
  let style
  let over
  const hud = { append: (...added) => ([style, over] = added) && (over.previousSibling = style) }
  Object.assign(globalThis, { document: { createElement: element }, addEventListener() {} })
  t.after(() => {
    delete globalThis.document
    delete globalThis.addEventListener
  })
  const riders = [{ id: 'player' }, { id: 'rider-02', name: 'Ilse' }]
  const ice = { kind: 'ice', spot: 'r13:s50:l4', station: 50, lane: 4, tellers: ['rider-02'] }
  const field = { told: false, tips: async () => [ice] }
  // As the line-up card left it, on the panel that the results have next.
  const lifted = new Set(['--lift', '--tall'])
  const panel = { style: { removeProperty: (name) => lifted.delete(name) } }
  const tips = gateTips({ field, heat: { player: { race: { course: wolf } }, riders }, hud, panel })
  // A quarter of a second.
  const frame = async (phase) => {
    tips.frame(false, phase, 0.25)
    await null
  }
  for (let i = 0; i < 40; i++) await frame('count')
  assert.equal(over.firstChild, null)
  field.told = true
  for (let i = 0; i < 4 && !over.firstChild; i++) await frame('count')
  assert.ok(over.firstChild)
  // The frame that drew them was the first of twenty.
  for (let i = 1; i < 20; i++) {
    assert.equal(over.gone, false, `gone after ${i / 4} s`)
    assert.equal(lifted.size, 2)
    await frame('ski')
  }
  assert.deepEqual([over.gone, style.gone, lifted.size], [true, true, 0])
})

// The player stands still, and the riders choose the shortcut by what they believe of its snow, so that
// a tip more or less changes the heat. `card` frames go by behind the line-up card, and the tips are read.
async function race(card, { deaf = false } = {}) {
  const { heat, field } = await start('rising-wolf', 5, 1, {
    world: () => world,
    budgetMs: Infinity,
    trials: true,
    hazards: true,
    veto: true,
  })
  try {
    for (let k = 0; k < card; k++) {
      field.gather()
      await field.settle()
      if (field.told && k % 5 === 0) await field.tips()
    }
    while (heat.clock < 45) {
      if (!deaf || heat.riders[0].race.phase !== 'count') {
        field.frame()
        await field.settle()
      }
      heat.update(dt, new Set(), 0)
    }
    const places = heat.riders.map(({ id, race: r }) => [id, r.d, r.lateral, r.speed, r.score])
    return { turns: field.stats.turns, intents: heat.intents, events: heat.events, places }
  } finally {
    await field.close()
  }
}

test('the same heat comes of tips told behind the card and read as of tips told in the countdown', async () => {
  const without = await race(0)
  assert.ok(without.intents.length > 5)
  assert.notDeepEqual((await race(0, { deaf: true })).intents, without.intents, 'the tips matter here')
  // One exchange that ends behind the card, and one that Start cuts in two.
  for (const card of [60, 9]) {
    const shown = await race(card)
    for (const what of Object.keys(without)) assert.deepEqual(shown[what], without[what], what)
  }
})
