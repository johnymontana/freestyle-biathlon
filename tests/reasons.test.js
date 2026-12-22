import assert from 'node:assert/strict'
import test from 'node:test'
import { assertBudget, rows } from '../scripts/relate/engine.mjs'
import { mindEngine } from '../scripts/relate/minds-runner.mjs'
import { cast } from '../src/rivals/personas.js'
import { intent, TACTIC_NAMES } from '../src/rivals/intent.js'
import { crashed, freeMind, readTurn } from '../src/relate/mind.js'
import { reactToSeen } from '../src/relate/feelings.js'
import { intentFrom, recordSurprise, treeCells } from '../src/relate/think.js'
import { openSeeded } from '../src/relate/seed.js'
import { reasonKind, reasonText, recordReason, validPath } from '../src/relate/reasons.js'
import { surprise } from '../src/relate/statements/reasons.js'
import * as q from '../src/relate/statements/mind.js'
import { read } from './count.js'
import { readFileSync } from 'node:fs'
import { Heat } from '../src/heat.js'
import { makeCourse } from '../src/geo.js'
import { minded } from '../src/rivals/minded.js'
import { courseLattice } from '../src/relate/lattice.js'
import { LAG, openMinds } from '../src/relate/minds.js'
import { inspectMind } from '../src/relate/inspect.js'
import { grid } from './grid.js'

const engine = await mindEngine()
const [self, rival] = cast
const at = { clock: 3, station: 50, lane: 4, lateral: 0, balance: 1, roll: 0.5 }
const ice = { kind: 'ice', key: 'ice@r13:s50:l4', spot: 'r13:s50:l4', station: 50, lane: 4, conf: 0.9 }

async function rider(t) {
  const handle = await openSeeded(engine, [
    ...q.schema.map((s) => [s]),
    [q.seedTactics, { names: TACTIC_NAMES }],
    [q.createSelf, self],
    [
      q.loadRivals,
      { rivals: [{ ...rival, respect: 0.8, trust: 0.8, mate: false, grudge: 0, wins: 0, losses: 0 }] },
    ],
  ])
  const mind = { id: self.id, handle, run: 13, social: { heat: 1, team: [self.id], fresh: null } }
  t.after(() => freeMind(engine, mind))
  return mind
}

const choose = async (mind, near = []) =>
  intentFrom(await readTurn(engine, mind, at.station, near), { ...self, risk: 0.2 }, at, new Set(), mind)

test('a warning uses the actual belief and its teller, and captions survive as plain data', async (t) => {
  const mind = await rider(t)
  assert.equal(await choose(mind), null)
  await engine.call(mind.handle, q.listen, { facts: [ice], from: rival.id, trust: 0.8, t: 1, run: 13 })
  const it = await choose(mind)
  assert.equal(it.reason, 'hazard')
  const [proof] = read(
    mind.handle,
    `MATCH (t:Tactic {name:'settle'}),(b:Belief)-[:HEARD_FROM]->(r:Rival)
    RETURN t.name AS tactic,b.key AS key,r.id AS teller`,
  )
  assert.deepEqual(it.because, [
    { label: 'Tactic', key: proof.tactic, rel: '' },
    { label: 'Belief', key: proof.key, rel: '' },
    { label: 'Rival', key: proof.teller, rel: 'HEARD_FROM' },
  ])
  assert.ok(Object.isFrozen(it.because[0]))
  const heat = { clock: 3 }
  const avoid = recordReason(heat, self, it, at)
  assert.equal(avoid.kind, 'avoid')
  assert.equal(avoid.text, 'Avoiding ice Ilse warned me about')
  assert.equal(avoid.text, reasonText(JSON.parse(JSON.stringify(avoid.path))))
  assert.equal(avoid.station, 50)
  assert.equal(recordReason(heat, self, it, at), null)
  heat.clock = 4.9
  recordReason(heat, self, null, at)
  assert.equal(recordReason(heat, self, it, at), null)
  heat.clock = 5
  recordReason(heat, self, null, at)
  assert.ok(recordReason(heat, self, it, at))
  assert.deepEqual(
    heat.reasons.map((r) => r.t),
    [3, 5],
  )
})

test('a grudge cites the most recent witnessed shove, and following cites just the feeling', async (t) => {
  const mind = await rider(t)
  const follow = await choose(mind, [{ id: rival.id, along: 9, across: 0, tow: true }])
  assert.equal(reasonKind(follow.because), 'follow')
  assert.equal(reasonText(follow.because), 'Following Ilse’s line')
  const seen = [1, 2, 3].map((seq) => ({
    kind: 'shove',
    rider: rival.id,
    other: mind.id,
    seq,
    d: 500,
    t: seq,
  }))
  await engine.call(mind.handle, q.witness, { seen })
  await reactToSeen(engine, mind, seen)
  const block = await choose(mind, [{ id: rival.id, along: -5, across: 0.5, closing: 0 }])
  assert.equal(block.tactic, 'block')
  const [cause] = read(
    mind.handle,
    `MATCH (:Self)-[:FEELS]->(r:Rival)-[:BECAUSE]->(c:Cause)
    RETURN r.id AS id,c.heat AS heat,c.seq AS seq ORDER BY seq DESC LIMIT 1`,
  )
  assert.deepEqual(block.because.slice(1), [
    { label: 'Rival', key: cause.id, rel: 'FEELS' },
    { label: 'Cause', key: cause.heat + ':' + cause.seq, rel: 'BECAUSE' },
  ])
  assert.equal(reasonText(block.because), 'Holding the line against Ilse after that shove')
  const heat = { clock: 0 }
  for (let i = 0; i < 100; i++) {
    heat.clock = i
    for (const r of cast.slice(0, 7)) recordReason(heat, r, i % 2 ? follow : block, at)
  }
  assert.equal(heat.reasons.length, 350)
  assert.ok(Buffer.byteLength(JSON.stringify(heat.reasons)) < 200000)
})

test('a surprise needs a new belief, a revision and its own fall event', async (t) => {
  const mind = await rider(t)
  const heat = { clock: 10 }
  const hit = { ...ice, event: 2, t: 10 }
  const seen = [{ seq: 2, kind: 'fall', rider: mind.id, other: null, d: 500, t: 10 }]
  await engine.call(mind.handle, q.witness, { seen })
  assert.equal(await recordSurprise(engine, mind, heat, self, hit), null)
  assert.ok(await crashed(engine, mind, hit))
  const why = await recordSurprise(engine, mind, heat, self, hit)
  assert.equal(why.kind, 'surprise')
  assert.equal(why.text, 'I didn’t know about ice here')
  assert.deepEqual(
    why.path.map((s) => s.rel),
    ['', 'WAS', 'BECAUSE'],
  )
  const learned = await choose(mind)
  assert.equal(reasonKind(learned.because), 'learned')
  assert.equal(learned.because.at(-1).key, why.path[1].key)
  const second = { ...hit, event: 3, t: 13 }
  assert.equal(await crashed(engine, mind, second), false)
  assert.equal(await recordSurprise(engine, mind, heat, self, second), null)
  const median = assertBudget(
    surprise.name,
    () => rows(mind.handle, surprise, { key: ice.key, t: 10, event: 2, rider: mind.id }),
    surprise.budgetMs,
    { samples: 12, warmup: 3 },
  )
  t.diagnostic(`${surprise.name} median ${median.toFixed(3)} ms`)
})

test('legacy intents omit because, and paths reject unknown relationships, markup and extra data', () => {
  const it = intent({ tactic: 'recover', reason: 'recover', expiry: 2 })
  assert.equal('because' in it, false)
  const step = { label: 'Tactic', key: 'recover', rel: '' }
  assert.equal(validPath([step]), true)
  for (const path of [
    undefined,
    null,
    [],
    [null],
    [step, step, step, step, step],
    [{ ...step, key: '<b>recover</b>' }],
    [{ ...step, raw: 42 }],
    [{ ...step, rel: 'FAKE' }],
  ]) {
    assert.equal(validPath(path), false)
    assert.equal(reasonText(path), '')
    if (path) assert.throws(() => intent({ ...it, because: path }), /reason path/)
  }
})

// One real patch on Rising Wolf. Keep the same seed and let the rider
// either take a warning or discover it in a balance fall.
test('live decisions explain a tip at adoption and a surprise at the time of the fall', async (t) => {
  const course = makeCourse(grid, 'rising-wolf')
  const lattice = courseLattice(course)
  const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/rising-wolf.json', import.meta.url)))
  const persona = { ...self, risk: 0.2, skill: 0 }
  for (const scenario of ['warned', 'late', 'unwarned']) {
    const warned = scenario !== 'unwarned'
    const heat = new Heat(
      course,
      [
        { ...persona, persona, drive: minded(persona, lines) },
        { ...rival, persona: rival, drive() {} },
      ],
      { rules: '2', seed: 8 },
    )
    const [actor, other] = heat.riders
    actor.race.phase = other.race.phase = 'ski'
    heat.clock = 10
    const field = await openMinds(engine, heat, { lines, lattice, map: false, budgetMs: Infinity })
    t.after(() => field.close())
    const [{ mind }] = field.minds()
    const { snow: known } = await inspectMind(engine, mind, actor.race.d, heat.clock)
    assert.ok(known.some((row) => row.kind === 'ice'))
    const trees = treeCells(lattice)
    const spot = lattice.cells.find(
      (c) =>
        c.line === -1 &&
        c.ice > 0.3 &&
        c.station > 10 &&
        !known.some(
          (b) =>
            ['ice', 'well'].includes(b.kind) &&
            Math.abs(b.lane - c.lane) <= 1 &&
            b.station >= c.station &&
            b.station < c.station + 4,
        ) &&
        [0, 1, 2, 3].every((k) =>
          [-1, 0, 1].every((diff) => !trees.has(c.station + k + ':' + (c.lane + diff))),
        ),
    )
    assert.ok(spot)
    Object.assign(actor.race, { d: spot.d, x: spot.x, speed: 16, elapsed: 10 })
    if (warned) {
      const patch = { ...ice, station: spot.station, lane: spot.lane, key: 'ice@' + spot.key, spot: spot.key }
      await engine.call(mind.handle, q.listen, {
        facts: [patch],
        from: rival.id,
        trust: 0.8,
        t: 1,
        run: mind.run,
      })
    } else assert.ok(actor.race.fall('balance'))
    for (let i = 0; i < 2; i++) {
      field.frame()
      await field.settle()
      heat.clock += scenario === 'late' ? 10 : 0.21
      heat.ticks += LAG
      field.due(actor, heat)
    }
    assert.equal(field.stats.errors, 0)
    if (scenario === 'late') {
      assert.ok(heat.intents[0].expiry <= heat.intents[0].t)
      assert.equal(heat.reasons?.length ?? 0, 0)
      await field.close()
      continue
    }
    assert.equal(heat.reasons.length, 1)
    const [reason] = heat.reasons
    t.diagnostic(JSON.stringify(reason))
    assert.equal(reason.kind, warned ? 'avoid' : 'surprise')
    assert.equal(reason.station, spot.station)
    assert.equal(reason.lane, spot.lane)
    assert.equal(reason.text, reasonText(reason.path))
    if (warned) {
      assert.equal(reason.t, heat.intents[0].t)
      assert.deepEqual(reason.path, heat.intents[0].because)
    } else assert.equal(reason.t, heat.events[0].t)
    await field.close()
  }
})
