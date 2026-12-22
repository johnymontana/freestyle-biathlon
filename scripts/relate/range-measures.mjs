// What the graded range did in simulated heats (#328): per course grade and stage, the hit rate, the
// range time, spares, penalties and why shots missed. Tooling only: the game never imports it.
//   const watch = rangeObserver(); runHeat(course, entries, { each: watch.each, ... }); watch.result()
import {
  BREATH,
  CLICK,
  KICK,
  RANGE_PULSE,
  driftOf,
  impact,
  pulseScale,
  TARGETS,
} from '../../src/marksmanship.js'
import { MARKSMAN, pulseExcess } from '../../src/rivals/marksman.js'
import { gradeOf } from '../../src/range-grades.js'
import { hypot } from '../../src/portable-math.js'
import { quantile } from './measure.mjs'

// Why a shot missed: the first of these that alone would have made it a hit. pulled, the swing's pull
// (#312); wind, the drift the clicks or the read left; strain, a breath held past its window; pulse,
// the hold over what it is at rest; pressure, a rival's nerves. hold is the rest: the hold at rest, the
// aim, or two causes together.
export const CAUSES = ['pulse', 'wind', 'pulled', 'strain', 'pressure', 'hold']

// The cause of a player's miss, from the Race as it stands after the update that fired it: point is
// where the shot landed and i the target it was meant for. The hold is still the shot's own.
export function handCause(race, point, i) {
  const s = race.shooting
  const r = race.setup.radius
  const t = TARGETS[i]
  const near = (dx, dy) => hypot(point.x - t.x - dx, point.y - t.y - dy) < r
  const at = impact(s)
  if (near(point.x - at.x, point.y - at.y)) return 'pulled'
  const drift = driftOf(s)
  if (near(drift.x + CLICK * s.clicks, drift.y)) return 'wind'
  // The share of the tremor and heartbeat that strain added.
  const tremor = 1 - 1 / (1 + BREATH.tremor * s.over)
  const heart = s.kick * (1 - 1 / (1 + BREATH.heart * s.over))
  if (s.over && near(tremor * s.tremor.x + heart * KICK.x, tremor * s.tremor.y + heart * KICK.y))
    return 'strain'
  const raised = 1 - pulseScale(RANGE_PULSE.rest) / pulseScale(s.bpm)
  if (raised > 0 && near(raised * s.hold.x, raised * s.hold.y)) return 'pulse'
  return 'hold'
}

// The cause of a rival's miss, from the make-up policy v3 leaves on its rider as rider.shot: the
// offset in stage radii, the shift of the wind it failed to read, its pulse and its nerves. A rival
// has no sight to pull and no breath to strain.
export function rivalCause({ dx, dy, shift, bpm, nerves }) {
  const near = (share, wind) => hypot((dx - shift) * share + wind, dy * share) < 1
  if (near(1, 0)) return 'wind'
  if (near(1 / (1 + MARKSMAN.pulse * pulseExcess(bpm)), shift)) return 'pulse'
  if (near(1 / nerves, shift)) return 'pressure'
  return 'hold'
}

// Watches a heat for the causes of the rivals' misses: result() gives them by rider id, as one
// { cause: misses } per range in range order. Riders on another policy have none.
export function causeObserver() {
  const last = new Map()
  const causes = {}
  return {
    each(heat) {
      for (const r of heat.riders) {
        const { shot } = r
        if (!shot || last.get(r) === shot) continue
        last.set(r, shot)
        if (shot.hit) continue
        const ranges = (causes[r.id] ??= [{}, {}])
        const cause = rivalCause(shot)
        ranges[shot.range][cause] = (ranges[shot.range][cause] ?? 0) + 1
      }
    },
    result: () => causes,
  }
}

const round = (v, n = 10) => Math.round(v * n) / n
export const percent = (part, whole) => (whole ? round((100 * part) / whole) : null)
const sorted = (xs) => xs.toSorted((a, b) => a - b)

// A pooled summary of range logs (Race.rangeLog, or a heats file's rider.ranges, each with the
// causes of its misses). time is the seconds from the stop to leaving, the exit hold and any loop
// included, as the results panel shows it; mat the seconds on the mat alone.
export function summarise(logs) {
  const shots = logs.reduce((n, l) => n + l.shots.length, 0)
  const hits = logs.reduce((n, l) => n + l.hits, 0)
  const causes = {}
  for (const l of logs) for (const [k, v] of Object.entries(l.causes ?? {})) causes[k] = (causes[k] ?? 0) + v
  const time = sorted(logs.map((l) => l.time))
  return {
    ranges: logs.length,
    shots,
    hitRate: percent(hits, shots),
    clean: percent(logs.filter((l) => l.hits === 5).length, logs.length),
    time: round(quantile(time, 0.5)),
    slow: round(quantile(time, 0.95)),
    mat: round(quantile(sorted(logs.map((l) => l.mat)), 0.5)),
    // Mean per range.
    spares: round(logs.reduce((n, l) => n + l.spares, 0) / logs.length, 100),
    misses: round(logs.reduce((n, l) => n + 5 - l.hits, 0) / logs.length, 100),
    penalty: round(logs.reduce((n, l) => n + l.penalty, 0) / logs.length, 100),
    causes,
  }
}

// The causes of the misses as shares, biggest first: 'pulse 40%, wind 30%'.
export function causeText(causes) {
  const all = Object.values(causes).reduce((a, b) => a + b, 0)
  return all
    ? Object.entries(causes)
        .toSorted((a, b) => b[1] - a[1])
        .map(([k, v]) => `${k} ${Math.round((100 * v) / all)}%`)
        .join(', ')
    : '-'
}

// The field's shooting in heats-file heats, one row per difficulty, course grade and stage in grade
// order, the scripted player left out. changes: the mean place changes a heat has at that range, from the
// race-quality measures (#149).
export function rangeRows(heats) {
  const graded = heats.filter((h) => h.riders.some((r) => r.ranges?.some((l) => l.shots)))
  const groups = Map.groupBy(graded, (h) => `${h.difficulty ?? '-'}/${h.course}`)
  return [...groups.values()]
    .map((hs) => ({ course: hs[0].course, hs, grade: gradeOf(hs[0].course).grade }))
    .map((g) => ({ ...g, difficulty: g.hs[0].difficulty ?? '-' }))
    .toSorted((a, b) =>
      a.difficulty < b.difficulty ? -1 : a.difficulty > b.difficulty ? 1 : a.grade - b.grade,
    )
    .flatMap(({ course, hs, grade, difficulty }) =>
      ['prone', 'standing'].map((stage, k) => {
        const logs = hs.flatMap((h) =>
          h.riders.filter((r) => !r.player).flatMap((r) => r.ranges.filter((l) => l.stage === stage)),
        )
        const changes = hs.reduce((n, h) => n + h.quality[`range${k + 1}Passes`], 0) / hs.length
        return {
          difficulty,
          grade,
          course,
          stage,
          heats: hs.length,
          ...summarise(logs),
          changes: round(changes),
        }
      }),
    )
}
