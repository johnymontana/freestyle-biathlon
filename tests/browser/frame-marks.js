// The marks of the frame check (./frame-budget.spec.js) and the arithmetic they rest on, without a
// browser, so that tests/frame-marks.test.js can hold it to made-up samples.
//
// The marks of #430 are for page and race worker both 4× slower, over at least 150 finished turns: at
// least 90% of the finished turns with something to record commit all of it, and under 2% of decisions
// are lost. At least two heats are raced on the same runner, each with a fresh field and worker, and
// more while they hold fewer turns. They are pooled. The marks rest on these counts of openMinds
// (src/relate/minds.js):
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
import assert from 'node:assert/strict'

const COUNTS = ['turns', 'finished', 'onTime', 'late', 'missed']
const RECORDS = ['committed', 'failed', 'empty', 'unread', 'dropped']

export const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]

// The least share of a rate that a figure for that rate may rest on, by measurement.
const SLOWED = 0.85
export const slowedEnough = (factor, rate) => rate === 1 || factor >= SLOWED * rate

// On a busy machine the browser's throttle slows a page less than it was asked to. Asks for more, in
// steps of a third of `rate`, until read(asked) measures enough of a slowdown for a figure at `rate`,
// which stays the rate it is judged by. Gives up at twice the rate. Every reading, the last one deciding.
const MOST_ASKED = 2
export async function reachSlowdown(read, rate) {
  const readings = []
  for (let step = 0; ; step++) {
    const asked = rate * (1 + step / 3)
    readings.push(await read(asked))
    const enough = slowedEnough(readings.at(-1).factor, rate)
    if (enough || asked >= rate * MOST_ASKED) return { asked, enough, readings }
  }
}

// What a run at `throttle` is held to. slowWorker: the race worker is slowed too, as the marks ask.
export function marksFor(throttle, slowWorker) {
  const marks = throttle === 4 && slowWorker
  return {
    throttle,
    marks,
    medianMs: throttle === 4 ? 3.5 : 4,
    p95Ms: throttle === 4 ? 7 : 8,
    finished: marks ? 150 : 1,
    share: 0.9,
    lost: throttle === 4 ? 0.02 : null,
    fewest: marks ? 2 : 1,
    most: marks ? 6 : 1,
    // A sample is pooled only if page and race worker really were slowed close to `throttle`, before the
    // race and after it. One that was not is raced again, up to this many times in all.
    spares: 3,
  }
}

// Every turn of a sample is accounted for, or a share could look better than it is.
export function checkCounts({ turns, finished, onTime, late, missed, committed, failed, empty, unread }) {
  const counted = committed + failed + empty + unread
  assert.equal(counted, finished, 'a finished turn is in no record count, or in two')
  // Every decision has an outcome, but for the one each of the seven riders may be waiting for. Both a
  // late count and a missed one can be of the same turn, so the sum may also be too large.
  const waiting = turns - onTime - late - missed
  assert.ok(waiting <= 7 && waiting >= -missed, `${waiting} decisions without an outcome`)
  assert.ok(finished <= turns && turns - finished <= 7, `${finished} of ${turns} turns finished`)
}

// Weigh each decision equally. The limit is strict, so an exact multiple of fifty turns fails on the
// fiftieth of them lost.
export function checkLost({ turns, late, missed }, { lost }) {
  if (lost === null) return
  assert.ok((late + missed) / turns < lost, `${late} late and ${missed} missed decisions in ${turns} turns`)
}

export function pool(samples) {
  const pooled = { samples: samples.length }
  for (const key of [...COUNTS, ...RECORDS]) pooled[key] = samples.reduce((n, s) => n + s[key], 0)
  // Turns with nothing to record are left out of the share, not counted as commits. One that could not
  // read its graph never got as far as having nothing to record, so it counts against it.
  pooled.due = pooled.committed + pooled.failed + pooled.unread
  pooled.share = pooled.due ? pooled.committed / pooled.due : null
  const frames = samples.flatMap((s) => s.frames).sort((a, b) => a - b)
  pooled.median = percentile(frames, 0.5)
  pooled.p95 = percentile(frames, 0.95)
  return pooled
}

export function checkPooled(pooled, limits) {
  const { finished, committed, due, share, median, p95 } = pooled
  assert.ok(due > 0, 'no turn had anything to record')
  if (limits.marks) {
    assert.ok(finished >= limits.finished, `only ${finished} finished turns`)
    assert.ok(share >= limits.share, `${committed} of ${due} finished turns committed whole`)
    assert.ok(median < limits.medianMs, `pooled median ${median} ms`)
    assert.ok(p95 < limits.p95Ms, `pooled 95th percentile ${p95} ms`)
  }
  checkLost(pooled, limits)
}

// Races samples until enough of them can be pooled. race() resolves to one heat's figures, with
// `slowed` false if it was slowed too little for them to be pooled, or to null if that showed before
// the race. A heat slowed too little that loses too many decisions all the same is bad news for the
// mark, so it is held to that limit before it is left out.
export async function gather(race, limits, log = console.log) {
  const { throttle, spares } = limits
  const samples = []
  let refused = 0
  const finished = () => samples.reduce((n, s) => n + s.finished, 0)
  while (samples.length < limits.fewest || (samples.length < limits.most && finished() < limits.finished)) {
    log(`Sample ${samples.length + 1} of at most ${limits.most}`)
    const sample = await race()
    if (sample?.slowed) {
      samples.push(sample)
      continue
    }
    if (sample) checkLost(sample, limits)
    log(`Not pooled: slowed too little for a figure at ${throttle}x`)
    refused++
    assert.ok(refused <= spares, `${refused} samples were slowed too little for ${throttle}x`)
  }
  return samples
}
