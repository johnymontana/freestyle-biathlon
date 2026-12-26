import * as T from 'three'
import { motion, motionFrame } from './motion.js'
import { clothing, hardware, goggles, plain } from './tailoring.js'
import { PLAIN, carriedAt, wardrobe, wear } from './outfit.js'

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

// The rifle (#166), in its own frame from scripts/skier.py: the butt at the origin, the barrel
// along +Y and its top, the sights and cheek comb, towards −X. The rest pose turns it across the
// back by TURN about Z. The right palm closes on the pistol grip and the left under the fore-end
// (palms, as src/motion.js's AIM places them); head is the Rifle bone's head, on the barrel.
const RIFLE = {
  turn: -0.525,
  palms: [new T.Vector3(0.04, 0.234, 0), new T.Vector3(0.07, 0.4, 0)],
  head: new T.Vector3(-0.026, 0.234, 0),
}
// Halfway off the back the rifle stands up beside the right of the head, so it never sweeps
// across the face or behind the head on its way to the shoulder. In the torso's frame: its grip
// this far from where it is aimed, the barrel's direction and the direction its top faces.
const SWING = { offset: [0.2, 0.1, 0.12], barrel: [0.35, 0.9, -0.25], top: [-0.4, 0, 1] }

// The unit along a's way to b, t of the way along the arc between them.
function arc(out, a, b, t) {
  const angle = a.angleTo(b)
  if (angle < 1e-4) return out.lerpVectors(a, b, t).normalize()
  const s = Math.sin(angle)
  return out
    .copy(a)
    .multiplyScalar(Math.sin((1 - t) * angle) / s)
    .addScaledVector(b, Math.sin(t * angle) / s)
    .normalize()
}

// Moves the Rifle bone from the back into the hands as act.sling rises at a range, and back.
// Null when the model has no Rifle bone on its torso.
function carrier(scene, body, torso) {
  const bone = scene.getObjectByName('Rifle')
  if (!bone?.isBone || bone.parent !== torso.bone) return null
  const bind = bone.quaternion.clone()
  // The rifle's turn in the skier's frame is the bone's turn there times fromBone, which at
  // rest gives the rifle's rest turn; toBone undoes it.
  const rest = q().setFromAxisAngle(new T.Vector3(0, 0, 1), RIFLE.turn)
  const fromBone = bone.getWorldQuaternion(q()).invert().multiply(rest)
  const toBone = fromBone.clone().invert()
  // A unit along the line from palm to palm, and the top of the rifle square to it.
  const along = v().subVectors(RIFLE.palms[1], RIFLE.palms[0]).normalize()
  const top = new T.Vector3(-1, 0, 0).addScaledVector(along, along.x).normalize()
  const own = new T.Matrix4().makeBasis(along, top, v().crossVectors(along, top))
  const ownInverse = own.clone().invert()
  const grip = v().subVectors(RIFLE.head, RIFLE.palms[0])
  const barrel = new T.Vector3(0, 1, 0),
    sights = new T.Vector3(-1, 0, 0),
    one = new T.Vector3(1, 1, 1)
  const toBody = new T.Matrix4(),
    frame = new T.Matrix4(),
    held = new T.Matrix4(),
    carried = new T.Matrix4()
  // Three keys, each the bone's head, the barrel and the top of the rifle in the skier's frame.
  const keys = [0, 1, 2].map(() => ({ at: v(), barrel: v(), top: v() }))
  const e = v(),
    u = v(),
    side = v(),
    scale = v(),
    turn = q(),
    raised = v()
  function key(k, at, rifle) {
    k.at.copy(at)
    k.barrel.copy(barrel).applyQuaternion(rifle)
    k.top.copy(sights).applyQuaternion(rifle)
  }
  function pose(f) {
    const w = f.act.sling
    if (!w) {
      bone.position.copy(carriedAt(bone))
      bone.quaternion.copy(bind)
      return
    }
    const [back, middle, aimed] = keys
    // On the back, as worn, with the torso where this frame's pose left it.
    torso.bone.updateWorldMatrix(true, false)
    toBody.copy(body.matrixWorld).invert().multiply(torso.bone.matrixWorld)
    carried.compose(carriedAt(bone), bind, one).premultiply(toBody)
    carried.decompose(e, turn, scale)
    key(back, e, turn.multiply(fromBone))
    // In the hands: the line from the right palm to the left, the top towards the torso's up.
    const [left, right] = f.limbs
    e.subVectors(left.palm, right.palm).normalize()
    u.set(0, 1, 0).applyQuaternion(f.torso).addScaledVector(e, -e.dot(u)).normalize()
    frame.makeBasis(e, u, side.crossVectors(e, u)).multiply(ownInverse)
    turn.setFromRotationMatrix(frame)
    key(aimed, side.copy(grip).applyQuaternion(turn).add(right.palm), turn)
    // Beside the head, standing up.
    middle.barrel.fromArray(SWING.barrel).normalize().applyQuaternion(f.torso)
    raised.fromArray(SWING.top).applyQuaternion(f.torso)
    middle.top.copy(raised).addScaledVector(middle.barrel, -raised.dot(middle.barrel)).normalize()
    middle.at.fromArray(SWING.offset).applyQuaternion(f.torso).add(aimed.at)
    // Each half runs from one key to the next.
    const [a, b] = w < 0.5 ? [back, middle] : [middle, aimed]
    const t = w < 0.5 ? 2 * w : 2 * w - 1
    arc(e, a.barrel, b.barrel, t)
    arc(u, a.top, b.top, t).addScaledVector(e, -e.dot(u)).normalize()
    // The rifle's +Y along the barrel and its −X to the top.
    frame.makeBasis(u.negate(), e, side.crossVectors(u, e))
    turn.setFromRotationMatrix(frame).multiply(toBone)
    held.compose(scale.lerpVectors(a.at, b.at, t), turn, one)
    held.premultiply(toBody.invert()).decompose(bone.position, bone.quaternion, scale)
  }
  return { pose }
}

// Metres from the pivot that bounds every pose. The pole baskets reach 1.82 m in a grab.
export const reach = 2.1

// The GLB holds the full skier, eleven meshes with cloth shapes, and lower levels for distant
// riders and the rivals past a profile's limit, each one skinned mesh on the same skeleton.
export const levels = [null, 'Level1', 'Level2']

// Distances in metres, seen at 1080p through a 60° view, from which level 1, level 2 and the
// impostor (src/impostor.js) take over. Levels 1 and 2 keep 99% of the outline within 2 px of
// the full skier's; scripts/skier-outline.mjs --check holds them to it. The impostor's
// distance is provisional: drawn at 1×, 95% of its outline is within 2.25 px from 160 m, but
// the 99th percentile is 3-4 px on a rider 8-12 px tall.
export const switchDistances = [24, 72, 160]
const reference = 1080 / Math.tan(T.MathUtils.degToRad(30))

// The detail for a rider `distance` metres from a camera with vertical `fov` in degrees over
// a drawing buffer `height` pixels tall, device pixel ratio included: 0 to 2 for the levels,
// 3 for the impostor. A rider in the air never takes the impostor, which holds no flight pose.
export function detailAt(distance, fov, height, airborne = false) {
  const seen = (distance * reference * Math.tan(T.MathUtils.degToRad(fov / 2))) / height
  let detail = 0
  while (detail < switchDistances.length && seen >= switchDistances[detail]) detail++
  return airborne ? Math.min(detail, 2) : detail
}

// Keeps the meshes of these levels and drops the rest, before anything is bound or uploaded.
// Returns the kept meshes by level.
function keepLevels(scene, keep) {
  const kept = new Map(keep.map((level) => [level, []]))
  const drop = []
  scene.traverse((obj) => {
    if (!obj.isSkinnedMesh) return
    const own = kept.get(Math.max(0, levels.indexOf(obj.name)))
    if (own) own.push(obj)
    else drop.push(obj)
  })
  for (const obj of drop) obj.removeFromParent()
  for (const [level, meshes] of kept)
    if (!meshes.length) throw new Error('Missing skier level ' + (levels[level] ?? 0))
  return kept
}

// The clock a pose plays to: three seconds into the countdown at Go, then the race's own.
export const poseClock = (r) => r.elapsed + (r.phase === 'count' ? 3 - r.count : 3)

const patched = new WeakSet()

// A fresh GLB scene belongs to each World.load. The live run and replay
// share it, with no animation clock or mutable state outside the supplied pose. level: the one
// level to build, or a list of them on the one skeleton, of which show(level) draws one and
// meshes(level) gives the parts. look: the rider's outline (#165), a persona's silhouette; the
// player's is the model's own.
export function skier(sky, scene, level = 0, look = PLAIN) {
  wardrobe(scene)
  const kept = keepLevels(scene, [level].flat())
  const shapes = kept.has(0)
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
    // Each rider brings its own material clones (#164); patch each material once.
    if (patched.has(mat)) return
    patched.add(mat)
    if (mat.name === 'Shell' || mat.name === 'Canvas') clothing(mat)
    if (mat.name === 'Hardware') hardware(mat, sky)
    if (mat.name === 'Visor') goggles(mat, sky)
    // The webbing and the lower levels' one material carry livery slots too (#164).
    if (mat.name === 'Trim' || mat.name === 'Rider') plain(mat)
  })
  wear(scene, look)
  const pelvis = joint(scene, 'Pelvis')
  const torso = joint(scene, 'Torso', pelvis)
  const head = joint(scene, 'Head', torso)
  const crouch = morph(scene, 'Anorak', 'Crouch', shapes)
  const turn = morph(scene, 'Anorak', 'Turn', shapes)
  const spine = v()
  const rotation = q()
  const sides = ['L', 'R'].map((side) => equipment(scene, body, torso, pelvis, side, shapes))
  // The range poses (#166) take the rifle off the back, on its own Rifle bone, into the hands.
  const rifle = carrier(scene, body, torso)
  const rig = { rifle: !!rifle }
  // The pose is filled in place each frame; it holds until the next call.
  const filled = motionFrame()
  const pose = (r, t, slopeUp) => set(motion(r, t, slopeUp, filled, rig))
  // Puts the bones in a frame from motion(), or from still() for a rider at rest (#352).
  function set(frame) {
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
    rifle?.pose(frame)
    return frame
  }
  const meshes = (level) => kept.get(level)
  function show(level) {
    for (const [own, parts] of kept) for (const m of parts) m.visible = own === level
  }
  show([level].flat()[0])
  return { root, pose, set, sides, rig, meshes, show }
}
