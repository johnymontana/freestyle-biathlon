// #61. One in-memory store per learning session. Only the section type,
// observation count, left count and mean speed cross the gateway.
import { rangeRunIn } from '../race.js'
import { isOpen, openSeeded, writeSteps } from './seed.js'
import { copyTendency, recordTendency, tendencies } from './statements/shadow.js'

const sessions = new WeakMap()
const proven = { minimum: 3 }
const forkType = (fork) => (fork.side < 0 ? 'forkLeft' : 'forkRight')

// A turn consults only the private copy taken at the start of this heat.
export function favouredSide(mind, fork) {
  const habit = fork && mind?.tendencies?.get(forkType(fork))
  return habit ? Math.sign(habit.n - 2 * habit.left) : 0
}

// Fixed exits, in course order. At the range the player's choices end
// where Race takes over steering and braking for the assigned lane.
function exits(lattice) {
  const marks = []
  for (const fork of lattice.glades) {
    marks.push({ d: fork.enter, choice: fork }, { d: fork.exit, section: forkType(fork) })
  }
  for (const f of lattice.features)
    if (f.kind === 'jump') marks.push({ d: f.d, section: 'kicker', line: f.line })
  for (const d of lattice.meta.ranges) marks.push({ d: d - rangeRunIn, section: 'rangeApproach' })
  return marks.sort((a, b) => a.d - b.d)
}

export async function playerShadow(engine, learning, heat, lattice) {
  // Headless heats can have a scripted player in the human's place.
  if (!engine || !learning) return null
  const player = heat.player ?? heat.riders.find((r) => r.id === 'you')
  if (!player) return null
  let session = sessions.get(learning)
  if (!session) {
    session = { engine, ready: openSeeded(engine, [[tendencies, proven]]), pending: Promise.resolve() }
    sessions.set(learning, session)
  }
  const handle = await session.ready
  await session.pending
  if (!handle || session.closed) return null
  const known = await engine.call(handle, tendencies, proven)
  if (!known) return null
  const race = player.race
  const marks = exits(lattice)
  let next = 0
  let previous = race.d
  let forkLeft
  let steep = false
  let moguls = false

  return {
    handle,
    async share(mind, persona) {
      if (!(persona.skill > 0.75) || !known.length || !isOpen(mind) || session.closed) return
      const steps = known.map((row) => [copyTendency, row])
      if (!(await writeSteps(engine, mind.handle, steps))) return
      const rows = await engine.call(mind.handle, tendencies, proven)
      if (rows) mind.tendencies = new Map(rows.map((row) => [row.section, row]))
    },
    // No call into Relate while staying in a section. Queue only completed
    // observations, copying numbers now so later frames cannot change them.
    frame() {
      const { d } = race
      if (session.closed || d <= previous) return
      const from = previous
      previous = d
      // Enter and leave at different thresholds so a ripple in a long
      // patch doesn't count as another section. A stop ends any open patch.
      const skiing = race.phase === 'ski'
      const bumps = skiing && race.contact?.moguls > (moguls ? 0.35 : 0.55)
      const slope = skiing && race.grade > (steep ? 0.3 : 0.4)
      const leftBumps = moguls && !bumps
      const leftSlope = steep && !slope
      moguls = bumps
      steep = slope
      if (!leftBumps && !leftSlope && (next === marks.length || marks[next].d > d)) return
      const { speed, lateral } = race
      const steps = []
      const record = (section, left = Number(lateral < 0)) =>
        steps.push([recordTendency, { section, left, speed }])
      while (next < marks.length && marks[next].d <= d) {
        const mark = marks[next++]
        if (mark.d <= from) continue
        if (mark.choice) {
          // Remember the side at the split. The lines converge again by
          // the exit, so the player's offset there cannot tell us the choice.
          forkLeft = Number(lateral < 0)
        } else if (mark.section === 'kicker') {
          if ((race.line?.i ?? -1) === mark.line) record(mark.section)
        } else if (mark.section === 'rangeApproach') record(mark.section)
        else if (forkLeft != null) {
          record(mark.section, forkLeft)
          forkLeft = null
        }
      }
      if (leftBumps) record('moguls')
      if (leftSlope) record('steep')
      if (steps.length)
        session.pending = session.pending
          .then(() => writeSteps(engine, handle, steps))
          .catch((error) => console.warn('Player tendency skipped', error))
    },
    settle: () => session.pending,
  }
}

// Forgetting the session also invalidates observers left in an old field.
export async function closeShadow(learning) {
  const session = sessions.get(learning)
  if (!session) return
  sessions.delete(learning)
  session.closed = true
  const handle = await session.ready
  await session.pending
  if (handle) await session.engine.free(handle)
}
