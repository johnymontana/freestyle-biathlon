// One circuit event owns its completed heats' witnessed causes. The event
// object survives retries and line-up changes but never a replacement or reload.
import { batches } from './execute.js'
import { cleanPass, crews, defendMate, react, restore } from './statements/feelings.js'
import { resents } from '../rivals/personas.js'

const events = new WeakMap()
const QUIET_HEATS = 5
const crewOf = (p) => p.crew ?? 'solo:' + p.id

// difficulty: the player's, or null for a heat in which nobody starts with a grudge against them.
export function circuitFeelings(event, difficulty = null) {
  const prior = events.get(event)
  const heat = (prior?.heat ?? 0) + 1
  // A rider may go out and come back. Age absent riders' memories too.
  const past = new Map()
  for (const [id, causes] of prior?.past ?? [])
    past.set(
      id,
      causes.filter((e) => heat - e.heat < QUIET_HEATS),
    )
  return {
    seed(persona, riders) {
      const causes = past.get(persona.id) ?? []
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
        // The player has no persona. A grudge from the start has no event behind it, and so no cause.
        const rival = persona.rivals?.includes(id) || (!other && resents(persona, difficulty))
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
      return { crew, heat, team, rivals, causes, fresh: event ? [] : null }
    },
    // Called only on settlement. Quitting and replay never commit.
    finish(minds) {
      if (!event) return
      for (const { id, social } of minds) past.set(id, [...social.causes, ...social.fresh])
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

// The statement with which a rider answers a witnessed event, or undefined when it feels nothing.
export function reaction({ id, social }, e) {
  if (e.kind === 'shove' && social?.team.includes(e.other)) return e.other === id ? react : defendMate
  if (e.kind === 'overtake' && social && e.other === id) return cleanPass
}

// Skip unrelated events. For every relevant one, only its sequence number
// crosses the gateway. The update reads the witness's own Seen node.
export async function reactToSeen(engine, mind, seen, felt) {
  const { social } = mind
  for (const e of seen) {
    const statement = reaction(mind, e)
    if (statement) {
      const rows = await engine.call(mind.handle, statement, { seq: e.seq, heat: social.heat })
      if (!rows) return null
      if (rows.length) social.fresh?.push(rows[0].event)
    }
    felt?.()
  }
  return true
}
