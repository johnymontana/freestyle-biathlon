import assert from 'node:assert/strict'
import test from 'node:test'
import { assertBudget, rows } from '../scripts/relate/engine.mjs'
import { mindEngine } from '../scripts/relate/minds-runner.mjs'
import { cast } from '../src/rivals/personas.js'
import { TACTIC_NAMES } from '../src/rivals/intent.js'
import { freeMind, observe } from '../src/relate/mind.js'
import { learn } from '../src/relate/learn.js'
import { openSeeded } from '../src/relate/seed.js'
import { reactToSeen } from '../src/relate/feelings.js'
import { readDossier, dossierText } from '../src/relate/dossier.js'
import { ask, openPaddock, publishTo, linkPaddock, closePaddock } from '../src/relate/paddock.js'
import { dossier } from '../src/relate/statements/dossier.js'
import { learningSchema } from '../src/relate/statements/learn.js'
import { loadEpisodes, episodeSchema } from '../src/relate/statements/episodes.js'
import * as q from '../src/relate/statements/mind.js'

const engine = await mindEngine()
const [self, rival, scout] = cast
const patch = { kind: 'ice', spot: 'r13:s50:l4', station: 50, lane: 4, conf: 0.9, t: 2 }

test('a quiet rider gets three facts, a full dossier traces each line to a graph row', async (t) => {
  const handle = await openSeeded(engine, [
    ...[...q.schema, ...learningSchema, ...episodeSchema].map((s) => [s]),
    [q.createSelf, self],
    [q.seedTactics, { names: TACTIC_NAMES }],
    [
      q.loadRivals,
      { rivals: [{ ...rival, grudge: 0, trust: 0.5, mate: false, respect: 0.5, wins: 0, losses: 0 }] },
    ],
    [q.loadSteps, { steps: [{ i: 1, station: 1, lane: 4, action: 'ride' }] }],
  ])
  const mind = { handle, id: self.id, run: 13, social: { team: [self.id], heat: 2, fresh: null } }
  t.after(() => freeMind(engine, mind))
  const [startFacts] = await engine.call(handle, dossier, { run: 13 })
  const quiet = await readDossier(engine, mind)
  assert.deepEqual(
    quiet.map((l) => [l.kind, l.row]),
    [
      ['hazards', 0],
      ['steps', 1],
      ['skill', self.skill],
    ],
  )
  const seen = [{ seq: 1, rider: rival.id, other: self.id, t: 2, d: 12, kind: 'shove' }]
  await engine.call(handle, q.witness, { seen })
  await reactToSeen(engine, mind, seen)
  await observe(engine, mind, { ...patch, source: 'told', rival: rival.id })
  const tactic = 'draft'
  for (const gain of [1, 2])
    await learn(engine, mind, {
      key: 'duel|draft|' + rival.id,
      context: 'duel',
      tactic,
      target: rival.id,
      gain,
      scars: [{ d: 50 * gain, x: 2 }],
    })
  const episodes = Array.from({ length: 500 }, (_, i) => ({
    seq: i + 1,
    heat: i,
    kind: 'land',
    station: 5,
    action: 'jump',
    tactic: 'send',
    outcome: 1,
    v: [0.5, 0, 0, 1, 0, 0, 1, 0.5],
  }))
  await engine.transaction(handle, (tx) => tx.call(loadEpisodes, { episodes }))
  const [facts] = await engine.call(handle, dossier, { run: 13 })
  assert.deepEqual(facts.grudge, { id: rival.id, heat: 2, seq: 1, victim: self.id })
  assert.deepEqual(facts.scar, { tactic, d: 100 })
  assert.deepEqual(facts.tactic, { n: 2, mean: 1.5, tactic })
  assert.deepEqual(facts.habit, { action: 'jump', n: 500 })
  assert.equal(facts.change.key, 'ice@' + patch.spot)
  assert.equal(facts.change.conf, 0.9)
  const privateLines = await readDossier(engine, mind)
  assert.equal(privateLines.length, 5)
  for (const [snapshot, lines] of [
    [startFacts, quiet],
    [facts, privateLines],
  ])
    for (const { kind, text, row } of lines) {
      assert.equal(text, dossierText(kind, row))
      assert.deepEqual(row, snapshot[kind])
    }
  assertBudget(dossier.name, () => rows(handle, dossier, { run: 13 }), dossier.budgetMs, {
    samples: 7,
    warmup: 2,
  })

  const paddock = await openPaddock(engine, [self, rival, scout])
  t.after(() => closePaddock(engine, paddock))
  for (const [giver, from] of [
    [scout, null],
    [rival, scout],
    [self, rival],
  ]) {
    const claims = [{ ...patch, source: from ? 'told' : 'saw', from: from?.id }]
    assert.ok(await publishTo(engine, paddock, { id: giver.id, run: 13 }, { claims }))
  }
  await linkPaddock(engine, paddock)
  const start = performance.now()
  const lines = await readDossier(engine, mind, paddock)
  const ms = performance.now() - start
  t.diagnostic('Dossier with public tip chain ' + ms.toFixed(2) + ' ms')
  assert.ok(ms < 50 * Number(process.env.RELATE_BUDGET_FACTOR ?? 6))
  assert.equal(lines.length, 5)
  const tip = lines.find((l) => l.kind === 'tip')
  const [trade] = await ask(engine, paddock, 'tradedTip', { id: self.id })
  assert.deepEqual(tip.row, { ...trade, chain: [self.id, rival.id, scout.id] })
  assert.equal(
    tip.text,
    'Word of ice at 500 m went from ' + scout.short + ' to ' + rival.short + ' to ' + self.short + '.',
  )
  await freeMind(engine, mind)
  assert.equal(await readDossier(engine, mind, paddock), null)
})
