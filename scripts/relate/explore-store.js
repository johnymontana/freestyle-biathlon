// All stores on the dev page are disposable. Never open the player's career.
import { captureHeat } from '../../src/heat-capture.js'
import { startHeat } from '../../src/rivals/field.js'
import { minded } from '../../src/rivals/minded.js'
import { v2 } from '../../src/rivals/policy.js'
import { guardSeed } from './held-out.mjs'
import { openSeeded } from '../../src/relate/seed.js'
import { loadLines } from '../../src/relate/lines.js'
import { LANES } from '../../src/relate/lattice.js'
import { forkSpan, forkWindow } from '../../src/relate/map.js'
import { openMinds } from '../../src/relate/minds.js'
import { turnWindow } from '../../src/relate/mind.js'
import { openWorld } from '../../src/relate/pack.js'
import { opening } from '../../src/relate/paddock.js'
import { rangeMarks } from '../../src/relate/stories.js'
import * as courseReads from '../../src/relate/statements/course.js'
import { inView } from '../../src/relate/statements/senses.js'
import * as capture from '../../src/relate/statements/capture.js'
import * as heatGraph from '../../src/relate/statements/heat-graph.js'
import * as paddock from '../../src/relate/statements/paddock.js'
import * as mind from '../../src/relate/statements/mind.js'
import * as history from '../../src/relate/statements/history.js'
import { grudges } from '../../src/relate/statements/feelings.js'
import { shortest } from '../../src/relate/statements/map.js'
import { conditions } from '../../src/relate/statements/shortcut.js'
import { ranking } from '../../src/relate/statements/learn.js'
import * as career from '../../src/relate/statements/career.js'
import { belief, sample, tip } from '../../src/relate/statements/explore.js'
import { captureSteps } from './explore-capture.js'

// Keep parameter suggestions beside each source. Expose just the keys a given read needs.
function reads(catalog, defaults) {
  return [sample, ...Object.values(catalog).filter((s) => s.kind === 'read')].map((statement) => {
    const params = {}
    for (const [, key] of statement.text.matchAll(/\$(\w+)/g)) params[key] = defaults[key]
    return { statement, params }
  })
}

export const packReads = [
  ...reads(courseReads, {
    id: 4,
    x: 0,
    y: 0,
    radius: 40,
    from: 4,
    to: 184,
    weight: 'fast',
    station: 0,
    ice: 0.3,
    d: 0,
    profile: 'fast',
  }),
  { statement: inView, params: { from: 0, to: 8, lo: 1, hi: 7, lanes: 9 } },
]

export function heatReads(log, course) {
  return reads(
    { ...heatGraph.reads, ...capture },
    {
      rider: (log.riders.find((r) => r.player) ?? log.riders[0])?.id ?? '',
      mark: log.splits[0]?.mark ?? 0,
      t: log.clock ?? 0,
      ranges: course ? rangeMarks(course) : [],
      since: -1,
    },
  )
}

// Illustrative histories for the two examples that require prior contests.
// One race with two people finishing ahead of the player and a public feud.
const riders = [
  { id: 'a', name: 'Alex', kind: 'ai' },
  { id: 'b', name: 'Bea', kind: 'ai' },
  { id: 'player', name: 'You', kind: 'player', player: true },
]

async function example(engine, source) {
  if (source === 'feud') {
    const steps = opening(riders)
    for (const rider of ['a', 'b'])
      steps.push([paddock.loadShows, { rider, shows: [{ id: 'player', respect: 0.4, grudge: 0.6, t: 3 }] }])
    return {
      handle: await openSeeded(engine, steps),
      title: 'Example feud',
      reads: reads({ feud: paddock.feudTriangles }, { g: 0.35 }),
    }
  }
  const heat = {
    n: 1,
    run: 13,
    course: 'rising-wolf',
    seed: 7,
    at: 0,
    order: riders.map(({ id }, i) => ({ id, pos: i + 1, time: 80 + i, score: 1000 - i })),
  }
  const handle = await openSeeded(engine, [
    ...career.migrations.flat().map((s) => [s]),
    [career.saveRiders, { riders }],
    [career.recordPlacings, heat],
    [career.recordBeats, { n: heat.n }],
  ])
  return {
    handle,
    title: 'Example career',
    reads: reads(career, { id: 'player', a: 'player', b: 'a', n: 1, course: heat.course, run: heat.run }),
  }
}

export function mindReads(active, heat, rider, revision) {
  const { run, shortcutSpots, map } = active
  const named = reads(
    { ...mind, ...history, grudges, shortest, ranking, belief },
    {
      s: 0,
      run,
      lanes: LANES.length,
      shortcuts: shortcutSpots,
      ...turnWindow(
        0,
        run,
        heat.riders.filter((r) => r !== rider).map((r) => r.id),
      ),
      context: 'ski/pack/close/wild',
      target: 'player',
      d: rider.race.d,
      x: rider.race.lateral,
      key: revision?.key ?? '',
      since: -1,
      threshold: 0.25,
      from: 4,
      to: 184,
    },
  )
  // publishClaims needs a lane count. The shortcut read needs the actual fork lanes and bounds.
  const fork = heat.course.glades.find((g) => g.type === 'shortcut')
  if (fork) {
    const { side } = forkSpan(fork, map.stride)
    named.push({ statement: conditions, params: { runs: [run], ...forkWindow(fork, side) } })
  }
  return named
}

// Follow minds-runner.mjs until just past the gate, then hold the field still for inspection.
async function snapshot(engine, course, { source, seed, count, index }) {
  guardSeed(seed, 'the graph explorer')
  const lines = await loadLines(course)
  const heat = startHeat(course, count, { seed, rules: '2', policy: minded, lines })
  const world = await openWorld(engine, course)
  let field
  try {
    field = await openMinds(engine, heat, { lines, world: () => world, budgetMs: Infinity })
    if (!field) throw new Error('Could not open the field.')
    // The page shows what each rider last saw, which a race does not write down.
    field.watch()
    const keys = new Set()
    for (let tick = 0; tick < 360; tick++) {
      // Let the browser paint while it builds the field.
      if (tick % 30 === 0) await new Promise((resolve) => setTimeout(resolve))
      field.frame()
      await field.settle()
      heat.update(1 / 60, keys, 0)
    }
    if (field.failed || !field.paddock) throw new Error('The countdown did not complete.')
    const close = () => field.close()
    const rivals = heat.riders.filter((r) => r !== heat.player)
    const title = course.name + ' · seed ' + seed
    if (source === 'paddock') {
      const { handle } = field.paddock
      const [claim] = await engine.call(handle, tip)
      return {
        handle,
        close,
        title: title + ' · paddock',
        reads: reads(
          { ...paddock.reads, tip },
          {
            s: 0,
            ahead: 200,
            g: 0.25,
            from: rivals[0].id,
            to: 'player',
            key: claim?.key ?? '',
            spot: claim?.spot ?? '',
            crew: rivals[0].persona.crew ?? '',
          },
        ),
      }
    }
    const rider = rivals[index]
    const active = field.minds()[index].mind
    const { handle } = active
    const [revision] = await engine.call(handle, belief)
    return {
      handle,
      close,
      title: title + ' · ' + rider.name,
      reads: mindReads(active, heat, rider, revision),
    }
  } catch (error) {
    await field?.close()
    throw error
  } finally {
    await world?.free()
  }
}

export async function openGraph(engine, course, options) {
  const { source, seed, count } = options
  if (source === 'career' || source === 'feud') return example(engine, source)
  if (source === 'pack') {
    const world = await openWorld(engine, course)
    if (world?.source !== 'pack') {
      await world?.free()
      throw new Error('A matching read-only course pack is required.')
    }
    return { handle: world.handle, title: course.name + ' · read-only pack', reads: packReads }
  }
  if (source === 'capture') {
    let log = options.log
    if (!log) {
      guardSeed(seed, 'the graph explorer')
      // The duel example also works before anyone has saved a capture.
      const heat = startHeat(course, count, { seed, rules: '2', policy: v2, lines: await loadLines(course) })
      const keys = new Set()
      for (let tick = 0; tick < 1200; tick++) heat.update(1 / 60, keys, 0)
      log = captureHeat(heat)
    }
    const handle = await openSeeded(engine, captureSteps(log))
    const type = options.log ? 'capture' : '20 s sample'
    return {
      handle,
      title: log.course.id + ' · seed ' + log.seed + ' · ' + type,
      reads: heatReads(log, course),
    }
  }
  return snapshot(engine, course, options)
}

// A path is an array of node and relationship values. Deduplicate across
// paths and rows, and bound the drawing separately from the results table.
export function graphRows(rows) {
  const nodes = new Map()
  const edges = new Map()
  function collect(item) {
    if (!item || typeof item !== 'object') return
    const { id, kind, properties: props } = item
    if (kind === 'node' && Array.isArray(item.labels)) {
      if (nodes.size < 150) nodes.set(id, { id, label: item.labels[0], props })
    } else if (kind === 'relationship' && item.type) {
      if (edges.size < 300)
        edges.set(id, { id, from: item.start_node, to: item.end_node, type: item.type, props })
    } else for (const value of Object.values(item)) collect(value)
  }
  collect(rows)
  return {
    nodes: [...nodes.values()],
    edges: [...edges.values()].filter((e) => nodes.has(e.from) && nodes.has(e.to)),
  }
}
