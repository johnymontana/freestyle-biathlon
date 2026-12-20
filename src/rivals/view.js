import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { impostor } from '../impostor.js'
import { heldDetail, levels, poseClock, seenDistance, skier } from '../rider.js'
import { onViewer, rivalMarkers } from './markers.js'

// AI riders drawn as skiers (#54) at a level of detail (#172). Each rival is one clone of the
// player's rig holding every level of the skier on one skeleton, so its bone matrices are
// computed once a frame whichever level shows. Geometry and textures are shared with the rig;
// the jacket takes the rider's colour through a tint, until the palette mask in #164. Past
// the last switch a rider is a card from the impostor atlas (src/impostor.js).
//
// The profile's riders budget (src/graphics.js) caps how many rivals are full skiers and how
// many cast real shadows and stand on the terrain mesh. Riders past the shadow cap stand on a
// blob instead, and riders past the contact cap on the snow surface function.
export const DRAWN_WITHIN = 400
export const SHADOW_WITHIN = 40
// The shortest time between two changes of a rider's level, so a rider near a switch does not
// flicker. A cut or seek starts afresh.
export const HOLD_SECONDS = 0.5
// The impostor's level; without an atlas the farthest riders keep the lowest mesh level.
const IMPOSTOR = levels.length
// A sphere around a skier's root, in metres, for the frustum test.
const REACH = 2.4
// Metres of slack before a rider gives up a capped full skier or shadow to a nearer one.
const HOLD = 12
// The luminance of the jacket's base pigment in linear light, (0.40, 0.045, 0.013).
const JACKET = 0.148
// The direction of that pigment's colour away from grey.
const hue = (() => {
  const c = new T.Vector3(0.4, 0.045, 0.013)
  const grey = (c.x + c.y + c.z) / 3
  const d = c.subScalar(grey).normalize()
  return `vec3(${d.x.toFixed(4)}, ${d.y.toFixed(4)}, ${d.z.toFixed(4)})`
})()

const sphere = new T.Sphere()
const frustum = new T.Frustum()
const viewProjection = new T.Matrix4()

// Repaints the saturated jacket shell in the livery colour, keeping its shading and pigment
// variation. Low-saturation trim and reflective strips keep their own colour.
function livery(source, colour) {
  const mat = source.clone()
  const tint = { value: new T.Color(colour) }
  const base = source.onBeforeCompile
  // The lower levels' material has its own program, apart from the jacket's.
  const key = 'skier-livery-' + source.name
  mat.customProgramCacheKey = () => key
  if (source.name !== 'Shell') mat.defines = { ...mat.defines, JACKET_HUE: hue }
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
          #ifdef JACKET_HUE
          // One material colours a whole lower level: tint only the jacket's hue, not the
          // trousers, skis or poles, until the palette mask in #164.
          vec3 hue = c - (c.r + c.g + c.b) / 3.;
          chroma *= smoothstep(.85, .95, dot(normalize(hue + 1e-6), JACKET_HUE));
          #endif
          float shade = dot(c, vec3(.299, .587, .114)) / ${JACKET.toFixed(3)};
          diffuseColor.rgb = mix(c, livery * clamp(shade, .55, 1.3), chroma);
        }
        `,
      )
  }
  return mat
}

// The levels' materials that take the livery: the full skier's jacket and the lower levels'
// single material, whose vertex colours carry the jacket.
const tinted = (m) => m.material.name === 'Shell' || levels.includes(m.name)

// Level 1's buffers under an empty draw range, one per source geometry for the whole page, so
// none piles up between heats. This module never disposes it; World.dispose releases it with
// level 1's geometry, and three uploads the shared buffers again on their next use. Outside the
// shadow pass it still costs one empty draw a frame, against the ten shadow draws it saves.
const shadowGeometries = new WeakMap()
function shadowGeometry(source) {
  let geometry = shadowGeometries.get(source)
  if (geometry) return geometry
  geometry = new T.BufferGeometry()
  geometry.setIndex(source.index)
  for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute)
  geometry.setDrawRange(0, 0)
  shadowGeometries.set(source, geometry)
  return geometry
}

// One rider's skier with every level: a rig clone posed by the shared skier() code.
function rivalSkier(sky, source, colour) {
  const scene = clone(source)
  let skeleton = null
  scene.traverse((m) => {
    if (!m.isSkinnedMesh) return
    if (skeleton) m.bind(skeleton, m.bindMatrix)
    else skeleton = m.skeleton
  })
  const view = skier(sky, scene, null)
  const meshes = []
  const byLevel = levels.map(() => [])
  const liveries = new Map()
  scene.traverse((m) => {
    if (!m.isSkinnedMesh) return
    meshes.push(m)
    byLevel[Math.max(0, levels.indexOf(m.name))].push(m)
    if (!tinted(m)) return
    if (!liveries.has(m.material)) liveries.set(m.material, livery(m.material, colour))
    m.material = liveries.get(m.material)
  })
  // A full skier casts its shadow from level 1 (#172): a quarter of the triangles of its eleven
  // meshes in the shadow pass, for a shadow that differs from the full skier's by less than a
  // shadow texel and matches level 1's exactly, so it cannot change when the rider switches.
  // three tests a shadow caster's layers against the camera's, so a layer cannot keep the copy
  // out of the colour pass: its draw range is empty except in the shadow pass instead.
  const [lower] = byLevel[1]
  const proxy = lower.clone()
  proxy.name = 'Shadow'
  proxy.geometry = shadowGeometry(lower.geometry)
  proxy.onBeforeShadow = () => proxy.geometry.setDrawRange(0, Infinity)
  proxy.onAfterShadow = () => proxy.geometry.setDrawRange(0, 0)
  proxy.bind(skeleton, lower.bindMatrix)
  proxy.castShadow = true
  proxy.receiveShadow = false
  proxy.visible = false
  lower.parent.add(proxy)
  return { ...view, meshes, byLevel, proxy, skeleton, liveries: [...liveries.values()] }
}

// A soft disc under a rider without a real shadow, shared by every rider.
function blobParts() {
  const size = 32
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2)
      data[(y * size + x) * 4 + 3] = 255 * (1 - T.MathUtils.smoothstep(r, 0.35, 1))
    }
  const map = new T.DataTexture(data, size, size)
  map.needsUpdate = true
  const material = new T.MeshBasicMaterial({
    color: 0x1b2a3c,
    alphaMap: map,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  })
  // Long along the skis, which run down -z.
  const geometry = new T.PlaneGeometry(0.9, 1.9).rotateX(-Math.PI / 2)
  return { geometry, material, map }
}

// sky: the reflection map skier() takes. source: a rest-pose skier scene, never posed, as
// cloned before the player's rig is built. place(root, race, orient, mesh) positions a root on
// the snow, on the terrain mesh with mesh, and with orient tilts it and returns the slope-up
// vector for the pose, or null. atlas: the impostor atlas
// from impostorAtlas, or null to draw far riders with the lowest mesh level.
export function rivalViews(parent, sky, source, riders, place, atlas = null) {
  const markers = rivalMarkers(parent, riders, (g, r) => place(g, r, false))
  const blob = blobParts()
  const views = riders.map((rider) => {
    const view = rivalSkier(sky, source, rider.persona.colour)
    const card = atlas ? impostor(atlas, rider.persona.colour) : null
    const shadow = new T.Mesh(blob.geometry, blob.material)
    shadow.position.y = 0.02
    shadow.renderOrder = -1
    // Placed as one: the skier, the card and the blob share the rider's spot on the snow.
    const root = new T.Group()
    root.name = 'Rival ' + rider.id
    root.visible = false
    root.add(view.root, shadow)
    if (card) root.add(card.root)
    for (const m of view.meshes) m.visible = m.castShadow = false
    view.root.visible = false
    if (card) card.root.visible = false
    parent.add(root)
    return {
      rider,
      race: null,
      root,
      view,
      card,
      blob: shadow,
      // The level drawn, from 0 for the full skier to IMPOSTOR, or null; the last level drawn;
      // the level to draw this frame; and when the rider last changed level or came into view.
      level: null,
      last: null,
      want: null,
      since: -Infinity,
      distance: Infinity,
      seen: Infinity,
      shadow: false,
      mesh: false,
    }
  })
  const byRider = new Map(views.map((v) => [v.rider, v]))
  // The nearest riders first, a rider holding a capped choice counting HOLD metres nearer.
  const nearest = (held) => (a, b) => a.distance - (held(a) ? HOLD : 0) - (b.distance - (held(b) ? HOLD : 0))

  function show(v, level) {
    const { view, card } = v
    if (level === v.level) return
    const skierLevel = (l) => (l === null || l === IMPOSTOR ? null : l)
    const from = skierLevel(v.level),
      to = skierLevel(level)
    if (from !== to) {
      if (from !== null) for (const m of view.byLevel[from]) m.visible = false
      if (to !== null) for (const m of view.byLevel[to]) m.visible = true
      view.root.visible = to !== null
    }
    if (card) card.root.visible = level === IMPOSTOR
    v.level = level
    if (level !== null) v.last = level
  }

  return {
    views,
    markers,
    // The riders' live races, in rider order: what update draws outside replay.
    live: riders.map((r) => r.race),
    // camera: the camera of this frame. budget: the profile's riders. races: a state per rider,
    // live or from the tape (#56), where a missing state hides the rider and a far one is only
    // a marker. reset: a cut or seek, after which levels and shadows are chosen afresh, so a
    // moment looks the same however it is reached. now: seconds, for the hold between
    // changes. height: the drawing buffer's height in pixels. phases: the frame's phase
    // timer, charged for placing and posing.
    update(viewer, camera, budget, races, { reset = false, now = 0, height = 1080, phases = null } = {}) {
      if (reset)
        for (const v of views) {
          show(v, null)
          v.last = null
          v.since = -Infinity
          for (const m of v.view.meshes) m.castShadow = false
          v.view.proxy.visible = v.shadow = false
        }
      viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      frustum.setFromProjectionMatrix(viewProjection)
      const drawn = []
      for (let i = 0; i < views.length; i++) {
        const v = views[i]
        const r = (v.race = races[i])
        v.want = null
        // A far state from the tape (#56) holds no pose: only a card can draw it.
        if (!r || (r.far && !atlas)) continue
        place(v.root, r, false)
        sphere.set(v.root.position, REACH)
        v.distance = v.root.position.distanceTo(camera.position)
        if (v.distance > DRAWN_WITHIN || !frustum.intersectsSphere(sphere) || onViewer(r, viewer)) continue
        v.seen = seenDistance(v.distance, camera.fov, height)
        // A rider off screen or hidden keeps its last level, so it returns as it left.
        v.want = r.far
          ? IMPOSTOR
          : Math.min(heldDetail(v.last, v.seen, budget.scale, !!r.air), atlas ? IMPOSTOR : IMPOSTOR - 1)
        drawn.push(v)
      }
      // Riders past the cap on full skiers take the first lower level.
      drawn
        .filter((v) => v.want === 0)
        .sort(nearest((v) => v.level === 0))
        .slice(budget.full)
        .forEach((v) => (v.want = 1))
      // A change waits until HOLD_SECONDS after the last change or the rider's return to view.
      // Hiding never waits, nor does a far state from the tape, which only a card can draw.
      // A card may stay on a rider for up to HOLD_SECONDS after a take-off.
      const next = new Map()
      for (const v of views) {
        const held = v.want !== null && v.level !== null && v.want !== v.level && now - v.since < HOLD_SECONDS
        next.set(v, held && !v.race?.far ? v.level : v.want)
      }
      // A held full skier still counts against the cap: a rider it would have given way to
      // keeps its level until there is room.
      const full = drawn.filter((v) => next.get(v) === 0)
      const promoted = full.filter((v) => v.level !== 0).sort((a, b) => a.distance - b.distance)
      const room = Math.max(0, budget.full - (full.length - promoted.length))
      for (const v of promoted.slice(room)) next.set(v, v.level ?? 1)
      for (const v of views) {
        const level = next.get(v)
        if (level !== v.level && level !== null) v.since = now
        show(v, level)
        v.root.visible = level !== null
      }
      // Real shadows for the nearest skiers in reach, up to the cap; the rest stand on a blob.
      const casting = new Set(
        drawn
          .filter((v) => v.level < IMPOSTOR && v.distance <= SHADOW_WITHIN + (v.shadow ? HOLD / 2 : 0))
          .sort(nearest((v) => v.shadow))
          .slice(0, budget.shadows),
      )
      // The nearest skiers on the snow stand on the terrain mesh, up to the cap.
      const contact = new Set(
        drawn
          .filter((v) => v.level < IMPOSTOR && !v.race.air)
          .sort(nearest((v) => v.mesh))
          .slice(0, budget.contact),
      )
      for (const v of drawn) {
        const r = v.race
        v.mesh = contact.has(v)
        const shadow = casting.has(v)
        // A full skier casts from its shadow-only level 1; a lower level casts from itself.
        const proxy = shadow && v.level === 0
        for (const m of v.view.meshes) m.castShadow = shadow && !proxy
        v.view.proxy.visible = proxy
        v.shadow = shadow
        // In the air the blob would sit on the rider; on the snow it lies under the skis, above
        // the powder the skis sink into. A card's root is not tilted to the snow, and a blob
        // that far out would not show, so a card stands on none.
        v.blob.visible = !shadow && !r.air && v.level < IMPOSTOR
        v.blob.position.y = 0.02 + (r.contact?.sink ?? 0)
        if (v.level === IMPOSTOR) {
          v.card.pose(r)
          continue
        }
        const slopeUp = place(v.root, r, true, v.mesh)
        phases?.lap('placement')
        v.view.pose(r, poseClock(r), slopeUp)
        phases?.lap('pose')
      }
      markers.update(viewer, races, (rider) => !byRider.get(rider).root.visible)
    },
    dispose() {
      markers.dispose()
      for (const v of views) {
        v.root.removeFromParent()
        // Geometry and textures belong to the player's rig; only the liveries and cards are
        // this module's, and the atlas belongs to the caller.
        for (const m of v.view.liveries) m.dispose()
        v.card?.root.traverse((m) => m.material?.dispose())
      }
      blob.geometry.dispose()
      blob.material.dispose()
      blob.map.dispose()
    },
  }
}
