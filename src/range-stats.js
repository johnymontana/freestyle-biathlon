// Shooting statistics under the graded range (#326, ADR 0050): the results panel's lines in the
// sport's notation and the range records kept in the profile. From a Race's rangeLog only. No
// three, DOM or audio.
import { TARGETS } from './marksmanship.js'
import { UNIT } from './range-bank.js'
import { STAGES } from './range-grades.js'

const capital = (s) => s[0].toUpperCase() + s.slice(1)
// The five targets as the sport draws them: ● hit, ○ standing.
export const targetMarks = (mask) =>
  Array.from({ length: 5 }, (_, i) => (mask & (1 << i) ? '●' : '○')).join('')

// One stage's line: `Prone ●●●●○ 4/5 · 14.2 s · 1 loop` or `Standing ●●●●● 5/5 +1 spare · 17.8 s`.
// timed: the Individual, where a miss adds time instead of a loop.
export function stageLine(log, { timed = false } = {}) {
  const misses = 5 - log.hits
  const spares = log.spares ? ' +' + log.spares + (log.spares > 1 ? ' spares' : ' spare') : ''
  const loops =
    misses && log.penalty
      ? timed
        ? ' · +' + log.penalty.toFixed(0) + ' s'
        : ' · ' + misses + (misses > 1 ? ' loops' : ' loop')
      : ''
  return (
    capital(log.stage ?? STAGES[log.range] ?? 'range') +
    ' ' +
    targetMarks(log.targets ?? 0) +
    ' ' +
    log.hits +
    '/5' +
    spares +
    ' · ' +
    (log.time ?? 0).toFixed(1) +
    ' s' +
    loops
  )
}

// A shot's distance from the centre of the target it was aimed at, in target units: the target it
// hit, or for a miss the nearest. A shot with no landing point (a rival's miss) has none.
export function centreDistance(shot) {
  if (!shot.at) return null
  let t = TARGETS[shot.i] ?? null
  if (!t) for (const u of TARGETS) if (!t || Math.abs(shot.at.x - u.x) < Math.abs(shot.at.x - t.x)) t = u
  return Math.hypot(shot.at.x - t.x, shot.at.y - t.y)
}
// Target units as millimetres on the plate as it is drawn at 50 m (UNIT, #318).
export const mm = (units) => Math.round(units * UNIT * 1000)

// The whole run's shooting: shots, hits, the hit rate, the mean pulse at the shot, and the best and
// worst shot's distance from centre in target units (null with no landing points).
export function shootingSummary(rangeLog = []) {
  const shots = rangeLog.flatMap((r) => r.shots ?? [])
  const hits = shots.filter((s) => s.hit).length
  // Only where every shot has a landing point: with the misses unknown the worst would mislead.
  const distances = shots.every((s) => s.at) ? shots.map(centreDistance) : []
  return {
    shots: shots.length,
    hits,
    rate: shots.length ? hits / shots.length : 0,
    pulse: shots.length ? shots.reduce((n, s) => n + s.bpm, 0) / shots.length : 0,
    best: distances.length ? Math.min(...distances) : null,
    worst: distances.length ? Math.max(...distances) : null,
  }
}

// The results panel's shooting section as HTML: a line per stage with its target diagram, then
// the summary. assisted: the run was assisted (#320), which keeps its own records.
export function shootingHtml(rangeLog, { timed = false, assisted = false } = {}) {
  if (!rangeLog?.length) return ''
  const s = shootingSummary(rangeLog)
  const lines = rangeLog
    .filter((log) => log.stage)
    .map((log) => {
      const [name, marks, ...rest] = stageLine(log, { timed }).split(' ')
      return (
        '<div class="shootLine"><b>' +
        name +
        '</b><span class="shootMarks" aria-label="' +
        log.hits +
        ' of 5 targets hit">' +
        marks +
        '</span><span>' +
        rest.join(' ') +
        '</span></div>'
      )
    })
    .join('')
  const facts = [
    'Hit rate ' + Math.round(100 * s.rate) + '%',
    s.pulse ? Math.round(s.pulse) + ' bpm at the shot' : null,
    s.best != null ? 'Best ' + mm(s.best) + ' mm · worst ' + mm(s.worst) + ' mm from centre' : null,
  ].filter(Boolean)
  return (
    '<div class="shooting"><small>Shooting' +
    (assisted ? ' <em class="assisted">Assisted</em>' : '') +
    '</small>' +
    lines +
    '<p>' +
    facts.join(' · ') +
    '</p></div>'
  )
}

// Range records (#326): per course and rules version, the best range time of a clean stage and how
// many runs were cleared ten for ten, kept in the profile (src/profile.js) as
// range[courseId][variant] = { prone, standing, clean }. variant is 'rules' + the version, with
// '-assisted' for an assisted run, as recordKey keeps an assisted best apart (src/formats.js), so an
// assisted run never replaces an unassisted record.
export function recordVariant({ rules, assisted = false }) {
  return 'rules' + rules + (assisted ? '-assisted' : '')
}
// The records with this run's ranges added. Returns a new object; records is left as it was.
export function addRanges(records = {}, { course, rules, assisted = false, rangeLog }) {
  if (!rangeLog?.length) return records
  const variant = recordVariant({ rules, assisted })
  const id = course.id
  const was = records[id]?.[variant] ?? { prone: null, standing: null, clean: 0 }
  const next = { ...was }
  for (const log of rangeLog)
    if (log.hits === 5 && log.stage && log.time > 0)
      next[log.stage] = next[log.stage] == null ? log.time : Math.min(next[log.stage], log.time)
  if (rangeLog.length === 2 && rangeLog.every((r) => r.hits === 5)) next.clean = was.clean + 1
  return { ...records, [id]: { ...records[id], [variant]: next } }
}
