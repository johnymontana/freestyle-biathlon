// Shove and knockdown notices (#147, rules 2), joined to the wipeout they cause. A knockdown on
// the snow brings its fall in the same tick; one in the air brings it on landing, up to an arc
// later. No DOM: main.js shows the text.

// The longest arc a knocked-down rider can still be in the air for, in seconds.
export const KNOCK_WINDOW = 4

// What the notice says for kind at clock. knock is the last shove or knockdown notice,
// { clock, msg, victim }, and the result carries the next one: a shove or knockdown sets it, and
// a fall that joins one clears it. A fall joins a shove or knockdown in the same tick, or a
// knockdown of the player within KNOCK_WINDOW.
export function knockNotice(knock, kind, msg, clock, victim = false) {
  if (kind === 'shove' || kind === 'knockdown') return { msg, knock: { clock, msg, victim } }
  if (kind !== 'fall' || !knock) return { msg, knock }
  const late = clock - knock.clock
  if (late === 0 || (knock.victim && late >= 0 && late < KNOCK_WINDOW))
    return { msg: knock.msg + ' · ' + msg, knock: null }
  return { msg, knock }
}
