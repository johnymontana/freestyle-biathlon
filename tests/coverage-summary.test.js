import assert from 'node:assert/strict'
import test from 'node:test'
import { coverageFiles } from '../scripts/coverage-data.mjs'

test('coverage totals union shard hits, including same-named callbacks and untaken branches', () => {
  const inputs = [0, 1].map(
    (shard) => `SF:src/atlas.js
FN:192,Atlas.$.onclick
FN:193,Atlas.$.onclick
FNDA:${shard},Atlas.$.onclick
FNDA:${1 - shard},Atlas.$.onclick
DA:192,1
DA:193,${shard}
DA:194,0
BRDA:192,0,0,${shard}
BRDA:192,1,0,0
end_of_record
`,
  )
  assert.deepEqual(coverageFiles(inputs), [
    { path: 'src/atlas.js', lines: [2, 3], branches: [1, 2], functions: [2, 2] },
  ])
})
