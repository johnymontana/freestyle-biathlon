import { gap } from '../heat.js'

// Place, gaps, the place calls and the finishing table of a heat (#57). No DOM, three or audio:
// the table comes back as HTML for the results panel.

const ORDINAL = ['th', 'st', 'nd', 'rd']
export function ordinal(n) {
  const teen = n % 100 >= 11 && n % 100 <= 13
  return n + (teen ? 'th' : (ORDINAL[n % 10] ?? 'th'))
}

// The player's place, the field size and the gaps in seconds to the riders just ahead and
// behind, from the standings and the 50 m splits. A gap is null before a common mark.
export function position(heat, rider = heat.player) {
  const order = heat.standings()
  const i = order.indexOf(rider)
  const ahead = order[i - 1],
    behind = order[i + 1]
  return {
    place: i + 1,
    of: order.length,
    // Just after a pass the last common mark still has the old order; show no gap until the
    // next mark agrees with the place.
    ahead: ahead ? positive(gap(rider, ahead)) : null,
    behind: behind ? positive(gap(behind, rider)) : null,
  }
}

const positive = (t) => (t != null && t > 0 ? t : null)

// What the banner says when a place changes, or null.
export function placeCall(before, now) {
  if (!before || before === now) return null
  return (now < before ? 'Up to ' : 'Down to ') + ordinal(now)
}

// Seconds between place readouts, the start pack's settling time and the least time between
// two calls.
const READOUT = 0.5
const SETTLE = 6
const BETWEEN_CALLS = 4

// The HUD's place readout for one heat: tick(clock, elapsed) gives { place, of, ahead, behind,
// call } twice a second and null between. call is the banner text when the place changed, or
// null: none while the start pack settles, and none within BETWEEN_CALLS of the last.
export function placeCaller(heat) {
  let at = -Infinity
  let announced = 0
  let calledAt = -Infinity
  return function tick(clock, elapsed) {
    if (clock - at < READOUT) return null
    at = clock
    const now = position(heat)
    let call = null
    if (!announced || elapsed < SETTLE) announced = now.place
    else if (clock - calledAt >= BETWEEN_CALLS) {
      call = placeCall(announced, now.place)
      if (call) {
        announced = now.place
        calledAt = clock
      }
    }
    return { ...now, call }
  }
}

// The finishing table in win-rule order: finished riders by finish time, the rest by distance.
// time is the rider's own race time, holds included; behind is the gap to the winner.
export function results(heat) {
  const order = heat.standings()
  const winner = order[0] && heat.netTime(order[0])
  return order.map((r, i) => ({
    place: i + 1,
    id: r.id,
    name: r.name,
    colour: r.persona?.colour ?? null,
    player: r === heat.player,
    finished: r.finishedAt != null,
    time: heat.netTime(r),
    held: r.race.penalties,
    // Wipeouts (#264), under rules with falls only.
    falls: r.race.ruleset.falls ? r.race.falls : null,
    // In the Individual misses add time instead of holding (#317).
    ...(r.race.timed && { timed: true }),
    // Under the graded range (#326): the misses at each range left so far, prone + standing, as
    // broadcasts show them: '0+2'. Rules 1 and 2 rows have no such field.
    ...(r.race.rangeLog && { shooting: missLine(r.race.rangeLog) }),
    score: r.race.score,
    // On the clock for a mass or pursuit start, where the line decides; on net times for an
    // interval start, where riders race the clock.
    behind:
      r.finishedAt == null || winner == null
        ? null
        : heat.start.type === 'interval'
          ? heat.netTime(r) - winner
          : r.finishedAt - order[0].finishedAt,
    // In a Show Off the score wins, so the gap is in points (#193).
    points:
      heat.format === 'showoff' && r.finishedAt != null && winner != null
        ? order[0].race.score - r.race.score
        : null,
  }))
}

// The misses at each range left, prone + standing: '0+2' (#326).
export const missLine = (rangeLog) =>
  rangeLog
    .filter((x) => x.time > 0)
    .map((x) => 5 - x.hits)
    .join('+')

const escape = (text) => String(text).replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';')

// The finishing table as HTML, from results(). time formats a race time; settled says the rest
// of the field has finished or run out of time, so an unfinished rider is a DNF. A falls column
// shows when the rows count falls (#264).
export function standingsTable(rows, settled, time) {
  const falls = rows.some((r) => r.falls != null)
  // The graded range's shooting column (#326).
  const shooting = rows.some((r) => r.shooting != null)
  const body = rows
    .map((r) => {
      const run = r.finished
        ? time(r.time) +
          (r.held ? ' <small>+' + r.held.toFixed(1) + (r.timed ? ' s penalty' : ' s hold') + '</small>' : '')
        : settled
          ? 'DNF'
          : 'Racing'
      const behind =
        r.points != null
          ? r.place === 1
            ? 'Winner'
            : '−' + r.points.toLocaleString('en-US') + ' pts'
          : r.behind == null
            ? ''
            : r.place === 1
              ? 'Winner'
              : '+' + r.behind.toFixed(2) + ' s'
      const swatch = r.colour ? '<i style="background:' + r.colour + '"></i>' : ''
      return (
        '<tr' +
        (r.player ? ' class="you"' : '') +
        '><td>' +
        r.place +
        '</td><td>' +
        swatch +
        escape(r.name) +
        '</td><td>' +
        run +
        (falls ? '</td><td>' + (r.falls ?? '') : '') +
        (shooting ? '</td><td class="shots">' + (r.shooting ?? '') : '') +
        '</td><td>' +
        r.score.toLocaleString('en-US') +
        '</td><td>' +
        behind +
        '</td></tr>'
      )
    })
    .join('')
  return (
    '<table><thead><tr><th>#</th><th>Rider</th><th>Race time</th>' +
    (falls ? '<th>Falls</th>' : '') +
    (shooting ? '<th title="Misses prone + standing">Shooting</th>' : '') +
    '<th>Score</th><th>Gap</th></tr></thead><tbody>' +
    body +
    '</tbody></table>'
  )
}
