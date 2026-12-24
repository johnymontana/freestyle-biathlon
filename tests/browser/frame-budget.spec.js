// Frame budget for rider minds (#63): a ?relate=1 Quick Run with seven minded rivals on Rising
// Wolf, the page thread slowed through the DevTools protocol, for 60 s of race time. Hold the
// monitor's median and 95th percentile to the budget. Also report the full cost between draws,
// including asynchronous writes. Run `pnpm build`, then `pnpm test:browser`. THROTTLE=1, 4 (the
// default) or 6 slows the page only. Repeat with SLOW_RACE_WORKER=1 to slow the race module
// in a separate renderer too. Not part of `pnpm test`: it needs a browser and takes minutes.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright'
import { readRaceMinds, slowdown, watchRaceWorker } from './race-worker-cpu.js'
import { IN_TIME, treeLog } from './tree-log.js'

const port = 4185
const origin = `http://127.0.0.1:${port}/`
const vite = fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url))
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
const STORAGE = 'glacier.controls.v1'
const THROTTLE = Number(process.env.THROTTLE ?? 4)
const SLOW_RACE_WORKER = process.env.SLOW_RACE_WORKER === '1'
if (SLOW_RACE_WORKER) args.push('--site-per-process')
// RACE_SECONDS shortens the run for a local smoke test; the budget is for 60 s.
const RACE_SECONDS = Number(process.env.RACE_SECONDS ?? 60)
const MEDIAN_MS = THROTTLE === 4 ? 3.5 : 4
const P95_MS = THROTTLE === 4 ? 7 : 8
const WAIT = 1_800_000
// The marks of #430 are for page and race worker both 4× slower, over at least 150 finished turns:
// at least 90% of the finished turns with something to record commit all of it, and under 2% of
// decisions are lost. Race at least two heats on the same runner, with a fresh field and worker each
// time, and more while they hold fewer turns. Pool them. Every sample still has to pass every frame
// check. The marks rest on these counts of openMinds (src/relate/minds.js):
//   turns      decisions started. One the scheduler put off, in a frame where Relate had spent its
//              2 ms, was never started: it is in `skipped` and in none of these
//   onTime     the decision was ready on the tick it was due, 12 ticks after the turn started
//   late       it was not ready on that tick, whether it came afterwards or not
//   missed     there was none to apply: its read failed or came back empty. A read that timed out
//              once and was answered on its retry is a decision like any other, not a missed one. One
//              still unanswered on its tick that then fails is both late and missed: it counts twice
//   finished   turns whose work has ended, the record included. Each is in exactly one of:
//   committed  all it had to record was written
//   failed     it decided, but its record, or the look at the snow for it, was not completed. The
//              rider's next turn takes the record along, which does not make this turn whole
//   empty      it decided and had nothing new to record, so it is left out of the commit share
//   unread     its decision read failed, so it recorded nothing: in the share it is no commit
const MARKS = THROTTLE === 4 && SLOW_RACE_WORKER
const FINISHED_TURNS = MARKS ? 150 : 1
const COMMIT_SHARE = 0.9
const MIN_SAMPLES = MARKS ? 2 : 1
const SAMPLES = MARKS ? 6 : 1
// A sample counts only if page and race worker really were slowed close to what was asked. One that was
// not is raced again, up to this many times in all.
const SPARES = 3
const RUN = 13
// The start gate takes at most one step a draw, and the countdown runs on the display's clock. So a
// machine that draws ten times a second fits a sixth of the steps into it that a screen at 60 Hz does.
// The check at normal speed is of the gate, not of the machine's drawing: until Go it lets no draw
// count for more than a sixtieth of a second, so that every machine has the countdown of a 60 Hz
// screen. It then holds the steps to the time they would have had on one.
const DRAW_MS = 1000 / 60
const COUNTDOWN_DRAWS = 3 * 60

let server, browser

before(async () => {
  server = spawn(
    process.execPath,
    [vite, 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    {
      stdio: 'ignore',
    },
  )
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(origin)).ok) break
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  browser = await chromium.launch({ args })
})

after(async () => {
  await browser?.close()
  server?.kill()
})

const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]
// The decision reads by name, in ms of engine time. first: the race's first read of that name. firstOfGraph:
// the first on each rider's graph, the one that would have to be planned had seeding not warmed it up.
function readsByName(reads) {
  const rows = {}
  for (const [name, { ms, first, firstOfGraph, timedOut, retried }] of Object.entries(reads)) {
    const sorted = ms.toSorted((a, b) => a - b)
    const firsts = firstOfGraph.toSorted((a, b) => a - b)
    rows[name] = {
      reads: ms.length,
      median: percentile(sorted, 0.5),
      p95: percentile(sorted, 0.95),
      max: sorted.at(-1),
      timedOut,
      retried,
      first,
      graphs: firsts.length,
      firstOfGraphMedian: percentile(firsts, 0.5),
      firstOfGraphMax: firsts.at(-1),
    }
  }
  return rows
}

// The game's own log of the heat, saved from the pause menu once the figures have been taken. For the
// log alone, so a page that does not give one in time fails no check.
async function heatLog(page) {
  try {
    await page.keyboard.up('ArrowUp')
    await page.keyboard.press('Escape')
    const saved = page.waitForEvent('download', { timeout: 60_000 })
    saved.catch(() => {})
    await page.getByRole('button', { name: 'Save heat log' }).click({ timeout: 60_000 })
    return treeLog(JSON.parse(await readFile(await (await saved).path(), 'utf8')))
  } catch (error) {
    console.log('No heat log:', error.message)
    return null
  }
}

function printTrees({ seed, through, strikes, trunks, met, holds }) {
  const inTime = holds.filter((h) => h.inTime)
  const riders = (list) => new Set(list.map((h) => h.rider)).size
  console.log('Struck trees and who decided to go round them (diagnostics, not effects)', {
    seed,
    through,
    strikes,
    trunks,
    decisions: holds.length,
    riders: riders(holds),
    // A decision that took effect more than IN_TIME seconds, by estimate, before the rider reached the
    // tree. A later one may have been in time too, but the log cannot tell.
    inTimeOver: IN_TIME,
    ridersInTime: riders(inTime),
    // A rider coming to a tree that another had struck before it got there.
    met: met.length,
    metHeld: met.filter((m) => m.held !== null).length,
    metStruck: met.filter((m) => m.struck).length,
  })
  const about = (x, unit) => (x === null ? null : `~${x.toFixed(1)} ${unit}`)
  if (holds.length)
    console.table(holds.map((h) => ({ ...h, before: about(h.before, 's'), metres: about(h.metres, 'm') })))
}

const seconds = (text) =>
  text
    .trim()
    .split(':')
    .reduce((t, part) => t * 60 + Number(part), 0)

test(
  `seven rider minds stay within the frame budget at ${THROTTLE}x CPU`,
  { timeout: WAIT * (SAMPLES + SPARES) },
  async () => {
    const samples = []
    const sum = (key) => samples.reduce((n, s) => n + s[key], 0)
    let spares = SPARES
    while (samples.length < MIN_SAMPLES || (samples.length < SAMPLES && sum('finished') < FINISHED_TURNS)) {
      console.log(`Sample ${samples.length + 1} of at most ${SAMPLES}`)
      const sample = await raceSample()
      if (sample) samples.push(sample)
      else {
        console.log(`Not pooled: slowed too little for a figure at ${THROTTLE}x`)
        assert.ok(spares-- > 0, `${SPARES + 1} samples were slowed too little for ${THROTTLE}x`)
      }
    }
    const pooled = { samples: samples.length }
    for (const key of ['turns', 'finished', 'onTime', 'late', 'missed']) pooled[key] = sum(key)
    for (const key of ['committed', 'failed', 'empty', 'unread', 'dropped']) pooled[key] = sum(key)
    // Turns with nothing to record are left out of the share, not counted as commits. One that could
    // not read its graph never got as far as having nothing to record, so it counts against it.
    const due = pooled.committed + pooled.failed + pooled.unread
    const share = due ? pooled.committed / due : null
    const frames = samples.flatMap((s) => s.frames).sort((a, b) => a - b)
    const median = percentile(frames, 0.5)
    const p95 = percentile(frames, 0.95)
    console.log(`${THROTTLE}x records`, { ...pooled, commitPercent: 100 * share, median, p95 })
    // What learning of struck trees did in all the samples. Whether a rider learns of a tree in the
    // first minute depends on who strikes one, so none of this is checked.
    const reads = {}
    for (const { reads: own } of samples)
      for (const [name, read] of Object.entries(own)) {
        const all = (reads[name] ??= { ms: [], firstOfGraph: [], timedOut: 0, retried: 0 })
        all.ms.push(...read.ms)
        all.firstOfGraph.push(...read.firstOfGraph)
        all.timedOut += read.timedOut
        all.retried += read.retried
      }
    console.log(`${THROTTLE}x decision reads, all samples`)
    console.table(readsByName(reads))
    const { turns, late, missed } = pooled
    assert.ok(due > 0, 'no turn had anything to record')
    if (MARKS) {
      assert.ok(pooled.finished >= FINISHED_TURNS, `only ${pooled.finished} finished turns`)
      assert.ok(share >= COMMIT_SHARE, `${pooled.committed} of ${due} finished turns committed whole`)
      assert.ok(median < MEDIAN_MS, `pooled median ${median} ms`)
      assert.ok(p95 < P95_MS, `pooled 95th percentile ${p95} ms`)
    }
    if (THROTTLE === 4) {
      // Weight each decision equally. With a strict 2% limit an exact
      // multiple of fifty turns fails on the corresponding lost decision.
      const firstFailure = Math.ceil(turns / 50)
      const lost = late + missed
      console.log('4x decision deadline', {
        turns,
        late,
        missed,
        percent: (lost * 100) / turns,
        firstFailure,
      })
      assert.ok(lost / turns < 0.02, `${late} late and ${missed} missed decisions in ${turns} turns`)
    }
  },
)

// One heat's figures, or null if the page or the race worker was not slowed enough for them to count.
async function raceSample() {
  const context = await browser.newContext({ viewport: { width: 480, height: 270 } })
  await context.addInitScript((key) => {
    if (window !== window.top) return
    localStorage.setItem(key, JSON.stringify({ quality: 0, adaptive: false }))
    // The frame monitor covers the page. Also sample the engine's cumulative
    // timer at that same monitor boundary, even when several simulation frames share a draw.
    // The first sample after minds open is a baseline so loading costs stay out of the race.
    const frames = (window.glacierRelate = [])
    const intervals = (window.glacierDrawIntervals = [])
    let previous
    frames.push = (ms) => {
      const total = window.glacierMindStats?.elapsed()
      if (total != null && previous != null) intervals.push(total - previous)
      previous = total
      return Array.prototype.push.call(frames, ms)
    }
  }, STORAGE)
  if (THROTTLE === 1)
    await context.addInitScript((most) => {
      if (window !== window.top) return
      const request = window.requestAnimationFrame.bind(window)
      let real, shown
      window.glacierPaced = false
      window.requestAnimationFrame = (draw) =>
        request((ts) => {
          // Callbacks of the same draw share its time.
          if (ts !== real) {
            const step = ts - (real ?? ts)
            shown = (shown ?? ts) + (window.glacierPaced ? Math.min(step, most) : step)
            real = ts
          }
          draw(shown)
        })
    }, DRAW_MS)
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  try {
    await page.goto(origin + `?relate=1&rivals=7&run=${RUN}&perf=1&capture=1`)
    const worker = await watchRaceWorker(page, THROTTLE, SLOW_RACE_WORKER)
    const cdp = await context.newCDPSession(page)
    // Measured before the race and again once its figures are taken. Nothing is raced after a low reading.
    const slowed = async (when) => {
      const readings = { page: await slowdown(page, cdp, THROTTLE), worker: await worker?.() }
      for (const [who, reading] of Object.entries(readings))
        if (reading) {
          const pairs = reading.pairs.map((x) => x.toFixed(2)).join(' ')
          console.log(
            `Measured slowdown ${when}, ${who}: ${reading.factor.toFixed(2)} of ${THROTTLE} (${pairs})`,
          )
        }
      return Object.values(readings).every((reading) => !reading || reading.enough)
    }
    if (!(await slowed('before the race'))) return null
    await page.locator('#start').click()
    await page.locator('#panel > .riderCard').first().waitFor({ timeout: WAIT })
    await page.keyboard.press('Enter')
    await page.locator('#panel .lineupCard').waitFor({ timeout: WAIT })
    await page.evaluate(() => (window.glacierPaced = true))
    await page.keyboard.press('Enter')
    await page.locator('#overlay').waitFor({ state: 'hidden', timeout: WAIT })
    // Tuck from the start; the race clock moving is the Go.
    await page.keyboard.down('ArrowUp')
    await page.waitForFunction(
      () => document.getElementById('timer').textContent.trim() !== '00:00.00',
      null,
      {
        timeout: WAIT,
        polling: 1000,
      },
    )
    await page.evaluate(() => (window.glacierPaced = false))
    const reach = (seconds) =>
      page.waitForFunction(
        ([s]) => {
          const text = document.getElementById('timer').textContent.trim()
          const t = text.split(':').reduce((sum, part) => sum * 60 + Number(part), 0)
          return t >= s
        },
        [seconds],
        { timeout: WAIT, polling: 1000 },
      )
    await reach(RACE_SECONDS / 2)
    const halfway = await page.evaluate(() => {
      const stats = window.glacierMindStats
      return stats && stats.turns - stats.missed
    })
    await reach(RACE_SECONDS)
    const raced = seconds(await page.locator('#timer').textContent())
    const { frames, intervals, stats, probe } = await page.evaluate(() => ({
      frames: window.glacierRelate ?? [],
      intervals: window.glacierDrawIntervals,
      stats: window.glacierMindStats,
      probe: window.glacierRaceProbe,
    }))
    if (SLOW_RACE_WORKER && THROTTLE === 6) {
      // Freeze all measurements before asking the worker to inspect its
      // stores. A read can queue behind a trial, so keep drawing until
      // the transaction releases its lock. Report both ends of that span.
      const minds = await readRaceMinds(page, RUN)
      const through = seconds(await page.locator('#timer').textContent())
      console.log('Committed state after the timed window, in race seconds', { raced, through })
      console.log(
        'A race records no traffic without a debug view. direct counts current saw/crashed beliefs and directAt is their latest update.',
      )
      console.table(minds)
    }
    const stillSlowed = await slowed('after the race')
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
    const trees = await heatLog(page)
    const sorted = frames.toSorted((a, b) => a - b)
    const median = percentile(sorted, 0.5)
    const p95 = percentile(sorted, 0.95)
    console.log(
      `${THROTTLE}x CPU, ${raced.toFixed(1)} s raced, ${frames.length} frames: Relate monitor median ${median.toFixed(3)} ms, p95 ${p95.toFixed(3)} ms, max ${sorted.at(-1).toFixed(3)} ms`,
    )
    assert.ok(stats?.turns > 0, 'no mind turns recorded')
    assert.equal(probe.starts, 1, 'expected a single race worker')
    const slow = new Map()
    for (const [frame, direction, name, ms] of probe.messages) {
      if (frame >= frames.length || frames[frame] < p95) continue
      const key = direction + ' ' + name
      slow.set(key, (slow.get(key) ?? 0) + ms)
    }
    console.log(
      'Page ms on frames at or above p95, batches named by first statement',
      [...slow].sort((a, b) => b[1] - a[1]).slice(0, 10),
    )
    assert.ok(slow.size > 0, 'missing page samples')
    const { turns, late, skipped, errors: turnErrors, missed, calls, countdownMs, gateMs } = stats
    const peak = Math.max(...countdownMs)
    console.log(
      `Countdown: ${countdownMs.length} draws, ${gateMs.length} gate steps, max ${peak.toFixed(3)} ms on the page`,
    )
    // The draws that a 60 Hz screen makes while the gate's steps up to the first tip run, each step
    // taking a draw or, by its time in the race worker, more.
    const { tips } = probe
    const steps = tips.delivered ? gateMs.slice(0, tips.stepsBefore + 1) : []
    const tipDraws = steps.reduce((n, ms) => n + Math.max(1, Math.ceil(ms / DRAW_MS)), 0)
    console.log('Start gate', { ...tips, tipDraws, slowestStepMs: Math.max(...gateMs) })
    console.log({
      raceEngine: SLOW_RACE_WORKER ? `isolated renderer ${THROTTLE}x` : 'dedicated worker 1x',
      // A write can time out after an intent is issued. Only missed counts lost decisions.
      timeoutsByStatement: probe.timeouts,
      completedOutsideTrials: stats.recorded,
      staleViews: stats.staleViews,
      retries: stats.retries ?? 0,
      deferrals: stats.deferrals,
      waitingWrites: stats.waitingWrites,
      exhaustedWrites: stats.exhaustedWrites,
      cancelledDeferrals: stats.cancelledDeferrals,
      records: stats.records,
      finished: stats.finished,
      onTime: stats.onTime,
      turns,
      // errors counts incomplete turns once, even after multiple failed
      // writes. A turn still recording at the boundary has no verdict yet.
      recording: turns - stats.turnMs.length,
      incompletePercent: stats.turnMs.length ? (100 * turnErrors) / stats.turnMs.length : null,
      late,
      latePercent: (100 * late) / turns,
      skipped,
      queueSkips: stats.queueSkips,
      missed,
      missedPercent: (100 * missed) / turns,
      errors: turnErrors,
    })
    intervals.sort((a, b) => a - b)
    assert.ok(intervals[0] >= 0 && intervals.at(-1) > 0, 'no valid engine time between draws')
    console.log(
      `Relate between draws (${intervals.length} intervals): median ${percentile(intervals, 0.5).toFixed(3)} ms, p95 ${percentile(intervals, 0.95).toFixed(3)} ms, max ${intervals.at(-1).toFixed(3)} ms`,
    )
    // Each reply appends to its statement's times in the order the reads were sent. One sent just
    // before the figures were taken has no time yet.
    const reads = {}
    for (const [name, { graphs, retried }] of Object.entries(probe.reads)) {
      const ms = [...(calls[name] ?? [])]
      if (!ms.length) continue
      const firstOfGraph = [...new Set(graphs.slice(0, ms.length))].map((g) => ms[graphs.indexOf(g)])
      reads[name] = { ms, first: ms[0], firstOfGraph, timedOut: probe.timeouts[name] ?? 0, retried }
    }
    console.log('Decision reads')
    console.table(readsByName(reads))
    console.log('Records sent', probe.records, 'strikes written', calls['mind.recordStrike']?.length ?? 0)
    if (trees) printTrees(trees)
    for (const [name, samples] of Object.entries(calls)) {
      samples.sort((a, b) => a - b)
      console.log(name, samples.length, 'median', percentile(samples, 0.5), 'p95', percentile(samples, 0.95))
    }
    assert.ok(countdownMs.length && gateMs.length, 'no countdown measurements')
    if (THROTTLE === 1) {
      assert.ok(peak > 0 && peak <= 16.7, `countdown monitor peak ${peak} ms`)
      // Open, publish and load each of seven minds, link, then exchange.
      assert.ok(gateMs.length > 16, 'no time for an exchange before the start')
      assert.ok(tips.delivered > 0, 'no tip was delivered before the start')
      assert.ok(tipDraws <= COUNTDOWN_DRAWS, `the first tip takes ${tipDraws} draws at 60 Hz`)
    }
    assert.equal(stats.failed, false, 'the race engine stopped')
    assert.ok(turns - missed > halfway, 'no further decisions in the second half of the race')
    assert.ok(stats.worker, 'the race engine did not start in a worker')
    assert.ok(frames.length > 100, `only ${frames.length} frames measured`)
    assert.ok(sorted.at(-1) > 0, 'no Relate time recorded: the minds did not run')
    assert.ok(median < MEDIAN_MS, `median ${median} ms`)
    assert.ok(p95 < P95_MS, `95th percentile ${p95} ms`)
    assert.deepEqual(errors, [])
    const { finished, onTime, records } = stats
    // Every finished turn has one verdict on its record. One left out would flatter the share.
    const counted = records.committed + records.failed + records.empty + records.unread
    assert.equal(counted, finished, 'a finished turn is in no record count, or in two')
    // And every decision has an outcome, but for the one each of the seven riders may be waiting for.
    // Both a late count and a missed one can be of the same turn, so the sum may also be too large.
    const waiting = turns - onTime - late - missed
    assert.ok(waiting <= 7 && waiting >= -missed, `${waiting} decisions without an outcome`)
    assert.ok(finished <= turns && turns - finished <= 7, `${finished} of ${turns} turns finished`)
    if (!stillSlowed) return null
    return { turns, finished, onTime, late, missed, ...records, frames, reads }
  } finally {
    await context.close()
  }
}
