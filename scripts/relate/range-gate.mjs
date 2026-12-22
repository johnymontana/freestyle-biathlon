// The graded range's quality gate (#328): the measures of the reference shooters and of the field, and
// their verdicts against the "range" section of scripts/relate/quality-bands.json. A band outside its
// range stops the command only under --gate and once its milestone is closed, as gate 1's do (#197).
import { gradeOf } from '../../src/range-grades.js'
import { judge } from './quality-gate.mjs'
import { summarise } from './range-measures.mjs'

const round = (v, n = 10) => Math.round(v * n) / n
const least = (xs) => Math.min(...xs)
const most = (xs) => Math.max(...xs)

// The reference shooters by grade from referenceLogs(): [{ level, grade, prone, standing, both }], each a
// summary of its ranges. Courses that share a grade are pooled.
export function shooterRows(groups) {
  const rows = Map.groupBy(groups, (g) => `${g.level}/${g.grade}`)
  return [...rows.values()]
    .map((gs) => ({
      level: gs[0].level,
      grade: gs[0].grade,
      ...Object.fromEntries(
        [...Map.groupBy(gs, (g) => g.stage)].map(([stage, s]) => [
          stage,
          summarise(s.flatMap((g) => g.logs)),
        ]),
      ),
      both: summarise(gs.flatMap((g) => g.logs)),
    }))
    .toSorted((a, b) => a.grade - b.grade)
}

// The largest rise of a shooter's hit rate from one grade to the next, in points; negative when every
// grade is harder than the one before.
export const riseOf = (rows) =>
  round(most(rows.slice(1).map((r, i) => r.both.hitRate - rows[i].both.hitRate)))

// The shooters' measures: each { measure, value, band }.
export function shooterMeasures(rows, bands) {
  const of = (level) => rows.filter((r) => r.level === level)
  const club = of('club')
  return [
    ...['novice', 'club', 'elite'].map((level) => ({
      measure: `${level} rise`,
      value: riseOf(of(level)),
      band: bands.rise,
    })),
    {
      measure: 'clubFall',
      value: round(club[0].both.hitRate - club.at(-1).both.hitRate),
      band: bands.clubFall,
    },
    { measure: 'eliteLast', value: of('elite').at(-1).both.hitRate, band: bands.eliteLast },
    { measure: 'noviceFirst', value: of('novice')[0].both.hitRate, band: bands.noviceFirst },
    ...club.map((r) => ({ measure: `clubTime grade ${r.grade}`, value: r.both.time, band: bands.clubTime })),
  ]
}

// The field's measures at one course, from its heats-file records with no scripted player:
// - prone and standing: hits per hundred shots; time: the median from the stop to leaving; fastest and
//   slowest: the seconds on the mat.
// - spread: the best shooter's hit rate less the worst's.
// - rangeShare: the share of all place changes made at a range (scripts/relate/race-quality.mjs).
// - leaderWins: how often the first rider into the last range wins.
// - easeShare: how often a rider who finished in the top three eased into a range rather than charged,
//   of the ranges it did either.
export function fieldMeasures(heats) {
  const { course } = heats[0]
  const logs = heats.flatMap((h) => h.riders.flatMap((r) => r.ranges.map((l) => ({ ...l, id: r.id }))))
  const stage = (name) => summarise(logs.filter((l) => l.stage === name)).hitRate
  const rates = [...Map.groupBy(logs, (l) => l.id).values()].map((ls) => summarise(ls).hitRate)
  const total = (key) => heats.reduce((n, h) => n + h.quality[key], 0)
  const passes = total('rangePasses')
  const first = heats.filter((h) => {
    const into = h.events.findLast((e, k, all) => e.kind === 'range' && isFirst(all, k))
    return h.riders.find((r) => r.id === into?.rider)?.place === 1
  }).length
  const top = heats.flatMap((h) => {
    const best = new Set(h.riders.filter((r) => r.place <= 3).map((r) => r.id))
    return h.events.filter(
      (e) => e.kind === 'tactic' && best.has(e.rider) && (e.tactic === 'ease' || e.tactic === 'charge'),
    )
  })
  return {
    course,
    grade: gradeOf(course).grade,
    heats: heats.length,
    prone: stage('prone'),
    standing: stage('standing'),
    time: summarise(logs).time,
    fastest: round(least(logs.map((l) => l.mat))),
    slowest: round(most(logs.map((l) => l.mat))),
    spread: round(most(rates) - least(rates)),
    rangeShare: round(passes / Math.max(1, passes + total('passesOnSnow')), 1000),
    leaderWins: round(first / heats.length, 100),
    easeShare: top.length ? round(top.filter((e) => e.tactic === 'ease').length / top.length, 100) : null,
  }
}
// Whether range event k is the first rider's arrival at its range: no rider reached that range before.
const isFirst = (events, k) => {
  const at = events[k].d
  return !events.slice(0, k).some((e) => e.kind === 'range' && Math.abs(e.d - at) < 50)
}

// The field's measures as { course, grade, measure, value, band }.
export function fieldBands(rows, range) {
  return rows.flatMap((r) => {
    const group = range.hits.find((g) => r.grade >= g.from && r.grade <= g.to)
    const hit = (stage) => ({
      min: group[stage][0],
      max: group[stage][1],
      milestone: 'range',
      source: '#323',
    })
    const bands = {
      prone: hit('prone'),
      standing: hit('standing'),
      ...range.field,
      ...(range.courses.includes(r.course) && range.gateField),
      ...(r.grade >= range.steep.from && { easeShare: range.steep.easeShare }),
      ...(r.grade >= range.last.from && { spread: range.last.spread }),
    }
    return Object.entries(bands).map(([measure, band]) => ({
      course: r.course,
      grade: r.grade,
      measure,
      value: r[measure],
      band,
    }))
  })
}

// Every measure judged, and the failures that stop the run.
export function rangeVerdicts(measures, bands, { gate = false } = {}) {
  const judged = measures.map((m) => ({ ...m, ...judge(m.value, m.band, bands.milestones, gate) }))
  const failures = judged
    .filter((m) => m.enforced)
    .map((m) => `${m.course ? m.course + ' ' : ''}${m.measure} ${m.value} outside its range band`)
  return { judged, failures }
}
