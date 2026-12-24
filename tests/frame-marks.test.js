// The arithmetic of the browser frame check (tests/browser/frame-marks.js) on made-up samples.
import test from 'node:test'
import assert from 'node:assert/strict'
import { checkCounts, checkLost, checkPooled, gather, marksFor, pool } from './browser/frame-marks.js'

const limits = marksFor(4, true)
// A healthy heat of 220 turns, all finished, 50 of them with nothing to record.
const heat = (changes = {}) => {
  const s = { turns: 220, finished: 220, late: 0, missed: 0, failed: 0, empty: 50, unread: 0, dropped: 0 }
  Object.assign(s, { slowed: true, frames: [0.2, 0.2, 2] }, changes)
  s.onTime ??= s.turns - s.late - s.missed
  s.committed ??= s.finished - s.failed - s.empty - s.unread
  return s
}
const judge = (...samples) => {
  samples.forEach(checkCounts)
  checkPooled(pool(samples), limits)
}

test('two healthy heats pass, and turns with nothing to record are in no share', () => {
  judge(heat(), heat())
  const { turns, due, share } = pool([heat(), heat({ failed: 34 })])
  assert.deepEqual([turns, due, share], [440, 340, 306 / 340])
  // Two in five turns empty: still every turn with something to record was committed.
  judge(heat({ empty: 88 }), heat({ empty: 88 }))
})

test('a turn whose decision could not be read is in the share, and is no commit', () => {
  const { due, share } = pool([heat({ missed: 20, unread: 20 }), heat()])
  assert.deepEqual([due, share], [340, 320 / 340])
  // Seven of the sixty with something to record are more than a tenth, and under 2% of all the turns.
  const quiet = heat({ turns: 400, finished: 400, empty: 340, missed: 7, unread: 7 })
  assert.throws(() => judge(quiet, quiet), /106 of 120 finished turns committed whole/)
})

test('late and missed decisions together stay under 2%', () => {
  const lost = /late and \d+ missed decisions/
  judge(heat({ late: 4 }), heat({ missed: 4, unread: 4 }))
  assert.throws(() => judge(heat({ late: 11 }), heat()), lost)
  assert.throws(() => judge(heat({ missed: 11, unread: 11 }), heat()), lost)
  // Each is under 2% alone.
  assert.throws(() => judge(heat({ late: 8 }), heat({ missed: 8, unread: 8 })), lost)
  // Exactly 2% is too many.
  assert.throws(() => checkLost({ turns: 400, late: 8, missed: 0 }, limits), lost)
  checkLost({ turns: 401, late: 8, missed: 0 }, limits)
})

test('the marks need 150 finished turns, and the page limits hold for the pooled frames', () => {
  const few = heat({ turns: 60, finished: 60, empty: 10 })
  assert.throws(() => judge(few, few), /only 120 finished turns/)
  judge(few, few, heat({ turns: 30, finished: 30, empty: 10 }))
  assert.throws(() => judge(heat({ frames: [3.5] }), heat({ frames: [3.5] })), /pooled median/)
  assert.throws(() => judge(heat({ frames: [1, 1, 1, 7] })), /pooled 95th/)
})

test('a sample with a turn unaccounted for is refused', () => {
  assert.throws(() => checkCounts(heat({ committed: 169 })), /no record count/)
  assert.throws(() => checkCounts(heat({ onTime: 212 })), /8 decisions without/)
  checkCounts(heat({ onTime: 213 }))
  // One turn was both late and missed.
  checkCounts(heat({ late: 1, missed: 1, unread: 1, onTime: 219 }))
  assert.throws(() => checkCounts(heat({ finished: 212 })), /212 of 220/)
})

// gather() over a list of what each race gives.
const run = async (...races) => {
  const all = races.length
  const samples = await gather(
    async () => races.shift(),
    limits,
    () => {},
  )
  return { pooled: samples.length, raced: all - races.length }
}

test('samples are raced until two are slowed enough and hold 150 turns, with three spares', async () => {
  const slack = heat({ slowed: false })
  const short = heat({ turns: 40, finished: 40, empty: 10 })
  assert.deepEqual(await run(heat(), heat(), heat()), { pooled: 2, raced: 2 })
  assert.deepEqual(await run(short, short, short, short, short), { pooled: 4, raced: 4 })
  assert.deepEqual(await run(short, ...Array(6).fill(heat({ finished: 1 }))), { pooled: 6, raced: 6 })
  assert.deepEqual(await run(slack, null, slack, heat(), heat()), { pooled: 2, raced: 5 })
  await assert.rejects(run(heat(), slack, null, null, slack, heat()), /4 samples were slowed too little/)
})

test('a heat slowed too little for the mark still fails it by losing 2% of its decisions', async () => {
  const lossy = heat({ slowed: false, missed: 11, unread: 11 })
  await assert.rejects(run(heat(), lossy, heat()), /0 late and 11 missed decisions in 220 turns/)
})
