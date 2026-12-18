import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { MAIN_ROTOR, SKID_POINTS, TAIL_ROTOR } from '../src/airframe.js'
import { flightGround } from '../src/flight-ground.js'
import { RING_RADIUS, dropFor, pickupFor, siteAt, siteById, sites } from '../src/flight-sites.js'
import { lines, makeCourse } from '../src/geo.js'
import { cover, elevation, tileAt, unpack } from '../src/terrain.js'

const data = gunzipSync(readFileSync(new URL('../src/assets/geo/glacier.bin', import.meta.url)))
const grid = unpack(data.buffer.slice(data.byteOffset, data.byteOffset + data.length))
const ground = flightGround(grid)
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const near = (a, b, epsilon = 1e-8) => assert.ok(Math.abs(a - b) < epsilon, a + ' vs ' + b)

test('13 permanent IDs link the surveyed drops and pickups to the sampled gates in any menu order', () => {
  assert.equal(sites.length, 26)
  assert.equal(new Set(sites.map((s) => s.id)).size, sites.length)
  const base = siteById('west-glacier')
  assert.equal(base.role, 'base')
  assert.deepEqual(base.courses, [])
  near(distance(base, { x: 55410, z: 67310 }), base.offset, 0.005)
  assert.equal(tileAt(grid, base.x, base.z).step, 40)

  const menu = lines.toReversed()
  assert.equal(menu.length, 13)
  for (const { id } of menu) {
    const course = makeCourse(grid, id)
    const drop = dropFor(id),
      pickup = pickupFor(id)
    assert.equal(drop.role, 'drop')
    assert.equal(pickup.role, 'pickup')
    assert.equal(pickup.pickup, id)
    assert.equal(pickup.id, 'pickup-' + id)
    assert.deepEqual(pickup.courses, [])
    assert.deepEqual(
      sites.filter((s) => s.courses.includes(id)),
      [drop],
    )
    assert.deepEqual(
      sites.filter((s) => s.pickup === id),
      [pickup],
    )
    for (const [site, gate] of [
      [drop, course.at(0)],
      [pickup, course.at(course.length)],
    ]) {
      assert.equal(siteById(site.id), site)
      assert.equal(tileAt(grid, site.x, site.z).step, 10)
      near(distance(site, gate), site.offset, 0.005)
      assert.ok(site.offset < 100)
      assert.ok(course.pts.every((p) => distance(p, site) > 62))
      assert.equal(ground.height(gate.x, gate.z), gate.alt)
    }
  }
  assert.equal(dropFor('unknown'), undefined)
  assert.equal(pickupFor('unknown'), undefined)
  const overlook = siteById('hidden-lake-overlook')
  assert.equal(dropFor('logan-pass'), overlook)
  assert.equal(dropFor('hidden-lake'), overlook)
  assert.deepEqual(overlook.courses, ['logan-pass', 'hidden-lake'])
  const pickup = pickupFor('logan-pass'),
    next = dropFor('reynolds-creek')
  assert.equal(next.id, 'drop-reynolds-creek')
  near(distance(pickup, next), 168.08, 0.005)
  assert.deepEqual(next.courses, ['reynolds-creek'])
})

test('the level shelf supports the whole ring and includes the measured outer skid exactly on its edge', () => {
  assert.equal(RING_RADIUS, 12)
  const outer = SKID_POINTS.find((p) => p.x > 0)
  const edge = Math.sqrt(RING_RADIUS ** 2 - outer.z ** 2) - outer.x
  for (const site of sites) {
    const { x, z } = site
    const y = elevation(grid, x, z)
    const atEdge = ground.footprint({ x: x + edge, y, z })
    assert.equal(atEdge.site, site)
    assert.ok(atEdge.supported)
    near(atEdge.mainGap, MAIN_ROTOR.y)
    near(atEdge.tailGap, TAIL_ROTOR.y - TAIL_ROTOR.radius)
    const outside = ground.footprint({ x: x + edge + 0.001, y, z })
    assert.equal(outside.site, null)
    assert.ok(outside.supported)
    assert.equal(ground.footprint({ x, y: y + 0.01, z }).supported, false)
    assert.equal(ground.footprint({ x, y: y - 0.01, z }).supported, false)
    for (let i = 0; i < 16; i++) {
      const heading = (i * Math.PI) / 8
      const dx = Math.sin(heading),
        dz = -Math.cos(heading)
      const pose = { x: x + 10 * dx, y, z: z + 10 * dz, heading }
      const angle = (8 * Math.PI) / 180
      for (const pitch of [-angle, angle]) {
        for (const bank of [-angle, angle]) {
          const contact = ground.footprint({ ...pose, pitch, bank })
          assert.equal(contact.site, site)
          assert.ok(contact.clear && !contact.supported)
          assert.ok(contact.skidGap < 0 && contact.tailGap > 0 && contact.mainGap > 0)
        }
      }
    }
  }
})

test('shelves clear the canopy, blend to the DEM and leave inset boundaries continuous', () => {
  for (const site of sites) {
    const { x, z } = site
    const y = elevation(grid, x, z)
    assert.deepEqual(ground.normal(x, z).toArray(), [0, 1, 0])
    for (let i = 0; i < 16; i++) {
      const a = (Math.PI * i) / 8
      const point = (r) => [x + r * Math.sin(a), z + r * Math.cos(a)]
      for (let r = 0; r <= 56; r++) {
        const p = point(r)
        assert.equal(ground.obstacle(...p), ground.height(...p))
        if (r <= 22) near(ground.height(...p), y)
        if (r === 31) near(ground.height(...p), (y + elevation(grid, ...p)) / 2)
        if (r >= 40) near(ground.height(...p), elevation(grid, ...p))
      }
      for (const r of [22, 40]) {
        near(ground.height(...point(r - 1e-5)), ground.height(...point(r + 1e-5)), 0.001)
      }
    }
  }
  for (const { x, z } of grid.slice(0, -1)) {
    for (const r of [0, 120]) {
      const a = x + r,
        b = z + 500
      near(ground.height(a - 1e-5, b), ground.height(a + 1e-5, b), 0.001)
      near(ground.normal(a, b).length(), 1)
      assert.ok(ground.hazard(a, b))
    }
  }
})

test('every inbound recovery point faces a clear approach across the 8 m swept envelope', () => {
  for (const site of sites) {
    const fix = ground.approach(site)
    const y = ground.height(site.x, site.z)
    const dx = Math.sin(fix.heading),
      dz = -Math.cos(fix.heading)
    near(fix.x + 160 * dx, site.x)
    near(fix.z + 160 * dz, site.z)
    near(fix.y, y + 144)
    const contact = ground.footprint(fix)
    assert.equal(contact.site, null)
    assert.ok(!contact.supported && contact.skidGap > 80 && contact.mainGap > 80 && contact.tailGap > 80)
    for (let d = 20; d <= 160; d++) {
      for (let u = -8; u <= 8; u++) {
        for (let v = -8; v <= 8; v++) {
          const x = site.x + (u - d) * dx - v * dz,
            z = site.z + (u - d) * dz + v * dx
          assert.ok(y + d * 0.9 - ground.obstacle(x, z) > 9, site.id)
        }
      }
    }
  }
})

test('remote clearings allow unsupported hover then a safe stop with no site on either grid', () => {
  for (const [x, z, step] of [
    [45860, 36780, 40],
    [73655, 48605, 10],
  ]) {
    assert.equal(tileAt(grid, x, z).step, step)
    assert.equal(siteAt(x, z), undefined)
    const y = ground.height(x, z)
    const hover = ground.footprint({ x, y: y + 1, z })
    assert.ok(!hover.supported && hover.clear)
    const stop = ground.footprint({ x, y: y + 1 - hover.skidGap, z })
    assert.equal(stop.site, null)
    assert.ok(stop.supported && stop.clear)
    near(stop.skidGap, 0)
  }
})

test('reject surveyed forest, mixed cover, water and cliffs on both grids, even with a clear centre pixel', () => {
  for (const [x, z, kind, hazard] of [
    [45100, 35820, 1, 'forest'],
    [45940, 36580, 0, 'forest'],
    [42940, 34140, 3, 'water'],
    [49540, 33340, 0, 'slope'],
    [73485, 48495, 1, 'forest'],
    [73665, 48585, 0, 'water'],
    [73725, 48565, 3, 'water'],
    [73655, 48975, 0, 'slope'],
  ]) {
    assert.equal(cover(grid, x, z), kind)
    const contact = ground.footprint({ x, y: ground.height(x, z), z })
    assert.equal(contact.blocked, hazard)
    assert.ok(!contact.supported && !contact.clear)
    if (kind === 1) assert.ok(contact.mainGap < 0 && contact.tailGap < 0)
  }
  assert.equal(ground.hazard(-1, 1000), 'boundary')
})

test('a tree outside the skids can obstruct either rotor as the aircraft turns', () => {
  const tile = { x: 0, z: 0, w: 20, h: 20, step: 10, land: new Uint8Array(400), heights: new Int16Array(400) }
  tile.land[11 * 20 + 10] = 1
  const surface = flightGround([tile])
  const pose = { x: 105, y: 0, z: 104 }
  const tail = surface.footprint(pose)
  near(tail.skidGap, 0)
  assert.ok(tail.mainGap > 0 && tail.tailGap < 0)
  const sideways = surface.footprint({ ...pose, heading: Math.PI / 2 })
  assert.ok(sideways.mainGap > 0 && sideways.tailGap > 0)
  const main = surface.footprint({ ...pose, z: 105, heading: Math.PI / 2 })
  near(main.skidGap, 0)
  assert.ok(main.mainGap < 0 && main.tailGap > 0)
  tile.land.fill(0)
  const strike = surface.footprint({ ...pose, pitch: Math.PI / 9 })
  assert.ok(strike.tailGap < 0 && !strike.clear)
})
