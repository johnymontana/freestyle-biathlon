// The story of a heat on the results screen (#66): the key moments, the player against each rider
// and the player's place by distance, read once from the heat event graph (#64). The rows keep a
// plain shape for the finish flow of #186. No DOM or Relate imports: the graph is reached through
// `ask`, and the panel comes back as HTML.
import { ordinal } from '../rivals/standings.js'

// The key moments' categories in their fixed order of interest, each with its read.
const CATEGORIES = [
  ['leadChange', 'resultLeadChanges'],
  ['pass', 'resultPlayerPasses'],
  ['duel', 'resultDuels'],
  ['combo', 'resultBestScore'],
  ['sweep', 'resultSweeps'],
]
export const RESULT_READS = Object.freeze([
  ...CATEGORIES.map(([, read]) => read),
  'resultHeadToHead',
  'resultPlaceBySplit',
])
export const KEY_MOMENTS = 3
// Seconds within which two moments between the same riders are one moment.
const SAME_MOMENT = 5

// Reads every result statement, one after another. Resolves to the rows by read name, or null once
// the graph has closed.
export async function readResults(ask) {
  const rows = {}
  for (const name of RESULT_READS) {
    rows[name] = await ask(name, { since: -1 })
    if (rows[name] === null) return null
  }
  return rows
}

// Each category's candidates, best first: the player's own before other riders', then the latest
// lead change and pass, the first duel and sweep, and the best scoring landing.
function candidates(kind, list, me) {
  const mine = (s) => Number(s.rider === me || s.other === me || s.player === true)
  const byTime = kind === 'leadChange' || kind === 'pass' ? list.toReversed() : list
  if (kind === 'pass') return byTime.toSorted((a, b) => (b.rider === me) - (a.rider === me))
  return byTime.toSorted((a, b) => mine(b) - mine(a))
}

// The rows for the results: { moments, headToHead, places }.
// moments: up to three, in time order, of { kind, t, riders, text }, where t is heat time and riders
// the ids involved. headToHead: for every other rider, { rider, name, passed, passedBy } from the
// player's side. places: the player's { mark, t, pos } at every split mark.
export function resultStory(rows, heat) {
  const me = heat.player.id
  const names = new Map(heat.riders.map((r) => [r.id, r.name]))
  const name = (id) => (id === me ? 'You' : (names.get(id) ?? String(id)))
  const lists = CATEGORIES.map(([kind, read]) => candidates(kind, rows[read] ?? [], me))
  // The best of each category in order, then the next best of each, until three. A moment within
  // a few seconds of one already chosen, between the same riders, tells the same story: skipped.
  const pair = (s) => [s.rider, s.other ?? ''].sort().join('|')
  const same = (a, b) => pair(a) === pair(b) && Math.abs(a.t - b.t) < SAME_MOMENT
  const chosen = []
  for (let round = 0; chosen.length < KEY_MOMENTS && lists.some((l) => l.length > round); round++)
    for (const list of lists) {
      const s = list[round]
      if (s && chosen.length < KEY_MOMENTS && !chosen.some((c) => same(c, s))) chosen.push(s)
    }
  const moments = chosen
    .map((s) => ({
      kind: s.kind,
      t: s.t,
      riders: [s.rider, s.other].filter((id) => id != null),
      text: say(s),
    }))
    .toSorted((a, b) => a.t - b.t)
  const count = new Map((rows.resultHeadToHead ?? []).map((r) => [r.rider + '>' + r.passed, r.passes]))
  const headToHead = heat.riders
    .filter((r) => r.id !== me)
    .map((r) => ({
      rider: r.id,
      name: r.name,
      passed: count.get(me + '>' + r.id) ?? 0,
      passedBy: count.get(r.id + '>' + me) ?? 0,
    }))
  const places = (rows.resultPlaceBySplit ?? []).map(({ mark, t, pos }) => ({ mark, t, pos }))
  return { moments, headToHead, places }

  function say(s) {
    switch (s.kind) {
      case 'leadChange':
        return name(s.rider) + ' took the lead at ' + s.mark + ' m'
      case 'pass':
        return s.rider === me ? 'You passed ' + name(s.other) : name(s.rider) + ' passed you'
      case 'duel':
        if (s.rider === me || s.other === me)
          return 'You traded places with ' + name(s.rider === me ? s.other : s.rider)
        return name(s.rider) + ' and ' + name(s.other) + ' traded places'
      case 'combo':
        return name(s.rider) + ' · ' + s.msg.replace(/\s+/g, ' ').trim()
      case 'sweep':
        return name(s.rider) + (s.rider === me ? ' cleaned the range' : ' cleaned a range')
    }
    return ''
  }
}

const escape = (text) =>
  String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

// The player's place by distance as inline SVG, ranges marked, with a text alternative listing the
// place at each range and at the finish. field: riders in the heat; finish: the final place.
export function placeChart(places, course, field, finish) {
  if (places.length < 2) return ''
  const w = 300,
    h = 96,
    pad = 6
  const x = (d) => pad + ((w - 2 * pad) * d) / course.length
  const y = (pos) => pad + ((h - 2 * pad) * (pos - 1)) / Math.max(1, field - 1)
  const at = (d) => places.findLast((p) => p.mark <= d) ?? places[0]
  const ranges = course.ranges.map((d, i) => ({ d, label: 'Range ' + (i + 1), pos: at(d).pos }))
  const line = places.map((p) => x(p.mark).toFixed(1) + ',' + y(p.pos).toFixed(1)).join(' ')
  const alt = [...ranges.map((r) => r.label + ': ' + ordinal(r.pos)), 'Finish: ' + ordinal(finish)].join('. ')
  return (
    '<figure class="placeChart"><svg viewBox="0 0 ' +
    w +
    ' ' +
    h +
    '" preserveAspectRatio="none" role="img" aria-label="Your place by distance. ' +
    escape(alt) +
    '">' +
    ranges
      .map(
        (r) =>
          '<line class="range" x1="' +
          x(r.d).toFixed(1) +
          '" x2="' +
          x(r.d).toFixed(1) +
          '" y1="0" y2="' +
          h +
          '"/>',
      )
      .join('') +
    '<polyline points="' +
    line +
    '"/></svg><figcaption>' +
    escape(alt) +
    '</figcaption></figure>'
  )
}

// The panel section: key moments, each with a Watch button carrying its index, the head to head
// and the chart. finish: the player's final place.
export function storyHtml(story, heat, finish) {
  const moments = story.moments
    .map(
      (m, i) =>
        '<li><span>' +
        escape(m.text) +
        '</span><button class="secondary watch" data-moment="' +
        i +
        '" aria-label="Watch: ' +
        escape(m.text) +
        '">Watch</button></li>',
    )
    .join('')
  const rivals = story.headToHead
    .map((r) => '<li><span>' + escape(r.name) + '</span><b>' + r.passed + ' – ' + r.passedBy + '</b></li>')
    .join('')
  return (
    (moments ? '<h3>Key moments</h3><ol class="keyMoments">' + moments + '</ol>' : '') +
    '<h3>Head to head <small>your passes – theirs</small></h3><ul class="headToHead">' +
    rivals +
    '</ul>' +
    placeChart(story.places, heat.course, heat.riders.length, finish)
  )
}
