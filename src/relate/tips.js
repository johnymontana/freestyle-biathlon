// What the rivals told the player at the start gate, as lines to read (#455). No DOM and no graph: the
// rows are playerTips of ./paddock.js. A rival may bluff, and nothing here can tell or says so.
// The results' lines in ./who-knew.js name their places and people with the same words.
import { along, distance } from '../carto/units.js'
import { STEP } from '../terrain.js'
import { GLADE_LANES } from './lattice.js'
import { LANES } from './lanes.js'

// Under the name of a rival on the line-up card who tells the player nothing, for a grudge (#457).
export const GRUDGE = 'Has it in for you and will tell you nothing.'

// The most lines a player gets.
export const MOST = 3
// How many stations of 10 m apart along the course two spots of one kind may be, and still be one place to
// the player. They must also lie in one shortcut, or on one side of the piste, so that nobody is quoted for
// a side that they did not name. A shortcut is a narrow strip, on which 30 m pass in a second or two.
const NEAR = { piste: 2, shortcut: 3 }
// Farther than this many metres from the middle of the piste is its left or right.
const MIDDLE = 4

// The index of the fork that a lattice lane belongs to, or null on the piste.
const forkOf = (lane) => (lane < LANES.length ? null : Math.floor((lane - LANES.length) / GLADE_LANES.length))

// The side of the piste that x metres from its middle is on.
export const side = (x) => (x < -MIDDLE ? 'on the left' : x > MIDDLE ? 'on the right' : 'in the middle')

// Where on the course a lattice lane is, in words to go before the distance, and its fork's index or null.
export function placed(lane, glades) {
  const fork = forkOf(lane)
  return { fork, where: fork === null ? side(LANES[lane]) : `in the ${glades[fork].name} shortcut` }
}

const near = (a, b) =>
  a.kind === b.kind &&
  a.where === b.where &&
  Math.abs(a.station - b.station) <= (a.fork === null ? NEAR.piste : NEAR.shortcut)

// The rows as places, each of neighbouring spots.
function places(rows, glades) {
  let found = []
  for (const row of rows) {
    const spot = { ...row, ...placed(row.lane, glades) }
    const touching = found.filter((spots) => spots.some((s) => near(s, spot)))
    found = [...found.filter((spots) => !touching.includes(spots)), [...touching.flat(), spot]]
  }
  return found
}

// How far down the course: "220 m", and from a kilometre on "1.22 km", as the card gives its length.
export const down = (m) => (m < 1000 ? distance(m) : along(m))

// The metres from the start to the first of some spots.
export const start = (spots) => Math.min(...spots.map((s) => s.station)) * STEP

export const nameOf = (rider) => rider.persona?.short ?? rider.name

// Three names, or two and how many more.
export function people(names) {
  const [first, second, ...more] = names
  if (more.length > 1) return `${first}, ${second} and ${more.length} others`
  return names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : first
}

// rows: [{ kind, spot, station, lane, tellers }]. course: its glades name the shortcuts. riders: the heat's,
// in the order of the line-up. -> up to MOST of { text, kind, fork, d, spots, tellers }: a fork's index or
// null, the metres to its first spot, the lattice keys and the rider ids. Most tellers first, then nearest.
export function tipLines(rows, { course, riders }) {
  const lines = places(rows, course.glades).map((spots) => {
    const [{ kind, fork, where }] = spots
    const d = start(spots)
    const told = new Set(spots.flatMap((s) => s.tellers))
    const tellers = riders.filter((r) => told.has(r.id))
    const what = kind === 'ice' ? 'Ice' : spots.length > 1 ? 'Tree wells' : 'Tree well'
    return {
      text: `${what} ${where} at ${down(d)}: ${people(tellers.map(nameOf))}`,
      kind,
      fork,
      d,
      spots: spots.map((s) => s.spot),
      tellers: tellers.map((r) => r.id),
    }
  })
  return lines.sort((a, b) => b.tellers.length - a.tellers.length || a.d - b.d).slice(0, MOST)
}
