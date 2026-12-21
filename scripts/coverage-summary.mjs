// Turns coverage/lcov.info into a Markdown table: total line, branch and function
// coverage, every file below 50% line coverage, and the src files missing from the
// report: never loaded by a test, or loaded only through Vite, whose transformed
// modules Node cannot map back to src. Totals leave them out. Report only.
import { appendFileSync, readdirSync, readFileSync } from 'node:fs'

const records = readFileSync(new URL('../coverage/lcov.info', import.meta.url), 'utf8').split('end_of_record')
const files = []
for (const record of records) {
  const field = (key) => Number(record.match(new RegExp(`^${key}:(\\d+)`, 'm'))?.[1] ?? 0)
  const path = record.match(/^SF:(.*)$/m)?.[1]
  if (!path) continue
  files.push({
    path: path.slice(
      path.lastIndexOf('/src/') >= 0 ? path.lastIndexOf('/src/') + 1 : path.lastIndexOf('/scripts/') + 1,
    ),
    lines: [field('LH'), field('LF')],
    branches: [field('BRH'), field('BRF')],
    functions: [field('FNH'), field('FNF')],
  })
}
const pct = ([hit, found]) => (found ? (100 * hit) / found : 100)
const sum = (key) => files.reduce(([h, f], file) => [h + file[key][0], f + file[key][1]], [0, 0])
const low = files.filter((file) => pct(file.lines) < 50).sort((a, b) => pct(a.lines) - pct(b.lines))

const seen = new Set(files.map((file) => file.path))
const unloaded = readdirSync(new URL('../src/', import.meta.url))
  .filter((name) => name.endsWith('.js') && !seen.has('src/' + name))
  .map((name) => 'src/' + name)

const table = [
  `${files.length} files. Lines ${pct(sum('lines')).toFixed(1)}%, branches ${pct(sum('branches')).toFixed(1)}%, functions ${pct(sum('functions')).toFixed(1)}%.`,
  '',
  '| Below 50% lines | Lines | Branches | Functions |',
  '|---|---|---|---|',
  ...low.map(
    (f) =>
      `| ${f.path} | ${pct(f.lines).toFixed(0)}% | ${pct(f.branches).toFixed(0)}% | ${pct(f.functions).toFixed(0)}% |`,
  ),
  '',
  `Missing from the report (${unloaded.length}; never loaded by a test, or loaded only through Vite): ${unloaded.map((path) => '`' + path + '`').join(', ')}`,
  '',
]
console.log(table.join('\n'))
if (process.env.GITHUB_STEP_SUMMARY && !process.env.COVERAGE_SHARD)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, '### Test coverage (report only)\n\n' + table.join('\n'))
