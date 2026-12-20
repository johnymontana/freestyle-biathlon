import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { assertBudget, isWasmTrap, loadEngine } from '../scripts/relate/engine.mjs'
import { simulate } from '../scripts/relate/heat-runner.mjs'
import { heatReport, loadCapture } from '../scripts/relate/load-capture.mjs'
import { makeCourse } from '../src/geo.js'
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
