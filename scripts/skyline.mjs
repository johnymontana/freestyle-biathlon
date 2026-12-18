import { mountainHeight } from '../src/crests.js'

// Half-degree bearings clockwise from grid north. The offline selector also
// needs the range of the highest sample to locate the corresponding base cell.
export function horizons(eye, height, visit) {
  for (let i = 0; i < 720; i++) {
    const bearing = (i * Math.PI) / 360
    const dx = Math.sin(bearing),
      dz = -Math.cos(bearing)
    let slope = -Infinity,
      range
    for (let d = 1000; d <= 16000; d += 5) {
      const candidate = (height(eye.x + d * dx, eye.z + d * dz) - eye.y - 2) / d
      if (candidate > slope) {
        range = d
        slope = candidate
      }
    }
    visit(eye.x + range * dx, eye.z + range * dz, range, slope)
  }
}

// Measure the actual survey triangles against the study's dense_10m_reference_deg.
// Undo the uniform render offset before comparing angles.
export function skylineP95(scene, course, reference) {
  const height = mountainHeight(scene)
  const errors = []
  horizons(
    course.at(0),
    (x, z) => height(x, z) + 0.45,
    (x, z, range, slope) => {
      errors.push(Math.abs((Math.atan(slope) * 180) / Math.PI - reference[errors.length]))
    },
  )
  errors.sort((a, b) => a - b)
  const p = (errors.length - 1) * 0.95
  const i = Math.floor(p)
  return errors[i] + (p - i) * (errors[i + 1] - errors[i])
}
