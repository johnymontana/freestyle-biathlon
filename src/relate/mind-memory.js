// Lasting rider memory (#381). Only a settled heat calls saveMind. This code
// runs while loading or settling, never on a turn or during replay.
import { batches } from './execute.js'
import { BATCH } from './rows.js'
import { isOpen, readSnapshot, writeSteps } from './seed.js'
import { initEpisodes } from './episodes.js'
import { repriceSteps } from './map.js'
import { MIND_BYTES, MIND_VERSION, recordBytes, validMind } from './mind-record.js'
import { loadEpisodes, readEpisodes } from './statements/episodes.js'
import * as catalog from './statements/mind-memory.js'

const prior = new WeakMap()
const byAge = (a, b) => a.heat - b.heat
const bySeq = (a, b) => a.seq - b.seq
const keyOrder = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
const here = (b, mind) => b.course === mind.course && b.key.includes('@r' + mind.run + ':')
const decay = (b) => ({ ...b, conf: (b.conf * 2) / 3 })

// Oldest payoffs and scars go first. Measure the actual JSON, including
// separators. Only serialize an individual row if we really need to evict it.
function bounded(record) {
  let excess = recordBytes(record) - MIND_BYTES
  const { payoffs, scars, revisions, episodes, beliefs } = record
  const drop = (list) => {
    excess -= recordBytes(list.shift()) + (list.length ? 1 : 0)
  }
  while (excess > 0 && (payoffs.length || scars.length))
    drop((payoffs[0]?.heat ?? Infinity) <= (scars[0]?.heat ?? Infinity) ? payoffs : scars)
  // Even exceptionally long keys cannot push the record over the ceiling.
  for (const list of [revisions, episodes, beliefs]) while (excess > 0 && list.length) drop(list)
  return validMind(record) ? record : null
}

// A new provocation lasts in full for the next heat. Five quiet heats
// return the pair to the authored relationship. Keep absent riders, too.
function feelingsOf(mind, rows, saved) {
  const old = new Map(saved?.feelings.map((r) => [r.id, r]))
  for (const r of rows) {
    const before = old.get(r.id)
    if (before?.grudge !== r.grudge || before.respect !== r.respect) old.set(r.id, { ...r, quiet: -1 })
    else old.set(r.id, { ...r, quiet: before.quiet })
  }
  const feelings = []
  for (const row of old.values()) {
    const quiet = row.quiet + 1
    if (quiet >= 5) continue
    const base = mind.social?.rivals.find((r) => r.id === row.id)
    const next = { ...row, quiet }
    if (quiet) {
      next.grudge += ((base?.grudge ?? 0) - row.grudge) / (6 - quiet)
      next.respect += ((base?.respect ?? 0.5) - row.respect) / (6 - quiet)
    }
    feelings.push(next)
  }
  return feelings.sort((a, b) => keyOrder(a.id, b.id))
}

export async function saveMind(engine, mind) {
  if (!engine || !isOpen(mind)) return null
  const saved = prior.get(mind)
  const heat = (saved?.heat ?? 0) + 1
  // Every section describes the same completed turn. Keep the original
  // order and transaction, but transfer all six reads in one worker request.
  const names = ['feelings', 'payoffs', 'scars', 'beliefs', 'revisions', 'episodes']
  const steps = names.map((name) => [
    name === 'episodes' ? readEpisodes : catalog[name],
    { run: mind.run, heat },
  ])
  const rows = await readSnapshot(engine, mind.handle, steps)
  if (!rows || names.some((_, i) => !Array.isArray(rows[i]))) return null
  const snapshot = Object.fromEntries(names.map((name, i) => [name, rows[i]]))
  const old = new Map(saved?.payoffs.map((p) => [p.key, p]))
  const payoffs = snapshot.payoffs
    .map((p) => {
      const prev = old.get(p.key)
      return { ...p, heat: prev && prev.n * 0.9 === p.n ? prev.heat : heat }
    })
    .sort(byAge)
  const scars = [
    ...(saved?.scars.filter((s) => s.course !== mind.course || s.run !== mind.run) ?? []),
    ...snapshot.scars.map((s) => ({ ...s, course: mind.course, run: mind.run })),
  ].sort(byAge)
  // Course changes age the other runs without ever loading them. Keep a
  // bounded working set of recently observed cells and their revision tails.
  const beliefs = [
    ...(saved?.beliefs.filter((b) => !here(b, mind)).map(decay) ?? []),
    ...snapshot.beliefs.reverse().map((b) => ({ ...b, course: mind.course })),
  ].slice(-256)
  const heads = new Set(beliefs.map((b) => b.key))
  const away = new Set(saved?.beliefs.filter((b) => !here(b, mind)).map((b) => b.key))
  const revisions = [...(saved?.revisions.filter((v) => away.has(v.belief)) ?? []), ...snapshot.revisions]
    .filter((v) => heads.has(v.belief))
    .sort(bySeq)
    .slice(-256)
  // No Habit schema yet (#205). Never serialize a player's Shadow tendencies.
  return bounded({
    rider: mind.id,
    version: MIND_VERSION,
    heat,
    feelings: feelingsOf(mind, snapshot.feelings, saved),
    payoffs,
    scars,
    beliefs,
    revisions,
    episodes: snapshot.episodes.reverse(),
    habits: [],
  })
}

function unpack(b) {
  const [kind, spot] = b.key.split('@')
  const [run, station, lane] = spot.split(':').map((part) => Number(part.slice(1)))
  return { ...decay(b), kind, spot, run, station, lane }
}

// A saved observation replaces the scouting for that key. Other kinds at
// the same spot share a single node. Keep the first copy of a scouted fact.
export function seedFacts(scouted, saved) {
  const facts = new Map()
  for (const b of scouted) if (!facts.has(b.key)) facts.set(b.key, b)
  for (const b of saved) facts.set(b.key, { ...b, t: -1 })
  const spots = new Map()
  for (const b of facts.values()) {
    // Send coordinates once per spot. The row has already been filtered by course.
    const { spot, run, station, lane, course, ...fact } = b
    if (!spots.has(spot)) spots.set(spot, { spot, run, station, lane, facts: [] })
    spots.get(spot).facts.push(fact)
  }
  return batches(catalog.seedBeliefs, 'rows', [...spots.values()], BATCH)
}

// Prepare bounded writes before dispatching the seed. Attach the revision
// sequence, episodes and prior record only once the transaction succeeds.
export function memorySteps(mind, record) {
  if (!record) return null
  if (!validMind(record, mind.id)) {
    console.warn('Ignoring incompatible rider memory for', mind.id)
    return null
  }
  const payoffs = record.payoffs.map((p) => {
    const [context, tactic, target] = p.key.split('|')
    return { ...p, n: p.n * 0.9, context, tactic, target: target || null }
  })
  const scars = record.scars.filter((s) => s.run === mind.run && s.course === mind.course)
  const beliefs = record.beliefs.filter((b) => here(b, mind)).map(unpack)
  // A single change can attach to its belief as we load it. Only longer
  // histories need the ordered chain query. Keep each chain in one batch.
  const chains = new Map(beliefs.map((b) => [b.key, []]))
  for (const v of record.revisions) chains.get(v.belief)?.push(v)
  const revisions = []
  for (const b of beliefs) {
    const chain = chains.get(b.key)
    if (chain.length === 1) b.change = chain[0]
    else revisions.push(...chain)
  }
  // Prefer the Circuit's fading eyewitness history only for the feeling
  // it tracks. A shove cannot erase a saved clean pass or another rivalry.
  const feelings = record.feelings.map((r) => {
    const fields = mind.social?.tracked?.get(r.id)
    if (!fields) return r
    const current = mind.social.rivals.find((o) => o.id === r.id)
    if (!current) return r
    const row = { ...r }
    for (const key of fields) row[key] = current[key]
    return row
  })
  const episodes = mind.episodes?.length ? [] : record.episodes
  const steps = [
    ...batches(catalog.loadPayoffs, 'rows', payoffs, BATCH),
    ...batches(catalog.loadScars, 'rows', scars, BATCH),
    ...batches(catalog.loadRevisions, 'rows', revisions, BATCH),
    ...batches(loadEpisodes, 'episodes', episodes, BATCH),
  ]
  return {
    // Write saved feelings with their rivals, preserving the new race's crew and trust.
    feelings: new Map(feelings.map((r) => [r.id, r])),
    beliefs,
    steps,
    attach() {
      mind.revisionSeq = record.revisions.at(-1)?.seq ?? 0
      if (episodes.length) initEpisodes(mind, episodes)
      // Compare against the actual seed. Fading alone is not a new incident.
      prior.set(mind, { ...record, feelings })
    },
  }
}

// A standalone restoration into an existing seed has to update its map too.
export async function restoreMind(engine, mind, record) {
  if (!engine || !isOpen(mind)) return false
  const memory = memorySteps(mind, record)
  if (!memory) return false
  const { steps, beliefs } = memory
  // A standalone restore lacks the combined rival and belief seed. Apply
  // both before the revisions so a revision always has its belief to link to.
  steps.unshift(
    ...batches(catalog.loadFeelings, 'rows', [...memory.feelings.values()], BATCH),
    ...batches(catalog.loadBeliefs, 'rows', beliefs, BATCH),
  )
  if (mind.map) steps.push(...repriceSteps(mind.map, beliefs))
  if (steps.length && !(await writeSteps(engine, mind.handle, steps))) return false
  memory.attach()
  return true
}
