// The grudge that three riders start with against the player (#457, ADR 0066): who has it and when, that they
// tell the player nothing, that it changes no heat before the player shoves one of them, and what the line-up
// card says of it.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { isDeepStrictEqual } from 'node:util'
import { makeCourse } from '../src/geo.js'
import { circuitFeelings } from '../src/relate/feelings.js'
import { GRUDGE as QUIET } from '../src/relate/gossip.js'
import { gateTips } from '../src/relate/gate-tips.js'
import { openMinds, tapedMinds } from '../src/relate/minds.js'
import { grudges } from '../src/relate/statements/feelings.js'
import { THINK } from '../src/relate/think.js'
import { GRUDGE } from '../src/relate/tips.js'
import { Circuit } from '../src/circuit.js'
import { lineupCard } from '../src/prerace/cards.js'
import { PLAYER, startHeat } from '../src/rivals/field.js'
import { fromSetting } from '../src/rivals/director.js'
import { mindedField } from '../src/rivals/minded.js'
import { cast, resents } from '../src/rivals/personas.js'
import { rows } from '../scripts/relate/engine.mjs'
import { heatSetup, linesFor } from '../scripts/relate/heat-runner.mjs'
import { courseWorld, mindEngine, runMindHeat } from '../scripts/relate/minds-runner.mjs'
import { open, pair, ride, shover, summary } from '../scripts/relate/grudge.mjs'
import { grid } from './grid.js'

const THREE = ['rider-06', 'rider-07', 'rider-12']
const engine = await mindEngine()
const course = makeCourse(grid, 'rising-wolf')
const world = await courseWorld(engine, course)

test('three riders resent the player at Standard and Expert, and nobody at Relaxed', () => {
  const who = (difficulty) => cast.filter((p) => resents(p, difficulty)).map((p) => p.id)
  assert.deepEqual(Object.keys(fromSetting), ['relaxed', 'standard', 'expert'])
  assert.deepEqual(Object.values(fromSetting).map(who), [[], THREE, THREE])
  for (const none of [undefined, null, 'none']) assert.deepEqual(who(none), [])
})

test('it is a grudge against the player alone, too weak for a move, and has no event behind it', () => {
  const you = { id: PLAYER, name: 'You' }
  const seeds = (difficulty, event = null) => {
    const feelings = circuitFeelings(event, difficulty)
    return cast.map((p) => {
      const others = cast.filter((o) => o !== p).map((o) => ({ id: o.id, name: o.name, persona: o }))
      return feelings.seed(p, [you, ...others])
    })
  }
  const calm = seeds(null)
  assert.ok(calm.every(({ rivals }) => rivals[0].grudge === 0))
  assert.deepEqual(seeds('easy'), calm)
  assert.deepEqual(seeds(undefined), calm)
  for (const difficulty of ['normal', 'hard']) {
    for (const [i, { rivals, causes, team }] of seeds(difficulty).entries()) {
      const [player, ...others] = rivals
      assert.equal(player.grudge, THREE.includes(cast[i].id) ? 0.35 : 0, cast[i].id)
      assert.equal(player.respect, calm[i].rivals[0].respect)
      assert.deepEqual([others, causes, team], [calm[i].rivals.slice(1), [], calm[i].team])
    }
  }
  assert.ok(0.35 >= QUIET && 0.35 < THINK.grudge)
  // One shove takes them there.
  assert.ok(0.35 + 0.3 >= THINK.grudge)

  // The next heat of a Circuit goes on from what this one did, and forgets the player's shove in time.
  const event = {}
  const shove = {
    heat: 1,
    kind: 'shove',
    t: 1,
    d: 1,
    rider: PLAYER,
    other: 'rider-07',
    anger: 0.3,
    respect: 0,
  }
  circuitFeelings(event, 'normal').finish([
    { id: 'rider-07', social: { causes: [], fresh: [{ ...shove, seq: 0 }] } },
  ])
  const next = seeds('normal', event).map(({ rivals }) => rivals[0].grudge)
  assert.equal(Math.round(next[6] * 100), 59)
  assert.deepEqual([next[5], next[11]], [0.35, 0.35])
})

// The game's field with these riders, its minds open. band: what the heat races, when it is not the player's
// difficulty, as in a Circuit.
async function start(ids, difficulty, { seed = 1, band = difficulty, ...options } = {}) {
  const lines = linesFor(course)
  const brains = new Map()
  const heat = startHeat(course, ids.length, {
    seed,
    rules: '3',
    policy: mindedField(brains, { graded: true }),
    cast: cast.filter((p) => ids.includes(p.id)),
    difficulty: band,
    lines,
  })
  const field = await openMinds(engine, heat, { lines, brains, world: () => world, difficulty, ...options })
  return { heat, field, brains }
}
async function gather(field) {
  for (let k = 0; !field.settled; k++) {
    assert.ok(k < 200)
    field.gather()
    await field.settle()
  }
}
const told = {
  name: 'test.toldBy',
  text: `MATCH (r:Rider)-[:CLAIMS]->(c:Claim)-[:SHARED_WITH]->(p:Rider) WHERE p.player
         RETURN DISTINCT r.id AS id ORDER BY id`,
  kind: 'read',
  budgetMs: 5,
}
const FIVE = ['rider-04', 'rider-05', ...THREE]

test('they tell the player nothing before the start, and the others tell what they told', async () => {
  const tellers = async (difficulty, options) => {
    const { field } = await start(FIVE, difficulty, options)
    try {
      await gather(field)
      const by = rows(field.paddock.handle, told).map((r) => r.id)
      const tips = await field.tips()
      assert.ok(tips.every((tip) => tip.tellers.every((id) => by.includes(id))))
      for (const { id, mind } of field.minds()) {
        const because = await engine.call(mind.handle, grudges, { threshold: 0.01 })
        assert.deepEqual(
          because.filter((e) => e.target === PLAYER),
          [],
          id + ' names no cause',
        )
      }
      return { by, silent: [...field.silent].sort() }
    } finally {
      await field.close()
    }
  }
  for (const difficulty of ['easy', null])
    assert.deepEqual(await tellers(difficulty, { band: 'easy' }), { by: FIVE, silent: [] })
  for (const difficulty of ['normal', 'hard'])
    assert.deepEqual(await tellers(difficulty), { by: FIVE.slice(0, 2), silent: THREE })
  // A Circuit at Standard starts with a stage raced at the easy band.
  assert.deepEqual(await tellers('normal', { band: 'easy' }), { by: FIVE.slice(0, 2), silent: THREE })
})

test('the same heat, tick for tick, until the player shoves one of them', async () => {
  const options = { seed: 1, rivals: 3, player: 'plain', level: 'average', difficulty: 'normal' }
  const calm = await pair(course, options, { engine, world })
  assert.ok(calm.with.silent.length > 0 && calm.with.ticks > 5000)
  assert.equal(calm.parts, null)
  assert.deepEqual({ ...calm.with, silent: [], tips: 0 }, { ...calm.without, silent: [], tips: 0 })
})

// With the grudge one shove is enough for a rider to make up its mind, and without it one is not. The heat
// races again from its tape without Relate, that move among the rest.
test('one shove is enough for a move, and the tape gives the heat again', async () => {
  const seed = 72
  const held = new Set(THREE)
  const at = (h) => h.riders.map(({ id, race: r }) => [id, r.d, r.lateral, r.speed, r.score, r.phase])
  const track = async (of) => {
    const ran = []
    await ride(of, { drive: shover('average', held), seed, each: (h) => ran.push([h.clock, at(h)]) })
    return ran
  }
  const raced = async (grudge) => {
    const of = await open(course, { seed, rivals: 5, grudge }, { engine, world })
    const ran = await track(of).finally(() => of.field.close())
    const moves = of.heat.intents.filter((it) => it.reason === 'grudge' && it.target === PLAYER)
    return { heat: of.heat, ran, moves: moves.filter((it) => held.has(it.rider)) }
  }
  const [it, without] = [await raced('normal'), await raced(null)]
  assert.ok(it.moves.length > 0)
  assert.deepEqual(without.moves, [])
  const [parts] = it.ran.find(([, where], k) => !isDeepStrictEqual(where, without.ran[k]?.[1]))
  const first = it.heat.events.find((e) => e.kind === 'shove' && e.rider === PLAYER && held.has(e.victim))
  assert.ok(parts > first.t, `parts at ${parts} s, shoved at ${first.t} s`)

  const intents = JSON.parse(JSON.stringify(it.heat.intents))
  const brains = new Map()
  const policy = mindedField(brains, { graded: true })
  const lines = linesFor(course)
  const again = startHeat(course, 5, { seed, rules: '3', policy, difficulty: 'normal', lines })
  tapedMinds(again, intents, brains)
  const taped = await track({ heat: again, field: { frame() {}, settle() {}, stats: {} } })
  assert.equal(taped.length, it.ran.length)
  for (const [k, where] of taped.entries()) assert.deepEqual(where, it.ran[k], `tick ${k}`)
  assert.deepEqual(again.events, it.heat.events)
})

test('the headless runner gives the minds the difficulty it is given', async () => {
  const set = heatSetup(course, { seed: 1, riders: 8, level: 'average', rules: '3', policy: 'mind' })
  const stop = new Error('opened')
  const against = async (difficulty) => {
    const entries = set.make()
    let who
    const onOpen = (field) => {
      const angry = ({ mind }) => mind.social.rivals.some((r) => r.id === 'you' && r.grudge)
      who = field.minds().filter(angry)
      throw stop
    }
    const options = { seed: 1, rules: '3', engine, world, lines: set.lines, brains: entries.brains }
    await assert.rejects(runMindHeat(course, entries, { ...options, difficulty, onOpen }), stop)
    return who.map((r) => r.id).sort()
  }
  assert.deepEqual(await against(), [])
  const those = await against('normal')
  assert.ok(those.length && those.every((id) => THREE.includes(id)))
})

// A Circuit at Standard races its first heat at the easy band, so that is not what the minds go by.
test('the game gives the minds the player’s own difficulty', () => {
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8')
  const said = (text) => assert.equal(main.split(text).length, 2, text)
  said("const difficulty = lineup?.difficulty ?? fromSetting[options.difficulty] ?? 'normal'\n")
  said('openFieldMinds(run.heat, lines.value, brains, relateIn, signal, difficulty)\n')
  said('? async (heat, lines, brains, { engine: opening, asked, signal }, scene, difficulty) => {\n')
  const [, options] = main.split('openMinds(engine, heat, {')
  assert.match(options.slice(0, options.indexOf('})')), /\n +difficulty,\n/)
  const profile = { data: { circuit: null, medals: {} }, save() {} }
  const circuit = new Circuit(profile, { newSeed: () => 5 })
  for (const [difficulty, pace, sour] of [
    ['easy', 'easy', false],
    ['normal', 'easy', true],
    ['hard', 'normal', true],
  ]) {
    circuit.begin('logan-pass', { difficulty })
    const lineup = circuit.lineup()
    assert.deepEqual([lineup.difficulty, lineup.pace], [difficulty, pace])
    // A saved event keeps riders by id, so one from before this change has the grudge too.
    const loaded = new Circuit(JSON.parse(JSON.stringify(profile))).lineup()
    for (const p of [...lineup.rivals, ...loaded.rivals])
      assert.equal(resents(p, lineup.difficulty), sour && THREE.includes(p.id))
  }
})

test('grudge.mjs judges each course and difficulty alone, and a heat that parts before a touch', () => {
  const side = (over) => ({ silent: ['rider-07'], tips: 1, ticks: 9, falls: 100, ...over })
  const time = { overtakesPerKm: 20, three: 100, finish: 100, you: 100, touched: 5, shoves: [], moves: [] }
  const heat = (parts, change = {}, course = 'a') => ({
    course,
    difficulty: 'normal',
    seed: 1,
    parts,
    with: side({ ...time, ...change }),
    without: side(time),
  })
  const fine = summary([heat(null), heat(5.1, { falls: 105, overtakesPerKm: 19, three: 100.5 })])
  assert.deepEqual(fine.tooSoon, [])
  assert.equal(fine.parted.length, 1)
  const passes = ({ falls, overtakes, three, finish }) =>
    [falls, overtakes, three, finish].map((it) => it.pass)
  assert.deepEqual(passes(fine.cells[0]), [true, true, true, true])
  const soon = [heat(5), heat(4.9), heat(9, { touched: null })]
  assert.equal(summary(soon).tooSoon.length, 3)
  // A cell that misses is not saved by the ones beside it.
  const bad = { falls: 106, overtakesPerKm: 18.9, three: 100.6, finish: 99.4 }
  const { cells } = summary([heat(null), heat(null), heat(null), heat(6, bad, 'b')])
  assert.deepEqual(cells.map(passes), [Array(4).fill(true), Array(4).fill(false)])
})

// ---- The line-up card ----

// As much of the page as the card needs: a row for each rival, and the box of tips after the course.
function page(t, riders) {
  const node = (tag = 'div') => ({
    tag,
    textContent: '',
    children: [],
    get firstChild() {
      return this.children[0] ?? null
    },
    setAttribute() {},
    removeAttribute() {},
    remove() {},
    append(...more) {
      this.children.push(...more)
    },
    replaceChildren(...more) {
      this.children = more
    },
  })
  Object.assign(globalThis, { document: { createElement: node }, addEventListener() {} })
  t.after(() => (delete globalThis.document, delete globalThis.addEventListener))
  // Only the rows that the card really has, as it is before any mind is open.
  const card = lineupCard(riders, riders[0])
  assert.doesNotMatch(card, /stance|Has it in/)
  const rowOf = new Map()
  for (const [, id] of card.matchAll(/<li data-rider="([^"]+)"/g)) rowOf.set(id, node('li'))
  assert.deepEqual(
    [...rowOf.keys()],
    riders.slice(1).map((r) => r.id),
    'every rider but the player',
  )
  let box = null
  const tall = () => 400 + 14 * [...rowOf.values()].filter((row) => row.children.length).length
  const list = {
    querySelector: (selector) => rowOf.get(selector.match(/^\[data-rider="(.+)"\]$/)[1]) ?? null,
  }
  const panel = {
    scrollHeight: 0,
    clientHeight: 0,
    getBoundingClientRect: () => ({ bottom: 600, height: tall() }),
    style: { setProperty: (name, value) => (panel[name] = value), removeProperty() {} },
    querySelector: (selector) =>
      selector === '.courseCard' ? { after: (added) => (box = added) } : selector === '.lineupCard' && list,
  }
  const hud = { append: (style, over) => (over.previousSibling = style) }
  const said = () =>
    [...rowOf]
      .filter(([, row]) => row.children.length)
      .map(([id]) => id)
      .toSorted()
  return { hud, panel, rowOf, said, box: () => box }
}

test('the line-up card says it of these riders, once and no other, with tips to show or without', async (t) => {
  const { heat, field } = await start(FIVE, 'normal')
  const alone = await start(THREE, 'hard')
  const calm = await start(FIVE, 'easy')
  t.after(() => Promise.all([field, alone.field, calm.field].map((f) => f.close())))
  const show = async ({ heat, field }) => {
    const it = page(t, heat.riders)
    const tips = gateTips({ field, heat, hud: it.hud, panel: it.panel })
    for (let k = 0; k < 100; k++) {
      tips.frame(true, 'count', 1 / 60)
      if (!field.told) assert.deepEqual(it.said(), [], 'not before they had their turn')
      await field.settle()
    }
    return it
  }
  const some = await show({ heat, field })
  assert.deepEqual(some.said(), THREE)
  for (const id of THREE) {
    const [line, ...more] = some.rowOf.get(id).children
    assert.deepEqual([line.textContent, line.className, more], [GRUDGE, 'stance', []])
  }
  assert.equal(some.box().children[0].textContent, 'Your rivals say')
  assert.equal(some.panel['--lift'], '42px', 'Start stays where it is')
  // Nobody has a tip for the player, and the card has no empty heading.
  const none = await show(alone)
  assert.deepEqual(none.said(), THREE)
  assert.deepEqual(none.box().children, [])
  const relaxed = await show(calm)
  assert.deepEqual(relaxed.said(), [])
  assert.equal(relaxed.box().children[0].textContent, 'Your rivals say')
})
