// The calibration unit that pnpm perf and the timing tests divide by: the median time of the fixed
// workload in src/frame-trial-heat.js on this machine, so a limit stated in units follows the
// runner's speed rather than a fixed number of milliseconds.
import { calibrate } from '../src/frame-trial-heat.js'

export const RUNS = 7

// The median time of fn over RUNS runs, after one warm-up run, in milliseconds.
export function median(fn, runs = RUNS) {
  fn()
  const times = []
  for (let i = 0; i < runs; i++) {
    const start = performance.now()
    fn()
    times.push(performance.now() - start)
  }
  return times.sort((a, b) => a - b)[Math.floor(runs / 2)]
}

// The calibration unit in milliseconds.
export const calibrationUnit = (runs = RUNS) => median(calibrate, runs)
