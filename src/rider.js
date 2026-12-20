import * as T from 'three'
import { motion } from './motion.js'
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

function morph(scene, name, key) {
  const mesh = scene.getObjectByName(name)
  const i = mesh?.morphTargetDictionary?.[key]
  if (i === undefined) throw new Error('Missing skier shape ' + name + '.' + key)
  return (weight) => (mesh.morphTargetInfluences[i] = weight)
}

function limb(scene, parent, suffix, arm) {
  const upper = joint(scene, (arm ? 'Arm' : 'Thigh') + suffix, parent)
  const lower = joint(scene, (arm ? 'Forearm' : 'Shin') + suffix, upper)
  const hinge = joint(scene, (arm ? 'Elbow' : 'Knee') + suffix, upper)
  const end = joint(scene, (arm ? 'Grip' : 'Boot') + suffix, lower)
  const compress = morph(scene, (arm ? 'Sleeve' : 'Trouser') + suffix, 'Compress')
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

function equipment(scene, body, torso, pelvis, suffix) {
  const arm = limb(scene, torso, suffix, true)
  const leg = limb(scene, pelvis, suffix, false)
  const cuff = joint(scene, 'Cuff' + suffix, leg.end)
  const edge = morph(scene, 'Ski' + suffix, 'Edge')
  const flex = morph(scene, 'Ski' + suffix, 'Flex')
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

// The clock a pose plays to: three seconds into the countdown at Go, then the race's own.
export const poseClock = (r) => r.elapsed + (r.phase === 'count' ? 3 - r.count : 3)

const patched = new WeakSet()

// A fresh GLB scene belongs to each World.load. The live run and replay
// share it, with no animation clock or mutable state outside the supplied pose.
export function skier(sky, scene) {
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
  scene.traverse((obj) => {
    if (!obj.isSkinnedMesh) return
    obj.castShadow = obj.receiveShadow = true
    // Bind-pose bounds do not contain crouches and grabs.
    obj.frustumCulled = false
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
  const crouch = morph(scene, 'Anorak', 'Crouch')
  const turn = morph(scene, 'Anorak', 'Turn')
  const spine = v()
  const rotation = q()
  const sides = ['L', 'R'].map((side) => equipment(scene, body, torso, pelvis, side))
  // The range poses (#166) take the rifle off the back only when the rig has a Rifle bone to move.
  // Today's skier.glb carries it on the pack, so the range keeps the skiing pose until it does.
  const rig = { rifle: !!scene.getObjectByName('Rifle')?.isBone }
  function pose(r, t, slopeUp) {
    const frame = motion(r, t, slopeUp, rig)
    pivot.quaternion.copy(frame.pivot)
    pivot.position.y = 0.89 - frame.sink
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
  return { root, pose, sides, rig }
}
