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

// `merge` joins a file's record with this browser's.
export const flightRecords = {
  // Drops whose leg briefing the player put away (#353).
  briefed: { key: 'rush.briefed.flight2', clean: list(drops), merge: union },
  // Flight school's steps and drills done, and whether it has been offered (#354).
  school: { key: 'rush.school.flight2', clean: list(SCHOOL), merge: union },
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
