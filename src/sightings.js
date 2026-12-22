// The wildlife sightings log (#296). Display only: it reads the player's race after each step
// and writes to the profile (ADR 0034, version 2), never to the race. The replay never calls it,
// so watching or seeking a run adds nothing. Loaded with the map chunk. No three, no DOM.
//
// A sighting is an animal crossing, a goat climb or an eagle flyby that is active in the race
// and ahead of the skier within REACH metres, which the race camera looks along. Kept per course
// and species: where and when it was first seen, and how many times.
import { DISTRICTS } from './carto/districts.js'

export const REACH = 120

// The eleven species in the wildlife guide's order: id, name and how the race meets them.
export const SPECIES = Object.freeze(
  [
    ['mountain-goat', 'Mountain goat', 'climb'],
    ['gray-wolf', 'Gray wolf', 'crossing'],
    ['mountain-lion', 'Mountain lion', 'crossing'],
    ['canada-lynx', 'Canada lynx', 'crossing'],
    ['wolverine', 'Wolverine', 'crossing'],
    ['elk', 'Elk', 'crossing'],
    ['bald-eagle', 'Bald eagle', 'flyby'],
    ['golden-eagle', 'Golden eagle', 'flyby'],
    ['white-tailed-deer', 'White-tailed deer', 'crossing'],
    ['bighorn-sheep', 'Bighorn sheep', 'crossing'],
    ['moose', 'Moose', 'crossing'],
  ].map(([id, name, kind]) => Object.freeze({ id, name, kind })),
)
const byName = new Map(SPECIES.map((s) => [s.name, s]))
const byId = new Map(SPECIES.map((s) => [s.id, s]))
export const speciesNamed = (name) => byName.get(name)

// A point beside the line, in local metres: `lateral` to the skier's right as the race keeps it.
function beside(course, d, lateral) {
  const p = course.at(d)
  return [Math.round(p.x - p.dz * lateral), Math.round(p.z + p.dx * lateral)]
}

// The race's wildlife now in sight: [{ event, name, x, z }]. The event objects are the race's
// own, so a caller can keep one sighting per event.
export function inSight(race) {
  const out = []
  const near = (d) => d - race.d > 0 && d - race.d <= REACH
  for (const item of race.items)
    if (item.kind === 'animal' && item.active && near(item.d))
      out.push({ event: item, name: item.species, at: () => beside(race.course, item.d, item.x ?? 0) })
  for (const climb of race.climbs ?? [])
    if (climb.active && near(climb.d))
      out.push({
        event: climb,
        name: 'Mountain goat',
        at: () => beside(race.course, climb.d, climb.side * 15),
      })
  for (const bird of race.flybys ?? [])
    if (bird.active && near(bird.d))
      out.push({ event: bird, name: bird.species, at: () => beside(race.course, bird.d, bird.x ?? 0) })
  return out
}

// Records what the player's race has in sight. `seen` holds the events already logged this run;
// a new Race has new event objects. Returns the species newly logged on this call.
export function sight(race, profile, seen, now = Date.now()) {
  const course = race?.course?.id
  if (!course || !profile?.data) return []
  const logged = []
  for (const { event, name, at } of inSight(race)) {
    const species = byName.get(name)
    if (!species || seen.has(event)) continue
    seen.add(event)
    const log = (profile.data.sightings ??= {})
    const own = (log[course] ??= {})
    const entry = own[species.id]
    if (entry) entry[3] += 1
    else own[species.id] = [...at(), Math.round(now), 1]
    logged.push(species)
  }
  if (logged.length) profile.save()
  return logged
}

// The sightings on a course: [{ species, x, z, time, count }].
export function sightingsOn(profile, courseId) {
  const own = profile?.data?.sightings?.[courseId] ?? {}
  return Object.entries(own).flatMap(([id, [x, z, time, count]]) =>
    byId.has(id) ? [{ species: byId.get(id), x, z, time, count }] : [],
  )
}

// The park checklist: each district with courses, the species seen on any of its courses.
// [{ id, name, seen: [species], total }]
export function checklist(profile, courses) {
  return DISTRICTS.flatMap((d) => {
    const own = courses.filter((c) => c.region === d.id)
    if (!own.length) return []
    const ids = new Set(own.flatMap((c) => sightingsOn(profile, c.id).map((s) => s.species.id)))
    return [{ id: d.id, name: d.name, seen: SPECIES.filter((s) => ids.has(s.id)), total: SPECIES.length }]
  })
}

// "22 Dec 2026", in the player's calendar.
export const dateOf = (time) =>
  new Date(time).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
