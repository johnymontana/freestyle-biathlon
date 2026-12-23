import assert from 'node:assert/strict'
import test from 'node:test'
import { rows } from '../scripts/relate/engine.mjs'
import { randomFrom } from '../src/botany.js'
import { choose, payoffIntent, rank } from '../src/relate/learn.js'
import { freeMind } from '../src/relate/mind.js'
import { decay } from '../src/relate/statements/learn.js'
import { chosenIntent, learnedIntent } from '../src/rivals/learn.js'
import {
  CONTEXTS,
  earn,
  emptyMind,
  engine,
  persona,
  pickFrom,
  randomContest,
  seasonedMind,
} from './payoffs.js'

const ALMOST_ONE = 1 - 2 ** -53
const context = CONTEXTS[0]
const at = { context, target: 'b', d: 500, x: 0 }
const duel = { ...at, rule: 'shove', choices: ['shove', 'settle'] }
const pass = (rule, choices = ['draft', 'slingshot', 'undercut']) => ({ ...at, rule, choices })

// Both rankings of one contest. They must agree on the whole intent.
async function both(mind, contest, { risk = 0.5, roll = 0.5, clock = 10 } = {}) {
  const rider = { ...persona, risk }
  const js = learnedIntent(await rank(engine, mind, contest), rider, roll, clock)
  const chosen = await choose(engine, mind, contest, rider, roll)
  assert.deepEqual(chosenIntent(chosen, clock), js, JSON.stringify({ contest, risk, roll, chosen }))
  return { it: js, chosen }
}

test('the graph and JavaScript choose the same intent in 4,800 random contests', async (t) => {
  const random = randomFrom(20)
  const mix = { cases: 0, intents: 0, watched: 0, shoves: 0, thin: 0, scarred: 0, untried: 0, noRisk: 0 }
  for (const seed of [11, 12, 13, 14]) {
    const { mind, spots, payoffs, scars, past } = await seasonedMind(seed)
    t.diagnostic(JSON.stringify({ seed, payoffs, scars, past }))
    assert.ok(payoffs >= 500 && scars >= 50 && past > 0 && past < payoffs)
    for (let i = 0; i < 1200; i++) {
      const contest = randomContest(random, spots)
      // No risk removes the noise, which leaves the quantised means to tie.
      const risk = random() < 0.25 ? 0 : random()
      const roll = pickFrom(random, [0, ALMOST_ONE, random(), random(), random(), random()])
      const { it, chosen } = await both(mind, contest, { risk, roll, clock: random() * 90 })
      mix.cases++
      mix.intents += !!it
      mix.watched += !!it?.watchCounter
      mix.shoves += contest.rule === 'shove'
      mix.thin += !chosen.ready
      mix.scarred += chosen.scars > 0
      mix.untried += chosen.n === 0
      mix.noRisk += risk === 0
    }
    await freeMind(engine, mind)
  }
  t.diagnostic(JSON.stringify(mix))
  assert.equal(mix.cases, 4800)
  for (const [kind, n] of Object.entries(mix)) assert.ok(n >= 50, `only ${n} ${kind}`)
})

test('the edges of the ranking match, with a row for the rule when it stands', async (t) => {
  const mind = await emptyMind(1)
  t.after(() => freeMind(engine, mind))
  const add = (tactic, gain, more) => earn(mind, { ...at, tactic, gain, ...more })
  const clear = () =>
    rows(mind.handle, { name: 'check.clear', text: 'MATCH (n:Payoff|Scar) DETACH DELETE n' })
  const chosen = async (contest, more) => (await both(mind, contest, more)).chosen

  // Nothing known. The rule stands, and the row says that the evidence was too thin.
  for (const roll of [0, 0.5, ALMOST_ONE])
    for (const contest of [duel, pass('draft'), pass('undercut')]) {
      const { it, chosen } = await both(mind, contest, { risk: 1, roll })
      assert.equal(it, null)
      assert.deepEqual([chosen.tactic, chosen.n, chosen.ready], [contest.rule, 0, false])
    }

  // Rows only for the rule: kept when it pays, replaced by an untried move when it costs.
  add('slingshot', 1)
  assert.deepEqual(
    [(await chosen(pass('slingshot'))).tactic, (await chosen(pass('slingshot'))).ready],
    ['slingshot', true],
  )
  clear()
  add('slingshot', -1)
  assert.equal((await chosen(pass('slingshot'), { roll: 0 })).tactic, 'undercut')
  assert.equal((await chosen(pass('slingshot'), { roll: ALMOST_ONE })).tactic, 'draft')

  // Ties without noise. The first of two equal alternatives wins, but the rule wins its ties: one
  // sample at -0.05 and the prior of 0.05 come to exactly the zero of an untried move.
  assert.equal((await chosen(pass('slingshot'), { risk: 0 })).tactic, 'draft')
  clear()
  add('slingshot', -0.05)
  const tie = await chosen(pass('slingshot'), { risk: 0 })
  assert.deepEqual([tie.tactic, tie.score], ['slingshot', 0])

  // One bad shove is not enough, nor are two small losses. Two bad ones or three samples are, but
  // the veto is provisional. An earlier heat settles it, until its samples decay below 1.5.
  for (const [gains, heats, ready, watched] of [
    [[-3], 0, false],
    [[-0.3, -0.3], 0, false],
    [[-0.5, -0.5], 0, true, true],
    [[-0.3, -0.3, -0.3], 0, true, true],
    [[-0.3, -0.3], 1, true, false],
    [[-3, -3], 2, true, false],
    [[-3, -3], 3, false],
    [[-3], 1, false],
  ]) {
    clear()
    for (const gain of gains) add('shove', gain)
    for (let i = 0; i < heats; i++) rows(mind.handle, decay)
    const { it, chosen } = await both(mind, duel, { risk: 0 })
    assert.equal(chosen.ready, ready, JSON.stringify(gains))
    assert.equal(it?.tactic, ready ? 'settle' : undefined)
    assert.equal(!!it?.watchCounter, !!watched)
  }
  // A record of settling alone never cancels a shove.
  clear()
  for (let i = 0; i < 4; i++) add('settle', 2)
  assert.deepEqual([(await chosen(duel)).tactic, (await chosen(duel)).ready], ['shove', false])

  // A scar charges a move with a record here. A move scarred against another rider has none.
  clear()
  add('slingshot', -0.2)
  earn(mind, { ...at, target: 'c', tactic: 'draft', gain: 0, scars: [{ d: at.d, x: at.x }] })
  const free = await chosen(pass('slingshot', ['draft', 'slingshot']), { risk: 0 })
  assert.deepEqual([free.tactic, free.n, free.scars, free.score], ['draft', 0, 0, 0])
  add('draft', 0)
  const scarred = await chosen(pass('slingshot', ['draft', 'slingshot']), { risk: 0 })
  assert.equal(scarred.tactic, 'slingshot')
  // Exactly 30 m away is out of reach, and so is the same spot on another run.
  const away = { ...pass('slingshot', ['draft', 'slingshot']), d: at.d + 30 }
  assert.equal((await chosen(away, { risk: 0 })).tactic, 'draft')
  assert.equal((await chosen({ ...away, d: at.d + 29.9 }, { risk: 0 })).tactic, 'slingshot')
})

test('no contest, a freed mind and a dropped read all leave the rule alone', async () => {
  const mind = await emptyMind(2)
  assert.equal(await choose(engine, mind, null, persona, 0.5), null)
  for (let i = 0; i < 3; i++) earn(mind, { ...at, tactic: 'shove', gain: -1 })
  const it = await payoffIntent(engine, mind, duel, persona, 0.5, 4)
  assert.deepEqual(it, {
    tactic: 'settle',
    target: 'b',
    lane: null,
    expiry: 4.5,
    reason: 'payoff',
    watchCounter: true,
  })
  const dropped = { call: async () => null }
  assert.equal(await payoffIntent(dropped, mind, duel, persona, 0.5, 4), null)
  await freeMind(engine, mind)
  assert.equal(await payoffIntent(engine, mind, duel, persona, 0.5, 4), null)
})
