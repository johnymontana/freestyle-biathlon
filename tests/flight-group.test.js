import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { MAIN_ROTOR, TAIL_ROTOR } from '../src/airframe.js'
import { createFigures } from '../src/flight-figures.js'
import { legGrade } from '../src/flight-grades.js'
import { BOARD, clearOf, huddle, party, shareOut, strideOf } from '../src/flight-group.js'
import { flightGround } from '../src/flight-ground.js'
import { Flight } from '../src/flight-motion.js'
import { loadFor } from '../src/flight-power.js'
import { createAir, landingZones, rules2 } from '../src/flight-rules2.js'
import { dropFor, siteById, sites } from '../src/flight-sites.js'
import { lines } from '../src/geo.js'
import { Touchdown } from '../src/touchdown.js'
import { climbOut } from '../scripts/flight/pilot.mjs'
import { grid } from './grid.js'
import { library } from './nature.js'

const ground = flightGround(grid, landingZones({ handling: 'standard' }))

function parked(siteId, objective) {
  const site = siteById(siteId)
  const { x, z, heading } = site
  const flight = new Flight(
    ground,
    { x, z, y: ground.height(x, z), heading, rotor: 1 },
    { model: rules2, air: createAir(ground) },
  )
  flight.objective = objective
  return { site, flight, contact: new Touchdown(flight) }
}

test('the group grows with the pilot grade and its weight costs power', () => {
  const guests = lines.map((l) => legGrade(l.id).guests)
  for (let i = 1; i < guests.length; i++) assert.ok(guests[i] >= guests[i - 1])
  assert.equal(guests[0], 2)
  assert.equal(guests.at(-1), 5)
  assert.equal(party(5), 6)
  assert.equal(party(0), 0)
  const light = parked('west-glacier', 'logan-pass').flight,
    heavy = parked('west-glacier', 'rising-wolf').flight
  for (const f of [light, heavy]) f.model.breathe(f, 1 / 60, 0)
  assert.ok(heavy.required > light.required + 0.05)
  assert.ok(heavy.margin < light.margin - 0.05)
})

test('everyone leaves in turn and the guide, who is no weight in the model, goes first', () => {
  for (const n of [3, 4, 5, 6]) {
    let last = 0
    for (let out = 0; out <= 1.0001; out += 0.01) {
      const share = shareOut(n, Math.min(1, out))
      assert.ok(share >= last)
      last = share
      for (let k = 1; k < n; k++) assert.ok(strideOf(k, n, out) <= strideOf(k - 1, n, out))
    }
    assert.equal(last, 1)
    assert.equal(shareOut(n, 0), 0)
  }
})

test('lift while they step out makes them wait, and never lifts the aircraft off them', () => {
  const { site, flight, contact } = parked('drop-reynolds-creek', 'reynolds-creek')
  assert.ok(rules2.unload(contact, { site }))
  const y = flight.y
  for (let i = 0; i < 300; i++) assert.equal(contact.update(1 / 60, { lift: 1 }), undefined)
  assert.equal(flight.y, y)
  assert.match(contact.stage.cue, /Lift down/)
  let frames = 0
  while (!contact.update(1 / 60, {})) frames++
  assert.ok(Math.abs(frames / 60 - 2.5) < 0.05)
})

test('a group at a pickup boards on the first lift, and the aircraft leaves once the door closes', () => {
  const { site, flight, contact } = parked('pickup-logan-pass', 'hidden-lake')
  rules2.wait(contact, site)
  assert.equal(flight.load, 1)
  // 6 m from the nose, and nobody under the disc.
  for (const p of flight.huddle.spots) assert.ok(Math.hypot(p.x - site.x, p.z - site.z) > MAIN_ROTOR.radius)
  const y = flight.y
  for (let i = 0; i < 60; i++) contact.update(1 / 60, {})
  assert.equal(flight.load, 1)
  let boarding = 0
  // One touch of lift is enough.
  contact.update(1 / 60, { lift: 1 })
  while (contact.stage) {
    contact.update(1 / 60, {})
    assert.equal(flight.y, y)
    boarding++
  }
  assert.ok(Math.abs(boarding / 60 - BOARD) < 0.05)
  assert.equal(flight.load, loadFor(2))
  assert.equal(flight.huddle, null)
  for (let i = 0; i < 60; i++) contact.update(1 / 60, { lift: 1 })
  assert.ok(flight.y > y + 1)
})

test('leaving a drop without its run flies empty, but the group boards for another drop', () => {
  const { site, flight, contact } = parked('drop-many-glacier', 'many-glacier')
  rules2.wait(contact, site)
  for (let i = 0; i < 60; i++) contact.update(1 / 60, { lift: 1 })
  assert.ok(flight.height > 1)
  assert.equal(flight.load, 1)
  assert.equal(flight.huddle.site, site)
  // A strike does not bring them back aboard.
  flight.restore({ ...flight.pose() })
  assert.equal(flight.load, 1)

  const other = parked('drop-many-glacier', 'two-medicine')
  rules2.wait(other.contact, other.site)
  for (let i = 0; i < 150; i++) other.contact.update(1 / 60, { lift: 1 })
  assert.equal(other.flight.load, loadFor(3))
  assert.ok(other.flight.height > 1)
})

test('nobody waits at the base, where the group is already aboard', () => {
  const { site, flight, contact } = parked('west-glacier', 'logan-pass')
  rules2.wait(contact, site)
  assert.equal(contact.stage, undefined)
  assert.equal(flight.load, loadFor(2))
})

test('no huddle stands under the cabin or the tail, wherever the aircraft stops', () => {
  for (const site of sites.filter((s) => s.role !== 'base'))
    for (const [dx, dz, turn] of [
      [0, 0, 0],
      [4, -3, 1],
      [-5, 2, 2.5],
      [-3, 1, -2],
    ]) {
      const pose = { x: site.x + dx, z: site.z + dz, heading: site.heading + turn }
      const { spots } = huddle(site, pose, 6)
      for (const p of spots) {
        const s = Math.sin(pose.heading),
          c = Math.cos(pose.heading)
        const right = (p.x - pose.x) * c + (p.z - pose.z) * s,
          ahead = (p.x - pose.x) * s - (p.z - pose.z) * c
        assert.ok(Math.abs(right) > 1.2 || ahead > 2.6 || ahead < -7, site.id)
        assert.ok(clearOf(pose, p).x === p.x || Math.hypot(clearOf(pose, p).x - p.x) < 1e-6)
      }
    }
})

test('the autopilot boards the group and climbs out of a pickup without a strike', () => {
  for (const from of ['pickup-numa-woods', 'pickup-garden-wall']) {
    const r = climbOut({ from, to: 'drop-rising-wolf', handling: 'expert' })
    assert.equal(r.strike, null)
    assert.ok(r.clear)
    assert.equal(r.empty, 1)
    assert.equal(r.load, loadFor(5))
  }
})

// The drawing, in Node: what is seen aboard and outside, and that it stays in the cabin.
async function figures() {
  const scene = new T.Scene()
  const helicopter = await library('helicopter')
  scene.add(helicopter)
  const views = { view: 'chase' }
  const park = { height: ground.height }
  const drawn = createFigures(scene, ground, park, views, await library('skier'), 902)
  return { scene, helicopter, views, drawn, part: (name) => scene.getObjectByName(name) }
}

test('the figures aboard fit the cabin, clear of both rotors, and show only in the chase view', async () => {
  const { flight } = parked('west-glacier', 'logan-pass')
  const { views, drawn, part, helicopter, scene } = await figures()
  drawn.update(flight)
  scene.updateMatrixWorld(true)
  const aboard = part('GroupAboard')
  assert.ok(aboard.visible)
  const box = new T.Box3().setFromObject(aboard, true)
  assert.ok(box.min.y > 0.56, 'over the cabin floor ' + box.min.y)
  assert.ok(box.max.y < 2.06, 'under the roof ' + box.max.y)
  assert.ok(box.min.x > -0.95 && box.max.x < 0.95, 'between the doors')
  assert.ok(box.max.z < 1.15 && box.min.z > -1.5)
  assert.ok(box.max.y < MAIN_ROTOR.y - 0.5 && box.max.z < TAIL_ROTOR.z - TAIL_ROTOR.radius)
  for (const view of ['cockpit', 'downward']) {
    views.view = view
    drawn.update(flight)
    assert.equal(aboard.visible, false)
  }
  // Two draws, and one more where the basket was already drawn is none.
  const meshes = []
  scene.traverse((o) => o.isMesh && !helicopter.getObjectById(o.id) && meshes.push(o.name))
  assert.deepEqual(meshes, ['GroupOutside'])
  drawn.dispose()
  assert.equal(part('GroupAboard'), undefined)
  assert.equal(part('GroupOutside'), undefined)
})

test('the bench empties and the skis leave the basket as the group steps out', async () => {
  const { site, flight, contact } = parked('drop-two-medicine', 'two-medicine')
  const { drawn, part } = await figures()
  const count = (name) => part(name).geometry.drawRange.count
  drawn.update(flight)
  const full = count('GroupAboard')
  assert.equal(count('SkiBasket'), Infinity)
  assert.equal(part('GroupOutside').visible, false)
  rules2.unload(contact, { site })
  const seen = []
  for (let i = 0; i < 200 && contact.stage; i++) {
    contact.update(1 / 60, {})
    drawn.update(flight)
    seen.push([count('GroupAboard'), count('GroupOutside')])
  }
  for (let i = 1; i < seen.length; i++) {
    assert.ok(seen[i][0] <= seen[i - 1][0])
    assert.ok(seen[i][1] >= seen[i - 1][1])
  }
  // The pilot stays.
  assert.ok(seen.at(-1)[0] > 0 && seen.at(-1)[0] < full / 3)
  assert.ok(count('SkiBasket') < Infinity)
  assert.ok(part('GroupOutside').visible)
  // Not through a strike.
  flight.striking = true
  drawn.update(flight)
  assert.equal(part('GroupOutside').visible, false)
})

test('a group waits at a pickup the pilot flies to, and shuffles clear of the skids', async () => {
  const pickup = siteById('pickup-two-medicine')
  const { flight } = parked('pickup-two-medicine', 'bowman-lake')
  const { drawn, part } = await figures()
  drawn.update(flight)
  const group = part('GroupOutside')
  assert.ok(group.visible)
  assert.ok(Math.hypot(group.position.x - pickup.x, group.position.z - pickup.z) < 12)
  flight.restore({ ...flight.pose(), x: pickup.x + 5000, y: flight.y + 500 })
  drawn.update(flight)
  assert.equal(group.visible, false)
  assert.equal(dropFor('two-medicine').role, 'drop')
})
