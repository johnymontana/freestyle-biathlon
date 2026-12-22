// Race-quality bands as milestone exit criteria (#197). Reads scripts/relate/quality-bands.json,
// judges each measure against its band and says which failures stop CI: only those whose
// milestone is marked closed, and only when the run is the gate run (pnpm relate:quality -- --gate).
import { readFileSync } from 'node:fs'

const RUN_KEYS = ['courses', 'riders', 'seeds', 'rules', 'player']
const RANGE_KEYS = ['courses', 'riders', 'seeds', 'sweepSeeds', 'shooterSeeds', 'rules', 'policy']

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
  const { range } = bands
  const all = [
    ...Object.entries(bands.heat ?? {}).map(([m, b]) => [m, b]),
    // The graded range's (#328): every ranged entry of its groups.
    ...Object.entries({
      ...range?.shooters,
      ...range?.field,
      ...range?.gateField,
      ...range?.steep,
      ...range?.last,
    }).filter(([, b]) => typeof b === 'object'),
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
  for (const [level, ms] of Object.entries(bands.player ?? {}))
    for (const b of [ms.winRate?.min, ms.winRate?.max])
      if (b !== undefined && !(b >= 0 && b <= 1))
        throw new Error(`band ${level} winRate needs bounds from 0 to 1`)
  const base = bands.playerField?.riders
  if (bands.playerField && !(Number.isInteger(base) && base > 0))
    throw new Error('playerField needs riders: the field size the player bands are written for')
  if (bands.gate) {
    const missing = RUN_KEYS.filter((k) => bands.gate[k] === undefined)
    if (missing.length) throw new Error(`gate run is missing ${missing.join(', ')}`)
  }
  if (range) {
    const missing = [...RANGE_KEYS, 'hits'].filter((k) => range[k] === undefined)
    if (missing.length) throw new Error(`range run is missing ${missing.join(', ')}`)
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

// A player band for a field of riders riders. The player bands are win rates written for a field
// of base riders (bands.playerField.riders, four): a larger field leaves the player a smaller fair
// share of wins, so each bound is scaled by base / riders (#153), and a smaller field raises it to at
// most 1. A solo heat, such as a Time Challenge, has no band: its one rider always wins. Without a
// base or a field size the band is returned as it is.
export function scaledBand(band, riders, base) {
  if (!band || !base || !riders || riders === base) return band
  if (riders < 2) return undefined
  const scale = (v) => Math.min(1, Math.round((1000 * v * base) / riders) / 1000)
  return {
    ...band,
    ...(band.min !== undefined && { min: scale(band.min) }),
    ...(band.max !== undefined && { max: scale(band.max) }),
  }
}

// The band a player row is judged against: its level's win-rate band, scaled to the row's field.
export const playerBand = (bands, p) =>
  scaledBand(bands.player?.[p.level]?.winRate, p.riders, bands.playerField?.riders)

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
    const band = playerBand(bands, p)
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
      .map(
        (p) =>
          `${p.row.course}${p.row.riders ? ` ${p.row.riders} riders` : ''} ${p.row.level} winRate ${p.row.winRate} outside ${describe(p.band)}`,
      ),
  ]
  return { heatRows, playerRows, failures }
}

// Heats file rows by difficulty and field size (#153), with each scripted player level's win rate
// beside its band scaled to the field: the balance report's difficulty table. A field with no
// player heats gives one row with no level.
export function fieldWinRates(heats, bands) {
  const fields = Map.groupBy(heats, (h) => `${h.difficulty ?? 'none'}/${h.riders.length}`)
  return [...fields.values()].flatMap((hs) => {
    const field = { difficulty: hs[0].difficulty ?? 'none', riders: hs[0].riders.length, heats: hs.length }
    const players = Map.groupBy(
      hs.flatMap((h) => h.riders.filter((r) => r.player)),
      (r) => r.player,
    )
    if (!players.size) return [{ ...field, level: '-', playerHeats: 0, playerWinRate: '-', band: '-' }]
    return [...players].map(([level, ps]) => ({
      ...field,
      level,
      playerHeats: ps.length,
      playerWinRate: Math.round((1000 * ps.filter((r) => r.place === 1).length) / ps.length) / 1000,
      band: describe(playerBand(bands, { level, riders: field.riders })),
    }))
  })
}
