import { results } from '../rivals/standings.js'

// The finish flow's numbers (#186): the results board, the awards and whether the finish was
// close enough for the slow-motion finish camera. Pure functions of a heat and its event log, with
// no DOM, three or audio, so a test can hold them to Heat.standings().

// Seconds at the line under which the finish camera runs in slow motion.
export const CLOSE_FINISH = 0.5
// The fewest places a rider must make up from their worst for the comeback award.
export const COMEBACK_PLACES = 2
// Seconds after the start before places count for the comeback: the grid sorts itself out first.
export const GRID_SETTLES = 10

// Each rider's count of one heat event kind, by rider id.
function counts(events, kind) {
  const n = new Map()
  for (const e of events) if (e.kind === kind) n.set(e.rider, (n.get(e.rider) ?? 0) + 1)
  return n
}

// The board: results() in Heat.standings() order, with each rider's misses and best trick.
export function boardRows(heat) {
  const misses = counts(heat.events, 'miss')
  const byId = new Map(heat.riders.map((r) => [r.id, r]))
  return results(heat).map((row) => ({
    ...row,
    misses: misses.get(row.id) ?? 0,
    bestTrick: byId.get(row.id).race.bestCombo,
  }))
}

// The worst place each rider held after the grid settled, sampled as the race runs.
export class PlaceTrace {
  constructor() {
    this.worst = new Map()
  }
  sample(heat) {
    if (heat.clock < GRID_SETTLES) return
    heat.standings().forEach((r, i) => {
      if (r.finishedAt == null) this.worst.set(r.id, Math.max(this.worst.get(r.id) ?? 0, i + 1))
    })
  }
}

// Up to four awards, each { id, title, rider, name, player, text }: biggest air, cleanest range,
// most passes and best comeback. An award nobody earned is left out; a tie goes to the rider
// higher on the board. worst: from a PlaceTrace, or null for no comeback award.
export function awards(heat, worst = null) {
  const board = heat.standings()
  const place = new Map(board.map((r, i) => [r.id, i + 1]))
  const passes = counts(heat.events, 'overtake')
  const misses = counts(heat.events, 'miss')
  const out = []
  // The rider with the highest score(r), or null when every score is at or below `floor`.
  const best = (score, floor) => {
    let top = null
    for (const r of board) if (score(r) > floor && (!top || score(r) > score(top))) top = r
    return top
  }
  const give = (id, title, r, text) =>
    r && out.push({ id, title, rider: r.id, name: r.name, player: r === heat.player, text })

  const air = best((r) => r.race.bestAir, 0)
  give('air', 'Biggest air', air, air && air.race.bestAir.toFixed(1) + ' s')
  if (heat.riders[0]?.race.course.ranges.length) {
    // Most targets hit, then fewest missed, among riders who reached the finish.
    const range = best((r) => (r.finishedAt == null ? -1 : r.race.hits * 100 - (misses.get(r.id) ?? 0)), -1)
    give('range', 'Cleanest range', range, range && range.race.hits + ' hits')
  }
  const passer = best((r) => passes.get(r.id) ?? 0, 0)
  const n = passer && passes.get(passer.id)
  give('passes', 'Most passes', passer, n + (n === 1 ? ' pass' : ' passes'))
  if (worst) {
    const gained = (r) => (r.finishedAt == null ? 0 : (worst.get(r.id) ?? 0) - place.get(r.id))
    const back = best(gained, COMEBACK_PLACES - 1)
    give('comeback', 'Best comeback', back, back && 'Up ' + gained(back) + ' places')
  }
  return out
}

// Seconds between the player and the nearest rival at the line when the player finishes, or null
// when there is no rival or the start was an interval start, where riders race the clock. A rival
// still racing is timed to the line at its present speed.
export function lineGap(heat) {
  const player = heat.player
  if (player.finishedAt == null || heat.start.type === 'interval') return null
  let gap = null
  for (const r of heat.riders) {
    if (r === player) continue
    const g =
      r.finishedAt != null
        ? Math.abs(player.finishedAt - r.finishedAt)
        : (r.race.course.length - r.race.d) / Math.max(1, r.race.speed)
    if (gap === null || g < gap) gap = g
  }
  return gap
}
