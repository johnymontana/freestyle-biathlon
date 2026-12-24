// Ties between two named riders as plain JavaScript, in place of a graph (#430, work 3): who is tied to
// whom, what a rider could do about it, and a field that binds those rules to a heat's brains
// (src/rivals/minded.js). For headless comparisons only: the game never loads it, and it is no part of
// a mind. A rule draws no random number, so with every arm off a heat races exactly as without it.
import { shove } from '../../src/race.js'
import { towShare } from '../../src/speed.js'
import { hypot } from '../../src/portable-math.js'
import { VIEW } from '../../src/rivals/perceive.js'
import { TACTICS, pick, tactics } from '../../src/rivals/tactics.js'

// Each candidate, on its own switch:
//   truce-shove   shove no crew-mate: another rider in reach instead, or the rule's next choice
//   truce-block   block no crew-mate
//   sham          truce-shove for four pairs of riders who are nothing to each other (SHAM)
//   feud-target   with several riders in reach, shove the one this rider has a feud with
//   feud-pass     pass him close enough to shove
//   feud-aside    a rider who never shoves moves out of his way, so he loses the tow
//   feud-seek     a rider who shoves draws alongside him when the rule has nothing better to do
//   shove-back    a rider who never shoves shoves back the last one who shoved it
//   tow           ride ahead of a crew-mate without boosting, to pull it along
//   player-*      what a rider with a grudge against the player does to them
export const ARMS = [
  'truce-shove',
  'truce-block',
  'sham',
  'player-shove',
  'player-pass',
  'player-seek',
  'player-block',
  'player-wait',
  'feud-target',
  'feud-pass',
  'feud-aside',
  'feud-seek',
  'shove-back',
  'tow',
]

// Start values. Metres and seconds.
export const TIES = {
  // A shove counts this long after it lands: about what a mind takes to see, record, read and act.
  delay: 0.6,
  // No move but a truce this close before a fork, or on one.
  fork: 120,
  // A close pass, inside the reach of a shove and outside contact.
  pass: 1.05,
  // From this near a rider draws alongside another, along and across.
  seek: { along: 6, across: 5 },
  // How long a rider that moved out of a rival's way stays there.
  aside: 3,
  tow: { from: 8, to: 20, done: 6, most: 6, rest: 10, clear: 20, before: 150 },
  block: { from: 2, to: 12, across: 1.2 },
  wait: { from: 12, to: 30, most: 6, rest: 10 },
}

// Pairs of riders who shove and are neither crew-mates nor listed rivals. Fixed before any was raced.
export const SHAM = [
  ['rider-02', 'rider-06'],
  ['rider-07', 'rider-11'],
  ['rider-09', 'rider-10'],
  ['rider-09', 'rider-11'],
]

export const PLAYER = 'you'
export const lineKey = (race) => (race.line ? race.line.i : -1)
export const skis = (race) => race.phase === 'ski' && !race.down

export const mates = (a, b) => a !== b && !!a.persona?.crew && a.persona.crew === b.persona?.crew
// Listed rivals, from either side. Crew-mates never are.
export const rivals = (a, b) =>
  !mates(a, b) && !!(a.persona?.rivals?.includes(b.id) || b.persona?.rivals?.includes(a.id))
export const shams = (a, b) => SHAM.some((pair) => pair.includes(a.id) && pair.includes(b.id) && a !== b)
// The cast's rivals of the player start a heat with a grudge, but not at the easiest difficulty. Rider
// 04 is marked so too and rides only there.
export const grudges = (rider, difficulty) =>
  rider.persona?.stance === 'rival' && (difficulty === 'normal' || difficulty === 'hard')

// Who a shove to `side` would hit from where the riders are now, by the rule of Heat.shoves().
export function inReach(rider, heat, side) {
  const a = rider.race
  let victim = null
  let nearest = Infinity
  for (const other of heat.riders) {
    const b = other.race
    if (other === rider || b.phase !== 'ski' || b.down || b.runIn || lineKey(b) !== lineKey(a)) continue
    const along = b.d - a.d
    const across = side * (b.lateral - a.lateral)
    if (Math.abs(along) >= shove.along || across <= 0 || across > shove.across) continue
    const reach = hypot(along, across)
    if (reach < nearest) [victim, nearest] = [other, reach]
  }
  return victim
}

// Another rider skiing on the same snow, as a view names one, with how far behind it is.
function seen(rider, heat, id) {
  const i = heat.riders.findIndex((r) => r.id === id)
  const a = rider.race
  const b = heat.riders[i]?.race
  if (!b || b === a || !skis(b) || lineKey(b) !== lineKey(a)) return null
  const back = a.d - b.d
  const across = b.lateral - a.lateral
  return { i, gap: Math.abs(back), back, across, speed: b.speed, down: false, air: !!b.air }
}

// What a rider takes up when a pursuit ends between two of its own decisions, so that no brake stays on.
const RELEASE = Object.freeze({ tuck: true, boost: false, brake: false })

const act = (name, view, more = {}) => ({ name, inputs: { ...tactics[name](view), ...more } })

// The ties of one heat. arms: the candidates switched on. on(rider): whether a rider has them, for a split
// field. wide: a feud also takes up a shove on a crew-mate this rider saw. settle: a truce follows the
// line, as today's stand-down does, in place of the rule's next choice.
export function createTies(
  heat,
  { arms = [], difficulty = 'normal', on = () => true, delay = TIES.delay, wide = false, settle = false },
) {
  for (const arm of arms) if (!ARMS.includes(arm)) throw new Error('unknown arm ' + arm)
  const has = new Set(arms)
  // By rider: the shoves it suffered and those it saw on its crew-mates, as { by, t }.
  const wrongs = new Map(heat.riders.map((r) => [r.id, { own: [], crew: [] }]))
  const riders = new Map(heat.riders.map((r) => [r.id, r]))
  // By arm and rider, a move that lasts: { t, id, at, end, rest }.
  const moves = new Map()
  const log = []
  const tows = []
  let next = 0

  // Reads the shoves since the last call. Call it after every update.
  function watch() {
    for (; next < heat.events.length; next++) {
      const e = heat.events[next]
      if (e.kind !== 'shove') continue
      const victim = riders.get(e.victim)
      const wrong = { by: e.actor, t: e.t }
      wrongs.get(e.victim).own.push(wrong)
      for (const r of heat.riders) {
        const away = e.d - r.race.d
        const sees = e.line === lineKey(r.race) && away <= VIEW.ahead && -away <= VIEW.behind
        if (mates(r, victim) && r.id !== e.actor && sees) wrongs.get(r.id).crew.push(wrong)
      }
    }
  }
  const lastOf = (rider, list) =>
    list.findLast((w) => heat.clock - w.t >= delay && !mates(rider, riders.get(w.by)))?.by
  const shover = (rider) => lastOf(rider, wrongs.get(rider.id).own)
  // Who wronged this rider last, or with `wide` failing that a crew-mate it saw shoved.
  const wronged = (rider) => shover(rider) ?? (wide ? lastOf(rider, wrongs.get(rider.id).crew) : undefined)
  const hates = (rider) => riders.has(PLAYER) && grudges(rider, difficulty)
  // Whether `other` is the one this rider goes for: its last shover, else its crew's, else a listed rival.
  function target(rider, other, listed) {
    if (!other || mates(rider, other)) return false
    const by = wronged(rider)
    return by === undefined ? listed(rider, other) : by === other.id
  }

  const beforeFork = (rider, within) => {
    const { d, line } = rider.race
    return !!line || heat.course.glades.some((g) => g.enter > d && g.enter - d <= within)
  }
  const move = (arm, rider) => moves.get(arm + rider.id)
  const begin = (arm, rider, more) => {
    const m = { t: heat.clock, rest: -Infinity, ...more }
    moves.set(arm + rider.id, m)
    return m
  }

  // A shove is about to go to one side: spare whoever `spares` names.
  function truceShove(rider, view, now, spares) {
    const side = now.inputs.shove
    const hit = side && inReach(rider, heat, side)
    if (!hit || !spares(rider, hit)) return null
    const other = inReach(rider, heat, -side)
    if (other && !spares(rider, other)) return { name: 'shove', inputs: { shove: -side } }
    if (settle) return act('settle', view)
    const alone = { ...view, beside: [] }
    return act(pick(alone, rider.persona), alone)
  }
  function truceBlock(rider, view, now) {
    const covered = now.name === 'block' ? heat.riders[now.inputs.aim?.follow] : null
    if (!covered || !mates(rider, covered)) return null
    if (settle) return act('settle', view)
    const alone = { ...view, hold: null, ...(view.place === 1 && { behind: null }) }
    return act(pick(alone, rider.persona), alone)
  }
  // The rule shoves: at the target, if a shove to the other side would hit him.
  function aimShove(rider, now, is) {
    const side = now.name === 'shove' && now.inputs.shove
    if (!side || is(rider, inReach(rider, heat, side))) return null
    return is(rider, inReach(rider, heat, -side)) ? { name: 'shove', inputs: { shove: -side } } : null
  }
  function closePass(rider, view, now, is) {
    if (now.name !== 'slingshot' || !is(rider, heat.riders[view.ahead?.i])) return null
    const { aim } = now.inputs
    return act('slingshot', view, { aim: { ...aim, offset: Math.sign(aim.offset) * TIES.pass } })
  }
  // Ride beside him, as close as a pass, where the rule's own shove has its chance.
  function seek(rider, view, now, is) {
    if (!(rider.persona.aggression >= 0.5) || now.name !== 'settle') return null
    if (!view.canShove || view.balance <= TACTICS.shoveBalance) return null
    for (const other of heat.riders) {
      const he = is(rider, other) && seen(rider, heat, other.id)
      if (!he || he.air || he.gap > TIES.seek.along || Math.abs(he.across) > TIES.seek.across) continue
      const offset = he.across > 0 ? -TIES.pass : TIES.pass
      return { name: 'settle', inputs: { aim: { follow: he.i, offset } } }
    }
    return null
  }
  function aside(rider, view, now) {
    if (!(rider.persona.aggression < 0.5) || now.name !== 'settle') return null
    const last = move('aside', rider)
    if (last && heat.clock - last.t < TIES.aside) {
      const he = seen(rider, heat, last.id)
      if (he && he.back > 0 && he.back < 20) return { name: 'settle', inputs: { aim: { at: last.at } } }
    }
    for (const other of heat.riders) {
      const he = target(rider, other, rivals) && seen(rider, heat, other.id)
      if (!he || he.air || he.back < 2 || he.back > 16 || !towShare(he.back, he.across)) continue
      const { at } = begin('aside', rider, {
        id: other.id,
        at: view.lateral + (view.lateral > 0 ? -1 : 1) * TACTICS.pullOut,
      })
      return { name: 'settle', inputs: { aim: { at } } }
    }
    return null
  }
  function shoveBack(rider, view, now) {
    const by = wronged(rider)
    if (!(rider.persona.aggression < 0.5) || by === undefined || now.name === 'shove') return null
    if (!view.canShove || view.balance <= TACTICS.shoveBalance) return null
    const side = [1, -1].find((s) => inReach(rider, heat, s)?.id === by)
    return side ? { name: 'shove', inputs: { shove: side } } : null
  }
  function tow(rider, view, now) {
    const T = TIES.tow
    const last = move('tow', rider)
    const { behind } = view
    const mate = behind && heat.riders[behind.i]
    const free = !['shove', 'send', 'undercut'].includes(now.name)
    const near = (d) => d > view.d && d - view.d <= T.before
    const clear =
      free &&
      mate &&
      mates(rider, mate) &&
      !behind.down &&
      !(view.ahead && view.ahead.gap < T.clear) &&
      !wrongs.get(rider.id).own.some((w) => w.by === mate.id) &&
      !beforeFork(rider, T.before) &&
      !heat.course.ranges.some(near)
    const stop = (why) => {
      last.end = heat.clock
      tows.push({ rider: rider.id, mate: last.id, t: last.t, s: heat.clock - last.t, why })
      return null
    }
    if (last && last.end === undefined) {
      if (clear && mate.id === last.id && behind.gap <= T.done) return stop('came')
      if (heat.clock - last.t >= T.most) return stop('time')
      if (!clear || mate.id !== last.id || behind.gap > T.to) return stop('lost')
    } else {
      if (!clear || behind.gap < T.from || behind.gap > T.to) return null
      if (last && heat.clock - last.end < T.rest) return null
      begin('tow', rider, { id: mate.id })
    }
    return act('block', { ...view, hold: behind }, { boost: false })
  }
  function blockPlayer(rider, view, now) {
    const you = now.name === 'settle' && seen(rider, heat, PLAYER)
    const B = TIES.block
    if (!you || you.back < B.from || you.back > B.to || Math.abs(you.across) > B.across) return null
    return act('block', { ...view, hold: you })
  }
  function waitForPlayer(rider, view, now) {
    const W = TIES.wait
    const you = ['settle', 'conserve'].includes(now.name) ? seen(rider, heat, PLAYER) : null
    const last = move('wait', rider)
    const waiting = last && last.end === undefined
    const between =
      you && view.behind && view.behind.i !== you.i && view.behind.gap < you.back && view.behind.gap > 0
    const good = you && !between && you.back >= TIES.block.from && you.back <= W.to
    if (waiting) {
      if (!good || heat.clock - last.t >= W.most) {
        last.end = heat.clock
        return null
      }
    } else {
      if (!good || you.back < W.from || (last && heat.clock - last.end < W.rest)) return null
      begin('wait', rider)
    }
    if (you.back > W.from) return { name: now.name, inputs: { ...now.inputs, boost: false } }
    return act('block', { ...view, hold: you })
  }

  // What the ties make of the tactic a rider is about to take up: { arm, name, inputs }, or null to
  // leave it. own: the mind chose it, and only a truce overrides that.
  function decide(rider, view, now, own = false) {
    if (!rider.persona || !on(rider)) return null
    if (['recover', 'ease', 'charge'].includes(now.name) || view.down || view.air) return null
    const truce = (it) => {
      for (const arm of ['truce-shove', 'sham', 'truce-block'])
        if (has.has(arm)) {
          const to =
            arm === 'truce-block'
              ? truceBlock(rider, view, it)
              : truceShove(rider, view, it, arm === 'sham' ? shams : mates)
          if (to) return { arm, ...to }
        }
      return null
    }
    const spared = truce(now)
    if (spared) {
      // Sparing a mate the shove can leave a block on one. The next choice after that must not be the shove.
      const alone = { ...view, beside: [] }
      const again = has.has('truce-block') && spared.arm !== 'truce-block' && truceBlock(rider, alone, spared)
      return again ? { ...again, arm: spared.arm } : spared
    }
    if (own) return null
    // A move that lasts sees every decision, so that it can end.
    const lasting = has.has('tow') && tow(rider, view, now)
    if (beforeFork(rider, TIES.fork)) return null
    const you = (r, o) => o?.id === PLAYER || rivals(r, o)
    const foe = (r, o) => target(r, o, rivals)
    const him = (r, o) => o?.id === PLAYER && target(r, o, you)
    const rules = [
      ['feud-target', () => aimShove(rider, now, foe)],
      ['feud-pass', () => closePass(rider, view, now, foe)],
      ['feud-aside', () => aside(rider, view, now)],
      ['feud-seek', () => seek(rider, view, now, foe)],
      ['shove-back', () => shoveBack(rider, view, now)],
    ]
    if (hates(rider))
      rules.push(
        ['player-shove', () => aimShove(rider, now, him)],
        ['player-pass', () => closePass(rider, view, now, him)],
        ['player-seek', () => seek(rider, view, now, him)],
        ['player-block', () => blockPlayer(rider, view, now)],
        ['player-wait', () => waitForPlayer(rider, view, now)],
      )
    for (const [arm, rule] of rules) {
      const it = has.has(arm) && rule()
      if (it) return { arm, ...it }
    }
    return lasting ? { arm: 'tow', ...lasting } : null
  }

  return {
    watch,
    decide(rider, view, now, own) {
      watch()
      const it = decide(rider, view, now, own)
      if (it)
        log.push({
          arm: it.arm,
          rider: rider.id,
          tick: heat.ticks,
          t: heat.clock,
          from: now.name,
          to: it.name,
        })
      return it
    },
    shover,
    // Whether `other` is the rider this one has a feud with, for measures.
    feud: (rider, other) => !!rider.persona && target(rider, other, rivals),
    // Every choice changed, and every tow that ended, for counting how often a rule could act.
    log,
    tows,
  }
}

// The field that gives each brain its ties. mind: the field already bound, whose answer is asked first,
// always, and kept unless a tie changes it. heard(rider, view, now) gets what each rider takes up. hunts: the
// pursuits of ./stand-in-pursuit.mjs, which come before both and steer on every tick while one runs.
export function tieField(heat, ties, { mind = null, heard = () => {}, hunts = null } = {}) {
  // Whether each rider's mind had an intent fall due on this tick.
  const fell = new Map()
  const nowOf = (view, choice, own) => {
    const range = choice === 'ease' || choice === 'charge'
    const name = own?.name ?? choice
    return own ?? { name, inputs: range ? {} : tactics[name](view) }
  }
  function tied(rider, view, choice, own) {
    if (own === null && choice === undefined) return null
    const range = choice === 'ease' || choice === 'charge'
    const now = nowOf(view, choice, own)
    const left = range || (own && own.name !== 'shove' && own.name !== 'block')
    const it = left ? null : ties.decide(rider, view, now, !!own)
    heard(rider, view, range ? { name: choice, inputs: {} } : (it ?? now), now)
    return it ? { name: it.name, inputs: it.inputs } : own
  }
  return {
    due(rider, h) {
      const own = mind?.due(rider, h) ?? false
      if (!hunts) return own
      fell.set(rider.id, own)
      return own || hunts.active(rider)
    },
    lane: (rider, h) => mind?.lane(rider, h) ?? null,
    holds: (rider, h) => mind?.holds?.(rider, h) ?? null,
    inputs(rider, view, h, choice) {
      // Between decisions a pursuit asks on every tick, and the mind only when it has something to say.
      const ask = !hunts || choice !== undefined || fell.get(rider.id)
      const own = (ask && mind?.inputs(rider, view, h, choice)) || null
      const it = hunts?.decide(rider, view, choice, own)
      if (!it) return tied(rider, view, choice, own)
      if (it.release) {
        const then = tied(rider, view, choice, own)
        return { name: then?.name ?? 'settle', inputs: { ...RELEASE, ...then?.inputs } }
      }
      if (choice !== undefined) heard(rider, view, it, nowOf(view, choice, own))
      return it
    },
  }
}

// Binds the field to every brain of a heat.
export function bindTies(brains, field) {
  for (const b of brains.values()) b.field = field
}
