import { clamp, mix } from './terrain.js'
import { moves } from './freestyle.js'

// Record the presentation state at physics ticks, independent of display FPS.
// The terrain, rigs and course objects stay in the world. No video buffers,
// key re-simulation, scoring callbacks or writes to the live race on playback.
export const frameTime = 1 / 60
const skierFields = [
  'd',
  'x',
  'v',
  'speed',
  'stanceSpeed',
  'grade',
  'elapsed',
  'lift',
  'turn',
  'tuck',
  'edgeChange',
  'bend',
  'boostFlash',
  'braking',
  'landing',
]
const snowFields = [
  'powder',
  'ice',
  'slip',
  'sink',
  'split',
  'tip',
  'bias',
  'roughness',
  'pressure',
  'camera',
  'moguls',
  'well',
]
const pack = (value, keys) => {
  const data = new Float32Array(keys.length)
  for (let i = 0; i < keys.length; i++) data[i] = value[keys[i]]
  return data
}
function unpack(keys, a, b, f) {
  const state = {}
  for (let i = 0; i < keys.length; i++) state[keys[i]] = mix(a[i], b[i], f)
  return state
}
function captureSnow(s) {
  return {
    values: pack(s, snowFields),
    flex: s.legs.value,
    velocity: s.legs.velocity,
    spine: s.body.value,
  }
}
function readSnow(a, b, f) {
  return {
    ...unpack(snowFields, a.values, b.values, f),
    legs: { value: mix(a.flex, b.flex, f), velocity: mix(a.velocity, b.velocity, f) },
    body: { value: mix(a.spine, b.spine, f) },
  }
}
function readActors(a, b, f) {
  const active = new Map()
  for (const { source, pose } of a) {
    const other = b.find((entry) => entry.source === source)?.pose
    const state = { ...pose }
    if (other)
      for (const key of Object.keys(state)) {
        if (typeof state[key] === 'number' && typeof other[key] === 'number')
          state[key] = mix(state[key], other[key], f)
      }
    active.set(source, state)
  }
  return active
}

export class ReplayTape {
  constructor(race) {
    this.course = race.course
    // The rules version the race ran under (ADR 0036); playback reads only the recorded state.
    this.rules = race.rules
    this.actors = [
      ...race.items.filter((i) => i.kind === 'animal').flatMap((i) => i.pack ?? [i]),
      ...race.flybys,
      ...race.climbs,
    ]
    this.gems = race.items.filter((i) => i.kind === 'gem')
    this.frames = []
    this.moments = []
    this.duration = 0
    this.nextSample = 0
    this.nextTurn = 0
    this.nextBumps = 0
  }
  record(r, dt, environment, force = false) {
    if (r.phase === 'count') return
    if (this.frames.length) this.duration += dt
    const t = this.duration
    const prev = this.frames.at(-1)
    const move = r.air?.rot.at(-1)
    const cut =
      prev?.phase !== r.phase ||
      prev?.line !== r.line ||
      prev?.ramp !== r.ramp ||
      !!prev?.air !== !!r.air ||
      prev?.air?.rot.at(-1) !== move ||
      prev?.fired !== r.fired ||
      !!prev?.down !== !!r.down
    if (!force && !cut && t < this.nextSample) return
    this.nextSample = (Math.floor(t / frameTime) + 1) * frameTime
    const actors = []
    for (const source of this.actors) {
      if (!source.active || (source.d < r.d - 15 && !source.height)) continue
      actors.push({ source, pose: { ...source } })
    }
    const frame = {
      t,
      phase: r.phase,
      next: r.next,
      line: r.line,
      ramp: r.ramp,
      approach: r.approach,
      launchReady: r.launchReady,
      boosting: r.boosting,
      skier: pack(r, skierFields),
      lean: r.weight.value,
      transfer: r.weight.velocity,
      snow: r.contact && captureSnow(r.contact),
      air: r.air && {
        t: r.air.t,
        duration: r.air.duration,
        forward: r.air.forward,
        height: r.air.height,
        ramp: r.air.ramp,
        exitPitch: r.air.exitPitch,
        rot: r.air.rot.slice(),
      },
      impact: r.impact && { ...r.impact, id: prev?.impact?.id ?? t },
      // Rules 2 wipeouts (#148): the cause and how long the rider has been down. Rules 1 tapes
      // carry no field, so they stay as they were.
      ...(r.ruleset.falls && { down: r.down ? { ...r.down } : null }),
      // The slipstream tow (#146), under rules with a slipstream only.
      ...(r.ruleset.slipstream && { tow: r.tow }),
      actors,
      collected: this.gems.reduce((mask, g, i) => (g.collected ? mask | (1 << i) : mask), 0),
      fired: r.fired,
      hits: r.hits,
      score: r.score,
      impacts:
        r.phase === 'range' || r.phase === 'leaving' ? r.impacts.map((hit) => hit && { ...hit }) : null,
      seconds: environment.seconds,
      drift: environment.drift ?? 0,
      mode: environment.mode,
    }
    if (prev?.t === t) this.frames.pop()
    this.frames.push(frame)
    this.mark(r, prev, move)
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
    if (r.phase !== 'ski') return
    if (prev.phase !== 'ski') add('start', 'Leg ' + (r.next + 1), 0, 6)
    if (r.down && !prev.down) add('fall', 'Wipeout', 1.2, 2.2)
    if (r.air) {
      if (move && prev.air?.rot.at(-1) !== move) {
        const last = this.moments.at(-1)
        if (last.type === 'jump' && at - last.at < 0.45) this.moments.pop()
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
  sample(time) {
    const frames = this.frames
    if (!frames.length) return null
    const t = clamp(time, 0, frames.at(-1).t)
    let lo = 0,
      hi = frames.length
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1
      if (frames[mid].t <= t) lo = mid
      else hi = mid
    }
    const a = frames[lo],
      b = frames[lo + 1] ?? a
    // A fork changes the coordinate origin. Never lerp across origins or
    // through a shooting stop, even when scrubbing in reverse.
    const f = a === b || a.line !== b.line || a.phase !== b.phase ? 0 : (t - a.t) / (b.t - a.t)
    const weather = a.mode === b.mode ? f : 0
    const state = {
      ...unpack(skierFields, a.skier, b.skier, f),
      course: this.course,
      phase: a.phase,
      next: a.next,
      line: a.line,
      ramp: a.ramp,
      approach: a.approach,
      launchReady: a.launchReady,
      boosting: a.boosting,
      score: a.score,
      hits: a.hits,
      weight: { value: mix(a.lean, b.lean, f), velocity: mix(a.transfer, b.transfer, f) },
      contact: a.snow && readSnow(a.snow, b.snow, f),
      air: a.air && { ...a.air, t: Math.min(a.air.duration, a.air.t + t - a.t) },
      impact: a.impact && { ...a.impact, t: a.impact.t + t - a.t },
      ...('down' in a && { down: a.down && { ...a.down, t: a.down.t + t - a.t } }),
      ...('tow' in a && { tow: mix(a.tow, b.tow, f) }),
      impacts: a.impacts,
      actors: readActors(a.actors, b.actors, f),
      collected: a.collected,
      seconds: mix(a.seconds, b.seconds, weather),
      mode: a.mode,
      drift: mix(a.drift, b.drift, weather),
    }
    return state
  }
}

export class Playback {
  constructor(tape, fromStart = false) {
    this.tape = tape
    this.duration = tape.duration
    this.playing = true
    this.rate = fromStart ? 1 : 0.5
    this.loop = null
    this.seek(fromStart ? 0 : this.duration - 8)
  }
  seek(t) {
    this.position = clamp(t, 0, this.duration)
    if (this.loop && (t < this.loop.start || t > this.loop.end)) this.loop = null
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
  highlight(moment) {
    this.loop = this.clip(moment.start, moment.end)
    this.seek(moment.start)
    this.playing = true
  }
  toggleLoop() {
    if (this.loop) {
      this.loop = null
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
