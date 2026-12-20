// Drawing primitives shared by the layers. Every colour comes from style.js.
import { legacy } from './style.js'

const { ink, acid } = legacy

export const runNumber = (line) => String(line.run).padStart(2, '0')

// A point beside the course line: `x` metres to the right of distance `d`.
export function along(l, d, x) {
  const p = l.at(d)
  return { ...p, x: p.x - p.dz * x, z: p.z + p.dx * x }
}

export function stroke(c, style, width, dash = []) {
  c.strokeStyle = style
  c.lineWidth = width
  c.setLineDash(dash)
  c.stroke()
  c.setLineDash([])
}
export function dot(c, x, y, r, color, border = ink, width = 2) {
  c.beginPath()
  c.arc(x, y, r, 0, 2 * Math.PI)
  c.fillStyle = color
  c.fill()
  stroke(c, border, width)
}
export function label(c, text, x, y, color = legacy.white, size = 13, halo = legacy.halo) {
  c.fillStyle = color
  c.font = '700 ' + size + 'px Barlow, sans-serif'
  c.lineWidth = 3
  c.strokeStyle = halo
  c.strokeText(text, x, y)
  c.fillText(text, x, y)
}
export function outline(c, xy, boundary) {
  for (const ring of boundary) {
    c.moveTo(...xy(...ring[0]))
    for (const p of ring) c.lineTo(...xy(...p))
    c.closePath()
  }
}
export function route(c, xy, course, size = 4, end = course.length, color = acid, markers = true) {
  c.beginPath()
  for (let i = 0; i <= end / 2; i += 2) {
    const p = course.pts[i]
    c.lineTo(...xy(p.x, p.z))
  }
  const p = course.at(end)
  c.lineTo(...xy(p.x, p.z))
  stroke(c, ink, size + 3)
  stroke(c, color, size)
  if (markers)
    for (const m of [0, course.length]) {
      const p = course.at(m)
      dot(c, ...xy(p.x, p.z), size * 1.48, ink, color, Math.max(2, size * 0.55))
    }
}
export function arrow(c, x, y, angle, color, size) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.beginPath()
  c.moveTo(0, -size)
  c.lineTo(size * 0.72, size * 0.7)
  c.lineTo(0, size * 0.4)
  c.lineTo(-size * 0.72, size * 0.7)
  c.closePath()
  c.fillStyle = color
  c.fill()
  stroke(c, ink, 2)
  c.restore()
}
