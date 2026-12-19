import { sites } from './flight-sites.js'
import { lines } from './geo.js'

// One versioned record of what the player earns (#191). It works with Relate off and in both
// builds. Older builds keep reading and writing the `rush.*` keys, so the profile copies them in
// once, writes through to them and never removes them.
export const PROFILE_KEY = 'glacier.profile.v1'
export const VERSION = 1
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
    challenges: {},
    onboarding: {},
    bests: {},
    landings: {},
    tour: null,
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
  if (!isObject(doc) || doc.version !== VERSION) return null
  const p = defaults()
  if (id(doc.rider)) p.rider = doc.rider
  if (Array.isArray(doc.unlocks)) p.unlocks = [...new Set(doc.unlocks.filter(id))].sort()
  p.medals = entries(doc.medals, (v) => (MEDALS.includes(v) ? v : null))
  p.challenges = entries(doc.challenges, (v) => (Number.isFinite(v) || typeof v === 'boolean' ? v : null))
  p.onboarding = entries(doc.onboarding, (v) => (v === true ? true : null))
  p.bests = entries(doc.bests, (v) => points(v) || null)
  p.landings = entries(doc.landings, grade)
  if (isObject(doc.tour)) p.tour = structuredClone(doc.tour)
  return p
}

function parse(text) {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

// Today's records: rush.best.<courseId> (and the older rush.best.<run - 1>),
// rush.tour and rush.landing.<siteId>.
export function migrate(storage, courses = lines, siteIds = sites.map((s) => s.id)) {
  const p = defaults()
  const read = (key) => {
    try {
      return storage?.getItem(key) ?? null
    } catch {
      return null
    }
  }
  for (const { id, run } of courses) {
    const best = Math.max(points(Number(read(BEST + id))), points(Number(read(BEST + (run - 1)))))
    if (best) p.bests[id] = best
  }
  for (const site of siteIds) {
    const landing = grade(parse(read(LANDING + site)))
    if (landing !== null) p.landings[site] = landing
  }
  const tour = parse(read(TOUR))
  if (isObject(tour)) p.tour = tour
  return p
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
    this.legacy = storage
    this.courses = courses
    this.siteIds = siteIds
    this.onWarning = onWarning
    let raw = null
    try {
      raw = storage ? storage.getItem(PROFILE_KEY) : null
    } catch {
      raw = null
      storage = null
    }
    if (!storage) {
      this.data = defaults()
      this.#fallback('Saving is blocked in this browser. Progress lasts until this tab closes.')
    } else if (raw === null) {
      this.data = migrate(storage, courses, siteIds)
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
    this.storage = this.#adapter()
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
      this.legacy.setItem(PROFILE_KEY, JSON.stringify(this.data))
      return true
    } catch {
      this.#fallback('Storage is full. New progress lasts until this tab closes.')
      return false
    }
  }

  #legacyRead(key) {
    try {
      return this.legacy?.getItem(key) ?? null
    } catch {
      return null
    }
  }

  // Returns whether the old key now holds the value.
  #legacyWrite(key, value) {
    try {
      if (!this.legacy) return false
      this.legacy.setItem(key, value)
      return true
    } catch {
      return false
    }
  }

  // A drop-in for localStorage in Tour and personalBest. Bests read the higher of the profile and
  // the old key, so a run saved by an older build still counts.
  #adapter() {
    const course = (key) => {
      const name = key.slice(BEST.length)
      return this.courses.some((c) => c.id === name) ? name : null
    }
    const site = (key) => {
      const name = key.slice(LANDING.length)
      return this.siteIds.includes(name) ? name : null
    }
    return {
      getItem: (key) => {
        const old = this.#legacyRead(key)
        // Every tour write reaches the old key too, so it is never older than the profile's copy
        // and also holds what an older build wrote since.
        if (key === TOUR) return old ?? (this.data.tour ? JSON.stringify(this.data.tour) : null)
        if (key.startsWith(BEST) && course(key)) {
          const best = Math.max(this.data.bests[course(key)] ?? 0, points(Number(old)))
          return best ? String(best) : null
        }
        if (key.startsWith(LANDING) && site(key)) {
          const best = Math.max(this.data.landings[site(key)] ?? -1, grade(parse(old)) ?? -1)
          return best < 0 ? null : String(best)
        }
        return old
      },
      setItem: (key, value) => {
        const text = String(value)
        if (key === TOUR) {
          const tour = parse(text)
          this.data.tour = isObject(tour) ? tour : null
        } else if (key.startsWith(BEST) && course(key)) {
          const best = points(Number(text))
          if (best) this.data.bests[course(key)] = Math.max(best, this.data.bests[course(key)] ?? 0)
        } else if (key.startsWith(LANDING) && site(key)) {
          const best = grade(parse(text))
          if (best !== null)
            this.data.landings[site(key)] = Math.max(best, this.data.landings[site(key)] ?? -1)
        } else {
          this.legacy?.setItem(key, text)
          return
        }
        const kept = this.#legacyWrite(key, text)
        // Throw, as localStorage would, only when neither record kept the value.
        if (!this.save() && !kept) throw new Error(this.warning)
      },
    }
  }

  // `career` carries the Relate career export (#73) in the same file when Relate is on.
  export(career) {
    const file = { format: FORMAT, version: VERSION, profile: this.data }
    if (career !== undefined) file.career = career
    return JSON.stringify(file, null, 2)
  }

  // Replaces the profile with a file from export(). Throws on anything else and leaves the
  // profile as it was. Returns the career export the file carried, if any.
  import(text) {
    const file = parse(text)
    const data = isObject(file) && file.format === FORMAT ? normalize(file.profile) : null
    if (!data) throw new Error('This file is not a Glacier Rush profile.')
    this.data = data
    this.memoryOnly = false
    this.warning = null
    // Older builds read the old keys, so carry bests up and the tour across.
    for (const [course, best] of Object.entries(data.bests))
      if (best > points(Number(this.#legacyRead(BEST + course))))
        this.#legacyWrite(BEST + course, String(best))
    for (const [site, best] of Object.entries(data.landings))
      if (best > (grade(parse(this.#legacyRead(LANDING + site))) ?? -1))
        this.#legacyWrite(LANDING + site, String(best))
    if (data.tour) this.#legacyWrite(TOUR, JSON.stringify(data.tour))
    this.save()
    return file.career
  }

  // Removes the profile record only. The old keys stay for older builds, so the next load copies
  // their bests and tour in again, as on a first load.
  clear() {
    this.data = defaults()
    try {
      this.legacy?.removeItem?.(PROFILE_KEY)
      this.memoryOnly = !this.legacy
      if (this.legacy) this.warning = null
    } catch {
      /* Nothing to clear. */
    }
  }
}
