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

// What an arm's riders know is read off a heat in which another rider brushed one trunk, fell at a second
// and lies there. The rider asked is 70 m short of both: the rows it has out of sight of them, on the turn
// that sees them, on the next, and on the next when the turn also saw the fall itself.
function learnsOf(arm) {
  const e = (seq, kind, d, over) => ({ seq, kind, rider: 'b', d, ax: 0, line: -1, t: seq, ...over })
  const events = [e(0, 'tree', 150), e(1, 'tree', 160), e(2, 'fall', 160, { cause: 'tree' })]
  const memory = arm.trunks({ events })
  const turn = (d, over) => {
    const at = { d, line: null, next: 3 }
    const riders = d < 80 ? [] : [{ id: 'b', d: 160, lateral: 0, down: 'tree' }]
    const witnessed = { from: 3, to: 3, seen: [], at, riders, ...over }
    const { length } = memory.rows({ id: 'a' }, at, witnessed)
    memory.observe({ id: 'a' }, witnessed)
    return length
  }
  return [
    turn(0),
    turn(90),
    turn(90),
    (turn(90, { from: 0, seen: [{ seq: 2, rider: 'b' }] }), turn(90)),
  ].join()
}

test('the candidate’s flags hold for every arm but the one that sets them, and no arm repeats it', () => {
  const base = { learning: 'off', map: 'on', candidate: 'on' }
  const knowing = (arms, names) => names.map((name) => learnsOf(arms[name]))
  const plain = comparisonArms({
    ...base,
    ablate: 'knows-own,knows-down,knows-marks,knows-heard,teach-strikes,late-off',
  })
  assert.deepEqual(knowing(plain, Object.keys(plain)), [
    '0,0,0,1',
    '0,0,0,0',
    '0,0,1,1',
    '0,0,1,1',
    '1,1,1,1',
    '0,0,0,2',
    '0,0,0,1',
  ])
  const flags = { knows: 'marks', teach: 'strikes', payoffs: 'off', late: 'off', entry: 'clear' }
  const ablate =
    'trunks,entry,hazards,present,knows-own,knows-saw,knows-down,knows-heard,teach-falls,late-on,entry-all'
  const { mind, present, trunks, ...arms } = comparisonArms({ ...base, ...flags, ablate })
  assert.equal(learnsOf(mind), '0,2,2,2')
  assert.equal(learnsOf(trunks), '0,0,0,0')
  assert.deepEqual(
    knowing(arms, ['knows-own', 'knows-saw', 'knows-down', 'knows-heard', 'teach-falls', 'late-on']),
    ['0,0,0,0', '0,0,0,2', '0,1,1,2', '2,2,2,2', '0,1,1,1', '0,0,2,2'],
  )
  for (const arm of [mind, trunks, ...Object.values(arms)]) assert.equal(arm.payoffs, false)
  // Today's mind acts on payoffs, whatever the candidate does.
  assert.equal(present.payoffs, true)
  assert.equal(present.trunks, null)
  const { payoffs } = comparisonArms({ ...base, ablate: 'payoffs' })
  assert.equal(payoffs.payoffs, false)

  // An arm changes the one source it names.
  for (const [name, arm] of Object.entries({ trunks, ...arms })) {
    const source = name.startsWith('entry') ? 'entry' : name === 'hazards' ? 'hazards' : 'trunks'
    assert.deepEqual(
      Object.keys(mind).filter((k) => arm[k] !== mind[k]),
      [source],
      name,
    )
  }
  const entry = (over, name = 'mind') =>
    comparisonArms({ ...base, ...over, ...(name !== 'mind' && { ablate: name }) })[name].entry
  assert.equal(entry({ entry: 'off' }), null)
  assert.equal(entry({}, 'entry-off'), null)
  assert.equal(entry({}, 'entry'), null)
  assert.equal(entry({}), entry({ entry: 'off' }, 'entry-all'))
  assert.equal(entry({ entry: 'clear' }), entry({}, 'entry-clear'))
  assert.equal(entry({ entry: 'chase' }), entry({}, 'entry-chase'))
  assert.equal(entry({ entry: 'chase' }, 'entry-clear'), entry({ entry: 'clear' }))
  const settings = ['all', 'clear', 'chase', 'off'].map((value) => entry({ entry: value }))
  assert.equal(new Set(settings).size, 4)

  for (const [ablate, over] of [
    ['knows-saw', {}],
    ['teach-falls', {}],
    ['late-on', {}],
    ['entry-all', {}],
    ['knows-marks', flags],
    ['teach-strikes', flags],
    ['payoffs', flags],
    ['late-off', flags],
    ['entry-clear', flags],
    ['entry-chase', { entry: 'chase' }],
    ['entry-off', { entry: 'off' }],
    ['entry', { entry: 'off' }],
    // What is told never waits, and two names for one arm race it twice.
    ['late-off', { knows: 'heard' }],
    ['entry,entry-off', {}],
    // What a rider struck itself is behind it, so without other knowledge no row is ever read.
    ['trunks', { knows: 'own' }],
    ['teach-falls', { knows: 'own', teach: 'strikes' }],
    ['teach-strikes', { knows: 'own' }],
    ['late-off', { knows: 'own' }],
  ])
    assert.throws(() => comparisonArms({ ...base, ...over, ablate }), /race the same heats twice/, ablate)
  for (const [name, value] of Object.entries(flags)) {
    assert.throws(() => comparisonArms({ ...base, [name]: 'x' }), /must be one of/)
    assert.throws(
      () => comparisonArms({ ...base, candidate: 'off', [name]: value }),
      /requires --candidate on/,
    )
  }
  for (const ablate of [
    'knows-marks',
    'knows-saw',
    'teach-strikes',
    'teach-falls',
    'late-off',
    'entry-clear',
    'entry-chase',
  ])
    assert.throws(() => comparisonArms({ ...base, candidate: 'off', ablate }), /requires --candidate on/)

  const key = (over) => baselineKey({ ...base, ...over }, [1])
  const keys = [{}, ...Object.entries(flags).map(([name, value]) => ({ [name]: value }))].map(key)
  assert.equal(new Set([...keys, key({ entry: 'chase' })]).size, 7)
  assert.equal(key({ knows: 'saw', teach: 'falls', payoffs: 'on', late: 'on', entry: 'all' }), key({}))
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
