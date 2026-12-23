// Distances in metres, speeds in metres / second. Timing is tuned for the
// short crossings on these courses. This is a game response, not a field model.
import { clamp, mix } from './terrain.js'
import { atan2, cos, exp, hypot, sin } from './portable-math.js'

// clear: the height in metres a skier's jump must have to pass over one (ADR 0059): the top of the
// animal with its head up, but the crown and not the antlers for the elk and the moose.
export const animals = {
  'White-tailed deer': {
    scale: 1,
    clear: 1.6,
    walk: 1.38,
    flight: 6.45,
    notice: 2.4,
    pause: 0.38,
    startle: 1.13,
    stride: 1.25,
    runStride: 2.94,
  },
  'Bighorn sheep': {
    scale: 1.04,
    clear: 1.6,
    walk: 1.22,
    flight: 4.88,
    notice: 2.1,
    pause: 0.46,
    startle: 1.05,
    stride: 1.13,
    runStride: 2.32,
  },
  'Canada lynx': {
    scale: 1,
    clear: 0.8,
    walk: 1.02,
    flight: 6.9,
    notice: 2.95,
    pause: 0.51,
    startle: 1.46,
    stride: 0.84,
    runStride: 2.26,
    toes: 4,
  },
  Wolverine: {
    scale: 1,
    clear: 0.6,
    walk: 1.16,
    flight: 5.36,
    notice: 2.28,
    pause: 0.37,
    startle: 1.18,
    stride: 0.68,
    runStride: 1.75,
    toes: 5,
  },
  Elk: {
    scale: 1.41,
    clear: 2.2,
    walk: 1.5,
    flight: 6.83,
    notice: 2.68,
    pause: 0.48,
    startle: 1.31,
    stride: 1.84,
    runStride: 3.65,
  },
  'Gray wolf': {
    scale: 1,
    clear: 1.1,
    walk: 1.94,
    flight: 7.62,
    notice: 2.83,
    pause: 0.33,
    startle: 1.36,
    stride: 1.47,
    runStride: 3.15,
    toes: 4,
  },
  'Mountain lion': {
    scale: 1,
    clear: 0.9,
    walk: 1.29,
    flight: 8.18,
    notice: 3.13,
    pause: 0.62,
    startle: 1.53,
    stride: 1.26,
    runStride: 3.39,
    toes: 4,
  },
  Moose: {
    scale: 1.64,
    clear: 2.2,
    walk: 1.48,
    flight: 4.05,
    notice: 1.95,
    pause: 0.58,
    startle: 1,
    stride: 1.93,
    runStride: 2.84,
  },
}
export const species = Object.keys(animals)
// Mountain goats stay on the outcrops, outside the scored crossing pool.
export const goat = { scale: 1, walk: 0.76, flight: 3.5, stride: 0.76, runStride: 1.8 }
const approach = (x, y, k, dt) => mix(x, y, 1 - exp(-k * dt))

// One scoring event has a formation centre and independently moving members.
// The trailing wolf reaches the last (furthest downhill) crossing station.
export function formPack(item, random) {
  const n = random() < 0.58 ? 3 : 4
  item.pack = Array.from({ length: n }, (_, i) => ({
    species: item.species,
    side: item.side,
    variant: i,
    d: item.d - (n - i - 1) * (0.84 + 0.13 * random()),
    spacing: 2.04 + 0.29 * random(),
    cycle: i * 0.291 + random() * 0.18,
    travel: 0,
    clock: random() * 1.8 + i * 0.4,
    gaze: 0,
    alert: 0,
    flight: 0,
    velocity: 0,
  }))
}

export function packDistance(item, x) {
  if (!item.pack) return Math.abs(item.x - x)
  let gap = Infinity
  for (const wolf of item.pack) gap = Math.min(gap, Math.abs(wolf.x - x))
  return gap
}

function follow(a, skier, dt) {
  const kind = animals[a.species]
  let previous = null,
    yielded = false
  for (const wolf of a.pack) {
    const leader = a.x + a.side * (a.pack.length - 1) * 1.09
    const spacing = wolf.spacing + 0.24 * sin(wolf.clock * 1.69) + 0.14 * a.flight
    const target = previous ? previous.x - a.side * spacing : leader
    if (!wolf.active) {
      wolf.active = true
      wolf.x = target
      wolf.velocity = a.velocity
    }
    const gap = a.side * (target - wolf.x)
    const pace = previous?.velocity ?? a.velocity
    const desired = clamp(pace + gap * 2.76, 0, kind.flight * 1.18)
    wolf.velocity = approach(wolf.velocity, desired, previous ? 7.1 : 14, dt)
    if (previous && dt > 0) {
      // Decelerate before the next animal's brush, even on a sudden stop.
      const free = a.side * (previous.x - wolf.x) - 1.78
      wolf.velocity = Math.min(wolf.velocity, Math.max(0, free / dt))
    }
    wolf.clock += dt
    wolf.flight = clamp((wolf.velocity - kind.walk) / (kind.flight - kind.walk), 0, 1)
    const step = dt * wolf.velocity
    wolf.x += step * a.side
    wolf.travel += step
    wolf.cycle += step / mix(kind.stride, kind.runStride, wolf.flight)
    wolf.alert = approach(wolf.alert, previous?.alert ?? a.alert, 9, dt)
    const glance = previous?.gaze ?? a.gaze
    wolf.gaze = approach(wolf.gaze, glance + 0.108 * sin(wolf.clock * 3.71) * (1 - wolf.flight), 8, dt)
    const ahead = wolf.d - skier.d
    const eta = clamp(ahead / Math.max(6, skier.speed), 0, 0.68)
    const miss = wolf.x + wolf.side * wolf.velocity * eta - skier.lateral - skier.v * eta
    if (
      !skier.line &&
      ahead > 0 &&
      ahead < 12 &&
      !skier.clears?.(wolf.d, kind.clear) &&
      (Math.abs(wolf.x - skier.x) < 3.4 || Math.abs(miss) < 3.4)
    ) {
      yieldFor(a, skier, ahead)
      yielded = true
    }
    previous = wolf
  }
  return yielded
}

function yieldFor(a, skier, ahead) {
  skier.speed = Math.min(skier.speed, Math.max(0, (ahead - 5) * 1.8))
  if (skier.air) skier.air.forward = Math.min(skier.air.forward, skier.speed)
  a.yielded = true
}

export function crossing(a, skier, ahead, dt) {
  const kind = animals[a.species]
  const speed = skier.air?.forward ?? skier.speed
  const cruise = kind.walk * a.walk
  if (a.velocity == null) {
    if (!a.active) a.x = a.offset - (a.side * cruise * ahead) / Math.max(12, speed)
    Object.assign(a, {
      active: true,
      velocity: cruise,
      alert: 0,
      gaze: 0,
      flight: 0,
      travel: 0,
      cycle: 0,
      state: 'walk',
      since: 0,
    })
  }
  a.clock += dt
  a.since += dt
  const change = (state) => {
    a.state = state
    a.since = 0
  }
  const eta = ahead / Math.max(6, speed)
  // Only extrapolate steering briefly. Holding a turn far into the future
  // would make the animal ignore a fast skier after a small course correction.
  const line = clamp(skier.lateral + skier.v * clamp(eta, 0, 0.46), -10, 10)
  const gap = Math.abs(a.x + a.side * a.velocity * clamp(eta, 0, 1) - line)
  // Whether the skier is in the air and will pass over it, or over every wolf of a pack.
  const over = ahead > 0 && !!skier.clears && (a.pack ?? [a]).every((m) => skier.clears(m.d, kind.clear))
  const close = gap < 4.6 + kind.scale * 0.5 + (a.pack ? a.pack.length * 1.2 : 0)
  const notice = Math.max(34, speed * kind.notice) + (skier.boosting ? 9 : 0)
  const urgent = ahead < Math.max(15, speed * kind.startle)
  if (a.state === 'walk' && ahead < notice) change('listen')
  if (a.state === 'listen' && a.since > kind.pause) change('watch')
  // An animal under a jumping skier freezes where it is rather than running, even at a sprint.
  if (over && (close || Math.abs(a.x - line) < 3.4) && a.state !== 'freeze') change('freeze')
  if (ahead > 0 && urgent && close && !over && a.state !== 'flee') change('flee')
  if (ahead < 0 && a.state !== 'clear' && (a.state !== 'flee' || a.since > 1.4)) change('clear')

  const looking = a.state === 'listen' || a.state === 'watch' || a.state === 'freeze'
  const running = a.state === 'flee'
  const bearing = atan2(Math.max(0, ahead), a.side * (skier.lateral - a.x))
  a.alert = approach(a.alert, looking || running ? 1 : 0, looking ? 7 : 3, dt)
  a.gaze = approach(a.gaze, looking ? a.side * Math.min(1.24, bearing * 0.69) : 0, running ? 7 : 5, dt)
  const target = running
    ? kind.flight
    : a.state === 'freeze'
      ? 0
      : a.state === 'listen'
        ? cruise * 0.11
        : cruise
  a.velocity = approach(a.velocity, target, running ? 4.4 : looking ? 6.7 : 2.2, dt)
  a.flight = clamp((a.velocity - cruise) / (kind.flight - cruise), 0, 1)
  const distance = a.velocity * dt
  a.x += a.side * distance
  a.travel += distance
  a.cycle += distance / mix(kind.stride, kind.runStride, a.flight)
  if (a.pack) return follow(a, skier, dt)
  // Predict a crossing before the skis reach the animal, including slow
  // approaches. A yielding skier never forces a stationary animal to move.
  if (!over && !skier.line && ahead < 12 && ahead > 0 && (Math.abs(skier.x - a.x) < 3.4 || gap < 3.4)) {
    yieldFor(a, skier, ahead)
    return true
  }
  return false
}

// Birds have their own timeline. A flyby never participates in the
// crossing / auto-yield logic or in the shooting gallery.
export const raptors = ['Bald eagle', 'Golden eagle']
export function flybys(course, random) {
  const high = course.at(0).alt > 1900
  const first = Number(random() < (high ? 0.74 : 0.24))
  return [0, course.ranges[1]].map((start, i) => ({
    species: raptors[first ^ i],
    start,
    leg: i * 2,
    side: random() < 0.5 ? -1 : 1,
    speed: 11 + random() * 2.5,
    clock: 0,
    phase: random() * Math.PI * 2,
    active: false,
    escape: 0,
  }))
}

export function soar(b, skier, dt) {
  if (skier.next !== b.leg || b.clock >= 6.8) {
    b.active = false
    return
  }
  const t = (b.clock += dt)
  const arc = t * 0.98 - 1.24
  const dx = b.side * 7.1 * 0.98 * cos(arc)
  b.d = b.start + 10 + t * b.speed
  b.x = b.side * 7.1 * sin(arc)
  const gap = b.d - skier.d
  b.active = gap > -7 && gap < 120
  if (!b.active) return
  // Leave the line early on a fast approach. Accumulate climb rather
  // than easing back down when a skier brakes or comes out of a tuck.
  const closing = (skier.air?.forward ?? skier.speed) - b.speed
  const near = gap < 6 + Math.max(0, closing) * 0.96 + (skier.boosting ? 2 : 0)
  if (near) b.flushing = true
  if (b.flushing) b.escape += dt
  const lift = Math.max(0, t - 2.35)
  const rise = Math.min(8, b.escape * 11 + lift * 3)
  b.extra = (b.extra ?? 0) + rise * dt
  // Skim the first stretch of snow and rise over the gate posts.
  const u = clamp((b.d - b.start - 13) / 12, 0, 1)
  b.height = 2.84 + 2 * u * u * (3 - 2 * u) + b.extra
  b.heading = atan2(b.speed, dx)
  // Positive roll dips the right wing. Bank toward the centre of
  // the arc, using its lateral acceleration and the forward speed.
  const speed = hypot(b.speed, dx)
  b.bank = atan2(-(0.98 * 0.98) * b.x * b.speed, 9.81 * speed)
  b.climb = atan2(rise + u * (1 - u) * b.speed - b.speed * skier.course.at(b.d).grade, speed)
  b.look = -0.28 * sin(t * 1.63)
  b.phase += dt * (b.flushing ? 16.1 : 13.7)
  b.flap = approach(b.flap ?? 0, b.flushing || t < 0.86 || t > 2.65 ? 1 : 0.045, 5, dt)
}

// Each crossing species' weight at a point: forest cover, alpine (open ground above 1950 m) and
// height in metres. The same table as courseFeatures() in src/freestyle.js, which draws each
// crossing from it; the range maps (#296) read this copy, and tests/wildlife-map.test.js holds
// the two equal.
export const speciesWeights = (forest, alpine, alt) => ({
  'Canada lynx': forest ? 4.4 : alpine ? 0.47 : 1.1,
  Wolverine: alpine ? 3.8 : 2,
  'Gray wolf': forest ? 3.6 : alpine ? 1.2 : 2.7,
  'Mountain lion': forest ? 3.2 : alpine ? 0.6 : 1.9,
  Elk: alt < 1700 ? 3.5 : alpine ? 0.19 : 1.4,
  'Bighorn sheep': alpine ? 4.1 : forest ? 0.5 : 1.7,
  'White-tailed deer': alpine ? 0.16 : 1.5,
  Moose: alpine ? 0.1 : forest ? 1.9 : 1,
})
