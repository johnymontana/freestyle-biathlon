import { bestOf } from './course-identity.js'
import { recordKeys } from './formats.js'
import { FLIGHT_RULES, HANDLING } from './flight-rules.js'
import { flightRecords, readFlight } from './flight-records.js'
import { sites } from './flight-sites.js'
import { lines } from './geo.js'
import { landingRecord } from './tour-records.js'

// One versioned record of what the player earns (#191, ADR 0034). It works with Relate off and in
// both builds. Bests, landings and the tour keep their own keys, written by their owners, and stay
// the source of truth: the profile reads them and its file carries a copy, but it never keeps one.
export const PROFILE_KEY = 'glacier.profile.v1'
// Version 2 adds the wildlife sightings (#296); a version 1 profile reads as one with none.
export const VERSION = 2
const FORMAT = 'glacier-rush-profile'
const TOUR = 'rush.tour'
const BEST = 'rush.best.'
const LANDING = 'rush.landing.'
const MEDALS = ['gold', 'silver', 'bronze']

export function defaults() {
  return {
    version: VERSION,
    rider: null,
    unlocks: [],
    medals: {},
    circuit: null,
    challenges: {},
    onboarding: {},
    sightings: {},
    // Range records under the graded range (#326, src/range-stats.js): per course id and rules
    // variant, the best clean prone and standing range times and the clean runs. A profile saved
    // before them reads with none.
    range: {},
  }
}

// Whether a course has been cleared ten for ten in a run that was not assisted, for the rifle badge
// (#326), from a profile's range records.
export const clearedClean = (range, id) =>
  Object.entries(range[id] ?? {}).some(([variant, r]) => !variant.endsWith('-assisted') && r.clean > 0)

// Whether the player has finished a course, for the tick on its pin (#287): any best on record will do,
// of whatever format and rules version, alone or against rivals.
export function courseDone(course, storage = local()) {
  try {
    return recordKeys(course).some((record) => bestOf(record, storage) > 0)
  } catch {
    return false
  }
}

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v)
const points = (v) => (Number.isSafeInteger(v) && v > 0 ? v : 0)
const grade = (v) => (Number.isInteger(v) && v >= 0 && v <= 100 ? v : null)
const id = (v) => typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(v)
function entries(value, keep) {
  const out = {}
  if (!isObject(value)) return out
  for (const [key, v] of Object.entries(value)) {
    if (!id(key)) continue
    const kept = keep(v)
    if (kept !== null && kept !== undefined) out[key] = kept
  }
  return out
}

// Returns a clean profile, or null when the document is not a profile this build can read.
export function normalize(doc) {
  if (!isObject(doc) || !(doc.version === 1 || doc.version === VERSION)) return null
  const p = defaults()
  if (id(doc.rider)) p.rider = doc.rider
  if (Array.isArray(doc.unlocks)) p.unlocks = [...new Set(doc.unlocks.filter(id))].sort()
  p.medals = entries(doc.medals, (v) => (MEDALS.includes(v) ? v : null))
  if (isObject(doc.circuit)) p.circuit = structuredClone(doc.circuit)
  p.challenges = entries(doc.challenges, (v) => (Number.isFinite(v) || typeof v === 'boolean' ? v : null))
  p.onboarding = entries(doc.onboarding, (v) => (v === true ? true : null))
  // By course id, then species id: [x, z, first seen in ms since 1970, times seen].
  p.sightings = entries(doc.sightings, (course) =>
    entries(course, (v) =>
      Array.isArray(v) && v.length === 4 && v.every(Number.isFinite) && v[3] >= 1 ? v : null,
    ),
  )
  const seconds = (v) => (Number.isFinite(v) && v > 0 ? v : null)
  const record = (r) =>
    isObject(r) ? { prone: seconds(r.prone), standing: seconds(r.standing), clean: points(r.clean) } : null
  p.range = entries(doc.range, (course) => {
    const kept = entries(course, record)
    return Object.keys(kept).length ? kept : null
  })
  return p
}

function parse(text) {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

function read(storage, key) {
  try {
    return storage?.getItem(key) ?? null
  } catch {
    return null
  }
}

// Every landing record a site can hold, one per flight rules version, rules 1 first.
const landingRecords = (siteIds) =>
  siteIds.flatMap((site) => FLIGHT_RULES.map((rules) => landingRecord(site, rules)))

// Today's records, read through their owners' rules: every best by its record key (#259: each
// format and rules version, the rules 1 Race with ADR 0015's legacy run-number key), landing
// grades per flight rules (`<site>`, or `<site>.flight<n>` past rules 1) and the tour checkpoint.
export function records(storage, courses = lines, siteIds = sites.map((s) => s.id)) {
  const out = { bests: {}, landings: {}, tour: null }
  if (!storage) return out
  for (const record of courses.flatMap(recordKeys)) {
    let best = 0
    try {
      best = bestOf(record, storage)
    } catch {
      /* Unreadable storage holds no best. */
    }
    if (best) out.bests[record.id] = best
  }
  for (const record of landingRecords(siteIds)) {
    const landing = grade(parse(read(storage, LANDING + record)))
    if (landing === null) continue
    out.landings[record] = landing
    // The Handling a rules 2 best was flown on (#350).
    const flown = record + '.handling'
    const level = parse(read(storage, LANDING + flown))
    if (HANDLING.includes(level)) out.landings[flown] = level
  }
  // Flight rules 2's own records (#353), kept only as far as this build understands them.
  for (const name of Object.keys(flightRecords)) {
    const value = readFlight(name, storage)
    if (value) (out.flight ??= {})[name] = value
  }
  const tour = parse(read(storage, TOUR))
  if (isObject(tour)) out.tour = tour
  return out
}

function local() {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

export class Profile {
  memoryOnly = false
  warning = null
  #notified = false

  // `onWarning` hears once per page that progress now lasts only until the tab closes.
  constructor({ storage = local(), courses = lines, siteIds = sites.map((s) => s.id), onWarning } = {}) {
    this.storage = storage
    this.courses = courses
    this.siteIds = siteIds
    this.onWarning = onWarning
    let raw = null
    try {
      raw = storage ? storage.getItem(PROFILE_KEY) : null
    } catch {
      this.storage = null
    }
    if (!this.storage) {
      this.data = defaults()
      this.#fallback('Saving is blocked in this browser. Progress lasts until this tab closes.')
    } else if (raw === null) {
      this.data = defaults()
      this.save()
    } else {
      const data = normalize(parse(raw))
      // Keep an unreadable or newer record as it is; a later import or clear replaces it.
      this.data = data ?? defaults()
      if (!data)
        this.#fallback(
          'Your saved profile could not be read. This session starts fresh and leaves it in place.',
        )
    }
  }

  #fallback(message) {
    this.memoryOnly = true
    this.warning = message
    if (this.#notified) return
    this.#notified = true
    try {
      this.onWarning?.(message)
    } catch {
      /* A failed notice must not stop the game. */
    }
  }

  // Returns false once the profile lives in memory only.
  save() {
    if (this.memoryOnly) return false
    try {
      this.storage.setItem(PROFILE_KEY, JSON.stringify(this.data))
      return true
    } catch {
      this.#fallback('Storage is full. New progress lasts until this tab closes.')
      return false
    }
  }

  records() {
    return records(this.storage, this.courses, this.siteIds)
  }

  // `career` carries the Relate career export (#73) in the same file when Relate is on.
  export(career) {
    const file = { format: FORMAT, version: VERSION, profile: this.data, records: this.records() }
    if (career !== undefined) file.career = career
    return JSON.stringify(file, null, 2)
  }

  // Replaces the profile with a file from export(). Throws on anything else and leaves the
  // profile as it was. Returns the career export the file carried, if any.
  import(text) {
    const file = parse(text)
    const data = isObject(file) && file.format === FORMAT ? normalize(file.profile) : null
    if (!data) throw new Error('This file is not a Glacier Rush profile.')
    // The file's records go back to their own keys. A best or landing grade only ever rises, as
    // ADR 0015 keeps the higher score. The whole file is read before anything changes, so one that
    // throws leaves everything as it was.
    const writes = []
    const write = (key, value) => writes.push([key, value])
    const saved = isObject(file.records) ? file.records : {}
    const current = this.records()
    for (const { id } of this.courses.flatMap(recordKeys)) {
      const best = points(saved.bests?.[id])
      if (best > (current.bests[id] ?? 0)) write(BEST + id, String(best))
    }
    for (const record of landingRecords(this.siteIds)) {
      const landing = grade(saved.landings?.[record])
      if (landing === null || landing <= (current.landings[record] ?? -1)) continue
      write(LANDING + record, String(landing))
      // A best that names no Handling must not keep the old one's.
      const flown = record + '.handling'
      const level = saved.landings[flown]
      if (HANDLING.includes(level) || current.landings[flown])
        write(LANDING + flown, JSON.stringify(HANDLING.includes(level) ? level : null))
    }
    for (const [name, { key, clean, merge }] of Object.entries(flightRecords)) {
      const value = clean(isObject(saved.flight) ? saved.flight[name] : null)
      const mine = current.flight?.[name]
      if (value) write(key, JSON.stringify(mine ? merge(mine, value) : value))
    }
    // The tour moves only forward: a file with fewer finished runs leaves this browser's tour.
    const runs = (tour) => (isObject(tour?.completed) ? Object.keys(tour.completed).length : 0)
    if (isObject(saved.tour) && (!current.tour || runs(saved.tour) >= runs(current.tour)))
      write(TOUR, JSON.stringify(saved.tour))
    // Which career stores held a heat is about the browser the file came from, and versions before
    // glacier.career.v1 (src/relate/career-slot.js) kept it here. This browser's own word stays.
    for (const flag of ['history-durable', 'history-memory']) {
      delete data.onboarding[flag]
      if (this.data.onboarding[flag]) data.onboarding[flag] = true
    }
    this.data = data
    if (this.storage) {
      this.memoryOnly = false
      this.warning = null
    }
    for (const [key, value] of writes)
      try {
        this.storage?.setItem(key, value)
      } catch {
        /* The owner's key keeps what it had. */
      }
    this.save()
    return file.career
  }

  // Removes the profile record only. Bests, landings and the tour keep their keys.
  clear() {
    this.data = defaults()
    try {
      this.storage?.removeItem?.(PROFILE_KEY)
    } catch {
      /* Nothing to clear. */
    }
  }
}
