import { leaderOf } from '../relate/stories.js'
import { riders } from '../rivals/cast.js'
import { PLAYER } from '../rivals/field.js'

// Race calls (#181, ADR 0033): the announcer names the riders. A call joins a name clip and a
// phrase clip from calls.mp3, rendered by scripts/audio/booth.py from the phrases in stories.json.
// Calls follow the heat's events on the heat's own clock and pick their phrase from the heat's
// seed, the story and the moment alone, never from the calls before, so a seeded heat makes the
// same calls each run whichever calls the voice was free to say. A call is chosen while its event is live
// and never queued. The caller takes the cue sheet, calls.json, and the phrases, stories.json.

// Seconds from the start of one call to the next, at least.
export const CALL_GAP = 3
// The room's reverb tail on every clip, which the next part of a call overlaps.
export const TAIL = 0.33
// Seconds after the start before passes, the lead and places are called: the start shuffles them.
export const SETTLE = 8
// Metres from the finish inside which the leader's run-in is left clear for the finish call.
const RUN_IN = 120
// A finish this close behind the winner, in seconds at the runner-up's speed, is a photo finish.
const PHOTO = 0.4

const names = Object.fromEntries(riders.map((r) => [r.id, r.short]))

// Seconds a said call is kept to cover the storyteller's story of its moment, found a look later.
const COVER = 2

// A 32-bit integer hash (murmur3's finaliser), for phrase picks.
function mix(h) {
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return (h ^ (h >>> 16)) >>> 0
}
const hashText = (text) => [...text].reduce((h, c) => mix(h ^ c.charCodeAt(0)), 0x9e3779b9)

// A call's parts, in order, and its caption. who opens the call, whom ends it.
function call(stories, story, n, who, whom) {
  const phrase = stories[story][n]
  const parts = [story + '.' + n]
  let caption = phrase
  if (who) {
    parts.unshift('who.' + who)
    caption = names[who] + ' ' + phrase
  }
  if (whom) {
    parts.push('whom.' + whom)
    caption += ' ' + names[whom] + '!'
  }
  return { story, n, who, whom, parts, caption }
}

// Seconds a call takes, its parts overlapping by the reverb tail.
export function callLength(sheet, parts) {
  let t = 0
  for (const key of parts) t += sheet[key][1] - TAIL
  return t + TAIL
}

export class Caller {
  constructor(sheet, stories) {
    this.sheet = sheet
    this.stories = stories
    this.reset(0)
  }
  reset(seed) {
    this.seed = (seed ^ 0x5ca11ed) >>> 0
    this.until = -Infinity
    this.leader = null
    this.place = 0
    this.won = false
    this.missed = new Set()
    this.told = []
  }
  // A call for the story at heat clock t, or null while another call is live or the player is at
  // a range. The phrase, unless given as n, is picked from the seed, the story, its riders and t,
  // so whether earlier calls were said never changes it. The call holds the air only once said()
  // reports it played.
  make(heat, t, story, who, whom, n = null) {
    if (t < this.until || heat.player?.race.phase === 'range') return null
    if ((who && !names[who]) || (whom && !names[whom])) return null
    const { stories } = this
    const moment = hashText(story + '|' + who + '|' + whom + '|' + Math.round(t * 1000))
    n ??= Math.floor((mix(this.seed ^ moment) / 4294967296) * stories[story].length)
    const made = call(stories, story, n, who, whom)
    made.t = t
    made.until = t + Math.max(CALL_GAP, callLength(this.sheet, made.parts))
    return made
  }
  // A call that was heard: no other call until it has finished, and it covers its moment.
  said(made) {
    this.until = made.until
    this.told = this.told.filter((c) => made.t - c.t <= COVER)
    this.told.push(made)
  }
  // Whether a call already said the storyteller's (#65) lead change or player pass, so the moment
  // is announced once. The call must come from the very overtake the story tells: matched by the
  // event's seq for a pass, and by its time for a lead change, which is timed by its pass. Moments
  // the calls leave out, such as the player's passes outside the top three or one held off by the
  // gap, stay the storyteller's.
  covers(s) {
    return this.told.some((c) => {
      const same = s.seq != null && c.seq === s.seq
      switch (s.kind) {
        case 'leadChange':
          if (c.t !== s.t) return false
          if (s.rider === PLAYER) return c.story === 'place' && c.n === 0
          // Taking it, or passing the old leader by name.
          return c.who === s.rider && (c.story === 'lead' || (c.story === 'pass' && c.whom === s.other))
        case 'playerPass':
          return c.story === 'place' && same
        case 'playerPassed':
          return (c.story === 'passYou' || c.story === 'lead') && c.who === s.rider && same
      }
      return false
    })
  }
  // A heat event, as Heat logs it: the call it makes, or null. Only a heat raced on the road, a
  // mass or pursuit start decided by time, has a leader, passes, places and a winner to call; in
  // Show Off or an interval start only falls and clean ranges are called.
  story(event, heat) {
    const made = this.pick(event, heat)
    // The event it calls, so covers() matches the storyteller's story of the same overtake.
    if (made) made.seq = event.seq
    return made
  }
  pick(event, heat) {
    const { kind, rider: id, t } = event
    const rider = heat.riders.find((r) => r.id === id)
    if (!rider) return null
    const rival = id !== PLAYER
    const road = heat.format !== 'showoff' && heat.start?.type !== 'interval'
    const graded = heat.ruleset?.range === 2
    if (road && this.leader === null) this.leader = heat.standings()[0].id
    switch (kind) {
      case 'overtake': {
        if (!road) return null
        const order = heat.standings()
        // Clear of the last leader by the pass margin, so riders level on distance do not trade it.
        const first = leaderOf(heat, this.leader)
        const took = first !== this.leader
        this.leader = first
        if (t < SETTLE || heat.course.length - order[0].race.d < RUN_IN) return null
        // The player rising into the top three is called by place, from the heat's own events.
        if (!rival) {
          const place = order.indexOf(heat.player) + 1
          const was = this.place
          this.place = place
          if (was && place >= was) return null
          return this.stories.place[place - 1] ? this.make(heat, t, 'place', null, null, place - 1) : null
        }
        if (event.passed === PLAYER) this.place = order.indexOf(heat.player) + 1
        if (took && first === id) return this.make(heat, t, 'lead', id)
        if (event.passed === PLAYER) return this.make(heat, t, 'passYou', id)
        // Only passes at the front: a pass further back is not worth the air.
        if (order.findIndex((r) => r.id === id) < 3) return this.make(heat, t, 'pass', id, event.passed)
        return null
      }
      case 'fall':
        return rival ? this.make(heat, t, 'fall', id) : null
      case 'miss': {
        // The leader's first miss at each range. Under the graded range (#324) also the leader's
        // last round missed at the last range, which leaves a target standing for the loop.
        const key = id + ':' + rider.race.next
        if (!road || !rival || id !== this.leader) return null
        const { race } = rider
        const final = graded && race.next === heat.course.ranges.length - 1 && !race.ammo
        if (final && !this.missed.has(key + ':last')) {
          this.missed.add(key + ':last').add(key)
          return this.make(heat, t, 'miss', id, null, 1)
        }
        if (this.missed.has(key)) return null
        this.missed.add(key)
        return this.make(heat, t, 'miss', id)
      }
      case 'sweep':
      case 'exit': {
        if (!rival) return null
        const last = rider.race.next === heat.course.ranges.length - 1
        if (road && last && heat.standings()[0] === rider) return this.make(heat, t, 'final', id)
        if (kind === 'sweep') return this.make(heat, t, 'sweep', id)
        // Under the graded range (#324), a rival in the top three heading for the penalty loop,
        // in the stage's phrase for a dropped target until the bank has a line for the loop.
        if (road && graded && rider.race.penalty > 0 && heat.standings().indexOf(rider) < 3)
          return this.make(heat, t, 'miss', id, null, 1)
        return null
      }
      case 'finish': {
        if (!road || this.won) return null
        this.won = true
        const next = heat.standings()[1]
        const behind = next && heat.course.length - next.race.d
        // Whether the winner is the player or a rival, a close second makes it a photo finish.
        if (next && next.race.phase !== 'done' && behind < PHOTO * Math.max(next.race.speed, 1))
          return this.make(heat, t, 'photo')
        return rival ? this.make(heat, t, 'win', id) : null
      }
    }
    return null
  }
}
