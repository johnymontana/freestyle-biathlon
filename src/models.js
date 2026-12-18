import { alpineAnimal } from './alpine-fauna.js'
import { eagle } from './eagles.js'
import { predator } from './predators.js'
import { animals, raptors } from './wildlife.js'
import { gait } from './gait.js'
import { mix } from './terrain.js'
import { tau } from './pelt.js'

const { sin, cos } = Math
export function animate(rig, name) {
  if (['Gray wolf', 'Mountain lion', 'Mountain goat'].includes(name)) return alpineAnimal(rig, name)
  if (raptors.includes(name)) return eagle(rig)
  const kind = animals[name]
  if (kind.toes) return predator(rig, kind)
  const ram = name === 'Bighorn sheep',
    moose = name === 'Moose',
    elk = name === 'Elk'
  const { root, body, neck, skull, eyes, ears, bell, tail, muzzle } = rig
  const legs = gait(rig, ram, moose)
  const level = () => 0

  function pose(state, ground = level) {
    const { clock: t, cycle, flight: run, alert, gaze } = state
    const phi = cycle * tau,
      breath = sin(t * 3.83)
    const pitch = mix(sin(phi * 2) * 0.018, moose ? 0.031 * sin(2 * phi) : 0.127 * sin(phi - 0.95), run)
    const bob = mix(
      0.014 * cos(2 * phi + 0.4),
      moose ? 0.041 * cos(2 * phi + 0.9) : 0.047 + 0.089 * sin(phi + 2.68),
      run,
    )
    body.position.y = bob + 0.003 * breath
    body.rotation.set(0.026 * sin(phi), 0.018 * cos(phi), pitch)
    body.scale.z = 1 + breath * 0.012
    // Divide the look across the lower cervical joint and the skull.
    const raise =
      (moose ? 0.37 : ram ? 0.63 : elk ? 0.724 : 0.78) +
      alert * 0.275 -
      run * 0.27 +
      0.036 * sin(phi + 0.4) +
      0.041 * breath
    neck.rotation.set(0, -gaze * (ram ? 0.48 : 0.39), raise, 'YXZ')
    skull.rotation.set(
      -gaze * 0.053,
      -gaze * (ram ? 0.37 : 0.61),
      -raise - 0.298 + 0.162 * alert - 0.048 * run + 0.049 * sin(2 * phi - 0.52) - 0.48 * pitch,
      'YXZ',
    )
    if (bell) bell.rotation.z = 0.118 * sin(phi + 0.6) - pitch - 0.11 * run
    const blink = Math.pow(Math.max(0, cos(t * 1.77 + 0.91)), 244)
    for (const [i, s] of [-1, 1].entries()) {
      const flick = Math.pow(Math.max(0, cos(t * 2.47 + 2.5 * i)), 27)
      ears[i].rotation.set(
        s * ((ram ? 1.36 : elk ? 1.28 : 0.88) - (elk ? 0.24 : 0.38) * alert + 0.23 * flick + 0.19 * run),
        -s * (0.58 - 0.31 * alert) - 0.36 * gaze + 0.35 * flick,
        0.4 - 0.47 * alert + 0.5 * run + 0.09 * sin(phi + i),
        'YXZ',
      )
      eyes[i].scale.y = 1 - 0.94 * blink
    }
    const flag = ram || moose || elk ? 0 : Math.min(1, run * 1.41 + alert * 0.21)
    tail.rotation.z = Math.PI + 0.98 - flag * 2.27 + 0.084 * sin(phi + 1)
    tail.rotation.y = 0.17 * sin(t * 4.3) + 0.07 * sin(2 * phi)
    const frame = { ...state, kind }
    for (const leg of legs) leg.contact = leg.pose(frame, body.position.y, pitch, ground)
  }
  function walk(clock, speed = kind.walk) {
    pose({ clock, travel: clock * speed, cycle: (clock * speed) / kind.stride, flight: 0, alert: 0, gaze: 0 })
  }
  walk(0)
  return { root, pose, walk, legs, neck, skull, tail, muzzle }
}
