// relatedb/relate#2165 affects inline MATCH predicates on row variables.
// Exercise the production MERGEs with fresh and repeated keys, checking the
// endpoints and values rather than just counting returned rows.
import assert from 'node:assert/strict'
import test from 'node:test'
import { loadEngine, rows, run, withDb } from '../scripts/relate/engine.mjs'
import { crews } from '../src/relate/statements/feelings.js'
import * as mind from '../src/relate/statements/mind.js'
import * as paddock from '../src/relate/statements/paddock.js'

const { RelateDb } = await loadEngine()
const facts = Array.from({ length: 500 }, (_, station) => ({
  kind: 'ice',
  key: 'ice@' + station,
  spot: 's' + station,
  run: 13,
  station,
  lane: station % 9,
  t: 1,
  source: 'scouted',
  conf: 0.75,
}))
const ordered = (db, text) => rows(db, { name: 'check', text })

test('row keys in mind MERGEs bind each of 500 beliefs, sightings, tips and crew memberships', () => {
  withDb(new RelateDb(), (db) => {
    for (const s of mind.schema) run(db, s)
    run(db, { name: 'seed', text: 'CREATE (:Self {id: "self"})' })
    const rivals = facts.map(({ station: i }) => ({
      id: String(i),
      name: String(i),
      respect: 0,
      grudge: 0,
      trust: 0.5,
      mate: false,
      crew: 'c' + (i % 7),
    }))
    run(db, mind.loadRivals, { rivals })
    run(db, crews, { crew: 'c0', rivals })
    assert.deepEqual(
      ordered(db, 'MATCH (r:Rival)-[:CREW]->(c:Crew) RETURN r.id AS id, c.id AS crew ORDER BY id'),
      rivals.map(({ id, crew }) => ({ id, crew })).sort((a, b) => (a.id < b.id ? -1 : 1)),
    )
    assert.deepEqual(ordered(db, 'MATCH (c:Crew) RETURN count(c) AS n'), [{ n: 7 }])
    run(db, mind.loadBeliefs, { beliefs: facts.filter(({ station }) => station % 2 === 0) })
    run(db, mind.loadBeliefs, { beliefs: facts.toReversed() })
    const observed = facts.map((f) => ({ ...f, conf: 0.25 }))
    assert.equal(rows(db, mind.sawSnow, { saw: observed }).length, 500)
    assert.equal(
      rows(db, mind.listen, { from: '0', facts: facts.toReversed(), run: 13, trust: 1, t: 3 }).length,
      500,
    )
    assert.deepEqual(
      ordered(
        db,
        'MATCH (b:Belief)-[:ABOUT]->(s:Spot) RETURN b.key AS key, b.conf AS conf, s.key AS spot ORDER BY s.station',
      ),
      facts.map(({ key, spot }) => ({ key, conf: 0.5, spot })),
    )
  })
})

test('row keys in paddock MERGEs reuse the same spots and the correct listener copies', () => {
  withDb(new RelateDb(), (db) => {
    for (const s of paddock.schema) run(db, s)
    const riders = ['a', 'b', 'c'].map((id) => ({ id, name: id, player: false, crew: 'solo' }))
    run(db, paddock.loadRiders, { riders })
    for (const rider of ['a', 'b']) {
      const claims = facts.map((f) => ({
        ...f,
        key: rider + f.key,
        offers: ['c'],
        copy: 'c' + f.key,
        repeats: true,
      }))
      run(db, paddock.loadClaims, { rider, claims, run: 13 })
      run(db, paddock.loadOffers, { claims })
      assert.equal(rows(db, paddock.delivered, { to: 'c', facts: claims.toReversed() }).length, 500)
    }
    assert.deepEqual(ordered(db, 'MATCH (s:Spot) RETURN count(s) AS n'), [{ n: 500 }])
    assert.deepEqual(
      ordered(
        db,
        'MATCH (c:Claim)-[:HEARD_FROM]->(a:Claim) RETURN c.key AS copy, a.key AS origin ORDER BY c.station',
      ),
      facts.map(({ key }) => ({ copy: 'c' + key, origin: 'b' + key })),
    )
  })
})
