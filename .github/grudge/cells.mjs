// The races of plan.json, one runner each. Lives on claude/relate-grudge-races alone and is never merged.
//   node .github/grudge/cells.mjs            checks the plan and writes the matrix to GITHUB_OUTPUT
// Seeds are 1 to 100, or the one held-out block below, which must stand in the ledger with the race key of
// this very code.
import { appendFileSync, readFileSync } from 'node:fs'
import { codeKeys } from '../../scripts/relate/code-key.mjs'

const BLOCK = { start: 1400001, seeds: 400, plan: 'grudge-final' }
const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
const { id, start, seeds, piece, kinds } = read('./plan.json')
const need = (ok, why) => {
  if (!ok) throw new Error(why)
}
need(/^[a-z0-9-]{1,40}$/.test(id), 'id')
need(
  [start, seeds, piece].every((n) => Number.isInteger(n) && n > 0),
  'whole numbers',
)
const heldOut = start > 100
if (heldOut) {
  need(id === BLOCK.plan && start === BLOCK.start && seeds === BLOCK.seeds, 'not the registered block')
  const entry = read('../../scripts/relate/held-out-blocks.json').find((it) => it.start === start)
  need(entry?.plan === id && entry.seeds === seeds, 'the block is not in the ledger')
  need(entry.race === codeKeys(process.cwd()).race, 'the ledger names other racing code')
} else need(start + seeds - 1 <= 100, 'tuning seeds end at 100')

const cells = kinds.flatMap(({ player, difficulties, rivals, courses, together = false }) =>
  difficulties.flatMap((difficulty) =>
    rivals.flatMap((n) =>
      (together ? [courses.join()] : courses).flatMap((course) =>
        Array.from({ length: Math.ceil(seeds / piece) }, (_, i) => {
          const from = start + i * piece
          return {
            name: [player, difficulty, n, together ? 'icy' : course, from].join('-'),
            heldOut,
            args: [
              ...[
                '--courses',
                course,
                '--seeds',
                Math.min(piece, start + seeds - from),
                '--seed-start',
                from,
              ],
              ...['--rivals', n, '--difficulty', difficulty, '--player', player],
            ].map(String),
          }
        }),
      ),
    ),
  ),
)
need(cells.length <= 80, 'too many cells')
for (const { name, args } of cells) console.log(name, args.join(' '))
if (process.env.GITHUB_OUTPUT)
  appendFileSync(process.env.GITHUB_OUTPUT, `matrix=${JSON.stringify({ include: cells })}\n`)
