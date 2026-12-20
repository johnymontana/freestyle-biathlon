import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { poseClock, skier } from '../rider.js'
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
// Metres of slack before a rider changes level of detail or shadow, so riders near a limit do
// not flicker between a skier and a capsule.
const HOLD = 12
// The luminance of the jacket's base pigment in linear light, (0.40, 0.045, 0.013).
const JACKET = 0.148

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
          // The jacket pigment's own shading, relative to its base colour, carried onto the
          // livery at the livery's own brightness, so riders stay apart by hue and value.
          vec3 c = diffuseColor.rgb;
          float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
          float chroma = smoothstep(.12, .3, (hi - lo) / max(hi, 1e-3));
          float shade = dot(c, vec3(.299, .587, .114)) / ${JACKET.toFixed(3)};
          diffuseColor.rgb = mix(c, livery * clamp(shade, .55, 1.3), chroma);
        }
        `,
      )
  }
  return mat
}

// Repaints a skier's jacket shells in a livery colour, sharing one material per shell.
export function paintLivery(root, colour) {
  const jackets = new Map()
  root.traverse((m) => {
    if (!m.isSkinnedMesh || m.material.name !== 'Shell') return
    if (!jackets.has(m.material)) jackets.set(m.material, livery(m.material, colour))
    m.material = jackets.get(m.material)
  })
}

// One rider's skier: a rig clone posed by the shared skier() code.
function rivalSkier(sky, source, colour) {
  const scene = clone(source)
  let skeleton = null
  scene.traverse((m) => {
    if (!m.isSkinnedMesh) return
    if (skeleton) m.bind(skeleton, m.bindMatrix)
    else skeleton = m.skeleton
  })
  const view = skier(sky, scene)
  const meshes = []
  scene.traverse((m) => m.isSkinnedMesh && meshes.push(m))
  paintLivery(scene, colour)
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
    return { rider, race: null, view, frame: null, distance: Infinity, rank: Infinity, shadow: null }
  })
  const posed = new Set()
  const byRider = new Map(views.map((v) => [v.rider, v]))
  return {
    views,
    markers,
    // The riders' live races, in rider order: what update draws outside replay.
    live: riders.map((r) => r.race),
    // camera: the camera of this frame. limits: the profile's rivalLimits. races: a state per
    // rider, live or from the tape (#56), where a missing state hides the rider and a far one
    // is only a marker. reset: a cut or seek, after which the choice of skiers and shadows
    // starts afresh, so a moment looks the same however it is reached. places: each rider's
    // place for its name tag, in rider order, or none; ranging: the player is in the range
    // sight, which hides the tags (#184).
    update(viewer, camera, limits, races, reset = false, { places = [], ranging = false } = {}) {
      if (reset) {
        posed.clear()
        for (const v of views) v.shadow = null
      }
      viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      frustum.setFromProjectionMatrix(viewProjection)
      views.forEach((v, i) => {
        const r = (v.race = races[i])
        if (!r || r.far) {
          v.distance = v.rank = Infinity
          return
        }
        place(v.view.root, r, false)
        sphere.set(v.view.root.position, REACH)
        v.distance =
          frustum.intersectsSphere(sphere) && !onViewer(r, viewer)
            ? v.view.root.position.distanceTo(camera.position)
            : Infinity
        // A rider already drawn as a skier keeps it until another is clearly nearer.
        v.rank = v.distance - (posed.has(v) ? HOLD : 0)
      })
      const near = views
        .filter((v) => v.rank <= POSED_WITHIN)
        .sort((a, b) => a.rank - b.rank)
        .slice(0, limits.posed)
      posed.clear()
      for (const v of near) posed.add(v)
      for (const v of views) {
        const { root, meshes } = v.view
        root.visible = posed.has(v)
        if (!root.visible) continue
        const r = v.race
        const slopeUp = place(root, r, true)
        v.frame = v.view.pose(r, poseClock(r), slopeUp)
        const shadow = limits.shadows && v.distance <= SHADOW_WITHIN + (v.shadow ? HOLD / 2 : 0)
        if (shadow !== v.shadow) for (const m of meshes) m.castShadow = shadow
        v.shadow = shadow
      }
      markers.update(viewer, races, (rider) => !posed.has(byRider.get(rider)))
      markers.label(camera, races, places, ranging)
    },
    // The rivals drawn as skiers this frame, as riders for the spray and tracks (#167). bump: the
    // live heat's last bump on the rider; playback has none.
    effects(replay) {
      const out = []
      for (const v of posed)
        out.push({
          key: v.rider.id,
          player: false,
          race: v.race,
          pose: v.frame,
          root: v.view.root,
          sides: v.view.sides,
          distance: v.distance,
          bump: replay ? null : v.rider.bumped,
        })
      return out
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
