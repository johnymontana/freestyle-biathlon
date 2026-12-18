import { nextCourse } from './course-identity.js'
import { dropFor, pickupFor, siteById } from './flight-sites.js'
import { lines } from './geo.js'

const base = siteById('west-glacier')
const first = 'logan-pass'
const progressKey = 'rush.tour'
const bestKey = (id) => 'rush.landing.' + id
const score = (n) => Number.isInteger(n) && n >= 0 && n <= 100
const result = (r) => score(r?.points) && ['S', 'A', 'B', 'C'].includes(r.grade)
const matches = (ids, site) =>
  Array.isArray(ids) && ids.length === site.courses.length && site.courses.every((id) => ids.includes(id))

// Only a marked stop survives leaving the tour. Keep the live ski permission
// separate so a departure cannot turn the next off-site stop into a ski start.
export class Tour {
  checkpoint = base
  objective = first
  completed = new Map()
  choices = []
  sessionOnly = false
  #bests = new Map()
  #seen = new WeakSet()
  #landing = null
  #run = null
  #active = false

  constructor(storage, catalog = lines) {
    this.storage = storage
    this.catalog = catalog
    const data = this.#read(progressKey)
    this.saved = !!data
    const site = siteById(data?.site)
    if (
      !site ||
      site.role !== data.role ||
      !matches(data.choices, site) ||
      !catalog.some((c) => c.id === data.objective) ||
      (site.role === 'drop' ? !result(data.landing) : data.landing !== null)
    )
      return

    this.checkpoint = site
    this.objective = data.objective
    this.#landing = data.landing
    for (const { id } of catalog) {
      const entry = data.completed?.[id]
      if (result(entry)) this.completed.set(id, entry)
    }
  }

  #read(key) {
    try {
      return JSON.parse((this.storage ?? globalThis.localStorage).getItem(key))
    } catch {
      return null
    }
  }

  #write(key, value) {
    try {
      const storage = this.storage ?? globalThis.localStorage
      storage.setItem(key, JSON.stringify(value))
    } catch {
      this.sessionOnly = true
    }
  }

  #save() {
    this.saved = true
    const { id, role, courses } = this.checkpoint
    this.#write(progressKey, {
      site: id,
      role,
      objective: this.objective,
      choices: courses,
      landing: this.#landing,
      completed: Object.fromEntries(this.completed),
    })
  }

  #mark(site, landing = null) {
    this.checkpoint = site
    this.#landing = landing
    this.#save()
  }

  start() {
    this.completed.clear()
    this.objective = first
    this.#mark(base)
    return this.resume()
  }

  resume() {
    this.#active = true
    this.#run = null
    this.choices = this.checkpoint.courses
    return this.checkpoint
  }

  exit() {
    this.#active = false
    this.#run = null
    this.choices = []
    return this.checkpoint
  }

  target(id) {
    if (!this.#active || this.#run || !this.catalog.some((c) => c.id === id)) return false
    this.objective = id
    this.#save()
    return true
  }

  best(siteId) {
    const stored = this.#read(bestKey(siteId))
    if (score(stored) && stored > (this.#bests.get(siteId) ?? -1)) this.#bests.set(siteId, stored)
    return this.#bests.get(siteId) ?? null
  }

  takeOff() {
    this.choices = []
  }

  contact(event) {
    if (!this.#active || this.#run || !event) return
    const contact = event.first ?? event
    if (this.#seen.has(contact)) return
    this.#seen.add(contact)
    const site = siteById(event.site?.id)
    this.choices = []
    if (event.type === 'parked' && site && site.role !== 'drop') {
      this.#mark(site)
      return
    }
    if (event.type !== 'arrival' || site?.role !== 'drop' || !matches(event.courses, site) || !result(event))
      return

    const { points, grade } = event
    const previous = this.best(site.id)
    if (previous === null || points > previous) {
      this.#bests.set(site.id, points)
      this.#write(bestKey(site.id), points)
    }
    this.#mark(site, { points, grade })
    this.choices = site.courses
    return { ...event, previous }
  }

  // Bind the actual countdown race. Restart or Run again may replace it only
  // with another attempt on that same descent, even at the shared overlook.
  ski(race) {
    const { id } = race.course
    if (race.phase !== 'count') return false
    if (this.#run) {
      if (this.#run.id !== id) return false
      if (!this.#run.race) this.#mark(dropFor(id), this.#run.landing)
    } else if (!this.choices.includes(id)) return false
    this.#run = { id, race, landing: this.#landing }
    this.choices = []
    return true
  }

  get active() {
    return this.#active
  }

  get complete() {
    return this.completed.size === this.catalog.length
  }

  finish(race) {
    if (!this.#run || this.#run.race !== race || race.phase !== 'done') return false
    const { id, landing } = this.#run
    this.#run.race = null
    if (!this.completed.has(id)) this.completed.set(id, landing)
    const remaining = this.catalog.filter((c) => c.id === id || !this.completed.has(c.id))
    this.objective = nextCourse(remaining, race.course).id
    this.#mark(pickupFor(id))
    return true
  }
}
