// Race-quality measures (#154): whether a heat was a contest. A heat is observed tick by tick,
// so the measures need nothing from Heat beyond its riders, clock and events.
//   const watch = qualityObserver(); runHeat(course, entries, { seed, each: watch.each }); watch.result(heat)
import { passMargin } from '../../src/heat.js'
import { rangeIndex } from '../../src/race.js'

// A new leader counts only once 2 m clear of the field and past 6 s, so start-line ties
// and riders level on distance do not swamp the figure.
export const leadMargin = passMargin
export const leadAfter = 6
// Riders within this many metres along the course count as racing each other.
export const packReach = 30
// An on-snow pass is close when the two riders are within this many metres across.
export const closeAcross = 2

const onSnow = (race) => race.phase === 'ski'

export function qualityObserver() {
  let seen = 0
  let leader = null
  const counts = {
    passesOnSnow: 0,
    closePasses: 0,
    leadChanges: 0,
    falls: 0,
    rangePasses: 0,
    range1Passes: 0,
    range2Passes: 0,
  }
  // Per rider: ticks on snow, and ticks on snow with another rider within packReach.
  const ski = new Map()
  const near = new Map()

  function each(heat) {
    const byId = new Map(heat.riders.map((r) => [r.id, r]))
    for (; seen < heat.events.length; seen++) {
      const e = heat.events[seen]
      if (e.kind === 'fall') counts.falls++
      if (e.kind !== 'overtake') continue
      const a = byId.get(e.rider).race
      const b = byId.get(e.passed).race
      if (onSnow(a) && onSnow(b)) {
        counts.passesOnSnow++
        if (Math.abs(a.lateral - b.lateral) < closeAcross) counts.closePasses++
      } else {
        counts.rangePasses++
        // Which range (#149): the one the rider off the snow is at or has just left.
        const at = onSnow(a) ? b : a
        const range = rangeIndex(at)
        if (range === 0) counts.range1Passes++
        if (range === 1) counts.range2Passes++
      }
    }
    // The leader is the rider clear of everyone else by leadMargin; a tie leaves it unchanged.
    const [top, second] = heat.standings()
    if (!second || top.race.d - second.race.d > leadMargin) {
      if (leader && top !== leader && heat.clock > leadAfter) counts.leadChanges++
      leader = top
    }
    for (const r of heat.riders) {
      if (!onSnow(r.race)) continue
      ski.set(r.id, (ski.get(r.id) ?? 0) + 1)
      const close = heat.riders.some(
        (o) =>
          o !== r &&
          o.race.phase !== 'done' &&
          o.race.phase !== 'count' &&
          Math.abs(o.race.d - r.race.d) <= packReach,
      )
      if (close) near.set(r.id, (near.get(r.id) ?? 0) + 1)
    }
  }

  // Per rider share of ski time with a rival within packReach, keyed by id.
  function within(heat) {
    return Object.fromEntries(
      heat.riders.map((r) => [r.id, ski.get(r.id) ? (near.get(r.id) ?? 0) / ski.get(r.id) : 0]),
    )
  }

  function result(heat) {
    const times = heat.riders
      .map((r) => r.finishedAt)
      .filter((t) => t !== null)
      .sort((a, b) => a - b)
    const shares = Object.values(within(heat))
    const round = (v, n = 100) => Math.round(v * n) / n
    return {
      ...counts,
      unfinished: heat.riders.filter((r) => r.finishedAt === null).length,
      firstToSecond: times.length > 1 ? round(times[1] - times[0]) : null,
      firstToLast: times.length > 1 ? round(times.at(-1) - times[0]) : null,
      within30: round(shares.reduce((s, v) => s + v, 0) / Math.max(1, shares.length), 1000),
      riders: Object.fromEntries(
        Object.entries(within(heat)).map(([id, v]) => [id, { within30: round(v, 1000) }]),
      ),
    }
  }

  return { each, result }
}
