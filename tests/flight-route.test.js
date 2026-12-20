import assert from 'node:assert/strict'
import test from 'node:test'
import { flightGround } from '../src/flight-ground.js'
import { planRoute } from '../src/flight-route.js'
import { sites } from '../src/flight-sites.js'
import { grid } from './grid.js'

const ground = flightGround(grid)
const near = (a, b, epsilon = 1e-6) => assert.ok(Math.abs(a - b) < epsilon, a + ' vs ' + b)
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
// Distance from p to the line through a and b, in plan.
const offLine = (p, a, b) => Math.abs((p.x - a.x) * (b.z - a.z) - (p.z - a.z) * (b.x - a.x)) / flat(a, b)

function cruiseFloor(route, g = ground) {
  for (const p of route.points) {
    if (flat(p, route.hover) > 2000) assert.ok(g.clearance(p.x, p.y, p.z) >= 120 - 1e-9, JSON.stringify(p))
  }
}

const parked = (site, g = ground) => ({ x: site.x, y: g.height(site.x, site.z), z: site.z })
const starts = sites.filter((s) => s.role !== 'drop')
const drops = sites.filter((s) => s.role === 'drop')
const times = []

test('a route from every base and pickup reaches every drop above the clearance floor', () => {
  for (const start of starts) {
    for (const drop of drops) {
      const from = parked(start)
      const t = performance.now()
      const route = planRoute(ground, from, drop)
      times.push({ ms: performance.now() - t, from, drop })
      assert.ok(route.points.length > 1)
      near(route.points[0].x, from.x)
      near(route.points[0].z, from.z)
      assert.deepEqual(route.points.at(-1), { x: route.hover.x, y: route.hover.y, z: route.hover.z })
      let length = 0
      for (let k = 1; k < route.points.length; k++) {
        const a = route.points[k - 1],
          b = route.points[k]
        assert.ok(flat(a, b) <= 50 + 1e-6)
        length += flat(a, b)
        assert.ok(route.along[k] >= route.along[k - 1])
      }
      assert.equal(route.along[0], 0)
      assert.equal(route.along.length, route.points.length)
      near(route.along.at(-1), length)
      cruiseFloor(route)
    }
  }
})

// The test above plans every pair once, which warms the planner. A busy CI runner can still stall
// one plan, so the three slowest pairs are timed again three times each and keep their fastest run:
// a real slowdown slows every run, a stall only one. The limit is unchanged.
test('the slowest plan between any base or pickup and any drop takes under 150 ms', (t) => {
  assert.equal(times.length, starts.length * drops.length)
  const slowest = times.toSorted((a, b) => b.ms - a.ms).slice(0, 3)
  const best = slowest.map(({ from, drop }) => {
    let fastest = Infinity
    for (let k = 0; k < 3; k++) {
      const start = performance.now()
      planRoute(ground, from, drop)
      fastest = Math.min(fastest, performance.now() - start)
    }
    return fastest
  })
  const worst = Math.max(...best)
  t.diagnostic(
    'slowest first plan ms: ' + slowest[0].ms.toFixed(1) + ', worst best-of-three ms: ' + worst.toFixed(1),
  )
  assert.ok(worst < 150, worst + ' ms')
})

test('the hover sits on each drop approach line, 150 m out and 30 m above the shelf', () => {
  const from = parked(sites.find((s) => s.id === 'west-glacier'))
  for (const drop of drops) {
    const { hover, points } = planRoute(ground, from, drop)
    near(flat(hover, drop), 150)
    near(hover.x, drop.x - 150 * Math.sin(drop.heading))
    near(hover.z, drop.z + 150 * Math.cos(drop.heading))
    near(hover.y, ground.height(drop.x, drop.z) + 30)
    assert.equal(hover.heading, drop.heading)
    // The route arrives flying along the approach heading, toward the pad.
    const last = points.at(-2)
    near((hover.x - last.x) / flat(hover, last), Math.sin(drop.heading))
    near((hover.z - last.z) / flat(hover, last), -Math.cos(drop.heading))
  }
})

// A 10 km square of flat ground at sea level, far from every surveyed site.
function synthetic(raise) {
  const tile = { x: 0, z: 0, w: 250, h: 250, step: 40 }
  tile.land = new Uint8Array(tile.w * tile.h)
  tile.heights = new Float64Array(tile.w * tile.h)
  for (let j = 0; j < tile.h; j++)
    for (let i = 0; i < tile.w; i++) tile.heights[j * tile.w + i] = raise((i + 0.5) * 40, (j + 0.5) * 40)
  return flightGround([tile])
}
const site = { x: 3000, z: 8000, heading: Math.PI }
const start = { x: 3000, y: 0, z: 1500 }

test('a route bends around a ridge that the straight line would climb', () => {
  const g = synthetic((x, z) => (x < 6000 && Math.abs(z - 5000) < 400 ? 1500 : 0))
  const route = planRoute(g, start, site)
  let straightTop = 0
  for (let s = 0; s <= 1; s += 0.01) {
    straightTop = Math.max(straightTop, g.height(start.x, start.z + s * (route.hover.z - start.z)))
  }
  assert.equal(straightTop, 1500)
  assert.ok(Math.max(...route.points.map((p) => offLine(p, start, route.hover))) > 3000)
  assert.ok(Math.max(...route.points.map((p) => p.y)) < 1500)
  cruiseFloor(route, g)
})

test('without a valley route within the cost bound the route climbs straight over', () => {
  const g = synthetic((x, z) => (Math.abs(z - 5000) < 2000 ? 3000 : 0))
  const route = planRoute(g, start, site)
  for (const p of route.points) assert.ok(offLine(p, start, route.hover) < 1e-6)
  assert.ok(Math.max(...route.points.map((p) => p.y)) >= 3120)
  cruiseFloor(route, g)
  // The climb starts before the wall and never steeper than the profile grade.
  for (let k = 1; k < route.points.length; k++) {
    const a = route.points[k - 1],
      b = route.points[k]
    if (flat(b, route.hover) > 2000) assert.ok(Math.abs(b.y - a.y) <= 0.2 * flat(a, b) + 1e-6)
  }
})
