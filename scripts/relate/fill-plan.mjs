// Writes the plan of a held-out run and its ledger entry, in the shape that is registered in #430.
//   node scripts/relate/fill-plan.mjs first <plan id> --start SEED --date YYYY-MM-DD
//     [--after <plan id> --reason "why that first block has no verdict"]
//   node scripts/relate/fill-plan.mjs rehearsal <plan id> --start SEED --date YYYY-MM-DD
//     the same shape on ten seeds, which judges nothing
//   node scripts/relate/fill-plan.mjs second <plan id> --of <plan id> --start SEED --date YYYY-MM-DD
//     --cell course:rules:fps [--cell course:rules:fps]
//   node scripts/relate/fill-plan.mjs sixty <plan id> --of <plan id>
// Run it on a clean checkout of the code that is to be raced, at the root: the entry names its keys. It
// writes two files and starts nothing. Look at them, commit the two alone, then check the commit with
// measure-plan.mjs --before. A push of that commit can spend the seeds for good.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { format, resolveConfig } from 'prettier'
import { lines } from '../../src/geo.js'
import { LEDGER, PLAN, codeKeys } from './code-key.mjs'
import { COMPARISON_COURSES, REHEARSAL, REPORTED_ARM, checkPlan } from './measure-plan.mjs'

const four = (label, start) =>
  [0, 1, 2, 3].map((i) => ({ label: `${label}-${i + 1}`, start: start + 100 * i }))
const common = { seeds: 100, flags: { learning: 'off' } }

// The plan and its ledger entry, which is null for a 60 fps follow-up. `keys` are those of codeKeys.
export function fillPlan(kind, { id, of, start, date, cells, after, reason, keys, ledger }) {
  const entry = { start, seeds: 400, date, plan: id }
  if (kind === 'first') {
    const [first, ...rest] = four('held-out', start)
    const others = lines.map((line) => line.id).filter((course) => !COMPARISON_COURSES.includes(course))
    return {
      plan: {
        id,
        purpose:
          'The falls and overtakes marks on 400 held-out seeds. The first 100 also check the 60 fps race and race every course and the mind without tree learning.',
        blocks: [
          {
            ...first,
            fps: ['unpaced', 60, 30],
            courses: [...COMPARISON_COURSES, ...others],
            ablate: [REPORTED_ARM],
          },
          ...rest,
        ],
        rules: [2, 3],
        fps: ['unpaced', 30],
        courses: COMPARISON_COURSES,
        ablate: [],
        ...common,
      },
      entry: {
        ...entry,
        measured: 'The falls and overtakes marks, with the 60 fps check, all courses and the arm trunks',
        ...keys,
        ...(after !== undefined && { after }),
        ...(reason !== undefined && { reason }),
      },
    }
  }
  if (kind === 'rehearsal') {
    const { plan } = fillPlan('first', { id, start, date, keys })
    let next = start
    // As many blocks as the real run has, so that the matrix is as large.
    const blocks = [REHEARSAL.check, 3, 2, 2].map((seeds, i) => {
      const block = { ...plan.blocks[i], label: 'rehearsal-' + (i + 1), start: next, seeds }
      next += seeds
      return block
    })
    return {
      plan: {
        ...plan,
        rehearsal: true,
        purpose: 'Rehearses the run of the marks on ten seeds. Judges nothing.',
        blocks,
      },
      entry: {
        ...entry,
        seeds: REHEARSAL.marks,
        measured: 'A rehearsal of the run of the marks on ten seeds, which judges nothing',
        rehearsal: true,
        ...keys,
      },
    }
  }
  if (kind === 'second')
    return {
      plan: {
        id,
        purpose: `Decision 14: the cells that missed a mark in ${of}, on 400 more held-out seeds.`,
        second: { of, cells },
        blocks: four('second', start),
        ...common,
      },
      entry: {
        ...entry,
        measured: `Decision 14: the cells that missed in ${of}, judged on both blocks together`,
        ...keys,
        secondOf: of,
      },
    }
  if (kind !== 'sixty') throw new Error('the kind of plan is first, rehearsal, second or sixty')
  const first = ledger.find((e) => e.plan === of)
  if (!first) throw new Error(`${LEDGER} has no entry for plan ${of}`)
  return {
    plan: {
      id,
      purpose: `The 60 fps cells on all 400 seeds of ${of}, as a heat of them was not the unpaced one.`,
      sixty: { of },
      blocks: four('sixty', first.start),
      ...common,
    },
    entry: null,
  }
}

const readCell = (text) => {
  const [course, rules, fps, ...more] = text.split(':')
  if (!fps || more.length) throw new Error('a cell is course:rules:fps, not ' + text)
  return { course, rules: Number(rules), fps: fps === 'unpaced' ? fps : Number(fps) }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const text = { type: 'string' }
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: {
        ...{ of: text, start: text, date: text, after: text, reason: text },
        cell: { type: 'string', multiple: true, default: [] },
      },
    })
    const [kind, id, ...rest] = positionals
    if (!id || rest.length)
      throw new Error('give the kind of plan, first, rehearsal, second or sixty, and its id')
    const keys = codeKeys(process.cwd())
    const ledger = JSON.parse(readFileSync(LEDGER, 'utf8'))
    const { cell, start, ...given } = values
    const { plan, entry } = fillPlan(kind, {
      ...given,
      ...{ id, keys, ledger, start: Number(start), cells: cell.map(readCell) },
    })
    const next = entry ? [...ledger, entry] : ledger
    checkPlan(plan, next)
    for (const [path, value] of entry
      ? [
          [PLAN, plan],
          [LEDGER, next],
        ]
      : [[PLAN, plan]]) {
      const options = { ...(await resolveConfig(path)), filepath: path }
      writeFileSync(path, await format(JSON.stringify(value, null, 2), options))
      console.log('wrote ' + path)
    }
  } catch (error) {
    console.error('Nothing written: ' + error.message)
    process.exitCode = 1
  }
}
