import { sites } from './flight-sites.js'

// What flight rules 2 keeps between flights beside the landing bests (ADR 0049), one storage key
// each. `clean` reads a stored value or a profile file as untrusted input and returns only what
// this build understands, or null for nothing worth keeping.
const drops = sites.filter((s) => s.role === 'drop').map((s) => s.id)
const list = (ids) => (v) => {
  const kept = Array.isArray(v) ? ids.filter((id) => v.includes(id)) : []
  return kept.length ? kept : null
}
const SCHOOL = ['offered', 'hover', 'pedal', 'taxi', 'slide', 'circuit', 'land', 'wind', 'slope', 'toe']
const union = (a, b) => [...new Set([...a, ...b])]

// The logbook (#355). Marks are ratings earned by how a leg was flown, and `had` the ratings held
// when the tour in hand began, which is `clean` until a strike.
const MARKS = ['Powder', 'High and heavy', 'Toe-in', 'Chief pilot', 'Hands on']
const pick = (ids, value) => Object.fromEntries(ids.map((id) => [id, value(id)]))
const counts = (ids, v, ok = Number.isInteger) =>
  pick(ids, (id) => (ok(v?.[id]) && v[id] > 0 && v[id] < 1e9 ? v[id] : 0))
const array = (v, keep) => (Array.isArray(v) ? v.filter(keep) : [])
const cleanLogbook = (v) =>
  v?.v === 1
    ? {
        v: 1,
        sites: pick(drops, (id) => {
          const site = v.sites?.[id]
          return {
            ...counts(['landings', 'strikes', 'firm'], site),
            last: array(site?.last, (n) => Number.isInteger(n) && n >= 0 && n <= 100).slice(-5),
            s: typeof site?.s === 'string' && /^\d{4}-\d\d-\d\d$/.test(site.s) ? site.s : null,
          }
        }),
        totals: {
          ...counts(['manual', 'auto'], v.totals, Number.isFinite),
          ...counts(['legs', 'arounds', 'strikes', 'over'], v.totals),
        },
        marks: list(MARKS)(v.marks) ?? [],
        had: array(v.had, (r) => typeof r === 'string').slice(0, 20),
        clean: v.clean === true,
      }
    : null
export const emptyLogbook = () => cleanLogbook({ v: 1 })
// The one that has flown further, as for the tour, with the marks of both.
const mergeLogbook = (a, b) => ({
  ...(b.totals.legs > a.totals.legs ? b : a),
  marks: union(a.marks, b.marks),
})

// `merge` joins a file's record with this browser's.
export const flightRecords = {
  // Drops whose leg briefing the player put away (#353).
  briefed: { key: 'rush.briefed.flight2', clean: list(drops), merge: union },
  // Flight school's steps and drills done, and whether it has been offered (#354).
  school: { key: 'rush.school.flight2', clean: list(SCHOOL), merge: union },
  logbook: { key: 'rush.logbook.flight2', clean: cleanLogbook, merge: mergeLogbook },
}

function local(storage) {
  return storage ?? globalThis.localStorage
}
export function readFlight(name, storage) {
  const { key, clean } = flightRecords[name]
  try {
    return clean(JSON.parse(local(storage).getItem(key)))
  } catch {
    return null
  }
}
// False when storage refuses it.
export function writeFlight(name, value, storage) {
  try {
    local(storage).setItem(flightRecords[name].key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
// A tour flown in part under rules 1, where strikes are not logged, cannot earn Chief pilot (#355).
export function flownRules1(storage) {
  const book = readFlight('logbook', storage)
  if (book?.clean) writeFlight('logbook', { ...book, clean: false }, storage)
}
