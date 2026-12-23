// Rider minds in real time (#430, work 2): heats of eight minds against the real race worker, on a page
// that draws no scene and so can keep 60 or 30 draws a second. Each heat is written to a file as a trace
// (scripts/relate/turn-trace.mjs) with a measure beside it, then checked: Node must race the same heat from
// the intents it recorded. Late turns and committed records are judged here at 4x and 30 draws (#430,
// decision 18). Not part of `pnpm test`: it needs a browser and as long as the heats take. For example
//   THROTTLE=4 DRAWS=30 TURNS=5 RULES=3 COURSES=rising-wolf SEEDS=1,2,3 PACE_OUT=<dir> \
//     node --test tests/browser/pace.spec.js
// THROTTLE slows the page and the race worker, which above 1 runs in a renderer of its own;
// SLOW_RACE_WORKER=1 puts it there at 1 too. RACE_SECONDS stops each heat early, on its own clock. With no
// COURSES or SEEDS it races one short heat to show that the page works.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism, cpus, tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { makeCourse } from '../../src/geo.js'
import { Heat } from '../../src/heat.js'
import { tapedMinds } from '../../src/relate/minds.js'
import { fieldLoop } from '../../scripts/relate/field-loop.mjs'
import { grid, heatSetup } from '../../scripts/relate/heat-runner.mjs'
import { checkTrace, compareTraces, traceWriter } from '../../scripts/relate/turn-trace.mjs'
import { calibrate, raceFrame } from './race-worker-cpu.js'

const root = fileURLToPath(new URL('../../', import.meta.url))
const env = process.env
const list = (text) => text.split(',').filter(Boolean)
const SMOKE = !env.COURSES && !env.SEEDS
const THROTTLE = Number(env.THROTTLE ?? 1)
const FPS = Number(env.DRAWS ?? 30)
const RATE = Number(env.TURNS ?? 5)
const RULES = env.RULES ?? '3'
const COURSES = list(env.COURSES ?? 'rising-wolf')
const SEEDS = list(env.SEEDS ?? '1').map(Number)
const SECONDS = env.RACE_SECONDS ? Number(env.RACE_SECONDS) : SMOKE ? 20 : null
const FRAME = THROTTLE > 1 || env.SLOW_RACE_WORKER === '1'
const RIDERS = 8

// Clear of the ports the other browser specs use.
const port = 4193
const origin = `http://127.0.0.1:${port}/`
const harness = origin + 'tests/browser/pace.html'
const WAIT = 1_800_000

// A page keeps real time if few of its draws took much longer than they should.
const LONG_DRAW = 1.5
const LONG_SHARE = 0.05
// Seconds of countdown a race starts with, in src/race.js.
const START_COUNT = 3
// The marks of #430.
const LATE_SHARE = 0.02
const COMMIT_SHARE = 0.9
const FINISHED_TURNS = 150
const JUDGED = THROTTLE === 4 && FPS === 30

const settings = `${THROTTLE}x CPU, ${FPS} draws and ${RATE} turns a second, rules ${RULES}`
const share = (n, of) => (of ? n / of : null)
const percent = (v) => (v === null ? 'none' : (100 * v).toFixed(2) + '%')
const quantile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]
const sorted = (values) => values.toSorted((a, b) => a - b)
const sum = (values) => values.reduce((a, b) => a + b, 0)
function spread(values) {
  const s = sorted(values)
  if (!s.length) return 'none'
  const [mid, p95, max] = [quantile(s, 0.5), quantile(s, 0.95), s.at(-1)].map((v) => v.toFixed(2))
  return `${s.length} median ${mid} p95 ${p95} max ${max}`
}

// Whether draws of `deltas` seconds each kept `fps` a second.
function keptTime(deltas, fps) {
  const long = deltas.filter((d) => d > LONG_DRAW / fps).length
  return {
    ok: long / deltas.length <= LONG_SHARE,
    draws: deltas.length,
    fps: deltas.length / sum(deltas),
    long,
    longShare: long / deltas.length,
    longestMs: 1000 * Math.max(...deltas),
  }
}

test('a heat is refused once more than 5% of its draws are long', () => {
  const deltas = (long, fps) => Array.from({ length: 100 }, (_, i) => (i < long ? LONG_DRAW + 0.01 : 1) / fps)
  for (const fps of [60, 30]) {
    assert.equal(keptTime(deltas(6, fps), fps).ok, false)
    assert.equal(keptTime(deltas(4, fps), fps).ok, true)
  }
})

const timedOut = (error) => / query timed out after /.test(error ?? '')
const isDecision = ({ op, name }) => op === 'call' && (name === 'mind.turn' || name === 'mind.turnAhead')

// Gives each message of the measure what the messages and draws around it say. stopped: its statement ran
// into the time limit. attempt: 2 where the page repeats a stopped decision read, which it does at once
// and with the same parameters. free: its answer found the page neither in a draw nor at another answer.
function complete(trace, measure) {
  const last = new Map()
  const { draws } = measure
  const handled = sorted(measure.messages.map((m) => m.handled).filter((t) => t !== null))
  for (const [i, m] of trace.messages.entries()) {
    const more = measure.messages[i]
    more.stopped = timedOut(m.error)
    more.attempt = 1
    const { ended } = m
    more.free =
      ended !== null &&
      m.gap !== null &&
      !draws.slice(m.draw < 0 ? 0 : m.draw, m.gap + 1).some((d) => ended < d.end && more.handled > d.at) &&
      !handled.some((t) => t > ended && t < more.handled)
    if (!isDecision(m)) continue
    const before = last.get(m.graph)
    if (before?.more.stopped && before.more.attempt === 1 && before.digest === m.digest) more.attempt = 2
    last.set(m.graph, { more, digest: m.digest })
  }
}

// What a recording must hold for it to be used -> what is wrong with it, in words.
function incomplete(trace, measure) {
  const wrong = []
  const need = (ok, what) => ok || wrong.push(what)
  const { counts, messages } = trace
  const { records } = counts
  need(measure.stats.worker === true, 'the race engine did not run in a worker')
  need(measure.stats.failed === false, 'the race engine stopped')
  const { late, ticks, count: left } = measure.loading
  need(!late, 'a message sent before the race was still open when it began')
  need(ticks === 0 && left === START_COUNT, `the trace began ${ticks} ticks and ${left} s from the Go`)
  need(measure.messages.length === messages.length, 'the measure and the trace count other messages')
  for (const [i, m] of messages.entries())
    need(
      m.gap !== null && m.began !== null && m.ended !== null,
      `message ${i} (${m.name}) is open at the end`,
    )
  const still = trace.finishes.filter((f) => f.time === null).length
  need(SECONDS || !still, `${still} riders had not finished`)
  const verdicts = records.committed + records.failed + records.empty + records.unread
  need(verdicts === counts.finished, `${verdicts} verdicts for ${counts.finished} finished turns`)
  const reads = messages.flatMap((m, i) => (isDecision(m) ? [measure.messages[i]] : []))
  const count = (what, n, expected) => need(n === expected, `${n} ${what}, not ${expected}`)
  count('first reads', reads.filter((r) => r.attempt === 1).length, counts.turns)
  count('repeated reads', reads.filter((r) => r.attempt === 2).length, counts.retries)
  const written = messages.filter((m) => m.op === 'record' && m.error === null).length
  // The answer to a record may come after the last finish; the turn has its verdict all the same.
  count('records answered', written, records.committed)
  const samples = Object.entries(measure.stats.calls).filter(([name]) => name.startsWith('mind.turn'))
  count('timed reads', sum(samples.map(([, ms]) => ms.length)), reads.length)
  return wrong
}

// Races the recorded heat again in Node, with no Relate: the same field, the same draws, and each intent
// on the tick it took effect. -> { first, text } as compareTraces gives it.
function nodeComparison(trace) {
  const { heat: about, draws, intents } = trace
  const { riders, difficulty, policy } = about.options
  const course = makeCourse(grid, about.course)
  const setup = heatSetup(course, { seed: about.seed, riders, rules: about.rules, difficulty, policy })
  const entries = setup.make()
  const heat = new Heat(course, entries, {
    seed: about.seed,
    rules: about.rules,
    start: setup.start,
    ...setup.options,
  })
  tapedMinds(heat, intents, entries.brains)
  const again = traceWriter(heat, about)
  const step = fieldLoop(heat, { player: null })
  for (const { dt, ticks } of draws) {
    again.draw(dt, ticks)
    step(dt, ticks)
  }
  return compareTraces({ ...trace, messages: [], counts: {} }, JSON.parse(JSON.stringify(again.finish())))
}

test('a draw takes the time since the last one, and none is made of no time', async () => {
  const context = await browser.newContext()
  try {
    const page = await context.newPage()
    await page.goto(harness)
    await page.waitForFunction(() => document.title === 'ready')
    const draws = await page.evaluate(() =>
      [990, 1000, 1010, 1500].map((now) => window.pace.drawBetween(1000, now)),
    )
    assert.deepEqual(draws, [
      ...[null, null],
      ...[
        { delta: 0.01, dt: 0.01, ticks: 1 },
        { delta: 0.5, dt: 0.12, ticks: 11 },
      ],
    ])
  } finally {
    await context.close()
  }
})

let server, browser, out, machine
const kept = []
const refused = []

before(async () => {
  assert.ok([60, 30].includes(FPS), 'DRAWS is 60 or 30')
  assert.ok(THROTTLE >= 1 && RATE > 0, 'THROTTLE is 1 or more and TURNS above 0')
  // Held-out seeds are for judging alone.
  assert.ok(SEEDS.length && SEEDS.every((s) => Number.isInteger(s) && s > 0 && s < 100001), 'bad SEEDS')
  assert.ok(COURSES.length, 'no COURSES')
  if (SMOKE) console.log(`No COURSES or SEEDS: one smoke heat of ${SECONDS} race seconds`)
  out = env.PACE_OUT ?? mkdtempSync(join(tmpdir(), 'pace-'))
  mkdirSync(out, { recursive: true })
  console.log(`${settings}; recordings in ${out}`)
  const vite = join(root, 'node_modules/vite/bin/vite.js')
  const args = [vite, '--host', '127.0.0.1', '--port', String(port), '--strictPort']
  server = spawn(process.execPath, args, { cwd: root, stdio: 'ignore' })
  for (let i = 0; i < 300; i++) {
    try {
      if ((await fetch(harness)).ok) break
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  browser = await chromium.launch({ args: FRAME ? ['--site-per-process'] : [] })
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
  const { version } = JSON.parse(readFileSync(join(root, 'node_modules/@relate/relate-wasm/package.json')))
  machine = {
    browser: browser.version(),
    node: process.version,
    cpus: availableParallelism(),
    model: cpus()[0]?.model ?? null,
    commit: git('rev-parse', 'HEAD') + (git('status', '--porcelain') ? '+' : ''),
    engine: version,
  }
  console.log(machine)
  // The dev server may reload its first page while it prepares the packages. That load is thrown away.
  const context = await browser.newContext()
  const page = await context.newPage()
  await page.goto(harness)
  await page.waitForFunction(() => document.title === 'ready', null, { timeout: WAIT })
  await page.evaluate(() => window.pace.spawn()).catch(() => {})
  await new Promise((resolve) => setTimeout(resolve, 2000))
  await context.close()
})

after(async () => {
  await browser?.close()
  server?.kill()
})

// Races one heat on a fresh page and worker -> { trace, measure, errors }.
async function record(course, seed) {
  const context = await browser.newContext({ viewport: { width: 480, height: 270 } })
  try {
    const page = await context.newPage()
    page.setDefaultTimeout(WAIT)
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
    await page.goto(harness)
    await page.waitForFunction(() => document.title === 'ready')
    const cdp = await context.newCDPSession(page)
    const slow = (rate) => cdp.send('Emulation.setCPUThrottlingRate', { rate })
    const pageBefore = await page.evaluate(calibrate)
    await slow(THROTTLE)
    const pageAfter = await page.evaluate(calibrate)
    const calibration = {
      page: { before: pageBefore.ms, after: pageAfter.ms, factor: pageAfter.ms / pageBefore.ms },
    }
    if (FRAME) {
      const { origin: at, ...worker } = await raceFrame(page, THROTTLE, { inspect: false })
      calibration.worker = worker
      await page.evaluate((at) => window.pace.spawn(at), at)
    } else {
      await page.evaluate(() => window.pace.spawn())
      const [worker] = page.workers()
      const [before, after] = [await worker.evaluate(calibrate), await worker.evaluate(calibrate)]
      calibration.worker = { before: before.ms, after: after.ms, factor: after.ms / before.ms }
    }
    const field = { riders: RIDERS, difficulty: 'normal', policy: 'mind', rate: RATE }
    await page.evaluate((s) => window.pace.load(s), { course, seed, rules: RULES, ...field })
    const date = new Date().toISOString()
    await page.evaluate((o) => window.pace.race(o), {
      ...{ fps: FPS, seconds: SECONDS ?? undefined, commit: machine.commit, version: machine.engine },
    })
    await slow(1)
    const [trace, measure] = (await page.evaluate(() => window.pace.take())).map((text) => JSON.parse(text))
    complete(trace, measure)
    const time = keptTime(
      measure.draws.map((d) => d.delta),
      FPS,
    )
    const about = {
      ...{ format: 1, slowdown: THROTTLE, fps: FPS, rate: RATE, worker: FRAME ? 'frame' : 'dedicated' },
      ...{ seconds: SECONDS, date, machine, calibration, time },
    }
    return { trace, measure: { ...about, ...measure }, errors }
  } finally {
    await context.close()
  }
}

// Both files of a heat, before anything is checked. The name says every setting, and if the heat is refused.
function write({ trace, measure }) {
  const { course, seed, rules } = trace.heat
  const parts = [course, 'rules' + rules, 'seed' + seed, THROTTLE + 'x', FPS + 'draws', RATE + 'turns']
  parts.push(measure.worker)
  if (SECONDS) parts.push(SECONDS + 's')
  if (!measure.time.ok) parts.push('REFUSED')
  const name = parts.join('-')
  writeFileSync(join(out, name + '.json'), JSON.stringify(trace))
  writeFileSync(join(out, name + '.measure.json'), JSON.stringify(measure))
  return name
}

function report(name, { trace, measure }) {
  const { time, calibration, clock, draws, wall, messages } = measure
  const ticks = {}
  for (const d of trace.draws) ticks[d.ticks] = (ticks[d.ticks] ?? 0) + 1
  const raced = sum(trace.draws.map((d) => d.dt))
  const { late, turns, records } = trace.counts
  console.log(name, {
    pageSlowdown: calibration.page,
    workerSlowdown: calibration.worker,
    clock: { step: clock.step, boundMs: clock.bound, driftMs: clock.drift },
    ...{ drawsPerSecond: time.fps, longDraws: percent(time.longShare), longestMs: time.longestMs },
    ...{ racedSeconds: raced, wallSeconds: wall, drawsByTicks: ticks },
    ...{ ...trace.counts, latePercent: percent(share(late, turns)) },
    commitPercent: percent(share(records.committed, records.committed + records.failed)),
    loading: measure.loading,
    ...{ messages: messages.length, waited: messages.filter((m) => !m.idle).length, stories: measure.told },
  })
  console.log('page busy ms a draw:', spread(draws.map((d) => d.busy)))
  console.log('recording ms a draw:', spread(draws.map((d) => d.own)))
  const good = trace.messages.flatMap((m, i) => (m.error === null ? [{ ...m, ...messages[i] }] : []))
  const age = (some) => spread(some.map((m) => m.handled - m.sent))
  console.log('decision answer ms:', age(good.filter(isDecision)))
  const stopped = trace.messages.flatMap((m, i) => (isDecision(m) && messages[i].stopped ? [m] : []))
  console.log('stopped reads ms at the worker:', spread(stopped.map((m) => m.ended - m.began)))
  console.log('to a free worker ms:', spread(good.filter((m) => m.idle).map((m) => m.began - m.sent)))
  console.log('back to a free page ms:', spread(good.filter((m) => m.free).map((m) => m.handled - m.ended)))
  console.log('record answer ms:', age(good.filter((m) => m.op === 'record')))
  for (const [statement, ms] of Object.entries(measure.stats.calls)) console.log(statement, spread(ms))
}

const heats = COURSES.flatMap((course) => SEEDS.map((seed) => ({ course, seed })))

for (const { course, seed } of heats)
  test(`${course}, seed ${seed}: ${settings}`, { timeout: WAIT }, async (t) => {
    // A row that cannot keep time from the start is not worth its hours.
    if (refused.length >= 2 && !kept.length) assert.fail('not raced: the first two heats were refused')
    const heat = await record(course, seed)
    const name = write(heat)
    report(name, heat)
    const { trace, measure, errors } = heat
    const { time, calibration } = measure
    if (!time.ok) {
      refused.push(name)
      assert.fail(`${time.long} of ${time.draws} draws were long: the page did not keep real time`)
    }
    checkTrace(trace)
    if (THROTTLE > 1)
      for (const [side, { factor }] of Object.entries(calibration))
        assert.ok(factor > THROTTLE / 2, `the ${side} slowed ${factor.toFixed(2)} times, not ${THROTTLE}`)
    assert.deepEqual(errors, [])
    assert.deepEqual(incomplete(trace, measure), [])
    const { first, text } = nodeComparison(trace)
    assert.equal(first, null, text)
    kept.push(trace.counts)
    t.diagnostic(`Node raced the same heat, without Relate and so with no message to compare: ${text}`)
  })

test(`late turns and committed records: ${settings}`, () => {
  assert.ok(kept.length, 'no heat to judge')
  const total = (of) => sum(kept.map(of))
  const pooled = { heats: kept.length, refused: refused.length }
  for (const key of ['turns', 'finished', 'onTime', 'late', 'missed', 'retries'])
    pooled[key] = total((c) => c[key])
  for (const key of ['committed', 'failed', 'empty', 'unread', 'dropped'])
    pooled[key] = total((c) => c.records[key])
  const late = share(pooled.late, pooled.turns)
  // Turns with nothing to record are left out of the share, not counted as commits.
  const committed = share(pooled.committed, pooled.committed + pooled.failed)
  console.log(settings, { ...pooled, latePercent: percent(late), commitPercent: percent(committed) })
  if (!JUDGED) return console.log('Reported only: the marks are judged at 4x CPU and 30 draws')
  assert.ok(pooled.finished >= FINISHED_TURNS, `only ${pooled.finished} finished turns`)
  assert.ok(late < LATE_SHARE, `${pooled.late} late decisions in ${pooled.turns} turns`)
  assert.ok(committed >= COMMIT_SHARE, `${pooled.committed} records committed, ${pooled.failed} failed`)
})
