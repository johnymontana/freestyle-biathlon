// A split field: one heat in which half the riders have a feature and the other half have it off, and
// a second on the same seed with the halves swapped. Both halves meet the same heat, so most of the
// noise between two heats cancels, and the swap cancels who the riders are.
// compare.mjs races them (--split) and effects.mjs reads them.

// The riders of the first half and the second: every other slot of the start grid, across the piste.
export function gridHalves(riders) {
  const grid = riders.map((r, i) => ({ id: r.id, lane: r.lane ?? 0, i }))
  grid.sort((a, b) => a.lane - b.lane || a.i - b.i)
  return [0, 1].map((half) => grid.filter((_, slot) => slot % 2 === half).map(({ id }) => id))
}

// openMinds' perRider for one heat of a pair. `off` holds the switches of a rider without the feature.
// swap 0 gives the feature to the first half, 1 to the second.
export function splitSwitches(off, swap) {
  let on
  return (rider, heat) => {
    on ??= new Set(gridHalves(heat.riders)[swap])
    return on.has(rider.id) ? {} : off
  }
}

// Counts each rider's passes made on the snow, as passesOnSnow in race-quality.mjs counts the heat's.
export function passObserver() {
  let seen = 0
  const made = {}
  return {
    made,
    each(heat) {
      for (; seen < heat.events.length; seen++) {
        const e = heat.events[seen]
        if (e.kind !== 'overtake') continue
        const skiing = (id) => heat.riders.find((r) => r.id === id).race.phase === 'ski'
        if (skiing(e.rider) && skiing(e.passed)) made[e.rider] = (made[e.rider] ?? 0) + 1
      }
    },
  }
}

const mean = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null)

// What happened to each rider of a finished heat: outcomes only, never what a mind meant to do.
export function riderOutcomes(heat, passes) {
  const count = (id, test, key = 'rider') => heat.events.filter((e) => e[key] === id && test(e)).length
  const place = new Map(heat.standings().map((r, i) => [r.id, i + 1]))
  return heat.riders.map((r) => ({
    id: r.id,
    position: place.get(r.id),
    finishTime: r.finishedAt,
    falls: count(r.id, (e) => e.kind === 'fall'),
    gateMisses: count(r.id, (e) => e.kind === 'gate-miss'),
    overtakesMade: count(r.id, (e) => e.kind === 'overtake'),
    overtakesSuffered: count(r.id, (e) => e.kind === 'overtake', 'passed'),
    passesOnSnow: passes[r.id] ?? 0,
    shortcuts: count(r.id, (e) => e.kind === 'fork' && e.branch === 'shortcut'),
    score: r.race.score,
  }))
}

// The measures of a half, each a mean over its riders. A rider that did not finish has no finish time.
export const SPLIT_MEASURES = [
  'position',
  'finishTime',
  'falls',
  'gateMisses',
  'overtakesMade',
  'overtakesSuffered',
  'passesOnSnow',
  'shortcuts',
  'score',
]
const halfOf = (riders) => ({
  ...Object.fromEntries(
    SPLIT_MEASURES.map((key) => [key, mean(riders.map((r) => r[key]).filter((v) => v !== null))]),
  ),
  unfinished: riders.filter((r) => r.finishTime === null).length,
})

// One heat of a pair by half, with the riders of each in grid order.
export function splitHeat(heat, passes, swap) {
  const halves = gridHalves(heat.riders)
  const riders = new Map(riderOutcomes(heat, passes).map((r) => [r.id, r]))
  const [on, off] = [halves[swap], halves[1 - swap]].map((ids) => ({
    riders: ids,
    ...halfOf(ids.map((id) => riders.get(id))),
  }))
  return { on, off }
}

// On minus off for each measure of a seed, averaged over its two heats. Null where a half has no value.
export const splitDifference = (heats) =>
  Object.fromEntries(
    SPLIT_MEASURES.map((key) => {
      const gaps = heats.map(({ on, off }) =>
        on[key] == null || off[key] == null ? null : on[key] - off[key],
      )
      return [key, gaps.includes(null) ? null : mean(gaps)]
    }),
  )

// The chance that Student's t with `df` degrees of freedom, a whole number, lies within ±t.
export function studentWithin(t, df) {
  const angle = Math.atan(t / Math.sqrt(df))
  const cos = Math.cos(angle)
  const odd = df % 2
  let term = odd ? cos : 1
  let sum = df === 1 ? 0 : term
  for (let k = odd ? 3 : 2; k <= df - 2; k += 2) sum += term *= ((k - 1) / k) * cos * cos
  return odd ? (2 / Math.PI) * (angle + Math.sin(angle) * sum) : Math.sin(angle) * sum
}

// The two-sided 95% point.
export function student95(df) {
  let [low, high] = [0, 13]
  for (let i = 0; i < 60; i++) {
    const mid = (low + high) / 2
    if (studentWithin(mid, df) < 0.95) low = mid
    else high = mid
  }
  return high
}

export const INTERVAL = '95% t interval over seeds'

// The mean of one difference per seed, its standard error and its 95% t interval. Seeds without a
// value are left out and not counted. One seed has a mean and nothing else.
export function estimate(values) {
  const xs = values.filter((v) => v !== null && v !== undefined)
  const n = xs.length
  if (!n) return null
  const m = mean(xs)
  if (n === 1) return { mean: m, error: null, interval: null, seeds: 1 }
  const error = Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (n - 1) / n)
  const reach = student95(n - 1) * error
  return { mean: m, error, interval: [m - reach, m + reach], seeds: n }
}
