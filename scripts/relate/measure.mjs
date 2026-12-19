// Sampling for the bench, the Node gateway and the tests. Not part of the game runtime.
import { now } from '../../src/relate/execute.js'

// `warm` untimed calls, then `n` timed ones; fn gets the call index. Returns the n durations in ms.
export function sample(fn, n, warm) {
  for (let i = 0; i < warm; i++) fn(i)
  const out = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const t = now()
    fn(i + warm)
    out[i] = now() - t
  }
  return out
}

// The p quantile (0 to 1) of an ascending array: the entry at floor(p * length), capped at the last.
export const quantile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]

// Median, 95th percentile and worst case of samples in ms.
export function sampleStats(samples) {
  const s = Float64Array.from(samples).sort()
  return { median: quantile(s, 0.5), p95: quantile(s, 0.95), worst: s[s.length - 1] }
}
