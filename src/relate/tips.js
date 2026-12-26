// What the rivals told the player at the start gate, as lines to read (#455). No DOM and no graph: the
// rows are playerTips of ./paddock.js. A rival may bluff, and nothing here can tell or says so.
import { along, distance } from '../carto/units.js'
import { STEP } from '../terrain.js'
import { GLADE_LANES } from './lattice.js'
import { LANES } from './lanes.js'

// The most lines a player gets.
export const MOST = 3
// How many stations of 10 m apart along the course two spots of one kind may be, and still be one place to
// the player, and on the piste how many lanes apart across it. A shortcut is a narrow strip, on which 30 m
// pass in a second or two.
const NEAR = { piste: 2, lanes: 2, shortcut: 3 }
// Farther than this many metres from the middle of the piste is its left or right.
const MIDDLE = 4

// The index of the fork that a lattice lane belongs to, or null on the piste.
const forkOf = (lane) => (lane < LANES.length ? null : Math.floor((lane - LANES.length) / GLADE_LANES.length))

const near = (a, b) =>
  a.kind === b.kind &&
  a.fork === b.fork &&
  Math.abs(a.station - b.station) <= (a.fork === null ? NEAR.piste : NEAR.shortcut) &&
  (a.fork !== null || Math.abs(a.lane - b.lane) <= NEAR.lanes)

// The rows as places, each of neighbouring spots.
function places(rows) {
  let found = []
  for (const row of rows) {
    const spot = { ...row, fork: forkOf(row.lane) }
    const touching = found.filter((spots) => spots.some((s) => near(s, spot)))
    found = [...found.filter((spots) => !touching.includes(spots)), [...touching.flat(), spot]]
  }
  return found
}

function side(spots) {
  const x = spots.reduce((sum, s) => sum + LANES[s.lane], 0) / spots.length
  return x < -MIDDLE ? 'on the left' : x > MIDDLE ? 'on the right' : 'in the middle'
}

// How far down the course: "220 m", and from a kilometre on "1.22 km", as the card gives its length.
const down = (m) => (m < 1000 ? distance(m) : along(m))

// Three names, or two and how many more.
function people(names) {
  const [first, second, ...more] = names
  if (more.length > 1) return `${first}, ${second} and ${more.length} others`
  return names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : first
}

// rows: [{ kind, spot, station, lane, tellers }]. course: its glades name the shortcuts. riders: the heat's,
// in the order of the line-up. -> up to MOST of { text, kind, fork, d, spots, tellers }: a fork's index or
// null, the metres to its first spot, the lattice keys and the rider ids. Most tellers first, then nearest.
export function tipLines(rows, { course, riders }) {
  const lines = places(rows).map((spots) => {
    const [{ kind, fork }] = spots
    const d = Math.min(...spots.map((s) => s.station)) * STEP
    const told = new Set(spots.flatMap((s) => s.tellers))
    const tellers = riders.filter((r) => told.has(r.id))
    const what = kind === 'ice' ? 'Ice' : spots.length > 1 ? 'Tree wells' : 'Tree well'
    const where = fork === null ? side(spots) : `in the ${course.glades[fork].name} shortcut`
    const who = people(tellers.map((r) => r.persona?.short ?? r.name))
    return {
      text: `${what} ${where} at ${down(d)}: ${who}`,
      kind,
      fork,
      d,
      spots: spots.map((s) => s.spot),
      tellers: tellers.map((r) => r.id),
    }
  })
  return lines.sort((a, b) => b.tellers.length - a.tellers.length || a.d - b.d).slice(0, MOST)
}
