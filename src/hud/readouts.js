// Racing readouts in the HUD's chip row (#184). Each entry reads the player's race, and the run
// for a heat, and returns { text, tone } to show a chip or null to hide it. Text carries the
// meaning; tone ('', 'good' or 'warn') only styles it.
//
// Seams for verbs that are not on main yet. Each issue adds its entry here, reading its own
// field off the race, and the chip row lays it out with the rest:
// - the chain and its timer (#157) and the Rush letters (#158), Race 2;
// - the tow indicator (#146), the shove cooldown (#147), Race 1.

export const readouts = [
  // Seconds held for misses so far in a heat (#149, ADR 0036's win rule).
  {
    id: 'held',
    read: (r, run) =>
      run?.heat && r.penalties > 0 ? { text: '+' + r.penalties.toFixed(1) + ' s held', tone: 'warn' } : null,
  },
  // Down after a wipeout (#148, rules 2): the seconds left before the rider stands.
  {
    id: 'down',
    read: (r) =>
      r.down
        ? { text: 'Down · ' + Math.max(0, r.down.recovery - r.down.t).toFixed(1) + ' s', tone: 'warn' }
        : null,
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
