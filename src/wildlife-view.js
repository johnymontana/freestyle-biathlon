// Short, replayable field-guide sequences use the race's motion code and
// separate actors. No changes to race time, encounters or the player's line.
import * as T from 'three'
import { tracks } from './tracks.js'
import { wildlife } from './models.js'
import { formPack, crossing } from './wildlife.js'
import { stoneMaterial } from './materials.js'
import { ledge, poseClimber, ascend } from './outcrops.js'

export function demonstration(view, anchor, model, assets, canvasMap, snowPoint) {
  if (view.name === 'Mountain goat') {
    const route = { grade: 0.689, seed: 3.6, clock: 0, travel: 0, side: 1, alert: 0, d: 96, leg: 0 }
    const { surface, height } = ledge(route)
    const rock = new T.Mesh(surface, stoneMaterial(assets))
    rock.castShadow = rock.receiveShadow = true
    anchor.add(rock)
    return { route, height, elapsed: 0 }
  }
  const event = { species: view.name, side: 1, d: 67, walk: 0.98, offset: 0, clock: 0 }
  if (view.name === 'Gray wolf') formPack(event, () => 0.43)
  const actors = (event.pack ?? [event]).map((item, i) => {
    const rig = i === 0 ? model : wildlife(view.name, i)
    if (i) anchor.add(rig.root)
    const z = event.pack ? event.d - item.d - 0.85 : 0
    const p = { x: 0, y: 0, z, yaw: 0, heading: anchor.rotation.y }
    const prints = tracks(anchor, { item, model: rig, g: rig.root, p }, canvasMap, snowPoint())
    return { item, rig, z, prints }
  })
  return { actors, event, elapsed: 0 }
}

export function showBehavior(study, clock, world, d, p) {
  const { anchor, model, demo } = study
  const { actors, event, route, height } = demo
  const time = Math.max(0.0001, Math.min(clock, 6.6)) * (route ? 0.756 : 0.54)
  const observer = { speed: route ? 24 : 19, v: 0, lateral: 0, x: 0, next: 0, d: 0 }
  while (demo.elapsed < time) {
    const dt = Math.min(1 / 90, time - demo.elapsed)
    demo.elapsed += dt
    observer.d = route ? Math.min(route.d - 8, demo.elapsed * observer.speed) : demo.elapsed * observer.speed
    if (route) ascend(route, observer, dt)
    else crossing(event, observer, event.d - observer.d, dt)
  }
  if (route) {
    poseClimber(model, height, route)
    return model.root.getWorldPosition(new T.Vector3())
  }
  const center = new T.Vector3()
  for (const { item, rig, z, prints } of actors) {
    const pos = rig.root.position
    pos.set(item.x, 0, z)
    const point = anchor.localToWorld(pos.clone())
    const hit = world.contact(d - z, point)
    if (hit) pos.y = hit.point.y - anchor.position.y
    const n = hit?.normal ?? hit?.face.normal
    const across = n ? (n.x * p.dz - n.z * p.dx) / n.y : 0
    const along = n ? (n.x * p.dx + n.z * p.dz) / n.y : p.grade
    rig.pose(item, (x, z) => across * x + along * z)
    prints(world.renderer, new T.Vector3(-across, 1, -along).normalize())
    center.add(rig.root.getWorldPosition(point))
  }
  return center.multiplyScalar(1 / actors.length)
}
