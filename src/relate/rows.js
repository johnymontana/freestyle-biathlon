// Row dumps (#73, ADR 0047): a graph as plain JSON rows, for the career backup and the in-memory
// career's IndexedDB copy, and later for ghosts (#81, #82). A file from outside is untrusted:
// validate() checks it in plain JavaScript before any engine sees it, and restore() runs only the
// game's own fixed statements, one per label and per type, never text from the file.
// No DOM, three or Relate build: `run(statement, params)` executes on whatever handle it is given.
import { MIND_BYTES, MIND_VERSION, validMind } from './mind-record.js'

// Rows per restore statement: small parameters (relatedb/relate#2209).
export const BATCH = 500

// Reads a whole graph. `statements` holds the dump's reads, `header` the file's other fields.
export function dump(run, { dumpNodes, dumpRels }, header) {
  return { ...header, nodes: run(dumpNodes).rows, rels: run(dumpRels).rows }
}

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)
const only = (object, keys) => Object.keys(object).every((k) => keys.includes(k))

// Checks a value against a property type from the shape.
function fits(value, type, maxString) {
  if (type === 'integer') return Number.isSafeInteger(value)
  if (type === 'number') return typeof value === 'number' && Number.isFinite(value)
  if (type === 'string') return typeof value === 'string' && value.length <= maxString
  if (type === 'mind') return typeof value === 'string' && value.length <= MIND_BYTES
  if (type === 'boolean') return typeof value === 'boolean'
  return false
}

// Only MindMemory.rows may carry a long string. Check both the encoded
// payload and its complete row schema before it can enter either database.
export function unpackMind({ rider, version, rows }) {
  if (
    typeof rider !== 'string' ||
    rider === 'player' ||
    version !== MIND_VERSION ||
    typeof rows !== 'string' ||
    rows.length > MIND_BYTES
  )
    return null
  try {
    if (new TextEncoder().encode(rows).length > MIND_BYTES) return null
    const record = JSON.parse(rows)
    return validMind(record, rider) ? record : null
  } catch {
    return null
  }
}

// Keys no property may have, even in a lenient load.
const UNSAFE = new Set(['__proto__', 'constructor', 'prototype'])

// Checks every property of `props` against `allowed`, a map of property name to type. Returns the
// first problem, or null. Only own keys of the shape count, so `__proto__` or `constructor` never
// match. `lenient` lets through an unknown property holding a plain value.
function badProps(props, allowed, maxString, lenient = false) {
  if (!isObject(props)) return 'properties are not an object'
  for (const key of Object.keys(props)) {
    const value = props[key]
    if (!Object.hasOwn(allowed, key)) {
      const plain = ['number', 'string', 'boolean'].some((type) => fits(value, type, maxString))
      if (lenient && !UNSAFE.has(key) && plain) continue
      return `unknown property ${JSON.stringify(key.slice(0, 40))}`
    }
    if (!fits(value, allowed[key], maxString)) return `property ${key} is not a valid ${allowed[key]}`
  }
  return null
}

// Checks a file, as text or as parsed JSON, against `shape` (career-shape.js's SHAPE). Size first,
// then structure, then every label, type, property and relationship end. Resolves to
// { ok: true, file, counts } with node counts by label, or { ok: false, reason }.
// With `shape.lenientAbove`, a file of a newer schema than that, which this origin wrote itself,
// keeps only the labels and types the shape knows and may carry unknown plain properties; `file`
// is then that filtered copy.
export function validate(input, shape) {
  const fail = (reason) => ({ ok: false, reason })
  let file = input
  if (typeof input === 'string') {
    if (input.length > shape.maxBytes || new TextEncoder().encode(input).length > shape.maxBytes)
      return fail('The file is too large.')
    try {
      file = JSON.parse(input)
    } catch {
      return fail('The file is not JSON.')
    }
  }
  if (!isObject(file) || file.format !== shape.format) return fail('This file is not a Glacier Rush career.')
  if (!only(file, ['format', 'schema', 'engine', 'nodes', 'rels']))
    return fail('The file has unknown fields.')
  if (!Number.isSafeInteger(file.schema) || file.schema < 1) return fail('The file has no schema version.')
  if (file.schema > shape.schema) return fail('The file comes from a newer version of the game.')
  if (file.engine !== undefined && !fits(file.engine, 'string', shape.maxString))
    return fail('The file names no valid engine.')
  if (!Array.isArray(file.nodes) || !Array.isArray(file.rels)) return fail('The file has no rows.')
  if (file.nodes.length > shape.maxNodes || file.rels.length > shape.maxRels)
    return fail('The file has too many rows.')

  const lenient = shape.lenientAbove !== undefined && file.schema > shape.lenientAbove
  const labelOf = new Map()
  const counts = Object.fromEntries(Object.keys(shape.labels).map((label) => [label, 0]))
  const riders = new Set()
  const rivals = new Set()
  const memories = new Set()
  const heats = new Set()
  const nodes = []
  for (const [i, node] of file.nodes.entries()) {
    const where = `Row ${i + 1}`
    if (!isObject(node) || !only(node, ['id', 'label', 'props'])) return fail(`${where} is not a node.`)
    if (!Number.isSafeInteger(node.id) || node.id < 0) return fail(`${where} has no valid id.`)
    if (labelOf.has(node.id)) return fail(`${where} repeats an id.`)
    if (typeof node.label !== 'string') return fail(`${where} has an unknown label.`)
    if (!Object.hasOwn(shape.labels, node.label)) {
      if (lenient) continue
      return fail(`${where} has an unknown label.`)
    }
    const props = node.props ?? {}
    const bad = badProps(props, shape.labels[node.label], shape.maxString, lenient)
    if (bad) return fail(`${where}: ${bad}.`)
    for (const key of shape.required[node.label] ?? [])
      if (props[key] === undefined) return fail(`${where} has no ${key}.`)
    if (node.label === 'Rider') {
      if (riders.has(props.id)) return fail(`${where} repeats a rider.`)
      riders.add(props.id)
      if (props.kind === 'ai' && props.id !== 'player') rivals.add(props.id)
    }
    if (node.label === 'MindMemory') {
      if (file.schema < 2) return fail(`${where} predates saved minds.`)
      if (memories.has(props.rider)) return fail(`${where} repeats a saved mind.`)
      memories.add(props.rider)
      if (props.version < MIND_VERSION || (lenient && props.version > MIND_VERSION)) {
        labelOf.set(node.id, node.label)
        console.warn('Skipping a saved rival with an incompatible mind schema', props.version)
        continue
      }
      if (!unpackMind(props)) return fail(`${where} has an invalid saved mind.`)
    }
    if (node.label === 'Heat') {
      if (heats.has(props.n)) return fail(`${where} repeats a heat.`)
      heats.add(props.n)
    }
    if (node.label === 'Meta' && props.schema !== file.schema) return fail(`${where} names another schema.`)
    labelOf.set(node.id, node.label)
    counts[node.label]++
    nodes.push(node)
  }
  if (counts.Meta !== 1) return fail('The file needs exactly one schema record.')
  for (const id of memories) if (!rivals.has(id)) return fail('A saved mind has no matching rival.')

  const links = new Set()
  const rels = []
  for (const [i, rel] of file.rels.entries()) {
    const where = `Link ${i + 1}`
    if (!isObject(rel) || !only(rel, ['a', 'b', 'type', 'props']))
      return fail(`${where} is not a relationship.`)
    if (typeof rel.type !== 'string') return fail(`${where} has an unknown type.`)
    if (!Object.hasOwn(shape.types, rel.type)) {
      if (lenient) continue
      return fail(`${where} has an unknown type.`)
    }
    const [from, to] = shape.ends[rel.type]
    if (labelOf.get(rel.a) !== from || labelOf.get(rel.b) !== to) {
      // A newer dump may link a known node to one of a label this code skipped.
      if (lenient && Number.isSafeInteger(rel.a) && Number.isSafeInteger(rel.b)) continue
      return fail(`${where} is missing an end.`)
    }
    if (rel.a === rel.b) return fail(`${where} links a node to itself.`)
    const link = `${rel.type} ${rel.a} ${rel.b}`
    if (links.has(link)) return fail(`${where} repeats a link.`)
    links.add(link)
    const bad = badProps(rel.props ?? {}, shape.types[rel.type], shape.maxString, lenient)
    if (bad) return fail(`${where}: ${bad}.`)
    rels.push(rel)
  }
  return {
    ok: true,
    file: lenient || nodes.length !== file.nodes.length ? { ...file, nodes, rels } : file,
    counts,
  }
}

// Loads a validated file into a handle with the game's own statements: `statements` is
// statements/career.js's `restore`. Node statements return the engine's id for each file id, and
// relationships are linked by those ids, in batches.
export function restore(run, file, statements) {
  const ids = new Map()
  const batches = (rows, fn) => {
    for (let i = 0; i < rows.length; i += BATCH) fn(rows.slice(i, i + BATCH))
  }
  for (const label of Object.keys(statements.nodes)) {
    const rows = file.nodes
      .filter((n) => n.label === label)
      .map(({ id, props }) => ({ k: id, props: props ?? {} }))
    batches(rows, (chunk) => {
      for (const { k, id } of run(statements.nodes[label], { rows: chunk }).rows) ids.set(k, id)
    })
  }
  for (const type of Object.keys(statements.rels)) {
    const rows = file.rels
      .filter((r) => r.type === type)
      .map(({ a, b, props }) => ({ a: ids.get(a), b: ids.get(b), props: props ?? {} }))
      .filter((r) => r.a !== undefined && r.b !== undefined)
    batches(rows, (chunk) => run(statements.rels[type], { rows: chunk }))
  }
}
