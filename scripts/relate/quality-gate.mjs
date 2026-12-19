// Race-quality bands as milestone exit criteria (#197). Reads scripts/relate/quality-bands.json,
// judges each measure against its band and says which failures stop CI: only those whose
// milestone is marked closed, and only when the run is the gate run (pnpm relate:quality -- --gate).
import { readFileSync } from 'node:fs'

const RUN_KEYS = ['courses', 'riders', 'seeds', 'rules', 'player']

// Reads and checks a band file. Throws on a band that names an unknown milestone, a band whose
// min is above its max, or a gate run with a missing setting.
export function readBands(path) {
  return checkBands(JSON.parse(readFileSync(path, 'utf8')))
}

export function checkBands(bands) {
  const milestones = bands.milestones ?? {}
  for (const [key, m] of Object.entries(milestones)) {
    if (typeof m.title !== 'string' || typeof m.closed !== 'boolean')
      throw new Error(`milestone ${key} needs a title and closed: true or false`)
  }
  const all = [
    ...Object.entries(bands.heat ?? {}).map(([m, b]) => [m, b]),
    ...Object.entries(bands.player ?? {}).flatMap(([level, ms]) =>
      Object.entries(ms).map(([m, b]) => [`${level} ${m}`, b]),
    ),
  ]
  for (const [name, b] of all) {
    if (b.milestone !== undefined && !Object.hasOwn(milestones, b.milestone))
      throw new Error(`band ${name} names unknown milestone ${b.milestone}`)
    if (b.min !== undefined && b.max !== undefined && b.min > b.max)
      throw new Error(`band ${name} has min ${b.min} above max ${b.max}`)
    if ((b.min !== undefined || b.max !== undefined) && b.milestone === undefined)
      throw new Error(`band ${name} has a range but no milestone`)
  }
  if (bands.gate) {
    const missing = RUN_KEYS.filter((k) => bands.gate[k] === undefined)
    if (missing.length) throw new Error(`gate run is missing ${missing.join(', ')}`)
  }
  return bands
}

export const describe = (b = {}) =>
  b.min !== undefined && b.max !== undefined
    ? `${b.min} to ${b.max}`
    : b.min !== undefined
      ? `≥ ${b.min}`
      : b.max !== undefined
        ? `≤ ${b.max}`
        : '—'

// One measure against its band: pass, fail, no band (nothing to judge) or n/a (no value).
// enforced is true when a fail stops the run: the gate run and a closed milestone.
export function judge(value, band = {}, milestones = {}, gate = false) {
  const ranged = band.min !== undefined || band.max !== undefined
  if (!ranged) return { status: 'no band', enforced: false }
  if (value === null || value === undefined || Number.isNaN(value)) return { status: 'n/a', enforced: false }
  const pass = (band.min === undefined || value >= band.min) && (band.max === undefined || value <= band.max)
  const milestone = milestones[band.milestone]
  const enforced = !pass && gate && milestone?.closed === true
  return { status: pass ? 'pass' : 'fail', enforced, milestone }
}

// The status cell CI prints: pass, fail, or fail with the milestone it waits on.
export function label({ status, enforced, milestone }, gate) {
  if (status !== 'fail' || enforced) return status
  if (!gate) return 'fail (report only)'
  return `fail (warns until ${milestone?.title.split(' · ')[0] ?? 'its milestone'} closes)`
}

// Adds measures derived from a heat.quality row.
export function derive(row) {
  return { ...row, fallsPerRider: row.riders ? Math.round((100 * row.falls) / row.riders) / 100 : null }
}

// Every judged band for the heat rows and player rows. Returns rows ready to print and the
// enforced failures.
export function verdicts(heat, players, bands, { gate = false } = {}) {
  const milestones = bands.milestones ?? {}
  const heatRows = heat.map((raw) => {
    const r = derive(raw)
    return {
      row: r,
      bands: Object.entries(bands.heat ?? {}).map(([measure, band]) => ({
        measure,
        value: r[measure],
        band,
        ...judge(r[measure], band, milestones, gate),
      })),
    }
  })
  const playerRows = players.map((p) => {
    const band = bands.player?.[p.level]?.winRate
    return { row: p, band, ...judge(p.winRate, band, milestones, gate) }
  })
  // A band that names no measure of the report, a misspelling, could never fail: refuse it.
  const unknown = heat.length
    ? Object.entries(bands.heat ?? {})
        .filter(([m, b]) => (b.min !== undefined || b.max !== undefined) && !(m in derive(heat[0])))
        .map(([m]) => `band ${m} names no race-quality measure`)
    : []
  const failures = [
    ...unknown,
    ...heatRows.flatMap(({ row, bands: bs }) =>
      bs
        .filter((b) => b.enforced)
        .map((b) => `${row.course} ${b.measure} ${b.value} outside ${describe(b.band)}`),
    ),
    ...playerRows
      .filter((p) => p.enforced)
      .map((p) => `${p.row.course} ${p.row.level} winRate ${p.row.winRate} outside ${describe(p.band)}`),
  ]
  return { heatRows, playerRows, failures }
}
