// Gate gossip (#60). Everyone publishes before the first exchange. A tip cannot
// make the rounds in a single countdown, or appear as delivered if time runs out.
import { randomFrom } from '../botany.js'
import { human } from '../heat.js'
import { LANES, stationAt } from './lattice.js'
import { laneAt } from './senses.js'
import { FRAME_BUDGET_MS } from './scheduler.js'
import { beliefKey } from './mind.js'
import { mindSeed } from './seed.js'
import { reviseTips } from './history.js'
import { repriceMany } from './map.js'
import {
  acknowledge,
  ask,
  buildPaddock,
  claimKey,
  closePaddock,
  confirm,
  discredit,
  openPaddock,
  recordReceipts,
  refresh,
  roundResults,
} from './paddock.js'
import { failedTips, listen } from './statements/mind.js'

// The authored crew, ally and rivalry ties in feelings.js can each change
// what leaves a mind even before anyone has raced.
const FRIEND = 0.65
const GRUDGE = 0.35
const interrupted = new Error('Countdown ended')

// A circuit event or a tour owns one handle, never the profile. The only
// rows carried between fields come from the completed round's named reads.
export function paddockSession({ retelling = true } = {}) {
  let graph = null
  let completed = 0
  let owner
  let closed = false
  let finishing
  return {
    get paddock() {
      return graph
    },
    trust: new Map(),
    tips: [],
    begin(engine, riders) {
      const open = async () => {
        if (closed) return null
        if (graph) return refresh(engine, graph, riders, graph.round !== completed)
        graph = await openPaddock(engine, riders)
        // Only keep the free operation. The gate wrapper closes over a heat.
        owner = { free: engine.free }
        return closed ? null : graph
      }
      const opening = Promise.resolve(finishing).then(open)
      finishing = opening.catch(() => null)
      return opening
    },
    settle(engine, paddock, keys) {
      if (closed || graph !== paddock) return null
      const run = async () => {
        const disproofs = await keys
        if (!(await discredit(engine, graph, disproofs))) return
        completed = graph.round
        const [ranks, tips] = (await roundResults(engine, graph, retelling)) ?? []
        this.trust = new Map((ranks ?? []).map(({ id, share }) => [id, 0.6 - 0.2 * share]))
        this.tips = tips ?? []
      }
      finishing = run().catch((error) => {
        this.tips = []
        console.warn('Paddock refresh stopped', error)
      })
      return finishing
    },
    async close() {
      closed = true
      await finishing
      this.tips = []
      this.trust.clear()
      if (graph) await closePaddock(owner, graph)
      graph = null
    },
  }
}

// Lie about a place two lanes away on the piste. Never overwrite a genuine
// claim or carry its origin over to the lie. Prefer the most recent hazards.
function mislead(claims, candidates, random) {
  const known = new Set(claims.map((c) => c.key))
  for (const fact of candidates) {
    // A two-lane shift on the piste must never cross into another line.
    if (fact.lane >= LANES.length) continue
    const shift = random() < 0.5 ? -2 : 2
    for (const lane of [fact.lane + shift, fact.lane - shift]) {
      if (lane < 0 || lane >= LANES.length) continue
      const spot = fact.spot.replace(/:l\d+$/, ':l' + lane)
      const key = beliefKey(fact.kind, spot)
      if (!known.has(key)) return { ...fact, key, spot, lane, source: 'bluff', from: null, offers: [] }
    }
  }
  return null
}

// Offers are private until the listener takes them from the paddock. Publish
// order already ranks hazards, then recency and confidence, with a stable key.
function audience(heat, mind, { claims, feelings }, listeners, pairs, session) {
  const rider = heat.riders.find((r) => r.id === mind.id)
  // A restored tip is still second hand, never a fresh scouting report.
  const facts = claims.filter((c) => c.source !== 'told' || c.conf < 0.2).map((c) => ({ ...c, offers: [] }))
  // A shortcut decision is made before the rider can see its snow. Cover
  // distinct stations first, saving repeat warnings for any remaining room.
  const stations = new Set()
  const candidates = []
  const repeats = []
  for (const c of facts) {
    if (c.conf <= 0.5) continue
    if (c.lane >= LANES.length) {
      if (stations.has(c.station)) {
        repeats.push(c)
        continue
      }
      stations.add(c.station)
    }
    candidates.push(c)
  }
  candidates.push(...repeats)
  // One second-hand warning at most per trusted listener. Never repeat
  // back along the same chain, or contradict a current first-hand claim.
  const past =
    session?.tips.filter(
      (tip) => tip.rider === mind.id && tip.run === mind.run && !facts.some((c) => c.key === tip.key),
    ) ?? []
  const relays = new Map()
  let bluff
  for (const { id, respect, grudge } of feelings) {
    if (!listeners.has(id) || id === mind.id) continue
    if (grudge >= GRUDGE) {
      if (grudge <= 0.8 || rider.persona.aggression <= 0.7) continue
      // Draw from a rider's own seed without advancing its racing stream.
      bluff ??= mislead([...facts, ...past], candidates, randomFrom(mindSeed(heat.seed, mind.id)))
      if (!bluff) continue
      bluff.offers.push(id)
    } else {
      const tip =
        respect >= FRIEND && (session?.trust.get(id) ?? 0.6) >= 0.5
          ? past.find((tip) => !tip.chain.includes(id))
          : null
      if (!candidates.length && !tip) continue
      if (tip) {
        if (!relays.has(tip.key)) relays.set(tip.key, { ...tip, offers: [] })
        relays.get(tip.key).offers.push(id)
      }
      const count = respect >= FRIEND ? 5 : 2
      for (const c of candidates.slice(0, tip ? count - 1 : count)) c.offers.push(id)
    }
    pairs.push({
      from: mind.id,
      to: id,
      trust: session?.trust.get(mind.id) ?? 0.6,
      feeling: { respect, grudge, t: heat.clock },
    })
  }
  if (bluff || relays.size) {
    // Extra claims fit the same publication cap. Drop only an unoffered
    // fact if the rider has already filled all forty places.
    facts.unshift(...relays.values())
    if (bluff) facts.unshift(bluff)
    facts.sort((a, b) => Number(!!b.offers.length) - Number(!!a.offers.length))
  }
  return { claims: facts }
}

// The previous heat's failures set trust before this heat's exchanges.
async function hear(engine, listener, paddock, pair, facts, t) {
  const { from } = pair
  // Both handles wait for the same commit message. A late acknowledgement
  // cannot trigger another write after the first rider has started.
  const before = listener.revisionSeq
  try {
    const sent = await engine.transaction(
      listener.handle,
      async (tx, other) => {
        const errors = await tx.call(failedTips)
        if (!errors) return null
        const failed = errors.find((r) => r.id === from)?.failed ?? 0
        const trust = Math.max(0.4, pair.trust - 0.1 * failed)
        const rows = await tx.call(listen, { from, facts, run: listener.run, trust, t })
        if (!rows) return null
        const changes = rows.filter((f) => f.source === 'told' && f.conf !== f.from)
        if (changes.length) {
          const local = { call: (_, statement, params) => tx.call(statement, params) }
          if (!(await reviseTips(local, listener, changes, t, from))) return null
          if (listener.map && !(await repriceMany(local, listener, changes))) return null
        }
        // A rejected tip acknowledges receipt but cannot publish a private head.
        const accepted = rows.map((row) => (changes.includes(row) ? row : { kind: row.kind, spot: row.spot }))
        return acknowledge(other, { ...pair, facts: accepted }, paddock.round)
      },
      { pair: paddock.handle },
    )
    return recordReceipts(paddock, sent)
  } catch (error) {
    listener.revisionSeq = before
    throw error
  }
}

// The first rider leaving ends the whole exchange, including in a pursuit.
// The field awaits frame() in headless runs, and never blocks a live frame.
export function startGate(engine, minds, heat, session = null) {
  const listeners = new Map(minds.map((m) => [m.id, m]))
  for (const r of heat.riders) if (r.drive === human) listeners.set(r.id, null)
  const pairs = []
  const frameMs = []
  const share = (mind, rows) => audience(heat, mind, rows, listeners, pairs, session)
  const wrong = new Set()
  let polled = -Infinity
  let finishing
  let paddock = null
  let done = !engine || !minds.length
  let pending = null
  const counting = () => !done && heat.riders.every((r) => r.race.phase === 'count')

  // Stop before another statement on either handle. The last check and
  // sending the commit run in the same turn of the browser's event loop.
  const checked = (tx) => ({
    call(statement, params) {
      if (!counting()) throw interrupted
      return tx.call(statement, params)
    },
  })
  const publicGraph = {
    ...engine,
    transaction: (handle, run, options) =>
      engine.transaction(
        handle,
        async (tx, other) => {
          const result = await run(checked(tx), other && checked(other))
          if (!counting() || result == null) throw interrupted
          return result
        },
        options,
      ),
  }
  const build = buildPaddock(publicGraph, heat.riders, minds, share, session)

  async function advance() {
    if (!paddock) {
      const step = await build.next()
      if (step.done) {
        if (done) return session ? null : closePaddock(engine, step.value)
        paddock = step.value
        done = !paddock || !pairs.length
      }
      return
    }
    const pair = pairs.shift()
    const { from, to } = pair
    const offers = await ask(engine, paddock, 'offers', { from, to })
    if (!offers || !counting()) return stop()
    const listener = listeners.get(to)
    // The player has no private graph. A delivery to them makes no claim on
    // their behalf, but it still counts as having heard the tip.
    const delivered = listener
      ? await hear(publicGraph, listener, paddock, pair, offers, heat.clock)
      : await confirm(publicGraph, paddock, { ...pair, facts: offers })
    if (!delivered) return stop()
    if (!pairs.length) done = true
  }

  function stop() {
    if (done) return
    done = true
    if (!paddock) return build.return()
  }

  return {
    frameMs,
    // The turn loop has already verified this exact cell against the world.
    // No writes on the public graph until the field has finished.
    disproved(id, kind, spot) {
      wrong.add(claimKey(id, kind, spot))
    },
    async stories(since, spent) {
      if (!paddock || spent >= FRAME_BUDGET_MS || heat.clock - polled < 0.5 || !wrong.size) return []
      polled = heat.clock
      const falls = []
      for (const e of heat.events) {
        if (e.kind !== 'fall' || e.t <= since || e.line !== -1) continue
        const listener = listeners.get(e.rider)
        if (!listener) continue
        const spot = 'r' + listener.run + ':s' + stationAt(e.d, listener.stations) + ':l' + laneAt(e.ax)
        for (const kind of ['ice', 'well']) {
          const key = claimKey(e.rider, kind, spot)
          if (wrong.has(key)) falls.push({ key, seq: e.seq, t: e.t })
        }
      }
      return falls.length ? ask(engine, paddock, 'falseTips', { falls }) : []
    },
    async finish(lastTurn) {
      if (!paddock) {
        await lastTurn
        return null
      }
      if (finishing) return finishing
      // Reserve the round now, but collect disproofs only after the
      // final paced call. A quick restart must not rotate the field first.
      const keys = Promise.resolve(lastTurn).then(() => [...wrong])
      finishing = session
        ? session.settle(engine, paddock, keys)
        : keys.then((rows) => discredit(engine, paddock, rows))
      return finishing
    },
    get done() {
      return done
    },
    get paddock() {
      return paddock
    },
    get pending() {
      return pending
    },
    frame() {
      if (!counting()) {
        stop()
        return null
      }
      if (pending) return pending
      const before = engine.elapsed()
      pending = advance()
        .catch(async (error) => {
          await stop()
          if (error !== interrupted) console.warn('Start gate closed', error)
        })
        .finally(() => {
          frameMs.push(engine.elapsed() - before)
          pending = null
        })
      return pending
    },
    async close() {
      const end = stop()
      // A silent engine must not keep a field alive.
      if (!pending) await end
      if (finishing) await finishing
      if (!session) await closePaddock(engine, paddock)
    },
  }
}
