import { clamp, mix } from './terrain.js'
import { moves } from './freestyle.js'

// Record the presentation state at physics ticks, independent of display FPS.
// The terrain, rigs and course objects stay in the world. No video buffers,
// key re-simulation, scoring callbacks or writes to the live race on playback.
export const frameTime = 1 / 60
// Rivals in a heat (#56) are captured at RIVAL_RATE and at the same cuts as the player. Beyond
// FAR metres of the player only where they are is kept, enough for a marker.
export const RIVAL_RATE = 30
export const FAR = 300
// The version writeTape puts in a buffer; readTape refuses any other.
export const TAPE_FORMAT = 1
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
const skierIndex = Object.fromEntries(skierFields.map((k, i) => [k, i]))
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
const snowIndex = Object.fromEntries(snowFields.map((k, i) => [k, i]))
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

// One rider's presentation state at time t, as a frame stores it. prev is the rider's previous
// capture, which carries a landing's id across frames.
function capture(r, prev, t) {
  return {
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
  }
}

// The rider state between captures a and b, f of the way from a, at time t. Shaped like the
// race state that motion(), the rig pose and the world's placement read, in the key order replay
// fingerprints have always seen.
function restore(a, b, f, t, course) {
  return {
    ...unpack(skierFields, a.skier, b.skier, f),
    course,
    phase: a.phase,
    next: a.next,
    line: a.line,
    ramp: a.ramp,
    approach: a.approach,
    launchReady: a.launchReady,
    boosting: a.boosting,
    weight: { value: mix(a.lean, b.lean, f), velocity: mix(a.transfer, b.transfer, f) },
    contact: a.snow && readSnow(a.snow, b.snow, f),
    air: a.air && { ...a.air, t: Math.min(a.air.duration, a.air.t + t - a.t) },
    impact: a.impact && { ...a.impact, t: a.impact.t + t - a.t },
  }
}

// A fork changes the coordinate origin. Never lerp across origins or through a shooting stop,
// even when scrubbing in reverse.
const between = (a, b, t) =>
  a === b || a.line !== b.line || a.phase !== b.phase ? 0 : (t - a.t) / (b.t - a.t)

// Columns of typed arrays grown in fixed chunks, so a long heat never doubles its allocation.
// A column is a typed array constructor, or [constructor, scale] to keep value / scale rounded
// in an integer type.
const CHUNK = 512
class Columns {
  constructor(spec) {
    this.spec = spec
    this.scale = Object.fromEntries(Object.entries(spec).map(([k, c]) => [k, Array.isArray(c) ? c[1] : 0]))
    this.chunks = []
    this.length = 0
  }
  type(key) {
    const c = this.spec[key]
    return Array.isArray(c) ? c[0] : c
  }
  add() {
    if (this.length === this.chunks.length * CHUNK)
      this.chunks.push(Object.fromEntries(Object.keys(this.spec).map((k) => [k, new (this.type(k))(CHUNK)])))
    return this.length++
  }
  get(key, i) {
    const value = this.chunks[(i / CHUNK) | 0][key][i % CHUNK]
    return this.scale[key] ? value * this.scale[key] : value
  }
  set(key, i, value) {
    const scale = this.scale[key]
    this.chunks[(i / CHUNK) | 0][key][i % CHUNK] = scale
      ? clamp(Math.round(value / scale), -32767, 32767)
      : value
  }
  get bytes() {
    let n = 0
    for (const chunk of this.chunks) for (const column of Object.values(chunk)) n += column.byteLength
    return n
  }
  // One typed array per column as stored, trimmed to length.
  columns() {
    return Object.fromEntries(
      Object.keys(this.spec).map((k) => {
        const out = new (this.type(k))(this.length)
        for (let c = 0; c < this.chunks.length; c++)
          out.set(this.chunks[c][k].subarray(0, Math.min(CHUNK, this.length - c * CHUNK)), c * CHUNK)
        return [k, out]
      }),
    )
  }
  static from(spec, columns, length) {
    const store = new Columns(spec)
    for (let i = 0; i < length; i++) store.add()
    for (const k of Object.keys(spec))
      for (let c = 0; c < store.chunks.length; c++)
        store.chunks[c][k].set(columns[k].subarray(c * CHUNK, Math.min(length, (c + 1) * CHUNK)))
    return store
  }
}

const PHASES = ['count', 'ski', 'range', 'leaving', 'done']
// Where a rival is: every row has these.
const baseColumns = {
  t: Float64Array,
  d: Float32Array,
  x: Float32Array,
  phase: Uint8Array,
  line: Int8Array,
  detail: Int32Array,
}
// How a rival within FAR of the player is posed: a detail row per near base row, holding what
// motion() and the world's placement read, in 16 bits where the range is known. UNIT covers
// ±4 in steps of 1/8192, METRES ±128 in steps of 1/256.
const UNIT = [Int16Array, 1 / 8192]
const METRES = [Int16Array, 1 / 256]
const poseColumns = {
  v: METRES,
  speed: METRES,
  stanceSpeed: METRES,
  grade: UNIT,
  elapsed: Float32Array,
  lift: METRES,
  turn: UNIT,
  tuck: UNIT,
  edgeChange: UNIT,
  bend: UNIT,
  boostFlash: UNIT,
  braking: UNIT,
}
const snowColumns = {
  powder: UNIT,
  slip: UNIT,
  sink: UNIT,
  split: UNIT,
  tip: UNIT,
  bias: UNIT,
  roughness: UNIT,
  pressure: UNIT,
}
const detailColumns = {
  ...poseColumns,
  lean: UNIT,
  transfer: METRES,
  ...Object.fromEntries(Object.entries(snowColumns).map(([k, c]) => ['snow.' + k, c])),
  flex: UNIT,
  velocity: METRES,
  spine: UNIT,
  next: Int8Array,
  ramp: Int16Array,
  approach: Int16Array,
  flags: Uint8Array,
  flight: Int32Array,
  // Rules 2 wipeouts (#148): a fall row while the rider is down, else -1.
  down: Int16Array,
}
// A fall: a row per detail row where the rider is down. cause indexes the track's causes.
const fallColumns = { cause: Int8Array, t: Float32Array, recovery: Float32Array }
// A jump or a landing: a flight row per detail row that has either.
const airFields = ['t', 'duration', 'forward', 'height', 'exitPitch']
const impactFields = ['t', 'speed', 'side']
const flightColumns = {
  ...Object.fromEntries(airFields.map((k) => ['air.' + k, Float32Array])),
  ...Object.fromEntries(impactFields.map((k) => ['impact.' + k, Float32Array])),
  tricks: Int8Array,
  rot: Int16Array,
}
const SNOW = 1,
  AIR = 2,
  KICKER = 4,
  IMPACT = 8,
  STOMP = 16,
  READY = 32,
  BOOST = 64,
  // The race has wipeouts (rules 2), so its rows carry down, as the player's frames do.
  FALLS = 128

// A rival's recording: its base, detail and flight rows and the trick lists its jumps used.
function rivalTrack(id) {
  return {
    id,
    base: new Columns(baseColumns),
    detail: new Columns(detailColumns),
    flight: new Columns(flightColumns),
    falls: new Columns(fallColumns),
    rots: [],
    causes: [],
  }
}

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
    this.moments = []
    this.duration = 0
    this.nextSample = 0
    this.nextTurn = 0
    this.nextBumps = 0
    this.seed = heat?.seed ?? null
    this.riders = heat ? heat.riders.map((r) => r.id) : []
    this.rivals = []
    // Recording only: the live riders and where they were last captured.
    this.live = []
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
    for (const rival of this.live) this.recordRival(rival, r, t, force)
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
      ...capture(r, prev, t),
      // Rules 2 wipeouts (#148): the cause and how long the rider has been down. Rules 1 tapes
      // carry no field, so they stay as they were.
      ...(r.ruleset.falls && { down: r.down ? { ...r.down } : null }),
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
  // One rival at time t: a row at RIVAL_RATE, and at once when its phase, line, ramp, air,
  // trick or distance band changes.
  recordRival(rival, viewer, t, force) {
    const r = rival.rider.race
    const { base, detail, flight, rots } = rival.track
    const far = Math.abs(r.d - viewer.d) > FAR
    const state = {
      phase: PHASES.indexOf(r.phase),
      line: r.line ? this.glades.get(r.line) : -1,
      far,
      ramp: !far && r.ramp ? rival.items.get(r.ramp) : -1,
      air: !far && !!r.air,
      move: (!far && r.air?.rot.at(-1)) || null,
      down: !far && !!r.down,
    }
    const last = rival.last
    const cut = !last || Object.keys(state).some((k) => state[k] !== last[k])
    if (!force && !cut && t < rival.due) return
    rival.due = (Math.floor(t * RIVAL_RATE) + 1) / RIVAL_RATE
    rival.last = state
    // A second capture at the same moment replaces the first.
    let i = base.length - 1
    if (i >= 0 && base.get('t', i) === t) {
      const j = base.get('detail', i)
      if (j >= 0) {
        if (detail.get('flight', j) >= 0) flight.length--
        if (detail.get('down', j) >= 0) rival.track.falls.length--
        detail.length--
      }
    } else i = base.add()
    base.set('t', i, t)
    base.set('d', i, r.d)
    base.set('x', i, r.x)
    base.set('phase', i, state.phase)
    base.set('line', i, state.line)
    base.set('detail', i, far ? -1 : detail.length)
    if (far) return
    const j = detail.add()
    for (const k in poseColumns) detail.set(k, j, r[k])
    detail.set('lean', j, r.weight.value)
    detail.set('transfer', j, r.weight.velocity)
    let flags = (r.launchReady ? READY : 0) | (r.boosting ? BOOST : 0) | (r.ruleset.falls ? FALLS : 0)
    let fall = -1
    if (r.down) {
      const { falls, causes } = rival.track
      let cause = causes.indexOf(r.down.cause)
      if (cause < 0) cause = causes.push(r.down.cause) - 1
      fall = falls.add()
      falls.set('cause', fall, cause)
      falls.set('t', fall, r.down.t)
      falls.set('recovery', fall, r.down.recovery)
    }
    detail.set('down', j, fall)
    if (r.contact) {
      flags |= SNOW
      for (const k in snowColumns) detail.set('snow.' + k, j, r.contact[k])
      detail.set('flex', j, r.contact.legs.value)
      detail.set('velocity', j, r.contact.legs.velocity)
      detail.set('spine', j, r.contact.body.value)
    }
    let f = -1
    if (r.air || r.impact) {
      f = flight.add()
      flight.set('rot', f, -1)
    }
    if (r.air) {
      flags |= AIR | (r.air.ramp ? KICKER : 0)
      for (const k of airFields) flight.set('air.' + k, f, r.air[k] ?? NaN)
      const prior = rots.at(-1)
      if (!prior || prior.length !== r.air.rot.length || (prior.at(-1)?.source ?? null) !== state.move)
        rots.push(r.air.rot.map((m) => ({ ...m, source: m })))
      flight.set('rot', f, rots.length - 1)
    }
    if (r.impact) {
      flags |= IMPACT | (r.impact.stomp ? STOMP : 0)
      for (const k of impactFields) flight.set('impact.' + k, f, r.impact[k])
      flight.set('tricks', f, r.impact.tricks)
    }
    detail.set('next', j, r.next)
    detail.set('ramp', j, state.ramp)
    detail.set('approach', j, r.approach ? rival.items.get(r.approach) : -1)
    detail.set('flags', j, flags)
    detail.set('flight', j, f)
  }
  // A rival's row i as a capture: what restore() reads. Fields a rival's pose does not read
  // stay 0.
  rivalRow(track, i) {
    const { base, detail, flight, falls, rots, causes } = track
    const skier = new Float32Array(skierFields.length)
    skier[0] = base.get('d', i)
    skier[1] = base.get('x', i)
    const line = base.get('line', i)
    const row = {
      t: base.get('t', i),
      phase: PHASES[base.get('phase', i)],
      line: line >= 0 ? this.course.glades[line] : null,
      far: true,
      next: 0,
      ramp: null,
      approach: null,
      launchReady: false,
      boosting: false,
      skier,
      lean: 0,
      transfer: 0,
      snow: null,
      air: null,
      impact: null,
    }
    const j = base.get('detail', i)
    if (j < 0) return row
    for (const k in poseColumns) skier[skierIndex[k]] = detail.get(k, j)
    const flags = detail.get('flags', j)
    const item = (key) => {
      const n = detail.get(key, j)
      return n >= 0 ? this.items[n] : null
    }
    Object.assign(row, {
      far: false,
      next: detail.get('next', j),
      ramp: item('ramp'),
      approach: item('approach'),
      launchReady: !!(flags & READY),
      boosting: !!(flags & BOOST),
      lean: detail.get('lean', j),
      transfer: detail.get('transfer', j),
    })
    if (flags & FALLS) {
      const k = detail.get('down', j)
      row.down =
        k < 0
          ? null
          : { cause: causes[falls.get('cause', k)], t: falls.get('t', k), recovery: falls.get('recovery', k) }
    }
    if (flags & SNOW) {
      const values = new Float32Array(snowFields.length)
      for (const k in snowColumns) values[snowIndex[k]] = detail.get('snow.' + k, j)
      row.snow = {
        values,
        flex: detail.get('flex', j),
        velocity: detail.get('velocity', j),
        spine: detail.get('spine', j),
      }
    }
    const f = detail.get('flight', j)
    if (flags & AIR) {
      row.air = Object.fromEntries(airFields.map((k) => [k, flight.get('air.' + k, f)]))
      if (Number.isNaN(row.air.exitPitch)) row.air.exitPitch = undefined
      row.air.ramp = !!(flags & KICKER)
      row.air.rot = rots[flight.get('rot', f)].map(({ type, t, end, side }) => ({ type, t, end, side }))
    }
    if (flags & IMPACT) {
      row.impact = Object.fromEntries(impactFields.map((k) => [k, flight.get('impact.' + k, f)]))
      row.impact.stomp = !!(flags & STOMP)
      row.impact.tricks = flight.get('tricks', f)
    }
    return row
  }
  // A rival's state at time t, shaped like a race state, with lateral and far beside it. Far
  // states only say where the rider is.
  sampleRival(track, t) {
    const n = track.base.length
    if (!n) return null
    let lo = 0,
      hi = n
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1
      if (track.base.get('t', mid) <= t) lo = mid
      else hi = mid
    }
    const a = this.rivalRow(track, lo)
    const b = lo + 1 < n ? this.rivalRow(track, lo + 1) : a
    const f = a.far !== b.far ? 0 : clamp(between(a, b, t), 0, 1)
    const state = restore(a, b, f, Math.max(t, a.t), this.course)
    return {
      ...state,
      ...('down' in a && { down: a.down && { ...a.down, t: a.down.t + Math.max(t, a.t) - a.t } }),
      id: track.id,
      far: a.far,
      lateral: state.x + (state.line?.offset(state.d) ?? 0),
    }
  }
  // Bytes of typed arrays the rival tracks hold.
  get rivalBytes() {
    return this.rivals.reduce((n, r) => n + r.base.bytes + r.detail.bytes + r.flight.bytes + r.falls.bytes, 0)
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
    const f = between(a, b, t)
    const weather = a.mode === b.mode ? f : 0
    const { weight, contact, air, impact, ...pose } = restore(a, b, f, t, this.course)
    const state = {
      ...pose,
      score: a.score,
      hits: a.hits,
      weight,
      contact,
      air,
      impact,
      ...('down' in a && { down: a.down && { ...a.down, t: a.down.t + t - a.t } }),
      impacts: a.impacts,
      actors: readActors(a.actors, b.actors, f),
      collected: a.collected,
      seconds: mix(a.seconds, b.seconds, weather),
      mode: a.mode,
      drift: mix(a.drift, b.drift, weather),
    }
    // One state per rival, in rider order, from its own rows; never from the live race.
    if (this.rivals.length) state.rivals = this.rivals.map((track) => this.sampleRival(track, t))
    return state
  }
}

// A tape as one ArrayBuffer: "GRTP", the format version, the length of a JSON header, the
// header, then the typed arrays it points at. Course features, glades and wildlife are stored
// as indices into the race the tape is read against, which must be on the same course with the
// same seed.
const MAGIC = 0x50545247
// What the race rolled, so a tape is never read against another seed's wildlife. Wildlife poses
// keep nested objects as the reading race's own, as the tape in memory shares them with its race.
const wildlife = (tape) =>
  tape.actors
    .map((a) => [a.species ?? a.kind ?? '', Math.round(a.d ?? a.start ?? 0)])
    .concat([[tape.items.length]])
export function writeTape(tape) {
  const arrays = []
  const refs = new Map()
  tape.course.glades.forEach((g, i) => refs.set(g, { $glade: i }))
  tape.items.forEach((item, i) => refs.set(item, { $item: i }))
  tape.actors.forEach((a, i) => refs.set(a, { $actor: i }))
  const blob = (array) => {
    arrays.push(array)
    return { $array: arrays.length - 1 }
  }
  const encode = (value, seen = new Set()) => {
    if (value === undefined) return { $undefined: 1 }
    // JSON writes neither infinities, NaN nor the sign of zero.
    if (typeof value === 'number' && (!Number.isFinite(value) || Object.is(value, -0)))
      return { $number: Object.is(value, -0) ? '-0' : String(value) }
    if (value === null || typeof value !== 'object') return value
    if (refs.has(value)) return refs.get(value)
    if (ArrayBuffer.isView(value)) return blob(value)
    if (seen.has(value)) throw new Error('A replay frame refers to itself')
    seen.add(value)
    // A range's impacts can have holes, where a target is not yet hit.
    const out = Array.isArray(value)
      ? Array.from({ length: value.length }, (_, i) => (i in value ? encode(value[i], seen) : { $hole: 1 }))
      : Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encode(v, seen)]))
    seen.delete(value)
    return out
  }
  // A wildlife pose copies its source; nested objects are the source's own.
  const pose = (source, p) =>
    Object.fromEntries(
      Object.entries(p).map(([k, v]) => [
        k,
        v !== null && typeof v === 'object' ? { $source: k } : encode(v),
      ]),
    )
  const frames = tape.frames.map(({ actors, ...frame }) => ({
    ...encode(frame),
    actors: actors.map(({ source, pose: p }) => ({ source: refs.get(source).$actor, pose: pose(source, p) })),
  }))
  const store = (columns) => ({ length: columns.length, columns: encode(columns.columns()) })
  const tracks = tape.rivals.map(({ id, base, detail, flight, falls, rots, causes }) => ({
    id,
    causes,
    falls: store(falls),
    base: store(base),
    detail: store(detail),
    flight: store(flight),
    rots: rots.map((list) => list.map(({ type, t, end, side }) => ({ type, t, end, side }))),
  }))
  const header = new TextEncoder().encode(
    JSON.stringify({
      course: tape.course.id,
      duration: tape.duration,
      nextSample: tape.nextSample,
      nextTurn: tape.nextTurn,
      nextBumps: tape.nextBumps,
      seed: tape.seed,
      riders: tape.riders,
      rules: tape.rules,
      wildlife: wildlife(tape),
      moments: tape.moments,
      frames,
      rivals: tracks,
      arrays: arrays.map((a) => ({ type: a.constructor.name, length: a.length })),
    }),
  )
  const align = (n, to) => Math.ceil(n / to) * to
  let size = align(12 + header.length, 8)
  const offsets = arrays.map((a) => {
    const at = size
    size = align(size + a.byteLength, 8)
    return at
  })
  const buffer = new ArrayBuffer(size)
  const view = new DataView(buffer)
  view.setUint32(0, MAGIC, true)
  view.setUint32(4, TAPE_FORMAT, true)
  view.setUint32(8, header.length, true)
  new Uint8Array(buffer, 12, header.length).set(header)
  arrays.forEach((a, i) =>
    new Uint8Array(buffer, offsets[i], a.byteLength).set(
      new Uint8Array(a.buffer, a.byteOffset, a.byteLength),
    ),
  )
  return buffer
}

const arrayTypes = { Float32Array, Float64Array, Int8Array, Int16Array, Int32Array, Uint8Array }
export function readTape(buffer, race) {
  const view = new DataView(buffer)
  if (view.getUint32(0, true) !== MAGIC) throw new Error('Not a replay tape')
  const format = view.getUint32(4, true)
  if (format !== TAPE_FORMAT) throw new Error(`Replay tape format ${format}; this build reads ${TAPE_FORMAT}`)
  const length = view.getUint32(8, true)
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 12, length)))
  if (header.course !== race.course.id) throw new Error(`Replay of ${header.course}, not ${race.course.id}`)
  const tape = new ReplayTape(race)
  if (header.rules !== tape.rules)
    throw new Error(
      'Replay recorded under rules ' + header.rules + '; read it against a race on the same rules',
    )
  if (JSON.stringify(wildlife(tape)) !== JSON.stringify(header.wildlife))
    throw new Error('Replay recorded with another wildlife roll; read it against a race with the same seed')
  let at = Math.ceil((12 + length) / 8) * 8
  const arrays = header.arrays.map(({ type, length: n }) => {
    const Type = arrayTypes[type]
    const array = new Type(buffer.slice(at, at + n * Type.BYTES_PER_ELEMENT))
    at = Math.ceil((at + array.byteLength) / 8) * 8
    return array
  })
  const decode = (value) => {
    if (value === null || typeof value !== 'object') return value
    if (Array.isArray(value)) {
      const out = new Array(value.length)
      value.forEach((v, i) => v?.$hole === undefined && (out[i] = decode(v)))
      return out
    }
    if ('$undefined' in value) return undefined
    if ('$number' in value) return Number(value.$number)
    if ('$glade' in value) return race.course.glades[value.$glade]
    if ('$item' in value) return race.items[value.$item]
    if ('$actor' in value) return tape.actors[value.$actor]
    // A copy, so two reads of one tape share no typed arrays.
    if ('$array' in value) return arrays[value.$array].slice()
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, decode(v)]))
  }
  tape.frames = header.frames.map(({ actors, ...frame }) => ({
    ...decode(frame),
    actors: actors.map(({ source, pose }) => {
      const from = tape.actors[source]
      return {
        source: from,
        pose: Object.fromEntries(
          Object.entries(pose).map(([k, v]) => [k, v?.$source !== undefined ? from[v.$source] : decode(v)]),
        ),
      }
    }),
  }))
  Object.assign(tape, {
    moments: header.moments,
    duration: header.duration,
    nextSample: header.nextSample,
    nextTurn: header.nextTurn,
    nextBumps: header.nextBumps,
    seed: header.seed,
    riders: header.riders,
  })
  const store = (spec, { columns, length: n }) => Columns.from(spec, decode(columns), n)
  tape.rivals = header.rivals.map(({ id, base, detail, flight, falls, rots, causes }) => ({
    id,
    causes,
    // Tapes written before falls were recorded have no fall table.
    falls: falls ? store(fallColumns, falls) : new Columns(fallColumns),
    base: store(baseColumns, base),
    detail: store(detailColumns, detail),
    flight: store(flightColumns, flight),
    rots,
  }))
  return tape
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
