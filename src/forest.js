import { nearCrag } from './outcrops.js'
import * as T from 'three'
import { population, forestTypes, distantStands, maxTreeSlope, species } from './botany.js'
import { plantGeometry } from './flora.js'
import { branches, distant } from './woodland-material.js'

function silhouette() {
  const geometry = new T.PlaneGeometry(1, 1, 1, 4)
  const { uv } = geometry.attributes
  const flex = []
  for (let i = 0; i < uv.count; i++) flex.push(Math.max(0, 1.2 * uv.getY(i) - 0.06) ** 2, 0)
  geometry.setAttribute('flex', new T.Float32BufferAttribute(flex, 2))
  return geometry
}

// Pack only the current slice of the corridor into the GPU buffers.
// Each form can be used at most once per plant in this race.
function batch(scene, geo, mat, capacity, depth) {
  const mesh = new T.InstancedMesh(geo, mat, Math.max(1, capacity))
  mesh.setColorAt(0, new T.Color())
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.instanceColor.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled = false
  mesh.count = 0
  if (depth) {
    mesh.customDepthMaterial = depth
    mesh.castShadow = mesh.receiveShadow = true
  }
  scene.add(mesh)
  return mesh
}

// Choose one well exposed tree of each form from the actual course.
// A camera on the piste looks across the verge towards the root.
function guideStops(course, plants) {
  const best = new Map()
  for (const p of plants) {
    if (p.low || p.d < 12 || p.d > course.length - 35) continue
    const lane = course.at(p.d)
    const foot = new T.Vector3().setFromMatrixPosition(p.model)
    const relief = Math.abs(foot.y - lane.y) / p.h
    const score = Math.abs(p.x) - 0.34 * p.h - p.wind + 12 * relief
    if (best.has(p.type) && best.get(p.type).score <= score) continue
    const direction = new T.Vector3(lane.x - foot.x, 0, lane.z - foot.z).normalize()
    const dwarf = p.type === 'krummholz'
    const distance = Math.min(20, p.h * (dwarf ? 2.28 : 1.21))
    const eye = foot.clone().addScaledVector(direction, distance)
    eye.y = Math.max(lane.y + 0.56, foot.y + p.h * 0.24)
    const aim = foot.clone()
    aim.y += p.h * (dwarf ? 0.42 : 0.46)
    const altitude = Math.round(p.elevation)
    const fov = T.MathUtils.radToDeg(2 * Math.atan((p.h * (dwarf ? 0.95 : 0.67)) / distance))
    best.set(p.type, { score, foot, eye, aim, altitude, fov, d: p.d, name: species[p.type] })
  }
  return [...best.values()].sort((a, b) => b.altitude - a.altitude)
}

// The optional visual surface returns metres or { y, normal } in world
// coordinates. Trees stay mostly vertical, low growth follows more slope.
// Rotate the model and its atlas card together around the same root.
function orient(matrix, sample, low = false) {
  if (sample?.normal) {
    const up = new T.Vector3(0, 1, 0)
    const axis = up
      .clone()
      .lerp(sample.normal, low ? 0.55 : 0.085)
      .normalize()
    const rotation = new T.Quaternion().setFromUnitVectors(up, axis)
    matrix.premultiply(new T.Matrix4().makeRotationFromQuaternion(rotation))
  }
  return matrix
}

export function forest(scene, course, textures, contact, ground, climbs = [], { canopy, visualGround } = {}) {
  const time = { value: 0 }
  const force = { value: 1 }
  const { material, depth } = branches(textures.needles, time, force, textures.air)
  const horizon = distant(textures.stands, time, force, textures.air)
  const card = silhouette()
  const matrix = new T.Matrix4()
  const data = new T.Color()
  for (const { x, z, trees } of distantStands(course, canopy)) {
    const grove = new T.InstancedMesh(card, horizon, trees.length)
    grove.count = 0
    for (const [i, t] of trees.entries()) {
      const width = t.h * (0.95 + 0.14 * Math.sin(i))
      const sample = visualGround?.(t.x, t.z, t)
      // A habitable 32 m average can conceal a nearly vertical cliff face.
      if (sample?.normal?.y < 1 / Math.hypot(1, maxTreeSlope)) continue
      const y = sample?.y ?? sample
      const base = Number.isFinite(y) ? y - 0.013 * t.h : t.y
      const slot = grove.count++
      grove.setMatrixAt(slot, orient(matrix.makeScale(width, t.h, width), sample).setPosition(t.x, base, t.z))
      grove.setColorAt(slot, data.setRGB(0.93 + 0.15 * Math.cos(i * 9), t.wind, forestTypes.indexOf(t.type)))
    }
    grove.userData.stand = new T.Vector3(x + 100, 0, z + 100)
    if (grove.count) scene.add(grove)
  }
  const plants = population(course, canopy).filter((p) => !nearCrag(climbs, p.d, p.x))
  if (course.snow) for (const t of course.snow.trees) plants.push({ ...t })
  const forms = new Map()
  const distantTrees = batch(scene, card, horizon, plants.filter((p) => !p.low).length)
  const meshes = [distantTrees]
  for (const p of plants) {
    const key = p.type + p.variant
    if (!forms.has(key)) forms.set(key, { type: p.type, variant: p.variant, count: 0 })
    p.form = forms.get(key)
    p.form.count++
    const { h, low, width } = p
    const sample = p.hazard ? null : visualGround?.(p.wx, p.wz, p)
    const y = sample?.y ?? sample
    const root = Number.isFinite(y) ? new T.Vector3(p.wx, y, p.wz) : ground(p)
    p.elevation = root.y
    root.y -= h * (low ? 0.035 : 0.013)
    const model = new T.Matrix4().makeRotationY(p.yaw).scale(new T.Vector3(width * h, h, width * h))
    p.model = orient(model, sample, low).setPosition(root)
    if (!low) p.card = orient(new T.Matrix4().makeScale(width * h, h, width * h), sample).setPosition(root)
    p.tile = forestTypes.indexOf(p.type)
    p.near = (low ? 14 : 23 + 0.49 * h) * p.tint
    p.mid = (low ? 39 : 65 + 2.1 * h) * p.tint
    contact.footprint(p.x, p.d, h * (low ? 0.59 : 0.32), low ? 0.49 : 0.92)
  }
  for (const form of forms.values()) {
    for (const level of ['near', 'middle']) {
      const geo = plantGeometry(form.type, form.variant, level === 'near')
      form[level] = batch(scene, geo, material, form.count, depth)
      meshes.push(form[level])
    }
  }

  function add(p, mesh, fade = 0) {
    const far = mesh === distantTrees
    const index = mesh.count++
    mesh.setMatrixAt(index, far ? p.card : p.model)
    // Full models use blue for signed coverage. Distant trees reserve
    // the integer part for the atlas tile and only ever fade out.
    mesh.setColorAt(index, data.setRGB(p.tint, p.wind, far ? p.tile + fade * 0.5 : fade))
  }

  let lastChase = false,
    lastDetail
  const last = new T.Vector3(Infinity, 0, 0)
  return {
    guide: guideStops(course, plants),
    update(pos, d, clock, beam, gusts, chase, blocked, detail = 1) {
      force.value = 0.55 + 1.13 * gusts
      horizon.color.setRGB(0.57 + 0.45 * beam, 0.65 + 0.35 * beam, 0.75 + 0.24 * beam)
      time.value = clock
      if (!blocked && detail === lastDetail && last.distanceToSquared(pos) < 0.09 && !!chase === lastChase)
        return
      lastChase = blocked ? null : !!chase
      last.copy(pos)
      lastDetail = detail
      for (const m of meshes) m.count = 0
      for (const p of plants) {
        if (p.d < d - (p.hazard ? 1 : 46) || p.d > d + 490) continue
        const dist2 = (p.wx - pos.x) ** 2 + (p.wz - pos.z) ** 2
        if (blocked && dist2 < 18 ** 2 && blocked(p.wx, p.wz, Math.min(1.65, 0.27 * p.h))) continue
        // Keep a shadow margin near the chase camera. The orbit and tree
        // guide can look in any direction, so they retain all nearby trees.
        if (chase && dist2 > 36 ** 2) {
          const forward = (p.wx - pos.x) * chase.dx + (p.wz - pos.z) * chase.dz
          if (forward < -14) continue
          if (forward < 30 && dist2 > 80 ** 2) continue
        }
        // Keep every course obstacle. Thin the distant background and reduce
        // the distance at which decorative branches switch to silhouettes.
        if (!p.hazard && dist2 > (490 * detail) ** 2) continue
        const dist = Math.sqrt(dist2) / (p.hazard || !chase ? 1 : detail)
        const nearBand = p.low ? 3 : 5
        const midBand = p.low ? 6 : 14
        if (dist < p.near - nearBand) add(p, p.form.near)
        else if (dist < p.near + nearBand) {
          const blend = (dist - p.near + nearBand) / (2 * nearBand)
          add(p, p.form.near, blend)
          if (blend > 0) add(p, p.form.middle, -blend)
        } else if (dist < p.mid - midBand) add(p, p.form.middle)
        else if (dist < p.mid + midBand) {
          const blend = (dist - p.mid + midBand) / (2 * midBand)
          if (!p.low) add(p, distantTrees, 1 - blend)
          add(p, p.form.middle, blend - 1)
        } else if (!p.low) add(p, distantTrees)
      }
      for (const m of meshes) {
        m.visible = m.count > 0
        if (!m.visible) continue
        for (const attr of [m.instanceColor, m.instanceMatrix]) {
          attr.clearUpdateRanges()
          attr.addUpdateRange(0, m.count * attr.itemSize)
          attr.needsUpdate = true
        }
      }
    },
  }
}
