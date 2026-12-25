// Holds: decisions that last until a place on the course, what a mind makes them from, and the
// stand-in that supplies its rows in a comparison.
import assert from 'node:assert/strict'
import test from 'node:test'
import { Heat, passMargin } from '../src/heat.js'
import { HOLDS, heldSteer, hold, isPast, keep } from '../src/rivals/holds.js'
import { intent, onlyHolds } from '../src/rivals/intent.js'
import { VIEW } from '../src/rivals/perceive.js'
import { HORIZON, carrying, holdsFor, intentFrom } from '../src/relate/think.js'
import { heatSetup } from '../scripts/relate/heat-runner.mjs'
import { grid } from './grid.js'
import { makeCourse } from '../src/geo.js'
import { course, dt, engine, entries, finishes, lattice, lines, mindHeat, world } from './minds.js'
import { courseWorld, mindEngine, runMindHeat } from '../scripts/relate/minds-runner.mjs'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadEngine, rows } from '../scripts/relate/engine.mjs'
import { loadCapture, readIntents } from '../scripts/relate/load-capture.mjs'
import { captureFileName, captureHeat, captureText, readCapture } from '../src/heat-capture.js'
import { intentLog } from '../src/relate/statements/capture.js'

const { LAG, openMinds, tapedMinds } = await import('../src/relate/minds.js')
const { brain, minded } = await import('../src/rivals/minded.js')
const { comparisonArms } = await import('../scripts/relate/comparison-plan.mjs')
const { KNOWS, TEACH, entranceRows, entrances, strikeOf, trunkMemory } =
  await import('../scripts/relate/stand-in.mjs')
const { inForce, lineObserver, startFalls, treeFalls } = await import('../scripts/relate/mind-measures.mjs')

const follower = { gain: 1, damping: 0.35, margin: 0.9 }
const race = (over = {}) => ({
  phase: 'ski',
  d: 100,
  x: 0,
  v: 0,
  speed: 25,
  line: null,
  air: null,
  down: null,
  runIn: false,
  items: [],
  ...over,
})
const trunk = (over = {}) => hold({ kind: 'avoid', d: 130, x: 0.5, ...over })
const band = (over = {}) => hold({ kind: 'band', from: 90, to: 200, hi: -6.5, ...over })

test('a rider steers round a held trunk only when its own steer would pass too near', () => {
  const ask = (over, steer = 0, holds = [trunk()]) => heldSteer(race(over), steer, holds, follower)
  // Heading for the trunk from either side, it passes on the cheaper one.
  assert.ok(ask({ x: 0 }) < 0)
  assert.ok(ask({ x: 1 }) > 0)
  // Clear on either side, it is left alone, even beside a trunk that names the other side.
  for (const x of [-3, 3]) {
    assert.equal(ask({ x }), null)
    assert.equal(ask({ x }, 0, [trunk({ side: x < 0 ? 1 : -1 })]), null)
  }
  // From well clear, its own steer can still take it there.
  assert.notEqual(ask({ x: 5 }, -0.6), null)
  assert.ok(ask({ x: 0 }, 0, [trunk({ side: 1 })]) > 0)
  // Out of range, past it, down, in a run-in or on a fork, the hold asks nothing.
  assert.equal(ask({ d: 130 - HOLDS.before - 1 }), null)
  assert.equal(ask({ d: 130 + HOLDS.past + 0.1 }), null)
  assert.equal(ask({ down: { t: 0 } }), null)
  assert.equal(ask({ runIn: true }), null)
  assert.equal(ask({ line: { i: 0 } }), null)
  assert.notEqual(ask({ line: { i: 0 } }, 0, [trunk({ line: 0 })]), null)
  // In the air Race takes a steer the follower never gives.
  assert.ok(ask({ air: {} }) < 0)
})

test('no aim round a trunk lies beyond the edge, and each of several trunks counts', () => {
  const by = (x, side) => heldSteer(race({ x }), 0, [trunk({ x: 8, side })], follower)
  assert.ok(by(8.5) < 0 && by(8.5, 1) < 0)
  const two = [trunk({ d: 130, x: 6 }), trunk({ d: 145, x: 0 })]
  assert.ok(heldSteer(race({ x: 0.2 }), 0, two, follower) > 0)
  assert.ok(heldSteer(race({ x: 6.2 }), 0, two, follower) > 0)
  // One just passed does not hide the next.
  const next = [trunk({ d: 98, x: -0.5 }), trunk({ d: 110, x: 0.5 })]
  assert.ok(heldSteer(race({ x: 0 }), 0, next, follower) < 0)
})

// A course that is only its trees, in the bins of the snowpack. Each { d, x, line? } with x across the
// rider's own snow, as a hold's is.
const among = (...trees) => {
  const bins = Array.from({ length: 40 }, () => [])
  for (const { d, x, line = null } of trees) {
    const t = { d, x: x + (line ? line.offset(d) : 0), line, trunk: 0.7 }
    for (let i = Math.floor((d - 5) / 8); i <= Math.floor((d + 5) / 8); i++) bins[i].push(t)
  }
  return { snow: { bins } }
}

// What a rider asked for round a held trunk before it looked at any other tree, as it was written then:
// it shows that a trunk on its own is still passed in the same way.
function roundAlone({ d, x, v, speed: pace, line }, own, trunk) {
  const cut = line ? 9 : 13
  const speed = Math.max(pace, 5)
  const ahead = Math.min(30, Math.max(8, pace * 0.6))
  const want = x + (((own * cut + follower.damping * v) / (follower.gain + follower.damping)) * ahead) / speed
  if (trunk.d - d > 60 || d > trunk.d + 5) return null
  if (Math.abs(x + (want - x) * Math.min(1, Math.max(0, trunk.d - d) / ahead) - trunk.x) >= 1.7) return null
  const cost = (at) => (Math.abs(at) > (line ? 5 : 9.3) ? 99 : Math.abs(at - x) + 0.3 * Math.abs(at - want))
  const sides = [trunk.x - 2.2, trunk.x + 2.2]
  let aim = cost(sides[0]) <= cost(sides[1]) ? sides[0] : sides[1]
  if (trunk.side && cost(trunk.x + trunk.side * 2.2) < 99) aim = trunk.x + trunk.side * 2.2
  const wanted = (speed * (aim - x)) / Math.max(6, Math.min(ahead, trunk.d - d))
  return Math.min(1, Math.max(-1, (follower.gain * wanted - follower.damping * (v - wanted)) / cut))
}

// Rides a rider with these holds past the trees, its own steer making for the offset `want`, with the
// lag of the skis and nothing else of the snow. -> how far from the middle of each tree it passed, and
// how often it changed the side of the last one that it steered for.
function rideBy(trees, holds, { want: wish, x = wish, d = 100, speed = 25 }) {
  const r = race({ d, x, speed, course: among(...trees) })
  const clear = []
  const kept = {}
  let sides = 0
  let last = 0
  while (r.d < trees.at(-1).d + 6) {
    const want = typeof wish === 'function' ? wish(r.d) : wish
    const wanted = (r.speed * (want - r.x)) / 15
    const own = Math.max(-1, Math.min(1, (1.35 * wanted - 0.35 * r.v) / 13))
    const asked = heldSteer(r, own, holds, follower, kept)
    if (asked !== null && r.d < trees.at(-1).d) {
      const side = Math.sign(r.x + r.v / 8 - trees.at(-1).x)
      if (last && side !== last) sides++
      last = side
    }
    r.v += ((asked ?? own) * 13 - r.v) * 0.125
    const before = r.d
    r.x += r.v / 60
    r.d += r.speed / 60
    for (const [i, t] of trees.entries()) if (t.d > before && t.d <= r.d) clear[i] = Math.abs(r.x - t.x)
  }
  return { clear, sides }
}

// Three trees almost in line down the piste, as on Iceberg Lake, where the third is struck again and
// again and the way round it is on the side of the other two.
const inLine = [
  { d: 112, x: 7.2 },
  { d: 134, x: 7.5 },
  { d: 160, x: 8.44 },
]

test('the way round a held trunk clears the trees beside it as well', () => {
  const held = [trunk({ d: 160.2, x: 8.44 })]
  for (const want of [8.4, 8.8, 9.2]) {
    const { clear, sides } = rideBy(inLine, held, { want })
    // The widest trunk is 0.73 m from its middle to its bark.
    for (const [i, off] of clear.entries()) assert.ok(off > 0.9, `${want}: tree ${i} by ${off} m`)
    assert.ok(sides <= 1, `${want}: ${sides} changes of side`)
  }
  // It is across by the first tree it must clear and not by the held one, even where its own way led
  // into that first tree and it was told late.
  for (const speed of [15, 25, 40]) {
    const [off] = rideBy(inLine.slice(1), held, { want: 7.7, d: 122, speed }).clear
    assert.ok(off > 1.7, `${speed} m/s: by ${off} m`)
  }
  // Its own way passes the first two and strikes the third.
  assert.ok(rideBy(inLine, [], { want: 8.8 }).clear[2] < 0.7)
})

test('on Iceberg Lake a rider told of the tree at 1794 m passes all three that stand in line', () => {
  const lake = makeCourse(grid, 'iceberg-lake')
  const trees = lake.snow.trees.filter((t) => !t.line && t.d > 1740 && t.d < 1800)
  assert.deepEqual(
    trees.map((t) => t.d),
    [1746, 1768, 1794],
  )
  // Where the strikes there leave a rider standing, on the outer side of the trunk.
  const holds = [trunk({ d: 1794.2, x: trees[2].x + trees[2].trunk })]
  const strikes = (rules, { want, from }) => {
    const heat = new Heat(lake, [{ ...entries(1)[0], drive() {} }], { seed: 1, rules })
    const r = heat.riders[0].race
    Object.assign(r, { phase: 'ski', d: 1700, x: want, speed: 26, next: 2 })
    const hits = []
    while (r.d < 1800) {
      const own = Math.max(-1, Math.min(1, ((1.35 * r.speed * (want - r.x)) / 15 - 0.35 * r.v) / 13))
      const had = r.treeHits
      r.update(dt, new Set(), (r.d >= from ? heldSteer(r, own, holds, follower) : null) ?? own)
      if (r.treeHits > had) hits.push(trees.findLast((t) => t.d <= r.d).d)
    }
    return hits
  }
  for (const rules of ['2', '3'])
    for (const want of [8.7, 8.9]) {
      assert.deepEqual(strikes(rules, { want, from: Infinity }), [1794])
      // Told in good time, or only between the first tree and the second.
      for (const from of [0, 1747]) assert.deepEqual(strikes(rules, { want, from }), [], `${want} ${from}`)
    }
})

test('a held trunk with no tree in its way is passed exactly as before', () => {
  const fork = { i: 0, offset: () => 20 }
  let asked = 0
  for (const line of [null, fork])
    for (const [x, side] of [
      [0.5, undefined],
      [0.5, 1],
      [4.4, -1],
      [8.44, undefined],
      [-8, -1],
    ]) {
      const it = trunk({ x, side, line: line ? 0 : -1 })
      // The course's own tree there, a hand from where the strike left the rider, and none that counts:
      // one just out of the stretch, one behind, one on other snow and one that is far enough aside.
      const itself = { d: 129.8, x: x - 0.6, line }
      const aside = x > 0 ? x - 6.2 : x + 6.2
      const others = [
        { d: 135.1, x: x - 2, line },
        { d: 135.1, x: x + 2, line },
        { d: 100, x, line },
        { d: 128, x: aside, line },
      ]
      // On the other snow, where the way round would pass them.
      const there = [-2, 2].map((off) => ({
        d: 125,
        x: x + off + (line ? 20 : -20),
        line: line ? null : fork,
      }))
      for (const d of [69, 71, 100, 118, 127, 131, 136])
        for (const from of [-2.5, -1, -0.1, 0, 0.4, 1.2, 3])
          for (const own of [-0.6, -0.05, 0, 0.3])
            for (const speed of [12, 27]) {
              const at = { d, x: x + from, v: own * 4, speed, line }
              const want = roundAlone(at, own, it)
              if (want !== null) asked++
              const ask = (...trees) =>
                heldSteer(race({ ...at, course: among(...trees) }), own, [it], follower)
              assert.equal(ask(itself), want)
              if (d >= 100) assert.equal(ask(itself, ...others.filter((t) => t.d <= d || t.d > 130)), want)
              assert.equal(ask(itself, ...there), want)
              if (side === undefined && d <= 100) assert.equal(ask(itself, others[3]), want)
            }
    }
  assert.ok(asked > 500, `${asked} cases steer`)
})

test('a tree the way round would pass too near is passed on the same side', () => {
  const at = { d: 100, x: 0.2 }
  const ask = (holds, ...trees) => heldSteer(race({ ...at, course: among(...trees) }), 0, holds, follower)
  const held = [trunk({ x: 0 })]
  const alone = ask(held)
  assert.ok(alone > 0)
  // Beside the way to the right, it turns the rider left, which is now the shorter way.
  assert.ok(ask(held, { d: 122, x: 2.6 }) < 0)
  // Unless the hold names the right: then further right.
  const right = [trunk({ x: 0, side: 1 })]
  assert.ok(ask(right, { d: 122, x: 2.6 }) > ask(right))
  // Just past the trunk counts too, to HOLDS.past.
  assert.ok(ask(held, { d: 135, x: 2.6 }) < 0)
  // Of several that join, the aim lies outside the outermost and not outside the last one that joined.
  const three = [
    { d: 112, x: 2.1 },
    { d: 134, x: 2.6 },
    { d: 135, x: 4.6 },
  ]
  for (const off of rideBy(three, [trunk(three[1])], { want: 2.3, speed: 40 }).clear)
    assert.ok(off > 1.5, `round three: by ${off} m`)
  // In a fork the trees are measured from its middle.
  const fork = { i: 0, offset: (d) => 20 + d / 10 }
  const inFork = (...trees) =>
    heldSteer(race({ ...at, line: fork, course: among(...trees) }), 0, [trunk({ x: 0, line: 0 })], follower)
  assert.ok(inFork() > 0 && inFork({ d: 122, x: 2.6, line: fork }) < 0)
})

test('with no way round all of them inside the edge a rider goes round the held trunk alone', () => {
  const wall = [-7.5, -5.5, -3, 3, 5.5, 7.5].map((x, i) => ({ d: 121 + (i % 3) * 3, x }))
  const held = [trunk({ x: 0 })]
  for (const x of [-0.3, 0.3]) {
    const ask = (course) => heldSteer(race({ x, course }), 0, held, follower)
    assert.equal(ask(among(...wall)), roundAlone(race({ x }), 0, held[0]))
    // With one half of the wall gone there is a way, on that side.
    assert.ok(ask(among(...wall.slice(0, 3))) > 0)
    assert.ok(ask(among(...wall.slice(3))) < 0)
  }
})

test('a rider that has begun to go round a trunk stays on that side of it', () => {
  // Its own steer makes for the left of the trunk, and halfway there for a gate on the right.
  const only = [{ d: 150, x: 0 }]
  for (const turn of [115, 125, 132, 138, 142, 146]) {
    const want = (d) => (d < turn ? -0.5 : 5)
    const { clear, sides } = rideBy(only, [trunk({ d: 150, x: 0 })], { want, x: -0.5 })
    assert.ok(clear[0] > 1.5, `turned at ${turn}: by ${clear[0]} m`)
    assert.equal(sides, 0)
  }
  // The side is kept for that trunk alone, and only while it lies inside the edge.
  const held = trunk({ x: 0 })
  const kept = { d: 130, x: 0, side: -1 }
  const ask = (it, over, keep) => heldSteer(race(over), 0, [it], follower, keep)
  assert.ok(ask(held, { x: 0.5 }, {}) > 0)
  assert.ok(ask(held, { x: 0.5 }, { ...kept }) < 0)
  assert.ok(ask(held, { x: 0.5 }, { ...kept, d: 90 }) > 0)
  assert.ok(ask(trunk({ x: 8 }), { x: 8.4 }, { ...kept, x: 8, side: 1 }) < 0)
  // Its own steer that would pass on the other side does not let it go. Past the trunk it is free.
  assert.ok(ask(held, { x: 3 }, { ...kept }) < 0)
  assert.equal(ask(held, { x: 3 }, {}), null)
  assert.equal(ask(held, { x: 3, d: 131 }, { ...kept }), null)
})

test('a side taken or named is left when a tree beside the trunk turns it past the edge', () => {
  // Right of the trunk a tree leaves no way inside the edge. Left of it there is one, wide of another.
  const trees = [
    { d: 122, x: 3.5 },
    { d: 125, x: 7.5 },
  ]
  const at = { x: 6.5, course: among(...trees) }
  const ask = (side, keep) => heldSteer(race(at), 0, [trunk({ x: 5.5, side })], follower, keep)
  const left = ask(-1)
  assert.ok(left < roundAlone(race(at), 0, trunk({ x: 5.5, side: -1 })))
  assert.equal(ask(1), left)
  assert.equal(ask(undefined, { d: 130, x: 5.5, side: 1 }), left)
})

test('a rider goes on round the trees beside a trunk when its own steer is clear of the trunk alone', () => {
  // Its way round the held tree lies outside the other one. Halfway there its own steer, which makes for
  // the gap between them, is clear of the held tree and leads into the other.
  const trees = [
    { d: 126, x: -1.8 },
    { d: 129, x: -4.8 },
  ]
  const held = [trunk(trees[1])]
  assert.ok(rideBy(trees, [], { want: -3.2, speed: 40 }).clear[0] > 1.3)
  for (const off of rideBy(trees, held, { want: -3.2, speed: 40 }).clear) assert.ok(off > 1.7, `by ${off} m`)
  const kept = { d: 129, x: -4.8, side: 1, beside: [trees[0]] }
  const ask = (over, keep) =>
    heldSteer(race({ d: 115, course: among(...trees), ...over }), 0, held, follower, { ...keep })
  assert.ok(ask({ x: -1.5 }, kept) > 0)
  // Clear of both it is let go, and so is one that goes round the held tree alone.
  assert.equal(ask({ x: 0 }, kept), null)
  assert.equal(ask({ x: -1.5 }, { ...kept, beside: [] }), null)
  // A tree it has passed does not hold it, nor do those beside another trunk.
  assert.equal(ask({ x: -1.5, d: 127 }, kept), null)
  assert.equal(ask({ x: -1.5 }, { ...kept, d: 90 }), null)
})

test('two held trunks close together are gone round one after the other, each clear of both', () => {
  // The two on Rising Wolf, fifteen metres apart.
  const pair = [
    { d: 150, x: 3.01 },
    { d: 165, x: 0.29 },
  ]
  const holds = pair.map((t) => trunk(t))
  for (const held of [holds, holds.toReversed(), [holds[1]]])
    for (const want of [-1, 0, 0.5, 1.2, 1.6]) {
      const { clear, sides } = rideBy(pair, held, { want })
      for (const off of clear) assert.ok(off > 0.9, `${want}: ${clear}`)
      // Round the first on the left and the second on the right is a turn out and a turn back.
      assert.ok(sides <= (held.length > 1 ? 2 : 1), `${want}: ${sides} changes of side`)
    }
})

test('a rider too late to get across in front of a tree keeps to its own way until it is past it', () => {
  const held = [trunk({ d: 160.2, x: 8.44 })]
  const ask = (d, x = 9, v = 0) => heldSteer(race({ d, x, v, course: among(...inLine) }), 0, held, follower)
  assert.ok(ask(113) < 0)
  assert.equal(ask(129), null)
  // At 25 m/s it needs the last sixteen metres.
  assert.ok(ask(117) < 0)
  assert.equal(ask(119), null)
  assert.ok(ask(134.1) < 0)
  // Already on the inner side it has nothing to get across.
  assert.ok(ask(129, 7) !== null)
  // Nor does it give up halfway, in front of the tree.
  assert.ok(ask(129, 8.3, -4) < 0)
  // A side on which it need not wait comes first, also when it is the longer one.
  for (const [want, ...trees] of [
    [-5, { d: 113, x: -4.3 }, { d: 128, x: -6.4 }],
    [1.8, { d: 111, x: 0.9 }, { d: 117, x: 3 }],
  ])
    for (const off of rideBy(trees, [trunk(trees[1])], { want }).clear)
      assert.ok(off > 1.5, `making for ${want}: by ${off} m`)
  // Wherever it is told, at any speed of a race.
  for (const speed of [10, 25, 45])
    for (let d = 112; d < 134; d += 2) {
      const { clear } = rideBy(inLine.slice(1), held, { want: 9, d, speed })
      for (const off of clear) assert.ok(off > 0.8, `from ${d} at ${speed} m/s: ${clear}`)
    }
})

test('in the air, in a run-in and down, the trees beside a held trunk change nothing', () => {
  const held = [trunk({ d: 160.2, x: 8.44 })]
  const ask = (over) =>
    heldSteer(race({ d: 101, x: 8.8, course: among(...inLine.slice(1)), ...over }), 0, held, follower)
  assert.equal(ask({ runIn: true }), null)
  assert.equal(ask({ down: { t: 0 } }), null)
  assert.equal(ask({ phase: 'range' }), null)
  assert.ok(ask({ air: {} }) < 0)
  // Without a hold in force the trees are not there.
  assert.equal(ask({ x: 7.2, d: 90 }), null)
})

test('a band draws the rider in and keeps it in, but not past a gate or into a trunk', () => {
  const ask = (over, steer = 0, holds = [band()]) => heldSteer(race(over), steer, holds, follower)
  assert.ok(ask({ x: 0 }) < 0)
  assert.equal(ask({ x: -7 }), null)
  assert.ok(ask({ x: -7 }, 0.5) < 0.5)
  assert.equal(ask({ x: 0, d: 80 }), null)
  assert.equal(ask({ x: 0, d: 201 }), null)
  const gate = { kind: 'gate', d: 120, x: 0, width: 2.7, line: null }
  // Already where the gate and the band agree best, the rider holds that line until it is through.
  assert.ok(Math.abs(ask({ x: -1.8, items: [gate] })) < 1e-9)
  assert.ok(ask({ x: -1.8, items: [{ ...gate, done: true }] }) < 0)
  assert.ok(ask({ x: -7 }, 0, [trunk({ x: -7.2 }), band()]) > 0)
})

test('a hold is replaced or dropped only by one that names the same place', () => {
  const a = trunk()
  const b = trunk({ d: 145 })
  assert.deepEqual(keep([a], [b]), [a, b])
  assert.deepEqual(keep([a, b], [trunk({ side: 1 })]), [b, trunk({ side: 1 })])
  assert.deepEqual(keep([a, b], [trunk({ drop: true })]), [b])
  assert.deepEqual(keep([a], [band()]), [a, band()])
  assert.ok(isPast(a, 135.1) && !isPast(a, 135))
  assert.throws(() => hold({ kind: 'avoid', d: 1 }), /place of its trunk/)
  assert.throws(() => hold({ kind: 'band', from: 5, to: 5 }), /stretch/)
  assert.throws(() => hold({ kind: 'stop' }), /unknown hold/)
})

test('rows ahead become holds with their cause, once each, on the turn’s intent or on one of their own', () => {
  const near = { d: 250, x: 2, hits: 1, source: 'saw', rider: 'r2', t: 31 }
  const rows = {
    trunks: [near, { ...near, d: 99 }, { ...near, d: 100 + HORIZON + 1 }],
    entries: [{ from: 80, to: 255, side: -1, across: 6.5 }],
  }
  const holds = holdsFor(rows, 100)
  assert.deepEqual(holds, [
    hold({ kind: 'avoid', d: 250, x: 2, cause: { kind: 'trunk', rider: 'r2', t: 31 } }),
    hold({ kind: 'band', from: 80, to: 255, hi: -6.5, cause: { kind: 'entry' } }),
  ])
  assert.deepEqual(holdsFor(rows, 100, holds), [])
  assert.equal(carrying(null, [], 3), null)
  assert.ok(onlyHolds(carrying(null, holds, 3)))
  const it = intent({ tactic: 'block', target: 'r2', expiry: 4, reason: 'grudge' })
  assert.equal(carrying(it, [], 3), it)
  assert.deepEqual(carrying(it, holds, 3), { ...it, holds })
  assert.ok(!onlyHolds(carrying(it, holds, 3)))
})

test('with hazards off a rider takes no lane round ice, and still recovers on it', () => {
  const decision = { beliefs: [{ kind: 'ice', st: 5, lane: 4, conf: 1 }], steps: [], near: [] }
  const persona = { risk: 0.2, aggression: 0.5 }
  const at = { clock: 1, station: 5, lane: 4, lateral: 0, balance: 1, held: null }
  assert.equal(intentFrom(decision, persona, at).reason, 'hazard')
  assert.equal(intentFrom(decision, persona, at, undefined, { hazards: false }), null)
  const unsteady = { ...at, balance: 0.1 }
  assert.equal(intentFrom(decision, persona, unsteady, undefined, { hazards: false }).tactic, 'recover')
})

test('a hold outlives its intent’s expiry, a null and other intents, and ends past its place', () => {
  const rider = entries(1)[0]
  const heat = new Heat(course, [{ ...rider, drive: minded(rider.persona, lines, brain()) }], {
    seed: 1,
    rules: '2',
  })
  const [r] = heat.riders
  const entry = (tick, it) => ({ tick, t: 0, rider: r.id, ...it })
  const kept = trunk({ d: 40, x: 0 })
  const field = tapedMinds(heat, [
    entry(1, carrying(null, [kept], 0)),
    entry(2, { tactic: null, reason: 'rule' }),
    entry(3, intent({ tactic: 'conserve', expiry: 1, reason: 'map' })),
    entry(4, carrying(null, [trunk({ d: 60 })], 0)),
    entry(5, carrying(null, [trunk({ d: 60, drop: true })], 0)),
  ])
  for (const [tick, want] of [
    [1, [kept]],
    [2, [kept]],
    [3, [kept]],
    [4, [kept, trunk({ d: 60 })]],
    [5, [kept]],
  ]) {
    heat.ticks = tick
    field.due(r, heat)
    assert.deepEqual(field.holds(r), want, `tick ${tick}`)
  }
  heat.clock = 500
  assert.deepEqual(field.holds(r), [kept])
  r.race.d = 45.1
  assert.equal(field.holds(r), null)
})

test('the side a rider took round a trunk is forgotten with the heat', () => {
  // The path of one rider that comes at the same held place from the offset x.
  const path = (x) => {
    const heat = new Heat(course, entries(1), { seed: 1, rules: '2' })
    const [r] = heat.riders
    Object.assign(r.race, { phase: 'ski', d: 22, x, speed: 15 })
    tapedMinds(heat, [{ tick: 1, t: 0, rider: r.id, ...carrying(null, [trunk({ d: 60, x: -5 })], 0) }])
    const places = []
    while (r.race.d < 60) {
      heat.update(dt, new Set(), 0)
      places.push(r.race.x)
    }
    return places
  }
  const first = path(-6.5)
  const other = path(-1)
  // They pass it on opposite sides, so a side left over from one would turn the other.
  assert.ok(first.at(-1) < -5 && other.at(-1) > -5, `${first.at(-1)} ${other.at(-1)}`)
  assert.deepEqual(path(-6.5), first)
})

const candidate = comparisonArms({ ablate: 'trunks', learning: 'off', map: 'on', candidate: 'on' })
const kindsOf = (heat) => new Set(heat.intents.flatMap((e) => e.holds ?? []).map((h) => h.kind))

test('a heat raced on holds repeats from its tape with Relate absent', async (t) => {
  const { heat } = await mindHeat(candidate.mind)
  assert.deepEqual([...kindsOf(heat)].sort(), ['avoid', 'band'])
  // Nothing steers on the prices every rider starts with, on believed snow, or refuses a fork.
  assert.ok(!heat.intents.some((e) => e.reason === 'hazard' || e.reason === 'piste'))
  assert.ok(heat.intents.every((e) => e.reason !== 'map' || onlyHolds(e)))
  const again = new Heat(course, entries(), { seed: 4, rules: '2' })
  tapedMinds(again, JSON.parse(JSON.stringify(heat.intents)))
  while (!again.done) again.update(dt, new Set(), 0)
  assert.deepEqual(finishes(again), finishes(heat))
  assert.deepEqual(again.events, heat.events)

  await t.test('and from a capture file, straight or by way of the graph', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'holds-'))
    let file
    try {
      const path = join(dir, captureFileName(heat))
      writeFileSync(path, captureText(captureHeat(heat, { build: 'test' })))
      file = readCapture(readFileSync(path, 'utf8'))
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
    const db = loadCapture(await loadEngine(), file)
    let read
    try {
      read = readIntents(rows(db, intentLog))
    } finally {
      db.free()
    }
    for (const intents of [file.intents, read]) {
      // No Relate from here on.
      const third = new Heat(course, entries(), { seed: 4, rules: '2' })
      tapedMinds(third, intents)
      while (!third.done) third.update(dt, new Set(), 0)
      assert.deepEqual(third.events, heat.events)
      assert.deepEqual(finishes(third), finishes(heat))
      const holds = (list) => list.map(({ tick, t, rider, holds }) => ({ tick, t, rider, holds }))
      assert.deepEqual(holds(third.intents), holds(heat.intents))
    }
  })
  await t.test('and is the same as without trunk rows until a rider holds a trunk', async () => {
    const { heat: blind } = await mindHeat(candidate.trunks)
    assert.deepEqual([...kindsOf(blind)], ['band'])
    const first = heat.intents.find((e) => e.holds?.some((h) => h.kind === 'avoid'))
    const before = (list) => list.filter((e) => e.t < first.t)
    assert.ok(before(heat.events).length > 0)
    assert.deepEqual(before(blind.events), before(heat.events))
    assert.deepEqual(before(blind.intents), before(heat.intents))
    assert.notDeepEqual(blind.events, heat.events)
  })
  await t.test('and every trunk held was one that a fall the rider could know of had taught it', () => {
    for (const e of heat.intents)
      for (const { kind, d, cause } of e.holds ?? []) {
        if (kind !== 'avoid') continue
        const fall = heat.events.find((f) => f.kind === 'fall' && f.rider === cause.rider && f.t === cause.t)
        assert.equal(fall.cause, 'tree')
        assert.equal(strikeOf(heat.events, fall).d, d)
        // Learned in one turn, read a fifth of a second or more later in the next, and in force a
        // decision lag after that.
        assert.ok(e.t - cause.t > 0.39, `${e.t - cause.t} s`)
      }
  })
})

// The stand-in as --candidate on races it: with its rows as they were before a rider's graph gave them.
const asRaced = (heat, options) => trunkMemory(heat, { ...options, asRaced: true })

test('the stand-in gives the rows a rider’s graph gives, and those the experiments raced only when asked', () => {
  const at = (seq, d, over) => ({ seq, kind: 'tree', rider: 'b', d, ax: 1, line: -1, t: seq, ...over })
  // Within three metres of both others, the third strike is nearer the second.
  const events = [at(0, 500.0004), at(1, 504.0006), at(2, 502.5, { rider: 'c' }), at(3, 450)]
  const rowsOf = (make, over) => {
    const memory = make({ events }, { knows: 'marks', teach: 'strikes', ...over })
    const place = { d: 440, line: null, next: 4 }
    memory.observe(
      { id: 'a' },
      {
        ...{ from: 2, to: 4, seen: [], riders: [], at: place },
        places: [{ to: 4, d: 440, line: -1 }],
      },
    )
    return { ahead: memory.rows({ id: 'a' }, place), fork: memory.rows({ id: 'a' }, { ...place, line: {} }) }
  }
  const now = rowsOf(trunkMemory)
  assert.deepEqual(
    now.ahead.map(({ d, hits, source, why }) => [d, hits, source, why]),
    [
      [450, 1, 'saw', { how: 'saw', rider: 'b', t: 3, seq: 3 }],
      [500, 1, 'mark', { how: 'mark', rider: null, t: null, seq: 0 }],
      [504.001, 2, 'saw', { how: 'saw', rider: 'c', t: 2, seq: 2 }],
    ],
  )
  assert.deepEqual(now.fork, [])
  // The third strike came first, so the trunk is placed by it and takes the two others.
  const then = rowsOf(asRaced)
  assert.deepEqual(
    then.ahead.map(({ d, hits }) => [d, hits]),
    [
      [502.5, 3],
      [450, 1],
    ],
  )
  assert.deepEqual(then.fork, then.ahead)
})

test('a rider knows a trunk from its own fall or one it saw, at the strike and not where it came down', () => {
  const at = (seq, kind, rider, d, over) => ({ seq, kind, rider, d, ax: 1, line: -1, t: seq, ...over })
  const events = [
    at(0, 'tree', 'b', 500),
    at(1, 'fall', 'b', 530, { cause: 'tree' }),
    at(2, 'fall', 'c', 505, { cause: 'balance' }),
    at(3, 'tree', 'a', 501),
    at(4, 'fall', 'a', 501, { cause: 'tree' }),
    at(5, 'tree', 'd', 600),
    at(6, 'fall', 'd', 600, { cause: 'tree' }),
  ]
  const [a, b] = [{ id: 'a' }, { id: 'b' }]
  for (const read of [true, false]) {
    const memory = asRaced({ events }, { read })
    assert.deepEqual(memory.rows(a, { d: 400 }), [])
    memory.observe(a, {
      from: 0,
      to: 3,
      seen: [
        { seq: 1, rider: 'b' },
        { seq: 2, rider: 'c' },
      ],
    })
    const saw = { d: 500, x: 1, hits: 1, source: 'saw', rider: 'b', t: 1 }
    assert.deepEqual(memory.rows(a, { d: 400 }), read ? [saw] : [])
    // Its own fall counts even when it slid out of view of the place. The fall of d went unseen.
    memory.observe(a, { from: 3, to: 7, seen: [] })
    assert.deepEqual(memory.rows(a, { d: 400 }), read ? [{ ...saw, hits: 2, source: 'crashed' }] : [])
    assert.deepEqual(memory.rows(a, { d: 501 }), [])
    assert.deepEqual(memory.rows(b, { d: 400 }), [])
  }
})

// Events of a made-up heat, and what one rider's store holds of them.
const event = (seq, kind, rider, d, over) => ({ seq, kind, rider, d, ax: 1, line: -1, t: seq, ...over })
const a = { id: 'a' }

// One turn of a rider with nothing new to see but what `over` adds. Its record is written after its
// decision: { now, next } are the rows of this turn and of one just after it.
function turnOf(memory, heat, rider, place, over = {}) {
  const at = { lateral: 0, line: null, next: heat.events.length, ...place }
  const witnessed = { from: at.next, to: at.next, seen: [], riders: [], at, ...over }
  const now = memory.rows(rider, at, witnessed)
  memory.observe(rider, witnessed)
  const later = { ...at, next: heat.events.length }
  const next = memory.rows(rider, later, { ...witnessed, riders: [], at: { ...later, d: -1e3 } })
  return { now, next }
}

test('a mark is learned on the turn it comes into view, and not from afar or from a fork', () => {
  const heat = { events: [event(0, 'tree', 'b', 500), event(1, 'fall', 'b', 500, { cause: 'tree' })] }
  const fork = { i: 0 }
  const memory = asRaced(heat, { knows: 'marks' })
  for (const at of [{ d: 419.9 }, { d: 450, line: fork }, { d: 450, next: 1 }])
    turnOf(memory, heat, a, at, { from: 0 })
  assert.deepEqual(memory.learned(), [])
  const row = { d: 500, x: 1, hits: 1, source: 'mark', rider: 'b', t: 1 }
  assert.deepEqual(turnOf(memory, heat, a, { d: 420 }), { now: [], next: [row] })
  assert.deepEqual(turnOf(memory, heat, a, { d: 499 }), { now: [row], next: [row] })
  // It stays known out of sight. A mark behind a rider teaches nobody.
  assert.equal(turnOf(memory, heat, a, { d: 430, line: fork }).now.length, 1)
  turnOf(memory, heat, { id: 'c' }, { d: 501 })
  assert.deepEqual(
    memory.learned().map(({ knower, since }) => [knower, since]),
    [['a', 2]],
  )
  // A turn that also saw the fall makes it one it saw, and the same strike counts once.
  const saw = turnOf(memory, heat, a, { d: 430 }, { from: 0, seen: [{ seq: 1, rider: 'b' }] })
  assert.deepEqual(saw.next, [{ ...row, source: 'saw' }])
})

// A heat in which b struck a trunk at 500 m in the air and lies at 510 m, for whatever cause.
const downAt = (cause, { strike = 'tree' } = {}) => ({
  events: [event(0, strike, 'b', 500), event(1, 'fall', 'b', 510, { cause })],
})
const lying = (over) => ({ riders: [{ id: 'b', d: 510, lateral: 1, down: 'tree', ...over }] })

test('a rider down after a tree fall teaches the trunk to one that comes into view behind it', () => {
  const learns = (knows, riders, { d = 440, heat = downAt('tree') } = {}) =>
    turnOf(asRaced(heat, { knows }), heat, a, { d }, riders)
  const row = { d: 500, x: 1, hits: 1, source: 'saw', rider: 'b', t: 1 }
  assert.deepEqual(learns('down', lying()), { now: [], next: [row] })
  for (const knows of ['own', 'saw']) assert.deepEqual(learns(knows, lying()).next, [])
  // Up again, or down for another reason, it teaches nothing. Nor does one that is not in view.
  for (const down of [null, 'balance', 'knockdown', 'landing'])
    assert.deepEqual(learns('down', lying({ down })).next, [])
  assert.deepEqual(learns('down', { riders: [] }).next, [])
  assert.deepEqual(learns('down', lying({ d: 439 }), { d: 440 }).next, [])
  // The trunk of its last fall, and not one it struck before that or is still to strike.
  const twice = downAt('tree')
  twice.events.push(event(2, 'tree', 'b', 560), event(3, 'fall', 'b', 560, { cause: 'tree' }))
  assert.deepEqual(
    learns('down', lying({ d: 515 }), { heat: twice }).next.map((r) => r.d),
    [560],
  )
  const early = turnOf(asRaced(twice, { knows: 'down' }), twice, a, { d: 440, next: 2 }, lying())
  assert.deepEqual(early.next, [row])
  // A trunk in a fork is not one on the piste.
  const inFork = { events: downAt('tree').events.map((e) => ({ ...e, line: 0 })) }
  assert.deepEqual(learns('down', lying(), { heat: inFork }).next, [])
})

// Two riders of a real field, stood where the test wants them. One struck a trunk at 620 m and lies
// there. The other was 200 m behind on the turn that first heard of it, and two seconds later is
// `behind` metres behind. By level: the trunks it knows after that turn.
async function comesUpon({ behind = 70, cause = 'tree', ...fallen } = {}) {
  const heat = new Heat(course, entries(2), { seed: 4, rules: '2' })
  const [b, watcher] = heat.riders
  const stores = Object.fromEntries(['saw', 'down'].map((k) => [k, asRaced(heat, { knows: k })]))
  let turns = 0
  const field = await openMinds(engine, heat, {
    lines,
    lattice,
    world: () => world,
    routes: false,
    budgetMs: Infinity,
    trunks: {
      rows: () => [],
      observe(rider, witnessed) {
        if (rider !== watcher) return
        turns++
        for (const store of Object.values(stores)) store.observe(rider, witnessed)
      },
    },
  })
  const turn = async () => {
    for (const before = turns; turns === before;) {
      heat.clock += 0.05
      heat.ticks += LAG
      for (const r of heat.riders) field.due(r, heat)
      field.frame()
      await field.settle()
    }
  }
  try {
    for (const r of heat.riders) r.race.phase = 'ski'
    b.race.d = 620
    watcher.race.d = 420
    heat.log(b, 'tree', '')
    heat.log(b, 'fall', '', { cause })
    b.race.down = { cause, t: 0, recovery: 9, side: 1 }
    await turn()
    heat.clock += 2
    Object.assign(b.race, fallen)
    watcher.race.d = 620 - behind
    await turn()
    return Object.values(stores).map((store) => store.learned().map((r) => [r.d, r.source, r.rider === b.id]))
  } finally {
    await field.close()
  }
}

test('a rider that comes into view of one lying at a tree learns of it from its turn', async () => {
  assert.deepEqual(await comesUpon(), [[], [[620, 'saw', true]]])
  assert.deepEqual(await comesUpon({ behind: 80 }), [[], [[620, 'saw', true]]])
  for (const [why, over] of Object.entries({
    'up again': { down: null },
    'too far': { behind: 81 },
    'behind it': { behind: -5 },
    'on another line': { line: course.glades[0] },
    'down for another cause': { cause: 'balance' },
  }))
    assert.deepEqual(await comesUpon(over), [[], []], why)
})

test('what a turn perceives waits for the rider’s next turn, except what it is told', () => {
  // By level, a heat in which only that level's own way of knowing teaches.
  const heat = downAt('tree')
  const strike = { from: 0, seen: [{ seq: 1, rider: 'b' }] }
  const ways = { saw: strike, down: lying(), marks: {} }
  for (const [knows, over] of Object.entries(ways))
    for (const late of [true, false]) {
      const { now, next } = turnOf(asRaced(heat, { knows, late }), heat, a, { d: 440 }, over)
      assert.deepEqual([now.length, next.length], [late ? 0 : 1, 1], `${knows} ${late}`)
    }
  for (const late of [true, false])
    assert.equal(turnOf(asRaced(heat, { knows: 'heard', late }), heat, a, { d: 440 }).now.length, 1)
  // Its own strike too, though no race takes a rider back above a trunk it struck.
  const mine = { events: [event(0, 'tree', 'a', 500), event(1, 'fall', 'a', 500, { cause: 'tree' })] }
  for (const late of [true, false]) {
    const { now, next } = turnOf(asRaced(mine, { knows: 'own', late }), mine, a, { d: 499 }, { from: 0 })
    assert.deepEqual([now.length, next.length], [late ? 0 : 1, 1])
  }
})

test('what is told is known on the first turn after the strike, wherever the rider is', () => {
  const heat = { events: [event(0, 'fall', 'b', 90, { cause: 'balance' })] }
  const memory = asRaced(heat, { knows: 'heard', teach: 'strikes' })
  assert.deepEqual(memory.rows(a, { d: 320, line: null, next: 1 }), [])
  heat.events.push(event(1, 'tree', 'b', 500))
  assert.deepEqual(memory.rows(a, { d: 320, line: { i: 0 }, next: 1 }), [])
  assert.deepEqual(memory.rows(a, { d: 320, line: { i: 0 }, next: 2 }), [
    { d: 500, x: 1, hits: 1, source: 'told', rider: 'b', t: 1 },
  ])
  memory.rows({ id: 'c' }, { d: 10, line: null, next: 2 })
  assert.equal(memory.learned().length, 2)
})

test('a strike without a fall teaches only when strikes do, by the same view as a fall', () => {
  const events = [
    event(0, 'tree', 'b', 500),
    event(1, 'tree', 'a', 520),
    event(2, 'tree', 'b', 540, { line: 0 }),
    event(3, 'tree', 'b', 600),
    event(4, 'fall', 'b', 605, { cause: 'tree' }),
  ]
  const known = (teach, at, seen = []) => {
    const memory = asRaced({ events }, { teach })
    memory.observe(a, { from: 0, to: 5, seen, at })
    return memory.learned().map((r) => [r.d, r.source])
  }
  const fell = [{ seq: 4, rider: 'b' }]
  assert.deepEqual(known('falls', { d: 520 }), [])
  assert.deepEqual(known('strikes', { d: 520, line: null }), [
    [500, 'saw'],
    [520, 'crashed'],
    [600, 'saw'],
  ])
  assert.deepEqual(known('strikes', { d: 521, line: null }), [
    [520, 'crashed'],
    [600, 'saw'],
  ])
  assert.deepEqual(known('strikes', { d: 520, line: { i: 0 } }), [[520, 'crashed']])
  // The fall came into view and the strike did not.
  assert.deepEqual(known('strikes', { d: 622, line: null }, fell), [
    [520, 'crashed'],
    [600, 'saw'],
  ])
  assert.throws(() => trunkMemory({ events }, { knows: 'all' }), /knows trunks by/)
  assert.throws(() => trunkMemory({ events }, { teach: 'all' }), /taught by/)
})

const learner = comparisonArms({
  learning: 'off',
  map: 'on',
  candidate: 'on',
  knows: 'marks',
  teach: 'strikes',
})
const chosen = comparisonArms({
  learning: 'off',
  map: 'on',
  candidate: 'on',
  knows: 'down',
  entry: 'clear',
  payoffs: 'off',
})

test('each way of knowing knows what the last did, never reads the trees, and replays from a tape', async () => {
  const own = makeCourse(grid, 'rising-wolf')
  // Any read of the course's trees from inside a store throws.
  let inside = false
  for (const key of ['trees', 'bins']) {
    const value = own.snow[key]
    Object.defineProperty(own.snow, key, {
      get() {
        if (inside) throw new Error('a store read the trees')
        return value
      },
    })
  }
  const within = (fn) => {
    inside = true
    try {
      return fn()
    } finally {
      inside = false
    }
  }
  assert.throws(() => within(() => own.snow.trees), /read the trees/)
  assert.throws(() => within(() => own.snow.bins), /read the trees/)
  // The heat races on marks and strikes. The other stores learn beside it and steer nobody.
  const stores = {}
  const trunks = (heat) => {
    for (const teach of TEACH)
      for (const knows of KNOWS) stores[knows + ' ' + teach] = asRaced(heat, { knows, teach })
    const each = (fn) => within(() => Object.fromEntries(Object.entries(stores).map(([k, s]) => [k, fn(s)])))
    return {
      observe: (rider, witnessed) => each((s) => s.observe(rider, witnessed)),
      rows: (rider, at, witnessed) => {
        // This turn began on this tick, so what it had in view can be read off the heat again.
        assert.deepEqual(
          witnessed.riders.map((r) => r.id),
          heat.riders
            .filter((o) => o !== rider && o.race.phase === 'ski' && o.race.line?.i === at.line?.i)
            .filter((o) => o.race.d - at.d <= VIEW.ahead && at.d - o.race.d <= VIEW.behind)
            .map((o) => o.id),
        )
        const rows = each((s) => s.rows(rider, at, witnessed))
        // A rider is past the trunk it struck, so its own strikes alone never come up again.
        for (const teach of TEACH) assert.deepEqual(rows['own ' + teach], [])
        return rows['marks strikes']
      },
    }
  }
  const options = { ...learner.mind, trunks }
  const { heat } = await runMindHeat(own, entries(), {
    seed: 4,
    rules: '2',
    engine,
    world,
    lines,
    lattice,
    ...options,
  })
  const { heat: plainly } = await mindHeat(learner.mind)
  assert.deepEqual(plainly.events, heat.events)
  assert.deepEqual(plainly.intents, heat.intents)

  const strikes = (name) =>
    new Set(stores[name].learned().flatMap((r) => [...r.strikes].map((s) => r.knower + '@' + s)))
  const subset = (few, many) =>
    assert.deepEqual(
      [...strikes(few)].filter((s) => !strikes(many).has(s)),
      [],
    )
  for (const teach of TEACH)
    for (const [i, knows] of KNOWS.slice(1).entries()) subset(`${KNOWS[i]} ${teach}`, `${knows} ${teach}`)
  for (const knows of KNOWS) subset(knows + ' falls', knows + ' strikes')
  // And each adds something in this heat, but for down: here nobody came upon a rider lying at a tree
  // whose fall it had not seen.
  const sizes = KNOWS.filter((k) => k !== 'down').map((knows) => strikes(knows + ' strikes').size)
  assert.ok(
    sizes.every((n, i) => n > (sizes[i - 1] ?? 0)),
    sizes.join(),
  )
  assert.ok(strikes('heard falls').size < strikes('heard strikes').size)

  const again = new Heat(course, entries(), { seed: 4, rules: '2' })
  tapedMinds(again, JSON.parse(JSON.stringify(heat.intents)))
  while (!again.done) again.update(dt, new Set(), 0)
  assert.ok(kindsOf(heat).has('avoid'))
  assert.deepEqual(again.events, heat.events)
  assert.deepEqual(finishes(again), finishes(heat))
})

test('a heat of riders that line up when the way is clear repeats from its tape', async () => {
  let source
  const { heat } = await mindHeat({ ...chosen.mind, entry: (h) => (source = chosen.mind.entry(h)) })
  // Some ride for the entrance and some do not.
  const n = source.linedUp().length
  assert.ok(n > 0 && n < 8, `${n} lined up`)
  assert.ok(kindsOf(heat).has('band'))
  const again = new Heat(course, entries(), { seed: 4, rules: '2' })
  tapedMinds(again, JSON.parse(JSON.stringify(heat.intents)))
  while (!again.done) again.update(dt, new Set(), 0)
  assert.deepEqual(again.events, heat.events)
  assert.deepEqual(finishes(again), finishes(heat))
})

test('only forks whose jump lands a rider on their approach get an entry row', () => {
  const rows = (id, rules = '3') => {
    const c = makeCourse(grid, id)
    const setup = heatSetup(c, { seed: 1, riders: 8, rules, difficulty: 'normal', policy: 'v2' })
    const heat = new Heat(c, setup.make(), { seed: 1, rules, start: setup.start })
    return entranceRows(heat).map((r) => [heat.course.glades.findIndex((g) => g.enter === r.to), r.side])
  }
  assert.deepEqual(rows('logan-pass'), [[0, -1]])
  assert.deepEqual(rows('rising-wolf'), [[0, -1]])
  assert.deepEqual(rows('numa-woods'), [[1, 1]])
  assert.deepEqual(rows('lake-mcdonald'), [])
  assert.deepEqual(rows('garden-wall'), [])
})

// Riders abreast above the first fork of Logan Pass, whose side is the left (-1), and what each is given.
test('with a clear way asked for, only a rider with nobody nearer the fork’s side lines up', () => {
  const c = makeCourse(grid, 'logan-pass')
  const setup = heatSetup(c, { seed: 1, riders: 8, rules: '3', difficulty: 'normal', policy: 'v2' })
  const heat = new Heat(c, setup.make(), { seed: 1, rules: '3', start: setup.start })
  const [row] = entranceRows(heat)
  assert.equal(row.side, -1)
  const field = [-6, -2, 2, 6].map((lateral, i) => ({ id: 'r' + i, d: row.from + 5, lateral, down: null }))
  const ask = (source, me, riders = field.filter((r) => r !== me)) =>
    source.rows(me, { d: me.d, lateral: me.lateral, line: null }, { riders })

  const clear = entrances(heat, { clear: true })
  assert.deepEqual(
    field.map((r) => ask(clear, r).length),
    [1, 0, 0, 0],
  )
  // The answer stands: for the one given it with others now nearer the side, and for those refused, alone.
  assert.deepEqual(ask(clear, { ...field[0], lateral: 9 }), [row])
  for (const r of field.slice(1)) assert.deepEqual(ask(clear, r, []), [])
  assert.deepEqual(clear.linedUp(), ['r0'])

  const only = (me, riders) => ask(entrances(heat, { clear: true }), me, riders).length
  assert.equal(only(field[3], []), 1)
  // Level with it is not further over. One past the entrance is out of the way, and one short of it is not.
  assert.equal(only(field[1], [{ ...field[2], lateral: -2 }]), 1)
  const late = { ...field[1], d: row.to - 30 }
  assert.equal(only(late, [{ ...field[0], d: row.to + 1 }]), 1)
  assert.equal(only(late, [{ ...field[0], d: row.to - 1 }]), 0)
  // Before the row begins nothing is given or decided.
  const wait = entrances(heat, { clear: true })
  const before = { ...field[1], d: row.from - 1 }
  assert.deepEqual(ask(wait, before, [field[0]]), [])
  assert.deepEqual(ask(wait, field[1], []), [row])

  const all = entrances(heat)
  assert.deepEqual(all.linedUp(), [])
  for (const r of field) assert.deepEqual(ask(all, r), [row])
  assert.equal(all.linedUp().length, 4)
})

// Riders on Logan Pass above its first fork, whose side is the left (-1). ask() gives what each setting
// gives a rider on the turn that finds it there with `others` in view, and checks that clear gives all
// that chase does.
function chasing() {
  const c = makeCourse(grid, 'logan-pass')
  const setup = heatSetup(c, { seed: 1, riders: 8, rules: '3', difficulty: 'normal', policy: 'v2' })
  const heat = new Heat(c, setup.make(), { seed: 1, rules: '3', start: setup.start })
  const [row] = entranceRows(heat)
  const sources = { clear: entrances(heat, { clear: true }), chase: entrances(heat, { chase: true }) }
  const ask = (me, others) => {
    const at = { d: me.d, lateral: me.lateral, line: null }
    const [clear, chase] = Object.values(sources).map((s) => s.rows(me, at, { riders: others }))
    if (chase.length) assert.deepEqual(chase, clear)
    return { clear: clear.length, chase: chase.length }
  }
  const rider = (id, along, lateral) => ({ id, d: row.from + along, lateral, down: null })
  return { heat, row, sources, ask, rider }
}

test('a rider lines up to chase only with a clear way and a rival ahead of it in view', () => {
  const both = { clear: 1, chase: 1 }
  const clearOnly = { clear: 1, chase: 0 }
  const neither = { clear: 0, chase: 0 }

  // Abreast at the start, none ahead by more than the margin: the outermost has a clear way and no rival.
  const start = chasing()
  const field = [-6, -2, 2, 6].map((lateral, i) => start.rider('r' + i, 5 + (i * passMargin) / 3, lateral))
  assert.deepEqual(
    field.map((r) =>
      start.ask(
        r,
        field.filter((o) => o !== r),
      ),
    ),
    [clearOnly, neither, neither, neither],
  )
  assert.deepEqual(start.sources.chase.linedUp(), [])
  assert.deepEqual(start.sources.clear.linedUp(), ['r0'])

  const once = (me, others) => {
    const { ask, rider } = chasing()
    return ask(
      rider('me', ...me),
      others.map(([along, x], i) => rider('o' + i, along, x)),
    )
  }
  assert.deepEqual(once([40, 0], [[70, 3]]), both)
  assert.deepEqual(once([40, 0], [[10, 3]]), clearOnly)
  assert.deepEqual(once([40, 0], []), clearOnly)
  assert.deepEqual(once([40, 0], [[40 + passMargin - 0.1, 3]]), clearOnly)
  assert.deepEqual(once([40, 0], [[40 + passMargin, 3]]), clearOnly)
  assert.deepEqual(once([40, 0], [[40 + passMargin + 0.1, 3]]), both)
  // A rider between it and the fork's side shuts the way, whether or not there is a rival to catch.
  assert.deepEqual(once([40, 0], [[42, -3]]), neither)
  assert.deepEqual(
    once(
      [40, 0],
      [
        [42, -3],
        [70, 3],
      ],
    ),
    neither,
  )
  // Nor is the way clear when the only rival is on that side.
  assert.deepEqual(once([40, 0], [[70, -3]]), neither)
})

test('a rival past the entrance is still one to catch', () => {
  const { row, ask, rider } = chasing()
  const long = row.to - row.from
  // Even on the fork's side, where it is out of the way.
  assert.deepEqual(ask(rider('a', long - 20, 0), [rider('b', long + 10, -3)]), { clear: 1, chase: 1 })
  assert.deepEqual(ask(rider('c', long - 20, 0), [rider('b', long - 1, -3)]), { clear: 0, chase: 0 })
})

test('whether a rider has a rival to catch is asked once, on its first turn inside the row', () => {
  const { heat, row, sources, ask, rider } = chasing()
  const { chase } = sources
  // Before the row begins nothing is given or asked.
  assert.deepEqual(ask(rider('a', -1, 0), [rider('b', 30, 3)]), { clear: 0, chase: 0 })
  assert.equal(chase.asked(), 0)
  assert.deepEqual(ask(rider('a', 1, 0), [rider('b', 30, 3)]), { clear: 1, chase: 1 })
  // The rival falls back, or goes out of view.
  assert.deepEqual(ask(rider('a', 30, 0), [rider('b', 20, 3)]), { clear: 1, chase: 1 })
  assert.deepEqual(ask(rider('a', 31, 0), []), { clear: 1, chase: 1 })
  // One that had none does not get the row when a rival turns up.
  assert.deepEqual(ask(rider('b', 20, 3), [rider('c', 10, 5)]), { clear: 1, chase: 0 })
  assert.deepEqual(ask(rider('b', 25, 3), [rider('c', 60, 5)]), { clear: 1, chase: 0 })
  assert.deepEqual(chase.linedUp(), ['a'])
  assert.equal(chase.asked(), 2)
  // The heat's riders are all at the start, so a is noted as the leader, where it was first given the row.
  assert.ok(heat.riders.every((r) => r.race.d < row.from + 1))
  const first = { rider: 'a', row: 0, d: Math.round((row.from + 1) * 10) / 10, place: 1 }
  assert.deepEqual(chase.linedUpAt(), [first])
})

test('an entrance is noted once a rider, with its place among every rider of the heat', () => {
  const c = makeCourse(grid, 'hidden-lake')
  const setup = heatSetup(c, { seed: 1, riders: 8, rules: '3', difficulty: 'normal', policy: 'v2' })
  const heat = new Heat(c, setup.make(), { seed: 1, rules: '3', start: setup.start })
  const [one, two] = entranceRows(heat)
  const all = entrances(heat)
  const clear = entrances(heat, { clear: true })
  const turn = (rider) => {
    const at = { d: rider.race.d, lateral: rider.race.lateral, line: null }
    for (const source of [all, clear]) source.rows(rider, at, { riders: [] })
  }
  const [a, b, last] = heat.riders
  heat.riders.forEach((r, i) => (r.race.d = one.from + 60 - i))
  a.race.d = b.race.d = one.from + 60.04
  last.race.d = one.from + 0.26
  for (const r of [last, a, b, a]) turn(r)
  const at = (d) => Math.round(d * 10) / 10
  const noted = [
    { rider: last.id, row: 0, d: at(last.race.d), place: 8 },
    { rider: a.id, row: 0, d: at(a.race.d), place: 1 },
    { rider: b.id, row: 0, d: at(b.race.d), place: 1 },
  ]
  assert.deepEqual(all.linedUpAt(), noted)
  assert.deepEqual(clear.linedUpAt(), noted)
  // Its second entrance is another entry, and the rider is still counted once. Without a choice to make
  // the row is given from as far off as a rider plans, before it asks inside it.
  a.race.d = two.from - 5
  turn(a)
  const next = { rider: a.id, row: 1, d: at(a.race.d), place: 1 }
  assert.deepEqual(all.linedUpAt(), [...noted, next])
  assert.deepEqual(clear.linedUpAt(), noted)
  assert.deepEqual([all.asked(), clear.asked()], [3, 3])
  a.race.d = two.from + 5
  turn(a)
  assert.deepEqual(all.linedUpAt(), [...noted, next])
  assert.deepEqual(clear.linedUpAt(), [...noted, { ...next, d: at(a.race.d) }])
  assert.deepEqual([all.asked(), clear.asked()], [4, 4])
  for (const source of [all, clear]) assert.deepEqual(source.linedUp(), [last.id, a.id, b.id])
})

test('falls at the start are those in the first hundred metres', () => {
  const fall = (d, kind = 'fall') => event(0, kind, 'a', d)
  assert.equal(startFalls([fall(0), fall(100), fall(100.1), fall(50, 'tree')]), 2)
})

test('two strikes are one trunk within three metres along and two across', () => {
  const rows = (d, ax) => {
    const heat = { events: [event(0, 'tree', 'b', 500), event(1, 'tree', 'b', d, { ax })] }
    const memory = asRaced(heat, { knows: 'heard', teach: 'strikes' })
    return memory.rows(a, { d: 400, line: null, next: 2 }).map((r) => r.hits)
  }
  assert.deepEqual(rows(502.9, 2.9), [2])
  assert.deepEqual(rows(503.1, 1), [1, 1])
  assert.deepEqual(rows(500, 3.1), [1, 1])
})

test('a repeat tree fall is one at a trunk struck earlier in the heat, by anyone', () => {
  const trees = [
    { d: 500, x: 1, line: -1 },
    { d: 514, x: 1, line: -1 },
    { d: 500, x: 1, line: 0 },
  ]
  const hit = (seq, rider, d, line = -1) => [
    { seq, kind: 'tree', rider, d, ax: 1.6, line },
    { seq: seq + 1, kind: 'fall', cause: 'tree', rider, d: d + 9, ax: 1.6, line },
  ]
  const events = [...hit(0, 'a', 500), ...hit(2, 'b', 514), ...hit(4, 'a', 500, 0), ...hit(6, 'a', 500)]
  const none = {
    knownTreeFalls: null,
    knownInTimeTreeFalls: null,
    knownNotice: null,
    trunksKnown: null,
  }
  assert.deepEqual(treeFalls(events, trees), { treeFalls: 4, repeatTreeFalls: 1, ...none })
  // a knew the trunk before its second strike there. b learned its trunk only by striking it.
  const learned = [
    { knower: 'a', d: 500, x: 1.6, source: 'crashed', since: 2 },
    { knower: 'b', d: 514, x: 1.6, source: 'crashed', since: 4 },
    { knower: 'b', d: 500, x: 1.6, source: 'saw', since: 2 },
  ]
  assert.deepEqual(treeFalls(events, trees, learned), {
    treeFalls: 4,
    repeatTreeFalls: 1,
    knownTreeFalls: 1,
    knownInTimeTreeFalls: null,
    knownNotice: null,
    trunksKnown: { crashed: 2, saw: 1, mark: 0, told: 0 },
  })
})

test('a known tree fall counts as in time only when the rider had its whole dodge left', () => {
  const trees = [{ d: 500, x: 1, line: -1 }]
  const events = [
    { seq: 0, kind: 'tree', rider: 'a', d: 500, ax: 1, line: -1 },
    { seq: 1, kind: 'fall', cause: 'tree', rider: 'a', d: 500, ax: 1, line: -1 },
  ]
  // Half a metre a tick, from 0 at tick 0: the twelve ticks to an intent take 5.5 m by the tick it is due.
  const places = { a: Array.from({ length: 1001 }, (_, i) => i / 2) }
  const about = (read, since = 0) => {
    const row = { knower: 'a', d: 500, x: 1, source: 'mark', since, read }
    const m = treeFalls(events, trees, [row], places)
    return [m.knownTreeFalls, m.knownInTimeTreeFalls, m.knownNotice]
  }
  const at = (d, late = 0) => ({ d, tick: d * 2 + late })
  assert.deepEqual(about(at(434.5)), [1, 1, [60]])
  assert.deepEqual(about(at(435)), [1, 0, [59.5]])
  // The turn counts from when it began, and one that came back after its due tick from there.
  assert.deepEqual(about(at(434.5, 11)), [1, 1, [60]])
  assert.deepEqual(about(at(434.5, 13)), [1, 0, [59]])
  // Known, and never in force before the trunk.
  assert.deepEqual(about(at(496)), [1, 0, [0]])
  assert.deepEqual(about(null), [1, 0, [0]])
  assert.deepEqual(about(at(400), 1), [0, 0, []])
})

for (const fps of ['unpaced', '30'])
  test(`the place a known trunk comes into force is where the rider takes up its hold (${fps})`, async () => {
    const watch = lineObserver()
    let memory
    const trunks = (heat) => (memory = asRaced(heat, { knows: 'marks', teach: 'strikes' }))
    // On a simulated clock the paced heat repeats too, however busy the machine.
    let now = 0
    const own = await mindEngine({ worker: true, now: () => (now += 0.02) })
    const snow = await courseWorld(own, course)
    const { heat } = await mindHeat({
      ...learner.mind,
      trunks,
      fps,
      engine: own,
      world: snow,
      each: watch.each,
    })
    await snow.free()
    let held = 0
    for (const r of memory.learned()) {
      const taken = heat.intents.find(
        (e) => e.rider === r.knower && e.holds?.some((h) => h.kind === 'avoid' && h.d === r.d && h.x === r.x),
      )
      if (!taken) continue
      held++
      assert.equal(inForce(r.read, watch.places[r.knower]).tick, taken.tick)
    }
    assert.ok(held > 3, `${held} held`)
  })
