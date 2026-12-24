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
// Each heat is then replayed in Node behind the simulated worker of scripts/relate/slow-worker.mjs and must
// be the same, messages and answers included. GAME=1 does that for the built game too: run pnpm build first.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism, cpus, tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { pilotPersona } from '../../src/e2e.js'
import { lines as courseLines, makeCourse } from '../../src/geo.js'
import { Heat } from '../../src/heat.js'
import { SUBSTEP, rulesetOf } from '../../src/race.js'
import { openHeatSession } from '../../src/relate/heat-session.js'
import { LAG, openMinds, tapedMinds } from '../../src/relate/minds.js'
import { FRAME_CALL_MS, rateFor } from '../../src/relate/scheduler.js'
import { rulesFor, startHeat } from '../../src/rivals/field.js'
import { mindedField, rival } from '../../src/rivals/minded.js'
import { heatRun } from '../../src/rivals/run.js'
import { fieldLoop, storyTurn } from '../../scripts/relate/field-loop.mjs'
import { grid, heatSetup, linesFor } from '../../scripts/relate/heat-runner.mjs'
import { slowWorker } from '../../scripts/relate/slow-worker.mjs'
import { checkTrace, compareTraces, traceWriter } from '../../scripts/relate/turn-trace.mjs'
import { courseWorld, mindEngine, runMindHeat } from '../../scripts/relate/minds-runner.mjs'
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

// Proof 2 races the built game, so it runs only when asked for with GAME=1, after `pnpm build`.
const GAME = { run: 13, seed: 1, rivals: 7, seconds: Number(env.GAME_SECONDS ?? 20) }
const PLAY_GAME = env.GAME === '1'
const gamePort = 4195
const game = `http://127.0.0.1:${gamePort}/`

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
// on the tick it took effect. -> { first, text } as compareTraces gives it, messages and counts left out.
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
  return compareTraces(trace, json(again.finish()), { minds: false })
}

const json = (value) => JSON.parse(JSON.stringify(value))

// Proof 1: races the recorded heat again in Node with real queries, behind a simulated worker that gives
// each answer in its recorded gap and place, with its recorded error, `took` and page costs. A message the
// recording does not hold throws. -> compareTraces of the two, answers included.
async function replayComparison(trace) {
  const { seed, rules, course: id, options } = trace.heat
  const { riders, difficulty, policy, rate, fps } = options
  const course = makeCourse(grid, id)
  const setup = heatSetup(course, { seed, riders, rules, difficulty, policy })
  const entries = setup.make()
  const engine = await mindEngine({ worker: true })
  const world = await courseWorld(engine, course)
  try {
    const { device } = await runMindHeat(course, entries, {
      ...{ seed, rules, rate, engine, world, fps: String(fps) },
      ...{ start: setup.start, lines: setup.lines, brains: entries.brains },
      ...setup.options,
      device: { replay: trace },
    })
    const again = json(device.trace)
    const found = compareTraces(trace, again, { answers: true })
    // The tool's word is checked against the lists themselves.
    if (!found.first)
      for (const key of ['intents', 'events', 'splits', 'finishes', 'counts'])
        assert.deepEqual(again[key], trace[key], key)
    return found
  } finally {
    await world.free()
  }
}

// The recording with one answer handled a draw later than it was: of a decision that then misses its tick,
// if the heat has one, or else of one whose record went out as it came. -> { moved, i, late }
function answerMoved(trace) {
  const moved = json(trace)
  const { messages, draws } = moved
  const decisions = [...messages.keys()].filter((k) => {
    const m = messages[k]
    return isDecision(m) && m.error === null && m.gap + 1 < draws.length
  })
  const misses = ({ draw, gap }) => {
    const due = draws[draw].tick + LAG
    return draws[gap].tick < due && draws[gap + 1].tick >= due
  }
  const recorded = (k) => {
    const next = messages.slice(k + 1).find((m) => m.graph === messages[k].graph)
    return next?.op === 'record' && next.draw === messages[k].gap
  }
  const late = decisions.find((k) => misses(messages[k]))
  const i = late ?? decisions.find(recorded)
  assert.ok(i !== undefined, 'no decision with a record')
  const { gap, place } = messages[i]
  for (const m of messages) if (m.gap === gap && m.place > place) m.place--
  Object.assign(messages[i], { gap: gap + 1, place: messages.filter((m) => m.gap === gap + 1).length })
  return { moved, i, late: late !== undefined }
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

let server, preview, browser, out, machine
const kept = []
// The first heat kept, for the tests that proof 1 can fail.
let sample = null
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
  if (PLAY_GAME) {
    assert.ok(existsSync(join(root, 'dist/index.html')), 'GAME=1 races the built game: run pnpm build first')
    const args = [vite, 'preview', '--host', '127.0.0.1', '--port', String(gamePort), '--strictPort']
    preview = spawn(process.execPath, args, { cwd: root, stdio: 'ignore' })
    for (let i = 0; i < 100 && !(await fetch(game).catch(() => null))?.ok; i++)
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
  preview?.kill()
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
    t.diagnostic(`Node raced the same heat from its intents: ${text}`)
    const replayed = await replayComparison(trace)
    assert.equal(replayed.first, null, replayed.text)
    t.diagnostic(`Node replayed the heat through the simulated worker: ${replayed.text}`)
    kept.push(trace.counts)
    sample ??= trace
  })

// Runs in the game's page before its scripts: puts itself between the race client and the worker, and
// writes down each message, what it cost the page and when its answer came.
function watchGame() {
  if (window !== window.top) return
  const log = (window.paceLog = [])
  const now = { message: null, ms: 0, open: 0 }
  window.paceOpen = () => now.open
  // The client calls this where its own timer has stopped, so the copy costs the minds' budget nothing.
  window.glacierRaceProbe = {
    sample(direction, _, ms) {
      if (direction === 'receive') now.ms = ms
      else log.push({ sent: structuredClone(now.message), ms })
    },
  }
  window.Worker = new Proxy(Worker, {
    construct(Worker, args) {
      const port = new Worker(...args)
      if (!/race-worker/.test(String(args[0]))) return port
      const client = {
        postMessage(message) {
          now.message = message
          now.open++
          port.postMessage(message)
        },
        terminate: () => port.terminate(),
      }
      port.onerror = (event) => client.onerror(event)
      port.onmessageerror = (event) => client.onmessageerror(event)
      port.onmessage = (event) => {
        client.onmessage(event)
        now.open--
        const { id, error = null, took } = event.data
        log.push({ handled: id, error, took, ms: now.ms })
      }
      return client
    },
  })
}

// Proof 2: `seconds` of the built game's own stepRace, one tick a call, with the pilot as the player.
// -> what the page sent and was answered, the race as the game shows it, and the messages of the loading.
async function recordGame(seconds) {
  const context = await browser.newContext({ viewport: { width: 320, height: 180 } })
  try {
    // A level at which the riders think five times a second.
    await context.addInitScript(() =>
      localStorage.setItem('glacier.controls.v1', JSON.stringify({ quality: 1, adaptive: false })),
    )
    await context.addInitScript(watchGame)
    const page = await context.newPage()
    page.setDefaultTimeout(WAIT)
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
    await page.goto(`${game}?e2e&seed=${GAME.seed}&relate=1&rivals=${GAME.rivals}&run=${GAME.run}`)
    await page.locator('#start').click()
    await page.waitForFunction(() => window.__rush?.state()?.phase === 'count')
    const recorded = await page.evaluate(
      async ([seconds, dt]) => {
        const log = window.paceLog
        // Under ?e2e the frame loop draws and never steps the race. Software drawing would take all the
        // time there is, so the page draws no more.
        window.requestAnimationFrame = () => 0
        const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
        // The game does not wait for its heat graph or its world. This does, so that they are not opened
        // in the middle of the countdown: nothing open, and nothing new, for half a second.
        const open = window.paceOpen()
        for (let still = 0, seen = -1; still < 50; await pause(10)) {
          still = window.paceOpen() === 0 && log.length === seen ? still + 1 : 0
          seen = log.length
        }
        const loading = log.splice(0).filter((entry) => entry.sent).length
        const { phase } = window.__rush.state()
        let steps = 0
        for (; window.__rush.state().elapsed < seconds; steps++) {
          log.push({ draw: steps })
          window.__rush.advance(dt, { pilot: true })
          await pause(steps % 8)
        }
        while (window.paceOpen()) await pause(1)
        await pause(20)
        return { open, phase, steps, loading, log: log.slice(), state: window.__rush.state() }
      },
      [seconds, SUBSTEP],
    )
    return { ...recorded, errors }
  } finally {
    await context.close()
  }
}

// The game's heat built again from the parts startSki in src/main.js builds it from, stepped as its
// stepRace steps it, behind a simulated worker that answers as the game's did.
async function replayGame({ log }) {
  const course = makeCourse(grid, courseLines.find((line) => line.run === GAME.run).id)
  const lines = linesFor(course)
  const rules = rulesFor(`?rivals=${GAME.rivals}`, GAME.rivals)
  const brains = new Map()
  const { seed } = GAME
  const policy = mindedField(brains, { graded: rulesetOf(rules).range === 2 })
  const heat = startHeat(course, GAME.rivals, { seed, rules, policy, lines, difficulty: 'normal' })
  const drive = rival(pilotPersona, lines)
  // The page's log as a trace: its writer needs a heat, of which the page shows too little.
  const still = { course, seed, rules, ticks: 0, clock: 0, events: [], splits: [], riders: [] }
  const writer = traceWriter(still, { options: {} })
  for (const { draw, sent, handled, ms, ...answer } of log) {
    if (draw !== undefined) writer.draw(SUBSTEP, 1)
    else if (sent) writer.sent(sent).send = ms
    else writer.handled(handled, { ...answer, receive: ms })
  }
  const recorded = json(writer.finish())
  const engine = await mindEngine({ worker: true })
  const world = await courseWorld(engine, course)
  const sim = await slowWorker(engine, heat, { replay: recorded })
  let field, session
  try {
    field = await sim.during(
      openMinds(sim.client, heat, {
        ...{ lines, event: null, world: () => world, rate: rateFor(1), callMs: FRAME_CALL_MS, brains },
      }),
    )
    session = await sim.during(openHeatSession(sim.client, heat))
    const story = storyTurn(sim.client, heat)
    story.attach(session)
    sim.start(field.minds())
    let keys, steer
    const step = fieldLoop(heat, {
      tick: (dt) => heat.update(dt, keys, steer),
      frame: () => field.frame(),
      stop: () => field.stopTurns(),
      story: () => story.tell(),
    })
    for (const { dt, ticks } of recorded.draws) {
      await sim.draw(dt, ticks)
      // pilotInput of src/e2e.js, which makes fresh keys for each call.
      const input = { keys: new Set(), steer: 0 }
      heat.player.input = input
      drive(heat.player, heat, SUBSTEP)
      ;({ keys, steer } = heat.player.input)
      step(dt, ticks)
    }
    const replayed = json(await sim.finish(field.stats))
    return { recorded, replayed, state: json(shown(heat)), stats: field.stats }
  } finally {
    sim.stop()
    await sim.during(Promise.all([field?.close(), session?.close()]))
    sim.close()
    await world.free()
  }
}

// What window.__rush.state() gives of a heat that Node has too.
function shown(heat) {
  const race = heat.player.race
  const events = {}
  for (const { kind } of heat.events) events[kind] = (events[kind] ?? 0) + 1
  const { phase, d, elapsed, speed, tuck, hits, score } = race
  const standings = heatRun(heat).results()
  return { phase, d, elapsed, speed, tuck, hits, score, seed: heat.seed, events, standings }
}

if (PLAY_GAME)
  test('Node replays the game itself: the same messages and the same race', { timeout: WAIT }, async (t) => {
    const recorded = await recordGame(GAME.seconds)
    writeFileSync(join(out, 'game.json'), JSON.stringify(recorded))
    const { errors, phase, steps, loading, open } = recorded
    assert.deepEqual(errors, [])
    assert.equal(phase, 'count')
    const { recorded: page, replayed, state, stats } = await replayGame(recorded)
    const sent = ({ op, name, digest, graph, tx, pair, draw, gap, place, error }) =>
      json({ op, name, digest, graph, tx, pair, draw, gap, place, error })
    assert.deepEqual(replayed.messages.map(sent), page.messages.map(sent))
    for (const [key, value] of Object.entries(state)) assert.deepEqual(value, json(recorded.state[key]), key)
    const records = page.messages.filter((m) => m.op === 'record').length
    assert.ok(records > 0 && stats.worker && !stats.failed, 'the minds recorded nothing')
    t.diagnostic(
      `${steps} steps, ${page.messages.length} messages with their answers, ${records} of them records, and ` +
        `the race after them are the same. ${loading} messages loaded it, ${open} of them open as it was ready`,
    )
  })

test('a replay with one answer a draw later, or one intent changed, is not the recorded heat', async (t) => {
  assert.ok(sample, 'no heat to change')
  const { moved, i, late } = answerMoved(sample)
  await assert.rejects(replayComparison(moved), (error) => {
    t.diagnostic(`answer ${i} a draw later${late ? ', past its tick' : ''}: ${error.message}`)
    return /the trace (does not expect message|answers message)/.test(error.message)
  })
  const changed = json(sample)
  // A short heat may have no intent. Then the recording gets one that no rider had.
  const [intent] = changed.intents
  if (intent) intent.reason = 'none'
  else {
    const { tick, clock: t, lengths } = changed.draws.at(-1)
    lengths.intents = changed.intents.push({ tick, t, rider: changed.finishes[0].rider, reason: 'none' })
  }
  const { first, text } = await replayComparison(changed)
  t.diagnostic(text)
  assert.deepEqual([first?.part, first?.index, first?.field], ['intent', 0, intent ? 'reason' : ''])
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
