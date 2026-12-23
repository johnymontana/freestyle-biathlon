// Frame budget for rider minds (#63): a ?relate=1 Quick Run with seven minded rivals on Rising
// Wolf, the page thread slowed through the DevTools protocol, for 60 s of race time. Hold the
// monitor's median and 95th percentile to the budget. Also report the full cost between draws,
// including asynchronous writes. Run `pnpm build`, then `pnpm test:browser`. THROTTLE=1, 4 (the
// default) or 6 slows the page only. Repeat with SLOW_RACE_WORKER=1 to slow the race module
// in a separate renderer too. Not part of `pnpm test`: it needs a browser and takes minutes.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright'
import { readRaceMinds, watchRaceWorker } from './race-worker-cpu.js'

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
// 90% of the turns with something to record commit all of it, and under 2% of decisions are late.
// Race at least two heats on the same runner, with a fresh field and worker each time, and more
// while they hold fewer turns. Pool them. Every sample still has to pass every frame check.
const MARKS = THROTTLE === 4 && SLOW_RACE_WORKER
const FINISHED_TURNS = MARKS ? 150 : 1
const COMMIT_SHARE = 0.9
const MIN_SAMPLES = MARKS ? 2 : 1
const SAMPLES = MARKS ? 6 : 1
const RUN = 13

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
const seconds = (text) =>
  text
    .trim()
    .split(':')
    .reduce((t, part) => t * 60 + Number(part), 0)

test(
  `seven rider minds stay within the frame budget at ${THROTTLE}x CPU`,
  { timeout: WAIT * SAMPLES },
  async () => {
    const samples = []
    const sum = (key) => samples.reduce((n, s) => n + s[key], 0)
    while (samples.length < MIN_SAMPLES || (samples.length < SAMPLES && sum('finished') < FINISHED_TURNS)) {
      console.log(`Sample ${samples.length + 1} of at most ${SAMPLES}`)
      samples.push(await raceSample())
    }
    const pooled = { samples: samples.length }
    for (const key of ['turns', 'finished', 'onTime', 'late', 'missed']) pooled[key] = sum(key)
    for (const key of ['committed', 'failed', 'empty', 'unread', 'dropped']) pooled[key] = sum(key)
    // Turns with nothing to record are left out of the share, not counted as commits.
    const due = pooled.committed + pooled.failed
    const share = due ? pooled.committed / due : null
    const frames = samples.flatMap((s) => s.frames).sort((a, b) => a - b)
    const median = percentile(frames, 0.5)
    const p95 = percentile(frames, 0.95)
    console.log(`${THROTTLE}x records`, { ...pooled, commitPercent: 100 * share, median, p95 })
    const { turns, late } = pooled
    assert.ok(due > 0, 'no turn had anything to record')
    if (MARKS) {
      assert.ok(pooled.finished >= FINISHED_TURNS, `only ${pooled.finished} finished turns`)
      assert.ok(share >= COMMIT_SHARE, `${pooled.committed} of ${due} records committed whole`)
      assert.ok(median < MEDIAN_MS, `pooled median ${median} ms`)
      assert.ok(p95 < P95_MS, `pooled 95th percentile ${p95} ms`)
    }
    if (THROTTLE === 4) {
      // Weight each decision equally. With a strict 2% limit an exact
      // multiple of fifty turns fails on the corresponding late turn.
      const firstFailure = Math.ceil(turns / 50)
      console.log('4x decision deadline', { turns, late, percent: (late * 100) / turns, firstFailure })
      assert.ok(late / turns < 0.02, `${late} late decisions in ${turns} turns`)
    }
  },
)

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
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  try {
    await page.goto(origin + `?relate=1&rivals=7&run=${RUN}&perf=1`)
    await watchRaceWorker(page, THROTTLE, SLOW_RACE_WORKER)
    const cdp = await context.newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE })
    await page.locator('#start').click()
    await page.locator('#panel > .riderCard').first().waitFor({ timeout: WAIT })
    await page.keyboard.press('Enter')
    await page.locator('#panel .lineupCard').waitFor({ timeout: WAIT })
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
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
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
    assert.ok(countdownMs.length && gateMs.length, 'no countdown measurements')
    if (THROTTLE === 1) {
      assert.ok(peak > 0 && peak <= 16.7, `countdown monitor peak ${peak} ms`)
      // Open, publish and load each of seven minds, link, then exchange.
      assert.ok(gateMs.length > 16, 'no time for an exchange before the start')
    }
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
    for (const [name, samples] of Object.entries(calls)) {
      samples.sort((a, b) => a - b)
      console.log(name, samples.length, 'median', percentile(samples, 0.5), 'p95', percentile(samples, 0.95))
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
    return { turns, finished, onTime, late, missed, ...records, frames }
  } finally {
    await context.close()
  }
}
