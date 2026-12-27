// The ice and tree wells that the player skied over in a heat (#456), read once it is over from its tape,
// which has the snow under the skis 60 times a second of race time at any frame rate, and from its events.
// Nothing here runs during a race.
import { skierIndex, snowIndex } from '../replay/frames.js'
import { UNDERFOOT } from '../ski-contact.js'
import { STEP } from '../terrain.js'
import { LANES } from './lanes.js'
import { GLADE_LANES, firstLane, forkLane, forkStation, laneAt, stationAt } from './lattice.js'
import { HAZARDS } from './mind.js'

const KINDS = Object.keys(UNDERFOOT)
// How much ice or well a patch has, up to its edge: as much as a rival has to find at a spot to know of it.
export const EDGE = Object.fromEntries(HAZARDS.map(({ kind, min }) => [kind, min]))
// A patch is found on a grid of cells a metre long and half a metre wide, each a number: ROW cells in a row,
// from the left, and the rows down the course.
const HALF = 0.5
const ROW = 200
const cellAt = (d, x) => Math.round(d) * ROW + Math.round(x / HALF) + ROW / 2
const rowOf = (cell) => Math.floor(cell / ROW)
const acrossOf = (cell) => ((cell % ROW) - ROW / 2) * HALF
// How many metres before a fall or a tree strike the tape's last look at the snow may be.
const CLOSE = 5

const metres = ({ skier }) => skier[skierIndex.d]
// Whether the skier of a frame is on the snow and up.
const onSnow = ({ phase, air, ramp, down, snow }) => phase === 'ski' && !air && !ramp && !down && !!snow
// The kinds of trouble under the skis at a frame.
const kindsOf = ({ snow }) => KINDS.filter((kind) => snow.values[snowIndex[kind]] > UNDERFOOT[kind])
// Where the skis of a frame are: the line, the cell and the spot of the lattice.
function footing({ line, skier }) {
  const d = skier[skierIndex.d]
  const x = skier[skierIndex.x]
  return line
    ? { line, cell: cellAt(d, x), station: forkStation(line, d), lane: forkLane(line.i, x) }
    : { line, cell: cellAt(d, x), station: stationAt(d), lane: laneAt(x) }
}

// The patch of one kind that the skis were on at a cell of a line, as its cells: all that touch, on snow with
// enough of it, up to a lane beyond the outermost. under: all the cells of that kind and line that had skis on
// them. No course has a patch of more than 30 m or a few hundred cells.
function patchAt(course, kind, line, cell, under) {
  const lanes = line ? GLADE_LANES : LANES
  const width = lanes.at(-1) + lanes[1] - lanes[0]
  function snowy(at) {
    const [d, x] = [rowOf(at), acrossOf(at)]
    if (d < 0 || d > course.length || Math.abs(x) > width) return false
    return course.snow.sample(d, x + (line?.offset(d) ?? 0))[kind] > EDGE[kind]
  }
  const patch = new Set([cell])
  const passed = new Set()
  // The set grows as it is walked.
  for (const here of patch)
    for (const row of [here - ROW, here, here + ROW])
      for (const next of [row - 1, row, row + 1]) {
        if (patch.has(next) || passed.has(next)) continue
        if (under.has(next) || snowy(next)) patch.add(next)
        else passed.add(next)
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

// tape: the heat's ReplayTape. events: the heat's. -> the patches of ice and the tree wells that the skis were
// on, in the order they were met: { kind, fork, spots, patch, trouble }. fork is a shortcut's index or null,
// spots are the lattice's spots that the skis passed, { spot, station, lane }, and patch is the set of the keys
// of all spots that lie on it, which a rival may have named. trouble, where the player hit a tree or lost their
// balance there: { tree, fell, station }.
export function ridden({ course, frames }, events, player) {
  const steps = []
  for (const frame of frames) {
    // A tape has thousands of frames and the page is busy with the finish, so most end here.
    const values = frame.snow?.values
    if (!values || !(values[snowIndex.ice] > UNDERFOOT.ice || values[snowIndex.well] > UNDERFOOT.well))
      continue
    if (!onSnow(frame)) continue
    const at = footing(frame)
    for (const kind of kindsOf(frame)) steps.push({ kind, ...at })
  }
  const spotOf = (station, lane) => `r${course.run}:s${station}:l${lane}`
  // The spots of the lattice on some cells of a line.
  function named(cells, line) {
    const rows = new Set([...cells].map(rowOf).filter((d) => d % STEP === 0))
    const on = (d) => (x, i) =>
      cells.has(cellAt(d, x)) ? [spotOf(d / STEP, i + (line ? firstLane(line.i) : 0))] : []
    return new Set([...rows].flatMap((d) => (line ? GLADE_LANES : LANES).flatMap(on(d))))
  }

  const found = []
  const holds = ({ kind, line, cells }, step) =>
    kind === step.kind && line === step.line && cells.has(step.cell)
  for (const step of steps) {
    let place = found.find((p) => holds(p, step))
    if (!place) {
      const { kind, line, cell } = step
      const under = new Set(steps.filter((s) => s.kind === kind && s.line === line).map((s) => s.cell))
      place = { kind, line, cells: patchAt(course, kind, line, cell, under), spots: [], trouble: null }
      found.push(place)
    }
    const { station, lane } = step
    const spot = spotOf(station, lane)
    if (!place.spots.some((s) => s.spot === spot)) place.spots.push({ spot, station, lane })
  }
  for (const event of events) {
    if (event.rider !== player || !['tree', 'fall'].includes(event.kind)) continue
    const last = frames.findLast((f) => metres(f) <= event.d && onSnow(f))
    if (!last || event.d - metres(last) > CLOSE) continue
    const at = footing(last)
    const kind = blames(event, kindsOf(last))
    const place = found.find((p) => holds(p, { kind, ...at }))
    // The first fall in a place counts, or else the first tree.
    const fell = event.kind === 'fall'
    if (!place || place.trouble?.fell || (place.trouble && !fell)) continue
    place.trouble = { tree: hitTree(event), fell, station: at.station }
  }
  return found.map(({ kind, line, cells, spots, trouble }) => ({
    kind,
    fork: line?.i ?? null,
    spots,
    patch: named(cells, line),
    trouble,
  }))
}
