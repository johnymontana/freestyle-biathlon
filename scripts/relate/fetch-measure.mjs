// Downloads the results of a paired comparison that ran on CI (.github/workflows/mind-frames.yml).
//   node scripts/relate/fetch-measure.mjs <plan id> --out DIR [--run RUN_ID]
// Each cell lands in DIR/<cell name>/ with baseline.json, report.json and measure.json, which holds
// the commit, the plan and the cell. Without --run it takes the newest run that has results for the
// plan. Without a plan id, --run takes every cell of that run. Folders already in DIR are kept, so
// the command can be repeated while a run is going. Needs `gh`, signed in, and `unzip`.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { planCells } from './measure-plan.mjs'

const REPO = 'johnymontana/freestyle-biathlon'
// Runs from before the plan file have no id in front.
const CELL = /^(?:([A-Za-z0-9][A-Za-z0-9-]*)-)?r[23]-(?:unpaced|60|30)-[1-9]\d*-(?:on|off)$/

// The artifacts to fetch: the plan's cells from one run, the newest unless a run is given.
export function selectCells(artifacts, id, run) {
  const cells = artifacts.filter((a) => {
    const match = CELL.exec(a.name)
    return match && (id === undefined || match[1] === id) && (run === undefined || a.run === run)
  })
  const newest = Math.max(...cells.map((a) => a.run))
  return cells.filter((a) => a.run === newest)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { out: { type: 'string' }, run: { type: 'string' } },
  })
  const [id] = positionals
  const run = values.run === undefined ? undefined : Number(values.run)
  if (!values.out || positionals.length > 1 || (!id && !run) || Number.isNaN(run)) {
    console.error('usage: node scripts/relate/fetch-measure.mjs <plan id> --out DIR [--run RUN_ID]')
    process.exit(2)
  }
  const gh = (...args) => execFileSync('gh', ['api', ...args], { maxBuffer: 2 ** 30 })
  const path = `repos/${REPO}/actions/${run ? `runs/${run}/` : ''}artifacts?per_page=100`
  const jq = '.artifacts[] | {id, name, expired, run: .workflow_run.id}'
  const found = gh('--paginate', path, '--jq', jq).toString().trim()
  const cells = selectCells(found ? found.split('\n').map((line) => JSON.parse(line)) : [], id, run)
  if (!cells.length) {
    console.error('No results found. Check the plan id, and whether a cell of the run has finished.')
    process.exit(1)
  }

  console.log('run ' + cells[0].run)
  mkdirSync(values.out, { recursive: true })
  for (const { id: artifact, name, expired } of cells) {
    const dir = join(values.out, name)
    if (existsSync(dir)) console.log('kept ' + name)
    else if (expired) console.log('expired ' + name)
    else {
      // Unpack beside the target, so an interrupted download never looks complete.
      const part = mkdtempSync(join(values.out, '.part-'))
      try {
        writeFileSync(join(part, 'cell.zip'), gh(`repos/${REPO}/actions/artifacts/${artifact}/zip`))
        execFileSync('unzip', ['-q', join(part, 'cell.zip'), '-d', join(part, 'cell')])
        renameSync(join(part, 'cell'), dir)
      } finally {
        rmSync(part, { recursive: true })
      }
      console.log('got ' + name)
    }
  }
  const record = cells.map(({ name }) => join(values.out, name, 'measure.json')).find(existsSync)
  if (record) {
    const { commit, plan } = JSON.parse(readFileSync(record, 'utf8'))
    const missing = planCells(plan).filter(({ name }) => !existsSync(join(values.out, name)))
    console.log('commit ' + commit)
    for (const { name } of missing) console.log('missing ' + name)
    if (missing.length) process.exitCode = 1
  }
}
