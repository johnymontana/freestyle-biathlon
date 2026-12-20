import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { motion, motionFrame, bones, absorption, progress } from '../src/motion.js'
import { moves, flight, jumpLanding } from '../src/freestyle.js'
import { signatures } from '../src/economy.js'

const ski = { turn: 0, tuck: 0, landing: 0, speed: 27, v: 0 }
function near(a, b, epsilon = 1e-6) {
  assert.ok(Math.abs(a - b) < epsilon, `${a} expected to be near ${b}`)
}
function checkLengths(frame) {
  for (const limb of frame.limbs) {
    near(limb.hip.distanceTo(limb.knee), bones.thigh)
    near(limb.ankle.distanceTo(limb.knee), bones.shin)
    near(limb.shoulder.distanceTo(limb.elbow), bones.upper)
    near(limb.palm.distanceTo(limb.elbow), bones.fore)
    for (const q of [frame.pivot, frame.torso, frame.head, limb.tip, limb.grip]) near(q.length(), 1)
  }
}
test('carving loads the outside leg and holds both working edges against the snow', () => {
  for (const sign of [-1, 1]) {
    for (const tuck of [0, 1]) {
      for (let j = 0; j <= 25; j++) {
        const r = { ...ski, tuck, turn: (sign * j) / 25, v: (sign * 13 * j) / 25 }
        const frame = motion(r, j / 30)
        checkLengths(frame)
        for (const leg of frame.limbs) {
          const edge = new Vector3(0.055 * Math.sign(frame.carve), 0, 0).applyQuaternion(leg.tip).add(leg.ski)
          near(edge.y, 0)
          const pole = new Vector3(0, -1.32, 0).applyQuaternion(leg.grip).add(leg.palm)
          assert.ok(pole.y >= -0.001)
        }
        if (j === 25) {
          const out = frame.limbs.find((l) => l.s !== sign),
            inside = frame.limbs.find((l) => l.s === sign)
          assert.ok(out.load > 0.94 && inside.load < 0.06)
          assert.ok(out.hip.distanceTo(out.ankle) > inside.hip.distanceTo(inside.ankle))
          assert.ok(sign * frame.hips.x > 0.42)
        }
      }
    }
  }
})

// The range (#166): the rifle comes off the back, is aimed and fired, and goes back. Whatever
// the hands do, the poles hang clear of the snow and of the sleeves.
test('at the range the poles stay above the snow and off the sleeves', () => {
  const states = [
    ...Array.from({ length: 41 }, (_, j) => ({ phase: 'range', clock: 16 - j / 40, cooldown: 0 })),
    ...Array.from({ length: 24 }, (_, j) => ({ phase: 'range', clock: 12, cooldown: 0.23 - j / 100 })),
    ...Array.from({ length: 41 }, (_, j) => ({ phase: 'leaving', clock: 1 - j / 40 })),
  ]
  for (const state of states) {
    const frame = motion({ ...ski, speed: 0, elapsed: 30, ...state }, 1, null, undefined, { rifle: true })
    checkLengths(frame)
    for (const hand of frame.limbs) {
      const basket = new Vector3(0, -1.32, 0).applyQuaternion(hand.grip).add(hand.palm)
      assert.ok(basket.y >= -0.001, JSON.stringify(state))
      const shaft = new Vector3(0, -1, 0).applyQuaternion(hand.grip)
      const forearm = hand.elbow.clone().sub(hand.palm).normalize()
      assert.ok(shaft.angleTo(forearm) > Math.PI / 5, 'pole folds into the sleeve ' + JSON.stringify(state))
    }
  }
})

test('all eight tricks finish their rotation, retain limb lengths and meet the grab points', () => {
  for (const [type, move] of Object.entries(moves))
    for (const side of [-1, 1]) {
      const air = flight(30, { large: true }, true, 4.5, 180)
      const r = { ...ski, air }
      air.rot.push({ type, t: 0.7, end: 0.7 + move.duration, side })
      for (let j = 0; j <= 100; j++) {
        air.t = 0.7 + (move.duration * j) / 100
        const frame = motion(r, air.t)
        checkLengths(frame)
        for (const hand of frame.limbs) {
          const shaft = new Vector3(0, -1, 0).applyQuaternion(hand.grip)
          const forearm = hand.elbow.clone().sub(hand.palm).normalize()
          assert.ok(shaft.angleTo(forearm) > Math.PI / 5, type + ' pole folds into the sleeve')
        }
        if ((type === 'grab' || type === 'cross') && j >= 39 && j <= 61) {
          const hand = frame.limbs[1],
            board = frame.limbs[type === 'grab' ? 1 : 0]
          const local = hand.palm.clone().sub(board.ski).applyQuaternion(board.tip.clone().invert())
          near(local.z, type === 'grab' ? 0.632 : -0.409)
          near(local.y, 0.058)
        }
        if (j === 0 || j === 100) {
          const normal = motion({ ...r, air: { ...air, rot: [] } }, air.t)
          near(frame.pivot.angleTo(normal.pivot), 0)
          near(frame.torso.angleTo(normal.torso), 0)
          for (const [i, l] of frame.limbs.entries()) near(l.ski.distanceTo(normal.limbs[i].ski), 0)
        }
      }
    }
})

test('landing bends at the knees before the shoulders and recovers without a pose jump', () => {
  const impact = { speed: 18, t: 0, stomp: false }
  const air = flight(30, null, false, 0, 120)
  air.t = air.duration
  const last = motion({ ...ski, air }, 1.5),
    touchdown = motion({ ...ski, impact }, 1.5)
  near(last.hips.distanceTo(touchdown.hips), 0)
  near(last.torso.angleTo(touchdown.torso), 0)
  impact.t = 0.085
  const frame = motion({ ...ski, impact }, 1.585)
  assert.ok(frame.kneeFlex > frame.spineFlex && frame.spineFlex > 0)
  impact.t = 0.14
  assert.ok(absorption(impact) > absorption({ ...impact, speed: 6 }))
  assert.ok(motion({ ...ski, impact }, 1.64).hips.y < touchdown.hips.y - 0.14)
  impact.t = 0.32
  assert.ok(absorption({ ...impact, stomp: true }) < absorption(impact))
  impact.t = 0.64
  near(absorption(impact), 0)
  near(motion({ ...ski, impact }, 2.14).hips.distanceTo(motion(ski, 2.14).hips), 0)
})

test('landing caps forward speed on a slope, leaves it where the cap does not bind and mutates nothing', () => {
  const flat = flight(30, null, false, 0, 1000)
  assert.deepEqual(jumpLanding(flat, 100, 30, 0), { forward: 30, distance: 100 + 30 * flat.duration })

  const steep = flight(30, null, false, 0, 1000)
  const capped = 30 / Math.hypot(1, 0.5)
  assert.deepEqual(jumpLanding(steep, 100, 30, 0.5), {
    forward: capped,
    distance: 100 + capped * steep.duration,
  })
  assert.equal(steep.forward, 30)

  // A short landing zone already holds forward below the slope's run, so the cap leaves it.
  const short = flight(30, null, false, 0, 20)
  assert.equal(jumpLanding(short, 100, 30, 0.5).forward, short.forward)
})

test('a held grab waits at its peak while held, a tweak twists it, and an unheld move plays as before', () => {
  const plain = { type: 'spin', t: 0.5, end: 1.05 }
  for (const t of [0.5, 0.6, 0.8, 1, 1.05]) near(progress(plain, t), (t - 0.5) / 0.55)
  const d = moves.grab.duration
  // Held for 0.8 s past its duration: the peak lasts from d / 2 to d / 2 + 0.8.
  const held = { type: 'grab', t: 0.7, end: 0.7 + d + 0.8, hold: 0.8, side: 1 }
  near(progress(held, 0.7 + d / 4), 0.25)
  for (const e of [d / 2, d / 2 + 0.3, d / 2 + 0.8]) near(progress(held, 0.7 + e), 0.5)
  near(progress(held, held.end), 1)
  const air = flight(30, { large: true }, true, 4.5, 180)
  const r = { ...ski, air }
  air.rot.push(held)
  air.t = 0.7 + d / 2 + 0.4
  const peak = motion(r, air.t)
  checkLengths(peak)
  const hand = peak.limbs[1]
  const local = hand.palm.clone().sub(hand.ski).applyQuaternion(hand.tip.clone().invert())
  near(local.z, 0.632)
  held.tweak = 1
  const tweaked = motion(r, air.t)
  checkLengths(tweaked)
  assert.ok(tweaked.pivot.angleTo(peak.pivot) > 0.1, 'a tweak changes the pose')
})

test('signature tricks turn their base shape more times and land as they started (#158)', () => {
  for (const [type, move] of Object.entries(signatures)) {
    const air = flight(30, { large: true }, true, 4.5, 180)
    const r = { ...ski, air }
    air.rot.push({ type, t: 0.5, end: 0.5 + move.duration, side: 1 })
    let turned = 0
    for (let j = 0; j <= 50; j++) {
      air.t = 0.5 + (move.duration * j) / 50
      const frame = motion(r, air.t)
      checkLengths(frame)
      turned = Math.max(turned, frame.pivot.angleTo(motion({ ...r, air: { ...air, rot: [] } }, air.t).pivot))
    }
    assert.ok(turned > 1, type + ' rotates')
    air.t = 0.5 + move.duration
    const end = motion(r, air.t)
    const normal = motion({ ...r, air: { ...air, rot: [] } }, air.t)
    near(end.pivot.angleTo(normal.pivot), 0)
  }
})

test('a reused pose matches a fresh one and is filled in place', () => {
  const frame = motionFrame()
  const air = flight(30, { large: true }, true, 4.5, 180)
  air.rot.push({ type: 'grab', t: 0.7, end: 0.7 + moves.grab.duration, side: 1 })
  air.t = 0.7 + moves.grab.duration / 2
  for (const r of [
    { ...ski, turn: 0.6, v: 4 },
    { ...ski, tuck: 1, turn: -0.4 },
    { ...ski, air },
    { ...ski, impact: { t: 0.05, speed: 14 } },
  ])
    for (const up of [null, new Vector3(0, 1, -0.3).normalize()]) {
      const fresh = motion(r, 1.2, up)
      assert.equal(motion(r, 1.2, up, frame), frame)
      assert.deepEqual(JSON.parse(JSON.stringify(frame)), JSON.parse(JSON.stringify(fresh)))
      if (r.air) assert.ok(frame.limbs[1].hold, 'the grab holds the ski')
    }
})
