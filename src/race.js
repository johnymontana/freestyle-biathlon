import { goatRoutes, ascend } from './outcrops.js'
import {
  stompWindow,
  courseFeatures,
  comboScore,
  acceptTricks,
  moves,
  bindings,
  rampRise,
  flight,
  jumpLanding,
} from './freestyle.js'
import {
  targetSpeed,
  groomed,
  isGroomed,
  surfaceSpeed,
  scrape,
  lineLength,
  branchOf,
  branchLength,
  forkTrigger,
  speedEase,
  slipstream,
  towAccel,
} from './speed.js'
import { clamp } from './geo.js'
import {
  airValue,
  allMoves,
  CHAIN,
  chainFactor,
  GRADES,
  gradeLanding,
  isGrab,
  isSignature,
  moveFactor,
  RUSH,
  RUSH_LETTERS,
  signatureSet,
  WIND,
} from './economy.js'
import { species, crossing, flybys, soar, formPack, packDistance } from './wildlife.js'
import { BREATH, exert, load, rest, swayFactor } from './exertion.js'

const gradeLabel = { stomp: 'Stomped! ', clean: '', sketchy: 'Sketchy · ' }

import { suspension, ride, collide, spring, stepSpring } from './ski-contact.js'
export { species }
export const time = (t) =>
  String(Math.floor(t / 60)).padStart(2, '0') + ':' + (t % 60).toFixed(2).padStart(5, '0')
const held = (keys, ...codes) => codes.some((key) => keys.has(key))
export const targetX = (i) => (i - 2) * 1.72

// Race rules versions (ADR 0036): what each one turns on. Version 1 is today's game and stays
// frozen; version 2 is the Race 1 rule set, which grows while Race 1 lands. Race and Heat read the
// named flags, never the version number.
// falls: wipeouts and balance (#148). overrun: a trick may start that cannot finish before landing,
// and landing inside it is a fall. lanes: start and range lanes (#144, #149). ammo: rounds per
// range; with five, every miss leaves a target standing (#130). penalties: seconds held at the
// range exit per target standing (#149). racingLine: the groomed line and the shorter inside of a
// bend (#150). branches: fork branch types (#151). shoves: a rider may shoulder a neighbour
// (#147). Heat: shotEvents (#149), contact and sharedCrystals (#145), slipstream (#146).
// Version 3 is rules 2 plus trick economy v2 (ADR 0040): holds, held grabs, tweaks and pre-wound
// rotations (#156); chain, the chain between jumps, repeat decay and boost by difficulty (#157);
// rushTier, the Rush window and signature tricks (#158); grades, landing grades that scale boost
// (#160); exertion, how hard a rider skied in sets its sway, and Steady is a held breath (#161).
// It keeps every rules 2 flag, the shove and the slipstream included.
const baseRules = {
  falls: false,
  overrun: false,
  lanes: false,
  ammo: 8,
  penalties: false,
  racingLine: false,
  branches: false,
  shotEvents: false,
  contact: false,
  sharedCrystals: false,
  shoves: false,
  slipstream: false,
  holds: false,
  chain: false,
  rushTier: false,
  grades: false,
  exertion: false,
}
const raceOne = Object.freeze({
  1: Object.freeze(baseRules),
  2: Object.freeze({
    falls: true,
    overrun: true,
    lanes: true,
    ammo: 5,
    penalties: true,
    racingLine: true,
    branches: true,
    shotEvents: true,
    contact: true,
    sharedCrystals: true,
    shoves: true,
    slipstream: true,
  }),
})
export const RULESETS = Object.freeze({
  ...raceOne,
  3: Object.freeze({ ...raceOne[2], holds: true, chain: true, rushTier: true, grades: true, exertion: true }),
})
export const RULES = Object.keys(RULESETS)
export function rulesetOf(rules) {
  if (typeof rules !== 'string' || !Object.hasOwn(RULESETS, rules))
    throw new Error(`unknown race rules ${rules}`)
  return RULESETS[rules]
}

// Wipeouts (#148, rules 2). Start values, tuned with pnpm relate:quality.
// recovery: seconds down before the rider stands; protect: seconds after standing when no new fall
// can start; reset: the earliest a reset (Space) ends recovery, standing at resetSpeed instead of
// standSpeed. A tree strike above treeSpeed (m/s) knocks the rider down. balanceRate restores
// balance per second.
export const wipeout = {
  recovery: 1.6,
  protect: 0.8,
  reset: 0.5,
  standSpeed: 9,
  resetSpeed: 5,
  treeSpeed: 18,
  decay: 1.8,
  balanceRate: 0.25,
  unsteady: 0.35,
}

// Shoves (#147, rules 2). Start values, tuned with pnpm relate:quality. A shove reaches the nearest
// rider up to across metres to one side and less than along metres up or down the course. It is
// refused in the first start seconds of the rider's race and from a range's run-in to its exit,
// and cooldown seconds pass between attempts, hit or miss. A hit costs the victim balance and
// pushes it kick m/s aside, or knocks it down (Race.knockdown); the shover gains boost and loses
// cost m/s.
export const shove = {
  across: 1.2,
  along: 2,
  cooldown: 2,
  start: 5,
  balance: 0.25,
  kick: 2.5,
  boost: 8,
  cost: 0.6,
}
// The codes Race reads for a shove to the left and to the right.
export const shoveKeys = { left: 'Comma', right: 'Period' }

// Seconds held at the range exit for each target left standing (#149, ADR 0036). A start value.
export const missPenalty = 1.5
// The exit hold every rider has, penalty or not.
export const exitHold = 1.65
// Metres before a range where Race steers the rider into its range lane and slows it.
export const rangeRunIn = 28
// The finest step the game takes, 90 a second: the live loop, the field's fast-forward and the
// rival policy's steering all step at it.
export const SUBSTEP = 1 / 90
// The range a rider is at or has just left, from its phase and next range: 0 or 1.
export const rangeIndex = ({ phase, next }) => (phase === 'range' ? next : next - 1)
// How far across a rider can go: the piste, or a fork line.
const halfWidth = (line) => (line ? 5.6 : 10)
// Seconds a fall keeps the rider down: longer in a shortcut's or air branch's deep snow (#151).
export const recoveryFor = (type) => branchOf(type).recovery ?? wipeout.recovery

// A rider's offset across the piste from a race state, live or replayed: x is relative to its
// fork line, if it is on one.
export const lateralOf = ({ x, line, d }) => x + (line?.offset(d) ?? 0)

export class Race {
  // rules: the rules version. penalty: seconds held per missed target when the rules have
  // penalties, 0 for Show Off. penalties: hold misses whatever the rules say; a Quick Run heat
  // under rules 1 sets it (ADR 0036's win rule), a solo race does not.
  // assist: the one-press trick assist (#156, #189): no holds or pre-wind, and a move that cannot
  // finish is refused, so today's inputs give today's scores. signature: the rider's own
  // signature trick (#158, #163), one of riderSignatures.
  constructor(
    course,
    notify = () => {},
    random = Math.random,
    { rules = '1', penalty = missPenalty, penalties = null, assist = false, signature } = {},
  ) {
    this.ruleset = rulesetOf(rules)
    this.assist = assist
    Object.assign(this, {
      course,
      notify,
      rules,
      phase: 'count',
      count: 3,
      d: 0,
      x: 0,
      v: 0,
      speed: 0,
      elapsed: 0,
      score: 0,
      gates: 0,
      streak: 0,
      boost: 35,
      boosting: false,
      tricks: 0,
      air: null,
      lift: 0,

      next: 0,
      hits: 0,
      bulls: 0,
      fired: 0,
      passes: 0,
      bpm: 94,
      warning: '',
      cooldown: 0,
      landing: 0,
      impact: null,
      braking: 0,
      edgeChange: 0,
      bend: 0,
    })
    this.items = courseFeatures(course, random, species)
    this.flybys = flybys(course, random)
    this.climbs = goatRoutes(course, random)
    for (const a of this.items) if (a.species === 'Gray wolf') formPack(a, random)
    this.weight = spring()
    this.stanceSpeed = null
    this.contact = course.snow ? suspension() : null
    this.treeHits = 0
    this.line = null
    this.woods = 0
    this.gems = 0
    this.stomps = 0
    this.bestCombo = 0
    this.rush = 0
    this.launchReady = false
    this.ramp = null
    this.approach = null
    this.grade = course.at(0).grade
    this.tuck = 0
    this.turn = 0
    this.lipTrick = null
    this.boostFlash = 0
    // Every Race carries the rules 2 state; under rules that leave a feature off it stays neutral.
    // A wipeout, the protected window after it and balance from 0 to 1 (#148).
    this.down = null
    this.protect = 0
    this.balance = 1
    this.falls = 0
    this.missPenalty = (penalties ?? this.ruleset.penalties) ? penalty : 0
    // The offset across the piste the rider shoots from (#149), set by the start grid.
    this.rangeLane = 0
    // Pre-wind (#156): 0 to 1 wound up in the crouch, and the side it turns to.
    this.wind = 0
    this.windSide = 1
    // The chain (#157): its level and the seconds left on its timer, for the HUD and announcer.
    // Landings of each move in the run, for repeat decay; counted under every rules version.
    this.chain = { level: 0, timer: 0 }
    this.counts = new Map()
    // The Rush tier (#158): the open window { t, lit } or null, whether a full meter may open it,
    // the rider's four signatures, the steps lit in the run and free boost to the finish.
    this.rushTier = null
    this.rushArmed = true
    this.signatures = signatureSet(signature)
    this.rushSteps = 0
    this.rushFinish = false
    // Range feel (#161): exertion from 0 to 1, seconds into a held breath and how full the lungs are.
    this.exertion = 0
    this.breath = 0
    this.lungs = 1
    this.gasp = 0
    this.spent = false
    // Seconds of penalty at the current range exit and in the whole race.
    this.penalty = 0
    this.penalties = 0
    // The racing line (#150): groomed snow on runs 1 to 7, and the gates that scrape it.
    this.groomed = this.ruleset.racingLine && isGroomed(course)
    this.scrapes = this.groomed
      ? this.items
          .filter((i) => i.kind === 'gate' && !i.line)
          .map((i) => ({ d: i.d, x: i.x, width: i.width }))
      : []
    this.surface = { corduroy: 0, chop: 0, scraped: 0 }
    // In a heat (#145, ADR 0030) a hold may cap how far the rider gets this tick, and contested
    // crystals are only reached, for the heat to award. Alone, a Race collects its own crystals.
    this.hold = null
    this.heldBack = false
    this.contested = false
    this.reached = []
    // Shoves (#147): the side of a shove this tick, for the heat to resolve (-1 left, +1 right, 0
    // none), and the seconds until the next may start.
    this.shoving = 0
    this.shoveWait = 0
    // The slipstream (#146): 0 to 1, set only by a heat. The HUD, audio and tape read it.
    this.tow = 0
  }
  // The branch type of the fork the rider is on (#151), only when the rules have branch types.
  // Every branch rule reads it, so with branches off every fork rides as safe.
  // Whether the one-press assist is in force: only rules with held grabs read it (#156).
  get assisted() {
    return this.assist && this.ruleset.holds
  }
  // Whether this rider's grabs can be held and its rotations pre-wound (#156, ADR 0040).
  get handles() {
    return this.ruleset.holds && !this.assist
  }
  get branchType() {
    return this.ruleset.branches ? this.line?.type : undefined
  }
  // How far across this rider can go on the snow it is on.
  get limit() {
    return halfWidth(this.line)
  }
  // The range the rider is at or has just left: 0 or 1.
  get rangeIndex() {
    return rangeIndex(this)
  }
  // The start grid (#144): the rider's lane, which is also its range lane, and its start delay.
  grid(lane, delay) {
    this.x = this.rangeLane = lane
    this.count += delay
  }
  // A sideways push from another rider (#145; shoves, #147): dv m/s added to the rider's lateral velocity.
  push(dv) {
    this.v += dv
  }
  // Stops the rider moving across towards dir (+1 right, -1 left), as when it meets another rider.
  stopToward(dir) {
    if (dir * this.v > 0) this.v = 0
  }
  // Moves the rider across to x, inside its own bounds (#145).
  moveAcross(x) {
    this.x = clamp(x, -this.limit, this.limit)
  }
  // For the next update only: the rider gets no further than d, behind a rider it cannot pass, and
  // if that stops it, no faster than speed (#145). Gates, crystals and trees past d are not reached.
  holdAt(d, speed) {
    this.hold = { d, speed }
  }
  // The slipstream (#146): the tow eases towards share (0 to 1) over slipstream.ease seconds; with
  // dt Infinity it is share at once.
  draft(share, dt) {
    const rate = dt / slipstream.ease
    this.tow = clamp(share, this.tow - rate, this.tow + rate)
  }
  // Crystals are contested (#145): the rider only reaches them, and the heat awards each to one
  // rider through collectCrystal and marks it taken for the rest.
  contestCrystals() {
    this.contested = true
  }
  collectCrystal(k) {
    const item = this.items[k]
    item.collected = true
    this.gems++
    this.extendChain(CHAIN.gem)
    this.boost = Math.min(100, this.boost + 18)
    this.add(300, 'gem', 'Ice crystal')
  }
  crystalTaken(k) {
    this.items[k].taken = true
  }
  // A knock from another rider costs balance (#145). A downed rider has none to lose.
  jolt(amount) {
    if (!this.down) this.balance = Math.max(0, this.balance - amount)
  }
  // Knocks the rider down (#148): cause is 'tree', 'landing', 'knockdown' or 'balance'.
  // Returns whether the rider will fall. In the air the arc finishes first and the rider goes
  // down on landing. Down costs the boost and the combo in the air, and under rules 3 the chain and the Rush steps.
  fall(cause) {
    if (!this.ruleset.falls || this.phase !== 'ski' || this.down || this.protect > 0) return false
    if (this.air) {
      this.air.wreck ??= cause
      return true
    }
    this.down = { cause, t: 0, recovery: recoveryFor(this.branchType) }
    this.falls++
    this.approach = this.ramp = this.lipTrick = null
    this.launchReady = this.boosting = false
    this.lift = this.boost = this.wind = 0
    this.say('fall', 'Wipeout')
    this.endChain('chain-break')
    this.closeRush('rush-break')
    return true
  }
  // A knockdown from another rider (#147) lands only when the rider is airborne, just landed
  // or unsteady (balance under wipeout.unsteady). Returns whether the rider will fall.
  knockdown() {
    return this.knockable && this.fall('knockdown')
  }
  // Whether a knockdown now would bring the rider down. One already going down on landing is not
  // knocked down again.
  get knockable() {
    return (
      this.ruleset.falls &&
      this.phase === 'ski' &&
      !this.down &&
      this.protect <= 0 &&
      !this.air?.wreck &&
      (!!this.air || this.landing > 0 || this.balance < wipeout.unsteady)
    )
  }
  // Whether a shove may start now (#147): on the snow, standing, past the first shove.start seconds
  // and short of a range's run-in.
  get canShove() {
    return (
      this.ruleset.shoves &&
      this.phase === 'ski' &&
      !this.air &&
      !this.down &&
      this.elapsed >= shove.start &&
      !this.runIn
    )
  }
  // Whether the rider is in a range's run-in, where Race steers it into its range lane.
  get runIn() {
    return this.next < 2 && this.stop - this.d < rangeRunIn
  }
  // The heat found a rider within reach of this rider's shove (#147).
  shoveLanded() {
    this.boost = Math.min(100, this.boost + shove.boost)
    this.speed = Math.max(0, this.speed - shove.cost)
  }
  // Shoved by another rider (#147), towards side (+1 right, -1 left). An airborne, landing or
  // unsteady rider is knocked down; any other loses balance. Either way it is pushed aside.
  // Returns whether the rider will fall.
  shoved(side) {
    const falls = this.knockdown()
    if (!falls) this.jolt(shove.balance)
    this.push(side * shove.kick)
    return falls
  }
  // Speed decays and steering is ignored while down. Standing up takes the full recovery,
  // or a reset (Space) after wipeout.reset at a lower speed.
  updateDown(dt, keys) {
    const w = wipeout
    const d = this.down
    d.t += dt
    this.speed *= Math.exp(-w.decay * dt)
    this.v *= Math.exp(-6 * dt)
    const reset = d.t >= w.reset && keys.has('Space')
    if (d.t < d.recovery && !reset) return
    this.down = null
    this.protect = w.protect
    this.speed = Math.max(this.speed, reset ? w.resetSpeed : w.standSpeed)
    this.balance = Math.max(this.balance, 0.5)
  }
  // Balance and wipeouts for one tick (#148, #151). Returns whether the rider is down, when its
  // keys and steer are ignored.
  updateBalance(dt, keys) {
    this.protect = Math.max(0, this.protect - dt)
    // Off a shortcut's narrow line the rider fights for balance (#151).
    const b = this.line && !this.air && !this.down ? branchOf(this.branchType) : null
    const off = b ? Math.abs(this.x) - b.narrow : 0
    if (off > 0) this.balance = Math.max(0, this.balance - b.drain * off * dt)
    if (this.balance <= 0) this.fall('balance')
    // Back on the line balance returns, even when the fall above was refused (protected).
    if (off <= 0) this.balance = Math.min(1, this.balance + wipeout.balanceRate * dt)
    if (!this.down) return false
    this.updateDown(dt, keys)
    return true
  }
  get airborne() {
    return this.air !== null
  }
  get lateral() {
    return lateralOf(this)
  }
  get stop() {
    return this.course.ranges[this.next] ?? this.course.length
  }
  // What the moves in the air would score if landed now; under rules 3 with economy v2, at the
  // chain level the landing would reach.
  get airScore() {
    const a = this.air
    if (!a) return 0
    if (!this.ruleset.holds)
      return comboScore(
        a.rot.map((m) => m.type),
        a.stomp,
      )
    const chain = this.ruleset.chain
    const level = chain ? Math.min(CHAIN.max, this.chain.level + 1) : 1
    return airValue(a.rot, a.stomp, { counts: this.counts, decay: chain, level }).score
  }
  // Every race event has a kind, which the heat logs, and a sound cue, which the HUD plays.
  // They share a name except where one cue serves several kinds.
  say(kind, msg = '', sound = kind) {
    this.notify(msg, sound, kind)
  }
  add(n, kind, msg, sound = kind) {
    this.score += n
    this.say(kind, msg + (n ? '  +' + n : ''), sound)
  }
  jump(ramp = null) {
    if (this.phase !== 'ski' || this.down) return
    if (this.air) {
      const a = this.air
      if (!a.attempt && a.rot.length) {
        a.attempt = true
        a.stomp = a.duration - a.t <= stompWindow
        this.say(a.stomp ? 'lock' : 'stomp-miss', '', a.stomp ? 'lock' : 'miss')
      }
      return
    }
    if (!ramp && this.approach) {
      this.launchReady = true
      return
    }
    if (this.d + 15 >= this.stop) return
    const g = this.course.glades[this.next]
    const limit = ramp?.limit ?? (this.d < g.enter ? g.enter : this.stop - 4)
    if (limit - this.d < 8) return
    this.air = flight(this.speed, ramp, this.launchReady, this.lift, limit - this.d)
    if (this.contact) {
      const a = this.air
      const c = this.course
      const y = (d) => c.at(d).y + (this.line?.height(d) ?? 0)
      // Keep a parabolic arc in world elevation between measured takeoff
      // and landing sites, including breakovers and concave runouts.
      const { forward, distance: land } = jumpLanding(a, this.d, this.speed, this.grade)
      a.forward = forward
      a.floorStart = y(this.d)
      a.floorEnd = y(land)
      a.distance = land - this.d
      a.origin = this.d
      if (!ramp) a.launch = c.snow.sample(this.d, this.lateral).height - this.contact.sink
    }
    this.air.exitPitch = ramp ? Math.atan((2 * this.lift) / ramp.length - this.grade) : -Math.atan(this.grade)
    if (this.handles && this.wind > 0) Object.assign(this.air, { wind: this.wind, windSide: this.windSide })
    this.wind = 0
    this.approach = null
    this.launchReady = false
    this.ramp = null
    this.say('jump')
    if (this.lipTrick) this.trick(this.lipTrick)
    this.lipTrick = null
  }
  // Starts or queues a move. Under rules 2 an explicit press may start a move that cannot finish
  // before landing (overrun), which ends in a wipeout; a held key never does.
  trick(type, overrun = true) {
    if (!(moves[type] || this.signatureOpen(type)) || this.down || this.air?.wreck) return
    const a = this.air
    if (!a) {
      if (this.approach) this.lipTrick = type
      return
    }
    // Rules 1 refuses a move that cannot finish before landing. Rules 2 lets it start, and
    // landing before it ends is a wipeout.
    // The trick assist refuses it, as rules 1 does.
    const overruns = this.ruleset.overrun && overrun && !this.assisted
    if (!acceptTricks(a, [type], { overrun: overruns, table: allMoves }).length) return
    const last = a.rot.at(-1)
    if (last && last.end > a.t) a.queue.push(type)
    else this.startMove(type)
  }
  startMove(type) {
    const a = this.air
    const m = { type, t: a.t, end: a.t + allMoves[type].duration, side: this.v > 1 ? -1 : 1 }
    if (this.handles) {
      // A grab holds while its key stays down (#156). The first rotation after a pre-wind turns
      // faster, to the wound side.
      if (isGrab(type)) Object.assign(m, { holding: true, hold: 0, tweak: 0, tweakTime: 0 })
      else if (a.wind && !a.wound) {
        a.wound = true
        m.wind = a.wind
        m.side = a.windSide > 0 ? -1 : 1
        m.end = a.t + allMoves[type].duration * (1 - WIND.speed * a.wind)
      }
    }
    a.rot.push(m)
    this.say('trick')
  }
  // A held grab (#156): while its key is down the grab waits at its peak and the hold grows; the
  // boost key held with it tweaks. Letting go plays out the second half of the grab. A release
  // that ends the grab inside the stomp window locks the stomp, as a landing press does.
  holdGrab(a, m, keys, dt) {
    const duration = moves[m.type].duration
    if (keys.has(moves[m.type].key)) {
      m.end = Math.max(m.t + duration, a.t + duration / 2)
      m.hold = m.end - m.t - duration
      const tweaking = m.hold > 0 && held(keys, 'ShiftLeft', 'ShiftRight')
      if (tweaking) m.tweakTime += dt
      // The tweak eases in and out over about a tenth of a second, so the pose never snaps.
      m.tweak = clamp(m.tweak + (tweaking ? dt : -dt) * 10, 0, 1)
      return
    }
    // Let go, the tweak stays and fades with the grab as it plays out.
    m.holding = false
    const left = a.duration - m.end
    if (m.hold > 0 && !a.attempt && !a.queue.length && left >= 0 && left <= stompWindow) {
      a.attempt = a.stomp = true
      this.say('lock', '', 'lock')
    }
  }
  // Score and boost for a landed air under rules 3 (ADR 0040). With the chain the landing raises
  // its level and resets its timer, and each move pays less for every earlier landing of it.
  trickValue(a) {
    if (!this.ruleset.chain) {
      const { score } = airValue(a.rot, a.stomp)
      return { score, boost: a.rot.reduce((sum, m) => sum + 12 * moveFactor(m).boost, 0) }
    }
    const c = this.chain
    c.level = Math.min(CHAIN.max, c.level + 1)
    c.timer = CHAIN.time
    const value = airValue(a.rot, a.stomp, { counts: this.counts, decay: true, level: c.level })
    if (c.level > 1) this.say('chain', 'Chain ×' + chainFactor(c.level))
    return value
  }
  // The next signature trick this rider can throw (#158): its first unlit one while a Rush window
  // is open and the air is a kicker's big enough for it, else null.
  nextSignature() {
    const a = this.air
    if (!this.rushTier || !a?.ramp || a.duration < RUSH.minAir) return null
    return this.signatures.find((s) => !this.signatureTaken(s)) ?? null
  }
  // Whether type is one of this rider's signatures, unlit, and the air allows one now.
  signatureOpen(type) {
    return this.signatures.includes(type) && this.nextSignature() !== null && !this.signatureTaken(type)
  }
  // Lit in this window, or already thrown or queued in this air.
  signatureTaken(type) {
    const a = this.air
    return this.rushTier.lit.includes(type) || a.queue.includes(type) || a.rot.some((m) => m.type === type)
  }
  // A full meter opens the Rush window (#158). It reopens after the meter falls under RUSH.rearm.
  // The window runs on the snow and in the air, not at the range.
  updateRush(dt) {
    if (this.boost < RUSH.rearm) this.rushArmed = true
    if (this.rushFinish) this.rush = Math.max(this.rush, 1)
    if (this.rushTier) {
      this.rushTier.t -= dt
      // A window never closes in the air, so a signature started in it lights its step on landing.
      if (this.rushTier.t <= 0 && !this.air) this.closeRush('rush-close')
    } else if (this.rushArmed && !this.rushFinish && this.boost >= 100 && !this.down) {
      this.rushArmed = false
      this.rushTier = { t: RUSH.window, lit: [] }
      this.say('rush-open', 'Rush window')
    }
  }
  // A landed signature lights the next step and grants free boost; all four grant it to the finish.
  lightStep(type) {
    const tier = this.rushTier
    if (!tier || tier.lit.includes(type)) return
    tier.lit.push(type)
    this.rushSteps++
    this.rush += RUSH.free
    const word = RUSH_LETTERS.slice(0, tier.lit.length).join('')
    if (tier.lit.length < RUSH.steps) return this.say('rush-step', word)
    this.rushFinish = true
    this.rushTier = null
    this.say('rush-complete', 'RUSH! Boost to the finish')
  }
  // kind is 'rush-close' when the window runs out, 'rush-break' on a fall: its steps go with it.
  closeRush(kind) {
    if (!this.rushTier) return
    this.rushTier = null
    this.say(kind)
  }
  // How much the sight sways, as a multiple of a rested rider's unsteadied sway. Rules 1 and 2
  // steady it to 0.13 while Steady is held; with exertion it follows effort and breath (#161).
  get aimSway() {
    if (!this.ruleset.exertion) return this.steady ? 0.13 : 1
    if (this.gasp > 0) return swayFactor(this.exertion, 0, 1) * BREATH.gasp
    return swayFactor(this.exertion, this.steady ? this.breath : 0, this.lungs)
  }
  // At the range exertion recovers. Steady is a held breath: lungs empty while it is held and fill
  // again over BREATH.recover seconds once it is let go (#161).
  // A breath held past its window runs short: Steady ends and the sight sways BREATH.gasp times
  // for BREATH.short seconds. Letting go spends the lungs in proportion to how long they held.
  updateBreath(dt) {
    this.exertion = rest(this.exertion, dt)
    this.gasp = Math.max(0, this.gasp - dt)
    if (this.steady) {
      this.breath += dt
      if (this.breath < BREATH.window * this.lungs) return
      this.steady = false
      this.spent = true
      this.gasp = BREATH.short
    }
    if (this.breath > 0) this.lungs = Math.max(0, this.lungs - this.breath / BREATH.window)
    this.breath = 0
    this.lungs = Math.min(1, this.lungs + dt / BREATH.recover)
  }
  // Gates and crystals keep a running chain alive (#157).
  extendChain(seconds) {
    const c = this.chain
    if (c.level) c.timer = Math.min(CHAIN.time, c.timer + seconds)
  }
  // The chain runs down on the snow only (#157); kind is 'chain-end' or 'chain-break'.
  updateChain(dt) {
    const c = this.chain
    if (!c.level || this.air) return
    c.timer = Math.max(0, c.timer - dt)
    if (!c.timer) this.endChain('chain-end')
  }
  endChain(kind) {
    if (!this.chain.level) return
    this.chain.level = this.chain.timer = 0
    this.say(kind)
  }
  // Pre-wind (#156): a direction key held in the crouch on a kicker winds up the first rotation.
  windUp(dt, dir) {
    if (!this.approach) this.wind = 0
    else if (this.launchReady && Math.abs(dir) > 0.5) {
      this.wind = Math.min(1, this.wind + dt / WIND.time)
      this.windSide = Math.sign(dir)
    }
  }
  updateAir(dt, keys) {
    this.landing = Math.max(0, this.landing - dt * 3.5)
    if (this.impact) {
      this.impact.t += dt
      if (this.impact.t >= 0.64) this.impact = null
    }
    const a = this.air
    if (!a) return
    a.t += dt
    const f = a.t / a.duration
    this.lift = Math.max(0, 4 * f * (1 - f) * a.height + (1 - f) * a.launch)
    const move = a.rot.at(-1)
    if (move?.holding) this.holdGrab(a, move, keys, dt)
    if (!move || a.t >= move.end) {
      if (a.queue.length) this.startMove(a.queue.shift())
      else
        for (const [key, type] of Object.entries(bindings)) {
          if (keys.has(key)) {
            this.trick(type, false)
            break
          }
        }
    }
    if (f < 1) return
    // Velocity normal to the landing, from the derivative of the flight arc.
    const vertical = (4 * a.height + a.launch) / a.duration
    const landingGrade = this.grade + (this.contact?.slope ?? 0)
    const down = this.contact
      ? Math.max(1, vertical + (a.floorStart - a.floorEnd) / a.duration - landingGrade * a.forward)
      : vertical
    // Landing grades compare this speed with a cutoff, so under rules 3 it uses exact arithmetic:
    // Math.hypot may differ in the last bit between engines, sqrt of a sum does not (#160).
    // Rules 1 and 2 keep hypot so their results do not move.
    const slant = this.ruleset.grades
      ? Math.sqrt(1 + landingGrade * landingGrade)
      : Math.hypot(1, landingGrade)
    this.impact = {
      t: Math.max(0, a.t - a.duration),
      speed:
        (down / slant) * (this.contact ? 1 - 0.35 * this.course.snow.sample(this.d, this.lateral).powder : 1),
      side: this.turn,
      stomp: a.stomp,
      tricks: a.rot.length,
    }
    // Stomp, clean or sketchy (#160), for the HUD, the boost and the impact feedback.
    if (this.ruleset.grades) this.impact.grade = gradeLanding(a, this.impact.speed)
    this.landing = 1
    this.air = null
    const wreck = a.wreck ?? (a.rot.at(-1)?.end > a.t + 0.001 ? 'landing' : null)
    if (wreck && this.fall(wreck)) return
    const n = a.rot.length
    if (n) {
      this.tricks += n
      if (a.stomp) this.stomps++
      // Rules 3 pays held, tweaked and wound moves more (ADR 0040); without them it pays as before.
      const value = this.ruleset.holds ? this.trickValue(a) : null
      for (const m of a.rot) this.counts.set(m.type, (this.counts.get(m.type) ?? 0) + 1)
      const graded = GRADES.boost[this.impact.grade] ?? 1
      this.boost = Math.min(100, this.boost + (value?.boost ?? 12 * n) * graded)
      const points =
        value?.score ??
        comboScore(
          a.rot.map((m) => m.type),
          a.stomp,
        )
      this.bestCombo = Math.max(this.bestCombo, points)
      const surge = new Set(a.rot.map((m) => m.type)).size >= 3
      // Never cuts free boost from Rush steps short (#158); under rules 1 and 2 rush never exceeds 3.6.
      if (surge) this.rush = Math.max(this.rush, 3.6)
      this.add(
        points,
        surge ? 'rush' : 'land',
        // Under rules 3 the label follows the grade, so a hard stomp reads sketchy (#160).
        (this.ruleset.grades ? gradeLabel[this.impact.grade] : a.stomp ? 'Stomped! ' : '') +
          (surge ? 'Rush!' : n === 1 ? allMoves[a.rot[0].type].name : n + ' tricks'),
      )
      for (const m of a.rot) if (isSignature(m.type)) this.lightStep(m.type)
    } else if (a.ramp) this.add(100, 'land', 'Clean landing')
    else this.say('land')
  }
  enterRange() {
    this.phase = 'range'
    // No tow at a range (#146).
    this.speed = this.v = this.rush = this.boostFlash = this.tow = 0
    this.air = this.line = null
    // Each rider shoots from its own lane (#149); without lanes that is the centre.
    this.x = this.rangeLane
    this.down = null
    this.protect = 0
    this.boosting = false
    this.targets = [false, false, false, false, false]
    this.impacts = []
    this.lastHit = null
    this.clock = 16
    this.breath = this.gasp = 0
    this.lungs = 1
    this.spent = false
    // Rules 2 has no spare rounds, so every miss leaves a target standing (ADR 0036, #130).
    this.ammo = this.ruleset.ammo
    this.focus = 5
    this.cooldown = 0
    this.steady = false
    this.say('range')
  }
  shoot(i, dx = 0, dy = 0) {
    if (this.phase !== 'range' || this.cooldown > 0) return
    this.cooldown = 0.23
    this.ammo--
    this.fired++
    if (i >= 0 && i < this.targets.length && !this.targets[i]) {
      this.impacts[i] = { dx, dy }
      const bull = Math.hypot(dx, dy) < 0.19
      this.lastHit = { i, bull }
      if (bull) this.bulls++
      this.targets[i] = true
      this.hits++
      this.add(bull ? 600 : 400, 'hit', bull ? 'Bullseye' : 'Hit')
      this.boost = Math.min(100, this.boost + 6)
    } else this.say('miss', 'Miss')
    if (!this.ammo || this.targets.every(Boolean)) this.clearRange()
  }
  clearRange() {
    this.phase = 'leaving'
    this.clock = exitHold
    const n = this.targets.length
    const h = this.targets.filter(Boolean).length
    // Each target still standing holds the rider at the exit (ADR 0036); missPenalty is 0 without
    // penalties.
    this.penalty = (n - h) * this.missPenalty
    this.penalties += this.penalty
    this.clock += this.penalty
    this.add(
      h === n ? 750 : 0,
      h === n ? 'sweep' : 'exit',
      h === n ? 'Clean sweep' : h + ' / ' + n + ' targets',
    )
    this.next++
  }
  update(dt, keys, steer = 0) {
    const { hold } = this
    this.hold = null
    this.heldBack = false
    this.reached = []
    this.shoving = 0
    if (this.phase === 'done') return
    if (this.phase === 'count') {
      this.count -= dt
      if (this.count <= 0) {
        this.phase = 'ski'
        this.speed = 9
        this.say('go', 'Go!')
      }
      return
    }
    if (this.phase === 'leaving') {
      this.clock -= dt
      if (this.clock <= 0) {
        this.phase = 'ski'
        this.speed = 12
        this.penalty = 0
      }
      return
    }
    this.elapsed += dt
    if (this.phase === 'range') {
      this.clock -= dt
      this.cooldown = Math.max(0, this.cooldown - dt)
      const holding = held(keys, 'ShiftLeft', 'ShiftRight')
      // A breath that ran short stays let go until Steady comes up, so a latched toggle can't
      // hold the rider in a gasp (#161).
      if (!holding) this.spent = false
      this.steady = this.focus > 0 && holding && !this.spent
      if (this.steady) this.focus -= dt
      if (this.ruleset.exertion) this.updateBreath(dt)
      this.bpm = Math.max(85, this.bpm - dt * 4)
      if (this.clock <= 0) this.clearRange()
      return
    }
    if (this.ruleset.falls && this.updateBalance(dt, keys)) {
      keys = new Set()
      steer = 0
    }
    // A shove starts here and the heat resolves it after the step (#147, ADR 0030).
    this.shoveWait = Math.max(0, this.shoveWait - dt)
    const side = Number(held(keys, shoveKeys.right)) - Number(held(keys, shoveKeys.left))
    if (side && this.shoveWait <= 0 && this.canShove) {
      this.shoving = side
      this.shoveWait = shove.cooldown
    }
    const keyDir = Number(held(keys, 'ArrowRight', 'KeyD')) - Number(held(keys, 'ArrowLeft', 'KeyA'))
    // In the crouch on a kicker a direction key winds a rotation instead of steering (#156).
    const winding = this.handles && this.approach && this.launchReady && keyDir !== 0
    const dir = (!winding && keyDir) || clamp(steer, -1, 1)
    const brake = held(keys, 'ArrowDown', 'KeyS'),
      tuck = held(keys, 'ArrowUp', 'KeyW')
    const stop = this.stop
    const glade = this.course.glades[this.next]
    this.rush = Math.max(0, this.rush - dt)
    this.updateChain(dt)
    if (this.ruleset.exertion)
      this.exertion = exert(this.exertion, dt, load(this.speed, this.boosting, this.tow))
    if (this.ruleset.rushTier) this.updateRush(dt)
    const free = this.rush > 0
    const boosting =
      !brake && !this.air && !this.down && (free || (this.boost > 0 && held(keys, 'ShiftLeft', 'ShiftRight')))
    if (boosting && !this.boosting) this.say('boost')
    this.boosting = boosting
    for (const bird of this.flybys) soar(bird, this, dt)
    this.boostFlash += (Number(boosting) - this.boostFlash) * dt * 5
    this.boost = Math.max(0, this.boost - (boosting && !free ? 25 : 0) * dt)
    const p = this.course.at(this.d)
    this.grade = this.line ? this.line.grade(this.d) : p.grade
    // Under rules 2 only shortcut and air branches keep the fork bonus (#151).
    const fork = this.line !== null && (!this.ruleset.branches || branchOf(this.branchType).bonus)
    let base = targetSpeed(this.grade, fork, { tuck, boosting })
    let grip = 1
    if (this.groomed && !this.line) {
      const s = groomed(this.course, this.d, this.x)
      // The patch is where riders turn through the gate: along the course and across its width.
      const scraped =
        !this.air &&
        this.scrapes.some((g) => Math.abs(g.d - this.d) < scrape.reach && Math.abs(g.x - this.x) < g.width)
          ? 1
          : 0
      this.surface = { ...s, scraped }
      base += surfaceSpeed(s)
      grip = 1 - (1 - scrape.grip) * scraped
    }
    this.tuck += (Number(tuck || boosting) - this.tuck) * dt * 6
    this.turn += (dir - this.turn) * dt * 6
    this.braking += (Number(brake) - this.braking) * dt * 7
    this.edgeChange += (dir - this.turn - this.edgeChange) * dt * 11
    // Sample the line ahead so the skier also sets an edge in guided bends.
    const ahead = this.course.at(this.d + 8)
    let curve = p.dx * ahead.dz - p.dz * ahead.dx
    if (this.line) {
      const g = this.line
      const sideAt = (d) => g.offset(clamp(d, g.enter, g.exit))
      curve += (sideAt(this.d + 8) - 2 * sideAt(this.d) + sideAt(this.d - 8)) / 8
    }
    this.bend += (clamp(curve * this.speed * 0.19, -0.63, 0.63) - this.bend) * dt * 6
    // A yield or tree strike can take most of the speed off in one tick.
    // Let the stance unwind over the following fraction of a second.
    this.stanceSpeed ??= this.speed
    this.stanceSpeed += (this.speed - this.stanceSpeed) * (1 - Math.exp(-11 * dt))
    // The skier moves across the boots as the old edges release and
    // settles over the new outside ski. Applies on groomed runs too.
    const target = clamp(this.turn + this.bend, -1, 1)
    stepSpring(this.weight, target, 4.1, 0.72, dt)
    const previousX = this.lateral
    if (this.down) {
      // updateDown owns speed and drift while the rider is down; snow contact holds its last state.
    } else if (this.contact) ride(this, dt, dir, brake, tuck)
    else {
      if (!this.air)
        this.speed +=
          ((brake ? 7 : base - Math.abs(this.v) * 0.14) - this.speed) * dt * (brake ? 4 : speedEase)
      const turnSpeed = (this.line ? 9 : 13) * grip
      this.v += (dir * turnSpeed * (this.air ? 0.58 : 1) - this.v) * dt * (this.air ? 4 : 8.5 * grip)
    }
    // A rider in another's wake is towed along (#146): an acceleration on the snow, never a cap.
    if (this.tow > 0 && !this.air && !this.down) this.speed += towAccel(this.tow) * dt
    const { limit } = this
    this.x = clamp(this.x + this.v * dt, -limit, limit)
    if (Math.abs(this.x) > limit - 0.4 && !this.air) this.speed *= 1 - dt * 1.5
    this.bpm += (92 + this.speed * 2.1 + Math.abs(this.v) * 1.8 - this.bpm) * dt * 0.8
    this.updateAir(dt, keys)
    if (!this.air) this.lift = 0
    this.warning = ''
    if (glade.enter > this.d && glade.enter - this.d < 78) {
      this.warning =
        (glade.side === 1 ? 'Forest fork →' : '← Forest fork') +
        ' · ' +
        Math.ceil(glade.enter - this.d) +
        ' m'
    }
    if (stop - this.d < 74) {
      this.warning =
        (this.next === 2 ? 'Finish' : 'Range 0' + (this.next + 1)) + ' · ' + Math.ceil(stop - this.d) + ' m'
      if (this.runIn && !this.air) {
        // Rules 2 steers into the rider's range lane, rules 1 to the centre unless a heat gave
        // the rider a lane.
        if (this.ruleset.lanes || this.rangeLane) this.x += (this.rangeLane - this.x) * dt * 3.6
        else this.x *= 1 - dt * 3.6
        this.speed = Math.min(this.speed, 5 + (stop - this.d) * 0.82)
      }
    }
    for (const climb of this.climbs) {
      ascend(climb, this, dt)
      const dist = climb.d - this.d
      if (!this.warning && !this.line && dist > 5 && dist < 62)
        this.warning = 'Mountain goat ' + (climb.side === 1 ? '→' : '←') + ' · ' + Math.ceil(dist) + ' m'
    }
    this.ramp = null
    this.approach = null
    for (const item of this.items) {
      const ahead = item.d - this.d
      if (
        item.kind === 'jump' &&
        item.line === this.line &&
        !this.air &&
        !this.down &&
        !item.done &&
        ahead >= 0 &&
        ahead <= item.length + Math.max(15, this.speed * 0.91) &&
        Math.abs(item.x - this.x) <= item.width
      ) {
        this.approach = item
        if (ahead <= item.length) {
          this.ramp = item
          this.lift = rampRise(item, this.d, this.x)
        }
        if (keys.has('Space')) this.launchReady = true
      }
      if (item.kind === 'animal' && ahead < 132 && ahead > -20) {
        const yieldNow = crossing(item, this, ahead, dt)
        if (!item.done && !this.line && packDistance(item, 0) < 12 && ahead < 82) {
          const label = item.pack ? 'Wolf pack ×' + item.pack.length : item.species
          this.warning = yieldNow
            ? 'Yielding · ' + label
            : label + ' ' + (item.side === 1 ? '→' : '←') + ' · ' + Math.ceil(ahead) + ' m'
        }
      }
    }
    if (!this.approach) {
      this.launchReady = false
      this.lipTrick = null
    }
    if (this.handles) this.windUp(dt, keyDir)
    const prior = this.d
    const struck = this.treeHits
    const before = this.speed
    let speed = this.air?.forward ?? (this.contact ? this.speed / Math.hypot(1, this.grade) : this.speed)
    // Rules 2: the inside of a bend is shorter than the outside (#150). Off the forest forks only.
    if (this.ruleset.racingLine)
      speed /= this.line ? branchLength(this.branchType) : lineLength(this.course, this.d, this.x)
    // Where the rider would have got with nothing in its way: contested crystals are timed by it.
    const reach = this.d + speed * dt
    this.d = Math.min(stop, reach)
    // A hold binds only on the snow: an airborne rider passes over (ADR 0030).
    if (hold && !this.air && this.d > hold.d) {
      this.d = Math.max(prior, hold.d)
      this.speed = Math.min(this.speed, hold.speed)
      this.heldBack = true
    }
    collide(this, prior, previousX)
    // Rules 2: a strike above treeSpeed is a wipeout; below it the tree still cuts speed to 35%.
    if (this.treeHits > struck && before > wipeout.treeSpeed) this.fall('tree')
    if (this.ramp) this.lift = rampRise(this.ramp, this.d, this.x)
    if (prior < glade.enter && this.d >= glade.enter && this.x * glade.side >= forkTrigger && !this.down) {
      this.line = glade
      this.x -= glade.offset(this.d)
      this.v *= 0.32
      this.woods++
      this.add(400, 'fork', glade.name)
    }
    if (this.line && this.d >= this.line.exit) this.line = null
    if (this.air && this.contact) {
      const a = this.air,
        f = a.t / a.duration
      const ground = this.course.at(this.d).y + (this.line?.height(this.d) ?? 0)
      const surface = this.course.snow.sample(this.d, this.lateral).height
      const progress = a.distance ? (this.d - a.origin) / a.distance : f
      const rise = (a.floorStart + (a.floorEnd - a.floorStart) * progress - ground) * clamp((1 - f) * 6, 0, 1)
      this.lift = Math.max(surface, this.lift + rise + surface * f ** 6)
    }
    for (let k = 0; k < this.items.length; k++) {
      const item = this.items[k]
      if (item.done || this.d < item.d) continue
      item.done = true
      if ((item.line ?? null) !== this.line) continue
      // A rider who is down slides past gates, crystals, jumps and wildlife without scoring.
      if (this.down) continue
      const delta = Math.abs(this.x - item.x)
      if (item.kind === 'gem') {
        // A contested crystal is only reached, at the share of the tick when the rider crossed it.
        if (delta < 2.45 && this.lift < 2.6 && !item.taken) {
          if (this.contested)
            this.reached.push({ k, at: reach > prior ? (item.d - prior) / (reach - prior) : 1 })
          else this.collectCrystal(k)
        }
        continue
      }
      if (item.kind === 'gate') {
        if (delta <= item.width) {
          this.gates++
          this.extendChain(CHAIN.gate)
          this.streak++
          this.boost = Math.min(100, this.boost + 12)
          this.add(100 * Math.min(5, this.streak), 'gate', 'Gate ×' + Math.min(5, this.streak), 'score')
        } else {
          this.streak = 0
          this.say('gate-miss', 'Gate missed', 'miss')
        }
      } else if (item.kind === 'jump') {
        if (delta <= item.width * (item.natural ? 0.91 : 1) && !this.air) {
          this.lift = rampRise(item, this.d, this.x)
          this.jump(item)
        }
      } else if (!item.yielded && packDistance(item, this.x) >= 3.4) {
        this.passes++
        this.add(250, 'pass', 'Clear pass')
      }
    }
    if (this.d >= stop) {
      if (this.next < 2) this.enterRange()
      else {
        this.phase = 'done'
        this.down = null
        this.tow = 0
        this.bonus = Math.max(0, Math.round((this.course.length / 14 + 35 - this.elapsed) * 45))
        this.score += this.bonus
        this.say('finish', 'Finish')
      }
    }
  }
}
