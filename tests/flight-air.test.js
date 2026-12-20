import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createAir, density } from '../src/flight-air.js'
import { flightGround } from '../src/flight-ground.js'
import { siteById } from '../src/flight-sites.js'
import { grid } from './grid.js'

const ground = flightGround(grid)
const air = createAir(ground)
const near = (actual, expected, tolerance) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} vs ${expected} ± ${tolerance}`)

function mean(site, height, seconds = 60, a = air) {
  const y = ground.height(site.x, site.z) + height
  let speed = 0,
    wx = 0,
    wz = 0
  const n = seconds * 60
  for (let i = 0; i < n; i++) {
    const w = a.sample(site.x, y, site.z, i / 60, null)
    speed += w.speed / n
    wx += w.wx / n
    wz += w.wz / n
  }
  return { speed, wx, wz }
}

test('the same inputs give the same air, and the base pad is calm', () => {
  const drop = siteById('drop-garden-wall')
  const args = [drop.x + 300, ground.height(drop.x, drop.z) + 40, drop.z - 200, 12.34, 'garden-wall']
  assert.deepEqual(air.sample(...args), air.sample(...args))
  assert.deepEqual(createAir(ground).sample(...args), air.sample(...args))
  const base = siteById('west-glacier')
  for (const t of [0, 3.3, 47])
    for (const objective of [null, 'rising-wolf']) {
      const w = air.surface(base, t)
      assert.equal(w.speed, 0)
      assert.deepEqual([w.wx, w.wy, w.wz], [0, 0, 0])
      assert.equal(air.sample(base.x + 5, ground.height(base.x, base.z) + 3, base.z, t, objective).speed, 0)
    }
  // Fast cruise is transit: only the density is left.
  const cruise = air.sample(...args.slice(0, 5), true)
  assert.equal(cruise.speed, 0)
  assert.equal(cruise.density, density(args[1]))
})

test('at Reynolds Creek the wind blows down the marked approach', () => {
  const drop = siteById('drop-reynolds-creek')
  // The gust wave averages 0.5, so above the friction layer the mean is 4 + 0.5 × (5 − 4).
  const aloft = mean(drop, 30)
  near(aloft.speed, 4.5, 0.3)
  // A headwind on the approach blows against the approach heading.
  const along = (aloft.wx * Math.sin(drop.heading) - aloft.wz * Math.cos(drop.heading)) / aloft.speed
  near(along, -1, 1e-9)
  near(air.surface(drop, 0).from, drop.heading % (2 * Math.PI), 1e-9)
  // Surface friction: 0.4 + 0.6 × 2 / 30 of the wind at 30 m.
  const low = mean(drop, 2)
  assert.ok(low.speed / aloft.speed >= 0.4 && low.speed / aloft.speed <= 0.5, String(low.speed))
  // Handling scales the wind.
  near(
    mean(drop, 30, 10, createAir(ground, { handling: 'assisted' })).speed,
    mean(drop, 30, 10).speed / 2,
    1e-9,
  )
})

test('wind lifts on the windward slope of a ridge and sinks in its lee', () => {
  // A north–south ridge on a 10 km square far from every site; the leg wind blows from 250°.
  const tile = { x: 0, z: 0, w: 250, h: 250, step: 40 }
  tile.land = new Uint8Array(tile.w * tile.h)
  tile.heights = new Float64Array(tile.w * tile.h)
  for (let j = 0; j < tile.h; j++)
    for (let i = 0; i < tile.w; i++)
      tile.heights[j * tile.w + i] = Math.max(0, 600 - Math.abs((i + 0.5) * 40 - 5000) * 0.6)
  const ridge = flightGround([tile])
  const wind = createAir(ridge)
  const at = (x) => wind.sample(x, ridge.height(x, 5000) + 20, 5000, 4, 'rising-wolf')
  const windward = at(4600)
  const lee = at(5400)
  assert.ok(windward.wx > 0, 'from the west')
  assert.ok(windward.wy > 0, String(windward.wy))
  assert.ok(lee.wy < 0, String(lee.wy))
  assert.equal(windward.turbulence, 0)
  assert.ok(lee.turbulence > 0)
  assert.ok(Math.abs(windward.wy) <= 6 && lee.turbulence <= 1)
  // Both fade with height.
  assert.ok(wind.sample(4600, ridge.height(4600, 5000) + 600, 5000, 4, 'rising-wolf').wy < windward.wy)
})

test('density at Rising Wolf’s drop height is 0.77 of sea level', () => {
  near(density(2561), 0.77, 0.01)
  near(density(0), 1, 1e-12)
})

test('10 000 samples takes under 20 ms', () => {
  const drop = siteById('drop-many-glacier')
  const y = ground.height(drop.x, drop.z) + 50
  const run = () => {
    const start = performance.now()
    for (let i = 0; i < 10000; i++) air.sample(drop.x + i * 0.7, y, drop.z - i * 0.3, i / 60, 'many-glacier')
    return performance.now() - start
  }
  run()
  const best = Math.min(run(), run(), run())
  assert.ok(best < 20, best.toFixed(1) + ' ms')
})

test('the air uses no random numbers', () => {
  const source = readFileSync(new URL('../src/flight-air.js', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /Math\.random/)
  assert.doesNotMatch(source, /from 'three'|document\.|window\./)
})
