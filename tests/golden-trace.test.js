import test from 'node:test'
import assert from 'node:assert/strict'
import { firstDivergence, savedTrace, traceHeat, traced, valuesAt } from '../scripts/relate/trace.mjs'

// A golden heat traced tick by tick: when it differs on another platform, the failure names the
// first tick and the fields, with this platform's values, so the cause can be found from one CI
// log (#235). Saved on arm64 macOS with: node scripts/relate/trace.mjs --write
for (const set of traced) {
  test(`golden heat ${set.course} under rules ${set.rules} matches its saved trace tick by tick`, (t) => {
    const saved = savedTrace(set)
    const now = traceHeat(set)
    const diff = firstDivergence(saved, now)
    if (!diff) return
    const report = [
      `${process.platform} ${process.arch} node ${process.version}`,
      `first difference at tick ${diff.at}` + (diff.fields.length ? ` (block ${diff.block})` : ''),
      `fields differing in that block: ${diff.fields.join(', ') || 'none recorded'}`,
    ]
    if (typeof diff.at === 'number' && diff.fields.length) {
      const values = valuesAt(set, diff.at, diff.fields)
      for (const [f, v] of Object.entries(values ?? {}))
        report.push(`  ${f} at tick ${diff.at}: ${v.join(' | ')}`)
      const before = valuesAt(set, diff.at - 1, diff.fields)
      for (const [f, v] of Object.entries(before ?? {}))
        report.push(`  ${f} at tick ${diff.at - 1}: ${v.join(' | ')}`)
    }
    for (const line of report) t.diagnostic(line)
    assert.fail(report.join('\n'))
  })
}
