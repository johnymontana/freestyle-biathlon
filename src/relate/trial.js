// A rider asks its own graph whether a shortcut it must enter from a jump is quicker than the piste:
// open the door at its price, compare the two ways to the merge, and undo it. What said yes is then
// kept as MEANS_TO. The race worker loads this too: import statements only and nothing of the game.
import { meansTo } from './statements/holds.js'
import { tryLine, wayIn } from './statements/shortcut.js'

// One fork, as doorTrial() in ./map.js gives its facts: the cells the rider starts from and merges at,
// the key of the door and its price. The transaction is always rolled back. No frame waits for it, so
// it has no time limit. calls, if given, gets the ms of each statement.
// -> { fork, saves }, the seconds saved, or null when the piste is as quick.
export function tryFork(engine, handle, { fork, from, to, key, price }, calls) {
  return engine.transaction(
    handle,
    async (tx) => {
      if ((await tx.call(tryLine, { keys: [key], prices: { [key]: price } }, calls)) === null) return null
      const rows = await tx.call(wayIn, { from, to }, calls)
      if (!rows?.length) return null
      const [way] = rows
      if (rows.length > 1 || way.fork !== fork)
        throw new Error(`the trial of fork ${fork} went through ${rows.map((r) => r.fork)}`)
      return way.saves > 0 ? { fork, saves: way.saves } : null
    },
    { rollback: true, untimed: true },
  )
}

// All of a rider's forks at time t of the heat clock. The ways found are written last and together, so
// a throw anywhere leaves none. samples, if given, gets one entry: the ms these statements took, and
// nothing that the engine did for others meanwhile.
// -> the ways now in the graph, or null when they could not be written.
export async function tryForks(engine, handle, { forks, t }, samples) {
  const calls = []
  try {
    const ways = []
    for (const it of forks) {
      const way = await tryFork(engine, handle, it, calls)
      if (way) ways.push(way)
    }
    if (!ways.length) return ways
    return await engine.transaction(handle, async (tx) => {
      for (const { fork, saves } of ways) {
        const rows = await tx.call(meansTo, { fork, saves, t }, calls)
        if (rows === null) return null
        if (rows.length !== 1) throw new Error(`no fork ${fork} in the graph to mean to take`)
      }
      return ways
    })
  } finally {
    samples?.push(calls.reduce((sum, ms) => sum + ms, 0))
  }
}
