// Career backups (#73, ADR 0047): the row dump, its validation as untrusted input, and a restore
// that leaves the live career untouched unless the whole file loads.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { simulate } from '../scripts/relate/heat-runner.mjs'
import { makeCourse } from '../src/geo.js'
import { captureHeat } from '../src/heat-capture.js'
import { STAGES } from '../src/range-grades.js'
import { dump, load, migrate } from '../src/relate/career-host.js'
import { openCareer } from '../src/relate/career.js'
import { careerSettings } from '../src/relate/career-settings.js'
import { HISTORY_KEY, NOTICES, careerSlot } from '../src/relate/career-slot.js'
import { PLAYER, heatRecord, recordHeat, writeHeat } from '../src/relate/career-write.js'
import { execute } from '../src/relate/execute.js'
import { BATCH, validate } from '../src/relate/rows.js'
import * as career from '../src/relate/statements/career.js'
import { Profile } from '../src/profile.js'
import { POOL, device, engine, memoryIdb, random, spawner, syntheticHeat } from './career-fixtures.js'
import { grid } from './grid.js'

const { SHAPE, migrations } = career

// A store in memory with `heats` synthetic heats, written as the game writes them.
async function store(heats, seed = 7) {
  const db = new engine.RelateDb()
  migrate(db, migrations)
  const next = random(seed)
  const tx = { call: async (name, params) => execute(db, find(name), params).rows }
  for (let i = 0; i < heats; i++) {
    db.begin()
    await writeHeat(tx, syntheticHeat(i, next))
    db.commit()
  }
  return db
}
const statements = Object.fromEntries(
  [...career.catalog.reads, ...career.catalog.writes].map((s) => [s.name, s]),
)
const find = (name) => statements[name] ?? assert.fail(`no statement ${name}`)
const ask = (db, s, params) => execute(db, s, params).rows

// Five questions the career answers, as one value to compare across a restore.
function answers(db) {
  const [a, b] = [PLAYER, POOL[3]]
  return {
    counts: ask(db, career.counts),
    sizes: ask(db, career.sizes),
    headToHead: ask(db, career.headToHead, { a, b }),
    nemesis: ask(db, career.nemesis, { id: PLAYER }),
    lastFive: ask(db, career.lastFive, { id: PLAYER }),
    specialists: ask(db, career.specialists),
    moments: ask(db, career.heatMoments, { n: 150 }),
  }
}

// A small valid file to break one way at a time.
const SMALL = dump(await store(2))
const small = () => structuredClone(SMALL)
const bad = (change) => {
  const file = small()
  change(file)
  return file
}

// The 200-heat career, written once for the tests that share it.
let made
const big = () => (made ??= store(200))

test('a 200-heat career restores with the same counts and the same answers', async () => {
  const db = await big()
  const file = dump(db)
  assert.equal(file.format, SHAPE.format)
  assert.ok(validate(JSON.stringify(file), SHAPE).ok)
  const copy = new engine.RelateDb()
  load(copy, JSON.parse(JSON.stringify(file)), migrations, SHAPE)
  assert.equal(migrate(copy, migrations), false)
  assert.deepEqual(answers(copy), answers(db))
  assert.equal(answers(db).counts[0].heats, 200)
})

test('a bad file is refused before any engine sees it', () => {
  const cases = {
    'unknown label': bad((f) => (f.nodes[1].label = 'Ghost')),
    'unknown type': bad((f) => (f.rels[0].type = 'HAUNTS')),
    'unknown property': bad((f) => (f.nodes.find((n) => n.label === 'Rider').props.email = 'x')),
    'non-finite number': bad((f) => (f.nodes.find((n) => n.label === 'Heat').props.at = 'Infinity')),
    'missing end': bad((f) => (f.rels.find((r) => r.type === 'RODE').b = 999_999)),
    'end of the wrong label': bad((f) => {
      const rode = f.rels.find((r) => r.type === 'RODE')
      rode.b = rode.a
    }),
    'long string': bad((f) => (f.nodes.find((n) => n.label === 'Rider').props.name = 'x'.repeat(201))),
    'too many nodes': bad((f) => {
      f.nodes = Array.from({ length: 60_000 }, (_, i) => ({ id: i, label: 'Stop', props: { site: 's' + i } }))
      f.rels = []
    }),
    'newer schema': bad((f) => (f.schema = SHAPE.schema + 1)),
    'repeated link': bad((f) => f.rels.push({ ...f.rels.find((r) => r.type === 'BEAT') })),
    'rider who beat themself': bad((f) => {
      const beat = f.rels.find((r) => r.type === 'BEAT')
      beat.b = beat.a
    }),
    'repeated heat': bad((f) => {
      const [a, b] = f.nodes.filter((n) => n.label === 'Heat')
      b.props.n = a.props.n
    }),
    'no schema record': bad((f) => (f.nodes = f.nodes.filter((n) => n.label !== 'Meta'))),
    'unknown field': bad((f) => (f.settings = {})),
    'not a career': { format: 'glacier-rush-profile' },
  }
  // JSON cannot carry a non-finite number, so check one as an object too.
  const infinite = small()
  infinite.nodes.find((n) => n.label === 'Heat').props.at = Infinity
  assert.equal(validate(infinite, SHAPE).ok, false)
  for (const [name, file] of Object.entries(cases)) {
    const result = validate(JSON.stringify(file), SHAPE)
    assert.equal(result.ok, false, name)
    assert.equal(typeof result.reason, 'string', name)
  }
  // __proto__ as an own key, as JSON.parse makes it, in a node, its properties and the file.
  const text = JSON.stringify(small())
  for (const proto of [
    text.replace('"props":{', '"props":{"__proto__":{"polluted":1},'),
    text.replace('"label":"Meta"', '"label":"Meta","__proto__":{}'),
    text.replace('{"format"', '{"__proto__":{"nodes":[]},"format"'),
  ]) {
    assert.notEqual(proto, text)
    assert.equal(validate(proto, SHAPE).ok, false)
  }
  assert.equal({}.polluted, undefined)
  // Size comes first: an oversized file is refused before it is parsed.
  const big = ' '.repeat(SHAPE.maxBytes + 1)
  assert.deepEqual(validate(big, SHAPE), { ok: false, reason: 'The file is too large.' })
  assert.deepEqual(validate('{', SHAPE), { ok: false, reason: 'The file is not JSON.' })
})

test('the validator accepts every file the store dumps and the restore never runs text from it', () => {
  const file = small()
  assert.ok(validate(file, SHAPE).ok)
  const texts = []
  const copy = new engine.RelateDb()
  const execute0 = copy.execute.bind(copy)
  copy.execute = (text, params) => {
    texts.push(text)
    return execute0(text, params)
  }
  load(copy, file, migrations, SHAPE)
  const fixed = new Set(
    [...migrations.flat(), ...Object.values(career.restore.nodes), ...Object.values(career.restore.rels)].map(
      (s) => s.text,
    ),
  )
  for (const text of texts) assert.ok(fixed.has(text), text)
})

// The test engine, with `failOn(text, hit)` deciding which statement throws: `hit` counts the
// statements that matched `match` so far, across every handle.
function failing(match, failOn) {
  let hits = 0
  function RelateDb() {
    const db = new engine.RelateDb()
    const run = db.execute.bind(db)
    db.execute = (text, params) => {
      const error = match(text) ? failOn(++hits) : null
      if (error) throw error
      return run(text, params)
    }
    return db
  }
  return { ...engine, RelateDb }
}

test('a restore that fails at any step leaves the live career untouched', async () => {
  const file = JSON.stringify(dump(await store(3)))
  const beat = (text) => text.includes('[r:BEAT]')
  const cases = {
    // The first BEAT batch goes into the fresh relate, while the file is checked.
    'while the file is checked': [() => new Error('engine refused'), 'alive'],
    // The second goes into the live store, after its career was cleared in the same transaction.
    'after the live career was cleared': [(hit) => hit === 2 && new Error('engine refused'), 'alive'],
    // A trap in the fresh relate ends the shared wasm instance, so the career goes with it.
    'with a wasm trap': [() => new WebAssembly.RuntimeError('unreachable'), 'dead'],
  }
  for (const [name, [failOn, after]] of Object.entries(cases)) {
    const d = device()
    const live = await openCareer(spawner({ ...d, start: async () => failing(beat, failOn) }))
    for (let i = 0; i < 3; i++)
      await live.transaction((tx) =>
        tx.call('career.saveRiders', { riders: [{ id: 'r' + i, name: 'R', kind: 'ai' }] }),
      )
    const before = dump(d.handle)
    const result = await live.importFile(file)
    assert.ok(result.error, name)
    assert.deepEqual(dump(d.handle), before, name)
    assert.equal(live.status === 'none' ? 'dead' : 'alive', after, name)
    if (after === 'alive') assert.equal((await live.call('career.riders')).length, 3, name)
    live.close()
  }
  // A file the validator refuses never reaches the engine.
  const d = device()
  const live = await openCareer(
    spawner({
      ...d,
      start: async () =>
        failing(
          () => true,
          () => null,
        ),
    }),
  )
  const before = dump(d.handle)
  assert.match((await live.importFile('{"format":"glacier-rush-career"}')).error, /schema/)
  assert.deepEqual(dump(d.handle), before)
  live.close()
})

// A heat under the graded range, raced to the finish: every rider shoots prone, then standing.
let graded
function gradedHeat() {
  if (graded) return graded
  const { heat } = simulate(makeCourse(grid, 'logan-pass'), { seed: 5, riders: 4, policy: 'v3', rules: '3' })
  heat.player = heat.riders[0]
  graded = heatRecord(captureHeat(heat), { at: 1 })
  assert.equal(graded.ranges.length, 8, 'four riders left both ranges')
  return graded
}
async function gradedStore() {
  const db = new engine.RelateDb()
  migrate(db, migrations)
  await writeHeat({ call: async (name, params) => execute(db, find(name), params).rows }, gradedHeat())
  return db
}
const shots = (file) => file.rels.filter((r) => r.type === 'SHOT')

test('a career with a graded heat dumps, validates and loads with both stages of every rider', async () => {
  const db = await gradedStore()
  const file = JSON.parse(JSON.stringify(dump(db)))
  assert.equal(shots(file).length, 8)
  const checked = validate(JSON.stringify(file), SHAPE)
  assert.ok(checked.ok, checked.reason)
  const copy = new engine.RelateDb()
  load(copy, file)
  const shooting = ask(db, career.shooting, { id: PLAYER })
  assert.deepEqual(
    shooting.map((r) => [r.stage, r.ranges]),
    STAGES.map((stage) => [stage, 1]),
  )
  assert.deepEqual(ask(copy, career.shooting, { id: PLAYER }), shooting)
  assert.deepEqual(ask(copy, career.sizes), ask(db, career.sizes))
})

test('a graded career exports and imports, and the in-memory fallback keeps its heats on a reopen', async () => {
  const d = device({ durable: false })
  const first = await openCareer(spawner(d))
  assert.equal(first.status, 'memory')
  await recordHeat(first, gradedHeat())
  const shooting = await first.call('career.shooting', { id: PLAYER })
  assert.equal(shooting.length, 2)
  const backup = await first.exportFile()
  first.close()
  // The next visit loads the IndexedDB copy.
  const again = await openCareer(spawner(d))
  assert.deepEqual([again.status, again.saved, again.readOnly], ['memory', true, false])
  assert.equal((await again.call('career.counts'))[0].heats, 1)
  assert.deepEqual(await again.call('career.shooting', { id: PLAYER }), shooting)
  again.close()
  // Another device restores the backup.
  const other = await openCareer(spawner(device()))
  const result = await other.importFile(JSON.stringify(backup))
  assert.equal(result.counts?.heats, 1, result.error)
  assert.deepEqual(await other.call('career.shooting', { id: PLAYER }), shooting)
  other.close()
})

test('a SHOT link needs a known stage, once per rider and heat', async () => {
  assert.deepEqual(SHAPE.keyed.SHOT.values, STAGES)
  const file = dump(await gradedStore())
  const broken = (change) => {
    const copy = structuredClone(file)
    change(copy)
    return validate(JSON.stringify(copy), SHAPE)
  }
  const cases = [
    // The same stage again, whatever its hits.
    [(f) => f.rels.push({ ...shots(f)[0], props: { ...shots(f)[0].props, hits: 0 } }), /repeats a link/],
    [(f) => (shots(f)[0].props.stage = 'kneeling'), /no valid stage/],
    [(f) => delete shots(f)[0].props.stage, /no valid stage/],
    [(f) => delete shots(f)[0].props, /no valid stage/],
    [(f) => (shots(f)[0].props.stage = 1), /stage is not a valid string/],
    // Only SHOT is told apart by stage.
    [(f) => f.rels.push({ ...f.rels.find((r) => r.type === 'RODE') }), /repeats a link/],
  ]
  for (const [change, reason] of cases) {
    const result = broken(change)
    assert.equal(result.ok, false)
    assert.match(result.reason, reason)
  }
  // This origin's dump from a newer schema leaves out a stage this code does not know.
  const newer = structuredClone(file)
  newer.schema = newer.nodes.find((n) => n.label === 'Meta').props.schema = SHAPE.schema + 1
  shots(newer)[0].props.stage = 'kneeling'
  const db = new engine.RelateDb()
  load(db, newer)
  assert.equal(shots(dump(db)).length, 7)
})

test("this origin's dump from a newer schema opens read-only with what this code knows", () => {
  const file = small()
  file.schema = file.nodes.find((n) => n.label === 'Meta').props.schema = SHAPE.schema + 1
  file.nodes.find((n) => n.label === 'Rider').props.colour = 'red'
  file.nodes.push({ id: 900_001, label: 'Season', props: { year: 2027 } })
  file.rels.push({
    a: file.nodes.find((n) => n.label === 'Heat').id,
    b: 900_001,
    type: 'IN_SEASON',
    props: {},
  })
  // A backup from a newer release is refused outright.
  assert.match(validate(file, SHAPE).reason, /newer version/)
  // The same dump in this origin's IndexedDB loads what this code knows, read-only.
  const db = new engine.RelateDb()
  load(db, file)
  assert.equal(migrate(db, migrations), true)
  assert.equal(ask(db, career.counts)[0].heats, 2)
  // Unsafe keys stay refused even then.
  const proto = JSON.stringify(file).replace('"colour":"red"', '"__proto__":"red"')
  assert.throws(() => load(new engine.RelateDb(), JSON.parse(proto)), /Not a career dump/)
})

test('a whole restore replaces the live career and survives a reopen', async () => {
  const d = device()
  const live = await openCareer(spawner(d))
  await live.transaction((tx) =>
    tx.call('career.saveRiders', { riders: [{ id: 'old', name: 'Old', kind: 'ai' }] }),
  )
  const source = await store(20)
  const text = JSON.stringify(dump(source))
  const result = await live.importFile(text)
  assert.equal(result.counts.heats, 20)
  assert.deepEqual(
    await live.call('career.headToHead', { a: PLAYER, b: POOL[3] }),
    ask(source, career.headToHead, { a: PLAYER, b: POOL[3] }),
  )
  assert.equal(
    (await live.call('career.riders')).some((r) => r.id === 'old'),
    false,
  )
  live.close()
  const again = await openCareer(spawner(d))
  assert.deepEqual((await again.call('career.counts'))[0], ask(source, career.counts)[0])
  // The backup the restored career makes holds what the source held.
  const back = await again.exportFile()
  assert.equal(back.nodes.length, dump(source).nodes.length)
  assert.equal(back.rels.length, dump(source).rels.length)
  again.close()
})

test('the backup holds only career data', () => {
  const file = small()
  assert.deepEqual(Object.keys(file).sort(), ['engine', 'format', 'nodes', 'rels', 'schema'])
  const labels = new Set(file.nodes.map((n) => n.label))
  for (const label of labels) assert.ok(Object.hasOwn(SHAPE.labels, label), label)
})

test('a 6,000-node career restores within the 500 ms budget', async () => {
  const file = dump(await big())
  assert.ok(file.nodes.length >= 6000, `${file.nodes.length} nodes`)
  assert.ok(file.nodes.length > BATCH * 4)
  const text = JSON.stringify(file)
  // The whole import as the worker runs it: validation, the load into a fresh relate and its
  // check, then the clear and the restore into the live store, committed. The stand-in device
  // does not dump the store at each commit, as a real durable store does not.
  const d = device({ reopen: false })
  const live = await openCareer(spawner(d))
  const started = performance.now()
  const result = await live.importFile(text)
  const ms = performance.now() - started
  live.close()
  assert.equal(result.counts?.nodes, file.nodes.length, result.error)
  console.log(
    `# ${file.nodes.length} nodes, ${file.rels.length} relationships imported in ${ms.toFixed(0)} ms`,
  )
  // 500 ms is the issue's budget. Like the other Relate timings, the factor allows for slow CI
  // machines and a suite running in parallel; RELATE_BUDGET_FACTOR=1 checks the bare budget.
  const factor = Number(process.env.RELATE_BUDGET_FACTOR ?? 6)
  assert.ok(ms < 500 * factor, `${ms.toFixed(0)} ms exceeds 500 ms x ${factor}`)
})

// The slot's backup, restore, deletion and loss notice, on the stand-in worker. Each call is a
// page load: a new profile read from the same `storage`, so the flags are tested as they persist.
function localStorage() {
  const map = new Map()
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  }
}
function slotOn(d, storage, browser = null) {
  const notices = []
  const lines = []
  const profile = new Profile({ storage, courses: [], siteIds: [] })
  const slot = careerSlot(
    async () => ({
      ...(await import('../src/relate/career.js')),
      openCareer: (o) => openCareer({ ...o, ...spawner(d) }),
      // The synthetic heats here are records already.
      heatRecord: (record) => record,
    }),
    {
      profile,
      storage: browser,
      onLine: (t) => lines.push(t),
      onNotice: (t) => notices.push(t),
    },
  )
  return { slot, notices, lines, profile }
}
const close = async (slot) => (await slot.open()).close()
// The kinds of store this browser is known to have kept heats in.
const kinds = (storage) => JSON.parse(storage.getItem(HISTORY_KEY))
// What the next visit says when it finds the store of this kind empty.
async function nextVisit(storage, d = device()) {
  const { slot, notices } = slotOn(d, storage)
  await close(slot)
  return notices
}

test('a career the browser cleared is noticed once, and a restore brings it back', async () => {
  const storage = localStorage()
  const d = device()
  const first = slotOn(d, storage)
  const next = random(3)
  for (let i = 0; i < 10; i++) await first.slot.recordHeat(syntheticHeat(i, next))
  assert.equal((await (await first.slot.open()).call('career.counts'))[0].heats, 10)
  assert.deepEqual(first.notices, [], 'a career with no backup says nothing of it')
  const text = await first.slot.backup()
  assert.ok(text)
  await close(first.slot)

  // The browser clears the store; the profile remembers that a career existed.
  const cleared = device()
  const second = slotOn(cleared, storage)
  const career2 = await second.slot.open()
  assert.equal(career2.status, 'durable')
  assert.deepEqual(second.notices, [NOTICES.lost])
  assert.equal(second.lines.at(-1), NOTICES.lost)
  const checked = await second.slot.check(text)
  assert.deepEqual([checked.ok, checked.heats, checked.current.heats], [true, 10, 0])
  const restored = await second.slot.restore(text)
  assert.equal(restored.counts.heats, 10)
  career2.close()

  // Once restored, a later load says nothing.
  const third = slotOn(cleared, storage)
  await close(third.slot)
  assert.deepEqual(third.notices, [])
})

test('an empty store raises no loss notice unless the same kind of store held heats', async () => {
  // Never held a heat.
  const storage = localStorage()
  const fresh = slotOn(device(), storage)
  await close(fresh.slot)
  assert.deepEqual(fresh.notices, [])
  // Heats kept in the in-memory fallback, then a visit where the durable store opens, empty: the
  // two keep separate copies, so nothing was lost.
  const memory = slotOn(device({ durable: false }), storage)
  await memory.slot.recordHeat(syntheticHeat(0, random(1)))
  await close(memory.slot)
  const durable = slotOn(device(), storage)
  await close(durable.slot)
  assert.deepEqual(durable.notices, [])
  // An unreadable dump in IndexedDB is still there: the tab opens empty but nothing was lost.
  const broken = device({ durable: false })
  broken.idb.record = { format: SHAPE.format, schema: 1, nodes: [], rels: [] }
  const unreadable = slotOn(broken, storage)
  await close(unreadable.slot)
  assert.deepEqual(unreadable.notices, [])
})

test('an empty career gives no backup, and restoring an empty backup ends the loss watch', async () => {
  const storage = localStorage()
  const d = device()
  const first = slotOn(d, storage)
  assert.equal(await first.slot.backup(), null)
  await first.slot.recordHeat(syntheticHeat(0, random(2)))
  // An empty backup, as an older build might have written.
  const empty = JSON.stringify(
    dump(
      (() => {
        const db = new engine.RelateDb()
        migrate(db, migrations)
        return db
      })(),
    ),
  )
  assert.equal((await first.slot.restore(empty)).counts.heats, 0)
  await close(first.slot)
  const again = slotOn(d, storage)
  await close(again.slot)
  assert.deepEqual(again.notices, [])
})

test('only the first backup asks the browser to keep the career', async () => {
  const storage = localStorage()
  const d = device()
  let asked = 0
  const browser = { persist: async () => (asked++, false) }
  const { slot } = slotOn(d, storage, browser)
  await slot.afterHeat()
  assert.equal(await slot.backup(), null)
  assert.equal(asked, 0, 'there is nothing to keep yet')
  await slot.recordHeat(syntheticHeat(0, random(2)))
  assert.equal(asked, 0)
  assert.ok(await slot.backup())
  assert.ok(await slot.backup())
  assert.equal(asked, 1)
  await close(slot)
  const later = slotOn(d, storage, browser)
  assert.ok(await later.slot.backup())
  assert.equal(asked, 1, 'once per browser profile')
  await close(later.slot)
})

test('a profile and a career from before every visit had Relate load as they were', async () => {
  // As the last release with ?relate=1 wrote it: its reminder is gone, but not the flag it left.
  const profile =
    '{"version":2,"rider":"rider-03","unlocks":["bib-hidden-lake"],"medals":{"rising-wolf":"gold"},"circuit":null,' +
    '"challenges":{},"onboarding":{"persist":true,"career":true,"history-durable":true,"backup":true},' +
    '"sightings":{},"range":{}}'
  const storage = localStorage()
  storage.setItem('glacier.profile.v1', profile)
  const d = device()
  const last = slotOn(d, localStorage())
  for (let i = 0; i < 11; i++) await last.slot.recordHeat(syntheticHeat(i, random(i)))
  await close(last.slot)
  let asked = 0
  const { slot, notices } = slotOn(d, storage, { persist: async () => (asked++, true) })
  await slot.afterHeat()
  assert.equal((await slot.holds()).heats, 11)
  await slot.recordHeat(syntheticHeat(11, random(11)))
  assert.ok(await slot.backup())
  assert.deepEqual(notices, [])
  assert.equal(asked, 0, 'the browser was asked then')
  assert.deepEqual(JSON.parse(storage.getItem('glacier.profile.v1')), JSON.parse(profile))
  await close(slot)
})

// What else the game keeps in the browser (ADR 0034, ADR 0047), which a deletion must not touch.
const KEPT = { 'rush.best.rising-wolf': '91.2', 'rush.tour': '{"sites":["hidden-lake"]}' }

for (const kind of ['durable', 'memory'])
  test(`deleting a ${kind} career empties it for good and leaves everything else`, async () => {
    const storage = localStorage()
    for (const [key, value] of Object.entries(KEPT)) storage.setItem(key, value)
    const d = device({ durable: kind === 'durable' })
    let dropped = 0
    d.dropDurable = async () => dropped++
    // A copy that a visit without the durable store left behind.
    if (kind === 'durable') d.idb.record = structuredClone(SMALL)
    const first = slotOn(d, storage)
    const next = random(7)
    for (let i = 0; i < 3; i++) await first.slot.recordHeat(syntheticHeat(i, next))
    const profile = storage.getItem('glacier.profile.v1')
    assert.deepEqual(kinds(storage), [kind])
    // The other kind of store kept heats on another visit. They go too.
    storage.setItem(HISTORY_KEY, '["memory","durable"]')
    const held = await first.slot.holds()
    assert.deepEqual([held.heats, held.empty], [3, false])
    assert.deepEqual(await first.slot.clear(), { left: false })
    assert.deepEqual(await first.slot.holds(), { heats: 0, riders: 0, empty: true })
    assert.deepEqual(kinds(storage), [], 'neither kind is watched for')
    assert.equal(d.idb.record, null)
    // The fallback cannot open the durable store, so it removes the files a past visit left there.
    assert.equal(dropped, kind === 'memory' ? 1 : 0)
    await close(first.slot)

    // The next visit finds it empty and does not blame the browser.
    const second = slotOn(d, storage)
    const career = await second.slot.open()
    assert.deepEqual([career.status, career.readOnly], [kind, false])
    assert.equal((await career.call('career.counts'))[0].heats, 0)
    assert.deepEqual(second.notices, [])
    for (const [key, value] of Object.entries(KEPT)) assert.equal(storage.getItem(key), value)
    assert.equal(storage.getItem('glacier.profile.v1'), profile)
    assert.deepEqual(await nextVisit(storage, device({ durable: kind !== 'durable' })), [])

    // The career goes on from there.
    assert.equal(await second.slot.recordHeat(syntheticHeat(5, next)), 1)
    career.close()
    const third = slotOn(d, storage)
    assert.equal((await third.slot.holds()).heats, 1)
    await close(third.slot)
  })

test('a page closed before the answer to a deletion leaves no notice for the next visit', async () => {
  const storage = localStorage()
  const d = device()
  // A page that is gone stores nothing more.
  let gone = false
  const first = slotOn(d, { ...storage, setItem: (k, v) => gone || storage.setItem(k, v) })
  await first.slot.recordHeat(syntheticHeat(0, random(1)))
  // The store is empty by the time its other copy goes, which the page does not live to hear.
  const { clear } = d.idb
  const emptied = new Promise((resolve) => (d.idb.clear = () => (resolve(), new Promise(() => {}))))
  first.slot.clear()
  await emptied
  gone = true
  await close(first.slot)
  d.idb.clear = clear
  assert.deepEqual(await nextVisit(storage, d), [])
})

test('a deletion that fails says so, and the watch for a cleared career goes on', async () => {
  const storage = localStorage()
  const d = device()
  const { slot } = slotOn(d, storage)
  await slot.recordHeat(syntheticHeat(0, random(1)))
  storage.setItem(HISTORY_KEY, '["durable","memory"]')
  d.handle.reset = () => {
    throw new Error('The store would not empty')
  }
  assert.deepEqual(await slot.clear(), { error: 'The store would not empty' })
  assert.deepEqual(kinds(storage), ['durable', 'memory'])
  assert.equal((await slot.holds()).heats, 1)
  await close(slot)
  assert.deepEqual(await nextVisit(storage), [NOTICES.lost])
})

// A profile as the last release with ?relate=1 kept it, which watched for a cleared career with flags.
const flagged = (...names) => ({
  version: 2,
  onboarding: { career: true, ...Object.fromEntries(names.map((name) => ['history-' + name, true])) },
})

test('a deletion holds against a profile that another tab or another browser brings back', async () => {
  const storage = localStorage()
  const d = device()
  const first = slotOn(d, storage)
  await first.slot.recordHeat(syntheticHeat(0, random(1)))
  const other = slotOn(d, storage)
  assert.deepEqual(await first.slot.clear(), { left: false })
  await close(first.slot)
  // The other tab finishes a run and saves the profile it has had open since before.
  other.profile.data.onboarding['history-durable'] = true
  other.profile.save()
  assert.deepEqual(await nextVisit(storage, d), [])
  // A profile file from before the deletion, or from a browser with a career of its own.
  const file = JSON.stringify({ format: 'glacier-rush-profile', version: 2, profile: flagged('durable') })
  slotOn(d, storage).profile.import(file)
  assert.deepEqual(await nextVisit(storage, d), [])
  // The same where Relate has never been on, as with data saver.
  const fresh = localStorage()
  new Profile({ storage: fresh, courses: [], siteIds: [] }).import(file)
  assert.deepEqual(await nextVisit(fresh), [])
})

test('what an earlier version knew of the career in this browser is taken over once', async () => {
  for (const names of [['durable'], ['memory'], ['durable', 'memory'], []]) {
    const storage = localStorage()
    const old = new Profile({ storage, courses: [], siteIds: [] })
    old.data.onboarding = flagged(...names).onboarding
    // A file of another browser says nothing of this one's.
    const file = JSON.stringify({ format: 'glacier-rush-profile', version: 2, profile: flagged('memory') })
    old.import(file)
    const profile = storage.getItem('glacier.profile.v1')
    const lost = names.includes('durable') ? [NOTICES.lost] : []
    assert.deepEqual(await nextVisit(storage), lost, names.join())
    assert.deepEqual(
      kinds(storage),
      names.filter((name) => name !== 'durable'),
    )
    assert.equal(storage.getItem('glacier.profile.v1'), profile, 'the profile stays as it is')
    assert.deepEqual(await nextVisit(storage), [], 'the flag in it is not read again')
  }
})

test('a deletion takes the flags with it that an earlier version would blame the browser by', async () => {
  const storage = localStorage()
  const old = new Profile({ storage, courses: [], siteIds: [] })
  old.data.onboarding = flagged('durable', 'memory').onboarding
  old.save()
  const { slot } = slotOn(device(), storage)
  await slot.recordHeat(syntheticHeat(0, random(1)))
  const flags = () => JSON.parse(storage.getItem('glacier.profile.v1')).onboarding
  assert.equal(flags()['history-durable'], true)
  assert.deepEqual(await slot.clear(), { left: false })
  assert.deepEqual(flags(), { career: true })
  await close(slot)
})

test('a deletion waits for the heat that is being written, and takes it too', async () => {
  const d = device()
  const { slot } = slotOn(d, localStorage())
  await slot.open()
  const written = slot.recordHeat(syntheticHeat(0, random(1)))
  const deleted = slot.clear()
  assert.equal(await written, 1)
  assert.deepEqual(await deleted, { left: false })
  assert.equal((await slot.holds()).empty, true)
  await close(slot)
})

test('a deletion refuses while another tab holds the career, and works once that tab is closed', async () => {
  const d = device()
  const holder = slotOn(d, localStorage())
  await holder.slot.recordHeat(syntheticHeat(0, random(1)))
  const other = slotOn(d, localStorage())
  assert.match((await other.slot.clear()).error, /^Another tab holds the career\./)
  assert.match((await other.slot.holds()).error, /^Another tab holds the career\./)
  assert.equal(other.lines.at(-1), 'Another tab holds the career.')
  assert.equal((await holder.slot.holds()).heats, 1, 'nothing was deleted')
  await close(holder.slot)
  assert.equal((await other.slot.holds()).heats, 1)
  assert.deepEqual(await other.slot.clear(), { left: false })
  assert.equal((await other.slot.holds()).heats, 0)
  await close(other.slot)
})

test('a deletion says when an older copy would not go, and replaces one that would not load', async () => {
  const stuck = { ...device(), idb: memoryIdb({ failClear: true }) }
  const first = slotOn(stuck, localStorage())
  await first.slot.recordHeat(syntheticHeat(0, random(1)))
  assert.deepEqual(await first.slot.clear(), { left: true })
  const rest = await first.slot.holds()
  assert.deepEqual([rest.heats, rest.empty], [0, false], 'there is something left to try again for')
  await close(first.slot)
  // An unreadable dump is kept and never saved over, until the player deletes the career.
  const broken = device({ durable: false })
  broken.idb.record = { format: SHAPE.format, schema: 1, nodes: [], rels: [] }
  const second = slotOn(broken, localStorage())
  assert.equal((await second.slot.open()).saved, false)
  assert.equal((await second.slot.holds()).empty, false, 'the dump that would not load is still there')
  assert.deepEqual(await second.slot.clear(), { left: false })
  assert.equal(broken.idb.record, null)
  assert.equal(second.lines.at(-1), 'Career saved in this browser.')
  await second.slot.recordHeat(syntheticHeat(0, random(1)))
  assert.ok(broken.idb.record, 'and the next heat is saved')
  await close(second.slot)
})

test('a heat or restore that IndexedDB failed to save raises no loss notice at the next visit', async () => {
  const storage = localStorage()
  // The memory fallback, whose IndexedDB save fails (a full quota): the heats last this tab only.
  const failing = { ...device({ durable: false }), idb: memoryIdb({ failSave: true }) }
  const first = slotOn(failing, storage)
  await first.slot.recordHeat(syntheticHeat(0, random(4)))
  const career = await first.slot.open()
  assert.equal(career.saved, false)
  assert.equal((await career.call('career.counts'))[0].heats, 1)
  assert.equal((await first.slot.restore(JSON.stringify(SMALL))).counts.heats, 2)
  career.close()
  assert.deepEqual(kinds(storage), [])
  // The next visit's memory career opens empty, as it always would have: nothing was cleared.
  const next = slotOn(device({ durable: false }), storage)
  await close(next.slot)
  assert.deepEqual(next.notices, [])
})

// Just enough of the DOM for the settings block: elements that keep their children and props.
class FakeElement {
  constructor(tag) {
    Object.assign(this, { tag, children: [], hidden: false, disabled: false, textContent: '' })
  }
  append(...children) {
    this.children.push(...children)
  }
  after(...siblings) {
    this.siblings = siblings
  }
  setAttribute(name, value) {
    this[name] = value
  }
  focus() {
    document.activeElement = this
  }
  click() {
    this.onclick?.()
  }
}

// The settings block in an open dialog. press(id) resolves once the press has done its work. escape()
// is what the browser does with the key: it closes the dialog unless something prevents it.
function settingsOn(t, slot) {
  globalThis.document = { createElement: (tag) => new FakeElement(tag), activeElement: null }
  t.after(() => delete globalThis.document)
  const heard = { cancel: [], close: [] }
  const dialog = {
    open: true,
    addEventListener: (type, listener) => heard[type].push(listener),
    close() {
      dialog.open = false
      for (const listener of heard.close) listener()
    },
    escape() {
      let prevented = false
      const event = { target: dialog, preventDefault: () => (prevented = true) }
      for (const listener of heard.cancel) listener(event)
      if (!prevented) dialog.close()
    },
  }
  const after = Object.assign(new FakeElement('p'), { closest: () => dialog })
  const panel = careerSettings(slot, after)
  const [, actions, picker, question, confirm, status] = after.siblings
  const buttons = new Map([...actions.children, ...confirm.children].map((b) => [b.id, b]))
  return {
    dialog,
    panel,
    picker,
    question,
    button: (id) => buttons.get(id),
    press: (id) => buttons.get(id).onclick(),
    says: () => status.textContent,
    asks: () => (question.hidden && confirm.hidden ? null : question.textContent),
    focused: () => document.activeElement?.id,
  }
}

test('a second file that fails its check drops the question the first file raised', async (t) => {
  const restored = []
  const slot = {
    check: async (text) =>
      text === 'good'
        ? { ok: true, heats: 3, riders: 2, current: { heats: 1, riders: 1 } }
        : { ok: false, reason: 'This file is not a career backup.' },
    restore: async (text) => (restored.push(text), { counts: { heats: 3, riders: 2 } }),
  }
  const s = settingsOn(t, slot)
  const pick = (text) => s.picker.onchange({ target: { files: [{ text: async () => text }] } })
  await pick('good')
  assert.match(s.asks(), /1 heat and 1 rider.*3 heats and 2 riders/)
  // Without answering, the player picks a broken file.
  await pick('broken')
  assert.equal(s.says(), 'This file is not a career backup.')
  assert.equal(s.asks(), null)
  await s.press('careerYes')
  assert.deepEqual(restored, [], 'Replace does not restore the earlier file')
  assert.equal(s.says(), 'This file is not a career backup.')
})

// A slot whose career holds three heats, until told otherwise.
function heldCareer() {
  const slot = {
    cleared: 0,
    held: { heats: 3, riders: 8, empty: false },
    result: { left: false },
    holds: async () => slot.held,
    clear: async () => (slot.cleared++, slot.result),
  }
  return slot
}

test('the settings delete the career only once the player confirms', async (t) => {
  const slot = heldCareer()
  const s = settingsOn(t, slot)
  assert.equal(s.asks(), null)
  await s.press('deleteCareer')
  assert.match(s.asks(), /^Delete the career history .*3 heats and 8 riders/)
  const [erase, yes, no] = ['deleteCareer', 'careerYes', 'careerNo'].map(s.button)
  assert.deepEqual([yes.textContent, no.textContent], ['Delete history', 'Keep history'])
  assert.deepEqual([erase.className, yes.className, !!no.className], ['quiet', 'quiet', false])
  assert.equal(s.focused(), 'careerNo', 'a press that repeats keeps the history')
  s.press('careerNo')
  assert.equal(s.asks(), null)
  await s.press('careerYes')
  assert.equal(slot.cleared, 0)
  await s.press('deleteCareer')
  await s.press('careerYes')
  assert.equal(slot.cleared, 1)
  assert.equal(s.says(), 'Career history deleted.')
  await s.press('careerYes')
  assert.equal(slot.cleared, 1, 'one answer, one deletion')
  slot.result = { left: true }
  await s.press('deleteCareer')
  await s.press('careerYes')
  assert.match(s.says(), /older copy in this browser would not go/)
  slot.result = { error: 'The career is unavailable.' }
  await s.press('deleteCareer')
  await s.press('careerYes')
  assert.equal(s.says(), slot.result.error, 'a deletion that failed is not called done')
  slot.held = { error: 'Another tab holds the career. Close it, then delete the history here.' }
  await s.press('deleteCareer')
  assert.equal(s.says(), slot.held.error)
  assert.equal(s.asks(), null)
})

test('Escape keeps the history, and no question waits for the next look at the settings', async (t) => {
  const slot = heldCareer()
  const s = settingsOn(t, slot)
  await s.press('deleteCareer')
  s.dialog.escape()
  assert.deepEqual([s.asks(), s.says(), s.dialog.open], [null, 'Career kept.', true])
  assert.equal(s.focused(), 'deleteCareer')
  s.dialog.escape()
  assert.equal(s.dialog.open, false, 'with no question open it closes the settings')
  // Closed some other way, with the question open or on its way.
  s.dialog.open = true
  await s.press('deleteCareer')
  assert.ok(s.asks())
  s.dialog.close()
  assert.equal(s.asks(), null)
  s.dialog.open = true
  const asking = s.press('deleteCareer')
  s.dialog.close()
  await asking
  assert.equal(s.asks(), null)
  assert.equal(slot.cleared, 0)
})

test('the settings say when they work and when there is nothing to delete', async (t) => {
  const slot = heldCareer()
  slot.held = { heats: 0, riders: 0, empty: true }
  const s = settingsOn(t, slot)
  s.panel.line('Career saved on this device.')
  const looking = s.press('deleteCareer')
  assert.equal(s.says(), 'Opening career history…')
  await looking
  assert.deepEqual([s.asks(), s.says()], [null, 'There is no career history to delete.'])
  slot.held = heldCareer().held
  const asking = s.press('deleteCareer')
  await asking
  assert.deepEqual([!!s.asks(), s.says()], [true, 'Career saved on this device.'])
})
