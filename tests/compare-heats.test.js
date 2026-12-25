// Every heat compare.mjs reports, held against the same heat raced here with its switches written out. So
// these tests check what the heat of an arm did, and nothing the tool says about what it asked for.
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { heatSetup, runHeat } from '../scripts/relate/heat-runner.mjs'
import { courseWorld, mindEngine, runMindHeat } from '../scripts/relate/minds-runner.mjs'
import { entrances, trunkMemory } from '../scripts/relate/stand-in.mjs'
import { makeCourse } from '../src/geo.js'
import { grid } from './grid.js'
import { PRESENT } from './present-mind.js'

const script = fileURLToPath(new URL('../scripts/relate/compare.mjs', import.meta.url))
const course = makeCourse(grid, 'rising-wolf')
const engine = await mindEngine({ worker: true })
const snow = await courseWorld(engine, course)

const OFF = { map: true, routes: false, payoffs: false, trials: false, hazards: false, veto: false }
const BUILT = { ...OFF, knows: 'saw', teach: 'strikes' }

const ms = (v) => Math.round(v * 1000) / 1000
const mean = (xs) => xs.reduce((sum, x) => sum + x, 0) / xs.length
const SUREST = ['crashed', 'saw', 'mark', 'told']

// The trees each rider's own graph holds at the end, counted by the surest way the rider knew of each.
const LEARNED = {
  name: 'test.learned',
  text: 'MATCH (:Self)-[k:LEARNED]->(:Strike)-[:AT]->(p:Trunk) RETURN p.key AS trunk, k.how AS how',
  kind: 'read',
}
async function learned(field) {
  const counts = { crashed: 0, saw: 0, mark: 0, told: 0 }
  for (const { mind } of field.minds()) {
    const trees = Map.groupBy(await engine.call(mind.handle, LEARNED, {}), (row) => row.trunk)
    for (const rows of trees.values()) counts[SUREST.find((how) => rows.some((row) => row.how === how))]++
  }
  return counts
}

// What anyone could count in a finished heat, from its events and its riders' clocks. The marks are judged on
// the first two.
function counted(heat) {
  const events = (kind, test = () => true) => heat.events.filter((e) => e.kind === kind && test(e)).length
  const times = heat.riders.map((r) => r.finishedAt)
  return {
    falls: events('fall'),
    overtakesPerKm: events('overtake') / Number(course.km),
    treeFalls: events('fall', (e) => e.cause === 'tree'),
    riders: heat.riders.length,
    finishes: Object.fromEntries(heat.riders.map((r) => [r.id, ms(r.finishedAt)])),
    finishTime: mean(times),
    meanFinish: mean(times),
    winnerTime: Math.min(...times),
    winner: heat.standings()[0].id,
  }
}

// The heat of the frozen policy that a ruleset holds the minds to. Its row has nothing that only a mind has.
function control({ seed, riders, rules, difficulty = 'normal' }) {
  const setup = heatSetup(course, { seed, riders, rules, difficulty, policy: rules === '3' ? 'v3' : 'v2' })
  const { heat } = runHeat(course, setup.make(), { seed, rules, start: setup.start, ...setup.options })
  return { ...counted(heat), turns: undefined, intents: undefined, decided: null, trunksKnown: null }
}

// What one heat came to, in the terms of a saved baseline. mind: every switch of its riders.
async function race({ seed, riders, rules, fps = 'unpaced', senses = true, difficulty = 'normal' }, mind) {
  const setup = heatSetup(course, { seed, riders, rules, difficulty, policy: 'mind' })
  const entries = setup.make()
  let trunksKnown = null
  const { heat, field } = await runMindHeat(course, entries, {
    ...{ seed, rules, fps, engine, start: setup.start, lines: setup.lines, brains: entries.brains },
    world: senses ? snow : null,
    ...setup.options,
    ...mind,
    onDone: async (field) => (trunksKnown = await learned(field)),
  })
  const decided = new Map()
  for (const { rider, t, holds = [] } of heat.intents)
    for (const { kind, d, x, cause } of holds)
      if (kind === 'avoid' && !decided.has([rider, d, x].join()))
        decided.set([rider, d, x].join(), { rider, d, how: cause.how, t: ms(t) })
  return {
    heat,
    did: { ...counted(heat), turns: field.stats.turns, intents: heat.intents.length },
    learned: { trunksKnown, decided: [...decided.values()] },
  }
}

const dir = mkdtempSync(join(tmpdir(), 'compare-heats-'))
after(() => rmSync(dir, { recursive: true, force: true }))

// The report and the rows that compare.mjs gives for a command, or its text.
async function compare(name, command, { json = true, baseline } = {}) {
  const file = join(dir, name + '.json')
  const save = baseline ? ['--baseline', baseline] : ['--save-baseline', file]
  const args = [
    script,
    '--courses',
    'rising-wolf',
    ...command.split(' '),
    ...save,
    ...(json ? ['--json'] : []),
  ]
  const { stdout } = await promisify(execFile)(process.execPath, args, { maxBuffer: 2 ** 26 })
  const rows = baseline ? null : JSON.parse(readFileSync(file, 'utf8')).baseline[0]
  return { file, rows, ...(json ? JSON.parse(stdout) : { text: stdout }) }
}

// The comparisons run side by side while this process races the same heats.
const TREES = '--seeds 1 --rules 2 --ablate trunks --workers 1'
const FOUR = '--seed-start 4 --seeds 1 --riders 2 --workers 1'
const DOWN = FOUR + ' --knows down --teach falls --ablate present'
const text = { json: false }
const runs = {
  trees: compare('trees', TREES),
  paced: compare(
    'paced',
    '--seed-list 5,2,3 --riders 4 --rules 3 --fps 30 --workers 2 --knows marks --ablate teach-falls --split trunks',
  ),
  candidate: compare(
    'candidate',
    '--seed-start 3 --seeds 1 --riders 4 --workers 1 --candidate on --teach strikes --ablate trunks,entry,hazards',
  ),
  blind: compare(
    'blind',
    FOUR + ' --mind present --senses off --map off --difficulty none --ablate payoffs',
    text,
  ),
  snowy: compare('snowy', FOUR + ' --mind present --ablate map', text),
  flagged: compare('flagged', DOWN, text),
}
// The arm of one of them again, on its saved heats.
runs.later = runs.flagged.then(({ file }) => compare('later', DOWN, { baseline: file }))
// Each test awaits its own, and the first to fail must not end the others.
for (const run of Object.values(runs)) run.catch(() => {})

const pick = (row, like) => Object.fromEntries(Object.keys(like).map((key) => [key, row[key]]))
// Holds a row to its heat. A mind that does not learn from its graph has nothing learned to report.
function assertHeat(row, { did, learned }, learns, name) {
  assert.deepEqual(pick(row, did), did, name)
  assert.deepEqual(pick(row, learned), learns ? learned : { trunksKnown: null, decided: null }, name)
}

test('the mind goes round trees its graph learned of, and the trunks arm is the heat without them', async () => {
  const at = { seed: 1, riders: 8, rules: '2' }
  const [on, off] = [await race(at, BUILT), await race(at, { ...BUILT, knows: 'none' })]
  const { rows, report, switches } = await runs.trees
  const [{ v2, mind, trunks }] = rows
  const rule = control(at)
  assert.deepEqual(pick(v2, rule), rule)
  assertHeat(mind, on, true, 'mind')
  assertHeat(trunks, off, false, 'trunks')
  // Learning did something here: trees were learned of, riders were held for some, and the race changed.
  assert.ok(mind.trunksKnown.saw > 0 && mind.decided.length > 0)
  assert.deepEqual(off.learned, { trunksKnown: { crashed: 0, saw: 0, mark: 0, told: 0 }, decided: [] })
  assert.notDeepEqual(mind.finishes, trunks.finishes)

  // The report has each heat on its own side.
  const [{ mind: said, ablations }] = report
  assert.deepEqual([said.fallsPerHeat, ablations.trunks.off.fallsPerHeat], [on.did.falls, off.did.falls])
  assert.ok(rule.overtakesPerKm > 0 && on.did.overtakesPerKm !== off.did.overtakesPerKm)
  assert.deepEqual(
    [report[0].v2, said, ablations.trunks.off].map((side) => side.overtakesPerKm),
    [rule, on.did, off.did].map((side) => ms(side.overtakesPerKm)),
  )
  assert.equal(report[0].v2.fallsPerHeat, rule.falls)
  assert.deepEqual([said.turns, ablations.trunks.off.turns], [on.did.turns, off.did.turns])
  assert.equal(said['trunksKnown.saw'], mind.trunksKnown.saw)
  assert.equal(ablations.trunks.off['trunksKnown.saw'], null)
  // It says what each column had on, and the arm's switches are not the mind's.
  const EVERY = { ...BUILT, learning: false, trunks: null, entry: null, history: true, luck: 0 }
  assert.deepEqual(switches, {
    mind: EVERY,
    arms: { trunks: { ...EVERY, knows: 'none' } },
    splitChanges: {},
  })
  const first = ablations.trunks.paired.firstLane
  assert.deepEqual(
    [first.on, first.off],
    [mind, trunks].map((heat) => heat.ridden[first.rider][first.station]),
  )
})

test('the arms and halves of a paced comparison are their own heats, for each seed in order', async () => {
  const at = { riders: 4, rules: '3', fps: '30' }
  const MARKS = { ...BUILT, knows: 'marks' }
  const { rows, seeds, report, switches } = await runs.paced
  // Two workers take turns with three seeds, so the rows come back out of order.
  const order = [5, 2, 3]
  assert.deepEqual([seeds, rows.map((row) => row.seed)], [order, order])
  assert.deepEqual([switches.mind.knows, switches.mind.teach], ['marks', 'strikes'])
  assert.deepEqual(switches.arms, { 'teach-falls': { ...switches.mind, teach: 'falls' } })
  assert.deepEqual(switches.splitChanges, { trunks: { knows: 'none' } })
  for (const row of rows.slice(0, 2)) {
    const { seed } = row
    const rule = control({ ...at, seed })
    assert.deepEqual(pick(row.v2, rule), rule, `control, seed ${seed}`)
    assertHeat(row.mind, await race({ ...at, seed }, MARKS), true, `mind, seed ${seed}`)
    if (row === rows[1]) continue
    const falls = await race({ ...at, seed }, { ...MARKS, teach: 'falls' })
    assertHeat(row['teach-falls'], falls, true, `teach-falls, seed ${seed}`)
    // Both races come through runMindHeat, so a switch it drops shows only as a heat that stays the same.
    assert.notDeepEqual(row['teach-falls'].trunksKnown, row.mind.trunksKnown)

    const [one, two] = row.split.trunks
    assert.deepEqual([one.on.riders, one.off.riders], [two.off.riders, two.on.riders])
    for (const { on, off } of [one, two]) {
      const perRider = ({ id }) => (off.riders.includes(id) ? { knows: 'none' } : {})
      const { heat, learned } = await race({ ...at, seed }, { ...MARKS, perRider })
      // Only the half that learns of trees was held for any.
      const held = new Set(learned.decided.map(({ rider }) => rider))
      assert.ok(held.size > 0 && off.riders.every((id) => !held.has(id)))
      for (const half of [on, off]) {
        const riders = heat.riders.filter((r) => half.riders.includes(r.id))
        assert.equal(
          half.finishTime,
          mean(half.riders.map((id) => riders.find((r) => r.id === id).finishedAt)),
        )
        const fell = heat.events.filter((e) => e.kind === 'fall' && half.riders.includes(e.rider))
        assert.equal(half.falls, fell.length / half.riders.length)
      }
    }
  }
  assert.equal(report[0].seeds, 3)
})

test('the candidate races on its stand-ins, and each of its arms changes the one thing it names', async () => {
  const at = { seed: 3, riders: 4, rules: '2' }
  const memory = (read) => (heat) => trunkMemory(heat, { teach: 'strikes', read, asRaced: true })
  const CANDIDATE = { ...OFF, knows: 'none', payoffs: true, trunks: memory(true), entry: entrances }
  const [row] = (await runs.candidate).rows
  const heats = {
    mind: await race(at, CANDIDATE),
    trunks: await race(at, { ...CANDIDATE, trunks: memory(false) }),
    entry: await race(at, { ...CANDIDATE, entry: null }),
    hazards: await race(at, { ...CANDIDATE, hazards: true }),
  }
  for (const [name, { did }] of Object.entries(heats)) assert.deepEqual(pick(row[name], did), did, name)
  assert.equal(new Set(Object.values(heats).map(({ did }) => JSON.stringify(did.finishes))).size, 4)
  // Its store is told of trees in either case. Only the arm named entry lines nobody up.
  assert.ok(row.mind.trunksKnown.saw > 0 && row.trunks.trunksKnown.saw > 0)
  assert.deepEqual([row.mind.linedUp > 0, row.trunks.linedUp > 0, row.entry.linedUp], [true, true, 0])
})

test('the settings of a comparison reach its heats, and its header says which mind they are of', async () => {
  const shared = { seed: 4, riders: 2, rules: '2' }
  const [blind, snowy, flagged] = [await runs.blind, await runs.snowy, await runs.flagged]
  const off = { ...shared, senses: false, difficulty: null }
  const NO_MAP = { ...PRESENT, map: false }
  assertHeat(blind.rows[0].mind, await race(off, NO_MAP), false, 'no senses and no map')
  assertHeat(blind.rows[0].payoffs, await race(off, { ...NO_MAP, payoffs: false }), false, 'payoffs')
  assertHeat(snowy.rows[0].mind, await race(shared, { ...PRESENT, map: true }), false, 'present')
  assertHeat(snowy.rows[0].map, await race(shared, { ...PRESENT, map: true, routes: false }), false, 'map')
  assertHeat(flagged.rows[0].mind, await race(shared, { ...BUILT, knows: 'down', teach: 'falls' }), true)
  assertHeat(flagged.rows[0].present, await race(shared, { ...BUILT, ...PRESENT }), false, 'arm present')

  // A saved heat comes back in its own column.
  const [{ v2, mind, ablations }] = (await runs.later).report
  const [saved] = flagged.rows
  const said = [v2.winnerTime, mind.winnerTime, mind.turns, ablations.present.off.turns]
  assert.deepEqual(said, [
    ms(saved.v2.winnerTime),
    ms(saved.mind.winnerTime),
    saved.mind.turns,
    saved.present.turns,
  ])
  assert.notEqual(v2.winnerTime, mind.winnerTime)

  const on = 'routes on, hazards on, veto on, trials on, payoffs on'
  const none = 'routes off, hazards off, veto off, trials off, payoffs off'
  assert.ok(
    blind.text.includes(
      `difficulty none, senses off, map off, learning off, mind present (knows none, ${on})`,
    ),
  )
  assert.ok(snowy.text.includes(`senses on, map on, learning off, mind present (knows none, ${on})`))
  assert.ok(flagged.text.includes(`mind built (knows down, teach falls, ${none})`))
  assert.match(blind.text, /\n### payoffs on and off\n/)
  assert.match(snowy.text, /\n### map on and off\n/)
})
