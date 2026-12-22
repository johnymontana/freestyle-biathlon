import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { loadGround } from '../scripts/flight/pilot.mjs'
import { MAIN_ROTOR, TAIL_ROTOR } from '../src/airframe.js'
import { createAir } from '../src/flight-air.js'
import {
  HUT,
  drifting,
  dressing,
  onApproach,
  pileSpot,
  runAt,
  sockPose,
  spot,
  stream,
} from '../src/flight-dressing.js'
import { gradeFor } from '../src/flight-grades.js'
import { flightGround } from '../src/flight-ground.js'
import { RANGE, createMarkers, strokes } from '../src/flight-markers.js'
import { HANDLING } from '../src/flight-rules.js'
import { landingZones } from '../src/flight-rules2.js'
import { siteById, sites } from '../src/flight-sites.js'
import { stakeSpot } from '../src/flight-whiteout.js'
import { lines } from '../src/geo.js'
import { library } from './nature.js'
import { grid } from './grid.js'

// The markers, sock and base of #359: where they stand, and that they show the air and the
// surface the flight uses.
const ground = loadGround(2)
const assisted = loadGround(2, 'assisted')
const plain = flightGround(grid)
const DEG = Math.PI / 180
const SWEPT = Math.max(MAIN_ROTOR.radius, Math.hypot(TAIL_ROTOR.x, TAIL_ROTOR.z) + TAIL_ROTOR.radius)
const local = (site, { x, z }) => {
  const s = Math.sin(site.heading),
    c = Math.cos(site.heading)
  return [(x - site.x) * s - (z - site.z) * c, (x - site.x) * c + (z - site.z) * s]
}
const out = (site, p) => Math.hypot(p.x - site.x, p.z - site.z)

test('every site has a sock on open ground, outside the ring and a parked rotor, off the approach (#359)', () => {
  for (const g of [ground, assisted])
    for (const site of sites) {
      const plan = dressing(site, g)
      const { sock, ring } = plan
      assert.ok(sock, site.id)
      assert.equal(g.land(sock.x, sock.z), 0, site.id)
      assert.equal(g.obstacle(sock.x, sock.z), g.height(sock.x, sock.z), site.id)
      assert.ok(out(site, sock) > ring + 2 && out(site, sock) > SWEPT + 2, site.id)
      if (plan.kind !== 'confined') assert.ok(Math.abs(out(site, sock) - ring - 25) < 1e-6, site.id)
      const solid = [sock, ...plan.wands, ...plan.poles, ...plan.posts]
      for (const key of ['hut', 'drums', 'parked']) if (plan[key]) solid.push(plan[key])
      for (const p of solid) {
        assert.ok(!onApproach(...local(site, p)), site.id)
        // Another site's approach is not blocked either.
        for (const other of sites) assert.ok(!onApproach(...local(other, p)), site.id + ' ' + other.id)
        assert.equal(g.land(p.x, p.z), 0, site.id)
      }
    }
})

test('the wands follow the kind of landing zone, with none where the ground falls away (#359)', () => {
  for (const site of sites) {
    const plan = dressing(site, ground)
    const { kind } = gradeFor(site.id)
    assert.equal(plan.kind, kind)
    assert.equal(plan.poles.length, kind === 'confined' ? 2 : 0, site.id)
    if (site.role !== 'drop') {
      assert.equal(plan.wands.length, 0, site.id)
      continue
    }
    if (['shelf', 'slope', 'confined'].includes(kind)) {
      assert.equal(plan.wands.length, 4, site.id)
      for (const w of plan.wands) {
        const [u, v] = local(site, w)
        assert.ok(Math.abs((Math.abs(Math.atan2(v, u)) % (Math.PI / 2)) - Math.PI / 4) < 1e-9)
        assert.ok(Math.abs(out(site, w) - plan.ring) < 1)
      }
      continue
    }
    assert.ok(plan.wands.length >= 1, site.id)
  }
  // Two poles mark the lane through the timber, wider than the rotors and short of the trees.
  const site = siteById('drop-numa-woods')
  const [a, b] = dressing(site, ground).poles
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 2 * SWEPT)
  // Assisted lands on a knoll at Rising Wolf, so the wands follow it.
  assert.equal(dressing(siteById('drop-rising-wolf'), assisted).kind, 'knoll')
})

test('no wand of a safe edge has a drop beside it, metre by metre, on any Handling (#359)', () => {
  let raised = 0
  for (const handling of HANDLING) {
    const g = loadGround(2, handling)
    for (const site of sites) {
      const plan = dressing(site, g)
      if (site.role !== 'drop' || ['shelf', 'slope', 'confined'].includes(plan.kind)) continue
      raised++
      const name = site.id + ' ' + handling
      const zone = g.zone(site)
      assert.ok(plan.wands.length >= 1, name)
      for (const w of plan.wands) {
        assert.ok(Math.abs(zone.outside(w.x, w.z)) < 1, name)
        // The side the approach comes from always falls away here, and has none.
        const [u, v] = local(site, w)
        assert.ok(u > -8, name)
        const r = Math.hypot(u, v)
        for (let d = 1; d <= 12; d++) {
          const beyond = spot(site, (u * (r + d)) / r, (v * (r + d)) / r)
          const dip = g.height(w.x, w.z) - g.height(beyond.x, beyond.z)
          assert.ok(dip <= 2.8 + 1e-6, `${name} falls ${dip.toFixed(1)} m in ${d}`)
        }
      }
    }
  }
  assert.equal(raised, 9)
})

test('only the hut is an obstacle, 6 m up, well outside the base ring and under rules 2 alone (#359)', () => {
  const base = siteById('west-glacier')
  const plan = dressing(base, ground)
  const { hut } = plan
  assert.ok(out(base, hut) > ground.ring(base) + SWEPT + 10)
  const y = ground.height(hut.x, hut.z)
  assert.equal(ground.obstacle(hut.x, hut.z), y + HUT.up)
  assert.equal(ground.clearance(hut.x, y + 10, hut.z), 10 - HUT.up)
  assert.equal(ground.hazard(hut.x, hut.z), 'base hut')
  assert.equal(plain.obstacle(hut.x, hut.z), plain.height(hut.x, hut.z))
  // A rotor turning beside the wall strikes it.
  const [u, v] = local(base, hut)
  const beside = spot(base, u - HUT.deep / 2 - 4, v)
  const pose = { ...beside, y: ground.height(beside.x, beside.z), heading: 0 }
  assert.ok(ground.footprint(pose).mainGap < 0)
  assert.ok(plain.footprint(pose).mainGap > 0)
  for (const p of [plan.drums, plan.parked, plan.sock, ...plan.posts])
    assert.equal(ground.obstacle(p.x, p.z), ground.height(p.x, p.z))
  // Flight school's ground has it too.
  const school = flightGround(
    grid,
    landingZones({ school: { zone: { kind: 'slope', slope: 4 }, boxes: [] } }),
  )
  assert.equal(school.obstacle(hut.x, hut.z), school.height(hut.x, hut.z) + HUT.up)
})

test('the sock points down the surface wind and fills with its speed, limp at 2 m/s and out at 8 (#359)', () => {
  const air = createAir(ground)
  for (const site of sites)
    for (const t of [0, 3.7, 11]) {
      const wind = air.surface(site, t)
      if (wind.speed < 0.5) continue
      const { dir } = sockPose(wind)
      const off = Math.atan2(Math.sin(dir - wind.from - Math.PI), Math.cos(dir - wind.from - Math.PI))
      assert.ok(Math.abs(off) < 1e-6, site.id)
    }
  let last = -1
  for (let v = 0; v <= 12; v += 0.25) {
    const { fill } = sockPose({ wx: v, wz: 0, speed: v })
    assert.ok(fill >= last && (v <= 2 || v > 8 || fill > last))
    last = fill
  }
  assert.equal(sockPose({ wx: 2, wz: 0, speed: 2 }).fill, 0)
  assert.equal(sockPose({ wx: 8, wz: 0, speed: 8 }).fill, 1)
  // Hanging it reaches down, and full it reaches out.
  const [limp, full] = [0, 1].map((fill) => stream(fill, 10).at(-1))
  assert.ok(limp[1] > 0.7 && limp[0] < 0.5 && full[0] > 0.99 && full[1] < 0.1)
  assert.equal(drifting(2), 0)
  assert.equal(drifting(8), 1)
})

// A scene with the markers, the aircraft `d` metres short of a site.
async function drawn(id, { d = 60, up = 30, reduceMotion = false, target = null, model = false } = {}) {
  const scene = new T.Scene()
  if (model) scene.add(await library('helicopter'))
  const air = createAir(ground)
  const park = { height: ground.height, revision: 1 }
  const markers = createMarkers(scene, ground, air, park)
  const site = siteById(id)
  const { x, z } = spot(site, -d)
  const flight = { x, z, y: 0, height: up, heading: site.heading, clock: 5, objective: target, reduceMotion }
  markers.update(flight)
  const root = scene.getObjectByName('Dressing ' + id)
  const part = (name) => root.children.find((mesh) => mesh.name === name)
  return { scene, air, markers, site, flight, root, part, park }
}
// The world points of a mesh at its site.
function points(root, mesh) {
  const { position } = mesh.geometry.attributes
  const p = (i) => new T.Vector3().fromBufferAttribute(position, i).add(mesh.position).add(root.position)
  return Array.from({ length: position.count }, (_, i) => p(i))
}

test('the drawn sock streams within 5° of the wind and rises with it (#359)', async () => {
  const { root, part, site, air, flight, markers } = await drawn('drop-garden-wall')
  const { sock } = dressing(site, ground)
  // The sock's rings are the last 2 × 10 × 10 points of the cloth.
  const middle = (all, from) =>
    all
      .slice(from, from + 10)
      .reduce((sum, p) => sum.add(p), new T.Vector3())
      .divideScalar(10)
  for (const clock of [5, 6.2, 7.9, 9.4]) {
    flight.clock = clock
    markers.update(flight)
    const all = points(root, part('PadCloth')).slice(-200)
    const mouth = middle(all, 0),
      tail = middle(all, 190)
    const wind = air.surface(site, clock)
    const to = Math.atan2(tail.x - mouth.x, mouth.z - tail.z)
    const off = to - Math.atan2(wind.wx, -wind.wz)
    assert.ok(Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < 5 * DEG, String(off / DEG))
    assert.ok(Math.hypot(mouth.x - sock.x, mouth.z - sock.z) < 0.2)
    assert.ok(mouth.y - ground.height(sock.x, sock.z) > 4.5)
  }
  // Calm at the base: it hangs down the pole.
  const calm = await drawn('west-glacier')
  const all = points(calm.root, calm.part('PadCloth')).slice(-200)
  assert.ok(middle(all, 0).y - middle(all, 190).y > 2)
  assert.ok(!calm.part('PadDrift').visible)
})

test('what stands at a pad is on the physical surface, and its paint lies on what is seen (#359)', async () => {
  for (const id of [
    'west-glacier',
    'hidden-lake-overlook',
    'drop-piegan-shoulder',
    'drop-numa-woods',
    'drop-garden-wall',
    'drop-mount-brown',
    'drop-rising-wolf',
    'drop-iceberg-lake',
    'pickup-lake-mcdonald',
    'pickup-iceberg-lake',
  ]) {
    const { root, part, site, markers } = await drawn(id, { target: 'mount-brown' })
    const plan = dressing(site, ground)
    const solid = points(root, part('PadFurniture'))
    for (const p of [plan.sock, ...plan.wands, ...plan.poles]) {
      const own = solid.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) < 0.15).map((q) => q.y)
      const y = ground.height(p.x, p.z)
      assert.ok(Math.min(...own) < y && Math.max(...own) > y + 2, id)
    }
    const paint = points(root, part('PadPaint'))
    assert.ok(paint.length > 0, id)
    for (const p of paint) {
      assert.ok(Math.abs(p.y - ground.height(p.x, p.z) - 0.07) < 1e-3, id)
      // All inside the ring or on the bar, clear of the ring's own paint.
      assert.ok(ground.ringAt(p.x, p.z) === site && out(site, p) < plan.ring - 1.5, id)
      if (plan.kind === 'toe-in') assert.ok(ground.zone(site).onBar(p), id)
    }
    const { position } = root
    assert.equal(position.y, ground.height(site.x, site.z))
    markers.dispose()
  }
})

test('the ring carries its run, the one the tour is set to at the shared pad, and none at the base (#359)', () => {
  assert.equal(runAt(siteById('hidden-lake-overlook'), 'logan-pass'), 1)
  assert.equal(runAt(siteById('hidden-lake-overlook'), 'hidden-lake'), 2)
  assert.equal(runAt(siteById('hidden-lake-overlook'), 'rising-wolf'), 1)
  assert.equal(runAt(siteById('west-glacier'), 'logan-pass'), null)
  for (const { id, run } of lines) {
    assert.equal(runAt(sites.find((s) => s.pickup === id)), run)
    assert.equal(
      runAt(
        sites.find((s) => s.courses.includes(id)),
        id,
      ),
      run,
    )
  }
  const plan = { ring: 12, kind: 'shelf' }
  // An 8 lights all seven bars and a 1 two. The chevron adds two, on the approach side.
  assert.equal(strokes(plan, 8).length, 6 + 7 + 2)
  assert.equal(strokes(plan, 11).length, 2 + 2 + 2)
  assert.equal(strokes(plan, null).length, 2)
  for (const [u0, , u1] of strokes(plan, null)) assert.ok(u1 < u0 && u0 < 0)
})

test('a site is at most five draws and 3,000 triangles, the parked aircraft one of them, and all goes on exit (#359)', async () => {
  for (const site of sites) {
    const { scene, root, markers, flight } = await drawn(site.id, { target: 'mount-brown' })
    assert.ok(root.children.length <= 5, site.id)
    let faces = 0
    for (const mesh of root.children) {
      assert.equal(mesh.isMesh, true)
      assert.equal(mesh.children.length, 0)
      const { index, attributes, instanceCount } = mesh.geometry
      faces +=
        ((index?.count ?? attributes.position.count) / 3) * (mesh.name === 'PadDrift' ? instanceCount : 1)
      for (const v of attributes.position.array) assert.ok(Number.isFinite(v))
      // Colours are their own light, so flat light and the mist leave them.
      if (mesh.name !== 'PadDrift') assert.ok(mesh.material.isMeshBasicMaterial && !mesh.material.fog)
    }
    assert.ok(faces < 3000, site.id + ' ' + faces)
    // Gone from view past the range of the rings, and rebuilt by nothing.
    flight.x += RANGE + 100
    markers.update(flight)
    assert.ok(!root.visible)
    const gone = []
    for (const mesh of root.children)
      for (const r of [mesh.geometry, mesh.material]) r.addEventListener('dispose', () => gone.push(r))
    const n = root.children.length
    markers.dispose()
    assert.equal(gone.length, 2 * n)
    assert.equal(scene.children.length, 0)
  }
  const { part, root } = await drawn('west-glacier', { model: true })
  const box = new T.Box3()
  const { parked } = dressing(siteById('west-glacier'), ground)
  for (const p of points(root, part('PadFurniture')))
    if (Math.hypot(p.x - parked.x, p.z - parked.z) < 9) box.expandByPoint(p)
  assert.ok(root.children.length <= 5)
  // Its skids are on the snow and its rotor over it.
  const y = ground.height(parked.x, parked.z)
  assert.ok(Math.abs(box.min.y - y) < 0.05 && box.max.y - y > 3)
})

test('the base is built before the flight, out of sight until it is near (#359)', async () => {
  const { scene, markers, flight } = await drawn('drop-garden-wall')
  const base = scene.getObjectByName('Dressing west-glacier')
  assert.ok(base && !base.visible)
  const { x, z } = siteById('west-glacier')
  Object.assign(flight, { x, z })
  markers.update(flight)
  assert.ok(base.visible)
  assert.equal(scene.children.filter((c) => c.name === base.name).length, 1)
  markers.dispose()
  assert.equal(scene.children.length, 0)
})

test('snow covers the whole hut roof, with no wall through it, inside its 6 m obstacle (#359)', async () => {
  const { root, part, site } = await drawn('west-glacier')
  const { hut } = dressing(site, ground)
  const mesh = part('PadFurniture')
  root.updateMatrixWorld(true)
  const [u, v] = local(site, hut)
  const { color } = mesh.geometry.attributes
  const floor = ground.height(hut.x, hut.z)
  const down = new T.Vector3(0, -1, 0)
  for (let a = -2.2; a <= 2.2; a += 0.1)
    for (let b = -3.2; b <= 3.2; b += 0.2) {
      const p = spot(site, u + a, v + b)
      const [hit] = new T.Raycaster(new T.Vector3(p.x, floor + 20, p.z), down).intersectObject(mesh)
      assert.ok(hit && hit.point.y - floor < HUT.up)
      // The chimney is the only thing that stands out of it.
      if (Math.abs(a - 0.9) < 0.3 && Math.abs(b + 2) < 0.3) continue
      const [r, , blue] = color.array.slice(3 * hit.face.a)
      assert.ok(blue > 0.6 * r, `${a.toFixed(1)}, ${b.toFixed(1)}`)
    }
})

test('the skis lie by the waiting group and shift from under an aircraft (#359)', () => {
  const site = siteById('pickup-logan-pass')
  const p = pileSpot(site)
  const stake = stakeSpot(site)
  assert.ok(Math.hypot(p.x - stake.x, p.z - stake.z) < 3)
  const flight = { x: p.x, z: p.z, heading: 1, height: 1 }
  const moved = pileSpot(site, flight)
  assert.ok(Math.hypot(moved.x - p.x, moved.z - p.z) > 2.5)
  assert.deepEqual(pileSpot(site, { ...flight, height: 30 }), p)
})

test('the markers are the same every flight, and reduced motion holds the cloth and the snow (#359)', async () => {
  const [a, b] = [await drawn('drop-mount-brown'), await drawn('drop-mount-brown')]
  for (const name of ['PadFurniture', 'PadCloth', 'PadPaint'])
    assert.deepEqual(
      a.part(name).geometry.attributes.position.array,
      b.part(name).geometry.attributes.position.array,
    )
  const still = await drawn('drop-mount-brown', { reduceMotion: true })
  const { travel } = still.part('PadDrift').material.uniforms
  still.flight.clock += 0.4
  still.markers.update(still.flight)
  assert.equal(travel.value, 0)
  a.flight.clock += 0.4
  a.markers.update(a.flight)
  assert.ok(a.part('PadDrift').material.uniforms.travel.value > 0)
})
