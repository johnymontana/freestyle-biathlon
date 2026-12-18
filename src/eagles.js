import { tau } from './pelt.js'
const { sin, cos } = Math
export function eagle(rig) {
  const { root, body, skull, wings, tail, eyes, fans } = rig
  // glTF may decompose a mirrored wing into a half turn and three
  // negative scales. Put the reflection back on the span axis before posing.
  for (const { arm, s } of wings) {
    arm.scale.set(1, 1, s)
    arm.rotation.set(0, 0, 0)
  }
  function pose({ clock, flap = 0, bank = 0, phase = clock * tau * 2.45, climb = 0, look = 0 }) {
    const beat = sin(phase),
      fold = 0.5 + 0.5 * cos(phase)
    body.rotation.set(bank, 0, climb + 0.031 * flap * cos(phase), 'YZX')
    body.position.y = 0.011 * sin(clock * 2.1) - 0.021 * flap * beat
    for (const { arm, hand, s } of wings) {
      arm.rotation.x = -s * (0.072 + 0.47 * beat * flap + 0.041 * sin(clock * 3.24 + s) - s * bank * 0.13)
      hand.rotation.set(0.105 * flap * fold, -0.034 - 0.26 * flap * fold, -0.132 * flap * cos(phase), 'YXZ')
      hand.rotateX(-0.136 - 0.43 * flap * sin(phase - 0.94))
    }
    tail.rotation.z = -climb * 0.53 + 0.063 * sin(clock * 2.35)
    for (let i = 0; i < 2; i++) {
      fans[i].rotation.y = (i * 2 - 1) * (0.23 * Math.abs(bank) + 0.109 * climb - 0.06)
      eyes[i].scale.y = 1 - 0.97 * Math.max(0, cos(clock * 2.56 + 1)) ** 222
    }
    skull.rotation.set(-bank * 0.72, look, -0.092 - 0.61 * climb + 0.044 * sin(clock * 2.68), 'YXZ')
  }
  pose({ clock: 0 })
  return { root, body, skull, wings, tail, pose }
}
