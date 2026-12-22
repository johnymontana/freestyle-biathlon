import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { flightGround } from '../src/flight-ground.js'
import { gradeFor } from '../src/flight-grades.js'
import { planRoute } from '../src/flight-route.js'
import { landingZones } from '../src/flight-rules2.js'
import { siteById, sites } from '../src/flight-sites.js'
import { readings } from '../src/touchdown.js'
import { grid } from './grid.js'

// Landing zones (#346) under flight rules 2.
const rules1 = flightGround(grid)
const standard = flightGround(grid, landingZones({ handling: 'standard' }))
const assisted = flightGround(grid, landingZones({ handling: 'assisted' }))
const near = (a, b, tolerance) => assert.ok(Math.abs(a - b) <= tolerance, a + ' vs ' + b)

// A point u metres along the site's approach and v to its right.
function at(site, u, v = 0) {
  const s = Math.sin(site.heading),
    c = Math.cos(site.heading)
  return { x: site.x + u * s + v * c, z: site.z - u * c + v * s }
}

// A pose resting on the zone's surface at (x, z), its skids just touching.
function resting(ground, x, z, heading, pitch = 0, bank = 0) {
  const pose = { x, z, y: ground.height(x, z) + 5, heading, pitch, bank }
  pose.y -= ground.footprint(pose).skidGap
  return pose
}

// The attitude that rests on the surface at a site, found from the readings.
function attitude(ground, site) {
  const pose = { x: site.x, z: site.z, y: 0, heading: site.heading, pitch: 0, bank: 0 }
  for (let i = 0; i < 4; i++) {
    const r = readings(ground, resting(ground, pose.x, pose.z, pose.heading, pose.pitch, pose.bank))
    pose.pitch -= r.pitch
    pose.bank -= r.bank
  }
  return pose
}

test('rules 1 keeps its level 22 m shelves, 12 m rings and 56 m clearings', () => {
  const heights = []
  for (const { x, z } of sites)
    for (let i = -22; i <= 22; i++)
      for (let j = -22; j <= 22; j++) heights.push(rules1.height(x + 2 * i, z + 2 * j))
  const hash = createHash('sha256').update(new Float64Array(heights)).digest('hex')
  assert.equal(hash, 'f3672808f80e0d3b7fb6815cad3c8b51c564e51c243f9c49ad54b983a5997dd6')
  for (const site of sites) assert.equal(rules1.ring(site), 12)
  assert.equal(rules1.zone, undefined)
  // A level rules 2 shelf is rules 1's.
  const overlook = siteById('hidden-lake-overlook')
  for (let d = 0; d <= 40; d += 4) {
    const p = at(overlook, d, d / 2)
    assert.equal(standard.height(p.x, p.z), rules1.height(p.x, p.z))
  }
})

test('every zone takes its ring and kind from the pilot grade and supports a landing at its centre', () => {
  for (const site of sites) {
    const zone = standard.zone(site)
    const spec = gradeFor(site.id)
    assert.equal(zone.ring, spec.ring, site.id)
    assert.equal(standard.ring(site), spec.ring)
    assert.equal(zone.kind, spec.kind, site.id)
    if (zone.kind === 'toe-in') continue
    const { pitch, bank } = attitude(standard, site)
    const pose = resting(standard, site.x, site.z, site.heading, pitch, bank)
    const r = readings(standard, pose)
    assert.ok(r.supported, site.id + ' ' + r.unsafe)
    assert.equal(r.site, site)
    assert.equal(r.ring, spec.ring)
    // The edge of the smallest ring is still inside it and still on the zone.
    const edge = at(site, 0, spec.ring - 0.01)
    assert.equal(standard.ringAt(edge.x, edge.z), site, site.id)
    assert.equal(standard.hazard(edge.x, edge.z), null, site.id)
    const outside = at(site, 0, spec.ring + 0.5)
    assert.notEqual(standard.ringAt(outside.x, outside.z), site, site.id)
  }
})

test('ridges and knolls fall away on every side and are a shelf edge just off the shelf', () => {
  for (const id of ['drop-garden-wall', 'drop-mount-brown']) {
    const site = siteById(id)
    const zone = standard.zone(site)
    const level = standard.height(site.x, site.z)
    const { r, a = r, b = r } = zone.shape
    for (const [u, v] of [
      [a + 3, 0],
      [-a - 3, 0],
      [0, b + 3],
      [0, -b - 3],
    ]) {
      const p = at(site, u, v)
      assert.ok(standard.height(p.x, p.z) < level - 1, id + ' falls at ' + [u, v])
      assert.equal(standard.hazard(p.x, p.z), 'shelf edge', id)
    }
    const inner = at(site, a - 3, 0)
    assert.equal(standard.hazard(inner.x, inner.z), null, id)
  }
})

test('a confined clearing keeps the timber round it but leaves the steep approach and the hover clear', () => {
  const site = siteById('drop-numa-woods')
  const zone = standard.zone(site)
  assert.equal(zone.kind, 'confined')
  // 20 m outside the 34 m clearing a rotor 20 m up meets the trees.
  const timber = at(site, 0, 54)
  assert.equal(standard.land(timber.x, timber.z), 1)
  assert.ok(standard.obstacle(timber.x, timber.z) > standard.height(timber.x, timber.z) + 20 - 8)
  assert.ok(rules1.land(timber.x, timber.z) !== 1 || rules1.obstacle(timber.x, timber.z) > 0)
  // Inside the clearing there are no trees.
  for (let d = 0; d < 34; d += 4) {
    const p = at(site, d)
    assert.notEqual(standard.land(p.x, p.z), 1)
  }
  // The steep approach: 90 m out and 60 m up, and on the line from there to the pad the rotor
  // stays clear of the timber, 60 m out horizontally included.
  const fix = standard.approach(site)
  near(Math.hypot(fix.x - site.x, fix.z - site.z), 90, 1e-6)
  for (let k = 0; k <= 1; k += 0.05) {
    const x = fix.x + (site.x - fix.x) * k,
      z = fix.z + (site.z - fix.z) * k
    const y = fix.y + (standard.height(site.x, site.z) + 4 - fix.y) * k
    assert.ok(standard.clearance(x, y, z) > 0, 'clear at ' + k.toFixed(2))
  }
  const sixty = at(site, -60)
  assert.ok(standard.clearance(sixty.x, fix.y - 20, sixty.z) > 8)
  // The autopilot's hover, 90 m out on the steep approach, keeps 25 m over the timber.
  const base = siteById('west-glacier')
  for (const id of ['drop-numa-woods', 'pickup-numa-woods', 'pickup-bowman-lake', 'pickup-lake-mcdonald']) {
    const { hover } = planRoute(standard, base, siteById(id))
    near(Math.hypot(hover.x - siteById(id).x, hover.z - siteById(id).z), 90, 1e-6)
    assert.ok(standard.clearance(hover.x, hover.y, hover.z) >= 25, id)
  }
})

test('Assisted lands at Rising Wolf on a knoll; Standard and Expert get the toe-in bar', () => {
  const site = siteById('drop-rising-wolf')
  assert.equal(assisted.zone(site).kind, 'knoll')
  assert.equal(standard.zone(site).kind, 'toe-in')
  assert.equal(assisted.ring(site), 8)
  assert.equal(standard.zone(site).cue, 'Toes on the bar · tail over the edge')
})
