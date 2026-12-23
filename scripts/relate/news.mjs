// News of struck trees, told from rider to rider (#430, work 4): who tells whom, how long it takes, and
// what came of it. Plain JavaScript over the stand-in's store of trunks (./stand-in.mjs), for headless
// comparisons only. It is a list of rows carried between riders and no graph, so what it shows is what
// telling is worth.
//   node scripts/relate/compare.mjs --ablate news-sight,news-mixed,news-mixed-pass-shuffled ...
// A rider that learns of a trunk by itself, as the mind does today, tells of it once. The clock starts and
// the places are taken on the tick its turn began. The news can be used `delay` ticks later, and never
// before that turn's record is written. A listener has it on its first turn from then on.
import { randomFrom } from '../../src/botany.js'
import { circuitFeelings } from '../../src/relate/feelings.js'
import { courseLattice } from '../../src/relate/lattice.js'
import { LAG } from '../../src/relate/minds.js'
import { mindSeed } from '../../src/relate/seed.js'
import { HOLDS, heldSteer } from '../../src/rivals/holds.js'
import { formed } from '../../src/rivals/policy.js'
import { inForce } from './mind-measures.mjs'
import { gridHalves, passObserver, splitHeat } from './split-field.mjs'
import { strikeOf, trunkMemory } from './stand-in.mjs'

// The two feelings the game's countdown sorts listeners by (src/relate/gossip.js).
export const FRIEND = 0.65
export const GRUDGE = 0.35
// Seconds to a trunk within which news-soon tells, and the least speed it reckons with.
const SOON = 8
const SLOWEST = 8

// Who is told. Each gets what the teller feels for the listener as the heat starts { respect, grudge, mate },
// the places of the two { d, speed } on the tick the teller's turn began, and the trunk's distance.
const resents = (feels) => feels.grudge >= GRUDGE
const friend = (feels) => feels.respect >= FRIEND && !resents(feels)
const near = (metres) => (feels, from, to) => Math.abs(to.d - from.d) <= metres
export const AUDIENCES = {
  all: () => true,
  crew: (feels) => feels.mate && !resents(feels),
  friends: friend,
  near80: near(80),
  near200: near(200),
  soon: (feels, from, to, d) => (d - to.d) / Math.max(to.speed, SLOWEST) <= SOON,
  open: (feels) => !resents(feels),
  mixed: (feels, from, to) => friend(feels) || (!resents(feels) && near(80)(feels, from, to)),
}
const FEELING = ['crew', 'friends', 'open', 'mixed']

// The arms of the table, each with how many times a piece of news is told on: 1 is first-hand news only.
// news-sight tells nobody and is what the others are held against. news-now is the stand-in's level heard:
// everyone knows of a strike at once.
export const RULES = {
  'news-sight': { tells: null },
  'news-now': { tells: 'now' },
  'news-all': { tells: 'all', hops: 1 },
  'news-crew': { tells: 'crew', hops: 1 },
  'news-friends': { tells: 'friends', hops: 1 },
  'news-friends-pass': { tells: 'friends', hops: 2 },
  'news-friends-chain': { tells: 'friends', hops: 7 },
  'news-near80': { tells: 'near80', hops: 1 },
  'news-near80-pass': { tells: 'near80', hops: 2 },
  'news-near200': { tells: 'near200', hops: 1 },
  'news-soon': { tells: 'soon', hops: 1 },
  'news-open': { tells: 'open', hops: 1 },
  'news-open-pass': { tells: 'open', hops: 2 },
  'news-mixed': { tells: 'mixed', hops: 1 },
  'news-mixed-pass': { tells: 'mixed', hops: 2 },
  'news-mixed-chain': { tells: 'mixed', hops: 7 },
}

// A rule by its arm's name, with any endings in this order, or null:
//   -shuffled  the same web of feelings with the riders' names permuted
//   -again     the teller also tells riders who come to qualify on its later turns
//   -d42       that many ticks a hop in place of LAG
//   -deaf0     the second half of the start grid hears nothing, though it tells. -deaf1: the first half
export function ruleOf(name) {
  const [, base, shuffled, again, , delay, , deaf] =
    /^(news-.+?)(-shuffled)?(-again)?(-d(\d+))?(-deaf([01]))?$/.exec(name) ?? []
  if (!Object.hasOwn(RULES, base ?? '')) return null
  const rule = { name, ...RULES[base], delay: LAG, again: !!again, shuffled: !!shuffled, deaf: null }
  if (name === base) return rule
  if (!rule.hops || (shuffled && !FEELING.includes(rule.tells))) return null
  if (delay !== undefined) rule.delay = Number(delay)
  if (deaf !== undefined) rule.deaf = Number(deaf)
  return rule
}

// The arms compare.mjs is asked for by name (./comparison-plan.mjs). They change the mind the game
// races in its trunks alone, so the candidate has none of them.
export function newsArms(ablate = '', candidate = 'off') {
  const rules = ablate.split(',').map(ruleOf).filter(Boolean)
  if (rules.length && candidate === 'on') throw new Error('--ablate news-... requires --candidate off')
  return Object.fromEntries(
    rules.map((rule) => [rule.name, { trunks: (heat, brains) => newsSource(heat, rule, brains) }]),
  )
}

// What each rider feels for each other as the heat starts, as openMinds seeds it: (from, to) => feelings.
export function feelingsOf(heat, shuffled = false) {
  const circuit = circuitFeelings(null)
  const web = new Map()
  for (const r of heat.riders) {
    const others = heat.riders.filter((o) => o !== r)
    const { rivals } = circuit.seed({ ...r.persona, id: r.id, name: r.name }, others)
    for (const { id, respect, grudge, mate } of rivals) web.set(r.id + '>' + id, { respect, grudge, mate })
  }
  const ids = heat.riders.map((r) => r.id)
  const as = [...ids]
  if (shuffled) {
    // Its own generator, so the heat's draws stay as they are.
    const random = randomFrom(mindSeed(heat.seed, 'news'))
    for (let i = as.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[as[i], as[j]] = [as[j], as[i]]
    }
  }
  const name = new Map(ids.map((id, i) => [id, as[i]]))
  return (from, to) => web.get(name.get(from) + '>' + name.get(to))
}

const top = (costs, key, n) => (costs.most[key] = Math.max(costs.most[key], n))

// Carries the news of one heat between the riders' rows, for trunkMemory's `news`. costs is filled in:
//   turns      turns that published        rows       trunks published, a teller's each time
//   links      from a trunk to a listener  delivered  links whose listener had a turn to read them
//   wasted     deliveries of a trunk the listener knew by itself or had been told of
//   chains     by length, the deliveries that were not wasted
//   most       the most rows, links and deliveries in one turn
//   lateStarts, lateRecords  turns whose rows were read, or record written, after the tick they began on
export function courier(heat, { tells, hops, delay, again, deaf, shuffled }, costs) {
  const audience = AUDIENCES[tells]
  const feels = feelingsOf(heat, shuffled)
  const silent = new Set(deaf === null ? [] : gridHalves(heat.riders)[1 - deaf])
  const began = new WeakMap()
  return ({ of, about, learn }) => {
    const own = (row) => row.source !== 'told'
    const better = (a, b) =>
      a.usable - b.usable || a.chain.length - b.chain.length || (a.by < b.by ? -1 : a.by > b.by ? 1 : 0)

    // A turn begins: whatever was sent and can be used by now is the rider's.
    function rows(rider, at, witnessed) {
      const places = new Map(
        heat.riders.map((r) => [
          r.id,
          { d: r.race.d, speed: r.race.speed ?? 0, done: r.finishedAt != null || r.race.phase === 'done' },
        ]),
      )
      began.set(witnessed, { tick: heat.ticks, places })
      if (rider.race.d !== at.d || heat.events.length !== witnessed.to) costs.lateStarts++
      let read = 0
      for (const row of of(rider)) {
        const it = about.get(row)
        const arrived = (it.mail ?? []).filter((m) => m.usable <= heat.ticks)
        if (!arrived.length) continue
        it.mail = it.mail.filter((m) => !arrived.includes(m))
        read += arrived.length
        if (own(row) || it.news) {
          costs.wasted += arrived.length
          continue
        }
        const [best] = arrived.sort(better)
        costs.wasted += arrived.length - 1
        const length = best.chain.length - 1
        costs.chains[length] = (costs.chains[length] ?? 0) + 1
        it.news = { ...best, had: heat.ticks }
        Object.assign(row, { d: best.d, x: best.x, rider: best.who, t: best.t })
      }
      costs.delivered += read
      top(costs, 'delivered', read)
    }

    // The turn's record is written: it tells of what it learned, and passes on what it was told.
    function observe(rider, witnessed) {
      const start = began.get(witnessed)
      if (heat.ticks !== start.tick) costs.lateRecords++
      let published = 0
      let linked = 0
      for (const row of [...of(rider)]) {
        const it = about.get(row)
        const chain = own(row) ? [rider.id] : it.news?.chain
        // A chain names its teller first and the rider that holds the news last.
        if (!chain || chain.length > hops || (it.told && !again)) continue
        it.told ??= new Set()
        const from = start.places.get(rider.id)
        const listeners = heat.riders.filter((o) => {
          const to = start.places.get(o.id)
          if (chain.includes(o.id) || it.told.has(o.id) || silent.has(o.id)) return false
          return !to.done && to.d < row.d && audience(feels(rider.id, o.id), from, to, row.d)
        })
        if (!listeners.length) continue
        published++
        linked += listeners.length
        const [seq] = it.strikes
        for (const o of listeners) {
          it.told.add(o.id)
          const lesson = { strike: { seq, d: row.d, ax: row.x }, rider: row.rider, t: row.t }
          const theirs = about.get(learn(o, lesson, 'told'))
          ;(theirs.mail ??= []).push({
            usable: Math.max(start.tick + delay, heat.ticks),
            chain: [...chain, o.id],
            by: rider.id,
            d: row.d,
            x: row.x,
            who: row.rider,
            t: row.t,
          })
        }
      }
      if (!published) return
      costs.turns++
      costs.rows += published
      costs.links += linked
      top(costs, 'rows', published)
      top(costs, 'links', linked)
    }

    return { rows, observe, has: (row) => own(row) || !!about.get(row).news }
  }
}

const tenth = (v) => Math.round(v * 10) / 10
const courses = new WeakMap()
function trunksOf(course) {
  if (!courses.has(course)) courses.set(course, courseLattice(course).trees)
  return courses.get(course)
}

// One heat's source of trunks under a rule, for openMinds, which also watches what comes of it: each(heat)
// after every tick and news() at the end, for a saved heat's `news`. The measures read the course's trees;
// the riders never do. brains: the minded riders' brains by id, whose holds() it listens in on.
export function newsSource(heat, rule, brains = new Map(), trees = trunksOf(heat.course)) {
  const costs = {
    turns: 0,
    rows: 0,
    links: 0,
    delivered: 0,
    wasted: 0,
    chains: {},
    most: { rows: 0, links: 0, delivered: 0 },
    lateStarts: 0,
    lateRecords: 0,
  }
  const now = rule.tells === 'now'
  const memory = trunkMemory(heat, {
    knows: now ? 'heard' : 'saw',
    teach: 'strikes',
    news: rule.hops ? courier(heat, rule, costs) : null,
  })
  // What each rider learned by itself, whatever it was told.
  const eyes = trunkMemory(heat, { knows: 'saw', teach: 'strikes' })
  const trunkAt = ({ d, ax, line }) => {
    let best = null
    let nearest = Infinity
    for (const t of trees) {
      const off = Math.abs(t.d - d) + Math.abs(t.x - ax)
      if (t.line === line && off < nearest) [best, nearest] = [t, off]
    }
    return best
  }
  const rowOf = (source, id, trunk) =>
    source.learned().find((r) => r.knower === id && trunkAt({ d: r.d, ax: r.x, line: -1 }) === trunk)
  const passes = passObserver()

  // By trunk struck on the piste, the riders that struck it so far.
  const strikers = new Map()
  // By rider and trunk, its passage there, or null for one that does not count.
  const passages = new Map()
  // The riders and trunks for which a hold known by news alone asked for a steer.
  const steered = new Set()
  const paths = {}
  const key = (id, trunk) => id + '@' + trees.indexOf(trunk)
  let seen = 0

  // The rider's one passage at a trunk: at its own strike or as it goes by, whichever comes first.
  function passing(id, trunk, seq) {
    const k = key(id, trunk)
    if (passages.has(k)) return
    const others = [...(strikers.get(trunk) ?? [])]
    const eye = rowOf(eyes, id, trunk)
    if (!others.length || others.includes(id) || eye) {
      passages.set(k, null)
      return
    }
    const row = rowOf(memory, id, trunk)
    const told = !!row && (now ? !!row.read : !!row.news)
    passages.set(k, {
      trunk,
      rider: id,
      seq,
      tick: heat.ticks,
      told,
      read: told && row.read ? { ...row.read } : null,
      chain: row?.news?.chain ?? null,
    })
  }

  for (const brain of brains.values()) {
    const { holds } = brain
    brain.holds = function (rider, h) {
      const kept = holds.call(this, rider, h)
      const { race } = rider
      if (rule.tells && !race.line)
        for (const it of kept ?? []) {
          const gap = it.d - race.d
          if (it.kind !== 'avoid' || it.line !== -1 || gap <= 0 || gap > HOLDS.before) continue
          const trunk = trunkAt({ d: it.d, ax: it.x, line: -1 })
          const k = key(rider.id, trunk)
          if (steered.has(k) || rowOf(eyes, rider.id, trunk)) continue
          // The follower's settings, as src/rivals/minded.js makes them.
          const { skill } = formed(rider.persona)
          const follower = { gain: 0.6 + 0.6 * skill, damping: 0.2 + 0.3 * skill, margin: 0.2 + 0.9 * skill }
          if (heldSteer(race, rider.input.steer, [it], follower) !== null) steered.add(k)
        }
      return kept
    }
  }

  return {
    ...memory,
    observe(rider, witnessed) {
      eyes.observe(rider, witnessed)
      memory.observe(rider, witnessed)
    },
    each(h) {
      passes.each(h)
      for (; seen < h.events.length; seen++) {
        const e = h.events[seen]
        if (e.kind !== 'tree' || e.line !== -1) continue
        const trunk = trunkAt(e)
        passing(e.rider, trunk, e.seq)
        if (!strikers.has(trunk)) strikers.set(trunk, new Set())
        strikers.get(trunk).add(e.rider)
      }
      for (const { id, race } of h.riders) {
        const path = (paths[id] ??= [])
        const before = path.at(-1) ?? race.d
        path[h.ticks] = race.d
        if (race.line) continue
        for (const trunk of strikers.keys())
          if (before < trunk.d && race.d >= trunk.d) passing(id, trunk, h.events.length)
      }
    },
    news() {
      const { events, riders } = heat
      const falls = events.filter((e) => e.kind === 'fall')
      const treeFalls = falls
        .filter((e) => e.cause === 'tree')
        .map((e) => strikeOf(events, e))
        .filter(Boolean)
        .map((e) => ({ seq: e.seq, rider: e.rider, trunk: trunkAt(e) }))
      const strikes = events.filter((e) => e.kind === 'tree')
      const first = new Map()
      for (const e of strikes) if (!first.has(trunkAt(e))) first.set(trunkAt(e), e.seq)
      const inShortcuts = falls.filter((e) => heat.course.glades[e.line]?.type === 'shortcut')
      const made = {}
      for (const e of events)
        if (e.kind === 'overtake') made[e.passed + '>' + e.rider] = (made[e.passed + '>' + e.rider] ?? 0) + 1
      const four = Object.keys(made).filter((pair) => made[pair] >= 4)
      const feels = feelingsOf(heat)
      const neutral = (pair) => {
        const it = feels(...pair.split('>'))
        return !friend(it) && !resents(it)
      }
      return {
        strikes: strikes.filter((e) => e.line === -1).length,
        repeats: treeFalls
          .filter((e) => first.get(e.trunk) < e.seq)
          .map(({ trunk }) => [tenth(trunk.d), trunk.line]),
        shortcutRepeats: inShortcuts.length - new Set(inShortcuts.map((e) => e.rider + '@' + e.line)).size,
        passages: [...passages.values()].filter(Boolean).map((p) => {
          const mine = strikes.filter((e) => e.rider === p.rider && trunkAt(e) === p.trunk)
          const struck = mine.length > 0
          const force = p.read && inForce(p.read, paths[p.rider])
          return {
            trunk: tenth(p.trunk.d),
            rider: p.rider,
            told: p.told,
            // Heat seconds at which the news came into force and the metres then left to the trunk, or null
            // when it had not before the rider was there.
            ...(force && force.tick <= p.tick
              ? { from: Math.round((force.tick / 60) * 100) / 100, notice: tenth(p.trunk.d - force.d) }
              : { from: null, notice: null }),
            chain: p.chain,
            struck,
            fell: treeFalls.some((e) => mine.some((s) => s.seq === e.seq)),
            round: !struck && steered.has(key(p.rider, p.trunk)),
          }
        }),
        costs,
        // Pairs in which one rider was passed four times by the other, enough for a live respect to make
        // a friend of a stranger, and those among them who start as neither friends nor foes.
        fourPasses: four.length,
        fourPassesNeutral: four.filter(neutral).length,
        ...(rule.deaf != null && { halves: splitHeat(heat, passes.made, rule.deaf) }),
        riders: riders.length,
      }
    },
  }
}
