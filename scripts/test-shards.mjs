// Shares the Node test files out among CI's runners: `node scripts/test-shards.mjs coverage 3/12`
// prints the files of the third of twelve. Every file goes to exactly one runner, the longest first
// and each to the runner with the least to do so far, so a new file needs no entry here.
// tests/test-shards.test.js runs the workflow's own steps to check that.
import { readdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

// Seconds on a typical GitHub runner, plain and under coverage, for each file that takes 5 s or
// 10 s. From the logs of six CI runs of 22 and 23 December 2026. A slow runner takes half as long
// again, or more. When CI warns that a shard passed half its limit, time the new or grown file and
// set it here.
// The times of holds, intent, mind-holds, perceive and timing/shortcut are from CI run 51356130572.
// Coverage logs give no time per file, so the coverage times of the first four are estimates: 1.15 times
// plain. Replace them when they can be measured. The runner of
// timing/shortcut was slow, so its time is that of the log divided by 0.72. minds-equal was timed
// alone on a machine with four cores, all of which it uses, and its coverage time is an estimate too.
// compare-arms, compare-control, gate-tips, grudge, learn, mind-join, record-abort, run-home, who-knew and timing/record were
// timed alone on such machines, with coverage estimated in the same way.
// compare-baseline, mind-record, mind-trees and split-field are from CI runs 51802744017 and 51836327859, each
// time divided by how slow its runner was with the other files here. Their coverage is an estimate too.
// compare-failure, compare-heats, experiment-plan, first-block, graph-view, learning-mark, marks, marks-real,
// measure-plan and paired-check were timed so both ways. compare-heats uses all four cores: on
// two it took 158 s, not 91.
export const SECONDS = {
  'autopilot.test.js': [6, 28],
  'calls.test.js': [3, 15],
  'career.test.js': [8, 13],
  'carto-relief.test.js': [4, 12],
  'compare-arms.test.js': [20, 23],
  'compare-baseline.test.js': [11, 13],
  'compare-control.test.js': [10, 12],
  'compare-failure.test.js': [22, 25],
  'compare-heats.test.js': [100, 130],
  'course-graph.test.js': [11, 12],
  'course-lint.test.js': [9, 16],
  'distribution.test.js': [15, 2],
  'experiment-plan.test.js': [7, 8],
  'feelings.test.js': [2, 12],
  'first-block.test.js': [8, 12],
  'flight-audio.test.js': [3, 16],
  'flight-motion.test.js': [4, 16],
  'flight-mountain.test.js': [4, 13],
  'flight-pilot.test.js': [20, 104],
  'flight-route.test.js': [2, 10],
  'flight-terrain.test.js': [8, 41],
  'flight-zones.test.js': [7, 30],
  'follow.test.js': [6, 22],
  'gate-tips.test.js': [22, 25],
  'golden-heats.test.js': [25, 77],
  'graph-view.test.js': [7, 9],
  'grudge.test.js': [30, 35],
  'heat-capture.test.js': [5, 8],
  'heat-graph.test.js': [11, 14],
  'heat.test.js': [26, 56],
  'heli-ski-tour.test.js': [12, 69],
  'holds.test.js': [33, 38],
  'intent.test.js': [39, 45],
  'learn.test.js': [5, 6],
  'learning-mark.test.js': [18, 26],
  'map-cache.test.js': [46, 267],
  'map-golden.test.js': [3, 15],
  'marks.test.js': [44, 53],
  'marks-real.test.js': [18, 23],
  'measure-plan.test.js': [36, 37],
  'mind-history.test.js': [7, 8],
  'mind-holds.test.js': [12, 14],
  'mind-join.test.js': [15, 17],
  'mind-loop.test.js': [57, 74],
  'mind-record.test.js': [56, 65],
  'mind-trees.test.js': [110, 127],
  'mind-turn.test.js': [6, 9],
  'mind.test.js': [16, 16],
  'minds-equal.test.js': [105, 135],
  'packs.test.js': [12, 6],
  'paired-check.test.js': [8, 13],
  'payoff-choice.test.js': [13, 15],
  'perceive.test.js': [8, 9],
  'poses.test.js': [36, 84],
  'quality-gate.test.js': [5, 11],
  'race.test.js': [6, 20],
  'range-gate.test.js': [7, 20],
  'record-abort.test.js': [5, 6],
  'replay.test.js': [55, 62],
  'rival-policy.test.js': [47, 192],
  'rival-range.test.js': [17, 56],
  'rows.test.js': [6, 7],
  'run-home.test.js': [69, 79],
  'scenery-geometry.test.js': [14, 63],
  'scenery-integration.test.js': [10, 36],
  'scenery-parity.test.js': [4, 16],
  'scenery-skyline.test.js': [9, 37],
  'scenery-views.test.js': [20, 52],
  'shortcut.test.js': [7, 8],
  'split-field.test.js': [90, 104],
  'timing/payoff.test.js': [5, 0],
  'timing/record.test.js': [11, 0],
  'timing/shortcut.test.js': [7, 0],
  'who-knew.test.js': [31, 36],
  'wildlife.test.js': [8, 38],
}
// The other files average 0.8 s and 1.5 s.
const OTHER = [1, 2]

// Coverage leaves out tests/timing, whose limits do not hold under instrumentation.
const SUITES = { unit: ['', 'timing/'], coverage: [''] }

export const testFiles = (suite) =>
  SUITES[suite]
    .flatMap((folder) =>
      readdirSync(new URL('../tests/' + folder, import.meta.url)).map((name) => folder + name),
    )
    .filter((name) => name.endsWith('.test.js'))

export function shards(suite, total, files = testFiles(suite)) {
  const seconds = (file) => (SECONDS[file] ?? OTHER)[suite === 'unit' ? 0 : 1]
  const bins = Array.from({ length: total }, () => ({ seconds: 0, files: [] }))
  for (const file of [...files].sort((a, b) => seconds(b) - seconds(a) || (a < b ? -1 : 1))) {
    const bin = bins.reduce((least, next) => (next.seconds < least.seconds ? next : least))
    bin.files.push('tests/' + file)
    bin.seconds += seconds(file)
  }
  return bins
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [suite, shard = ''] = process.argv.slice(2)
  const [index, total] = shard.split('/').map(Number)
  if (!Object.hasOwn(SUITES, suite) || !(index >= 1 && index <= total))
    throw new Error('Usage: node scripts/test-shards.mjs unit|coverage INDEX/TOTAL')
  const { files, seconds } = shards(suite, total)[index - 1]
  console.error(`${suite} ${shard}: ${files.length} files, about ${seconds} s on a typical runner`)
  console.log(files.sort().join(' '))
}
