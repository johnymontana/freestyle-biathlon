import { clamp } from '../terrain.js'
import { shove } from '../race.js'
import { slipstream, lineLength, lineSpeed } from '../speed.js'

// The tactical executor of rider policy v2 (#152). A rider's view of the race (viewOf) goes to
// choose, which names a tactic by fixed rules from the persona, the gaps and the boost; the
// tactic, a pure function of the view, gives the inputs that change from the line the rider
// follows. Nothing here draws randomness: the policy passes the roll that decides a mistake.
//
// The inputs a tactic gives, each optional:
// - aim: where to ride across the piste instead of the line: { at } an offset from the centre,
//   or { follow, offset } that offset from the lateral of rider index `follow`, read every tick.
// - tuck, boost, brake: whether to hold each, in place of the policy's own choice.
// - shove: -1 or +1 to shove that way when Race allows it.
// - send: commit to forks and the biggest tricks.
// - forks: false to ride past the forks, shortcuts included.
// - reset: press reset as soon as a wipeout allows.

// Start values, tuned with pnpm relate:quality.
export const TACTICS = {
  // Metres a rider sees along the course for its neighbours.
  sight: 30,
  // A draft rides this far off the hip of the rider ahead: inside the tow, clear of contact.
  hip: 1.1,
  // A slingshot: out of the tow this far beside the rider ahead, from this close, with this much
  // tow and boost.
  pullOut: 1.9,
  slingshotGap: 8,
  slingshotTow: 0.5,
  slingshotBoost: 15,
  // An undercut: the inside of a bend this far across, when the rider ahead is this close, the
  // rider has no usable tow, and one side saves this share of the time where the rider rides.
  inside: 3.5,
  undercutGap: 14,
  undercutTow: 0.2,
  bend: 0.004,
  // A block: the leader covers a rider this close behind.
  blockGap: 12,
  // Send it: this many seconds behind the leader on the last leg.
  sendBehind: 4,
  // Conserve: this many seconds ahead of second.
  conserveLead: 3,
  // Recover below this balance; shove only above shoveBalance.
  recover: 0.45,
  shoveBalance: 0.6,
  // A mistake happens on a roll under mistake × (1 - skill) × this.
  mistake: 0.5,
}
const T = TACTICS

// Index on the line key, so riders on different fork lines never see each other.
const lineKey = (race) => (race.line ? race.line.i : -1)

// What a rider knows of the race when it decides, from the heat: its own state, the nearest
// rider ahead and behind on its snow within T.sight, the riders within shove reach and its
// place and gaps. Gaps in seconds are distances over the rider's own speed. Place and gaps are
// by distance on the course, as a rider sees them, not by net time or the holds still to come.
export function viewOf(rider, heat) {
  const race = rider.race
  const key = lineKey(race)
  let ahead = null
  let behind = null
  const beside = []
  let leader = race.d
  let second = -Infinity
  let place = 1
  // The heat director's intent (#153), with its riders as indices; null without a director.
  const intent = rider.intent ?? null
  let chase = null
  let hold = null
  heat.riders.forEach((o, i) => {
    if (o === rider) return
    const b = o.race
    if (b.d > race.d) place++
    if (b.d > leader) [leader, second] = [b.d, leader]
    else if (b.d > second) second = b.d
    if (b.phase !== 'ski' || lineKey(b) !== key) return
    const along = b.d - race.d
    const across = b.lateral - race.lateral
    const seen = { i, gap: Math.abs(along), across, speed: b.speed, down: !!b.down, air: !!b.air }
    if (along > 0 && along < T.sight && !(ahead && ahead.gap <= along)) ahead = seen
    if (along <= 0 && -along < T.sight && !(behind && behind.gap <= -along)) behind = seen
    if (intent?.chase === o.id && along > 0 && along < T.sight) chase = seen
    if (intent?.hold === o.id && along <= 0 && -along < T.sight) hold = seen
    if (Math.abs(along) < shove.along && across && Math.abs(across) <= shove.across && !b.down && !b.runIn)
      beside.push({ i, side: Math.sign(across), knockable: b.knockable })
  })
  const pace = Math.max(race.speed, 8)
  // The faster side of the piste ahead, +1 right or -1 left, or 0 when neither saves enough over
  // where the rider rides. Time, not length: the inside of a bend is shorter, and on the groomed
  // runs the corduroy is faster and the chop off it slower.
  let inside = 0
  if (!race.line) {
    const at = race.d + 20
    const time = (x) =>
      lineLength(race.course, at, x) / Math.max(1, race.speed + lineSpeed(race.course, at, x))
    const here = time(race.lateral)
    const [left, right] = [time(-T.inside), time(T.inside)]
    if (here - Math.min(left, right) > here * T.bend) inside = right < left ? 1 : -1
  }
  return {
    phase: race.phase,
    d: race.d,
    lateral: race.lateral,
    speed: race.speed,
    boost: race.boost,
    balance: race.balance,
    down: !!race.down,
    air: !!race.air,
    tow: race.tow ?? 0,
    canShove: !!race.canShove && !(race.shoveWait > 0),
    lastLeg: race.next >= race.course.ranges.length,
    place,
    field: heat.riders.length,
    toLeader: (leader - race.d) / pace,
    lead: place === 1 && heat.riders.length > 1 ? (race.d - second) / pace : 0,
    inside,
    ahead,
    behind,
    beside,
    // The heat director's rider to chase and rider to hold off (#153), while in sight on the
    // same snow, and its mode: 'conserve', 'risk' or null.
    chase,
    hold,
    mode: intent?.mode ?? null,
    // Whether the heat's rules give a tow and let riders touch: without them drafting gains
    // nothing and a block only overlaps the rider behind (rules 1, as a heat under ?rules=1 races).
    tows: !!heat.ruleset?.slipstream,
    contact: !!heat.ruleset?.contact,
  }
}

// The tactic each one falls back to when a mistake picks a plausible weaker choice: hang in the
// tow too long, miss the tow, let a chance to shove or block go, ride a plain line when it
// should have committed or saved boost.
export const WEAKER = {
  slingshot: 'draft',
  undercut: 'draft',
  draft: 'settle',
  shove: 'settle',
  block: 'settle',
  send: 'settle',
  conserve: 'settle',
}

// The rider a block covers: the director's rider to hold off, or for the leader the rider behind.
const covers = (v) => v.hold ?? (v.place === 1 ? v.behind : null)

// The tactic named by fixed rules, in priority order.
export function pick(v, p) {
  if (v.down || v.balance < T.recover) return 'recover'
  const { ahead, behind } = v
  if (v.canShove && p.aggression >= 0.5 && v.balance > T.shoveBalance && v.beside.length) return 'shove'
  // A view without the rule flags (a hand-made one) counts as rules 2.
  const clear = ahead && !ahead.down && !ahead.air && v.tows !== false
  if (clear && ahead.gap < T.slingshotGap && v.tow >= T.slingshotTow && v.boost >= T.slingshotBoost)
    return 'slingshot'
  // A rider the director sends after someone in sight (#153) takes the faster side to close.
  const near = ahead && !ahead.down && !ahead.air
  const closing = (near && ahead.gap < T.undercutGap) || (v.chase && !v.chase.down)
  if (closing && v.inside && v.tow < T.undercutTow) return 'undercut'
  if (clear && ahead.gap < slipstream.far + slipstream.fade) return 'draft'
  // The leader blocks the rider behind; a rider the director tells to hold someone off blocks
  // that rider.
  const covered = covers(v)
  if (covered && covered.gap < T.blockGap && p.aggression > 0.4 && v.contact !== false) return 'block'
  if (v.mode === 'risk' || (v.lastLeg && v.toLeader > T.sendBehind)) return 'send'
  if (v.mode === 'conserve' || (v.place === 1 && v.lead > T.conserveLead)) return 'conserve'
  return 'settle'
}

// The tactic for this view: pick's, or on a mistake roll its weaker choice. roll is a draw from
// 0 to 1 the policy makes from the rider's own stream.
export function choose(v, p, roll) {
  const name = pick(v, p)
  return roll < p.mistake * (1 - p.skill) * T.mistake ? (WEAKER[name] ?? name) : name
}

// The inputs of each tactic, from the view.
export const tactics = {
  // Follow the line with the policy's own choices.
  settle: () => ({}),
  // Sit in the wake of the rider ahead and save boost for the slingshot.
  draft: (v) => ({
    aim: { follow: v.ahead.i, offset: (v.ahead.across > 0 ? -1 : 1) * T.hip },
    tuck: true,
    boost: false,
  }),
  // Pull out of the tow on the side with more room and boost past.
  slingshot: (v) => {
    const side = v.ahead.across + v.lateral > 0 ? -1 : 1
    return { aim: { follow: v.ahead.i, offset: side * T.pullOut }, tuck: true, boost: true }
  },
  // Take the faster side ahead: the inside of a bend, or the groomed corridor.
  undercut: (v) => ({ aim: { at: v.inside * T.inside }, tuck: true, boost: v.boost > 30 }),
  // Cover the line of the rider behind, so it gets no tow and no room.
  block: (v) => ({ aim: { follow: (covers(v) ?? v.behind).i, offset: 0 }, tuck: true }),
  // Shoulder the nearest rider in reach, an unsteady one first.
  shove: (v) => {
    const target = v.beside.find((b) => b.knockable) ?? v.beside[0]
    return { shove: target.side }
  },
  // Far behind on the last leg: take the forks and the biggest tricks, and spend the boost.
  send: (v) => ({ send: true, tuck: true, boost: v.boost > 0, brake: false }),
  // Well ahead: keep the boost and ride clean. Told to by the heat director (#153), also leave
  // the shortcuts alone.
  conserve: (v) => ({ tuck: true, boost: false, ...(v.mode === 'conserve' && { forks: false }) }),
  // Down or unsteady: stand up as soon as allowed, and stay off the edges and the boost.
  // reset is held while the tactic lasts; the policy presses it only while the rider is down.
  recover: (v) => ({ reset: true, tuck: false, boost: false, aim: { at: clamp(v.lateral, -4, 4) } }),
}

// Range tactics of rider policy v3 (#324), under the graded range only: how a rider comes into a
// range and what it does on the mat. Like the tactics above they are fixed rules from the persona
// and what the rider sees; the policy passes every roll. Start values, tuned in #328 and #329.
export const RANGE_TACTICS = {
  // Metres before a range inside which a rider eases in or charges.
  approach: 120,
  // Easing in pays when the rider's accuracy beats the mean of the riders near it by this much,
  // or from this grade up.
  edge: 0.05,
  steep: 8,
  // Metres either way along the course within which riders count as near.
  near: 60,
  // A rider at least this aggressive charges; a pass is on with the rider ahead this close.
  charge: 0.65,
  pass: 14,
  // On the mat a rider holds fire at most this many seconds, scaled by its composure, while a strong
  // gust eases, one that lifts the wind this share of the grade's gust above its mean, or while its
  // pulse is above pulse. It waits at a range at all on a roll under patient × its composure: any
  // wind above the mean had nearly every rider wait at every windy range (#328).
  wait: 2.5,
  gust: 0.2,
  patient: 0.45,
  pulse: 150,
  // No rider holds fire once this many seconds into a range: it shoots on.
  late: 14,
}
const RT = RANGE_TACTICS

// What a mistimed range tactic does instead: ease where it should charge and charge where it
// should ease, shoot through where it should wait, load where it should leave.
export const MISTIMED = { ease: 'charge', charge: 'ease', wait: 'shoot', leave: 'load' }

// Whether a roll from 0 to 1 mistimes a range tactic, counted as choose counts a mistake: under
// mistake × (1 - skill) × TACTICS.mistake, so a Relaxed field mistimes more.
export const mistimes = (p, roll) => roll < (p.mistake ?? 0.5) * (1 - p.skill) * T.mistake

// How a rider comes into a range (#324), or null outside the approach. s: { toRange, metres to
// the next range; grade; edge, the rider's accuracy less the mean of the riders near it, or 0 with
// none near; passOn, whether a pass on the rider ahead is on }. roll, from 0 to 1, settles a rider
// with reasons for both, and makes an aggressive rider charge where easing would pay.
export function approachOf(s, p, roll) {
  if (!(s.toRange > 0 && s.toRange <= RT.approach)) return null
  const ease = s.edge >= RT.edge || s.grade >= RT.steep
  const charge = p.aggression >= RT.charge || s.passOn
  if (ease && charge) return roll < p.aggression ? 'charge' : 'ease'
  if (ease) return roll < p.aggression * p.aggression ? 'charge' : 'ease'
  return charge ? 'charge' : null
}

// The inputs of each approach.
export const rangeTactics = {
  // Stop boosting and stand out of the tuck, so the pulse falls before the mat.
  ease: () => ({ tuck: false, boost: false }),
  // Boost to the mat for the lead lane's clear air, pulse or no.
  charge: (v) => ({ tuck: true, boost: v.boost > 0, brake: false }),
}

// The longest a rider of this composure holds fire on one range, in seconds.
export const patience = (p) => RT.wait * (0.4 + 0.6 * (p.composure ?? p.accuracy ?? 0.5))

// Whether a rider with reason to hold fire does so at this range (#328), from a roll from 0 to 1: a
// composed rider waits more often, and most shoot through.
export const chooses = (p, roll) => roll < RT.patient * (p.composure ?? p.accuracy ?? 0.5)

// Whether a rider on the mat holds fire now (#324). s: { wind, the crosswind's strength now, 0 to
// 1; mean, the grade's mean wind; gust, the most its gusts add to it; falling, whether it is easing;
// bpm; waited, seconds already held on this range; t, seconds since the rider reached the mat }.
export function waits(s, p) {
  if (s.waited >= patience(p) || s.t >= RT.late) return false
  return (s.wind > s.mean + RT.gust * (s.gust ?? 0) && s.falling) || s.bpm > RT.pulse
}

// Whether a rider with targets standing and its magazine empty leaves the range rather than load a
// spare by hand (#324). s: { standing, targets still up; spares, left; behind, seconds until the
// nearest rider behind reaches the rider's place, Infinity with none; loading, seconds a spare
// takes to load }. Only with one target standing and the rider behind within the loading time.
export const leaves = (s) => s.standing === 1 && s.spares > 0 && s.behind <= s.loading
