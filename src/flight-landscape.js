import * as T from 'three'
import { airUniforms, sunVector } from './atmosphere.js'
import { randomFrom, forestTypes } from './botany.js'
import { flightRegions } from './flight-regions.js'
import { sites } from './flight-sites.js'
import { flightTerrain } from './flight-terrain.js'
import { batch, silhouette } from './forest.js'
import { profiles } from './graphics.js'
import { terrainMaterial } from './mountains.js'
import { releaseObjects } from './scene.js'
import { skyDome } from './sky.js'
import { W, H, clamp, mix } from './terrain.js'
import { branches, distant } from './woodland-material.js'

// A plant's position, height and obstacle envelope never depend on which
// side of an inset, detail transition or camera cut the pilot approaches from.
function vegetation(group, ground, terrain, assets, air) {
  const wind = { value: 0.38 },
    clock = air.weatherTime
  const { material } = branches(assets.needles, clock, wind, air)
  const nearest = batch(group, assets.plantGeometry('lodgepole', 0, false), material, 400)
  const far = batch(group, silhouette(), distant(assets.stands, clock, wind, air), 74 ** 2)
  const rocks = batch(
    group,
    new T.DodecahedronGeometry(),
    new T.MeshStandardMaterial({ color: 0x706b68 }),
    400,
  )
  const matrix = new T.Matrix4(),
    tint = new T.Color(),
    scale = new T.Vector3()
  const tile = forestTypes.indexOf('lodgepole')
  let lastX, lastZ, lastDetail
  // Rules 2 sways the trees with the wind here (#343); rules 1 keeps 0.38.
  function sway(speed, dt) {
    wind.value += (clamp(0.15 + 0.05 * speed, 0.15, 1) - wind.value) * Math.min(1, dt)
  }
  return function update({ x, z }, detail, weather, dt) {
    if (weather) sway(weather.speed, dt)
    const cx = Math.floor(x / 10) * 10 + 5,
      cz = Math.floor(z / 10) * 10 + 5
    if (cx === lastX && cz === lastZ && detail === lastDetail && !terrain.pending) return
    lastX = cx
    lastZ = cz
    lastDetail = detail
    nearest.count = far.count = rocks.count = 0
    const range = Math.floor(36 * detail) * 10
    // Both native grids are aligned on 10 m boundaries. Keep crowns
    // within 5 m of each cell centre, including jitter, flex and atlas width.
    for (let a = cx - range; a <= cx + range; a += 10)
      for (let b = cz - range; b <= cz + range; b += 10) {
        const dist = Math.hypot(a - cx, b - cz)
        if (a < 0 || a >= W || b < 0 || b >= H || dist > range) continue
        const kind = ground.land(a, b)
        if ((kind !== 1 && kind !== 2) || ground.clear(a, b)) continue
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
    for (const mesh of [nearest, far, rocks]) {
      mesh.visible = mesh.count > 0
      for (const attr of [mesh.instanceColor, mesh.instanceMatrix]) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, mesh.count * attr.itemSize)
        attr.needsUpdate = true
      }
    }
  }
}

const BANDS = 4 // pieces across a painted ring or bar on the zones of rules 2

// A rectangular frame, a by b metres from its centre to the middle of its band, turned to
// `heading`: the toe-in bar of flight rules 2 (#348).
// Short pieces both ways, so it drapes over the creases of the terrain mesh.
function frame(a, b, width, heading) {
  const p = []
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]
  // A point on side k, t of the way along it and o metres out from the middle of the band.
  function at(k, t, o) {
    const [x0, z0] = corners[k],
      [x1, z1] = corners[(k + 1) % 4]
    p.push(mix(x0, x1, t) * (b + o), 0, mix(z0, z1, t) * (a + o))
  }
  for (let k = 0; k < 4; k++) {
    const n = Math.ceil(4 * (k % 2 ? a : b))
    for (let i = 0; i < n * BANDS; i++) {
      const j = i % n,
        o = (Math.floor(i / n) / BANDS - 0.5) * width
      for (const [t, r] of [
        [0, 1],
        [1, 0],
        [1, 1],
        [0, 1],
        [0, 0],
        [1, 0],
      ])
        at(k, (j + t) / n, o + (r * width) / BANDS)
    }
  }
  return new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(p, 3)).rotateY(-heading)
}

// Rules 2 sizes each ring by its site and draws a toe-in bar in place of one (#346, #348).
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
    const size = ground.ring(site)
    const bar = ground.zone?.(site)?.kind === 'toe-in' && ground.zone(site).shape
    function ring(radius, width, material) {
      const geometry = bar
        ? frame(bar.a + radius - size - 0.65, bar.b + radius - size - 0.65, width, site.heading)
        : new T.RingGeometry(
            radius - width / 2,
            radius + width / 2,
            ...(ground.zone ? [128, BANDS] : [64]),
          ).rotateX(-Math.PI / 2)
      const mesh = new T.Mesh(geometry, material)
      root.add(mesh)
      return mesh
    }
    const border = ring(size, 1.3, navy)
    const rim = ring(size, 0.76, site.role === 'pickup' ? cyan : white)
    const inner = site.role === 'drop' ? ring(size - (bar ? 0.9 : 1.5), 0.6, lime) : null
    // The base has a painted H. A cyan ring identifies pickup pads.
    if (site.role === 'base') {
      for (const dx of [-2, 0, 2]) {
        const geometry = new T.PlaneGeometry(dx ? 1 : 3, dx ? 6 : 1).rotateX(-Math.PI / 2)
        const bar = new T.Mesh(geometry, navy)
        bar.position.x = dx
        root.add(bar)
      }
    }
    return { site, root, border, rim, inner, bar }
  })
  let revision
  return function update(position, target) {
    for (const { site, root, border, rim, inner, bar } of markers) {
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
          // The terrain mesh rounds off a bar's edges, so its paint keeps to the bar itself.
          const top = Math.max(terrain.height(x, z), bar ? ground.height(x, z) : -Infinity)
          attr.setY(i, top - root.position.y + (mesh === border ? 0.025 : 0.06))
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
