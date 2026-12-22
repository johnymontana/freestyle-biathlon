import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { loadEngine, isWasmTrap, rows } from '../scripts/relate/engine.mjs'
import { makeCourse } from '../src/geo.js'
import { cast } from '../src/rivals/personas.js'
import { courseLattice } from '../src/relate/lattice.js'
import { circuitFeelings, reactToSeen } from '../src/relate/feelings.js'
import { beliefHistory } from '../src/relate/history.js'
import { learn, rank } from '../src/relate/learn.js'
import { createMind, freeMind, observe, profileOf, readTurn } from '../src/relate/mind.js'
import { saveMind, restoreMind, seedFacts } from '../src/relate/mind-memory.js'
import { MIND_BYTES, MIND_VERSION, validMind } from '../src/relate/mind-record.js'
import { episodeSchema, loadEpisodes } from '../src/relate/statements/episodes.js'
import { revisions as inspectRevisions } from '../src/relate/statements/inspect.js'
import { learningSchema } from '../src/relate/statements/learn.js'
import { allEdges, allNodes } from '../src/relate/statements/shortcut.js'
import { unpackMind } from '../src/relate/rows.js'
import { openSeeded } from '../src/relate/seed.js'
import {
  schema,
  createSelf,
  loadRivals,
  seedTactics,
  witness,
  publishClaims,
} from '../src/relate/statements/mind.js'
import * as memory from '../src/relate/statements/mind-memory.js'
import { count, read } from './count.js'
import { grid } from './grid.js'

globalThis.__RELATE__ = false
const { createEngine } = await import('../src/relate/engine.js')
const engine = createEngine({ ...(await loadEngine()), isWasmTrap, timeoutMs: 0 })
const course = makeCourse(grid, 'logan-pass')
const lattice = courseLattice(course)
const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/logan-pass.json', import.meta.url)))
const persona = cast[0]
const run = course.run
const rival = { id: 'player', name: 'You' }
const duel = { context: 'ski/front/close/wild', target: rival.id, d: 21, x: -1 }
const at = { kind: 'ice', spot: 'r' + run + ':s2:l4', station: 2, lane: 4 }
const key = 'ice@' + at.spot
const episode = {
  seq: 5,
  heat: 21,
  action: 'jump',
  tactic: 'send',
  kind: 'land',
  station: 5,
  outcome: 1,
  v: [0, 1, 0, 0.5, 0, 1, 0, 0],
}

async function open(t, options = {}) {
  const social = circuitFeelings().seed(persona, [rival])
  const mind = await createMind(engine, persona, {
    lines,
    lattice,
    seed: 42,
    scouting: 0,
    rivals: social.rivals,
    social,
    episodes: [],
    ...options,
  })
  t.after(() => freeMind(engine, mind))
  return mind
}

test('three witnessed shoves, scars, learned payoffs and belief chains reach a fresh rider graph', async (t) => {
  const mind = await open(t)
  const seen = [1, 2, 3].map((seq) => ({
    seq,
    kind: 'shove',
    rider: rival.id,
    other: persona.id,
    d: 21,
    t: seq,
  }))
  await engine.call(mind.handle, witness, { seen })
  await reactToSeen(engine, mind, seen)
  for (const hit of seen)
    await learn(engine, mind, {
      ...duel,
      key: [duel.context, 'shove', duel.target].join('|'),
      tactic: 'shove',
      scars: [{ d: hit.d, x: -1 }],
      gain: -1,
    })
  await observe(engine, mind, { ...at, conf: 0.6, t: 1, source: 'told', rival: rival.id })
  await observe(engine, mind, { ...at, conf: 1, t: 2, source: 'saw' })
  await engine.call(mind.handle, loadEpisodes, { episodes: [episode] })
  const original = await beliefHistory(engine, mind, key)
  const record = JSON.parse(JSON.stringify(await saveMind(engine, mind)))
  assert.ok(validMind(record, mind.id))
  assert.equal(record.scars.length, 3)
  assert.equal(record.feelings[0].grudge, 0.3 + 0.3 + 0.3)
  await freeMind(engine, mind)
  const restored = await open(t, { map: true })
  assert.ok(await restoreMind(engine, restored, record))
  const turn = await readTurn(engine, restored, 2, [rival])
  assert.equal(turn.near[0].grudge, record.feelings[0].grudge)
  const [shove] = (await rank(engine, restored, duel)).rows
  assert.deepEqual(shove, { n: 2.7, expected: -1, tactic: 'shove', scars: 3, past: true })
  assert.deepEqual(await beliefHistory(engine, restored, key), original)
  assert.equal(restored.revisionSeq, 2)
  assert.deepEqual(restored.episodes, [episode])
  assert.equal(restored.episodeSeq, 5)
  assert.equal(count(restored.handle, 'MATCH (e:Episode) RETURN count(e)'), 1)
  assert.equal(count(restored.handle, 'MATCH (s:Seen) RETURN count(s)'), 0)
  assert.equal(count(restored.handle, 'MATCH ()-[n:NEAR]->() RETURN count(n)'), 0)
  const again = await saveMind(engine, restored)
  assert.equal(again.beliefs[0].conf, (record.beliefs[0].conf * 2) / 3)
  assert.ok(again.feelings[0].grudge < record.feelings[0].grudge)
})

test('other courses age knowledge without exposing it and fading never becomes a public disproof', async (t) => {
  const first = await open(t)
  await observe(engine, first, { ...at, source: 'saw', t: 1, conf: 0.4 })
  const saved = await saveMind(engine, first)
  const away = await open(t)
  away.course = 'rising-wolf'
  away.run = run + 1
  assert.ok(await restoreMind(engine, away, saved))
  assert.deepEqual(await engine.call(away.handle, memory.beliefs), [])
  const back = await open(t)
  assert.ok(await restoreMind(engine, back, await saveMind(engine, away)))
  const [remembered] = await engine.call(back.handle, memory.beliefs)
  assert.equal(remembered.conf, (((0.4 * 2) / 3) * 2) / 3)
  const claims = await engine.call(back.handle, publishClaims, { run, lanes: 9, shortcuts: [] })
  assert.ok(!claims.some((c) => c.key === key))
})

const empty = {
  rider: persona.id,
  version: MIND_VERSION,
  heat: 1,
  feelings: [],
  payoffs: [],
  beliefs: [],
  scars: [],
  habits: [],
  revisions: [],
  episodes: [],
}
test('a late Circuit entrant keeps a saved rivalry through five quiet heats', async (t) => {
  const event = {}
  circuitFeelings(event).finish([])
  const tie = { id: rival.id, respect: 0.8, grudge: 0.9, wins: 2, losses: 1, quiet: 0 }
  let record = { ...empty, feelings: [tie] }
  for (let quiet = 0; quiet < 5; quiet++) {
    const field = circuitFeelings(event)
    const social = field.seed(persona, [rival])
    assert.equal(social.heat, quiet + 2)
    const mind = await open(t, { social, rivals: social.rivals, memory: record })
    const [row] = await engine.call(mind.handle, memory.feelings)
    assert.ok(Math.abs(row.grudge - 0.9 * (1 - quiet / 5)) < 1e-9)
    assert.ok(Math.abs(row.respect - (0.8 - 0.3 * (quiet / 5))) < 1e-9)
    assert.equal(row.wins, 2)
    assert.equal(row.losses, 1)
    field.finish([mind])
    record = await saveMind(engine, mind)
    await freeMind(engine, mind)
  }
  assert.deepEqual(record.feelings, [])
})

test('Circuit causes take precedence once per feeling and stay expired after missed heats', async (t) => {
  const event = {}
  const passer = { id: 'passer', name: 'Passer' }
  const roster = [rival, passer]
  const ties = [
    { id: rival.id, respect: 0.8, grudge: 0, wins: 2, losses: 1, quiet: 0 },
    { id: passer.id, respect: 0.5, grudge: 0.9, wins: 1, losses: 2, quiet: 0 },
  ]
  const first = circuitFeelings(event)
  const social = first.seed(persona, roster)
  const mind = await open(t, { social, rivals: social.rivals, memory: { ...empty, feelings: ties } })
  const seen = [
    { seq: 1, kind: 'shove', rider: rival.id, other: persona.id, d: 21, t: 1 },
    { seq: 2, kind: 'overtake', rider: passer.id, other: persona.id, d: 22, t: 2 },
  ]
  await engine.call(mind.handle, witness, { seen })
  await reactToSeen(engine, mind, seen)
  first.finish([mind])
  const record = await saveMind(engine, mind)
  await freeMind(engine, mind)

  const second = circuitFeelings(event)
  const next = second.seed(persona, roster)
  const seeded = await open(t, { social: next, rivals: next.rivals, memory: record })
  const restored = await open(t, { social: next, rivals: next.rivals })
  assert.ok(await restoreMind(engine, restored, record))
  for (const rider of [seeded, restored]) {
    const [pass, hit] = await engine.call(rider.handle, memory.feelings)
    assert.equal(hit.grudge, 0.3 * 0.8)
    assert.equal(hit.respect, 0.8)
    assert.equal(hit.wins, 2)
    assert.equal(pass.respect, 0.5 + 0.04 * 0.8)
    assert.equal(pass.grudge, 0.9)
    assert.equal(pass.losses, 2)
    assert.equal(count(rider.handle, 'MATCH (c:Cause) RETURN count(c)'), 2)
  }
  second.finish([seeded])
  const quiet = await saveMind(engine, seeded)
  assert.deepEqual(
    quiet.feelings.map((r) => r.quiet),
    [1, 1],
  )
  for (let i = 0; i < 3; i++) circuitFeelings(event).finish([])
  const back = circuitFeelings(event).seed(persona, roster)
  const returned = await open(t, { social: back, rivals: back.rivals, memory: quiet })
  const [pass, hit] = await engine.call(returned.handle, memory.feelings)
  assert.equal(hit.grudge, 0)
  assert.equal(pass.respect, 0.5)
  assert.equal(count(returned.handle, 'MATCH (c:Cause) RETURN count(c)'), 0)
})

test('a missing, incompatible or malformed mind cannot issue a single write', async (t) => {
  const mind = await open(t)
  const warnings = t.mock.method(console, 'warn', () => {})
  assert.equal(await restoreMind({}, mind, null), false)
  assert.equal(warnings.mock.callCount(), 0)
  for (const change of [
    { rider: 'other' },
    { version: 0 },
    { steps: [] },
    { heat: NaN },
    { episodes: [{ ...episode, v: [0] }] },
    { episodes: [{ ...episode, private: true }] },
    { habits: [{ kind: 'tendency' }] },
    { payoffs: [{ key: 'a|shove|b', n: -1, mean: 1, heat: 1 }] },
    { scars: Array(2400).fill({ run, course: course.id, tactic: 'shove', heat: 1, d: 2, x: 1 }) },
    {
      revisions: [{ seq: 1, belief: key, from: 0, conf: 1, source: 'saw', cause: 'saw', rival: null, t: 1 }],
    },
  ])
    assert.equal(await restoreMind({}, mind, { ...empty, ...change }), false)
  assert.ok(warnings.mock.callCount() > 0)
})

// Isolate incremental restoration from the much larger cost of generating a piste.
// Use the same indexes, persona, opposing riders and tactic as a full rider graph.
async function fresh(rivals = [rival]) {
  const defaults = { respect: 0.5, grudge: 0, trust: 0.5, mate: false, wins: 0, losses: 0 }
  const handle = await openSeeded(engine, [
    ...[...schema, ...learningSchema, ...episodeSchema].map((q) => [q]),
    [createSelf, persona],
    [loadRivals, { rivals: rivals.map((r) => ({ ...r, ...defaults })) }],
    [seedTactics, { names: ['shove'] }],
  ])
  return { handle, id: persona.id, run, course: course.id }
}

test('50 settled heats stay under 150 KB, dropping the oldest payoffs and scars first', async (t) => {
  let record
  let max = 0
  for (let heat = 1; heat <= 50; heat++) {
    const mind = await fresh()
    try {
      mind.run = heat
      mind.course = 'test-' + heat
      if (record) assert.ok(await restoreMind(engine, mind, record))
      const context = 'contest-' + heat
      const scars = Array.from({ length: 60 }, (_, d) => ({ x: d / 10, d }))
      await learn(engine, mind, {
        ...duel,
        context,
        key: [context, 'shove', duel.target].join('|'),
        tactic: 'shove',
        scars,
        gain: 1,
      })
      record = await saveMind(engine, mind)
      assert.equal(record.heat, heat)
      const bytes = Buffer.byteLength(JSON.stringify(record))
      assert.ok(bytes <= MIND_BYTES)
      max = Math.max(max, bytes)
    } finally {
      await freeMind(engine, mind)
    }
  }
  assert.equal(record.scars.at(-1).heat, 50)
  assert.equal(record.payoffs.at(-1).heat, 50)
  assert.ok(record.scars[0].heat > 1)
  assert.ok(record.payoffs[0].heat > 1)
  t.diagnostic('Largest rider record ' + max + ' bytes')
})

const many = (n, fn) => Array.from({ length: n }, (_, i) => fn(i))
const spot = (i) => 'r' + run + ':s' + i + ':l4'
const belief = (i) => ({
  kind: 'ice',
  key: 'ice@' + spot(i),
  spot: spot(i),
  station: i,
  lane: 4,
  run,
  conf: 0.5,
  source: 'saw',
  doubt: false,
  teller: null,
})
const revision = (i) => ({
  belief: belief(i).key,
  seq: i + 1,
  conf: 0.5,
  from: 0.2,
  source: 'told',
  cause: 'told',
  t: i,
  rival: rival.id,
})
const scar = (i) => ({ run, d: i, x: -1, heat: 1, tactic: 'shove' })
const payoff = (i) => ({
  key: 'c' + i + '|shove|player',
  context: 'c' + i,
  target: rival.id,
  tactic: 'shove',
  n: 3,
  mean: -1,
})

test('restoring an interleaved history keeps one chain per belief and names absent tellers', async (t) => {
  const mind = await fresh()
  t.after(() => freeMind(engine, mind))
  const other = belief(3).key
  const record = {
    ...empty,
    beliefs: [key, other].map((key) => ({
      key,
      conf: 1,
      source: 'told',
      course: course.id,
      doubt: false,
      teller: rival.id,
    })),
    revisions: many(9, (i) => ({
      ...revision(i),
      belief: i === 3 ? other : key,
      rival: i === 1 ? 'rider-05' : rival.id,
    })),
  }
  assert.ok(await restoreMind(engine, mind, record))
  const heads = () => count(mind.handle, 'MATCH (:Belief)-[:WAS]->(v:Revision) RETURN count(v)')
  const links = () => count(mind.handle, 'MATCH (:Revision)-[:BEFORE]->(v:Revision) RETURN count(v)')
  assert.equal(heads(), 2)
  assert.equal(links(), 7)
  assert.equal((await beliefHistory(engine, mind, key))[1].rival, 'rider-05')
  assert.equal((await engine.call(mind.handle, inspectRevisions))[1].teller, 'rider-05')
  await observe(engine, mind, { ...at, source: 'told', conf: 0, t: 3, rival: rival.id })
  assert.equal(heads(), 2)
  assert.equal(links(), 7)
  const seqs = async (id) => (await beliefHistory(engine, mind, id)).map((v) => v.seq)
  assert.deepEqual(await seqs(key), [2, 3, 5, 6, 7, 8, 9, 10])
  assert.deepEqual(await seqs(other), [4])
  const saved = await saveMind(engine, mind)
  assert.equal(saved.revisions[0].rival, 'rider-05')
  assert.equal(saved.revisions.length, 9)

  // Only the original teller returns. A durable id can become a link again
  // without inventing absent rivals or reviving last heat's shared claims.
  const next = await fresh([{ id: 'rider-05', name: 'Returning teller' }])
  t.after(() => freeMind(engine, next))
  const copy = unpackMind({ rider: saved.rider, version: saved.version, rows: JSON.stringify(saved) })
  assert.ok(await restoreMind(engine, next, copy))
  assert.deepEqual(await beliefHistory(engine, next, key), await beliefHistory(engine, mind, key))
  assert.equal(count(next.handle, 'MATCH (r:Rival) RETURN count(r)'), 1)
  assert.equal(count(next.handle, 'MATCH (:Revision)-[:BECAUSE]->(r:Rival) RETURN count(r)'), 1)
  assert.equal(count(next.handle, 'MATCH ()-[e:HEARD_FROM]->() RETURN count(e)'), 0)
  assert.deepEqual((await saveMind(engine, next)).revisions, saved.revisions)
})

test('single revisions and payoffs retain absent targets and relink returning riders', async (t) => {
  const ids = [rival.id, 'rider-05', null]
  const record = {
    ...empty,
    beliefs: many(4, (i) => ({
      key: belief(i).key,
      conf: 0.5,
      source: 'saw',
      course: course.id,
      doubt: false,
      teller: null,
    })),
    revisions: ids.map((id, i) => ({ ...revision(i), rival: id })),
    payoffs: ids.map((id) => ({ key: 'duel|shove|' + (id ?? ''), n: 3, mean: -1, heat: 1 })),
  }
  let saved = record
  for (const id of [rival.id, 'rider-05']) {
    const mind = await fresh([{ id, name: id }])
    t.after(() => freeMind(engine, mind))
    assert.ok(await restoreMind(engine, mind, saved))
    const nodes = await engine.call(mind.handle, allNodes)
    const edges = await engine.call(mind.handle, allEdges)
    assert.equal(nodes.filter((n) => n.labels.includes('Context')).length, 1)
    assert.equal(edges.filter((e) => e.kind === 'WAS').length, 3)
    const props = (id) => nodes.find((n) => n.id === id).props
    const causes = edges.filter((e) => e.kind === 'BECAUSE')
    assert.deepEqual(
      causes.map((e) => [props(e.src).rival, props(e.dst).id]),
      [[id, id]],
    )
    assert.equal(edges.filter((e) => e.kind === 'AGAINST').length, 1)
    assert.equal((await rank(engine, mind, { ...duel, context: 'duel', target: id })).rows.length, 1)
    saved = await saveMind(engine, mind)
    assert.deepEqual(saved.revisions, record.revisions)
    assert.deepEqual(saved.payoffs.map((p) => p.key).sort(), record.payoffs.map((p) => p.key).sort())
  }
})

const factor = Number(process.env.RELATE_BUDGET_FACTOR ?? 6)

test('seed and standalone load statements accept 500 rows in one call within budget', async (t) => {
  const rivals = many(500, (i) => ({ id: i ? 'r' + i : 'player', name: 'Rival' }))
  const mind = await fresh(rivals)
  t.after(() => freeMind(engine, mind))
  const samples = new Map()
  function timed(q, params) {
    const start = performance.now()
    const result = rows(mind.handle, q, params)
    if (!samples.has(q)) samples.set(q, [])
    samples.get(q).push(performance.now() - start)
    return result
  }
  const cases = [
    [
      memory.loadFeelings,
      memory.feelings,
      rivals.map(({ id }) => ({ id, wins: 0, losses: 0, grudge: 0.4, respect: 0.5 })),
    ],
    [memory.loadPayoffs, memory.payoffs, many(500, payoff)],
    [memory.loadScars, memory.scars, many(500, scar)],
    [memory.loadBeliefs, memory.beliefs, many(500, belief)],
    [memory.loadRevisions, memory.revisions, many(500, revision)],
  ]
  const scouted = many(500, (i) => ({ ...belief(i), source: 'scouted', conf: 0.2, t: 0 }))
  const saved = many(500, (i) => ({ ...belief(i), change: revision(i) }))
  const seed = seedFacts(scouted, saved)
  assert.equal(seed.length, 1)
  assert.equal(seed[0][0], memory.seedBeliefs)
  assert.equal(seed[0][1].rows.length, 500)
  for (let trial = 0; trial < 3; trial++) {
    // The production seed starts with no spots. Roll back before exercising
    // the standalone merge path on the same handle.
    mind.handle.begin()
    try {
      timed(...seed[0])
      assert.equal(count(mind.handle, 'MATCH (:Spot) RETURN count(*)'), 500)
      assert.equal(
        count(
          mind.handle,
          'MATCH (:Belief {t: -1})-[:WAS]->(:Revision)-[:BECAUSE]->(:Rival) RETURN count(*)',
        ),
        500,
      )
    } finally {
      mind.handle.rollback()
    }
    mind.handle.begin()
    try {
      for (const [load, read, items] of cases) {
        timed(load, { rows: items })
        assert.equal(timed(read, { run, heat: 1 }).length, 500)
      }
    } finally {
      mind.handle.rollback()
    }
  }
  for (const [q, ms] of samples) {
    const median = ms.sort((a, b) => a - b)[1]
    t.diagnostic(q.name + ' ' + median.toFixed(1) + ' ms')
    assert.ok(median <= q.budgetMs * factor, q.name + ' median ' + median.toFixed(1) + ' ms')
  }
})

test('loading eight saved minds has a 100 ms desktop budget', async (t) => {
  const record = {
    ...empty,
    feelings: [{ id: 'player', respect: 0.5, grudge: 0.4, wins: 0, losses: 0, quiet: 0 }],
    payoffs: many(12, (i) => ({ key: payoff(i).key, n: 3, mean: -1, heat: 1 })),
    scars: many(6, (i) => ({ ...scar(i), course: course.id })),
    beliefs: many(32, (i) => ({
      key: belief(i).key,
      conf: 0.5,
      doubt: false,
      source: 'saw',
      course: course.id,
      teller: null,
    })),
    revisions: many(20, revision),
    episodes: many(12, (i) => ({ ...episode, seq: i + 1 })),
  }
  const times = []
  let cpuMs = 0
  for (let k = 0; k < 8; k++) {
    const mind = await fresh()
    try {
      const cpu = process.cpuUsage()
      const start = performance.now()
      assert.ok(await restoreMind(engine, mind, record))
      times.push(performance.now() - start)
      const { user, system } = process.cpuUsage(cpu)
      cpuMs += (user + system) / 1000
    } finally {
      await freeMind(engine, mind)
    }
  }
  const total = times.reduce((a, b) => a + b)
  t.diagnostic('Eight incremental restores ' + total.toFixed(1) + ' ms wall, ' + cpuMs.toFixed(1) + ' ms CPU')
  assert.ok(total < 100 * factor, 'Eight incremental restores took ' + total.toFixed(1) + ' ms')
})

test('one belief batch can attach 500 individual changes and keep all their tellers', async (t) => {
  const mind = await fresh()
  t.after(() => freeMind(engine, mind))
  const rows = many(500, (i) => ({ ...belief(i), change: revision(i) }))
  await engine.call(mind.handle, memory.loadBeliefs, { rows })
  const edges = await engine.call(mind.handle, allEdges)
  assert.equal(edges.filter((e) => e.kind === 'WAS').length, 500)
  assert.equal(edges.filter((e) => e.kind === 'BECAUSE').length, 500)
  assert.deepEqual(
    await engine.call(mind.handle, memory.revisions),
    rows.map((r) => r.change),
  )
})

test('loading memory in the seed matches a separate restore including all map prices', async (t) => {
  // Scouting has already priced the good line at both stations. Replace
  // that price at the first while retaining it beside the well at the next.
  const lane = lines.lines[profileOf(persona)].lane
  const beliefs = ['goodLine', 'powder', 'ice', 'well'].map((kind) => {
    const st = kind === 'well' ? 4 : 2
    return {
      key: kind + '@r' + run + ':s' + st + ':l' + lane[st],
      course: course.id,
      conf: 0.2,
      source: 'saw',
      doubt: false,
      teller: null,
    }
  })
  const record = {
    ...empty,
    episodes: [episode],
    beliefs,
    revisions: many(3, (i) => ({ ...revision(i), belief: beliefs[i % 2].key })),
    scars: [{ ...scar(1), course: course.id }],
    payoffs: [{ key: payoff(1).key, n: 3, mean: -1, heat: 1 }],
    feelings: [{ id: rival.id, respect: 0.8, grudge: 0.1, wins: 2, losses: 1, quiet: 1 }],
  }
  const opts = { map: true, scouting: 1, rivals: [{ ...rival, mate: true, trust: 0.8 }] }
  const before = await open(t, opts)
  assert.ok(await restoreMind(engine, before, record))
  const after = await open(t, { ...opts, memory: record })
  // Saved contest results belong to the returning rival. Crew membership
  // and trust come from this heat and never from the old career record.
  const ties = (mind) => read(mind.handle, 'MATCH (:Self)-[f:FEELS]->(:Rival) RETURN properties(f) AS tie')
  assert.deepEqual(ties(after), ties(before))
  assert.deepEqual(ties(after), [
    { tie: { respect: 0.8, grudge: 0.1, wins: 2, losses: 1, mate: true, trust: 0.8 } },
  ])
  assert.deepEqual(await saveMind(engine, after), await saveMind(engine, before))
  assert.equal(after.revisionSeq, 3)
  assert.deepEqual(after.episodes, [episode])
  // Saving omits ordinary scouting and the link to the spot. Compare those
  // too, including the shared spot and the saved correction to the line.
  const facts = (mind) =>
    read(
      mind.handle,
      `MATCH (b:Belief)-[:ABOUT]->(s:Spot)
       RETURN b.key AS key, properties(b) AS belief, properties(s) AS spot ORDER BY key`,
    )
  assert.deepEqual(facts(after), facts(before))
  assert.equal(count(after.handle, 'MATCH (:Revision)-[:BECAUSE]->(:Rival) RETURN count(*)'), 3)
  for (const b of beliefs)
    assert.deepEqual(await beliefHistory(engine, after, b.key), await beliefHistory(engine, before, b.key))
  // Loading the same edges earlier gives them different internal ids, but
  // their order in the lattice and their full costs must stay identical.
  const prices = async (mind) =>
    (await engine.call(mind.handle, allEdges)).filter((e) => e.kind === 'MGLIDE').map((e) => e.props)
  const expected = await prices(before)
  assert.ok(expected.length > 500)
  assert.deepEqual(await prices(after), expected)
})

test('a malformed history rejects the entire seed memory and starts a fresh mind', async (t) => {
  const rejected = {
    ...empty,
    heat: 7,
    episodes: [episode],
    payoffs: [{ key: payoff(1).key, n: 3, mean: -1, heat: 1 }],
    // A revision must refer to a belief from this record.
    revisions: [revision(1)],
  }
  const warnings = t.mock.method(console, 'warn', () => {})
  const baseline = await open(t)
  const fallback = await open(t, { memory: rejected })
  assert.equal(warnings.mock.callCount(), 1)
  assert.deepEqual(fallback.episodes, [])
  assert.deepEqual(await saveMind(engine, fallback), await saveMind(engine, baseline))
})
