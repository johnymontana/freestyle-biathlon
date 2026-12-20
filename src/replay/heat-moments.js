// Replay moments from a heat's events (#67): every pass the player made or suffered, rivals the
// player brought down, and who brought the player down. The tape reads new heat events as it
// records, so moments are fixed when the race is run and playback never reads the heat. No DOM,
// three or audio.

// Seconds of tape before and after a pass, and around a fall.
export const PASS_LEAD = 3
export const PASS_TAIL = 2
export const FALL_LEAD = 1.2
export const FALL_TAIL = 2.2

// Moment builders by heat event kind. Each takes the event, the player's id and a function that
// names a rider, and returns null for an event that does not involve the player, or
// { type, title, rider, lead, tail }, where rider is the other rider's id. merge: true marks a
// moment the player's own frames already hold (their wipeout), which it renames rather than adds.
const builders = {
  overtake(e, me, name) {
    if (e.rider === me) return pass('Passed ' + name(e.passed), e.passed)
    if (e.passed === me) return pass('Passed by ' + name(e.rider), e.rider)
    return null
  },
  // A balance fall soon after a bump names the other rider as its actor (#148, ADR 0030).
  fall(e, me, name) {
    if (e.actor == null) return null
    if (e.rider === me) return { ...fall('Wipeout · bumped by ' + name(e.actor), e.actor), merge: true }
    if (e.actor === me) return fall(name(e.rider) + ' went down', e.rider)
    return null
  },
  // A shove that brings a rider down (#147), which logs actor and victim. Not on main yet: the
  // shape follows #147's text and should be checked when it lands.
  knockdown(e, me, name) {
    const actor = e.actor ?? e.rider
    const victim = e.victim ?? e.other
    if (victim === me) return { ...fall('Knocked down by ' + name(actor), actor, 'knockdown'), merge: true }
    if (actor === me) return fall('Knocked down ' + name(victim), victim, 'knockdown')
    return null
  },
}
const pass = (title, rider) => ({ type: 'pass', title, rider, lead: PASS_LEAD, tail: PASS_TAIL })
const fall = (title, rider, type = 'fall') => ({ type, title, rider, lead: FALL_LEAD, tail: FALL_TAIL })

// The heat's events as a stream of moments for the player. take() returns the moments of events
// logged since the last call, each with the heat clock time t of its event.
export function heatMoments(heat) {
  const me = heat.player?.id
  const names = new Map(heat.riders.map((r) => [r.id, r.name]))
  const name = (id) => names.get(id) ?? String(id)
  let next = 0
  return {
    get clock() {
      return heat.clock
    },
    take() {
      const out = []
      if (me == null) return out
      for (; next < heat.events.length; next++) {
        const e = heat.events[next]
        const moment = builders[e.kind]?.(e, me, name)
        if (moment) out.push({ ...moment, t: e.t })
      }
      return out
    },
  }
}
