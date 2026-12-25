// Downloads the results of a paired comparison that ran on CI (.github/workflows/mind-frames.yml), or
// of an experiment (.github/workflows/relate-experiment.yml).
//   node scripts/relate/fetch-measure.mjs <plan id> --out DIR [--run RUN_ID]
// Each cell lands in DIR/<cell name>/ with baseline.json, report.json and measure.json, which holds
// the commit, the plan and the cell. A frames cell has frames.log and measure.json. Without --run it
// takes the newest run that has results for the plan. Without a plan id, --run takes every cell of
// that run. Folders already in DIR are kept, so the command can be repeated while a run is going.
// Needs `gh`, signed in, and `unzip`.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { planCells as experimentCells } from './experiment-plan.mjs'
import { planCells } from './measure-plan.mjs'

const REPO = 'johnymontana/freestyle-biathlon'
// Runs from before the plan file have no id in front, and older plans raced all courses in one cell.
const CELL = /^(?:([A-Za-z0-9][A-Za-z0-9-]*)-)?r[23]-(?:unpaced|60|30)-(?:[a-z-]+-)?[1-9]\d*-(?:on|off)$/
// An experiment's plan holds its one learning setting, so its cells leave that out.
const EXPERIMENT = /^(exp-[a-z0-9-]+)-(?:r[23]-(?:unpaced|60|30)-[1-9]\d*|frames-[146])$/

// The artifacts to fetch: the plan's cells from one run, the newest unless a run is given.
export function selectCells(artifacts, id, run) {
  const cells = artifacts.filter((a) => {
    const match = CELL.exec(a.name) ?? EXPERIMENT.exec(a.name)
    return match && (id === undefined || match[1] === id) && (run === undefined || a.run === run)
  })
  const newest = Math.max(...cells.map((a) => a.run))
  return cells.filter((a) => a.run === newest)
}

const PAGE = 100

// Reads pages of artifacts, newest first, until they hold every cell of the plan or run out.
// `page(n)` gives page n. `planned(artifact)` names the cells of the plan behind an artifact, or is
// null when that can't be read. Without an id every page of the run is read.
export function findCells(page, planned, id, run) {
  const seen = new Map()
  const names = new Map()
  for (let n = 1; ; n++) {
    const list = page(n)
    // A new artifact moves the others down, so one can appear on two pages.
    for (const artifact of list) seen.set(artifact.id, artifact)
    const cells = selectCells([...seen.values()], id, run)
    if (list.length < PAGE) return cells
    if (id === undefined || !cells.length) continue
    const key = cells[0].run
    if (!names.has(key)) names.set(key, planned(cells[0]))
    if (names.get(key)?.every((name) => cells.some((cell) => cell.name === name))) return cells
  }
}

const recordCells = ({ experiment, plan }) => (experiment ? experimentCells : planCells)(plan)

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
  const path = `repos/${REPO}/actions/${run ? `runs/${run}/` : ''}artifacts?per_page=${PAGE}`
  const jq = '.artifacts[] | {id, name, expired, run: .workflow_run.id}'
  const page = (n) => {
    const found = gh(`${path}&page=${n}`, '--jq', jq).toString().trim()
    return found ? found.split('\n').map((line) => JSON.parse(line)) : []
  }
  const unpack = (artifact, dir) => {
    writeFileSync(join(dir, 'cell.zip'), gh(`repos/${REPO}/actions/artifacts/${artifact}/zip`))
    execFileSync('unzip', ['-q', join(dir, 'cell.zip'), '-d', join(dir, 'cell')])
    return join(dir, 'cell')
  }
  const planned = ({ id: artifact, expired }) => {
    if (expired) return null
    const dir = mkdtempSync(join(tmpdir(), 'fetch-measure-'))
    try {
      const record = JSON.parse(readFileSync(join(unpack(artifact, dir), 'measure.json'), 'utf8'))
      return recordCells(record).map(({ name }) => name)
    } finally {
      rmSync(dir, { recursive: true })
    }
  }
  const cells = findCells(page, planned, id, run)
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
        renameSync(unpack(artifact, part), dir)
      } finally {
        rmSync(part, { recursive: true })
      }
      console.log('got ' + name)
    }
  }
  const record = cells.map(({ name }) => join(values.out, name, 'measure.json')).find(existsSync)
  if (record) {
    const measured = JSON.parse(readFileSync(record, 'utf8'))
    const missing = recordCells(measured).filter(({ name }) => !existsSync(join(values.out, name)))
    console.log('commit ' + measured.commit)
    for (const { name } of missing) console.log('missing ' + name)
    if (missing.length) process.exitCode = 1
  }
}
