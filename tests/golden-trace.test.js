import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SPAN,
  courseLines,
  firstDivergence,
  lines,
  savedTrace,
  traceHeat,
  traced,
  valuesAt,
} from '../scripts/relate/trace.mjs'

// A golden heat traced tick by tick: when it differs on another platform, the failure names the
// first tick, the fields and riders, and prints every traced value there, so the cause can be
// found from one CI log (#235). Run the printed --at command on the saving machine and diff.
// After an intended change, node scripts/relate/golden.mjs --write refreshes the trace.
// Saved on arm64 macOS.
for (const set of traced) {
  test(`golden heat ${set.course} under rules ${set.rules} matches its saved trace tick by tick`, (t) => {
    const diff = firstDivergence(savedTrace(set), traceHeat(set))
    if (!diff) return
    const report = [`${process.platform} ${process.arch} node ${process.version}`]
    if (diff.at === 'course geometry') {
      report.push(
        `first difference in the course: ${diff.section}, values ${diff.block * SPAN} to ${diff.block * SPAN + SPAN - 1}`,
        `course sections differing: ${diff.sections.join(', ')}`,
        `compare with: node scripts/relate/trace.mjs --course ${diff.section} ${diff.block}`,
        ...courseLines(set, diff.section, diff.block),
      )
    } else if (diff.at === 'course items') {
      report.push('first difference in the course items (gates, crystals, trees, wildlife) at the first tick')
    } else {
      report.push(
        `first difference at tick ${diff.at}${diff.length ?? ''}` +
          (diff.block === undefined ? '' : ` (block ${diff.block})`),
        `fields differing in that block: ${diff.fields.join(', ') || 'none recorded'}`,
        `riders differing in that block: ${diff.riders.join(', ') || 'none recorded'}`,
        `fields traced now but not saved: ${diff.added.join(', ') || 'none'}; saved but not traced now: ${diff.removed.join(', ') || 'none'}`,
        `compare with: node scripts/relate/trace.mjs --at ${diff.at} (or, after an intended change, node scripts/relate/golden.mjs --write)`,
      )
      if (typeof diff.at === 'number')
        for (const k of [diff.at - 1, diff.at]) if (k >= 0) report.push(...lines(valuesAt(set, k), k))
    }
    for (const line of report) t.diagnostic(line)
    assert.fail(report.slice(0, 6).join('\n'))
  })
}

test('firstDivergence names fields traced on only one side', () => {
  const trace = (fields) => ({
    geometry: {},
    items: 'i',
    fields,
    ticks: [fields.join()],
    blocks: Object.fromEntries(fields.map((f) => [f, ['h']])),
    riders: [['r']],
  })
  assert.equal(firstDivergence(trace(['x', 'y']), trace(['x', 'y'])), null)
  const diff = firstDivergence(trace(['x', 'gone']), trace(['x', 'new']))
  assert.equal(diff.at, 0)
  assert.deepEqual(diff.added, ['new'])
  assert.deepEqual(diff.removed, ['gone'])
  assert.deepEqual(diff.fields, ['gone'])
})
