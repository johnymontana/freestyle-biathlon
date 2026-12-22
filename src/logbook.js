import { gradeFor } from './flight-grades.js'
import { logbook as text } from './flight-lines.js'
import { emptyLogbook, readFlight, writeFlight } from './flight-records.js'
import { basics } from './flight-school.js'
import { dropFor, sites } from './flight-sites.js'
import { lines } from './geo.js'

// The pilot's logbook (#355) under flight rules 2: what each site and the whole career came to, and
// the ratings worked out from it. Pure bookkeeping with no DOM. Only a tour flight calls it, and it
// writes only when something happens to the aircraft. Bests stay with the Tour, so old ones count.
const A = 75,
  B = 50
const id = (course) => dropFor(course).id
const marked = (name, how) => [name, how, (book) => book.marks.includes(name)]
const well = (name, course) => [
  name,
  'A or better at ' + lines.find((l) => l.id === course).name,
  (_, best) => best(id(course)) >= A,
]

// Each rating's name, what it asks and whether it holds, from the logbook, the best at a site and
// the school's steps done. A mark records a landing whose circumstances no counter can show.
const ratings = [
  [
    'Solo',
    'Finish flight school or land at Hidden Lake Overlook',
    (_, best, school) => basics.every((s) => school.includes(s)) || best(id('hidden-lake')) !== null,
  ],
  [
    'Mountain',
    'B or better at grades 3 to 5',
    (_, best) =>
      sites.every((s) => s.role !== 'drop' || ![3, 4, 5].includes(gradeFor(s.id).grade) || best(s.id) >= B),
  ],
  marked('Powder', 'A or better at Bowman Lake through the snow cloud'),
  well('Flat light', 'lake-mcdonald'),
  well('Slope', 'piegan-shoulder'),
  well('Confined', 'numa-woods'),
  marked('High and heavy', 'A or better at Josephine Bowl without settling'),
  well('Ridge', 'garden-wall'),
  well('Whiteout', 'mount-brown'),
  marked('Toe-in', 'Land at Rising Wolf on Standard or Expert'),
  marked('Chief pilot', 'A full tour at S or A with no strikes'),
  marked('Hands on', 'A leg to grade 6 or higher with no autopilot'),
]

export class Logbook {
  sessionOnly = false
  constructor(storage) {
    this.storage = storage
  }

  read() {
    const kept = this.sessionOnly ? this.book : readFlight('logbook', this.storage)
    return (this.book = kept ?? emptyLogbook())
  }
  write() {
    if (!writeFlight('logbook', this.book, this.storage)) this.sessionOnly = true
  }

  earned(tour) {
    const school = readFlight('school', this.storage) ?? []
    const best = (site) => tour.best(site, 2)
    return ratings.filter(([, , holds]) => holds(this.book, best, school)).map(([name]) => name)
  }
  // The names of the ratings that hold now and are not in `had`.
  since(tour, had) {
    return this.earned(tour).filter((r) => !had.includes(r))
  }

  // A flight of the tour starts at its marked stop. A new tour starts with a clean sheet.
  begin(flight, tour, fresh) {
    const book = this.read()
    this.had = this.earned(tour)
    if (fresh) {
      Object.assign(book, { clean: true, had: [...this.had] })
      this.write()
    }
    this.flight = flight
    this.flown = { manual: 0, auto: 0 }
    this.over = this.arounds = 0
    this.leave(flight, tour.checkpoint)
  }
  leave({ settles }, from) {
    this.leg = { from, settles, auto: false, cloud: false }
  }

  // Adds the flying since the last write to the logbook.
  count() {
    const { flight, flown } = this
    const { totals } = this.read()
    totals.manual += flown.manual
    totals.auto += flown.auto
    flown.manual = flown.auto = 0
    totals.over += flight.exceedances - this.over
    this.over = flight.exceedances
    totals.arounds += (flight.arounds ?? 0) - this.arounds
    this.arounds = flight.arounds ?? 0
  }
  // The pilot leaves the flight, perhaps in the air.
  close() {
    if (!this.flown.manual && !this.flown.auto) return
    this.count()
    this.write()
  }

  // One frame. `event` is the contact's and `arrival` the Tour's. Returns the ratings just earned.
  update({ flight, parked, reading }, event, arrival, dt, auto, tour) {
    const { leg, flown } = this
    if (!parked) flown[auto ? 'auto' : 'manual'] += dt
    leg.auto ||= auto
    leg.cloud ||= flight.cloud > 0.4
    const type = arrival ? 'arrival' : event?.type
    // Three strikes on Expert start the leg again.
    if (type === 'grounded') this.leave(flight, leg.from)
    if (!['arrival', 'parked', 'impact', 'firm'].includes(type)) return []
    this.count()
    const { sites, totals, marks } = this.book
    const site = arrival?.site ?? event.site
    // A strike or a hard landing goes down to the site it was near.
    const page = sites[(site ?? (reading.distance < 400 ? reading.nearest : null))?.id]
    if (type === 'impact') {
      totals.strikes++
      if (page) page.strikes++
      this.book.clean = false
    }
    if (type === 'firm' && page) page.firm++
    const moved = site && site !== leg.from
    if (arrival) {
      const { points, grade, handling } = arrival
      page.landings++
      page.last = [...page.last, points].slice(-5)
      if (grade === 'S') page.s ??= new Date().toISOString().slice(0, 10)
      const good = points >= A
      const flew = {
        Powder: good && leg.cloud && site.id === id('bowman-lake'),
        'High and heavy': good && flight.settles === leg.settles && site.id === id('josephine-bowl'),
        'Toe-in': handling !== 'assisted' && site.id === id('rising-wolf'),
        'Hands on': moved && !leg.auto && gradeFor(site.id).grade >= 6,
      }
      for (const mark in flew) if (flew[mark] && !marks.includes(mark)) marks.push(mark)
    }
    // A leg ends at a site: at a drop by arriving, or back where it began. A stop on open snow or
    // with the skids out of the ring is part of it.
    if (arrival || (type === 'parked' && site && (site.role !== 'drop' || !moved))) {
      if (moved) totals.legs++
      this.leave(flight, site)
    }
    this.write()
    return this.news(tour)
  }
  // The ratings earned since this was last asked.
  news(tour) {
    const fresh = this.since(tour, this.had)
    this.had.push(...fresh)
    return fresh
  }

  totals() {
    const { manual, auto, legs, arounds, strikes, over } = this.read().totals
    const min = (s) => Math.round(s / 60) + ' min'
    const rows = [min(manual), min(auto), legs, arounds, strikes, over]
    return rows.map((n, i) => `<div>${text.totals[i]}<b>${n}</b></div>`).join('')
  }

  // The end of a tour: the career so far and the ratings this tour brought.
  summary(tour) {
    const book = this.read()
    const all = [...tour.completed.values()].every((r) => 'SA'.includes(r.grade))
    if (tour.complete && book.clean && all && !book.marks.includes('Chief pilot')) {
      book.marks.push('Chief pilot')
      this.write()
    }
    const fresh = this.since(tour, book.had)
    return this.totals() + (fresh.length ? `<div>${text.fresh}<b>${fresh.join(', ')}</b></div>` : '')
  }

  // The logbook's page. Its rows take the focus, so a keyboard or a controller scrolls it.
  html(tour) {
    const totals = this.totals()
    const held = this.earned(tour)
    const row = (cells) => `<tr class="watch" tabindex="0"><td>${cells.join('<td>')}`
    const runs = lines.map((line, i) => {
      const site = dropFor(line.id)
      const best = tour.best(site.id, 2)
      const { landings, strikes } = this.book.sites[site.id]
      const grade = best === null ? '—' : best >= 90 ? 'S' : best >= A ? 'A' : best >= B ? 'B' : 'C'
      return row([i + 1, site.name.replace(' start', ''), grade, best ?? '—', landings, strikes])
    })
    const badges = ratings.map(([name, how]) => {
      const has = held.includes(name)
      return `<tr class="watch${has ? ' you' : ''}" tabindex="0"><td>${has ? '✓' : ''}<td colspan="5">${name}<small>${how}</small>`
    })
    return (
      `<div class="standings logbook"><table><tr><th>${text.head.join('<th>')}${runs.join('')}${badges.join('')}</table>` +
      `<div class="tourSummary">${totals}</div></div>`
    )
  }
}
// One logbook for the page, so a session without storage keeps it between flights.
export const logbook = new Logbook()
