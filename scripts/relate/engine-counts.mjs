// Whether the engine behind the minds of a judged run worked. A mind whose engine fails goes on racing by the
// rule policy or by its last choice, so its falls say nothing of the minds and look like any others.
// marks.mjs, learning-mark.mjs and paired-check.mjs ask this of every cell in a folder before they judge it.
// It reads only the counters that each heat with minds saves (observeMoves in mind-measures.mjs) and works out
// no mark, so the two computations of the learned trees' mark still share none of their figures.
//
// A turn's error and a decision that could not be read each leave a mind with less than it is judged for, and
// no heat without a page has any of its own: one is one too many. A late decision takes effect some ticks on
// and a missed one never. Together they may be under LOST of the turns, in each column of a cell by itself, as
// on the page (`lost` in tests/browser/frame-marks.js).
export const LOST = 0.02
const COUNTS = ['turns', 'errors', 'recordsUnread', 'late', 'missed']

export const noCounts = () => ({ heats: 0, ...Object.fromEntries(COUNTS.map((key) => [key, 0])) })
export const addCounts = (a, b) => Object.fromEntries(Object.keys(a).map((key) => [key, a[key] + b[key]]))

// The counters of one cell added up, over its saved heats (`rows`) and over the columns of a row that race
// minds, as { counts, fault }. `fault` says in words why the cell can't carry a verdict, or is null.
export function engineCounts(cell, rows, columns) {
  let counts = noCounts()
  const no = (fault) => ({ counts, fault })
  for (const column of columns) {
    const own = noCounts()
    const failed = []
    for (const row of rows) {
      own.heats++
      for (const key of COUNTS) {
        const count = row[column]?.[key]
        // A heat without a turn was raced without its minds.
        if (!Number.isSafeInteger(count) || count < (key === 'turns' ? 1 : 0))
          return no(
            `${cell} has ${JSON.stringify(count) ?? 'nothing'} for ${key} in the heat of ${column} on seed ${row.seed}, ` +
              'so nothing says whether the engine of its minds worked',
          )
        own[key] += count
      }
      if (row[column].errors || row[column].recordsUnread) failed.push(row.seed)
    }
    counts = addCounts(counts, own)
    if (failed.length)
      return no(
        `${cell} counts ${own.errors} errors and ${own.recordsUnread} unread decisions in the heats of ${column}, ` +
          `the first on seed ${failed[0]}: the engine of its minds failed`,
      )
    if ((own.late + own.missed) / own.turns >= LOST)
      return no(
        `${cell} counts ${own.late} late and ${own.missed} missed decisions in the ${own.turns} turns of ${column}, ` +
          `and they must be under ${LOST * 100}%`,
      )
  }
  return no(null)
}

// The line that stands beside a verdict.
export const engineLine = ({ heats, turns, errors, recordsUnread, late, missed }) =>
  `Engine of the minds, in all ${heats} heats that have them: ${turns} turns, ${errors} errors, ` +
  `${recordsUnread} unread decisions, ${late} late and ${missed} missed decisions.`
