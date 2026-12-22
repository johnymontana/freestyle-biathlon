import * as T from 'three'
import { airUniforms, sunVector } from './atmosphere.js'
import { randomFrom, forestTypes } from './botany.js'
import { flightRegions } from './flight-regions.js'
import { RING_RADIUS, sites } from './flight-sites.js'
import { flightTerrain } from './flight-terrain.js'
import { batch, silhouette } from './forest.js'
import { profiles } from './graphics.js'
import { terrainMaterial } from './mountains.js'
import { releaseObjects } from './scene.js'
import { skyDome } from './sky.js'
import { W, H, clamp } from './terrain.js'
import { branches, distant } from './woodland-material.js'

// A plant's position, height and obstacle envelope never depend on which
// side of an inset, detail transition or camera cut the pilot approaches from.
function vegetation(group, ground, terrain, assets, air) {
  const wind = { value: 0.38 },
    clock = air.weatherTime
  const { material } = branches(assets.needles, clock, wind, air)
  const nearest = batch(group, assets.plantGeometry('lodgepole', 0, false), material, 400)
  // Rules 2 stands its own trees in the same cells (#361): a second kind, out of rows.
  const { grow } = ground
  const second = grow && batch(group, assets.plantGeometry('spruce', 0, false), material, 400)
  const far = batch(group, silhouette(), distant(assets.stands, clock, wind, air), 74 ** 2)
  const rocks = batch(
    group,
    new T.DodecahedronGeometry(),
    new T.MeshStandardMaterial({ color: 0x706b68 }),
    400,
  )
  const meshes = [nearest, far, rocks]
  if (second) meshes.push(second)
  const matrix = new T.Matrix4(),
    tint = new T.Color(),
    scale = new T.Vector3()
  const tile = forestTypes.indexOf('lodgepole')
  let lastX, lastZ, lastDetail
  // Rules 2 sways the trees with the wind here (#343); rules 1 keeps 0.38.
  function sway(speed, dt) {
    wind.value += (clamp(0.15 + 0.05 * speed, 0.15, 1) - wind.value) * Math.min(1, dt)
  }
  function stand({ x, z, ceiling, type, tall, wide, tone, turn }, close) {
    const y = terrain.height(x, z)
    const h = Math.min(tall, ceiling - y - 5)
    if (h < 4) return
    const mesh = !close ? far : type === 'spruce' ? second : nearest
    const w = wide * (close ? 12 : 8.5)
    matrix
      .makeRotationY(close ? turn : 0)
      .scale(scale.set(w, h, w))
      .setPosition(x, y - 0.18, z)
    mesh.setMatrixAt(mesh.count, matrix)
    mesh.setColorAt(mesh.count++, tint.setRGB(tone, 0.45, close ? 0 : forestTypes.indexOf(type)))
  }
  return function update({ x, z }, detail, weather, dt) {
    if (weather) sway(weather.speed, dt)
    const cx = Math.floor(x / 10) * 10 + 5,
      cz = Math.floor(z / 10) * 10 + 5
    if (cx === lastX && cz === lastZ && detail === lastDetail && !terrain.pending) return
    lastX = cx
    lastZ = cz
    lastDetail = detail
    for (const mesh of meshes) mesh.count = 0
    const range = Math.floor(36 * detail) * 10
    if (grow) ground.reach.value = range
    // Both native grids are aligned on 10 m boundaries. Keep crowns
    // within 5 m of each cell centre, including jitter, flex and atlas width.
    for (let a = cx - range; a <= cx + range; a += 10)
      for (let b = cz - range; b <= cz + range; b += 10) {
        const dist = Math.hypot(a - cx, b - cz)
        if (a < 0 || a >= W || b < 0 || b >= H || dist > range) continue
        const kind = ground.land(a, b)
        if ((kind !== 1 && kind !== 2) || ground.clear(a, b)) continue
        if (grow && kind === 1) {
          const tree = grow(a, b)
          if (tree) stand(tree, dist < 90 * detail)
          continue
        }
        const rand = randomFrom(Math.imul(a, 73856093) ^ Math.imul(b, 19349663))
        if (kind === 2 && (dist > 90 || rand() > 0.6)) continue
        const east = a + 1.6 * (rand() - 0.5),
          south = b + 1.6 * (rand() - 0.5)
        const y = terrain.height(east, south)
        if (kind === 2) {
          matrix
            .makeRotationY(rand() * 6.28)
            .scale(scale.set(0.9 + rand(), 0.6 + rand(), 1.1))
            .setPosition(east, y - 0.3, south)
          rocks.setMatrixAt(rocks.count++, matrix)
        } else {
          const close = dist < 90 * detail
          const mesh = close ? nearest : far
          const h = Math.min(10 + 14 * rand(), ground.obstacle(east, south) - y - 5)
          if (h < 4) continue
          const w = close ? 12 : 8.5
          matrix
            .makeRotationY(close ? rand() * 6.28 : 0)
            .scale(scale.set(w, h, w))
            .setPosition(east, y - 0.18, south)
          mesh.setMatrixAt(mesh.count, matrix)
          mesh.setColorAt(mesh.count++, tint.setRGB(0.86 + 0.24 * rand(), 0.45, close ? 0 : tile))
        }
      }
    for (const mesh of meshes) {
      mesh.visible = mesh.count > 0
      for (const attr of [mesh.instanceColor, mesh.instanceMatrix]) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, mesh.count * attr.itemSize)
        attr.needsUpdate = true
      }
    }
  }
}

// Rules 2 outlines each site's own ring or bar (#346, #348).
function pads(group, terrain, ground) {
  const paint = (color) =>
    new T.MeshBasicMaterial({ color, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3 })
  const navy = paint(0x122944),
    white = paint(0xffffff),
    cyan = paint(0x2fedff),
    lime = paint(0xdbff19)
  const markers = sites.map((site) => {
    const root = new T.Group()
    root.name = site.id
    root.position.set(site.x, 0, site.z)
    group.add(root)
    function ring(radius, width, material) {
      const geometry =
        ground.outline?.(site, radius, width) ??
        new T.RingGeometry(radius - width / 2, radius + width / 2, 64).rotateX(-Math.PI / 2)
      const mesh = new T.Mesh(geometry, material)
      root.add(mesh)
      return mesh
    }
    const border = ring(RING_RADIUS, 1.3, navy)
    const rim = ring(RING_RADIUS, 0.76, site.role === 'pickup' ? cyan : white)
    const inner = site.role === 'drop' ? ring(RING_RADIUS - 1.5, 0.6, lime) : null
    // The base has a painted H. A cyan ring identifies pickup pads.
    if (site.role === 'base') {
      for (const dx of [-2, 0, 2]) {
        const geometry = new T.PlaneGeometry(dx ? 1 : 3, dx ? 6 : 1).rotateX(-Math.PI / 2)
        const bar = new T.Mesh(geometry, navy)
        bar.position.x = dx
        root.add(bar)
      }
    }
    return { site, root, border, rim, inner }
  })
  let revision
  return function update(position, target) {
    for (const { site, root, border, rim, inner } of markers) {
      const d = Math.hypot(position.x - site.x, position.z - site.z)
      const moved = !root.visible || revision !== terrain.revision
      root.visible = d < 650
      if (!root.visible) continue
      const active = site.courses.includes(target)
      rim.material = active ? lime : site.role === 'pickup' ? cyan : white
      if (inner) inner.visible = active
      if (!moved) continue
      root.position.y = terrain.height(site.x, site.z)
      for (const mesh of root.children) {
        const attr = mesh.geometry.attributes.position
        for (let i = 0; i < attr.count; i++) {
          const x = site.x + mesh.position.x + attr.getX(i),
            z = site.z + attr.getZ(i)
          attr.setY(i, terrain.height(x, z) - root.position.y + (mesh === border ? 0.025 : 0.06))
        }
        attr.needsUpdate = true
        mesh.geometry.computeBoundingSphere()
      }
    }
    revision = terrain.revision
  }
}

// The caller owns the main scene and camera. Remove the entire flight
// subtree, including detached terrain parents, before returning to title.
export function flightLandscape(scene, ground, assets) {
  const group = new T.Group()
  scene.add(group)
  const air = airUniforms({ start: 3700, finish: 970 })
  const sky = skyDome(air)
  const sun = new T.DirectionalLight(0xfff2da, 2.06)
  sun.position.copy(sunVector)
  group.add(sky, sun, new T.HemisphereLight(0xd6e6ff, 0xb4d7ff, 1.66))
  const material = terrainMaterial({ ...assets, air })
  const terrain = flightTerrain(group, ground, material)
  ground.dress?.(group, terrain, material)
  const regions = flightRegions(material.uniforms, ground, assets.loadRegion)
  const trees = vegetation(group, ground, terrain, assets, air)
  const markers = pads(group, terrain, ground)
  let disposed = false
  // `weather`, from flight rules 2 only, steers the cloud shadows with the leg wind and the
  // trees with the wind here (#343).
  function update(position, quality = profiles[2], target, dt = 1 / 60, weather) {
    if (disposed) return
    air.weatherTime.value += dt
    if (weather) air.advection.value.add({ x: dt * weather.x, y: dt * weather.z })
    else air.advection.value.x += dt * 4
    sky.position.copy(position)
    sky.material.uniforms.cloudSteps.value = quality.clouds
    terrain.update(position, quality)
    regions.update(position, dt)
    trees(position, quality.trees, weather, dt)
    markers(position, target)
  }
  function dispose() {
    if (disposed) return
    disposed = true
    group.removeFromParent()
    regions.dispose()
    terrain.dispose()
    material.dispose()
    releaseObjects(group)
    group.clear()
  }
  return {
    sky,
    air,
    update,
    dispose,
    height: terrain.height,
    anchor: terrain.anchor,
    visible: terrain.visible,
    get revision() {
      return terrain.revision
    },
    get pending() {
      return terrain.pending
    },
  }
}
