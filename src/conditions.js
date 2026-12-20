// The weather's conditions at a point on a course and a moment (#314): cloud, snowfall, fog and
// gusts for each forecast. src/weather.js re-exports them for rendering; the race reads the gusts
// for the range wind, so this module builds no weather map and imports no three, DOM or audio.
import { clamp, mix } from './terrain.js'
import { cos, sin } from './portable-math.js'

const smooth = (a, b, x) => {
  const u = clamp((x - a) / (b - a), 0, 1)
  return u * u * (3 - 2 * u)
}

export const forecasts = ['Changing skies', 'Bluebird', 'Snow squall', 'Valley mist']

// The default weather follows a succession of fronts. Passage depends on
// position and time, so stopping at a range never freezes the sky.
export function conditions(course, d, seconds, altitude, mode = 0) {
  const progress = clamp(d / course.length, 0, 1)
  // Start the off-piste descents between fronts to reveal their skyline.
  const phase =
    progress * 14.4 +
    seconds * 0.068 +
    (course.difficulty ? course.difficulty * 0.19 - 0.87 : course.seed * 0.31)
  const wave = 0.5 - 0.5 * cos(phase)
  const shower = smooth(0.41, 0.997, wave)
  const fogBank = smooth(0.51, 1, 0.5 - 0.5 * cos(phase - 0.84))
  const exposure = smooth(1200, 2040, altitude)
  const valley = 1 - smooth(course.finish + 8, course.start + 25, altitude)
  const air = 0.5 + 0.5 * sin(seconds * 0.53 + course.seed * 0.73 + progress * 14)
  let cloud = 0.31 + 0.48 * wave + 0.09 * sin(phase * 0.58)
  let snowfall = 0.018 + 0.1 * wave + shower * (0.56 + 0.28 * exposure)
  let fog = 0.025 + fogBank * (0.47 + 0.21 * valley) + 0.19 * shower
  let gusts = 0.23 + 0.22 * exposure + 0.39 * shower + 0.15 * air
  if (mode === 1) {
    cloud = 0.055 + 0.054 * air
    snowfall = 0
    fog = 0
    gusts = 0.13 + 0.14 * air
  }
  if (mode === 2) {
    cloud = 0.83 + 0.1 * air
    snowfall = 0.85 + 0.15 * air
    fog = 0.41 + 0.24 * air
    gusts = 0.86 + 0.14 * air
  }
  if (mode === 3) {
    cloud = 0.5 + 0.12 * wave
    snowfall = 0.09 + 0.12 * wave
    fog = 0.31 + 0.52 * valley + 0.15 * air
    gusts = 0.21 + 0.17 * air
  }
  const height = Math.max(2470, course.start + 510)
  const ceiling = mix(course.finish, course.start, 0.45) + 80 * sin(phase * 0.45)
  const threshold = 0.52 - (cloud - 0.5) * 0.61
  return {
    height,
    ceiling,
    threshold,
    cloud,
    snowfall,
    fog,
    gusts,
    flowX: seconds * 17.14 + course.seed * 917,
    flowZ: seconds * 10.3 + course.seed * 253,
    density: 0.00044 + fog * fog * 0.0061 + snowfall * 0.00058,
  }
}
