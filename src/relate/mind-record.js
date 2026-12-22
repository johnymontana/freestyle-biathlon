// A closed, versioned wire format shared with the career worker (#381).
// Keep this module independent of the race, Relate, and the DOM.
export const MIND_VERSION = 1
export const MIND_BYTES = 150000
export const recordBytes = (value) => new TextEncoder().encode(JSON.stringify(value)).length

const token = (x) => typeof x === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(x)
const integer = (x) => Number.isSafeInteger(x) && x >= 0 && x < 1e10
const unit = (x) => Number.isFinite(x) && x >= 0 && x <= 1
const bounded = (x) => Number.isFinite(x) && Math.abs(x) < 1e7
const tactic = (x) =>
  ['settle', 'draft', 'slingshot', 'undercut', 'block', 'shove', 'send', 'conserve', 'recover'].includes(x)
const source = (x) => ['saw', 'told', 'scouted', 'crashed'].includes(x)
const key = /^(ice|powder|well|crossing|goodLine|shortcut)@r(\d{1,3}):s(\d{1,5}):l(\d{1,3})$/
const fields = (x, n) => !!x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).length === n
const ordered = (row, i, rows) => integer(row.seq) && row.seq > (rows[i - 1]?.seq ?? 0)

function payoff(row) {
  if (!fields(row, 4) || !bounded(row.n) || row.n <= 0 || !bounded(row.mean) || typeof row.key !== 'string')
    return false
  const parts = row.key.split('|')
  return (
    parts.length === 3 &&
    /^[A-Za-z0-9_/-]{1,96}$/.test(parts[0]) &&
    tactic(parts[1]) &&
    (!parts[2] || token(parts[2]))
  )
}

function episode(e, i, rows) {
  return (
    fields(e, 8) &&
    ordered(e, i, rows) &&
    Number.isSafeInteger(e.heat) &&
    integer(e.station) &&
    ['fall', 'overtake', 'passed', 'land', 'rush', 'gate-miss'].includes(e.kind) &&
    ['tuck', 'brake', 'carveL', 'carveR', 'jump', 'fork'].includes(e.action) &&
    (e.tactic === null || tactic(e.tactic)) &&
    Number.isFinite(e.outcome) &&
    unit(Math.abs(e.outcome)) &&
    Array.isArray(e.v) &&
    e.v.length === 8 &&
    e.v.every(unit)
  )
}

// Validate before dispatching anything to the race worker. No arbitrary node
// properties or relationship endpoints, and no chains with missing heads.
export function validMind(record, rider = record?.rider) {
  if (
    !fields(record, 10) ||
    record.version !== MIND_VERSION ||
    !token(rider) ||
    rider !== record.rider ||
    !integer(record.heat) ||
    !record.heat
  )
    return false
  const { feelings, payoffs, scars, beliefs, revisions, episodes, habits } = record
  if (
    ![feelings, payoffs, scars, beliefs, revisions, episodes, habits].every(Array.isArray) ||
    habits.length ||
    episodes.length > 128 ||
    revisions.length > 400
  )
    return false
  const aged = (r) => integer(r.heat) && r.heat > 0 && r.heat <= record.heat
  if (
    !feelings.every(
      (r) =>
        fields(r, 6) &&
        token(r.id) &&
        r.id !== rider &&
        unit(r.respect) &&
        unit(r.grudge) &&
        integer(r.wins) &&
        integer(r.losses) &&
        integer(r.quiet) &&
        r.quiet < 5,
    ) ||
    new Set(feelings.map((r) => r.id)).size !== feelings.length
  )
    return false
  if (
    !payoffs.every((r) => payoff(r) && aged(r)) ||
    new Set(payoffs.map((r) => r.key)).size !== payoffs.length
  )
    return false
  if (
    !scars.every(
      (r) =>
        fields(r, 6) &&
        token(r.course) &&
        integer(r.run) &&
        aged(r) &&
        tactic(r.tactic) &&
        bounded(r.d) &&
        bounded(r.x),
    )
  )
    return false
  const heads = new Map()
  for (const b of beliefs) {
    if (
      !fields(b, 6) ||
      !token(b.course) ||
      typeof b.key !== 'string' ||
      !key.test(b.key) ||
      heads.has(b.key) ||
      !unit(b.conf) ||
      !source(b.source) ||
      typeof b.doubt !== 'boolean' ||
      !(b.teller === null || token(b.teller))
    )
      return false
    heads.set(b.key, 0)
  }
  if (
    !revisions.every((v, i, rows) => {
      if (
        !fields(v, 8) ||
        !ordered(v, i, rows) ||
        !heads.has(v.belief) ||
        heads.get(v.belief) >= 8 ||
        !unit(v.from) ||
        !unit(v.conf) ||
        !source(v.source) ||
        !bounded(v.t) ||
        !(v.rival === null || token(v.rival)) ||
        !['told', 'retold', 'saw', 'crashed', 'nothing-there'].includes(v.cause)
      )
        return false
      heads.set(v.belief, heads.get(v.belief) + 1)
      return true
    })
  )
    return false
  return episodes.every(episode) && recordBytes(record) <= MIND_BYTES
}
