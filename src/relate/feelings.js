// One circuit event owns its completed heats' witnessed causes. The event
// object survives retries and line-up changes but never a replacement or reload.
import { batches } from './execute.js'
import { cleanPass, crews, defendMate, react, restore } from './statements/feelings.js'

const events = new WeakMap()
const QUIET_HEATS = 5
const crewOf = (p) => p.crew ?? 'solo:' + p.id

export function circuitFeelings(event) {
  const prior = events.get(event)
  const heat = (prior?.heat ?? 0) + 1
  // A rider may go out and come back. Age absent riders' memories too.
  const past = new Map()
  const forgotten = new Set()
  let cleared = false
  for (const [id, { causes, tracked }] of prior?.past ?? [])
    past.set(id, { tracked, causes: causes.filter((e) => heat - e.heat < QUIET_HEATS) })
  return {
    seed(persona, riders) {
      const { causes = [], tracked } = past.get(persona.id) ?? {}
      const crew = crewOf(persona)
      const team = [persona.id]
      const rivals = riders.map(({ id, name, persona: other }) => {
        const group = other?.crew ?? crewOf({ id })
        const mate = crew === group
        if (mate) team.push(id)
        const ally =
          persona.allies?.includes(id) ||
          persona.mentors?.includes(id) ||
          other?.mentors?.includes(persona.id)
        const rival = persona.rivals?.includes(id)
        let respect = ally ? 0.68 : mate ? 0.66 : 0.5
        let grudge = rival ? 0.35 : 0
        for (const e of causes)
          if (e.rider === id) {
            const weight = 1 - (heat - e.heat) / QUIET_HEATS
            respect += e.respect * weight
            grudge += e.anger * weight
          }
        return {
          id,
          name,
          crew: group,
          mate,
          respect: Math.min(1, respect),
          grudge: Math.min(1, grudge),
          trust: ally || mate ? 0.8 : rival ? 0.25 : 0.5,
        }
      })
      return { crew, heat, team, rivals, causes, tracked, fresh: event ? [] : null }
    },
    // Forget both the committed heat and the copy held by a pending one.
    // The running riders keep their decisions until the next start.
    forget(id) {
      if (id === null) {
        cleared = true
        past.clear()
        events.delete(event)
      } else {
        forgotten.add(id)
        past.delete(id)
        events.get(event)?.past.delete(id)
      }
    },
    // Called only on settlement. Quitting and replay never commit.
    finish(minds) {
      if (!event || cleared) return
      for (const { id, social } of minds) {
        if (forgotten.has(id)) continue
        // Remember which feelings this event owns even after their causes
        // expire. A rider sitting out must not revive an older saved value.
        const tracked = new Map(social.tracked)
        for (const e of social.fresh)
          tracked.set(e.rider, new Set(tracked.get(e.rider)).add(e.anger ? 'grudge' : 'respect'))
        past.set(id, { tracked, causes: [...social.causes, ...social.fresh] })
      }
      events.set(event, { heat, past })
    },
  }
}

export function crewSteps({ crew, rivals, causes }) {
  return [
    [crews, { crew, rivals: rivals.map(({ id, crew }) => ({ id, crew })) }],
    ...batches(restore, 'events', causes, 16),
  ]
}

// Skip unrelated events. For every relevant one, only its sequence number
// crosses the gateway. The update reads the witness's own Seen node.
export async function reactToSeen(engine, mind, seen) {
  const social = mind.social
  if (!social) return true
  for (const e of seen) {
    let statement
    if (e.kind === 'shove' && social.team.includes(e.other))
      statement = e.other === mind.id ? react : defendMate
    else if (e.kind === 'overtake' && e.other === mind.id) statement = cleanPass
    else continue
    const rows = await engine.call(mind.handle, statement, { seq: e.seq, heat: social.heat })
    if (!rows) return null
    if (rows.length) social.fresh?.push(rows[0].event)
  }
  return true
}
