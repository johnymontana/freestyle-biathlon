// The paddock composes public rows from this field's private minds (#378).
// The game loop carries the copies. Neither the graph nor a publication
// retains a Heat, a rider's persona, another handle or a policy.
import { human } from '../heat.js'
import { LANES } from './lattice.js'
import { BELIEF_KINDS, BELIEF_SOURCES } from './mind.js'
import { closeOnce, isOpen, openSeeded, readSnapshot, writeSteps } from './seed.js'
import { publishClaims, publishFeelings } from './statements/mind.js'
import * as catalog from './statements/paddock.js'

export const claimKey = (id, kind, spot) => id + '|' + kind + '@' + spot
const scoped = (round, key) => (round > 1 && !key.startsWith(round + '/') ? round + '/' + key : key)
const receipt = (key) => key + '/heard'

// Incoming tips never replace an outgoing offer. Keep just the committed
// receipt keys for this countdown so reads can use the unique claim index.
export function recordReceipts(paddock, facts) {
  if (!facts) return null
  for (const { copy } of facts) if (copy) paddock.receipts.add(copy)
  return true
}

function current(paddock, key) {
  const offer = scoped(paddock.round, key)
  const copy = receipt(offer)
  return paddock.receipts.has(copy) ? copy : offer
}

const warm = { key: '', spot: '', s: 0, ahead: 20, g: 0.5, crew: '', from: '', to: '' }

function roster(riders) {
  return riders.map((r) => {
    const player = r.player === true || r.drive === human
    return { id: r.id, name: r.name, crew: player ? null : (r.crew ?? r.persona?.crew ?? null), player }
  })
}

export function opening(riders) {
  return [
    ...catalog.schema.map((s) => [s]),
    [catalog.loadRiders, { riders: roster(riders) }],
    ...Object.values(catalog.reads).map((s) => [s, warm]),
  ]
}

export async function openPaddock(engine, riders) {
  if (!engine) return null
  const handle = await openSeeded(engine, opening(riders))
  return handle && { handle, heard: [], receipts: new Set(), round: 1, closed: false }
}

// The same handle spans the event. Prefix later keys so a rider can change
// their story without rewriting a tip that an earlier listener repeated.
export async function refresh(engine, paddock, riders, retry = false) {
  if (!engine || !isOpen(paddock)) return null
  const round = paddock.round + 1
  const result = await engine.transaction(paddock.handle, (tx) =>
    tx.call(catalog.nextRound, { round, riders: roster(riders), discard: retry ? paddock.round : null }),
  )
  if (!result) return null
  paddock.round = round
  paddock.heard.length = 0
  paddock.receipts.clear()
  return paddock
}

export async function discredit(engine, paddock, keys) {
  if (!engine || !isOpen(paddock)) return null
  if (!keys.length) return true
  return writeSteps(engine, paddock.handle, [
    [catalog.discredit, { keys: keys.map((key) => current(paddock, key)) }],
  ])
}

// A teller's audience choice runs here, on the private side of the boundary.
// No private feeling accompanies the projected claims. A public shove, block,
// tow or completed trade can expose one pair's attitude.
export async function publish(engine, mind, share) {
  if (!engine || !isOpen(mind)) return null
  const input = { run: mind.run, lanes: LANES.length, shortcuts: mind.shortcutSpots ?? [] }
  const [claims, feelings] =
    (await readSnapshot(engine, mind.handle, [[publishClaims, input], [publishFeelings]])) ?? []
  if (!claims || !feelings) return null
  const selected = share ? share({ id: mind.id, run: mind.run }, { claims, feelings }) : { claims }
  return { claims: selected.claims, shows: feelings.filter((f) => f.t != null) }
}

// Use explicit fields even for trusted input. This also limits how much
// data crosses the WASM boundary when the caller uses real heat objects.
export function publication(
  { id: rider, run, stations = Infinity, shortcutSpots },
  { claims, shows = [] },
  round = 1,
) {
  const seen = new Set()
  const heard = []
  const rows = []
  const told = []
  const pending = []
  for (const c of claims) {
    const { kind, spot, station, lane, conf, t, source } = c
    if (
      !BELIEF_KINDS.includes(kind) ||
      !(BELIEF_SOURCES.includes(source) || source === 'bluff') ||
      !Number.isInteger(station) ||
      station < 0 ||
      station >= stations ||
      !Number.isInteger(lane) ||
      lane < 0 ||
      (lane >= LANES.length && (!['ice', 'well'].includes(kind) || !shortcutSpots?.includes(spot))) ||
      spot !== 'r' + run + ':s' + station + ':l' + lane ||
      !Number.isFinite(t) ||
      !Number.isFinite(conf) ||
      conf < 0 ||
      conf > 1
    )
      throw new TypeError('invalid public claim')
    const key = scoped(round, claimKey(rider, kind, spot))
    if (seen.has(key)) continue
    seen.add(key)
    rows.push({ key, kind, spot, station, lane, conf, t, source })
    if (c.to?.length) told.push({ key, to: [...new Set(c.to)] })
    if (c.offers?.length) pending.push({ key, offers: [...new Set(c.offers)] })
    if (source === 'told' && c.prior) heard.push({ key, from: c.prior })
    else if (source === 'told' && c.from && c.from !== rider)
      heard.push({ key, from: scoped(round, claimKey(c.from, kind, spot)) })
    if (rows.length === 40) break
  }
  const steps = []
  if (rows.length) steps.push([catalog.loadClaims, { rider, run, claims: rows }])
  if (told.length) steps.push([catalog.loadShared, { claims: told }])
  if (pending.length) steps.push([catalog.loadOffers, { claims: pending }])
  if (shows.length)
    steps.push([
      catalog.loadShows,
      { rider, shows: shows.map(({ id, respect, grudge, t }) => ({ id, respect, grudge, t })) },
    ])
  return { steps, heard }
}

export async function publishTo(engine, paddock, mind, rows) {
  if (!engine || !isOpen(paddock) || !isOpen(mind) || !rows) return null
  const { steps, heard } = publication(mind, rows, paddock.round)
  const ok = await engine.transaction(paddock.handle, async (tx) => {
    for (const [s, params] of steps) if (!(await tx.call(s, params))) return null
    return true
  })
  if (ok) paddock.heard.push(...heard)
  return ok
}

// Several riders can repeat the same public claim. Seek the original
// once per group, without inferring an absent source from a listener.
export function tipGroups(heard) {
  const groups = new Map()
  for (const { from, key } of heard) {
    if (!groups.has(from)) groups.set(from, [])
    groups.get(from).push(key)
  }
  return [...groups]
}

export async function linkPaddock(engine, paddock) {
  if (!engine || !isOpen(paddock)) return null
  if (!paddock.heard.length) return true
  const rows = await engine.transaction(paddock.handle, (tx) =>
    tx.call(catalog.linkHeard, { heard: tipGroups(paddock.heard) }),
  )
  if (!rows) return null
  paddock.heard.length = 0
  return true
}

// The countdown advances once per frame. A half-built copy is discarded
// when the caller stops the generator, including on a cancelled countdown.
// The caller owns only the completed graph.
export async function* buildPaddock(engine, riders, minds, share, session) {
  const paddock = session ? await session.begin(engine, riders) : await openPaddock(engine, riders)
  if (!paddock) return null
  let done = false
  try {
    yield paddock
    for (const mind of minds) {
      const rows = await publish(engine, mind, share)
      if (!rows) return null
      yield paddock
      if (!(await publishTo(engine, paddock, mind, rows))) return null
      yield paddock
    }
    if (!(await linkPaddock(engine, paddock))) return null
    done = true
    return paddock
  } finally {
    if (!done && !session) await closePaddock(engine, paddock)
  }
}

// A listener can have private evidence of its own. Record actual delivery,
// but only copy a new belief learned from this teller into the public chain.
export async function confirm(engine, paddock, delivery) {
  if (!engine || !isOpen(paddock)) return null
  const facts = await engine.transaction(paddock.handle, (tx) => acknowledge(tx, delivery, paddock.round))
  return recordReceipts(paddock, facts)
}

export async function acknowledge(tx, { from, to, facts, feeling }, round = 1) {
  const heard = facts.map(({ kind, spot, source, teller, t, conf, from: prior }) => {
    const key = scoped(round, claimKey(from, kind, spot))
    if (source !== 'told' || teller !== from || conf === prior) return { key, repeats: false }
    return { key, repeats: true, copy: receipt(scoped(round, claimKey(to, kind, spot))), t, conf }
  })
  const rows = await tx.call(catalog.delivered, { to, facts: heard })
  if (!rows || rows.length !== heard.length) return null
  if (feeling && rows.length) {
    const { respect, grudge, t } = feeling
    if (!(await tx.call(catalog.loadShows, { rider: from, shows: [{ id: to, respect, grudge, t }] })))
      return null
  }
  return heard
}

// Trust and the claims available for retelling must describe the same
// completed round. Disproofs commit before this snapshot begins.
export function roundResults(engine, paddock, retelling) {
  if (!engine || !isOpen(paddock)) return null
  const steps = [[catalog.unreliable]]
  if (retelling) steps.push([catalog.relay, { round: paddock.round }])
  return readSnapshot(engine, paddock.handle, steps)
}

// One public snapshot for the entire results panel. A private dossier
// consumes only the selected trade and its original chain of speakers.
export async function paddockReport(engine, paddock) {
  if (!engine || !isOpen(paddock)) return
  const params = { round: paddock.round }
  const [web, trades] =
    (await readSnapshot(engine, paddock.handle, [
      [catalog.web, params],
      [catalog.tradeChains, params],
    ])) ?? []
  const tips = new Map()
  for (const { rider, chain, ...tip } of trades ?? [])
    tips.set(rider, { ...tip, chain: chain ?? [tip.to, tip.from] })
  return { web: web?.[0], tips }
}

export async function ask(engine, paddock, name, params = {}) {
  const circuit = Object.hasOwn(catalog.circuitReads, name)
  if (!circuit && !Object.hasOwn(catalog.reads, name)) throw new Error('unknown paddock read ' + name)
  if (!engine || !isOpen(paddock)) return null
  if (circuit) {
    const args = { ...params, round: paddock.round }
    if (name === 'falseTips') args.falls = params.falls.map((f) => ({ ...f, key: current(paddock, f.key) }))
    return engine.call(paddock.handle, catalog.circuitReads[name], args)
  }
  if (name === 'tipChain') params = { key: current(paddock, params.key) }
  return engine.call(paddock.handle, catalog.reads[name], params)
}

export const closePaddock = (engine, paddock) => closeOnce(engine, paddock)
