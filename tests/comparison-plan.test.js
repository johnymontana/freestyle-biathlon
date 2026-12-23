import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  BUILT_FLAGS,
  PRESENT,
  baselineKey,
  columnMind,
  comparisonArms,
  racedSwitches,
  seedList,
  splitArms,
} from '../scripts/relate/comparison-plan.mjs'
import { PLAN as EXPERIMENT } from '../scripts/relate/experiment-plan.mjs'
import { LEDGER, PLAN } from '../scripts/relate/measure-plan.mjs'
import { trunkMemory } from '../scripts/relate/stand-in.mjs'
import { MIND } from '../src/relate/minds.js'
import { PRESENT as NAMED } from './present-mind.js'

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

// Every option of the mind that a comparison's arm can depend on.
const BUILT = {
  ...{ map: true, learning: null, routes: false, hazards: false, veto: false, trials: false, payoffs: false },
  ...{ knows: 'saw', teach: 'strikes', trunks: null, entry: null },
}
const built = (over) => comparisonArms({ learning: 'off', map: 'on', mind: 'built', ...over })

test('the mind column is the built mind, and each arm around it changes one thing', () => {
  const ablate = 'trunks,knows-down,knows-marks,teach-falls,present,repeat,placebo'
  const { mind, placebo, ...arms } = built({ ablate })
  // It races the heats of trunks, so no list has both.
  arms['knows-own'] = built({ ablate: 'knows-own' })['knows-own']
  assert.deepEqual(mind, BUILT)
  assert.deepEqual(placebo, { ...BUILT, luck: placebo.luck })
  assert.ok(placebo.luck)
  assert.deepEqual(arms, {
    trunks: { ...BUILT, knows: 'none' },
    'knows-own': { ...BUILT, knows: 'own' },
    'knows-down': { ...BUILT, knows: 'down' },
    'knows-marks': { ...BUILT, knows: 'marks' },
    'teach-falls': { ...BUILT, teach: 'falls' },
    present: { ...BUILT, ...PRESENT },
    repeat: BUILT,
  })
  assert.deepEqual(PRESENT, NAMED)

  // The flags hold for every arm that does not set them itself.
  const flagged = built({ knows: 'marks', teach: 'falls', ablate: 'trunks,knows-saw,teach-strikes' })
  assert.deepEqual(flagged, {
    mind: { ...BUILT, knows: 'marks', teach: 'falls' },
    trunks: { ...BUILT, knows: 'none', teach: 'falls' },
    'knows-saw': { ...BUILT, knows: 'saw', teach: 'falls' },
    'teach-strikes': { ...BUILT, knows: 'marks', teach: 'strikes' },
  })
  assert.equal(built({ knows: 'none' }).mind.knows, 'none')
})

test('an arm that would race the built mind twice is refused, and says why', () => {
  const twice = /race the same heats twice/
  for (const [ablate, over] of [
    ['knows-saw', {}],
    ['teach-strikes', {}],
    ['knows-marks', { knows: 'marks' }],
    ['teach-falls', { teach: 'falls' }],
    ['trunks', { knows: 'none' }],
    // A rider is past every tree it struck itself.
    ['trunks', { knows: 'own' }],
    ['knows-own', { knows: 'none' }],
    ['teach-falls', { knows: 'own' }],
    ['teach-falls', { knows: 'none' }],
  ])
    assert.throws(() => built({ ...over, ablate }), twice, ablate)
  // These switch off what the built mind leaves off.
  for (const name of ['map', 'knowledge', 'payoffs', 'what-if']) {
    assert.throws(() => built({ ablate: name }), /twice: .* is off by default now.*--mind present/, name)
    assert.throws(
      () => splitArms({ learning: 'off', map: 'on', mind: 'built', split: name }),
      /--split .*twice: .* is off by default now/,
      name,
    )
  }
  for (const ablate of ['entry', 'hazards', 'late-off', 'entry-all', 'knows-heard'])
    assert.throws(() => built({ ablate }), /requires --candidate on/, ablate)
  for (const over of [{ payoffs: 'off' }, { late: 'on' }, { entry: 'off' }])
    assert.throws(() => built(over), /requires --candidate on/)
  assert.throws(() => built({ knows: 'heard' }), /--knows must be one of none,own,saw,down,marks/)
  assert.throws(() => built({ teach: 'x' }), /--teach must be one of falls,strikes/)
  assert.throws(() => built({ mind: 'old' }), /--mind must be one of built,present/)
  assert.throws(() => built({ candidate: 'on' }), /--mind cannot be used with --candidate on/)
  assert.throws(() => built({ map: 'off', ablate: 'present' }), /present requires --map on/)
})

test('an arm that would race the candidate twice is refused, for the whole field and for half', () => {
  const base = { learning: 'off', map: 'on', candidate: 'on' }
  for (const name of ['map', 'knowledge', 'what-if']) {
    const why = /race the same heats twice: .* is off in the candidate/
    assert.throws(() => comparisonArms({ ...base, ablate: name }), why, name)
    assert.throws(() => splitArms({ ...base, split: name }), why, name)
  }
  // The candidate acts on payoffs unless told not to.
  assert.deepEqual(splitArms({ ...base, split: 'payoffs,placebo' }).payoffs, { payoffs: false })
  assert.throws(
    () => splitArms({ ...base, payoffs: 'off', split: 'payoffs' }),
    /--split payoffs is the candidate itself under --payoffs off/,
  )
  const { mind, trunks } = comparisonArms({ ...base, ablate: 'trunks' })
  assert.notEqual(trunks.trunks, mind.trunks)
})

test('two arms that would race the same heats as each other are refused, and the message says which to keep', () => {
  const base = { learning: 'off', map: 'on' }
  const twins = /trunks and knows-own race the same heats twice.*Keep trunks and leave out knows-own/
  for (const names of ['trunks,knows-own', 'knows-own,placebo,trunks']) {
    for (const over of [{}, { knows: 'marks' }, { teach: 'falls' }]) {
      assert.throws(() => comparisonArms({ ...base, mind: 'built', ...over, ablate: names }), twins)
      assert.throws(() => splitArms({ ...base, mind: 'built', ...over, split: names }), twins)
    }
    assert.throws(() => comparisonArms({ ...base, candidate: 'on', ablate: names }), twins)
  }
  // Either is raced on its own, and each beside a level that does add something.
  for (const names of ['trunks,knows-marks', 'knows-own,knows-marks'])
    assert.equal(Object.keys(comparisonArms({ ...base, mind: 'built', ablate: names })).length, 3)
})

// Every arm that some mind has, and every setting of the mind column.
const ALL =
  'trunks,knows-own,knows-saw,knows-down,knows-marks,knows-heard,teach-falls,teach-strikes,late-on,late-off,entry,entry-all,entry-clear,entry-chase,entry-off,hazards,present,map,knowledge,payoffs,what-if,placebo'
const columns = () => {
  const out = [{ mind: 'present' }]
  for (const knows of ['none', 'own', 'saw', 'marks'])
    for (const teach of ['falls', 'strikes']) out.push({ mind: 'built', knows, teach })
  for (const knows of ['own', 'saw', 'marks', 'heard'])
    for (const [payoffs, late, entry] of [
      ['on', 'on', 'all'],
      ['off', 'off', 'clear'],
      ['on', 'off', 'off'],
    ])
      out.push({ candidate: 'on', knows, payoffs, late, entry })
  return out
}
const accepted = (race) => {
  try {
    return race()
  } catch {
    return null
  }
}

test('no two arms of any mind come to the same switches, unless one is the repeat', () => {
  const base = { learning: 'off', map: 'on' }
  const same = (a, b) => assert.notDeepEqual(racedSwitches({ mind: a }).mind, racedSwitches({ mind: b }).mind)
  let pairs = 0
  for (const over of columns()) {
    const alone = ALL.split(',').filter((ablate) =>
      accepted(() => comparisonArms({ ...base, ...over, ablate })),
    )
    for (const [i, one] of alone.entries())
      for (const two of alone.slice(i + 1)) {
        const arms = accepted(() => comparisonArms({ ...base, ...over, ablate: `${one},${two}` }))
        if (!arms) continue
        pairs++
        same(arms[one], arms[two])
        for (const name of [one, two]) same(arms[name], arms.mind)
        // The repeat may stand beside any of them.
        assert.ok(comparisonArms({ ...base, ...over, ablate: `repeat,${one},${two}` }))
      }
  }
  assert.ok(pairs > 300, String(pairs))
  // Two names for one switch, which no message of its own names.
  for (const names of ['entry,entry-off', 'entry-off,trunks,entry'])
    assert.throws(
      () => comparisonArms({ ...base, candidate: 'on', ablate: names }),
      /--ablate entry and entry-off race the same heats twice\. Keep entry and leave out entry-off/,
    )
  // The present mind's arms have none, and still take the repeat in both kinds.
  const present = { ...base, mind: 'present' }
  assert.ok(comparisonArms({ ...present, ablate: 'map,knowledge,payoffs,what-if,placebo,repeat' }))
  assert.ok(splitArms({ ...present, split: 'map,knowledge,payoffs,what-if,placebo,repeat' }))
})

test('a report names every switch of the minds that raced, read from what is raced', () => {
// Every arm that some mind has, and every setting of the mind column.
const ALL =
  'trunks,knows-own,knows-saw,knows-down,knows-marks,knows-heard,teach-falls,teach-strikes,late-on,late-off,entry,entry-all,entry-clear,entry-chase,entry-off,hazards,present,map,knowledge,payoffs,what-if,placebo'
const columns = () => {
  const out = [{ mind: 'present' }]
  for (const knows of ['none', 'own', 'saw', 'marks'])
    for (const teach of ['falls', 'strikes']) out.push({ mind: 'built', knows, teach })
  for (const knows of ['own', 'saw', 'marks', 'heard'])
    for (const [payoffs, late, entry] of [
      ['on', 'on', 'all'],
      ['off', 'off', 'clear'],
      ['on', 'off', 'off'],
    ])
      out.push({ candidate: 'on', knows, payoffs, late, entry })
  return out
}
const accepted = (race) => {
  try {
    return race()
  } catch {
    return null
  }
}

test('no two arms of any mind come to the same switches, unless one is the repeat', () => {
  const base = { learning: 'off', map: 'on' }
  const same = (a, b) => assert.notDeepEqual(racedSwitches({ mind: a }).mind, racedSwitches({ mind: b }).mind)
  let pairs = 0
  for (const over of columns()) {
    const alone = ALL.split(',').filter((ablate) =>
      accepted(() => comparisonArms({ ...base, ...over, ablate })),
    )
    for (const [i, one] of alone.entries())
      for (const two of alone.slice(i + 1)) {
        const arms = accepted(() => comparisonArms({ ...base, ...over, ablate: `${one},${two}` }))
        if (!arms) continue
        pairs++
        same(arms[one], arms[two])
        for (const name of [one, two]) same(arms[name], arms.mind)
        // The repeat may stand beside any of them.
        assert.ok(comparisonArms({ ...base, ...over, ablate: `repeat,${one},${two}` }))
      }
  }
  assert.ok(pairs > 300, String(pairs))
  // Two names for one switch, which no message of its own names.
  for (const names of ['entry,entry-off', 'entry-off,trunks,entry'])
    assert.throws(
      () => comparisonArms({ ...base, candidate: 'on', ablate: names }),
      /--ablate entry and entry-off race the same heats twice\. Keep entry and leave out entry-off/,
    )
  // The present mind's arms have none, and still take the repeat in both kinds.
  const present = { ...base, mind: 'present' }
  assert.ok(comparisonArms({ ...present, ablate: 'map,knowledge,payoffs,what-if,placebo,repeat' }))
  assert.ok(splitArms({ ...present, split: 'map,knowledge,payoffs,what-if,placebo,repeat' }))
})

  const plan = { learning: 'off', map: 'on', mind: 'built' }
  const of = (over) => racedSwitches(comparisonArms({ ...plan, ...over }), splitArms({ ...plan, ...over }))
  assert.deepEqual(of({ ablate: 'trunks', split: 'knows-marks' }), {
    mind: { ...BUILT, learning: false, history: true, luck: 0 },
    arms: { trunks: { ...BUILT, learning: false, history: true, luck: 0, knows: 'none' } },
    splitChanges: { 'knows-marks': { knows: 'marks' } },
  })
  const present = of({ mind: 'present', ablate: 'map' })
  assert.deepEqual(present.mind, {
    ...{ map: true, learning: false, trunks: null, entry: null },
    ...{ teach: 'strikes', history: true, luck: 0 },
    ...PRESENT,
  })
  assert.deepEqual(present.arms, { map: { ...present.mind, routes: false } })

  const candidate = of({ candidate: 'on', mind: undefined, entry: 'chase', ablate: 'trunks,entry' })
  const [rows, entry] = ['stand-in trunks, knows saw, teach falls, late on', 'entrances for chase']
  assert.deepEqual([candidate.mind.trunks, candidate.mind.entry], [rows, entry])
  assert.equal(candidate.mind.routes, false)
  assert.equal(candidate.arms.trunks.trunks, 'stand-in trunks, none read')
  assert.equal(candidate.arms.entry.entry, null)
  // Each holds every switch there is, also the ones an arm leaves to the mind's own default.
  const every = [...Object.keys(MIND), 'learning'].sort()
  for (const { mind, arms } of [present, candidate, of({ ablate: 'trunks,placebo,present' })])
    for (const switches of [mind, ...Object.values(arms)])
      assert.deepEqual(Object.keys(switches).sort(), every)
  assert.ok(of({ ablate: 'placebo' }).arms.placebo.luck)
  // It survives being written, and follows the arms and no copy of them.
  assert.deepEqual(JSON.parse(JSON.stringify(candidate)), candidate)
  const arms = comparisonArms(plan)
  arms.mind.veto = true
  assert.equal(racedSwitches(arms).mind.veto, true)
  const learning = comparisonArms({ ...plan, learning: 'on' })
  assert.equal(racedSwitches(learning).mind.learning, true)
})

test('the built mind races when a command names none, and no other beside the candidate', () => {
  assert.equal(columnMind({}), 'built')
  assert.equal(columnMind({ candidate: 'off', mind: 'present' }), 'present')
  assert.equal(columnMind({ candidate: 'on' }), undefined)
})

test('the present mind takes the arms that switch off its parts, and none of the built mind’s', () => {
  const base = { mind: 'present' }
  const was = { ...BUILT, ...PRESENT }
  delete was.teach
  assert.deepEqual(built({ ...base, ablate: 'map,knowledge,payoffs,what-if' }), {
    mind: was,
    map: { ...was, routes: false },
    knowledge: { ...was, map: 'blind' },
    payoffs: { ...was, payoffs: false },
    'what-if': { ...was, trials: false },
  })
  for (const ablate of ['trunks', 'knows-marks', 'teach-falls', 'present'])
    assert.throws(() => built({ ...base, ablate }), /requires --mind built/, ablate)
  assert.throws(() => built({ ...base, knows: 'saw' }), /a setting of the built mind/)
})

test('half a field can learn of trees in another way than the other half', () => {
  const split = (names, over) =>
    splitArms({ learning: 'off', map: 'on', mind: 'built', split: names, ...over })
  assert.deepEqual(split('trunks,knows-marks,teach-falls'), {
    trunks: { knows: 'none' },
    'knows-marks': { knows: 'marks' },
    'teach-falls': { teach: 'falls' },
  })
  assert.throws(() => split('knows-saw'), /race the same heats twice/)
  assert.throws(() => split('present'), /--split expects distinct names/)
  assert.throws(() => split('trunks', { mind: 'present' }), /--split expects distinct names/)
  assert.throws(() => split('trunks', { mind: undefined, candidate: 'on' }), /--split expects distinct names/)
})

test('every arm names what it races, so the candidate acts on payoffs exactly when its flag says so', () => {
  const plan = { learning: 'off', map: 'on', candidate: 'on' }
  const ablate = 'trunks,entry,hazards,knows-marks,present'
  for (const payoffs of [undefined, 'on', 'off']) {
    const { present, ...arms } = comparisonArms({ ...plan, ...(payoffs && { payoffs }), ablate })
    for (const [name, arm] of Object.entries(arms)) {
      assert.equal(arm.payoffs, payoffs !== 'off', name)
      assert.equal(arm.trials, false, name)
      assert.equal(arm.knows, 'none', name)
    }
    assert.deepEqual(present, { map: true, learning: null, ...PRESENT, trunks: null, entry: null })
  }
})

test('the stand-in of a comparison gives its rows as the first experiments raced them', () => {
  const events = [{ seq: 0, kind: 'tree', rider: 'b', d: 150.00049, ax: 1.00049, line: -1, t: 3.00049 }]
  const rowsOf = (memory) => {
    const at = { d: 90, line: null, next: 1 }
    const places = [{ to: 1, d: 90, line: -1 }]
    memory.observe({ id: 'a' }, { from: 0, to: 1, seen: [], at, places, riders: [] })
    return memory.rows({ id: 'a' }, at).map(({ d, x, t }) => [d, x, t])
  }
  const { mind } = comparisonArms({ learning: 'off', map: 'on', candidate: 'on', teach: 'strikes' })
  assert.deepEqual(rowsOf(mind.trunks({ events })), [[150.00049, 1.00049, 3.00049]])
  assert.deepEqual(rowsOf(trunkMemory({ events }, { teach: 'strikes' })), [[150, 1, 3]])
})

test('a saved baseline is only for the same mind that learns in the same way', () => {
  const key = (over) => baselineKey({ learning: 'off', map: 'on', candidate: 'off', ...over }, [1])
  assert.equal(key({ mind: 'built', ...BUILT_FLAGS }), key({}))
  const others = [
    {},
    { candidate: 'on' },
    // The candidate that learns as the built mind does by default is still another source of rows.
    { candidate: 'on', ...BUILT_FLAGS },
    { mind: 'present' },
    ...['none', 'own', 'down', 'marks'].map((knows) => ({ knows })),
    { teach: 'falls' },
  ]
  assert.equal(new Set(others.map(key)).size, others.length)
})

test('the arms around the candidate change one thing in it, and present gives back the usual mind', () => {
  const plan = { ablate: 'trunks,entry,hazards,payoffs,present', learning: 'off', map: 'on' }
  const { mind, ...arms } = comparisonArms({ ...plan, candidate: 'on' })
  assert.deepEqual([mind.routes, mind.hazards, mind.veto], [false, false, false])
  assert.ok(mind.trunks && mind.entry)
  const changed = (arm) => Object.keys(mind).filter((k) => arm[k] !== mind[k])
  for (const name of ['trunks', 'entry', 'hazards']) assert.deepEqual(changed(arms[name]), [name])
  assert.deepEqual(arms.payoffs, { ...mind, payoffs: false })
  const usual = {
    ...{ routes: true, hazards: true, veto: true, trunks: null, entry: null },
    ...{ payoffs: true, trials: true, knows: 'none' },
  }
  assert.deepEqual(arms.present, { map: true, learning: null, ...usual })
  for (const ablate of ['entry', 'hazards'])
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
  const ablate = 'trunks,entry,hazards,present,knows-saw,knows-down,knows-heard,teach-falls,late-on,entry-all'
  const { mind, present, trunks, ...arms } = comparisonArms({ ...base, ...flags, ablate })
  // It races the heats of trunks, so no list has both.
  arms['knows-own'] = comparisonArms({ ...base, ...flags, ablate: 'knows-own' })['knows-own']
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
    // The built mind has a level and a teaching of its own.
    if (name === 'knows' || name === 'teach') continue
    assert.throws(
      () => comparisonArms({ ...base, candidate: 'off', [name]: value }),
      /requires --candidate on/,
    )
  }
  for (const ablate of ['knows-heard', 'late-on', 'late-off', 'entry-all', 'entry-clear', 'entry-chase'])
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
