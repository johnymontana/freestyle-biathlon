// Racing readouts in the HUD's chip row (#184). Each entry reads the player's race, and the run
// for a heat, and returns { text, tone } to show a chip or null to hide it. Text carries the
// meaning; tone ('', 'good' or 'warn') only styles it.
//
// Seams for verbs that are not on main yet. Each issue adds its entry here, reading its own
// field off the race, and the chip row lays it out with the rest:
// - the chain and its timer (#157) and the Rush letters (#158), Race 2;
// - the shove cooldown (#147), Race 1.
// The unsteady, draft and blocked chips (#263) read rules 2 state.

import { wipeout } from '../race.js'

// A rider's name in the heat, for a readout that names who: 'You' never applies here.
const nameOf = (run, id) => run?.heat?.riders.find((r) => r.id === id)?.name ?? null

export const readouts = [
  // Seconds held for misses so far in a heat (#149, ADR 0036's win rule), or added to the finish
  // time in the Individual (#317).
  {
    id: 'held',
    read: (r, run) =>
      run?.heat && r.penalties > 0
        ? { text: '+' + r.penalties.toFixed(1) + (r.timed ? ' s penalty' : ' s held'), tone: 'warn' }
        : null,
  },
  // Down after a wipeout (#148, rules 2): the seconds left before the rider stands.
  {
    id: 'down',
    read: (r) =>
      r.down
        ? { text: 'Down · ' + Math.max(0, r.down.recovery - r.down.t).toFixed(1) + ' s', tone: 'warn' }
        : null,
  },
  // Unsteady (#263, rules 2): balance low enough that a knock puts the rider down.
  {
    id: 'unsteady',
    read: (r) =>
      r.ruleset?.falls && !r.down && r.balance < wipeout.unsteady ? { text: 'Unsteady', tone: 'warn' } : null,
  },
  // In a rider's slipstream (#146, #263): the share of the tow.
  {
    id: 'tow',
    read: (r) =>
      r.ruleset?.slipstream && r.tow >= 0.05
        ? { text: 'Draft ' + Math.round(r.tow * 100) + '%', tone: 'good' }
        : null,
  },
  // Held back behind a rider (#145, #263): who is in the way.
  {
    id: 'blocked',
    read: (r, run) => {
      const name = r.ruleset?.contact && r.heldBy && nameOf(run, r.heldBy)
      return name ? { text: 'Blocked · ' + name, tone: 'warn' } : null
    },
  },
]

// The chips to show, in registry order.
export function chips(r, run, list = readouts) {
  const out = []
  for (const { id, read } of list) {
    const chip = read(r, run)
    if (chip) out.push({ id, ...chip })
  }
  return out
}
