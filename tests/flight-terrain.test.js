import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { flightGround } from '../src/flight-ground.js'
import { flightLandscape } from '../src/flight-landscape.js'
import { flightRegions } from '../src/flight-regions.js'
import { RING_RADIUS, dropFor, pickupFor, siteById } from '../src/flight-sites.js'
import { flightTerrain } from '../src/flight-terrain.js'
import { plantLibrary } from '../src/flora.js'
import { sceneNames } from '../src/carto/scene-names.js'
import { park } from './park.js'
import { profiles } from '../src/graphics.js'
import { terrainMaterial } from '../src/mountains.js'
import { regions } from '../src/surface-regions.js'
import { W, H, project } from '../src/terrain.js'
import { grid } from './grid.js'
import { library } from './nature.js'

const ground = flightGround(grid)
const near = (a, b, tolerance = 0.00025) => assert.ok(Math.abs(a - b) < tolerance, a + ' vs ' + b)

// A patch edge must have exactly one matching segment on the other side,
// including both endpoint heights. Read triangles, not the requested LOD.
function checkSeams(meshes) {
  const edges = new Set()
  let area = 0
  for (const {
    geometry,
    userData: { dem },
  } of meshes) {
    const pos = geometry.attributes.position,
      index = geometry.index.array
    const { cols, rows, step } = dem
    function edge(i, j) {
      if (i === j) return
      const x = pos.getX(i),
        z = pos.getZ(i)
      if (x === pos.getX(j) && (x === 0 || x === W)) return
      if (z === pos.getZ(j) && (z === 0 || z === H)) return
      const key = [x, pos.getY(i), z, pos.getX(j), pos.getY(j), pos.getZ(j)].join()
      if (!edges.delete(key)) edges.add(key)
    }
    for (let i = 0; i < cols; i++) {
      const top = i * 6,
        bottom = ((rows - 1) * cols + i) * 6
      edge(index[top + 3], index[top + 5])
      edge(index[bottom + 1], index[bottom + 2])
    }
    for (let j = 0; j < rows; j++) {
      const left = j * cols * 6,
        right = (j * cols + cols - 1) * 6
      edge(index[left], index[left + 1])
      edge(index[right + 5], index[right + 4])
    }
    let twice = 0
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i],
        b = index[i + 1],
        c = index[i + 2]
      const cross =
        (pos.getZ(b) - pos.getZ(a)) * (pos.getX(c) - pos.getX(a)) -
        (pos.getX(b) - pos.getX(a)) * (pos.getZ(c) - pos.getZ(a))
      if (cross < 0) assert.fail('folded triangle')
      twice += cross
    }
    assert.equal(twice / 2, cols * rows * step * step)
    area += twice / 2
  }
  assert.equal(area, W * H)
  assert.equal(edges.size, 0, 'unmatched edge ' + edges.values().next().value)
}

test('aircraft focus covers the full park during crossings, reversals and profile changes', (t) => {
  const group = new T.Group(),
    material = new T.MeshBasicMaterial()
  let created = 0,
    disposed = 0
  const seen = new WeakSet()
  group.addEventListener('childadded', ({ child }) => {
    const geo = child.geometry
    if (seen.has(geo)) return
    seen.add(geo)
    created++
    let retired = false
    geo.addEventListener('dispose', () => {
      assert.ok(!retired)
      retired = true
      disposed++
    })
  })
  const terrain = flightTerrain(group, ground, material)
  const bounds = [
    [321, 384],
    [468, 580],
    [657, 832],
  ]
  function visit(x, z, tier, settle = true) {
    const [active, resident] = bounds[tier]
    let frames = 0
    do {
      terrain.update({ x, z }, profiles[tier])
      assert.ok(group.children.length <= active)
      assert.ok(created - disposed <= resident)
      near(terrain.height(x, z), ground.height(x, z))
      assert.ok(++frames < 100)
    } while (settle && terrain.pending)
  }
  for (const tier of [0, 1, 2, 0]) {
    visit(67995, 47680, tier)
    assert.deepEqual([group.children.length, created - disposed], bounds[tier])
    t.diagnostic(
      profiles[tier].name + ' ' + group.children.length + ' active, ' + (created - disposed) + ' resident',
    )
    for (let x = 67995; x <= 68125; x += 2.5) visit(x, 47680, tier)
    checkSeams(group.children)
  }
  for (const tile of grid.slice(0, -1)) {
    for (const d of [-2.5, 0, 5, 60, 120]) visit(tile.x + d, tile.z + 500, 0, false)
  }
  const remote = { x: 45860, z: 36780 }
  const two = pickupFor('two-medicine'),
    bowman = dropFor('bowman-lake')
  for (const { x, z } of [two, remote, bowman, remote, two, bowman, two]) {
    visit(x, z, 1, false)
    checkSeams(group.children)
  }
  visit(remote.x, remote.z, 0)
  const y = ground.height(remote.x, remote.z)
  const { skidGap } = ground.footprint({ ...remote, y })
  const contact = ground.footprint({ ...remote, y: y - skidGap })
  assert.ok(contact.supported && !contact.site)
  for (const skid of contact.skids) near(terrain.height(skid.x, skid.z), skid.y - skid.gap, 0.01)
  visit(W - 5, H - 5, 0)
  checkSeams(group.children)
  assert.equal(terrain.height(-1, 100), undefined)
  terrain.dispose()
  assert.equal(group.children.length, 0)
  assert.equal(disposed, created)
  t.diagnostic(disposed + ' patch geometries released exactly once')
  material.dispose()
})

test('regional imagery fades through base cover and discards stale and failed requests', async () => {
  const material = terrainMaterial({}),
    u = material.uniforms
  const requests = []
  const stream = flightRegions(u, ground, (name) => {
    const request = Promise.withResolvers()
    requests.push({ ...request, name })
    return request.promise
  })
  const move = (name, dt = 0.25) => {
    const [x, z] = regions[name] ?? [45860, 36780]
    stream.update({ x, z }, dt)
  }
  let released = 0,
    masks = 0
  async function finish() {
    const req = requests.at(-1),
      [x, z] = regions[req.name]
    const pair = {
      photo: new T.Texture(),
      light: new T.Texture(),
      origin: new T.Vector2(x - 5120, z - 5120),
      release() {
        released++
      },
    }
    req.resolve(pair)
    await req.promise
    return pair
  }
  for (let n = 0; n < 2; n++) {
    move('divide')
    const current = await finish()
    move('divide')
    assert.equal(u.classes.value, null)
    for (let i = 0; i < 50; i++) move('divide')
    assert.equal(u.ortho.value, current.photo)
    assert.equal(u.irradiance.value, current.light)
    assert.deepEqual(u.origin.value, current.origin)
    assert.equal(u.coverage.value, 1)
    u.classes.value.addEventListener('dispose', () => masks++)
    move('two', 0.125)
    assert.equal(u.coverage.value, 0.5)
    assert.equal(requests.length, 2 * n + 1)
    move('two')
    assert.equal(masks, n + 1)
    assert.equal(u.coverage.value, 0)
    move('divide')
    move('bowman')
    move('divide')
    assert.equal(requests.length, 2 * n + 2)
    await finish()
    assert.equal(u.ortho.value, null)
    assert.equal(released, 2 * n + 2)
  }
  move('many')
  move('two')
  move('many')
  await finish()
  assert.equal(released, 5)
  move('many')
  requests.at(-1).reject(new Error('offline'))
  await Promise.resolve()
  move('many')
  assert.equal(u.coverage.value, 0)
  move(null)
  move('bowman')
  stream.dispose()
  await finish()
  assert.equal(released, 6)
  assert.equal(u.classes.value, null)
  assert.equal(u.ortho.value, null)
  material.dispose()
})

test('one scene owns prepared rings, tree batches, water, skyline and site sight lines', async () => {
  const scene = new T.Scene(),
    plantGeometry = plantLibrary(await library('forest')),
    lodgepole = plantGeometry('lodgepole', 0, false)
  const landscape = flightLandscape(scene, ground, {
    plantGeometry,
    needles: new T.Texture(),
    stands: new T.Texture(),
    loadRegion: () => Promise.reject(new Error('base cover only')),
  })
  const group = scene.children[0]
  const terrainMaterial = group.children.find((m) => m.userData.dem).material
  const base = siteById('west-glacier'),
    drop = dropFor('logan-pass'),
    pickup = pickupFor('logan-pass')
  const resources = [terrainMaterial, landscape.sky.material, landscape.sky.geometry, lodgepole]
  const disposed = []
  for (const r of resources) r.addEventListener('dispose', () => disposed.push(r))
  for (const site of [base, drop, pickup, dropFor('rising-wolf')]) {
    const eye = ground.approach(site),
      point = { x: site.x, y: ground.height(site.x, site.z), z: site.z }
    landscape.update(eye, profiles[0], 'logan-pass')
    assert.ok(landscape.visible(eye, point), site.id)
    const marker = scene.getObjectByName(site.id)
    assert.ok(marker.visible)
    near(marker.position.y, point.y)
    const [, rim, inner] = marker.children
    const { innerRadius, outerRadius } = rim.geometry.parameters
    near((innerRadius + outerRadius) / 2, RING_RADIUS)
    if (site.role === 'drop') assert.equal(inner.visible, site === drop)
    if (site === base) assert.equal(marker.children.length, 5)
    if (site === pickup) assert.equal(rim.material.color.getHex(), 0x2fedff)
  }
  landscape.update(ground.approach(drop), profiles[0], 'hidden-lake')
  assert.ok(scene.getObjectByName(drop.id).children[2].visible)
  // Places as the 3D views name them, from the gazetteer (#294).
  const places = sceneNames(park.gazetteer)
  const lake = places.find((p) => p.name === 'Hidden Lake')
  const water = landscape.anchor(lake)
  assert.deepEqual([water.x, water.z], lake.xy)
  near(water.y, landscape.height(...lake.xy))
  assert.equal(ground.land(water.x, water.z), 3)
  // A summit just behind the ridge from the approach: the point the 3D views
  // used before the gazetteer, so the sight line test keeps its geometry.
  const peak = { name: 'Clements Mountain', type: 'peak', xy: project(-113.741, 48.6925) }
  const summit = landscape.anchor(peak)
  near(summit.y, landscape.height(summit.x, summit.z))
  assert.equal(landscape.visible(ground.approach(drop), summit), false)
  const revision = landscape.revision
  landscape.update(ground.approach(drop), profiles[2], 'hidden-lake')
  assert.ok(landscape.revision > revision)
  assert.equal(landscape.sky.material.uniforms.cloudSteps.value, profiles[2].clouds)
  landscape.update({ x: 45100, z: 35820, y: 1520 }, profiles[0])
  const trees = group.children.find((m) => m.geometry === lodgepole)
  assert.ok(trees.count > 0)
  const matrix = new T.Matrix4()
  for (let i = 0; i < trees.count; i++) {
    trees.getMatrixAt(i, matrix)
    const { x, y, z } = new T.Vector3().setFromMatrixPosition(matrix)
    assert.equal(ground.land(x, z), 1)
    near(y + 0.18, landscape.height(x, z), 0.01)
    near(y + 0.18, ground.height(x, z), 0.05)
    assert.ok(y + matrix.elements[5] < ground.obstacle(x, z))
  }
  landscape.dispose()
  landscape.dispose()
  assert.equal(scene.children.length, 0)
  assert.equal(disposed.length, resources.length)
  assert.equal(new Set(disposed).size, resources.length)
})
