// Stories for the commentary (#65): things one event cannot say, such as a duel, a comeback or a
// swing at a range, found in the heat event graph (#64) twice a second of heat time, plus lead
// changes and the player's own passes, read from the heat as they happen on track, so they work
// without Relate. No DOM, three, audio or Relate imports: the graph is reached through the `ask` a
// heat session hands over.
import { randomFrom } from '../botany.js'
import { passMargin, splitEvery } from '../heat.js'
import { ordinal, position } from '../rivals/standings.js'

// every: seconds of heat time between looks. stale: a story older than this when found, or still
// untold, is dropped. gap: least time between two captions. settle: no player stories while the
// start pack sorts itself out, as the place calls of #57. duel: a pair's duel is told once in
// this many seconds.
export const STORY = Object.freeze({ every: 0.5, stale: 2, gap: 3, settle: 6, duel: 20, failures: 3 })

// The graph reads that find stories, in statements/heat-graph.js.
export const STORY_READS = Object.freeze(['storyDuel', 'storyComeback', 'storyStompPass', 'storyRangeSwing'])

// A query may still be needed on the next poll if a flush was late. Look
// back over the entire caption window, not just events since the last poll.
// Heat appends both lists in clock order. The graph still decides the story.
function possibleReads({ events, splits }, since, ranges) {
  let pass = false
  let stomp = false
  for (let i = events.length - 1; i >= 0 && events[i].t > since - 8; i--) {
    const e = events[i]
    if (e.kind === 'overtake' && e.t > since) pass = true
    // A landing may precede the caption window by up to eight seconds.
    if (pass && e.kind === 'lock') {
      stomp = true
      break
    }
  }
  let swing = false
  for (let i = splits.length - 1; i >= 0 && splits[i].t > since; i--)
    if (ranges.some((g) => g.after === splits[i].mark)) {
      swing = true
      break
    }
  const possible = {
    storyDuel: pass,
    storyComeback: splits.at(-1)?.t > since,
    storyStompPass: stomp,
    storyRangeSwing: swing,
  }
  return STORY_READS.filter((name) => possible[name])
}

// Order of interest among stories of the same standing. A story about the player outranks any
// story about other riders.
const withGraphs = !import.meta.env?.PROD || __RELATE__
const ORDER = [
  'playerPassed',
  'playerPass',
  'leadChange',
  ...(withGraphs ? ['falseTip'] : []),
  'duel',
  'comeback',
  'stompPass',
  'rangeSwing',
]

// The split marks either side of each range, for storyRangeSwing: the last mark a rider passes
// before stopping there and the first after.
export function rangeMarks(course) {
  return course.ranges.map((d, range) => {
    const before = Math.floor(d / splitEvery) * splitEvery
    return { range, before, after: before + splitEvery }
  })
}

// The rider in front on track: the first in the standings, once clear of `leader` by passMargin, the
// margin the overtake events use, so riders level on distance do not trade the lead back and forth.
export function leaderOf(heat, leader) {
  const front = heat.standings()[0]
  const was = heat.riders.find((r) => r.id === leader)
  if (!front) return leader
  return !was || front.race.d - was.race.d > passMargin ? front.id : leader
}

// The stories in heat.events[from...] logged after `since`, with the lead read from the standings
// now: a lead change, timed by the new leader's pass of the old one when an overtake records it, or
// else now, and the player's passes made or suffered. A pass that changed the lead is told as that.
// Returns { stories, leader }.
export function trackStories(heat, from, since, leader) {
  const me = heat.player?.id
  const now = leaderOf(heat, leader)
  const overtakes = heat.events.slice(from).filter((e) => e.kind === 'overtake')
  const stories = []
  let pass = null
  if (leader != null && now !== leader) {
    pass = overtakes.findLast((e) => e.rider === now && e.passed === leader) ?? null
    const t = pass?.t ?? heat.clock
    if (t > since) stories.push({ kind: 'leadChange', t, rider: now, other: leader })
  }
  for (const e of overtakes) {
    if (e === pass || e.t <= since) continue
    if (e.rider === me) stories.push({ kind: 'playerPass', t: e.t, seq: e.seq, rider: me, other: e.passed })
    else if (e.passed === me)
      stories.push({ kind: 'playerPassed', t: e.t, seq: e.seq, rider: e.rider, other: me })
  }
  return { stories, leader: now }
}

export const involves = (story, id) =>
  story.rider === id || story.other === id || !!story.riders?.includes(id)

// One key per story, so each is told at most once.
function storyKey(s) {
  const pair = [s.rider, s.other].sort().join('|')
  switch (s.kind) {
    case 'leadChange':
      return 'lead:' + s.rider + '@' + s.t
    case 'comeback':
      return 'comeback:' + s.rider + '@' + s.left
    case 'rangeSwing':
      return 'swing@' + s.range
    case 'duel':
      return 'duel:' + pair + '#' + s.seq
    default:
      return s.kind + '#' + s.seq
  }
}

// The banner line for a story. Riders are named from the heat; the player is 'you'.
export function caption(s, heat) {
  const me = heat.player.id
  const names = new Map(heat.riders.map((r) => [r.id, r.name]))
  const name = (id) => (id === me ? 'You' : (names.get(id) ?? String(id)))
  if (withGraphs && s.kind === 'falseTip') return name(s.rider) + ' fell on a bad tip from ' + name(s.other)
  switch (s.kind) {
    case 'playerPass':
      return 'Passed ' + name(s.other) + ' · ' + ordinal(position(heat).place)
    case 'playerPassed':
      return name(s.rider) + ' passed you · ' + ordinal(position(heat).place)
    case 'leadChange':
      if (s.rider === me) return 'You take the lead'
      return name(s.rider) + ' takes the lead' + (s.other === me ? ' from you' : '')
    case 'duel':
      if (involves(s, me)) return 'Trading places with ' + name(s.rider === me ? s.other : s.rider)
      return name(s.rider) + ' and ' + name(s.other) + ' are trading places'
    case 'comeback': {
      const gained = s.from - s.place
      if (s.rider === me) return 'Up ' + gained + ' places since the range'
      return name(s.rider) + ' is up ' + gained + ' places since the range'
    }
    case 'stompPass':
      if (s.rider === me) return 'Stomped it and passed ' + name(s.other)
      return name(s.rider) + ' stomped it and passed ' + (s.other === me ? 'you' : name(s.other))
    case 'rangeSwing':
      return s.riders[0] === me ? 'You lead out of the range' : name(s.riders[0]) + ' leads out of the range'
  }
  return ''
}

// Whether the announcer speaks a story: the player's own, and every lead change. The rest are
// captions until the announcer bank of #181 has lines for them. A lead change or pass a named call
// already said is not told at all (Storyteller.covered).
export const spoken = (s, heat) => s.kind === 'leadChange' || involves(s, heat.player.id)

// Finds and tells the stories of one heat. tick() runs once a drawn frame and returns the story to
// tell now, or null. Clip choice uses `rnd`, seeded from the heat, so a heat makes the same calls.
export class Storyteller {
  ask = null
  pending = []
  seen = new Set()
  duels = new Map()
  polled = -Infinity
  told = -Infinity
  next = 0
  looking = null
  failures = 0
  // The rider in front on track, followed through the passes in heat.events.
  leader = null
  // Whether a story was already said another way: the named calls of #181 cover lead changes and
  // the player's passes they called, which are then neither captioned nor spoken here.
  covered = null
  constructor(heat) {
    this.heat = heat
    this.ranges = rangeMarks(heat.course)
    // A stream of its own, so telling stories never moves the heat's own generator.
    this.rnd = randomFrom((heat.seed ^ 0x5707e11) >>> 0)
  }
  // Hands over the graph's reads: ask(name, params) resolving to rows, or null once it is closed.
  attach(ask) {
    this.ask = ask
  }
  // quiet: tell nothing now (the player is at a range, whose scope a caption must not cover).
  tick(quiet = false) {
    const now = this.heat.clock
    if (now - this.polled >= STORY.every) {
      this.polled = now
      this.find(now)
    }
    return this.tell(now, quiet)
  }
  find(now) {
    const { heat } = this
    const since = now - STORY.stale
    // While the start pack sorts itself out the leader is the first in the standings, and no story
    // is told; after that a lead change is told at the look after it happens on track.
    if (heat.player.race.elapsed < STORY.settle) this.leader = heat.standings()[0]?.id ?? null
    else {
      const found = trackStories(heat, this.next, since, this.leader)
      this.leader = found.leader
      for (const s of found.stories) this.add(s)
    }
    this.next = heat.events.length
    // A paddock may be available without an active heat graph. A late
    // answer belongs to this instance even when another heat has started.
    if (withGraphs && this.tips && !this.checkingTips) {
      this.checkingTips = true
      this.tips(since)
        .then((rows) => {
          for (const row of rows ?? []) if (row.t > heat.clock - STORY.stale) this.add(row)
        })
        .catch(() => {})
        .finally(() => (this.checkingTips = false))
    }
    if (!withGraphs || !this.ask || this.looking) return
    const reads = possibleReads(heat, since, this.ranges)
    if (!reads.length) return
    const params = { since, ranges: this.ranges }
    this.looking = Promise.all(reads.map((name) => this.ask(name, params)))
      .then((lists) => {
        this.failures = 0
        // Found now: anything already older than stale is dropped.
        const cut = this.heat.clock - STORY.stale
        for (const rows of lists) for (const s of rows ?? []) if (s.t > cut) this.add(s)
      })
      // A read over the race timeout loses one look; the graph is left alone after three in a row.
      .catch((error) => {
        if (++this.failures < STORY.failures) return
        console.warn('Stories stopped', error)
        this.ask = null
      })
      .finally(() => (this.looking = null))
  }
  add(s) {
    const key = storyKey(s)
    if (this.seen.has(key)) return
    this.seen.add(key)
    if (s.kind === 'duel') {
      const pair = [s.rider, s.other].sort().join('|')
      if (s.t - (this.duels.get(pair) ?? -Infinity) < STORY.duel) return
      this.duels.set(pair, s.t)
    }
    this.pending.push(s)
  }
  tell(now, quiet) {
    this.pending = this.pending.filter((s) => now - s.t <= STORY.stale && !this.covered?.(s))
    if (quiet || now - this.told < STORY.gap || !this.pending.length) return null
    const me = this.heat.player.id
    const rank = (s) => (involves(s, me) ? 0 : 100) + ORDER.indexOf(s.kind)
    const best = this.pending.reduce((a, b) =>
      rank(b) < rank(a) || (rank(b) === rank(a) && b.t > a.t) ? b : a,
    )
    this.pending.splice(this.pending.indexOf(best), 1)
    this.told = now
    return best
  }
}
