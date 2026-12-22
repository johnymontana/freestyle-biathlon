import { LOOP, exitHold, lateralOf, missPenalty, proneExit, rulesetOf } from '../race.js'
import { HEAT_CLOCK, STAGES, rangeSetup } from '../range-grades.js'
import { clamp } from '../terrain.js'
import {
  METRES,
  UNIT,
  between,
  poseColumns,
  restore,
  skierFields,
  skierIndex,
  snowColumns,
  snowFields,
  snowIndex,
} from './frames.js'

// Rivals in a heat (#56): typed-array tracks recorded beside the player's frames, and sampled
// as race states for playback.

// Rivals are captured at RIVAL_RATE and at the same cuts as the player. Beyond FAR metres of
// the player only where they are is kept, enough for a marker.
export const RIVAL_RATE = 30
export const FAR = 300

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
// motion() and the world's placement read, in 16 bits where the range is known. The pose and
// snow columns come from the player's field tables in ./frames.js.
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
}
// Rules 2 wipeouts (#148): a fall row per detail row where the rider is down, in detail order,
// so most rows cost nothing. row is the detail row; cause indexes the track's causes.
const fallColumns = { row: Int32Array, cause: Int8Array, t: Float32Array, recovery: Float32Array }
// The range (#166): the clocks that place a rider's rifle, as marks of [t, clock, cooldown] in
// one flat array, taken where a stint at a range or leaving one starts and wherever the clocks
// stop counting down as captures read them (a shot, a penalty): a heat holds a few dozen.
const atRange = (phase) => phase === 'range' || phase === 'leaving'
// The clocks mark k gives dt seconds on: the cooldown holds while leaving, as in Race.
const clocksAfter = (ranges, k, dt, phase) => ({
  clock: ranges[k + 1] - dt,
  cooldown: phase === 'leaving' ? ranges[k + 2] : Math.max(0, ranges[k + 2] - dt),
})
// A rider's range marks.
export const rangeMarks = () => []
// Drops the marks at time t, before a capture at t replaces the one there.
export function dropRange(ranges, t) {
  while (ranges.length && ranges[ranges.length - 3] === t) ranges.length -= 3
}
// Marks r's range clocks at tape time t when its stint at a range starts (wasAt: the capture
// before was at one) or they stop counting down.
export function markRange(ranges, r, t, wasAt) {
  if (!atRange(r.phase)) return
  const k = ranges.length - 3
  const due = wasAt && k >= 0 && clocksAfter(ranges, k, t - ranges[k], r.phase)
  if (due && Math.abs(due.clock - r.clock) <= 0.01 && Math.abs(due.cooldown - r.cooldown) <= 0.01) return
  ranges.push(t, r.clock, r.cooldown)
}
// The index of the last mark at or before t, or -3.
function markAt(ranges, t) {
  let lo = 0,
    hi = ranges.length / 3
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (ranges[mid * 3] <= t) lo = mid + 1
    else hi = mid
  }
  return (lo - 1) * 3
}
// The range clocks at time t in phase, or null where there is no mark.
export function rangeClocks(ranges, t, phase) {
  if (!atRange(phase)) return null
  const k = markAt(ranges, t)
  return k < 0 ? null : clocksAfter(ranges, k, t - ranges[k], phase)
}
// The clock at the last mark at or before t: leaving a range, the clock it was left on.
export const markClock = (ranges, t) => ranges[markAt(ranges, t) + 1] ?? 0
// Under the graded range, the penalty a rider leaving range next - 1 skates on the loop (#317),
// from the clock it left on: what is left after the exit hold, in whole misses.
export const heldFor = (from, next) =>
  Math.max(0, Math.round((from - exitHold - (next === 1 ? proneExit : 0)) / missPenalty) * missPenalty)
// Whether a tape's rules have the graded range.
export const gradedTape = (tape) => rulesetOf(tape.rules).range === 2
export const writeRanges = (ranges, encode) => encode(ranges)
// Tapes written before rifles were placed have no marks.
export const readRanges = (stored, decode) => (stored ? decode(stored) : rangeMarks())

// The row for detail row j in a table whose rows are in detail order (falls, aims), or -1.
function rowAt(table, j) {
  let lo = 0,
    hi = table.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (table.get('row', mid) < j) lo = mid + 1
    else hi = mid
  }
  return lo < table.length && table.get('row', lo) === j ? lo : -1
}
// Ranges under lanes (#264, rules 2): the rider's five-target mask, a row per base row where it
// changes, so a range costs a few rows. Tracks under other rules have no table, and tapes written
// before it read with every target standing.
const targetColumns = { row: Int32Array, mask: Uint8Array }
const maskOf = (targets) => targets?.reduce((mask, hit, n) => (hit ? mask | (1 << n) : mask), 0) ?? 0

// The mask at base row i: the last change at or before it.
function maskAt(targets, i) {
  let lo = 0,
    hi = targets.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (targets.get('row', mid) <= i) lo = mid + 1
    else hi = mid
  }
  return lo ? targets.get('mask', lo - 1) : 0
}

// The graded range (#327, ADR 0050), under its rules only; older tapes have neither table and pose
// rivals at a range as they did. aims: a row per detail row at a range, in detail order, with the
// breath's phase and the share of a hand-loaded spare still to load; the rest of rangePose follows
// from the course and the clocks. shots: each shot as it broke, near or far, with its range,
// target, whether it hit and where a hit landed in target units.
const aimColumns = { row: Int32Array, breath: [Int8Array, 1 / 127], load: [Int8Array, 1 / 127] }
const POINT = [Int16Array, 1 / 2048]
const shotColumns = { t: Float64Array, range: Int8Array, i: Int8Array, hit: Uint8Array, x: POINT, y: POINT }

// The shots r has fired since last asked, from its rangeLog (#326), each with its range. seen, kept
// by the caller, is how far the log has been read.
export const shotsSeen = () => ({ log: 0, shot: 0 })
export function newShots(r, seen) {
  const out = []
  for (; seen.log < r.rangeLog.length; seen.log++, seen.shot = 0) {
    const { range, shots } = r.rangeLog[seen.log]
    while (seen.shot < shots.length) out.push({ range, ...shots[seen.shot++] })
    if (seen.log === r.rangeLog.length - 1) break
  }
  return out
}

// A rival's rangePose (Race.rangePose, #321) at a row: its breath and loading from aim row k, the
// rest from the course's grade and the clock the range was left on.
function rangePoseOf(tape, track, k, row) {
  const leaving = row.phase === 'leaving'
  const i = leaving ? row.next - 1 : row.next
  const exit = leaving ? exitHold + (i === 0 ? proneExit : 0) : 0
  const penalty = leaving ? heldFor(markClock(track.ranges, row.t), row.next) : 0
  return {
    stage: STAGES[i],
    start: HEAT_CLOCK,
    exit: exit + penalty,
    stay: exit - (penalty > 0 ? 2 * LOOP.skate : 0),
    bolt: rangeSetup(tape.course, i).bolt,
    breath: track.aims.get('breath', k),
    load: track.aims.get('load', k),
  }
}
// A rival's shots up to tape time t, at range i when given: [{ t, range, i, hit, x, y }].
export function rivalShots(track, t, range = null) {
  const out = []
  const { shots } = track
  for (let k = 0; k < (shots?.length ?? 0) && shots.get('t', k) <= t; k++) {
    const shot = Object.fromEntries(Object.keys(shotColumns).map((key) => [key, shots.get(key, k)]))
    if (range === null || shot.range === range) out.push({ ...shot, hit: !!shot.hit })
  }
  return out
}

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
export function rivalTrack(id) {
  return {
    id,
    base: new Columns(baseColumns),
    detail: new Columns(detailColumns),
    flight: new Columns(flightColumns),
    falls: new Columns(fallColumns),
    ranges: rangeMarks(),
    rots: [],
    causes: [],
  }
}

// One rival at time t: a row at RIVAL_RATE, and at once when its phase, line, ramp, air,
// trick or distance band changes.
export function recordRival(tape, rival, viewer, t, force) {
  const r = rival.rider.race
  const { base, detail, flight, rots } = rival.track
  const far = Math.abs(r.d - viewer.d) > FAR
  const state = {
    phase: PHASES.indexOf(r.phase),
    line: r.line ? tape.glades.get(r.line) : -1,
    far,
    ramp: !far && r.ramp ? rival.items.get(r.ramp) : -1,
    air: !far && !!r.air,
    move: (!far && r.air?.rot.at(-1)) || null,
    down: !far && !!r.down,
    // Playback shows no targets for a far rival, so its hits neither cut rows nor add changes.
    mask: !far && r.ruleset.lanes ? maskOf(r.targets) : 0,
  }
  // Shots are kept as they break, whether or not a row is due.
  if (r.rangeLog) {
    const shots = (rival.track.shots ??= new Columns(shotColumns))
    for (const s of newShots(r, (rival.seen ??= shotsSeen()))) {
      const k = shots.add()
      const at = (s.hit && s.at) || { x: 0, y: 0 }
      for (const [key, v] of Object.entries({ t, range: s.range, i: s.i, hit: +s.hit, x: at.x, y: at.y }))
        shots.set(key, k, v)
    }
  }
  const last = rival.last
  const cut = !last || Object.keys(state).some((k) => state[k] !== last[k])
  if (!force && !cut && t < rival.due) return
  rival.due = (Math.floor(t * RIVAL_RATE) + 1) / RIVAL_RATE
  rival.last = state
  // A second capture at the same moment replaces the first.
  let i = base.length - 1
  const { ranges } = rival.track
  if (i >= 0 && base.get('t', i) === t) {
    dropRange(ranges, t)
    const j = base.get('detail', i)
    if (j >= 0) {
      const f = detail.get('flight', j)
      if (f >= 0) {
        // The trick list the replaced row added goes with it, unless an earlier jump row uses it.
        const k = flight.get('rot', f)
        let g = f - 1
        while (g >= 0 && flight.get('rot', g) < 0) g--
        if (k >= 0 && k === rots.length - 1 && (g < 0 || flight.get('rot', g) !== k)) rots.pop()
        flight.length--
      }
      for (const table of [rival.track.falls, rival.track.aims])
        if (table?.length && table.get('row', table.length - 1) === j) table.length--
      detail.length--
    }
  } else i = base.add()
  base.set('t', i, t)
  base.set('d', i, r.d)
  base.set('x', i, r.x)
  base.set('phase', i, state.phase)
  base.set('line', i, state.line)
  base.set('detail', i, far ? -1 : detail.length)
  if (r.ruleset.lanes) {
    const targets = (rival.track.targets ??= new Columns(targetColumns))
    // A replaced row's change goes with it.
    if (targets.length && targets.get('row', targets.length - 1) === i) targets.length--
    if (state.mask !== (targets.length ? targets.get('mask', targets.length - 1) : 0)) {
      const k = targets.add()
      targets.set('row', k, i)
      targets.set('mask', k, state.mask)
    }
  }
  markRange(ranges, r, t, i > 0 && atRange(PHASES[base.get('phase', i - 1)]))
  if (far) return
  const j = detail.add()
  for (const k in poseColumns) detail.set(k, j, r[k])
  detail.set('lean', j, r.weight.value)
  detail.set('transfer', j, r.weight.velocity)
  let flags = (r.launchReady ? READY : 0) | (r.boosting ? BOOST : 0) | (r.ruleset.falls ? FALLS : 0)
  if (r.down) {
    const { falls, causes } = rival.track
    let cause = causes.indexOf(r.down.cause)
    if (cause < 0) cause = causes.push(r.down.cause) - 1
    const fall = falls.add()
    falls.set('row', fall, j)
    falls.set('cause', fall, cause)
    falls.set('t', fall, r.down.t)
    falls.set('recovery', fall, r.down.recovery)
  }
  if (r.rangePose) {
    const aims = (rival.track.aims ??= new Columns(aimColumns))
    const k = aims.add()
    aims.set('row', k, j)
    aims.set('breath', k, r.rangePose.breath)
    aims.set('load', k, r.rangePose.load)
  }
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
function rivalRow(tape, track, i) {
  const { base, detail, flight, falls, ranges, rots, causes } = track
  const skier = new Float32Array(skierFields.length)
  skier[0] = base.get('d', i)
  skier[1] = base.get('x', i)
  const line = base.get('line', i)
  const row = {
    t: base.get('t', i),
    phase: PHASES[base.get('phase', i)],
    line: line >= 0 ? tape.course.glades[line] : null,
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
    return n >= 0 ? tape.items[n] : null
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
    const k = rowAt(falls, j)
    row.down =
      k < 0
        ? null
        : { cause: causes[falls.get('cause', k)], t: falls.get('t', k), recovery: falls.get('recovery', k) }
  }
  Object.assign(row, rangeClocks(ranges, row.t, row.phase))
  const aim = track.aims ? rowAt(track.aims, j) : -1
  if (aim >= 0) row.rangePose = rangePoseOf(tape, track, aim, row)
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
export function sampleRival(tape, track, t) {
  const n = track.base.length
  if (!n) return null
  let lo = 0,
    hi = n
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1
    if (track.base.get('t', mid) <= t) lo = mid
    else hi = mid
  }
  const a = rivalRow(tape, track, lo)
  const b = lo + 1 < n ? rivalRow(tape, track, lo + 1) : a
  const f = a.far !== b.far ? 0 : clamp(between(a, b, t), 0, 1)
  const state = restore(a, b, f, Math.max(t, a.t), tape.course)
  const mask = track.targets && !a.far ? maskAt(track.targets, lo) : -1
  return {
    ...state,
    ...('down' in a && { down: a.down && { ...a.down, t: a.down.t + Math.max(t, a.t) - a.t } }),
    ...(mask >= 0 && { targets: Array.from({ length: 5 }, (_, n) => !!(mask & (1 << n))) }),
    id: track.id,
    far: a.far,
    lateral: lateralOf(state),
    // The penalty loop (#317), under the graded range only, so older tapes sample as they did.
    ...(state.phase === 'leaving' &&
      gradedTape(tape) && { penalty: heldFor(markClock(track.ranges, t), state.next) }),
  }
}

// A track as JSON-ready columns for writeTape; encode turns its typed arrays into references.
export function writeTrack(track, encode) {
  const { id, base, detail, flight, falls, ranges, targets, aims, shots, rots, causes } = track
  const store = (columns) => ({ length: columns.length, columns: encode(columns.columns()) })
  return {
    id,
    causes,
    falls: store(falls),
    ranges: writeRanges(ranges, encode),
    ...(targets && { targets: store(targets) }),
    ...(aims && { aims: store(aims) }),
    ...(shots && { shots: store(shots) }),
    base: store(base),
    detail: store(detail),
    flight: store(flight),
    rots: rots.map((list) => list.map(({ type, t, end, side }) => ({ type, t, end, side }))),
  }
}

// A track from writeTrack's output; decode resolves its references.
export function readTrack(track, decode) {
  const { id, base, detail, flight, falls, ranges, targets, aims, shots, rots, causes } = track
  const store = (spec, { columns, length }) => Columns.from(spec, decode(columns), length)
  return {
    id,
    causes,
    // Tapes written before falls were recorded have no fall table.
    falls: falls ? store(fallColumns, falls) : new Columns(fallColumns),
    ranges: readRanges(ranges, decode),
    ...(targets && { targets: store(targetColumns, targets) }),
    ...(aims && { aims: store(aimColumns, aims) }),
    ...(shots && { shots: store(shotColumns, shots) }),
    base: store(baseColumns, base),
    detail: store(detailColumns, detail),
    flight: store(flightColumns, flight),
    rots,
  }
}

// Bytes of typed arrays a track holds.
export const trackBytes = (track) =>
  ['base', 'detail', 'flight', 'falls', 'targets', 'aims', 'shots'].reduce(
    (n, table) => n + (track[table]?.bytes ?? 0),
    0,
  )
