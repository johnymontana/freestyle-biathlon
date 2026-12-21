import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { assertBudget, isWasmTrap, loadEngine, rows } from '../scripts/relate/engine.mjs'
import { simulate } from '../scripts/relate/heat-runner.mjs'
import { intentLog, eventCount, eventKinds, loadIntents } from '../src/relate/statements/capture.js'
import { heatReport, loadCapture } from '../scripts/relate/load-capture.mjs'
import { readFileSync } from 'node:fs'
import { makeCourse } from '../src/geo.js'
import { FORMATS, heatOptions } from '../src/formats.js'
import { startHeat } from '../src/rivals/field.js'
import { v2 } from '../src/rivals/policy.js'
import {
  browserFamily,
  buildId,
  captureEnabled,
  captureHeat,
  captureText,
  readCapture,
  workerBuild,
} from '../src/heat-capture.js'
import { read } from './count.js'
import { grid } from './grid.js'

globalThis.__RELATE__ = false
const { createEngine } = await import('../src/relate/engine.js')
const { closeHeatGraph, flush, openHeatGraph } = await import('../src/relate/heat-graph.js')

const relate = await loadEngine()
const risingWolf = makeCourse(grid, 'rising-wolf')
// An eight-rider heat of about 100 s, raced as a Quick Run heat races its rivals.
const { heat } = simulate(risingWolf, { seed: 3, riders: 8, policy: 'rival', rules: '2' })
// The player is the first rider here, so the bulk load writes a player rider too.
heat.player = heat.riders[0]
const capture = readCapture(captureText(captureHeat(heat, { build: 'test' })))

// Everything a heat graph holds, in a form two graphs can be compared by: every property of every
// node, each event's links, and a count of relationships by type.
function dump(db) {
  return {
    events: read(
      db,
      `MATCH (e:Event)-[:BY]->(r:Rider)
       RETURN properties(e) AS event, r.id AS rider,
         COLLECT { MATCH (p:Event)-[:NEXT]->(e) RETURN p.seq } AS prev,
         COLLECT { MATCH (e)-[:PASSED]->(b:Rider) RETURN b.id } AS passed
       ORDER BY e.seq`,
    ),
    last: read(db, 'MATCH (r:Rider)-[:LAST]->(e:Event) RETURN r.id AS rider, e.seq AS seq ORDER BY rider'),
    splits: read(
      db,
      `MATCH (s:Split)-[:OF]->(r:Rider)
       RETURN properties(s) AS split, r.id AS rider ORDER BY s.mark, rider`,
    ),
    riders: read(db, 'MATCH (r:Rider) RETURN properties(r) AS rider ORDER BY r.id'),
    links: read(db, 'MATCH ()-[x]->() RETURN type(x) AS type, count(*) AS n ORDER BY type'),
    labels: read(db, 'MATCH (n) RETURN labels(n) AS labels, count(*) AS n ORDER BY n'),
  }
}

test('a loaded capture is the graph the heat builds as it races (#64)', async () => {
  const engine = createEngine({ RelateDb: relate.RelateDb, isWasmTrap })
  const live = await openHeatGraph(engine, heat)
  assert.equal(await flush(live), true)
  const db = loadCapture(relate, capture)
  try {
    const want = dump(live.handle)
    const got = dump(db)
    assert.equal(got.events.length, heat.events.length)
    assert.ok(heat.events.filter((e) => e.kind === 'overtake').length >= 2)
    assert.deepEqual(got, want)
  } finally {
    db.free()
    await closeHeatGraph(live)
  }
})

test('the heat report counts every event and reads the standard queries', () => {
  const db = loadCapture(relate, capture)
  try {
    const report = heatReport(db, capture)
    assert.equal(report.events, capture.events.length)
    assert.equal(
      report.kinds.reduce((n, k) => n + k.n, 0),
      capture.events.length,
    )
    assert.equal(report.standings.length, 8)
    assert.equal(report.gaps.length, 8)
    assert.ok(report.passes.length > 0)
    assert.equal(report.timeline.length, heat.events.filter((e) => e.rider === heat.player.id).length)
  } finally {
    db.free()
  }
})

test(`loading a capture of ${capture.events.length} events stays within budget`, () => {
  assert.ok(capture.events.length >= 500)
  assertBudget('loadCapture', () => loadCapture(relate, capture).free(), 60, { samples: 5, warmup: 1 })
})

test('the script loads a capture and its event count matches', () => {
  const dir = mkdtempSync(join(tmpdir(), 'capture-'))
  try {
    const file = join(dir, 'heat.json')
    writeFileSync(file, captureText(capture))
    const out = spawnSync(process.execPath, ['scripts/relate/load-capture.mjs', file, '--json'], {
      encoding: 'utf8',
    })
    assert.equal(out.status, 0, out.stderr)
    assert.equal(JSON.parse(out.stdout).events, capture.events.length)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('capture is on only with ?capture=1', () => {
  assert.equal(captureEnabled('?run=13&rivals=7&capture=1'), true)
  for (const search of ['', '?capture', '?capture=0', '?capture=true', '?rivals=7'])
    assert.equal(captureEnabled(search), false, search)
})

test('the browser family is all a capture keeps of the user agent', () => {
  const agents = {
    chrome:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    safari:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
    firefox: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.7; rv:133.0) Gecko/20100101 Firefox/133.0',
    edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
    other: 'curl/8.7.1',
  }
  for (const [family, ua] of Object.entries(agents)) assert.equal(browserFamily(ua), family)
  assert.equal(browserFamily(), 'other')
})

test('the build id comes from the controlling service worker, the deployed sw.js, or the fallback', async () => {
  assert.equal(await buildId('dev', { serviceWorker: undefined }), 'dev')
  assert.equal(await buildId('web', { serviceWorker: { controller: null } }), 'web')
  const answering = {
    controller: {
      postMessage: (message, [port]) => message.type === 'build' && port.postMessage({ build: 'abc123' }),
    },
  }
  assert.equal(await buildId('web', { serviceWorker: answering }), 'abc123')
  const silent = { controller: { postMessage: () => {} } }
  assert.equal(await buildId('web', { serviceWorker: silent, wait: 20 }), 'web')
  // With no worker in control, the web build reads the id the deployed worker would use.
  const sw = 'const BUILD_ID="0123456789abcdef", FILES=[];\n'
  const none = { controller: null }
  assert.equal(await buildId('web', { serviceWorker: none, read: async () => sw }), '0123456789abcdef')
  assert.equal(await buildId('web', { serviceWorker: none, read: async () => '<!doctype html>' }), 'web')
  assert.equal(await buildId('web', { serviceWorker: none, read: async () => null }), 'web')
  const offline = async () => {
    throw new TypeError('Failed to fetch')
  }
  assert.equal(await buildId('web', { serviceWorker: none, read: offline }), 'web')
  assert.equal(workerBuild(sw), '0123456789abcdef')
})

// Each event format's start and heat (#193), with shoves that log actor and victim (#147). The
// game races policy v2 with the director (#153) under rules 2 in a heat with rivals, which has shoves, so the file holds every event kind main can log.
test('a capture holds a policy v2 heat in every event format, shoves and knockdowns included', () => {
  const logan = makeCourse(grid, 'logan-pass')
  const lines = JSON.parse(readFileSync(new URL('../src/assets/lines/logan-pass.json', import.meta.url)))
  for (const f of FORMATS.filter((f) => !f.solo)) {
    const setup = heatOptions(f, { lines, rules: '2' })
    const heat = startHeat(logan, 3, {
      seed: 7,
      rules: '2',
      policy: v2,
      lines,
      difficulty: 'hard',
      heat: setup,
    })
    const keys = new Set(['KeyW'])
    while (heat.player.race.phase !== 'ski' || heat.player.race.elapsed < 4) heat.update(1 / 60, keys, 0)
    // A shove that brings the player down, then a little more racing.
    const [a] = heat.riders.filter((r) => r !== heat.player)
    heat.player.race.air = null
    heat.player.race.balance = 0
    heat.landShove(a, heat.player, 1)
    for (let k = 0; k < 20 * 60; k++) heat.update(1 / 60, keys, 0)
    const kinds = new Set(heat.events.map((e) => e.kind))
    for (const kind of ['shove', 'knockdown', 'fall']) assert.ok(kinds.has(kind), `${f.id}: no ${kind}`)
    const capture = captureHeat(heat, {
      build: 'test',
      policy: 'v2',
      event: f.id,
      circuitDifficulty: 'hard',
      difficulty: 'hard',
      penalties: setup.penalties,
    })
    const back = readCapture(captureText(capture))
    assert.deepEqual(back, capture, f.id)
    assert.equal(back.race, f.heat)
    assert.equal(back.start.type, f.start, f.id)
    assert.deepEqual(
      [back.event, back.circuitDifficulty, back.difficulty, back.penalties],
      [f.id, 'hard', 'hard', f.misses],
    )
    const knock = back.events.find((e) => e.kind === 'knockdown')
    assert.deepEqual([knock.actor, knock.victim], [a.id, heat.player.id])
    assert.throws(
      () =>
        readCapture({
          ...back,
          events: back.events.map((e) => (e === knock ? { ...e, actor: 'ghost' } : e)),
        }),
      /actor names rider ghost/,
    )
    const db = loadCapture(relate, back)
    try {
      assert.equal(heatReport(db, back).events, back.events.length, f.id)
    } finally {
      db.free()
    }
  }
})

test('format 2 preserves minded turns in order across batches and still loads format 1', () => {
  const silent = Object.assign(Object.create(heat), { intents: [] })
  assert.equal(captureHeat(silent, { policy: 'v2' }).policy, 'v2')
  silent.minded = true
  assert.equal(captureHeat(silent, { policy: 'v2' }).policy, 'mind')
  const rider = heat.riders[1].id
  const intents = Array.from({ length: 501 }, (_, tick) => ({
    tick,
    t: tick / 90,
    rider,
    ...(tick % 2
      ? { tactic: null, reason: 'rule' }
      : { tactic: 'settle', lane: 0, target: null, expiry: tick / 90 + 1, reason: 'hazard' }),
  }))
  Object.assign(intents[500], { reason: 'recall', action: 'brake' })
  const file = captureHeat(Object.assign(Object.create(heat), { intents }), { policy: 'v2' })
  assert.equal(file.format, 2)
  assert.equal(file.policy, 'mind')
  assert.notEqual(file.intents[0], intents[0])
  assert.deepEqual(readCapture(captureText(file)).intents, intents)
  assert.throws(() => readCapture({ ...file, intents: [{ rider, target: 'ghost' }] }), /rider ghost/)
  const db = loadCapture(relate, file)
  try {
    const report = heatReport(db, file)
    assert.equal(report.events, heat.events.length)
    assert.deepEqual(
      report.intents,
      intents.map((it, seq) => ({ seq, lane: null, target: null, expiry: null, action: null, ...it })),
    )
  } finally {
    db.free()
  }
  const old = { ...capture, format: 1 }
  delete old.intents
  const legacy = readCapture(captureText(old))
  const older = loadCapture(relate, legacy)
  try {
    assert.deepEqual(heatReport(older, legacy).intents, [])
  } finally {
    older.free()
  }
})

test('format 2 reads and writes 500 intentions within the catalog budgets', () => {
  const intents = Array.from({ length: 500 }, (_, seq) => ({
    seq,
    tick: seq,
    t: seq / 90,
    rider: capture.riders[seq % 8].id,
    tactic: 'settle',
    reason: 'hazard',
    lane: 0,
    target: null,
    expiry: 1 + seq / 90,
  }))
  const db = loadCapture(relate, { ...capture, intents })
  try {
    for (const statement of [intentLog, eventCount, eventKinds])
      assertBudget(statement.name, () => rows(db, statement), statement.budgetMs, { samples: 10, warmup: 2 })
    assertBudget(loadIntents.name, () => rows(db, loadIntents, { intents }), loadIntents.budgetMs, {
      samples: 5,
      warmup: 1,
    })
  } finally {
    db.free()
  }
})
