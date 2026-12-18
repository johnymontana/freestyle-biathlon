// Runs one statement on a RelateDb handle and times samples. Shared by the
// browser engine, the Node gateway and the bench, so it imports no Relate build.

export class RelateError extends Error {
  constructor(message, statement, detail) {
    super(message)
    this.name = 'RelateError'
    this.statement = statement
    this.detail = detail
  }
}

// `statement` is { name, text } from the catalog. Returns the envelope.
export function execute(db, statement, params) {
  const envelope = JSON.parse(db.execute(statement.text, params == null ? null : JSON.stringify(params)))
  if (envelope.error != null)
    throw new RelateError(`${statement.name}: ${envelope.error}`, statement, envelope)
  return envelope
}

// The one clock for timing Relate work.
export const now = () => performance.now()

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

// Median, 95th percentile and worst case of samples in ms.
export function sampleStats(samples) {
  const s = Float64Array.from(samples).sort()
  const at = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))]
  return { median: at(0.5), p95: at(0.95), worst: s[s.length - 1] }
}
