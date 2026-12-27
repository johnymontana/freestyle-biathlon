// Gate gossip (#60). Everyone publishes before the first exchange. A tip cannot
// make the rounds in a single countdown, or appear as delivered if time runs out.
import { randomFrom } from '../botany.js'
import { human } from '../heat.js'
import { LANES } from './lattice.js'
import { beliefKey } from './mind.js'
import { mindSeed } from './seed.js'
import { reviseTips } from './history.js'
import { repriceMany } from './map.js'
import {
  acknowledge,
  buildPaddock,
  closePaddock,
  confirm,
  knowledge,
  offered,
  playerTips,
} from './paddock.js'
import { failedTips, listen } from './statements/mind.js'

// The authored crew, ally and rivalry ties in feelings.js can each change
// what leaves a mind even before anyone has raced.
const FRIEND = 0.65
export const GRUDGE = 0.35
const interrupted = new Error('Countdown ended')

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
function audience(heat, mind, { claims, feelings }, listeners, pairs, silent) {
  const rider = heat.riders.find((r) => r.id === mind.id)
  const facts = claims.map((c) => ({ ...c, offers: [] }))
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
  let bluff
  for (const { id, respect, grudge } of feelings) {
    if (!listeners.has(id) || id === mind.id) continue
    if (grudge >= GRUDGE) {
      const quiet = grudge <= 0.8 || rider.persona.aggression <= 0.7
      // Draw from a rider's own seed without advancing its racing stream.
      if (!quiet) bluff ??= mislead(facts, candidates, randomFrom(mindSeed(heat.seed, mind.id)))
      if (quiet || !bluff) {
        silent.push({ from: mind.id, to: id })
        continue
      }
      bluff.offers.push(id)
    } else {
      if (!candidates.length) continue
      const count = respect >= FRIEND ? 5 : 2
      for (const c of candidates.slice(0, count)) c.offers.push(id)
    }
    pairs.push({ from: mind.id, to: id, feeling: { respect, grudge, t: heat.clock } })
  }
  if (bluff) {
    // A bluff has to fit the same publication cap. Drop only an unoffered
    // fact if the rider has already filled all forty places.
    facts.unshift(bluff)
    facts.sort((a, b) => Number(!!b.offers.length) - Number(!!a.offers.length))
  }
  return { claims: facts }
}

// A rider cannot be blamed for a failed tip merely because it was distrusted:
// every offered fact starts over 0.5 so even at minimum trust it clears 0.2.
async function hear(engine, listener, paddock, pair, facts, t) {
  const { from } = pair
  // Both handles wait for the same commit message. A late acknowledgement
  // cannot trigger another write after the first rider has started.
  const before = listener.revisionSeq
  try {
    return await engine.transaction(
      listener.handle,
      async (tx, other) => {
        const errors = await tx.call(failedTips)
        if (!errors) return null
        const failed = errors.find((r) => r.id === from)?.failed ?? 0
        const trust = Math.max(0.4, 0.6 - 0.1 * failed)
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
        return acknowledge(other, { ...pair, facts: accepted })
      },
      { pair: paddock.handle },
    )
  } catch (error) {
    listener.revisionSeq = before
    throw error
  }
}

// The first rider leaving ends the whole exchange, including in a pursuit.
// The field awaits frame() in headless runs, and never blocks a live frame.
export function startGate(engine, minds, heat) {
  const listeners = new Map(minds.map((m) => [m.id, m]))
  for (const r of heat.riders) if (r.drive === human) listeners.set(r.id, null)
  const pairs = []
  // Those who tell another nothing, for a grudge.
  const silent = []
  const frameMs = []
  const share = (mind, rows) => audience(heat, mind, rows, listeners, pairs, silent)
  let paddock = null
  let done = !engine || !minds.length
  let told = done
  let pending = null
  let known = null
  const toPlayer = ({ to }) => listeners.get(to) === null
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
  const build = buildPaddock(publicGraph, heat.riders, minds, share)

  async function advance() {
    if (!paddock) {
      const step = await build.next()
      if (step.done) {
        if (done) return closePaddock(engine, step.value)
        paddock = step.value
        // The player hears first: they read what they are told, and may start at any moment. The rivals
        // keep their order. A tip to the player leaves no rival's graph changed, so no heat is either.
        pairs.sort((a, b) => toPlayer(b) - toPlayer(a))
        served()
      }
      return
    }
    const pair = pairs.shift()
    const offers = await offered(engine, paddock, pair)
    if (!offers || !counting()) return stop()
    const listener = listeners.get(pair.to)
    // The player has no private graph. A delivery to them makes no claim on
    // their behalf, but it still counts as having heard the tip.
    const delivered = listener
      ? await hear(publicGraph, listener, paddock, pair, offers, heat.clock)
      : await confirm(publicGraph, paddock, { ...pair, facts: offers })
    if (!delivered) return stop()
    served()
  }

  function served() {
    if (done) return
    done = !paddock || !pairs.length
    told = done || !toPlayer(pairs[0])
  }

  function stop() {
    if (done) return
    done = told = true
    if (!paddock) return build.return()
  }

  return {
    frameMs,
    get done() {
      return done
    },
    // Whether the player has heard all they will hear.
    get told() {
      return told
    },
    tips: () => playerTips(engine, paddock),
    // The riders who tell the player nothing because they bear them a grudge.
    get silent() {
      return silent.filter(toPlayer).map(({ from }) => from)
    },
    // Whether the exchange is over and nobody has left yet: the paddock is as it will stay, and the engine
    // has nothing else to do.
    get settled() {
      return done && heat.riders.every((r) => r.race.phase === 'count')
    },
    // Read once, for a caller who asks when the exchange is over.
    knowledge: () => (known ??= knowledge(engine, paddock)),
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
      await closePaddock(engine, paddock)
    },
  }
}
