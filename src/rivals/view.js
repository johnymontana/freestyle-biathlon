import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { skier } from '../rider.js'
import { onViewer, rivalMarkers } from './markers.js'

// AI riders drawn as skiers (#54). Each rival is a clone of the player's rig: geometry and
// textures are shared, bones are its own, and every skinned mesh of one rider binds to a single
// skeleton so its bone matrices are computed once a frame. The jacket takes the rider's colour
// through a tint on a cloned Shell material, until the palette mask in #164.
//
// Level of detail until #171 brings lower-detail meshes and an impostor: the nearest
// limits.posed rivals within POSED_WITHIN of the camera are full skiers, every other rival in
// sight is the marker from #53. Rivals cast shadows only within SHADOW_WITHIN, and only where the
// profile allows it (#55).
export const POSED_WITHIN = 150
export const SHADOW_WITHIN = 40
// A sphere around a skier's root, in metres, for the frustum test.
const REACH = 2.4

const sphere = new T.Sphere()
const frustum = new T.Frustum()
const viewProjection = new T.Matrix4()

// Repaints the saturated jacket shell in the livery colour, keeping its shading and pigment
// variation. Low-saturation trim and reflective strips keep their own colour.
function livery(source, colour) {
  const mat = source.clone()
  const tint = { value: new T.Color(colour) }
  const base = source.onBeforeCompile
  mat.customProgramCacheKey = () => 'skier-textile-livery'
  mat.onBeforeCompile = (shader, renderer) => {
    base.call(mat, shader, renderer)
    shader.uniforms.livery = tint
    shader.fragmentShader =
      'uniform vec3 livery;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        {
          vec3 c = diffuseColor.rgb;
          float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
          float chroma = smoothstep(.12, .3, (hi - lo) / max(hi, 1e-3));
          float shade = dot(c, vec3(.299, .587, .114)) / max(dot(livery, vec3(.299, .587, .114)), .05);
          diffuseColor.rgb = mix(c, livery * clamp(shade, .25, 1.6), chroma);
        }
        `,
      )
  }
  return mat
}

// One rider's skier: a rig clone posed by the shared skier() code.
function rivalSkier(sky, source, colour) {
  const scene = clone(source)
  let skeleton = null
  const jackets = new Map()
  scene.traverse((m) => {
    if (!m.isSkinnedMesh) return
    if (skeleton) m.bind(skeleton, m.bindMatrix)
    else skeleton = m.skeleton
  })
  const view = skier(sky, scene)
  const meshes = []
  scene.traverse((m) => {
    if (!m.isSkinnedMesh) return
    meshes.push(m)
    if (m.material.name !== 'Shell') return
    if (!jackets.has(m.material)) jackets.set(m.material, livery(m.material, colour))
    m.material = jackets.get(m.material)
  })
  return { ...view, meshes, skeleton }
}

// sky: the reflection map skier() takes. source: a rest-pose skier scene, never posed, as
// cloned before the player's rig is built. place(root, race) positions and orients a root on
// the snow and returns the slope-up vector for the pose, or null.
export function rivalViews(parent, sky, source, riders, place) {
  const markers = rivalMarkers(parent, riders, (g, r) => place(g, r, false))
  const views = riders.map((rider) => {
    const view = rivalSkier(sky, source, rider.persona.colour)
    view.root.name = 'Rival ' + rider.id
    view.root.visible = false
    parent.add(view.root)
    return { rider, view, distance: Infinity }
  })
  const posed = new Set()
  const byRider = new Map(views.map((v) => [v.rider, v]))
  return {
    views,
    // camera: the camera of this frame. limits: the profile's rivalLimits. visible: false in
    // replay until #56 records rivals.
    update(viewer, camera, limits, visible = true) {
      viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      frustum.setFromProjectionMatrix(viewProjection)
      for (const v of views) {
        const r = v.rider.race
        place(v.view.root, r, false)
        sphere.set(v.view.root.position, REACH)
        v.distance =
          frustum.intersectsSphere(sphere) && !onViewer(r, viewer)
            ? v.view.root.position.distanceTo(camera.position)
            : Infinity
      }
      posed.clear()
      if (visible) {
        const near = views.filter((v) => v.distance <= POSED_WITHIN).sort((a, b) => a.distance - b.distance)
        for (const v of near.slice(0, limits.posed)) posed.add(v)
      }
      for (const v of views) {
        const { root, meshes } = v.view
        root.visible = posed.has(v)
        if (!root.visible) continue
        const r = v.rider.race
        const slopeUp = place(root, r, true)
        v.view.pose(r, r.elapsed + (r.phase === 'count' ? 3 - r.count : 3), slopeUp)
        const shadow = limits.shadows && v.distance <= SHADOW_WITHIN
        for (const m of meshes) m.castShadow = shadow
      }
      markers.update(viewer, visible, (rider) => !posed.has(byRider.get(rider)))
    },
    dispose() {
      markers.dispose()
      for (const { view } of views) {
        view.root.removeFromParent()
        // Geometry and textures belong to the player's rig; only the liveries are this module's.
        const own = new Set(view.meshes.map((m) => m.material).filter((m) => m.name === 'Shell'))
        for (const m of own) m.dispose()
      }
    },
  }
}
