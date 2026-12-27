// Frame budget for rider minds (#63): a Quick Run with seven rivals on Rising Wolf, the page thread
// slowed through the DevTools protocol, for 60 s of race time. The address asks for Relate, since a page
// slowed this far would otherwise race without minds (ADR 0062). Hold the monitor's median and 95th percentile to the budget. Also report the full cost
// between draws, including asynchronous writes. Run `pnpm build`, then `pnpm test:browser`.
// THROTTLE=1, 4 (the default) or 6 slows the page only. Repeat with SLOW_RACE_WORKER=1 to slow the
// race module in a separate renderer too. Not part of `pnpm test`: it needs a browser and takes
// minutes.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright'
import {
  checkCounts,
  checkPooled,
  gather,
  marksFor,
  percentile,
  pool,
  reachSlowdown,
  slowedEnough,
} from './frame-marks.js'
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
const WAIT = 1_800_000
// How long seven minds may take to open once the line-up card is up.
const MINDS_MS = 60_000
// The limits, and what the counts they rest on mean. Every sample has to pass every frame check too.
const LIMITS = marksFor(THROTTLE, SLOW_RACE_WORKER)
const RUN = 13
// The start gate takes at most one step a draw, and its messages wait their turn behind the drawing. In
// software a draw takes a tenth of a second or more, so how far the gate got said more of the machine
// than of the gate. At normal speed the page therefore draws nothing until Go: its WebGL draw calls are
// empty, and all else is as in the game. The countdown then takes its three seconds of real time, and
// whatever holds the gate up, in the engine, the worker, the messages or the page, costs it steps. Two
// things it does not see. Nothing that WebGL draws runs from the line-up card to Go, so it cannot tell how
// drawing would hold the gate up on a player's graphics card. And the page's peak in the countdown, held
// to 16.7 ms, is measured without the drawing that competes with it for the processor in a real countdown.
// This runs in the page, before the game does.
function skipDrawing() {
  if (window !== window.top) return
  const gl = WebGL2RenderingContext.prototype
  const names = ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']
  const own = names.map((name) => gl[name])
  const waiting = () => document.getElementById('timer').textContent.trim() === '00:00.00'
  // From the line-up card to Go. times: when each frame of the page began.
  window.glacierSkipDrawing = () => {
    const times = (window.glacierCountdownFrames = [])
    for (const name of names) gl[name] = () => {}
    const frame = (ts) => {
      if (waiting()) {
        times.push(ts)
        return requestAnimationFrame(frame)
      }
      names.forEach((name, i) => (gl[name] = own[i]))
    }
    requestAnimationFrame(frame)
  }
}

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

// The decision reads by name, in ms of engine time. first: the race's first read of that name, for one
// race only. firstOfGraph:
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
      ...(first !== undefined && { first }),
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
    // Those with a decision more than IN_TIME seconds, by estimate, before the rider reached the tree.
    ridersInTimeAtLeast: riders(inTime),
    // A rider coming to a tree that another had struck before it got there.
    met: met.length,
    metHeldAtLeast: met.filter((m) => m.held !== null).length,
    metStruck: met.filter((m) => m.struck).length,
  })
  console.log(
    `TOO LOW ON PURPOSE: ridersInTimeAtLeast, metHeldAtLeast and inTime leave out every decision that came less than about ${IN_TIME} s before the tree, though it may have been in time. Over whole heats that was about a quarter of those in time. The times are estimates and can be off by a second.`,
  )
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
  { timeout: WAIT * (LIMITS.most + LIMITS.spares) },
  async () => {
    const samples = await gather(raceSample, LIMITS)
    const { share, ...pooled } = pool(samples)
    console.log(`${THROTTLE}x records`, { ...pooled, commitPercent: 100 * share })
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
    if (LIMITS.lost !== null)
      console.log(`${THROTTLE}x decision deadline`, {
        turns,
        late,
        missed,
        percent: (100 * (late + missed)) / turns,
        // The fewest lost decisions that fail.
        firstFailure: Math.ceil(LIMITS.lost * turns),
      })
    checkPooled({ share, ...pooled }, LIMITS)
  },
)

// One heat's figures, with `slowed` false if a reading after it was too low for them to be pooled, or null
// if one before it was.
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
  if (THROTTLE === 1) await context.addInitScript(skipDrawing)
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  try {
    await page.goto(origin + `?rivals=7&run=${RUN}&relate=1&perf=1&capture=1`)
    // The title has fetched what the minds need before anything is slowed or measured, as it has for a
    // player who takes a few seconds to choose a rider.
    await page.waitForFunction(
      () => {
        const files = document.querySelector('meta[name="relate"]').content.split(' ')
        const urls = performance.getEntriesByType('resource').map((entry) => entry.name)
        return files.every((file) => urls.some((url) => url.endsWith(file)))
      },
      null,
      { timeout: WAIT, polling: 500 },
    )
    const worker = await watchRaceWorker(page, THROTTLE, SLOW_RACE_WORKER)
    const cdp = await context.newCDPSession(page)
    // Measured before the race, with more asked of the browser where it slows too little, and again at the
    // rates asked once the race's figures are taken. Nothing is raced after a reading that stayed low.
    const gauges = { page: (asked) => slowdown(page, cdp, asked), ...(worker && { worker }) }
    const print = (when, who, { asked, factor, pairs }) =>
      console.log(
        `Slowdown ${when}, ${who}: asked ${asked.toFixed(2)}, measured ${factor.toFixed(2)}, ${slowedEnough(factor, THROTTLE) ? 'enough' : 'TOO LITTLE'} for ${THROTTLE}x (${pairs.map((x) => x.toFixed(2)).join(' ')})`,
      )
    const asked = {}
    for (const [who, read] of Object.entries(gauges)) {
      const reached = await reachSlowdown(read, THROTTLE)
      for (const reading of reached.readings) print('before the race', who, reading)
      if (!reached.enough) return null
      asked[who] = reached.asked
    }
    await page.locator('#start').click()
    await page.locator('#panel > .riderCard').first().waitFor({ timeout: WAIT })
    await page.keyboard.press('Enter')
    await page.locator('#panel .lineupCard').waitFor({ timeout: WAIT })
    // Most players read the card for a moment, and the minds open behind it. Whoever starts at once may race
    // without them (ADR 0062), and this measures a race with them.
    await page.waitForFunction(() => window.glacierMindStats, null, { timeout: MINDS_MS, polling: 100 })
    if (THROTTLE === 1) await page.evaluate(() => window.glacierSkipDrawing())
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
    const { frames, intervals, stats, probe, countdown } = await page.evaluate(() => ({
      frames: window.glacierRelate ?? [],
      intervals: window.glacierDrawIntervals,
      stats: window.glacierMindStats,
      probe: window.glacierRaceProbe,
      countdown: window.glacierCountdownFrames,
    }))
    // In the isolated renderer the graphs outlive a worker that the page gave up. In the game they do not.
    assert.deepEqual(probe.ended, [], 'the page gave its race worker up')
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
    let stillSlowed = true
    for (const [who, read] of Object.entries(gauges)) {
      const reading = await read(asked[who])
      print('after the race', who, reading)
      stillSlowed &&= slowedEnough(reading.factor, THROTTLE)
    }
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
    const { tips } = probe
    // At normal speed, how many frames the page had in the last three seconds before Go: 180 at 60 Hz.
    const last = countdown && { lastFrames: countdown.filter((ts) => ts > countdown.at(-1) - 3000).length }
    console.log('Start gate', { ...tips, ...last, slowestStepMs: Math.max(...gateMs) })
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
      assert.ok(tips.toRivals > 0, 'no rival was told a tip before the start')
    }
    assert.equal(stats.failed, false, 'the race engine stopped')
    assert.ok(turns - missed > halfway, 'no further decisions in the second half of the race')
    assert.ok(stats.worker, 'the race engine did not start in a worker')
    assert.ok(frames.length > 100, `only ${frames.length} frames measured`)
    assert.ok(sorted.at(-1) > 0, 'no Relate time recorded: the minds did not run')
    assert.ok(median < LIMITS.medianMs, `median ${median} ms`)
    assert.ok(p95 < LIMITS.p95Ms, `95th percentile ${p95} ms`)
    assert.deepEqual(errors, [])
    const { finished, onTime, records } = stats
    const sample = { slowed: stillSlowed, turns, finished, onTime, late, missed, ...records, frames, reads }
    checkCounts(sample)
    return sample
  } finally {
    await context.close()
  }
}
