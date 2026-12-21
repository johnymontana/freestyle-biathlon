import { ReplayTape } from '../replay.js'
import { readRanges, readTrack, writeRanges, writeTrack } from './rivals.js'

// The version writeTape puts in a buffer; readTape refuses any other.
export const TAPE_FORMAT = 1

// A tape as one ArrayBuffer: "GRTP", the format version, the length of a JSON header, the
// header, then the typed arrays it points at. Course features, glades and wildlife are stored
// as indices into the race the tape is read against, which must be on the same course with the
// same seed.
const MAGIC = 0x50545247
// Arrays start on 8-byte boundaries, the first after the 12-byte preamble and the header.
const align8 = (n) => Math.ceil(n / 8) * 8
const arraysAt = (headerLength) => align8(12 + headerLength)
// What the race rolled, so a tape is never read against another seed's wildlife. Wildlife poses
// keep nested objects as the reading race's own, as the tape in memory shares them with its race.
const wildlife = (tape) =>
  tape.actors
    .map((a) => [a.species ?? a.kind ?? '', Math.round(a.d ?? a.start ?? 0)])
    .concat([[tape.items.length]])

// A rider can renew the same intent several times a second. Keep each step of its
// explanation once. The optional columns leave old tapes and intent readers intact.
function decisions(tape) {
  // Legacy tapes can lack either log. A surprise can also stand alone
  // without any steering decision, so keep the two columns independent.
  const intents = tape.intents ?? []
  const reasons = tape.reasons ?? []
  if (!reasons.length && !intents.some((it) => it.because)) return { intents }
  const steps = []
  const ids = new Map()
  const pack = (path) =>
    path?.map((step) => {
      const key = JSON.stringify(step)
      if (!ids.has(key)) ids.set(key, steps.push(step) - 1)
      return ids.get(key)
    })
  return {
    intents: intents.map(({ because, ...it }) => it),
    because: intents.map((it) => pack(it.because)),
    reasons: reasons.map((row) => ({ ...row, path: pack(row.path) })),
    steps,
    names: tape.names,
    heatOffset: tape.heatOffset,
  }
}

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
  const tracks = tape.rivals.map((track) => writeTrack(track, encode))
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
      // The intents the field's minds took up, with their ticks (#201); empty without minds.
      ...decisions(tape),
      frames,
      ranges: writeRanges(tape.ranges, encode),
      rivals: tracks,
      arrays: arrays.map((a) => ({ type: a.constructor.name, length: a.length })),
    }),
  )
  let size = arraysAt(header.length)
  const offsets = arrays.map((a) => {
    const at = size
    size = align8(size + a.byteLength)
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
  let at = arraysAt(length)
  const arrays = header.arrays.map(({ type, length: n }) => {
    const Type = arrayTypes[type]
    const array = new Type(buffer.slice(at, at + n * Type.BYTES_PER_ELEMENT))
    at = align8(at + array.byteLength)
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
    // Tapes written before #201 carry no intents.
    intents: header.intents ?? [],
  })
  if (header.steps) {
    const unpack = (path) => path.map((id) => ({ ...header.steps[id] }))
    header.because.forEach((path, i) => {
      if (path) tape.intents[i].because = unpack(path)
    })
    tape.reasons = header.reasons.map((row) => ({ ...row, path: unpack(row.path) }))
    tape.names = header.names
    tape.heatOffset = header.heatOffset
  }
  tape.ranges = readRanges(header.ranges, decode)
  tape.rivals = header.rivals.map((track) => readTrack(track, decode))
  return tape
}
