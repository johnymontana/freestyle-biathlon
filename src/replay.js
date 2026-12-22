import { clamp, mix } from './terrain.js'
import { allMoves as moves } from './economy.js'
import { pack, readActors, capture, restore, between, liveMove, scopePoint } from './replay/frames.js'
import {
  dropRange,
  gradedTape,
  heldFor,
  markClock,
  markRange,
  newShots,
  rangeClocks,
  rangeMarks,
  recordRival,
  rivalShots,
  rivalTrack,
  sampleRival,
  shotsSeen,
  trackBytes,
} from './replay/rivals.js'
import { heatMoments, FALL_LEAD, FALL_TAIL } from './replay/heat-moments.js'

// Record the presentation state at physics ticks, independent of display FPS.
// The terrain, rigs and course objects stay in the world. No video buffers,
// key re-simulation, scoring callbacks or writes to the live race on playback.
export const frameTime = 1 / 60
// The player's frames are packed in ./replay/frames.js, rivals' tracks in ./replay/rivals.js,
// and a tape is written to and read from a buffer in ./replay/file.js.
export { FAR, RIVAL_RATE } from './replay/rivals.js'

export class ReplayTape {
  // heat: when given, every rider but the player is recorded beside the player's frames.
  constructor(race, heat = null) {
    this.course = race.course
    this.items = race.items
    // The rules version the race ran under (ADR 0036); playback reads only the recorded state.
    this.rules = race.rules
    this.actors = [
      ...race.items.filter((i) => i.kind === 'animal').flatMap((i) => i.pack ?? [i]),
      ...race.flybys,
      ...race.climbs,
    ]
    this.gems = race.items.filter((i) => i.kind === 'gem')
    this.frames = []
    // Rules 1 range clocks (#166), as marks: rules 2 frames carry their own.
    this.ranges = rangeMarks()
    // The player's shots under the graded range (#327), each { t, range, i, hit, centre, sight, at }:
    // the sight as the shot broke and where it landed, in target units, null where a shot fired by
    // its offset has none. Playback draws from these, so it never runs the model again.
    this.shots = []
    this.shotsSeen = shotsSeen()
    this.moments = []
    this.duration = 0
    this.nextSample = 0
    this.nextTurn = 0
    this.nextBumps = 0
    this.seed = heat?.seed ?? null
    this.riders = heat ? heat.riders.map((r) => r.id) : []
    // The intents rider minds take up (#59, #201), each with the heat tick it took effect on: the
    // heat's own list, so intents logged after the tape starts are on it. Playback never reads a
    // mind; src/relate/minds.js tapedMinds re-races a heat from these with Relate absent.
    this.intents = heat ? (heat.intents ??= []) : []
    this.names = heat ? heat.riders.map((r) => r.name) : []
    // Recording only, not written to a file: the heat's event log and its clock at the first
    // frame, so the replay camera can cut to riders on heat events (#187).
    this.events = heat?.events ?? null
    this.heatClock = heat ? () => heat.clock : null
    this.clockAt = null
    this.rivals = []
    // Recording only: the live riders and where they were last captured.
    this.live = []
    // Recording only: the heat's events, read as they are logged for pass and fall moments (#67).
    this.heatEvents = heat && heatMoments(heat)
    if (!heat) return
    this.glades = new Map(race.course.glades.map((g, i) => [g, i]))
    for (const rider of heat.riders) {
      if (rider === heat.player) continue
      const track = rivalTrack(rider.id)
      this.rivals.push(track)
      this.live.push({
        rider,
        track,
        items: new Map(rider.race.items.map((item, i) => [item, i])),
        due: 0,
        last: null,
      })
    }
  }
  record(r, dt, environment, force = false) {
    if (r.phase === 'count') return
    if (this.frames.length) this.duration += dt
    const t = this.duration
    for (const rival of this.live) recordRival(this, rival, r, t, force)
    if (r.rangeLog)
      for (const { range, i, hit, centre, sight = null, at = null } of newShots(r, this.shotsSeen))
        this.shots.push({ t, range, i, hit, centre, sight, at })
    const prev = this.frames.at(-1)
    const move = r.air?.rot.at(-1)
    const cut =
      prev?.phase !== r.phase ||
      prev?.line !== r.line ||
      prev?.ramp !== r.ramp ||
      !!prev?.air !== !!r.air ||
      liveMove(prev?.air?.rot.at(-1)) !== move ||
      prev?.fired !== r.fired ||
      !!prev?.down !== !!r.down
    if (!force && !cut && t < this.nextSample) return this.markHeat(r.phase === 'done')
    this.nextSample = (Math.floor(t / frameTime) + 1) * frameTime
    const actors = []
    for (const source of this.actors) {
      if (!source.active || (source.d < r.d - 15 && !source.height)) continue
      actors.push({ source, pose: { ...source } })
    }
    const frame = {
      t,
      ...capture(r, prev, t),
      // Rules 2 wipeouts (#148): the cause and how long the rider has been down. Rules 1 tapes
      // carry no field, so they stay as they were.
      ...(r.ruleset.falls && { down: r.down ? { ...r.down } : null }),
      // The slipstream tow (#146), under rules with a slipstream only.
      ...(r.ruleset.slipstream && { tow: r.tow }),
      actors,
      // Crystals gone from the snow: the player's, and under shared crystals (#145, rules 2) those
      // another rider took.
      collected: this.gems.reduce((mask, g, i) => (g.collected || g.taken ? mask | (1 << i) : mask), 0),
      fired: r.fired,
      hits: r.hits,
      score: r.score,
      impacts:
        r.phase === 'range' || r.phase === 'leaving' ? r.impacts.map((hit) => hit && { ...hit }) : null,
      seconds: environment.seconds,
      drift: environment.drift ?? 0,
      mode: environment.mode,
    }
    if (prev?.t === t) {
      this.frames.pop()
      dropRange(this.ranges, t)
    }
    const before = this.frames.at(-1)
    if (!r.ruleset?.falls)
      markRange(this.ranges, r, t, before?.phase === 'range' || before?.phase === 'leaving')
    if (!prev && this.heatClock) this.clockAt = this.heatClock() - t
    this.frames.push(frame)
    this.mark(r, prev, move)
    this.markHeat(r.phase === 'done')
  }
  // Moments from the heat's new events (#67). The heat clock and the tape advance together, so an
  // event's tape time is its heat time less their difference now; an event before the player's
  // start is at 0. A moment that names the player's own wipeout renames it rather than adding one.
  // Once the player is done the tape stops while the field runs on, so the difference is kept.
  markHeat(done = false) {
    if (!this.heatEvents) return
    if (!done || this.heatOffset == null) this.heatOffset = this.heatEvents.clock - this.duration
    const offset = this.heatOffset
    for (const { t, type, title, rider, lead, tail, merge } of this.heatEvents.take()) {
      const at = Math.max(0, t - offset)
      const own =
        merge && this.moments.findLast((m) => m.type === 'fall' && !m.rider && Math.abs(m.at - at) < 0.1)
      if (own) Object.assign(own, { type, title, rider })
      else this.moments.push({ type, title, at, start: Math.max(0, at - lead), end: at + tail, rider })
    }
  }
  // The tape time of heat time t (#66): the heat clock runs ahead of the tape by the player's
  // start gap. A tape without a heat has its own clock.
  tapeTime(t) {
    return clamp(t - (this.heatOffset ?? 0), 0, this.duration)
  }
  // The moment nearest tape time t, of one of `types` when given, or null. The results screen
  // (#66) opens replay at one.
  momentNear(t, types = null) {
    let best = null
    for (const m of this.moments)
      if ((!types || types.includes(m.type)) && (!best || Math.abs(m.at - t) < Math.abs(best.at - t)))
        best = m
    return best
  }
  // A rival's state at time t, shaped like a race state, with lateral and far beside it.
  sampleRival(track, t) {
    return sampleRival(this, track, t)
  }
  // The sight's path over the span seconds before tape time t (#327), in target units, oldest
  // first: { points: [{ t, x, y }], shots }, where shots are the player's in that time. The sight
  // as a shot broke is a point on the path, ahead of the frame that already shows the recoil.
  sightTrail(t, span = 1) {
    const points = []
    const shots = this.shots.filter((s) => s.t > t - span && s.t <= t)
    const broke = shots.filter((s) => s.sight)
    let k = 0
    for (let i = this.frameAt(t - span); i < this.frames.length && this.frames[i].t <= t; i++) {
      const frame = this.frames[i]
      while (k < broke.length && broke[k].t <= frame.t) points.push({ t: broke[k].t, ...broke[k++].sight })
      const point = scopePoint(frame)
      if (point && frame.t >= t - span) points.push({ t: frame.t, ...point })
    }
    while (k < broke.length) points.push({ t: broke[k].t, ...broke[k++].sight })
    return { points, shots }
  }
  // The player's shots at range i up to tape time t, or a rival's from its track.
  shotsAt(t, range, track = null) {
    return track
      ? rivalShots(track, t, range)
      : this.shots.filter((s) => s.range === range && s.t <= t).map((s) => ({ ...s, x: s.at?.x, y: s.at?.y }))
  }
  // Bytes of typed arrays the rival tracks hold.
  get rivalBytes() {
    return this.rivals.reduce((n, track) => n + trackBytes(track), 0)
  }
  mark(r, prev, move) {
    const at = this.duration
    const add = (type, title, lead, tail) =>
      this.moments.push({ type, title, at, start: Math.max(0, at - lead), end: at + tail })
    if (!prev) {
      add('start', 'Start', 0, 6)
      return
    }
    if (r.phase !== prev.phase && r.phase === 'range') add('range', 'Range ' + (r.next + 1), 0, 4)
    // Under the graded range each stage's highlight says how it was shot (#326, #327), and loops
    // the whole stage: 'Clean prone 5/5 · 14.2 s'.
    if (r.rangeLog && r.phase === 'leaving' && prev.phase === 'range') {
      const { hits, time, stage } = r.rangeLog.at(-1)
      const moment = this.moments.findLast((m) => m.type === 'range')
      const name = hits === 5 ? 'Clean ' + stage : stage[0].toUpperCase() + stage.slice(1)
      if (moment)
        Object.assign(moment, { title: name + ' ' + hits + '/5 · ' + time.toFixed(1) + ' s', end: at + 1 })
    }
    if (r.phase !== 'ski') return
    if (prev.phase !== 'ski') add('start', 'Leg ' + (r.next + 1), 0, 6)
    if (r.down && !prev.down) add('fall', 'Wipeout', FALL_LEAD, FALL_TAIL)
    if (r.air) {
      if (move && liveMove(prev.air?.rot.at(-1)) !== move) {
        // A heat moment (a pass, which names a rider) may have come in since the takeoff.
        const i = this.moments.findLastIndex((m) => !m.rider)
        if (this.moments[i]?.type === 'jump' && at - this.moments[i].at < 0.45) this.moments.splice(i, 1)
        add('trick', moves[move.type].name, 0.6, move.end - move.t + 0.65)
      } else if (!prev.air) add('jump', r.air.ramp ? 'Takeoff' : 'Hop', 0.8, r.air.duration + 0.75)
    } else if (prev.air) {
      add('landing', r.impact?.stomp ? 'Perfect landing' : 'Landing', 1.05, 1.2)
    } else if (!r.ramp && !r.impact) {
      if (r.contact?.moguls > 0.55 && at >= this.nextBumps) {
        add('moguls', 'Moguls', 0.5, 2.8)
        this.nextBumps = at + 4
      } else if (Math.abs(r.weight.value) > 0.64 && Math.abs(prev.lean) <= 0.64 && at >= this.nextTurn) {
        add('carve', r.weight.value > 0 ? 'Right carve' : 'Left carve', 0.65, 1.45)
        this.nextTurn = at + 1.35
      }
    }
  }
  // The last frame at or before t, or the first.
  frameAt(t) {
    const { frames } = this
    let lo = 0,
      hi = frames.length
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1
      if (frames[mid].t <= t) lo = mid
      else hi = mid
    }
    return lo
  }
  sample(time) {
    const frames = this.frames
    if (!frames.length) return null
    const t = clamp(time, 0, frames.at(-1).t)
    const lo = this.frameAt(t)
    const a = frames[lo],
      b = frames[lo + 1] ?? a
    const f = between(a, b, t)
    const weather = a.mode === b.mode ? f : 0
    const { weight, contact, air, impact, ...pose } = restore(a, b, f, t, this.course)
    const state = {
      ...pose,
      ...(!('clock' in a) && rangeClocks(this.ranges, t, pose.phase)),
      score: a.score,
      hits: a.hits,
      weight,
      contact,
      air,
      impact,
      ...('down' in a && { down: a.down && { ...a.down, t: a.down.t + t - a.t } }),
      ...('tow' in a && { tow: mix(a.tow, b.tow, f) }),
      impacts: a.impacts,
      actors: readActors(a.actors, b.actors, f),
      collected: a.collected,
      seconds: mix(a.seconds, b.seconds, weather),
      mode: a.mode,
      drift: mix(a.drift, b.drift, weather),
    }
    // The penalty loop (#317), under the graded range only: the penalty from the clock the range
    // was left on, the first leaving frame's or, without clocks on the frames, the mark's.
    if (pose.phase === 'leaving' && gradedTape(this)) {
      let k = lo
      while ('clock' in a && k > 0 && frames[k - 1].phase === 'leaving') k--
      state.penalty = heldFor('clock' in a ? frames[k].clock : markClock(this.ranges, t), pose.next)
    }
    // The player's fallen targets, for its lane's paddles (#327).
    if (state.impacts && gradedTape(this))
      state.targets = Array.from({ length: 5 }, (_, n) => !!state.impacts[n])
    // One state per rival, in rider order, from its own rows; never from the live race.
    if (this.rivals.length) state.rivals = this.rivals.map((track) => this.sampleRival(track, t))
    return state
  }
}

export class Playback {
  constructor(tape, fromStart = false) {
    this.tape = tape
    this.duration = tape.duration
    this.playing = true
    this.rate = fromStart ? 1 : 0.5
    this.loop = this.pair = null
    this.seek(fromStart ? 0 : this.duration - 8)
  }
  seek(t) {
    this.position = clamp(t, 0, this.duration)
    if (this.loop && (t < this.loop.start || t > this.loop.end)) this.loop = this.pair = null
    this.cut = true
  }
  step(direction) {
    this.playing = false
    this.seek(this.position + direction * frameTime)
  }
  toggle() {
    if (!this.playing && this.position >= this.duration) this.seek(this.loop?.start ?? 0)
    this.playing = !this.playing
  }
  clip(start, end) {
    return { start: Math.max(0, start), end: Math.min(this.duration, end) }
  }
  // pair: the other rider of a pass or fall moment, whom the camera keeps in frame while it loops.
  highlight(moment) {
    this.pair = moment.rider ?? null
    this.loop = this.clip(moment.start, moment.end)
    // Watch starts just before the named event. Keep the full lead-in for
    // subsequent loops and for highlights chosen from the replay list.
    this.seek(moment.type === 'story' ? Math.max(moment.start, moment.at - 0.5) : moment.start)
    this.playing = true
  }
  toggleLoop() {
    if (this.loop) {
      this.loop = this.pair = null
      return
    }
    this.loop = this.clip(this.position - 3, this.position + 2)
    if (this.position >= this.loop.end) this.seek(this.loop.start)
  }
  advance(dt) {
    if (this.playing) {
      this.position += dt * this.rate
      if (this.loop && this.position >= this.loop.end) {
        const { start, end } = this.loop
        this.seek(start + ((this.position - start) % (end - start)))
      } else if (this.position >= this.duration) {
        this.position = this.duration
        this.playing = false
      }
    }
    return this.tape.sample(this.position)
  }
}
