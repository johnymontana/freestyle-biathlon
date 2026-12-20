// Piste dressing on groomed runs (#159): marker poles, pennants and safety fencing just outside
// the piste, so speed reads against something close. Three instanced meshes, three draw calls.
// Scenery only: nothing here touches race state, contact or the replay tape.
import * as T from 'three'
import { curvature, isGroomed } from './speed.js'

// Riders reach |x| = 10 on the piste (race.js halfWidth); the dressing stays outside it.
export const dressing = {
  pole: 12.2,
  fence: 13,
  spacing: 12,
  panel: 6,
  // Fencing goes on the outside of bends sharper than this (rad/m).
  bend: 0.004,
  start: 25,
  finish: 40,
  range: 60,
  fork: 22,
  animal: 26,
}

// Where the dressing stands: [{ d, x, kind: 'pole' | 'flag' | 'fence' }], x across the piste.
// A fence entry is the start of one panel running dressing.panel metres down the course.
export function dressingSpots(course, items = []) {
  if (!isGroomed(course)) return []
  const D = dressing
  const crossings = items.filter((i) => i.kind === 'animal').map((i) => i.d)
  const clear = (d, side) =>
    d > D.start &&
    d < course.length - D.finish &&
    course.ranges.every((r) => Math.abs(d - r) > D.range) &&
    crossings.every((a) => Math.abs(d - a) > D.animal) &&
    // Keep the fork's side open from before its entry gate to after it rejoins.
    course.glades.every((g) => g.side !== side || d < g.enter - D.fork || d > g.exit + D.fork)
  const spots = []
  let n = 0
  for (let d = D.start; d < course.length; d += D.spacing) {
    for (const side of [-1, 1]) {
      if (!clear(d, side)) continue
      spots.push({ d, x: side * D.pole, kind: n++ % 4 === 0 ? 'flag' : 'pole' })
    }
  }
  for (let d = D.start; d + D.panel < course.length; d += D.panel) {
    const k = curvature(course, d + D.panel / 2)
    if (Math.abs(k) < D.bend) continue
    // The course bends towards +x when k > 0, so the outside is -x.
    const side = -Math.sign(k)
    if (clear(d, side) && clear(d + D.panel, side)) spots.push({ d, x: side * D.fence, kind: 'fence' })
  }
  return spots
}

function pennant() {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 0, -0.42, 0, 0, -0.21, 0.62], 3))
  g.computeVertexNormals()
  return g
}

// Build the meshes under parent. ground(p, x, d) is the snow height above the course line at x.
export function dressCourse(parent, course, items, ground, colours) {
  const spots = dressingSpots(course, items)
  if (!spots.length) return null
  const { navy, orange, lime } = colours
  const count = (kind) =>
    spots.filter((s) => s.kind === kind || (kind === 'pole' && s.kind === 'flag')).length
  const mesh = (geometry, material, n) => {
    const m = new T.InstancedMesh(geometry, material, n)
    m.matrixAutoUpdate = false
    m.castShadow = m.receiveShadow = false
    parent.add(m)
    return m
  }
  const poleGeometry = new T.CylinderGeometry(0.035, 0.035, 1.9, 5)
  poleGeometry.translate(0, 0.95 - 0.25, 0)
  const poles = mesh(poleGeometry, new T.MeshLambertMaterial(), count('pole'))
  const flags = mesh(pennant(), new T.MeshLambertMaterial({ color: lime, side: T.DoubleSide }), count('flag'))
  const panel = new T.BoxGeometry(0.04, 1.05, dressing.panel)
  panel.translate(0, 0.52 - 0.2, -dressing.panel / 2)
  const fences = mesh(panel, new T.MeshLambertMaterial({ color: orange }), count('fence'))
  const o = new T.Object3D()
  const tint = [new T.Color(navy), new T.Color(orange)]
  const at = { pole: 0, flag: 0, fence: 0 }
  for (const s of spots) {
    const p = course.at(s.d)
    const y = p.y + ground(p, s.x, s.d)
    o.position.set(p.x - p.dz * s.x, y, p.z + p.dx * s.x)
    o.rotation.set(0, p.yaw, 0)
    if (s.kind === 'fence') {
      // Aim the panel at the course a panel's length on, so it follows the bend.
      const q = course.at(s.d + dressing.panel)
      const end = new T.Vector3(
        q.x - q.dz * s.x,
        q.y + ground(q, s.x, s.d + dressing.panel),
        q.z + q.dx * s.x,
      )
      o.lookAt(end)
      o.rotateY(Math.PI)
      o.scale.set(1, 1, o.position.distanceTo(end) / dressing.panel)
      o.updateMatrix()
      fences.setMatrixAt(at.fence++, o.matrix)
      o.scale.set(1, 1, 1)
      continue
    }
    o.updateMatrix()
    const i = at.pole++
    poles.setMatrixAt(i, o.matrix)
    poles.setColorAt(i, tint[i % 2])
    if (s.kind === 'flag') {
      // The pennant trails up the course, as if in the riders' wind.
      o.position.y += 1.62
      o.updateMatrix()
      flags.setMatrixAt(at.flag++, o.matrix)
    }
  }
  for (const m of [poles, flags, fences]) {
    m.instanceMatrix.needsUpdate = true
    m.computeBoundingSphere()
  }
  return { poles, flags, fences, spots }
}
