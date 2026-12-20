// Size budget gate. Run after `pnpm build` and `pnpm offline`. Fails when a measured
// size is over its budget in scripts/size-budget.json. Sizes are deterministic, so
// this is a strict gate; budgets leave about 5% room over the size when last set.
//
//   node scripts/size-budget.mjs           check against the budgets
//   node scripts/size-budget.mjs --update  set each budget to the current size + 5%
import { appendFileSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { brotliCompressSync } from 'node:zlib'

const root = new URL('..', import.meta.url).pathname
const dist = join(root, 'dist')
const budgetUrl = new URL('size-budget.json', import.meta.url)
const HEADROOM = 1.05

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)],
  )
const brotli = (path) => brotliCompressSync(readFileSync(path)).length
const scripts = files(join(dist, 'assets')).filter((path) => path.endsWith('.js'))
// The entry sits at the top of dist/assets; a lazy chunk named index (dist/assets/relate/) is not it.
const entry = scripts.filter((path) => /\/assets\/index-[\w-]{8}\.js$/.test(path))
if (entry.length !== 1) throw new Error(`Expected one entry chunk in dist/assets, found ${entry.length}`)

const sizes = {
  'entry JS (brotli)': brotli(entry[0]),
  'all JS (brotli)': scripts.reduce((sum, path) => sum + brotli(path), 0),
  'web build (raw)': files(dist).reduce((sum, path) => sum + statSync(path).size, 0),
  'Glacier-Rush.html (raw)': statSync(join(root, 'Glacier-Rush.html')).size,
}

if (process.argv.includes('--update')) {
  const budgets = Object.fromEntries(
    Object.entries(sizes).map(([name, size]) => [name, Math.ceil(size * HEADROOM)]),
  )
  writeFileSync(budgetUrl, JSON.stringify(budgets, null, 2) + '\n')
  console.log('Wrote', budgetUrl.pathname)
  process.exit(0)
}

const budgets = JSON.parse(readFileSync(budgetUrl, 'utf8'))
const kb = (n) => (n / 1024).toFixed(1) + ' KiB'
let failed = false
const rows = Object.entries(sizes).map(([name, size]) => {
  const budget = budgets[name]
  if (budget === undefined)
    throw new Error(`No budget for "${name}": run node scripts/size-budget.mjs --update`)
  const ok = size <= budget
  if (!ok) failed = true
  return `| ${name} | ${kb(size)} | ${kb(budget)} | ${((100 * size) / budget).toFixed(1)}% | ${ok ? 'ok' : 'FAIL'} |`
})
const table = ['| Measure | Size | Budget | Used | |', '|---|---|---|---|---|', ...rows, '']
console.log(table.join('\n'))
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, '### Size budget\n\n' + table.join('\n'))
if (failed) {
  console.error(
    'Over budget. If the growth is intended, run node scripts/size-budget.mjs --update and explain it in the PR.',
  )
  process.exit(1)
}
