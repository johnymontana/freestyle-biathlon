import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { nameTags } from '../hud/name-tags.js'
import { lateralOf } from '../race.js'
import { detailAt, poseClock, skier } from '../rider.js'
import { dress } from '../tailoring.js'

// AI riders drawn as skiers (#54). Each rival is a clone of the player's rig: geometry and
// textures are shared, bones are its own, and every skinned mesh of one rider binds to a single
// skeleton so its bone matrices are computed once a frame. Each rival has its own materials,
// which share programs with every other rider's and paint the rider's palette (#164).
//
// Level of detail (ADR 0032): the nearest limits.posed rivals within POSED_WITHIN of the camera
// are full skiers. Every other rival in sight is a stand-in: the same rider in the same pose as
// one of the skier's lower levels (#171), a single mesh drawn in one call without a shadow. Both
// hang from the same bones, so a rider that changes between them keeps its place and pose. Full
// skiers cast shadows only within SHADOW_WITHIN, and only where the profile allows it (#55).
export const POSED_WITHIN = 150
export const SHADOW_WITHIN = 40
// Metres down the course from the viewer beyond which a rival is not drawn.
export const HIDE_BEYOND = 400
// A sphere around a skier's root, in metres, for the frustum test, and how much wider it is for
// a full skier, so one at the edge of the view does not lose its place frame by frame.
const REACH = 2.4
const EDGE = 1.6
// A full skier stays one until another rider is clearly nearer: by a fifth of its distance and at
// most HOLD metres. A fixed HOLD kept three riders at 12 m drawn over one at 8 m.
const HOLD = 12
const HOLD_SHARE = 0.2
const hold = (distance) => Math.min(HOLD, HOLD_SHARE * distance)
// Seconds a rider in view stays as it is drawn after a change, full skier or stand-in.
const SETTLE = 0.5
// A stand-in on the lowest level keeps it until it is this much nearer than the switch.
const LEVEL_HOLD = 1.1
const sphere = new T.Sphere()
const frustum = new T.Frustum()
const viewProjection = new T.Matrix4()

// A rival right on the viewer would sit on the player's camera. Replayed states carry no
// lateral getter, so both sides use lateralOf.
// Riders on the podium (#186) stand close beside the player and are always drawn.
export const onViewer = (r, viewer) =>
  !r.podium && Math.abs(r.d - viewer.d) < 4 && Math.abs(lateralOf(r) - lateralOf(viewer)) < 1.5

// One rider's skier: a rig clone posed by the shared skier() code, at full detail and both lower
// levels, in the persona's livery (#164) and outline (#165).
function rivalSkier(sky, source, persona) {
  const scene = clone(source)
  let skeleton = null
  const own = new Map()
  scene.traverse((m) => {
    if (!m.isSkinnedMesh) return
    if (skeleton) m.bind(skeleton, m.bindMatrix)
    else skeleton = m.skeleton
    if (!own.has(m.material)) own.set(m.material, m.material.clone())
    m.material = own.get(m.material)
  })
  const view = skier(sky, scene, [0, 1, 2], persona.silhouette)
  dress(scene, persona.palette)
  for (const level of [1, 2]) for (const m of view.meshes(level)) m.castShadow = false
  const materials = new Set()
  scene.traverse((m) => m.isSkinnedMesh && materials.add(m.material))
  return { ...view, skeleton, materials: [...materials] }
}

// sky: the reflection map skier() takes. source: a rest-pose skier scene, never posed, as
// cloned before the player's rig is built. place(root, race, orient) positions a root on the
// snow and, with orient, turns it to the slope and returns the slope-up vector for the pose, or
// null.
export function rivalViews(parent, sky, source, riders, place) {
  const views = riders.map((rider) => {
    const view = rivalSkier(sky, source, rider.persona)
    view.root.name = 'Rival ' + rider.id
    view.root.visible = false
    // The name tag (#184) stands on a post of its own, upright where the skier leans.
    const post = new T.Group()
    post.visible = false
    parent.add(view.root, post)
    // level: 0 as a full skier, 1 or 2 as a stand-in, null while not drawn. since: when it last
    // changed between the two, on update's clock.
    return {
      rider,
      race: null,
      view,
      post,
      frame: null,
      distance: Infinity,
      rank: Infinity,
      level: null,
      since: -Infinity,
      shadow: null,
    }
  })
  const tags = nameTags(
    riders,
    views.map((v) => v.post),
  )
  return {
    views,
    tags,
    // The riders' live races, in rider order: what update draws outside replay.
    live: riders.map((r) => r.race),
    // camera: the camera of this frame, and height its drawing buffer's in pixels. limits: the
    // profile's rivalLimits. races: a state per rider, live or from the tape (#56), where a
    // missing state hides the rider and a far one is only a stand-in. reset: a cut or seek, after
    // which the choice of full skiers and shadows starts afresh, so a moment looks the same however
    // it is reached. places: each rider's place for its name tag, in rider order, or none;
    // ranging: the player is in the range sight, which hides the tags (#184). t: the clock
    // for SETTLE; without one every change is free.
    update(
      viewer,
      camera,
      limits,
      races,
      reset = false,
      { places = [], ranging = false, pair = null, height = 1080, t = Infinity } = {},
    ) {
      if (reset) for (const v of views) v.level = v.shadow = null
      viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      frustum.setFromProjectionMatrix(viewProjection)
      views.forEach((v, i) => {
        const r = (v.race = races[i])
        const { root } = v.view
        // A replay pair is framed from outside both riders. Keep the named rival
        // visible even at contact, using one of the existing posed slots.
        const paired = pair === v.rider.id
        v.distance = v.rank = Infinity
        v.post.visible = !!r && Math.abs(r.d - viewer.d) <= HIDE_BEYOND && (paired || !onViewer(r, viewer))
        if (!v.post.visible) return
        place(root, r, false)
        v.post.position.copy(root.position)
        const full = v.level === 0
        sphere.set(root.position, REACH + (full ? EDGE : 0))
        if (!frustum.intersectsSphere(sphere)) return
        v.distance = root.position.distanceTo(camera.position)
        // A far state says only where the rider is.
        if (r.far) return
        const settling = v.level !== null && t >= v.since && t - v.since < SETTLE
        if (paired && v.distance <= POSED_WITHIN) v.rank = -Infinity
        else if (full) v.rank = settling ? -1 / v.distance : v.distance - hold(v.distance)
        else if (!settling) v.rank = v.distance
      })
      const near = new Set(
        views
          .filter((v) => v.rank <= POSED_WITHIN)
          .sort((a, b) => a.rank - b.rank)
          .slice(0, limits.posed),
      )
      for (const v of views) {
        const { root, show, meshes, pose } = v.view
        root.visible = v.distance < Infinity
        if (!root.visible) {
          v.level = null
          continue
        }
        const full = near.has(v)
        const seen = v.distance * (v.level === 2 ? LEVEL_HOLD : 1)
        if (v.level === null) v.since = -Infinity
        else if (full !== (v.level === 0)) v.since = t
        v.level = full ? 0 : Math.max(1, detailAt(seen, camera.fov, height, true))
        show(v.level)
        const r = v.race
        const slopeUp = place(root, r, true)
        v.frame = pose(r, poseClock(r), slopeUp)
        const shadow = limits.shadows && v.distance <= SHADOW_WITHIN + (v.shadow ? HOLD / 2 : 0)
        if (shadow !== v.shadow) for (const m of meshes(0)) m.castShadow = shadow
        v.shadow = shadow
      }
      tags.update(camera, races, places, ranging)
    },
    // The rivals drawn this frame, as riders for the spray and tracks (#167). bump: the live
    // heat's last bump on the rider; playback has none.
    effects(replay) {
      return views
        .filter((v) => v.level !== null)
        .map((v) => ({
          key: v.rider.id,
          player: false,
          race: v.race,
          pose: v.frame,
          root: v.view.root,
          sides: v.view.sides,
          distance: v.distance,
          bump: replay ? null : v.rider.bumped,
        }))
    },
    dispose() {
      tags.dispose()
      for (const { view, post } of views) {
        view.root.removeFromParent()
        post.removeFromParent()
        // Geometry and textures belong to the player's rig; only the materials and the bones'
        // texture are this module's.
        for (const m of view.materials) m.dispose()
        view.skeleton.dispose()
      }
    },
  }
}
