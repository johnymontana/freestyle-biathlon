import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { baselineKey, comparisonArms, seedList } from '../scripts/relate/comparison-plan.mjs'
import { PLAN as EXPERIMENT } from '../scripts/relate/experiment-plan.mjs'
import { LEDGER, PLAN } from '../scripts/relate/measure-plan.mjs'

test('comparison ranges and explicit lists preserve their declared order without duplicate seeds', () => {
  assert.deepEqual(
    seedList({}),
    Array.from({ length: 100 }, (_, i) => i + 1),
  )
  assert.deepEqual(seedList({ 'seed-start': '43', seeds: '3' }), [43, 44, 45])
  assert.deepEqual(seedList({ 'seed-list': '4,2,7' }), [4, 2, 7])
  for (const list of ['4,2,4', '', '1,2,', '3.1', '0', '1,-1', 'NaN'])
    assert.throws(() => seedList({ 'seed-list': list }), /distinct positive/)
  assert.throws(() => seedList({ 'seed-list': '1,2', seeds: '1' }), /cannot be used/)
  assert.throws(() => seedList({ 'seed-start': '4294967295', seeds: '2' }), /32-bit/)
})

test('each paired comparison removes only its named decision and keeps its own learning session', () => {
  const plan = { ablate: 'map,payoffs,what-if,learning', learning: 'on', map: 'on' }
  const arms = comparisonArms(plan)
  const base = { map: true, learning: {} }
  assert.deepEqual(arms, {
    mind: base,
    map: { ...base, routes: false },
    payoffs: { ...base, payoffs: false },
    'what-if': { ...base, trials: false },
    learning: { ...base, learning: null },
  })
  assert.equal(new Set(Object.values(arms).map((arm) => arm.learning)).size, 5)
  assert.throws(() => comparisonArms({ ...plan, learning: 'off' }), /requires --learning on/)
  for (const ablate of ['map', 'knowledge', 'what-if'])
    assert.throws(() => comparisonArms({ ...plan, ablate, map: 'off' }), /requires --map on/)
  assert.throws(() => comparisonArms({ ...plan, ablate: 'map,map' }), /distinct names/)
  assert.throws(() => comparisonArms({ ...plan, ablate: 'unknown' }), /distinct names/)
})

test('the arms around the candidate change one thing in it, and present gives back the usual mind', () => {
  const plan = { ablate: 'trunks,entry,hazards,payoffs,present', learning: 'off', map: 'on' }
  const { mind, ...arms } = comparisonArms({ ...plan, candidate: 'on' })
  assert.deepEqual([mind.routes, mind.hazards, mind.veto], [false, false, false])
  assert.ok(mind.trunks && mind.entry)
  const changed = (arm) => Object.keys(mind).filter((k) => arm[k] !== mind[k])
  for (const name of ['trunks', 'entry', 'hazards']) assert.deepEqual(changed(arms[name]), [name])
  assert.deepEqual(arms.payoffs, { ...mind, payoffs: false })
  const usual = { routes: true, hazards: true, veto: true, trunks: null, entry: null }
  assert.deepEqual(arms.present, { map: true, learning: null, ...usual })
  for (const ablate of ['trunks', 'entry', 'hazards', 'present'])
    assert.throws(() => comparisonArms({ ...plan, ablate }), /requires --candidate on/)
  const key = (candidate) => baselineKey({ ...plan, candidate }, [1])
  assert.notEqual(key('on'), key('off'))
})

test('the candidate’s flags hold for every arm but the one that sets them, and no arm repeats it', () => {
  const base = { learning: 'off', map: 'on', candidate: 'on' }
  // What an arm's riders know is read off a heat in which another rider brushed one trunk and fell at a
  // second. The rider asked is 70 m short of both.
  const e = (seq, kind, d, over) => ({ seq, kind, rider: 'b', d, ax: 0, line: -1, t: seq, ...over })
  const events = [e(0, 'tree', 150), e(1, 'tree', 160), e(2, 'fall', 160, { cause: 'tree' })]
  const about = (arm) => {
    const memory = arm.trunks({ events })
    const at = (d) => memory.rows({ id: 'a' }, { d }).length
    // Out of sight, then in it, and then after the turn that saw it was recorded.
    const [far, near] = [at(0), at(90)]
    memory.observe({ id: 'a' }, { from: 0, to: 3, seen: [{ seq: 2, rider: 'b' }], at: { d: 90 } })
    return [far, near, at(90)].join()
  }
  const plain = comparisonArms({ ...base, ablate: 'knows-own,knows-marks,knows-heard,teach-strikes' })
  assert.deepEqual(Object.values(plain).map(about), ['0,0,1', '0,0,0', '0,1,1', '1,1,1', '0,0,2'])
  const flags = { knows: 'marks', teach: 'strikes', payoffs: 'off' }
  const ablate = 'trunks,entry,hazards,present,knows-own,knows-saw,knows-heard,teach-falls'
  const { mind, present, trunks, ...arms } = comparisonArms({ ...base, ...flags, ablate })
  assert.equal(about(mind), '0,2,2')
  assert.equal(about(trunks), '0,0,0')
  assert.deepEqual(
    ['knows-own', 'knows-saw', 'knows-heard', 'teach-falls'].map((k) => about(arms[k])),
    ['0,0,0', '0,0,2', '2,2,2', '0,1,1'],
  )
  for (const arm of [mind, trunks, ...Object.values(arms)]) assert.equal(arm.payoffs, false)
  // Today's mind acts on payoffs, whatever the candidate does.
  assert.equal(present.payoffs, true)
  assert.equal(present.trunks, null)
  const { payoffs } = comparisonArms({ ...base, ablate: 'payoffs' })
  assert.equal(payoffs.payoffs, false)

  for (const [ablate, over] of [
    ['knows-saw', {}],
    ['teach-falls', {}],
    ['knows-marks', flags],
    ['teach-strikes', flags],
    ['payoffs', flags],
    // What a rider struck itself is behind it, so without other knowledge no row is ever read.
    ['trunks', { knows: 'own' }],
    ['teach-falls', { knows: 'own', teach: 'strikes' }],
    ['teach-strikes', { knows: 'own' }],
  ])
    assert.throws(() => comparisonArms({ ...base, ...over, ablate }), /race the same heats twice/, ablate)
  for (const [name, value] of Object.entries(flags)) {
    assert.throws(() => comparisonArms({ ...base, [name]: 'x' }), /must be one of/)
    assert.throws(
      () => comparisonArms({ ...base, candidate: 'off', [name]: value }),
      /requires --candidate on/,
    )
  }
  for (const ablate of ['knows-marks', 'knows-saw', 'teach-strikes', 'teach-falls'])
    assert.throws(() => comparisonArms({ ...base, candidate: 'off', ablate }), /requires --candidate on/)

  const key = (over) => baselineKey({ ...base, ...over }, [1])
  const keys = [{}, ...Object.entries(flags).map(([name, value]) => ({ [name]: value }))].map(key)
  assert.equal(new Set(keys).size, 4)
  assert.equal(key({ knows: 'saw', teach: 'falls', payoffs: 'on' }), key({}))
})

test('baseline reuse allows a new arm but rejects a new seed order or learning mode', () => {
  const plan = { learning: 'on', map: 'on', courses: 'rising-wolf' }
  const saved = baselineKey(plan, [7, 1])
  assert.equal(baselineKey({ ...plan, workers: '1', ablate: 'map' }, [7, 1]), saved)
  assert.notEqual(baselineKey(plan, [1, 7]), saved)
  assert.notEqual(baselineKey({ ...plan, learning: 'off' }, [7, 1]), saved)
})

test('a saved baseline survives a new measurement plan but not new code or bands', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'baseline-key-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const write = (path, text) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), text)
  }
  const records = [PLAN, EXPERIMENT, LEDGER]
  const code = ['src/heat.js', 'scripts/relate/compare.mjs', 'scripts/relate/quality-bands.json']
  for (const path of ['pnpm-lock.yaml', 'src/assets/geo/glacier.bin', ...records, ...code]) write(path, 'a')
  const key = () => baselineKey({ map: 'on' }, [1], pathToFileURL(dir + '/'))
  let saved = key()
  for (const path of records) {
    write(path, 'b')
    assert.equal(key(), saved, path)
  }
  for (const path of code) {
    write(path, 'b')
    assert.notEqual(key(), saved, path)
    saved = key()
  }
})

test('a public-price route retains the graph and a paced pair cannot reuse unpaced results', () => {
  const plan = { map: 'on', learning: 'off', ablate: 'map,knowledge,repeat' }
  const arms = comparisonArms(plan)
  assert.deepEqual(arms.knowledge, { map: 'blind', learning: null })
  assert.deepEqual(arms.map, { map: true, learning: null, routes: false })
  assert.deepEqual(arms.repeat, arms.mind)
  const keys = ['unpaced', '60', '30'].map((fps) => baselineKey({ ...plan, fps }, [1]))
  assert.equal(new Set(keys).size, 3)
})
