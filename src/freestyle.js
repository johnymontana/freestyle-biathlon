import { cruiseSpeed } from './speed.js'
import { cover } from './terrain.js'
const clamp = (v, min, max) => Math.max(min, Math.min(max, v))

export const stompWindow = 0.4

// Named rotations use model coordinates (+Y up, nose along -Z).
export const moves = {
  spin: { name: '360', key: 'KeyQ', duration: 0.55, score: 250 },
  flip: { name: 'Backflip', key: 'KeyE', duration: 0.66, score: 350 },
  cork: { name: 'Cork 720', key: 'KeyR', duration: 0.97, score: 650 },
  grab: { name: 'Tail grab', key: 'KeyF', duration: 0.56, score: 300 },
  front: { name: 'Front flip', key: 'KeyZ', duration: 0.61, score: 350 },
  daffy: { name: 'Daffy', key: 'KeyX', duration: 0.5, score: 250 },
  rodeo: { name: 'Rodeo', key: 'KeyC', duration: 0.83, score: 525 },
  cross: { name: 'Cross mute', key: 'KeyV', duration: 0.58, score: 325 },
}
export const bindings = Object.fromEntries(Object.entries(moves).map(([k, v]) => [v.key, k]))
const ease = (t) => {
  t = clamp(t, 0, 1)
  return t * t * (3 - 2 * t)
}

// branches: the authored type of each leg's fork (#151); a fork without one is safe.
export function glades(ranges, length, seed, branches = []) {
  const stops = [0, ...ranges, length]
  return ['Spruce Hollow', 'Silver Chute', 'Pine Needle'].map((name, i) => {
    const start = stops[i],
      span = stops[i + 1] - start
    const at = (f) => Math.round(start + span * f)
    const enter = at(0.29),
      exit = at(0.733),
      side = (seed + i) % 2 === 0 ? -1 : 1
    // Overlap the piste at both ends. A real strip of forest separates the lines.
    const offset = (d) => {
      const t = (d - enter) / (exit - enter)
      if (t < 0 || t > 1) return 0
      const out = ease(t / 0.31),
        back = ease((1 - t) / 0.34)
      return side * back * (7 + out * (21 + 3 * i + 3.6 * Math.sin(t * Math.PI * 4 + i)))
    }
    return { i, name, side, start, span, at, enter, exit, offset, type: branches[i] ?? 'safe' }
  })
}

export function courseFeatures(course, random, species) {
  const items = [],
    visitors = [...species]
  for (const g of course.glades) {
    const { i, side, at } = g
    const gate = (f, x, line = null) =>
      items.push({
        kind: 'gate',
        d: at(f),
        x,
        line,
        width: course.difficulty
          ? (line ? 2.92 : 3.48) - course.difficulty * 0.13
          : line
            ? 2.85
            : course.level === 'Expert'
              ? 3.12
              : course.level === 'Steep'
                ? 3.36
                : 3.6,
      })
    const kicker = (f, line, limit, large) =>
      items.push({
        kind: 'jump',
        natural: course.difficulty >= 4,
        d: at(f),
        x: 0,
        line,
        limit: at(limit),
        large,
        width: line ? 5 : 5.9,
        length: large ? 18 : 14,
        rise: large ? 4.5 : 3.2,
      })
    gate(0.05, 0)
    kicker(0.116, null, 0.265, i === 1)
    gate(0.37, -side * 3.8)
    gate(0.45, side * 1.6)
    gate(0.37, side * 1.9, g)
    gate(0.45, -side * 1.4, g)
    kicker(0.51, null, 0.73, i === 2)
    kicker(0.51, g, 0.73, true)
    for (const [f, x] of [
      [0.345, 1.7],
      [0.406, 0.2],
      [0.48, -1.3],
    ]) {
      items.push({ kind: 'gem', line: g, d: at(f), x: x * side })
    }
    const visit = (d) => {
      if (!visitors.length) visitors.push(...species)
      const p = course.at(d)
      const forest = cover(course.grid, p.x, p.z) === 1
      const alpine = p.alt > 1950 && !forest
      const weights = {
        'Canada lynx': forest ? 4.4 : alpine ? 0.47 : 1.1,
        Wolverine: alpine ? 3.8 : 2,
        'Gray wolf': forest ? 3.6 : alpine ? 1.2 : 2.7,
        'Mountain lion': forest ? 3.2 : alpine ? 0.6 : 1.9,
        Elk: p.alt < 1700 ? 3.5 : alpine ? 0.19 : 1.4,
        'Bighorn sheep': alpine ? 4.1 : forest ? 0.5 : 1.7,
        'White-tailed deer': alpine ? 0.16 : 1.5,
        Moose: alpine ? 0.1 : forest ? 1.9 : 1,
      }
      let draw = random() * visitors.reduce((sum, name) => sum + weights[name], 0)
      const choice = visitors.findIndex((name) => (draw -= weights[name]) <= 0)
      items.push({
        kind: 'animal',
        d,
        species: visitors.splice(choice, 1)[0],
        side: random() < 0.5 ? 1 : -1,
        walk: 0.87 + random() * 0.26,
        offset: random() * 5 - 2.5,
        clock: 0,
      })
    }
    if (course.difficulty > i + 3) visit(at(0.034 + random() * 0.017))
    if (course.difficulty > i) visit(at(0.395 + random() * 0.02))
    visit(at(0.792 + random() * 0.029))
    gate(0.85, 3.5 * side)
    if (i === 2) {
      gate(0.88, 0)
      kicker(0.898, null, 0.994, true)
    } else gate(0.928, -3.8 * side)
  }
  return items.sort((a, b) => a.d - b.d)
}

export function rampRise(item, d, x = 0) {
  const f = clamp(1 + (d - item.d) / item.length, 0, 1)
  // Round the wind lip into the untouched snow at both shoulders.
  const crown = item.natural ? 1 - ease((Math.abs(x) / item.width - 0.54) / 0.46) : 1
  return item.rise * f * f * crown
}
export function comboScore(a) {
  const unique = new Set(a.rot.map((r) => r.type)).size
  const total = a.rot.reduce((sum, r) => sum + moves[r.type].score, 0)
  return Math.round(total * (1 + Math.max(0, unique - 1) * 0.5) * (a.stomp ? 1.5 : 1))
}

export function flight(speed, ramp, preload, lift, remaining) {
  const kick = !!ramp
  const large = ramp?.large
  const duration = kick
    ? (large ? 3.28 : 2.68) + clamp((speed - 22) * 0.026, -0.33, 0.49) + (preload ? 0.45 : 0)
    : 1.19 + Math.min(speed, 40) * 0.009
  // Arc height follows the launch velocity. Stretch hang time across short landing zones.
  const height = duration * duration * 1.23
  return {
    t: 0,
    duration,
    height,
    rot: [],
    ramp: kick,
    large,
    preload,
    launch: lift,
    forward: Math.min(speed, remaining / duration),
    stomp: false,
    queue: [],
  }
}

// A ground take-off's landing on a slope: forward speed capped to the slope's run, and the
// distance where it touches down. Pure; the caller assigns forward.
export const jumpLanding = (a, d, speed, grade) => {
  const forward = Math.min(a.forward, speed / Math.hypot(1, grade))
  return { forward, distance: d + forward * a.duration }
}

// Where a jump taken at cruise speed on the take-off grade touches down, without and with a
// preloaded take-off: [near, far] in d. onGlade is true for a jump on a forest glade.
export function landingSpan(jump, grade, onGlade) {
  const speed = cruiseSpeed(grade, onGlade)
  const land = (preload) =>
    jumpLanding(flight(speed, jump, preload, 0, jump.limit - jump.d), jump.d, speed, grade).distance
  return [land(false), land(true)].sort((a, b) => a - b)
}

// landingSpan padded by pad each side; the lint and the snow share it.
export function landingWindow(jump, grade, onGlade, pad) {
  const [near, far] = landingSpan(jump, grade, onGlade)
  return [near - pad, far + pad]
}
