// The ice and tree wells that the player skied over in a heat (#456), read once it is over from its tape,
// which has the snow under the skis 60 times a second of race time at any frame rate, and from its events.
// Nothing here runs during a race.
import { skierIndex, snowIndex } from '../replay/frames.js'
import { UNDERFOOT } from '../ski-contact.js'
import { STEP } from '../terrain.js'
import { LANES } from './lanes.js'
import { GLADE_LANES, HAZARD, firstLane, forkLane, forkStation, laneAt, stationAt } from './lattice.js'

const KINDS = Object.keys(UNDERFOOT)
// A patch is found on a grid of cells half a metre wide, each a number: ROW cells in a row, from the left, and
// the rows down the course. A well is small, so its rows are a metre apart. Ice thickens slowly, and with two
// metres the page is done in two thirds of the time.
const LONG = { ice: 2, well: 1 }
const HALF = 0.5
const ROW = 200
const cellAt = (kind, d, x) => Math.round(d / LONG[kind]) * ROW + Math.round(x / HALF) + ROW / 2
const downOf = (kind, cell) => Math.floor(cell / ROW) * LONG[kind]
const acrossOf = (cell) => ((cell % ROW) - ROW / 2) * HALF
const AROUND = [-ROW - 1, -ROW, -ROW + 1, -1, 1, ROW - 1, ROW, ROW + 1]
// What a cell is marked with: nothing yet, too little snow for a patch, or skis on it and no patch yet. From
// FIRST on it is the number of the patch that it lies on.
const [BARE, SKIS, FIRST] = [1, 2, 3]
// How many metres before a fall or a tree strike the tape's last look at the snow may be.
const CLOSE = 5
// How many frames of the tape are read at a time.
const FRAMES = 200

const metres = ({ skier }) => skier[skierIndex.d]
// Whether the skier of a frame is on the snow and up.
const onSnow = ({ phase, air, ramp, down, snow }) => phase === 'ski' && !air && !ramp && !down && !!snow
// The kinds of trouble under the skis at a frame.
const kindsOf = ({ snow }) => KINDS.filter((kind) => snow.values[snowIndex[kind]] > UNDERFOOT[kind])
// Where the skis of a frame are: the line, the cell of that kind and the spot of the lattice.
function footing({ line, skier }, kind) {
  const d = skier[skierIndex.d]
  const x = skier[skierIndex.x]
  const at = { kind, line, cell: cellAt(kind, d, x) }
  return line
    ? { ...at, station: forkStation(line, d), lane: forkLane(line.i, x) }
    : { ...at, station: stationAt(d), lane: laneAt(x) }
}

// Marks the patch of one kind that the skis were on at a cell with its number, and gives its cells: all that
// touch, on snow with enough of it, up to a lane beyond the outermost. marks: those of that kind and line. No
// course has a patch of more than 30 m or a few hundred cells.
function patchAt(course, kind, line, marks, cell, number) {
  const lanes = line ? GLADE_LANES : LANES
  const width = lanes.at(-1) + lanes[1] - lanes[0]
  function snowy(at) {
    const [d, x] = [downOf(kind, at), acrossOf(at)]
    return Math.abs(x) <= width && course.snow.sample(d, x + (line?.offset(d) ?? 0))[kind] > HAZARD[kind]
  }
  marks[cell] = number
  const patch = [cell]
  // The list grows as it is walked.
  for (const here of patch)
    for (const by of AROUND) {
      const next = here + by
      // A cell before the start or after the finish has no mark.
      if (marks[next] !== 0 && marks[next] !== SKIS) continue
      const on = marks[next] === SKIS || snowy(next)
      marks[next] = on ? number : BARE
      if (on) patch.push(next)
    }
  return patch
}

// Which kind of trouble an event of the player's puts down to the snow: a tree that they hit stands in its
// well, and a rider can lose their balance on either. A rival who knocked them down is named as `actor`.
const hitTree = (event) => event.kind === 'tree' || event.cause === 'tree'
function blames(event, kinds) {
  if (hitTree(event)) return kinds.includes('well') ? 'well' : null
  return event.cause === 'balance' && !event.actor ? (kinds[0] ?? null) : null
}

// tape: the heat's ReplayTape. events: the heat's. A generator that yields nothing, after each part of a
// millisecond or less, so that a caller can spread the work. It returns the patches of ice and the tree wells
// that the skis were on, in the order they were met: { kind, fork, spots, patch, trouble }. fork is a shortcut's index or null,
// spots are the lattice's spots that the skis passed, { spot, station, lane }, and patch is the set of the keys
// of all spots that lie on it, which a rival may have named. trouble, where the player hit a tree or lost their
// balance there: { tree, fell, station }.
export function* ridden({ course, frames }, events, player) {
  const steps = []
  for (const [i, frame] of frames.entries()) {
    if (i % FRAMES === 0) yield
    // A tape has thousands of frames and the page is busy with the finish, so most end here.
    const values = frame.snow?.values
    if (!values || !(values[snowIndex.ice] > UNDERFOOT.ice || values[snowIndex.well] > UNDERFOOT.well))
      continue
    if (!onSnow(frame)) continue
    for (const kind of kindsOf(frame)) steps.push(footing(frame, kind))
  }
  // The marks of each kind and line that had skis on it.
  const grounds = new Map()
  const groundOf = ({ kind, line }) => grounds.get(kind + (line?.i ?? ''))
  for (const step of steps) {
    if (!groundOf(step))
      grounds.set(
        step.kind + (step.line?.i ?? ''),
        new Uint16Array(ROW * (Math.ceil(course.length / LONG[step.kind]) + 1)),
      )
    groundOf(step)[step.cell] = SKIS
  }
  const found = []
  const placeAt = (step) => found[groundOf(step)?.[step.cell] - FIRST]

  const spotOf = (station, lane) => `r${course.run}:s${station}:l${lane}`
  // The spots of the lattice on a place.
  function named({ kind, line, cells }, i) {
    const marks = groundOf({ kind, line })
    const rows = new Set(cells.map((cell) => downOf(kind, cell)).filter((d) => d % STEP === 0))
    const on = (d) => (x, lane) =>
      marks[cellAt(kind, d, x)] === FIRST + i ? [spotOf(d / STEP, lane + (line ? firstLane(line.i) : 0))] : []
    return new Set([...rows].flatMap((d) => (line ? GLADE_LANES : LANES).flatMap(on(d))))
  }

  for (const step of steps) {
    if (!placeAt(step)) {
      yield
      const { kind, line, cell } = step
      const cells = patchAt(course, kind, line, groundOf(step), cell, FIRST + found.length)
      found.push({ kind, line, cells, spots: [], trouble: null })
    }
    const { spots } = placeAt(step)
    const { station, lane } = step
    const spot = spotOf(station, lane)
    if (!spots.some((s) => s.spot === spot)) spots.push({ spot, station, lane })
  }
  for (const event of events) {
    if (event.rider !== player || !['tree', 'fall'].includes(event.kind)) continue
    yield
    const last = frames.findLast((f) => metres(f) <= event.d && onSnow(f))
    if (!last || event.d - metres(last) > CLOSE) continue
    const kind = blames(event, kindsOf(last))
    if (!kind) continue
    const at = footing(last, kind)
    const place = placeAt(at)
    // The first fall in a place counts, or else the first tree.
    const fell = event.kind === 'fall'
    if (!place || place.trouble?.fell || (place.trouble && !fell)) continue
    place.trouble = { tree: hitTree(event), fell, station: at.station }
  }
  return found.map((place, i) => ({
    kind: place.kind,
    fork: place.line?.i ?? null,
    spots: place.spots,
    patch: named(place, i),
    trouble: place.trouble,
  }))
}
