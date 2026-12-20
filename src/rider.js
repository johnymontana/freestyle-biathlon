import * as T from 'three'
import { motion, motionFrame } from './motion.js'
import { clothing, hardware, goggles } from './tailoring.js'

const up = new T.Vector3(0, 1, 0)
const down = new T.Vector3(0, -1, 0)
const q = () => new T.Quaternion()
const v = () => new T.Vector3()

// The solver works in the skier's frame, before the trick pivot. Blender
// exports parent-relative bones, each with its own rest roll. Store both
// frames at load time and pose parents first, without reading last frame.
function joint(scene, name, parent) {
  const bone = scene.getObjectByName(name)
  if (!bone?.isBone || (parent && bone.parent !== parent.bone)) throw new Error('Invalid skier bone ' + name)
  const bind = bone.getWorldQuaternion(q())
  const world = bind.clone()
  return {
    bone,
    world,
    rest: bone.getWorldPosition(v()),
    turn(delta) {
      world.multiplyQuaternions(delta, bind)
      if (parent) bone.quaternion.copy(parent.world).invert().multiply(world)
      else bone.quaternion.copy(world)
    },
  }
}

// The lower levels carry no cloth shapes: there a shape is a no-op.
function morph(scene, name, key, shapes) {
  if (!shapes) return () => {}
  const mesh = scene.getObjectByName(name)
  const i = mesh?.morphTargetDictionary?.[key]
  if (i === undefined) throw new Error('Missing skier shape ' + name + '.' + key)
  return (weight) => (mesh.morphTargetInfluences[i] = weight)
}

function limb(scene, parent, suffix, arm, shapes) {
  const upper = joint(scene, (arm ? 'Arm' : 'Thigh') + suffix, parent)
  const lower = joint(scene, (arm ? 'Forearm' : 'Shin') + suffix, upper)
  const hinge = joint(scene, (arm ? 'Elbow' : 'Knee') + suffix, upper)
  const end = joint(scene, (arm ? 'Grip' : 'Boot') + suffix, lower)
  const compress = morph(scene, (arm ? 'Sleeve' : 'Trouser') + suffix, 'Compress', shapes)
  const unbend = q().setFromUnitVectors(v().subVectors(lower.rest, upper.rest).normalize(), down)
  const basis = new T.Matrix4()
  const a = v(),
    b = v(),
    across = v(),
    back = v()
  const first = q(),
    second = q(),
    halfway = q()
  function rotation(out, axis) {
    back.crossVectors(across, axis)
    return out.setFromRotationMatrix(basis.makeBasis(across, axis, back)).multiply(unbend)
  }
  function bend(start, middle, finish, tip) {
    a.subVectors(start, middle).normalize()
    b.subVectors(middle, finish).normalize()
    // The IK solver keeps a small bend even at full extension.
    across.crossVectors(a, b).normalize()
    if (!arm) across.negate()
    upper.turn(rotation(first, a))
    lower.turn(rotation(second, b))
    hinge.turn(halfway.slerpQuaternions(first, second, 0.5))
    compress((1 - a.dot(b)) * 0.5)
    end.turn(tip)
  }
  return { end, bend }
}

function equipment(scene, body, torso, pelvis, suffix, shapes) {
  const arm = limb(scene, torso, suffix, true, shapes)
  const leg = limb(scene, pelvis, suffix, false, shapes)
  const cuff = joint(scene, 'Cuff' + suffix, leg.end)
  const edge = morph(scene, 'Ski' + suffix, 'Edge', shapes)
  const flex = morph(scene, 'Ski' + suffix, 'Flex', shapes)
  // The snow spray and contact patches track the binding.
  const foot = new T.Group()
  body.add(foot)
  // Blender's bone Y axis runs from the glove toward the pole basket.
  const gripRestInverse = q().setFromUnitVectors(up.clone().applyQuaternion(arm.end.world), down)
  const grip = q(),
    shin = v(),
    lean = q(),
    turn = q()
  function pose(p, frame) {
    foot.position.copy(p.ski)
    foot.quaternion.copy(p.tip)
    arm.bend(p.shoulder, p.elbow, p.palm, grip.multiplyQuaternions(p.grip, gripRestInverse))
    leg.bend(p.hip, p.knee, p.ankle, p.tip)
    shin.subVectors(p.knee, p.ankle).normalize().applyQuaternion(turn.copy(p.tip).invert())
    lean.setFromUnitVectors(up, shin)
    cuff.turn(turn.identity().rotateTowards(lean, 0.61).premultiply(p.tip))
    const weight = p.load * frame.pressure
    edge(frame.carve * (0.33 + weight))
    flex(frame.flightWeight * 0.48 + weight * (frame.kneeFlex - 0.14) + 0.64 * p.load * (frame.pressure - 1))
  }
  return { foot, pose }
}

// Metres from the pivot that bounds every pose. The pole baskets reach 1.82 m in a grab.
export const reach = 2.1

// The GLB holds the full skier, eleven meshes with cloth shapes, and lower levels for
// distant riders, each one skinned mesh on the same skeleton.
export const levels = [null, 'Level1', 'Level2']

// Distances in metres, seen at 1080p through a 60° view, from which level 1, level 2 and the
// impostor (src/impostor.js) take over. Levels 1 and 2 keep 99% of the outline within 2 px of
// the full skier's; scripts/skier-outline.mjs --check holds them to it. The impostor's
// distance is provisional: drawn at 1×, 95% of its outline is within 2.25 px from 160 m, but
// the 99th percentile is 3-4 px on a rider 8-12 px tall.
export const switchDistances = [24, 72, 160]
const reference = 1080 / Math.tan(T.MathUtils.degToRad(30))

// Metres at which a rider `distance` metres away would look the same size at 1080p through a 60°
// view, for a camera with vertical `fov` in degrees over a drawing buffer `height` pixels tall,
// device pixel ratio included.
export const seenDistance = (distance, fov, height) =>
  (distance * reference * Math.tan(T.MathUtils.degToRad(fov / 2))) / height

// The level for a seen distance, with the switch distances scaled by `scale`.
function levelAt(seen, scale) {
  let detail = 0
  while (detail < switchDistances.length && seen >= switchDistances[detail] * scale) detail++
  return detail
}

// The detail for a rider `distance` metres from the camera: 0 to 2 for the levels, 3 for the
// impostor. A rider in the air never takes the impostor, which holds no flight pose.
export function detailAt(distance, fov, height, airborne = false) {
  const detail = levelAt(seenDistance(distance, fov, height), 1)
  return airborne ? Math.min(detail, 2) : detail
}

// A rider leaves its level only once its seen distance is this fraction past a switch (#172).
export const switchBand = 0.1

// The detail for a rider last drawn at `held` (null for none) at seen distance `seen`, with the
// profile's switch distances scaled by `scale`.
export function heldDetail(held, seen, scale = 1, airborne = false) {
  const detail =
    held == null
      ? levelAt(seen, scale)
      : T.MathUtils.clamp(
          held,
          levelAt(seen / (1 + switchBand), scale),
          levelAt(seen * (1 + switchBand), scale),
        )
  return airborne ? Math.min(detail, 2) : detail
}

// Keeps one level's meshes and drops the rest, before anything is bound or uploaded. A null
// level keeps them all, for a rival that switches between them (#172).
function keepLevel(scene, level) {
  if (level === null) return
  const own = levels[level]
  const drop = []
  scene.traverse((obj) => {
    if (!obj.isSkinnedMesh) return
    const named = levels.includes(obj.name)
    if (own ? obj.name !== own : named) drop.push(obj)
  })
  for (const obj of drop) obj.removeFromParent()
  if (own && !scene.getObjectByName(own)) throw new Error('Missing skier level ' + own)
}

// The clock a pose plays to: three seconds into the countdown at Go, then the race's own.
export const poseClock = (r) => r.elapsed + (r.phase === 'count' ? 3 - r.count : 3)

const patched = new WeakSet()

// A fresh GLB scene belongs to each World.load. The live run and replay
// share it, with no animation clock or mutable state outside the supplied pose.
export function skier(sky, scene, level = 0) {
  keepLevel(scene, level)
  const shapes = !level
  const root = new T.Group(),
    pivot = new T.Group(),
    body = new T.Group()
  root.name = 'Freestyle skier'
  pivot.position.y = 0.89
  body.position.y = -pivot.position.y
  root.add(pivot)
  pivot.add(body)
  body.add(scene)
  root.updateMatrixWorld(true)
  // Bind-pose bounds do not contain crouches, grabs or flips. Every pose stays inside
  // one sphere about the pivot, which moves and turns with each mesh.
  const centre = new T.Vector3().setFromMatrixPosition(pivot.matrixWorld)
  scene.traverse((obj) => {
    if (!obj.isSkinnedMesh) return
    obj.castShadow = obj.receiveShadow = true
    obj.boundingSphere = new T.Sphere(
      obj.worldToLocal(centre.clone()),
      reach / obj.matrixWorld.getMaxScaleOnAxis(),
    )
    const mat = obj.material
    // Rival rigs (#54) clone this scene and share its materials: patch each one once.
    if (patched.has(mat)) return
    patched.add(mat)
    if (mat.name === 'Shell' || mat.name === 'Canvas') clothing(mat)
    if (mat.name === 'Hardware') hardware(mat, sky)
    if (mat.name === 'Visor') goggles(mat, sky)
  })
  const pelvis = joint(scene, 'Pelvis')
  const torso = joint(scene, 'Torso', pelvis)
  const head = joint(scene, 'Head', torso)
  const crouch = morph(scene, 'Anorak', 'Crouch', shapes)
  const turn = morph(scene, 'Anorak', 'Turn', shapes)
  const spine = v()
  const rotation = q()
  const sides = ['L', 'R'].map((side) => equipment(scene, body, torso, pelvis, side, shapes))
  // The pose is filled in place each frame; it holds until the next call.
  const filled = motionFrame()
  function pose(r, t, slopeUp) {
    const frame = motion(r, t, slopeUp, filled)
    pivot.quaternion.copy(frame.pivot)
    pelvis.bone.position.copy(frame.hips)
    pelvis.turn(frame.pelvis)
    torso.turn(frame.torso)
    head.turn(rotation.multiplyQuaternions(frame.torso, frame.head))
    // The torso and pelvis share the same centre. Relative pitch folds
    // the jacket independently of the slope, camera and full-body tricks.
    spine.copy(up).applyQuaternion(frame.torso).applyQuaternion(rotation.copy(frame.pelvis).invert())
    crouch(T.MathUtils.smoothstep(Math.atan2(-spine.z, spine.y), 0.14, 0.88))
    turn(frame.carve)
    for (let i = 0; i < sides.length; i++) sides[i].pose(frame.limbs[i], frame)
    return frame
  }
  return { root, pose, sides }
}
