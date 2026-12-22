import { BLEND } from './motion.js'
import { MAT } from './marksmanship.js'
import { clamp } from './terrain.js'

const smooth = (t) => {
  const f = clamp(t, 0, 1)
  return f * f * (3 - 2 * f)
}

// How far a rider is into its shooting position at a graded range (#327), 0 to 1: the weight
// src/motion.js gives the prone and standing poses, for placing the rider on the mat, which lies
// level on a slope (ADR 0050). It stands apart from motion.js, whose source the cast portraits are
// fingerprinted by; tests/poses.test.js holds the two together.
export function rangePosture(r) {
  const m = r.rangePose
  if (!m) return 0
  if (r.phase === 'range') {
    const settle = MAT[m.stage] ?? MAT.standing
    return smooth((m.start - (r.clock ?? m.start) - 0.4 * settle) / (0.6 * settle))
  }
  if (r.phase !== 'leaving') return 0
  const stay = Math.max(0.05, m.stay ?? m.exit ?? 0)
  const up = Math.min(m.stage === 'prone' ? BLEND.getUp : BLEND.turn, stay)
  return 1 - smooth(((m.exit ?? 0) - (r.clock ?? 0)) / up)
}
